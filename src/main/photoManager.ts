import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import type { PhotoAsset, PreviewQuality } from '../shared/types';
import { sortPhotosChronologically } from '../shared/blurbSpecs';
import {
  ImportWorkerTask,
  PhotoWorkerResponse,
  PhotoWorkerTask,
  PREVIEW_QUALITY_PRESETS,
  RebuildPreviewWorkerTask,
  processPhotoImportTask,
  processRebuildPreviewTask,
} from './photoWorker';

type UnassignedWorkerTask =
  | Omit<ImportWorkerTask, 'taskId'>
  | Omit<RebuildPreviewWorkerTask, 'taskId'>;

export { PREVIEW_QUALITY_PRESETS };

export const SUPPORTED_IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.tif',
  '.tiff',
  '.heic',
  '.heif',
]);

export function isSupportedImageFile(filePath: string): boolean {
  return SUPPORTED_IMAGE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

export interface PhotoBatchProgress {
  phase: 'scanning' | 'importing' | 'optimizing' | 'complete' | 'cancelled';
  processed: number;
  total: number;
  succeeded: number;
  failed: number;
  currentFile: string;
  etaSeconds: number | null;
}

export interface ImportBatchOptions {
  previewQuality?: PreviewQuality;
  concurrency?: number;
  signal?: AbortSignal;
  onProgress?: (progress: PhotoBatchProgress) => void;
  /** Optional base root directory used to compute relativeFolder per file */
  baseRootDir?: string;
}

export interface RebuildPreviewsOptions {
  previewQuality: PreviewQuality;
  concurrency?: number;
  signal?: AbortSignal;
  onProgress?: (progress: PhotoBatchProgress) => void;
}

function getDefaultConcurrency(requested?: number): number {
  const parallelism =
    typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
  const auto = Math.max(1, Math.min(6, parallelism - 1));
  if (!requested) return auto;
  return Math.max(1, Math.min(8, requested));
}

function getCompiledWorkerPath(): string | null {
  const candidate = path.join(__dirname, 'photoWorker.js');
  // In packaged Electron apps, Node worker_threads must load from app.asar.unpacked
  if (candidate.includes('app.asar') && !candidate.includes('app.asar.unpacked')) {
    const unpacked = candidate.replace('app.asar', 'app.asar.unpacked');
    if (existsSync(unpacked)) return unpacked;
  }
  return existsSync(candidate) ? candidate : null;
}

async function runTasksInProcess(
  tasks: UnassignedWorkerTask[],
  taskIndices: number[],
  concurrency: number,
  signal: AbortSignal | undefined,
  onItemComplete: (index: number, resp: PhotoWorkerResponse) => void
): Promise<void> {
  if (taskIndices.length === 0) return;
  const workerCount = Math.min(concurrency, taskIndices.length);
  let cursor = 0;
  const runners = Array.from({ length: workerCount }, async () => {
    while (cursor < taskIndices.length) {
      if (signal?.aborted) return;
      const idx = taskIndices[cursor++];
      const raw = tasks[idx];
      try {
        if (raw.kind === 'import') {
          const asset = await processPhotoImportTask({ ...raw, taskId: idx });
          onItemComplete(idx, { taskId: idx, ok: true, asset });
        } else {
          const previewFile = await processRebuildPreviewTask({ ...raw, taskId: idx });
          onItemComplete(idx, { taskId: idx, ok: true, previewFile });
        }
      } catch (err) {
        onItemComplete(idx, {
          taskId: idx,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  });
  await Promise.all(runners);
}

/**
 * Executes a queue of photo tasks using a reusable Node worker_threads pool
 * (in compiled Electron runtime) or bounded async execution (in direct TS Vitest runs
 * or as an automatic fallback if worker threads fail to initialize in a packaged build).
 */
async function runWorkerPool<T>(
  tasks: UnassignedWorkerTask[],
  concurrency: number,
  signal: AbortSignal | undefined,
  onItemComplete: (index: number, resp: PhotoWorkerResponse) => void
): Promise<T[]> {
  if (tasks.length === 0) return [];
  const workerScript = getCompiledWorkerPath();
  const workerCount = Math.min(concurrency, tasks.length);

  if (!workerScript) {
    await runTasksInProcess(
      tasks,
      tasks.map((_, i) => i),
      workerCount,
      signal,
      onItemComplete
    );
    return [];
  }

  // Real Electron worker_threads pool (keeps CPU-heavy sharp & WASM HEIC decoding off Main Process)
  const completedTasks = new Set<number>();
  await new Promise<void>((resolve) => {
    const workers: Worker[] = [];
    const pendingQueue: number[] = tasks.map((_, i) => i);
    const inFlightByWorker = new Map<Worker, number>();
    let activeWorkers = 0;
    let settled = false;

    const onAbort = () => {
      cleanup();
    };

    const cleanup = () => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      for (const w of workers) {
        void w.terminate();
      }
      resolve();
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    const dispatchNext = (worker: Worker) => {
      if (settled || signal?.aborted) {
        inFlightByWorker.delete(worker);
        activeWorkers -= 1;
        if (activeWorkers <= 0) cleanup();
        return;
      }
      const idx = pendingQueue.shift();
      if (idx === undefined) {
        inFlightByWorker.delete(worker);
        activeWorkers -= 1;
        if (activeWorkers <= 0) cleanup();
        return;
      }
      inFlightByWorker.set(worker, idx);
      const payload = { ...tasks[idx], taskId: idx } as PhotoWorkerTask;
      worker.postMessage(payload);
    };

    const handleWorkerFailure = (worker: Worker, reason: unknown) => {
      if (settled) return;
      const failedIdx = inFlightByWorker.get(worker);
      if (failedIdx !== undefined && !completedTasks.has(failedIdx)) {
        pendingQueue.unshift(failedIdx);
      }
      inFlightByWorker.delete(worker);
      console.error('[BookSmith] Photo worker error:', reason);
      activeWorkers -= 1;
      if (activeWorkers <= 0) cleanup();
    };

    for (let i = 0; i < workerCount; i++) {
      let worker: Worker;
      try {
        worker = new Worker(workerScript);
      } catch (err) {
        console.error('[BookSmith] Failed to spawn photo worker:', err);
        continue;
      }
      workers.push(worker);
      activeWorkers += 1;

      let failed = false;
      worker.on('message', (resp: PhotoWorkerResponse) => {
        if (settled) return;
        inFlightByWorker.delete(worker);
        completedTasks.add(resp.taskId);
        onItemComplete(resp.taskId, resp);
        dispatchNext(worker);
      });

      worker.on('error', (err) => {
        if (failed) return;
        failed = true;
        handleWorkerFailure(worker, err);
      });

      worker.on('exit', (code) => {
        if (settled || failed) return;
        if (code !== 0 || inFlightByWorker.has(worker)) {
          failed = true;
          handleWorkerFailure(worker, new Error(`Worker exited unexpectedly with code ${code}`));
        }
      });

      dispatchNext(worker);
    }

    if (activeWorkers === 0) {
      cleanup();
    }
  });

  // If workers failed before completing all tasks (e.g., packaged runtime issue), finish in-process
  if (!signal?.aborted && completedTasks.size < tasks.length) {
    const remaining: number[] = [];
    for (let i = 0; i < tasks.length; i++) {
      if (!completedTasks.has(i)) remaining.push(i);
    }
    console.warn(
      `[BookSmith] Falling back to in-process photo pipeline for ${remaining.length} remaining task(s).`
    );
    await runTasksInProcess(tasks, remaining, workerCount, signal, onItemComplete);
  }

  return [];
}

/**
 * Imports a single image into the book's quarantined folders (photos/, previews/, thumbnails/).
 */
export async function importSinglePhoto(
  bookFolderPath: string,
  sourceFilePath: string,
  previewQuality: PreviewQuality = 'balanced'
): Promise<PhotoAsset> {
  const ext = path.extname(sourceFilePath).toLowerCase();
  if (!SUPPORTED_IMAGE_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported image format: ${ext}`);
  }
  return processPhotoImportTask({
    kind: 'import',
    taskId: 0,
    bookFolderPath,
    sourceFilePath,
    previewQuality,
  });
}

/**
 * Imports an explicit list of image files using a bounded worker pool with progress & cancellation.
 */
export async function importPhotoFiles(
  bookFolderPath: string,
  filePaths: string[],
  options: ImportBatchOptions = {}
): Promise<PhotoAsset[]> {
  const validFiles = filePaths.filter(isSupportedImageFile);
  const total = validFiles.length;
  const previewQuality = options.previewQuality ?? 'balanced';
  const concurrency = getDefaultConcurrency(options.concurrency);
  const startedAt = Date.now();

  if (total === 0) {
    options.onProgress?.({
      phase: 'complete',
      processed: 0,
      total: 0,
      succeeded: 0,
      failed: 0,
      currentFile: '',
      etaSeconds: 0,
    });
    return [];
  }

  options.onProgress?.({
    phase: 'importing',
    processed: 0,
    total,
    succeeded: 0,
    failed: 0,
    currentFile: path.basename(validFiles[0]),
    etaSeconds: null,
  });

  const imported: PhotoAsset[] = [];
  let processed = 0;
  let succeeded = 0;
  let failed = 0;

  const tasks = validFiles.map((sourceFilePath) => {
    let relativeFolder = '';
    if (options.baseRootDir) {
      const rel = path.relative(options.baseRootDir, path.dirname(sourceFilePath));
      if (rel && rel !== '.' && !rel.startsWith('..')) {
        relativeFolder = rel.replace(/\\/g, '/');
      }
    }
    return {
      kind: 'import' as const,
      bookFolderPath,
      sourceFilePath,
      previewQuality,
      relativeFolder,
    };
  });

  await runWorkerPool(tasks, concurrency, options.signal, (idx, resp) => {
    processed += 1;
    if (resp.ok && resp.asset) {
      succeeded += 1;
      imported.push(resp.asset);
    } else {
      failed += 1;
      console.error(`[BookSmith] Failed to import ${validFiles[idx]}:`, resp.error);
    }

    const elapsedSec = (Date.now() - startedAt) / 1000;
    const rate = processed > 0 && elapsedSec > 0.2 ? processed / elapsedSec : 0;
    const remaining = total - processed;
    const etaSeconds = rate > 0 ? Math.max(0, Math.round(remaining / rate)) : null;

    options.onProgress?.({
      phase: options.signal?.aborted ? 'cancelled' : 'importing',
      processed,
      total,
      succeeded,
      failed,
      currentFile: path.basename(validFiles[Math.min(idx + 1, total - 1)]),
      etaSeconds,
    });
  });

  options.onProgress?.({
    phase: options.signal?.aborted ? 'cancelled' : 'complete',
    processed,
    total,
    succeeded,
    failed,
    currentFile: '',
    etaSeconds: 0,
  });

  return sortPhotosChronologically(imported);
}

/**
 * Scans a directory and imports all supported images via the bounded worker pool.
 */
export async function importPhotosFromDirectory(
  bookFolderPath: string,
  sourceDirPath: string,
  recursive = false,
  options: ImportBatchOptions = {}
): Promise<PhotoAsset[]> {
  options.onProgress?.({
    phase: 'scanning',
    processed: 0,
    total: 0,
    succeeded: 0,
    failed: 0,
    currentFile: path.basename(sourceDirPath),
    etaSeconds: null,
  });

  const collected: string[] = [];

  const visitedDirs = new Set<string>();

  async function walk(dir: string, isRoot = false): Promise<void> {
    if (options.signal?.aborted) return;
    let realDir = dir;
    try {
      realDir = await fs.realpath(dir);
    } catch {
      // Keep original path if realpath fails
    }
    if (visitedDirs.has(realDir)) return;
    visitedDirs.add(realDir);

    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (err) {
      if (isRoot) throw err;
      console.warn(`[BookSmith] Skipping unreadable subfolder ${dir}:`, err);
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (recursive) await walk(fullPath, false);
      } else if (entry.isFile()) {
        if (isSupportedImageFile(fullPath)) collected.push(fullPath);
      } else if (entry.isSymbolicLink()) {
        try {
          const stat = await fs.stat(fullPath);
          if (stat.isDirectory() && recursive) {
            await walk(fullPath, false);
          } else if (stat.isFile() && isSupportedImageFile(fullPath)) {
            collected.push(fullPath);
          }
        } catch {
          // Ignore broken symlink
        }
      }
    }
  }

  await walk(sourceDirPath, true);
  if (options.signal?.aborted) return [];
  return importPhotoFiles(bookFolderPath, collected, {
    ...options,
    baseRootDir: options.baseRootDir ?? sourceDirPath,
  });
}

/**
 * Imports a mixed list of dropped file paths and/or directory paths (for drag-and-drop import).
 */
export async function importMixedPhotoPaths(
  bookFolderPath: string,
  droppedPaths: string[],
  recursive = true,
  options: ImportBatchOptions = {}
): Promise<PhotoAsset[]> {
  const allAssets: PhotoAsset[] = [];
  const looseFiles: string[] = [];

  for (const p of droppedPaths) {
    if (options.signal?.aborted) break;
    try {
      const stat = await fs.stat(p);
      if (stat.isDirectory()) {
        const dirAssets = await importPhotosFromDirectory(bookFolderPath, p, recursive, {
          ...options,
          baseRootDir: path.dirname(p),
        });
        allAssets.push(...dirAssets);
      } else if (stat.isFile() && isSupportedImageFile(p)) {
        looseFiles.push(p);
      }
    } catch {
      // Skip inaccessible path
    }
  }

  if (looseFiles.length > 0 && !options.signal?.aborted) {
    const fileAssets = await importPhotoFiles(bookFolderPath, looseFiles, options);
    allAssets.push(...fileAssets);
  }

  return sortPhotosChronologically(allAssets);
}

/**
 * On-demand "Optimize Library": re-scales all preview WebPs in previews/ from untouched photos/ originals
 * using the chosen PreviewQuality preset ('performance' | 'balanced' | 'high').
 */
export async function rebuildBookPreviews(
  bookFolderPath: string,
  photos: Array<{ id: string; quarantinedFile: string }>,
  options: RebuildPreviewsOptions
): Promise<{ rebuilt: Map<string, string>; failed: number; cancelled: boolean }> {
  const total = photos.length;
  const concurrency = getDefaultConcurrency(options.concurrency);
  const startedAt = Date.now();
  const rebuilt = new Map<string, string>();
  let processed = 0;
  let succeeded = 0;
  let failed = 0;

  if (total === 0) {
    return { rebuilt, failed: 0, cancelled: false };
  }

  options.onProgress?.({
    phase: 'optimizing',
    processed: 0,
    total,
    succeeded: 0,
    failed: 0,
    currentFile: photos[0].id,
    etaSeconds: null,
  });

  const tasks = photos.map((p) => ({
    kind: 'rebuild-preview' as const,
    bookFolderPath,
    photoId: p.id,
    quarantinedFile: p.quarantinedFile,
    previewQuality: options.previewQuality,
  }));

  await runWorkerPool(tasks, concurrency, options.signal, (idx, resp) => {
    processed += 1;
    if (resp.ok && resp.previewFile) {
      succeeded += 1;
      rebuilt.set(photos[idx].id, resp.previewFile);
    } else {
      failed += 1;
    }

    const elapsedSec = (Date.now() - startedAt) / 1000;
    const rate = processed > 0 && elapsedSec > 0.2 ? processed / elapsedSec : 0;
    const etaSeconds = rate > 0 ? Math.max(0, Math.round((total - processed) / rate)) : null;

    options.onProgress?.({
      phase: options.signal?.aborted ? 'cancelled' : 'optimizing',
      processed,
      total,
      succeeded,
      failed,
      currentFile: photos[Math.min(idx + 1, total - 1)].id,
      etaSeconds,
    });
  });

  const cancelled = Boolean(options.signal?.aborted);
  options.onProgress?.({
    phase: cancelled ? 'cancelled' : 'complete',
    processed,
    total,
    succeeded,
    failed,
    currentFile: '',
    etaSeconds: 0,
  });

  return { rebuilt, failed, cancelled };
}

/**
 * Returns a set of PhotoAsset IDs that share an identical SHA-256 contentHash.
 */
export function findDuplicatePhotoIds(photos: PhotoAsset[]): Set<string> {
  const hashCounts = new Map<string, number>();
  for (const p of photos) {
    hashCounts.set(p.contentHash, (hashCounts.get(p.contentHash) ?? 0) + 1);
  }
  const duplicateIds = new Set<string>();
  for (const p of photos) {
    if ((hashCounts.get(p.contentHash) ?? 0) > 1) {
      duplicateIds.add(p.id);
    }
  }
  return duplicateIds;
}
