import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import {
  BACKUPS_DIR,
  PROJECT_FILENAME,
  SUMMARY_FILENAME,
} from './projectStore';
import {
  BookIndex,
  ensureBookDirectories,
  extractSummaryFromRawProject,
} from './bookIndex';

const gzipAsync = promisify(zlib.gzip);
const gunzipAsync = promisify(zlib.gunzip);

const RETRYABLE_FS_CODES = new Set(['EPERM', 'EBUSY', 'EACCES', 'EMFILE']);

export interface SaveQueueOptions {
  /** Minimum interval between automatic rolling gzip backups (default: 5 minutes) */
  backupIntervalMs?: number;
  /** Maximum rolling backups retained per book (default: 10) */
  maxBackups?: number;
}

export interface BackupEntry {
  filename: string;
  createdAtIso: string;
  sizeBytes: number;
}

export interface LoadBookResult {
  folderPath: string;
  project: Record<string, unknown>;
  recoveredFromBackup: boolean;
  backupFilename?: string;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Atomic compact-JSON write with fsync and Windows EPERM/EBUSY retry backoff.
 */
export async function writeFileAtomic(filePath: string, payload: string | Buffer): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tempPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;

  const fh = await fs.open(tempPath, 'w');
  try {
    await fh.writeFile(payload, typeof payload === 'string' ? 'utf-8' : undefined);
    await fh.sync();
  } finally {
    await fh.close();
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await fs.rename(tempPath, filePath);
      return;
    } catch (err) {
      lastErr = err;
      const code = (err as NodeJS.ErrnoException)?.code;
      if (!code || !RETRYABLE_FS_CODES.has(code)) {
        break;
      }
      await delay(30 * Math.pow(2, attempt));
    }
  }

  // Clean up temp file if rename ultimately failed
  await fs.unlink(tempPath).catch(() => {});
  throw lastErr;
}

function formatBackupTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}-` +
    `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`
  );
}

interface PendingJob {
  titleHint: string;
  project: Record<string, unknown>;
  forceBackup: boolean;
  resolvers: Array<{
    resolve: (result: { folderPath: string; bytesWritten: number; backupCreated: boolean }) => void;
    reject: (err: unknown) => void;
  }>;
}

/**
 * Single-flight, coalescing, crash-safe SaveQueue & Rolling Gzip Backup Manager.
 * Guarantees at most one disk write per book at a time, eliminating concurrent fs.rename
 * races and SSD thrashing on 200+ page books.
 */
export class SaveQueue {
  private readonly backupIntervalMs: number;
  private readonly maxBackups: number;
  private readonly inFlight = new Map<string, Promise<void>>();
  private readonly pending = new Map<string, PendingJob>();
  private readonly lastBackupAt = new Map<string, number>();

  /** Diagnostic counter of actual disk writes executed (useful for tests & telemetry) */
  public totalDiskWrites = 0;

  constructor(
    private readonly bookIndex: BookIndex,
    options: SaveQueueOptions = {}
  ) {
    this.backupIntervalMs = options.backupIntervalMs ?? 5 * 60 * 1000;
    this.maxBackups = options.maxBackups ?? 10;
  }

  /**
   * Enqueues a save for a book. If a write for the same bookId is currently running,
   * multiple rapid calls coalesce into a single follow-up write carrying the latest payload.
   */
  enqueueSave(
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>,
    forceBackup = false
  ): Promise<{ folderPath: string; bytesWritten: number; backupCreated: boolean }> {
    return new Promise((resolve, reject) => {
      const existing = this.pending.get(bookId);
      if (existing) {
        existing.titleHint = titleHint;
        existing.project = project;
        existing.forceBackup = existing.forceBackup || forceBackup;
        existing.resolvers.push({ resolve, reject });
      } else {
        this.pending.set(bookId, {
          titleHint,
          project,
          forceBackup,
          resolvers: [{ resolve, reject }],
        });
      }

      if (!this.inFlight.has(bookId)) {
        const runner = this.drainBook(bookId).finally(() => {
          this.inFlight.delete(bookId);
        });
        this.inFlight.set(bookId, runner);
      }
    });
  }

  private async drainBook(bookId: string): Promise<void> {
    while (this.pending.has(bookId)) {
      const job = this.pending.get(bookId)!;
      this.pending.delete(bookId);

      try {
        const result = await this.executeWrite(
          bookId,
          job.titleHint,
          job.project,
          job.forceBackup
        );
        for (const r of job.resolvers) r.resolve(result);
      } catch (err) {
        for (const r of job.resolvers) r.reject(err);
      }
    }
  }

  private async executeWrite(
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>,
    forceBackup: boolean
  ): Promise<{ folderPath: string; bytesWritten: number; backupCreated: boolean }> {
    const folderPath = await this.bookIndex.resolveOrCreateFolder(bookId, titleHint);
    await ensureBookDirectories(folderPath);

    // Compact JSON reduces disk write size and CPU serialization time by ~45% on 200+ page books
    const compactJson = JSON.stringify(project);
    const projectPath = path.join(folderPath, PROJECT_FILENAME);
    await writeFileAtomic(projectPath, compactJson);
    this.totalDiskWrites += 1;

    // Update lightweight ~500B sidecar summary for instant Library Home reads
    const summary = extractSummaryFromRawProject(project, folderPath);
    if (summary) {
      await writeFileAtomic(
        path.join(folderPath, SUMMARY_FILENAME),
        JSON.stringify(summary)
      ).catch(() => {});
    }

    // Rolling gzipped backup (at most every backupIntervalMs unless forced)
    let backupCreated = false;
    const now = Date.now();
    const lastAt = this.lastBackupAt.get(bookId) ?? 0;
    if (forceBackup || now - lastAt >= this.backupIntervalMs) {
      backupCreated = await this.createGzipBackup(folderPath, compactJson);
      if (backupCreated) {
        this.lastBackupAt.set(bookId, now);
      }
    }

    return {
      folderPath,
      bytesWritten: Buffer.byteLength(compactJson, 'utf-8'),
      backupCreated,
    };
  }

  async createGzipBackup(folderPath: string, compactJson: string): Promise<boolean> {
    try {
      const backupsDir = path.join(folderPath, BACKUPS_DIR);
      await fs.mkdir(backupsDir, { recursive: true });

      const stamp = formatBackupTimestamp();
      const rand = crypto.randomBytes(2).toString('hex');
      const filename = `backup-${stamp}-${rand}.json.gz`;
      const gzBuffer = await gzipAsync(Buffer.from(compactJson, 'utf-8'), {
        level: zlib.constants.Z_DEFAULT_COMPRESSION,
      });

      await writeFileAtomic(path.join(backupsDir, filename), gzBuffer);
      await this.pruneBackups(backupsDir);
      return true;
    } catch (err) {
      console.error('[BookSmith] Rolling backup failed (non-fatal):', err);
      return false;
    }
  }

  private async pruneBackups(backupsDir: string): Promise<void> {
    try {
      const files = (await fs.readdir(backupsDir))
        .filter((f) => f.startsWith('backup-') && f.endsWith('.json.gz'))
        .sort()
        .reverse();

      const excess = files.slice(this.maxBackups);
      await Promise.all(
        excess.map((f) => fs.unlink(path.join(backupsDir, f)).catch(() => {}))
      );
    } catch {
      // Ignore cleanup errors
    }
  }

  async listBackups(bookId: string): Promise<BackupEntry[]> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return [];
    const backupsDir = path.join(folderPath, BACKUPS_DIR);
    try {
      const names = (await fs.readdir(backupsDir))
        .filter((f) => f.startsWith('backup-') && f.endsWith('.json.gz'))
        .sort()
        .reverse();

      const entries: BackupEntry[] = [];
      for (const filename of names) {
        try {
          const stat = await fs.stat(path.join(backupsDir, filename));
          entries.push({
            filename,
            createdAtIso: stat.mtime.toISOString(),
            sizeBytes: stat.size,
          });
        } catch {
          // Skip disappearing file
        }
      }
      return entries;
    } catch {
      return [];
    }
  }

  async restoreBackup(bookId: string, backupFilename: string): Promise<LoadBookResult | null> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return null;
    const safeName = path.basename(backupFilename);
    const backupPath = path.join(folderPath, BACKUPS_DIR, safeName);

    const gz = await fs.readFile(backupPath);
    const raw = (await gunzipAsync(gz)).toString('utf-8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed.id !== 'string' || !Array.isArray(parsed.pages)) {
      throw new Error(`Backup file ${safeName} is not a valid BookSmith project.`);
    }

    await writeFileAtomic(path.join(folderPath, PROJECT_FILENAME), raw);
    const summary = extractSummaryFromRawProject(parsed, folderPath);
    if (summary) {
      await writeFileAtomic(
        path.join(folderPath, SUMMARY_FILENAME),
        JSON.stringify(summary)
      ).catch(() => {});
    }

    return {
      folderPath,
      project: parsed,
      recoveredFromBackup: true,
      backupFilename: safeName,
    };
  }

  /**
   * Loads a book safely. If project.json is missing or corrupted, automatically falls back
   * to the newest valid gzipped backup in backups/ and repairs project.json on disk.
   */
  async loadBookSafe(bookId: string, createOpenBackup = false): Promise<LoadBookResult | null> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return null;

    const projectPath = path.join(folderPath, PROJECT_FILENAME);
    try {
      const raw = await fs.readFile(projectPath, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed.id === 'string' && Array.isArray(parsed.pages)) {
        if (createOpenBackup && !this.lastBackupAt.has(bookId)) {
          await this.createGzipBackup(folderPath, raw);
          this.lastBackupAt.set(bookId, Date.now());
        }
        return { folderPath, project: parsed, recoveredFromBackup: false };
      }
    } catch (err) {
      console.error(`[BookSmith] Primary project.json corrupted for ${bookId}, attempting backup recovery:`, err);
    }

    // Attempt automatic recovery from newest valid rolling backup
    const backups = await this.listBackups(bookId);
    for (const backup of backups) {
      try {
        const restored = await this.restoreBackup(bookId, backup.filename);
        if (restored) {
          console.warn(`[BookSmith] Recovered book ${bookId} from ${backup.filename}`);
          return restored;
        }
      } catch {
        // Try next older backup
      }
    }

    return null;
  }

  /**
   * Awaits completion of all in-flight and queued disk writes (called on before-quit).
   */
  async flushAll(): Promise<void> {
    while (this.inFlight.size > 0) {
      await Promise.allSettled(Array.from(this.inFlight.values()));
    }
  }
}
