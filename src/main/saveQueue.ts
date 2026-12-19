import fs from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import {
  BACKUPS_DIR,
  FONTS_DIR,
  PHOTOS_DIR,
  PREVIEWS_DIR,
  PROJECT_FILENAME,
  SUMMARY_FILENAME,
  THUMBNAILS_DIR,
} from './projectStore';
import {
  BookIndex,
  ensureBookDirectories,
  extractSummaryFromRawProject,
  rewriteProjectMediaUrls,
} from './bookIndex';
import {
  BookVersionKind,
  BookVersionMeta,
  DiffableBook,
  countPlacedPhotos,
} from '../shared/versionDiff';

const gzipAsync = promisify(zlib.gzip);
const gunzipAsync = promisify(zlib.gunzip);

const VERSIONS_INDEX_FILENAME = 'versions-index.json';
const RETRYABLE_FS_CODES = new Set(['EPERM', 'EBUSY', 'EACCES', 'EMFILE']);

export interface SaveQueueOptions {
  /** Minimum interval between automatic rolling gzip backups (default: 5 minutes) */
  backupIntervalMs?: number;
  /** Maximum rolling AUTO backups retained per book (default: 10). Editions & Alternates are never pruned. */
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

export interface BookDiskSizeEstimate {
  totalBytes: number;
  photoCount: number;
  usesCopyOnWriteHint: boolean;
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

  await fs.unlink(tempPath).catch(() => {});
  throw lastErr;
}

/**
 * Copies a file using OS Copy-on-Write (APFS clonefile on macOS via COPYFILE_FICLONE)
 * with transparent fallback to a full independent byte copy on Windows / non-CoW drives.
 */
export async function copyFileWithCowFallback(srcPath: string, destPath: string): Promise<void> {
  try {
    await fs.copyFile(srcPath, destPath, fsConstants.COPYFILE_FICLONE);
  } catch {
    await fs.copyFile(srcPath, destPath);
  }
}

async function copyDirectoryWithCow(srcDir: string, destDir: string): Promise<void> {
  await fs.mkdir(destDir, { recursive: true });
  let entries;
  try {
    entries = await fs.readdir(srcDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      await copyDirectoryWithCow(srcPath, destPath);
    } else if (entry.isFile()) {
      await copyFileWithCowFallback(srcPath, destPath);
    }
  }
}

async function computeDirSizeBytes(dirPath: string): Promise<number> {
  let total = 0;
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        total += await computeDirSizeBytes(full);
      } else if (entry.isFile()) {
        const stat = await fs.stat(full).catch(() => null);
        if (stat) total += stat.size;
      }
    }
  } catch {
    // Missing directory is 0 bytes
  }
  return total;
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
 * Single-flight, coalescing, crash-safe SaveQueue & 3-Tier Version Manager:
 * - Editions (permanent linear published milestones)
 * - Alternate Versions (permanent user-described branches)
 * - Rolling Auto-Backups (5-minute gzipped snapshots, capped at 10) + Tagged Crash Recovery
 */
export class SaveQueue {
  private readonly backupIntervalMs: number;
  private readonly maxBackups: number;
  private readonly inFlight = new Map<string, Promise<void>>();
  private readonly pending = new Map<string, PendingJob>();
  private readonly lastBackupAt = new Map<string, number>();

  public totalDiskWrites = 0;

  constructor(
    private readonly bookIndex: BookIndex,
    options: SaveQueueOptions = {}
  ) {
    this.backupIntervalMs = options.backupIntervalMs ?? 5 * 60 * 1000;
    this.maxBackups = options.maxBackups ?? 10;
  }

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

    const compactJson = JSON.stringify(project);
    const projectPath = path.join(folderPath, PROJECT_FILENAME);
    await writeFileAtomic(projectPath, compactJson);
    this.totalDiskWrites += 1;

    const summary = extractSummaryFromRawProject(project, folderPath);
    if (summary) {
      await writeFileAtomic(
        path.join(folderPath, SUMMARY_FILENAME),
        JSON.stringify(summary)
      ).catch(() => {});
    }

    let backupCreated = false;
    const now = Date.now();
    const lastAt = this.lastBackupAt.get(bookId) ?? 0;
    if (forceBackup || now - lastAt >= this.backupIntervalMs) {
      const meta = await this.writeSnapshot(folderPath, project, compactJson, {
        kind: 'auto',
        label: 'Automatic Backup',
        pinned: false,
      });
      if (meta) {
        backupCreated = true;
        this.lastBackupAt.set(bookId, now);
      }
    }

    return {
      folderPath,
      bytesWritten: Buffer.byteLength(compactJson, 'utf-8'),
      backupCreated,
    };
  }

  private async readVersionIndex(folderPath: string): Promise<BookVersionMeta[]> {
    const backupsDir = path.join(folderPath, BACKUPS_DIR);
    const indexPath = path.join(backupsDir, VERSIONS_INDEX_FILENAME);
    let indexed: BookVersionMeta[] = [];
    try {
      const raw = await fs.readFile(indexPath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) indexed = parsed as BookVersionMeta[];
    } catch {
      indexed = [];
    }

    // Reconcile with actual files on disk (handles legacy backup-*.json.gz files gracefully)
    let filesOnDisk: Set<string>;
    try {
      const names = (await fs.readdir(backupsDir)).filter((f) => f.endsWith('.json.gz'));
      filesOnDisk = new Set(names);
    } catch {
      return [];
    }

    const validIndexed = indexed.filter((item) => filesOnDisk.has(item.filename));
    const knownFiles = new Set(validIndexed.map((i) => i.filename));

    let migratedAny = validIndexed.length !== indexed.length;
    for (const filename of filesOnDisk) {
      if (knownFiles.has(filename)) continue;
      migratedAny = true;
      try {
        const stat = await fs.stat(path.join(backupsDir, filename));
        const edMatch = /^edition-(\d+)-/.exec(filename);
        let kind: BookVersionKind = 'auto';
        let label = 'Automatic Backup';
        let pinned = false;
        let editionNumber: number | undefined;

        if (edMatch) {
          kind = 'edition';
          editionNumber = Number(edMatch[1]);
          label = `Edition ${editionNumber}`;
          pinned = true;
        } else if (filename.startsWith('alt-')) {
          kind = 'alternate';
          label = 'Alternate Version';
          pinned = true;
        } else if (filename.startsWith('prerestore-')) {
          kind = 'pre-restore';
          label = 'Before Restore';
          pinned = true;
        } else if (filename.startsWith('recovery-')) {
          kind = 'recovery';
          label = 'Recovered Backup';
          pinned = true;
        }

        validIndexed.push({
          id: `ver_${crypto.randomUUID().slice(0, 8)}`,
          filename,
          kind,
          label,
          editionNumber,
          pinned,
          createdAtIso: stat.mtime.toISOString(),
          sizeBytes: stat.size,
          pageCount: 0,
          photoCount: 0,
          placedPhotoCount: 0,
          title: '',
        });
      } catch {
        // Ignore vanishing file
      }
    }

    validIndexed.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    if (migratedAny) {
      await writeFileAtomic(indexPath, JSON.stringify(validIndexed)).catch(() => {});
    }
    return validIndexed;
  }

  private async writeVersionIndex(folderPath: string, list: BookVersionMeta[]): Promise<void> {
    const sorted = [...list].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    const indexPath = path.join(folderPath, BACKUPS_DIR, VERSIONS_INDEX_FILENAME);
    await writeFileAtomic(indexPath, JSON.stringify(sorted));
  }

  private async writeSnapshot(
    folderPath: string,
    project: Record<string, unknown>,
    compactJson: string,
    metaInput: {
      kind: BookVersionKind;
      label: string;
      description?: string;
      editionNumber?: number;
      parentEditionNumber?: number;
      pinned: boolean;
    }
  ): Promise<BookVersionMeta | null> {
    try {
      const backupsDir = path.join(folderPath, BACKUPS_DIR);
      await fs.mkdir(backupsDir, { recursive: true });

      const stamp = formatBackupTimestamp();
      const rand = crypto.randomBytes(2).toString('hex');
      const prefix =
        metaInput.kind === 'edition'
          ? `edition-${metaInput.editionNumber ?? 1}`
          : metaInput.kind === 'alternate'
            ? 'alt'
            : metaInput.kind === 'pre-restore'
              ? 'prerestore'
              : metaInput.kind === 'recovery'
                ? 'recovery'
                : 'backup';
      const filename = `${prefix}-${stamp}-${rand}.json.gz`;

      const index = await this.readVersionIndex(folderPath);

      const gzBuffer = await gzipAsync(Buffer.from(compactJson, 'utf-8'), {
        level: zlib.constants.Z_DEFAULT_COMPRESSION,
      });
      await writeFileAtomic(path.join(backupsDir, filename), gzBuffer);

      const diffable = project as unknown as DiffableBook;
      const entry: BookVersionMeta = {
        id: `ver_${crypto.randomUUID().slice(0, 8)}`,
        filename,
        kind: metaInput.kind,
        label: metaInput.label,
        description: metaInput.description,
        editionNumber: metaInput.editionNumber,
        parentEditionNumber: metaInput.parentEditionNumber,
        pinned: metaInput.pinned,
        createdAtIso: new Date().toISOString(),
        sizeBytes: gzBuffer.byteLength,
        pageCount: Array.isArray(project.pages) ? project.pages.length : 0,
        photoCount: Array.isArray(project.photos) ? project.photos.length : 0,
        placedPhotoCount: countPlacedPhotos(diffable),
        title: typeof project.title === 'string' ? project.title : 'Untitled Book',
      };

      const deduped = index.filter((item) => item.filename !== filename);
      deduped.unshift(entry);
      const pruned = await this.pruneAutoBackups(folderPath, deduped);
      await this.writeVersionIndex(folderPath, pruned);
      return entry;
    } catch (err) {
      console.error('[BookSmith] Snapshot write failed (non-fatal):', err);
      return null;
    }
  }

  /**
   * Prunes ONLY unpinned automatic backups ('auto' / 'open') beyond maxBackups.
   * Permanent Editions, Alternate Versions, Pre-Restore, and Recovery snapshots are NEVER auto-pruned.
   */
  private async pruneAutoBackups(
    folderPath: string,
    index: BookVersionMeta[]
  ): Promise<BookVersionMeta[]> {
    const backupsDir = path.join(folderPath, BACKUPS_DIR);
    let autoSeen = 0;
    const keep: BookVersionMeta[] = [];
    const remove: BookVersionMeta[] = [];

    for (const item of index) {
      const isAutoRotatable =
        !item.pinned &&
        (item.kind === 'auto' || item.kind === 'open') &&
        item.filename.startsWith('backup-');
      if (!isAutoRotatable) {
        keep.push(item);
      } else if (autoSeen < this.maxBackups) {
        autoSeen += 1;
        keep.push(item);
      } else {
        remove.push(item);
      }
    }

    if (remove.length > 0) {
      await Promise.all(
        remove.map((r) => fs.unlink(path.join(backupsDir, r.filename)).catch(() => {}))
      );
    }
    return keep;
  }

  async listVersions(bookId: string): Promise<BookVersionMeta[]> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return [];
    return this.readVersionIndex(folderPath);
  }

  /** Backward-compatible helper returning auto/all backup entries */
  async listBackups(bookId: string): Promise<BackupEntry[]> {
    const versions = await this.listVersions(bookId);
    return versions.map((v) => ({
      filename: v.filename,
      createdAtIso: v.createdAtIso,
      sizeBytes: v.sizeBytes,
    }));
  }

  /**
   * Publishes a permanent linear Edition (Ed. 1 -> Ed. 2 -> Ed. 3...), stamps
   * latestEditionNumber onto project.json & summary.json, and clears pending recovery.
   */
  async publishEdition(
    bookId: string,
    notes: string,
    project: Record<string, unknown>
  ): Promise<{ meta: BookVersionMeta; latestEditionNumber: number; project: Record<string, unknown> }> {
    await this.flushAll();
    const titleHint = typeof project.title === 'string' ? project.title : bookId;
    const folderPath = await this.bookIndex.resolveOrCreateFolder(bookId, titleHint);
    await ensureBookDirectories(folderPath);

    const existing = await this.readVersionIndex(folderPath);
    const highestIndexed = existing.reduce(
      (max, v) => (v.kind === 'edition' && v.editionNumber ? Math.max(max, v.editionNumber) : max),
      0
    );
    const currentEd =
      typeof project.latestEditionNumber === 'number' ? project.latestEditionNumber : 0;
    const nextEdition = Math.max(highestIndexed, currentEd) + 1;
    const parentEditionNumber = nextEdition > 1 ? nextEdition - 1 : undefined;

    const updatedProject: Record<string, unknown> = {
      ...project,
      latestEditionNumber: nextEdition,
      pendingRecovery: undefined,
      updatedAt: new Date().toISOString(),
    };

    const compactJson = JSON.stringify(updatedProject);
    await writeFileAtomic(path.join(folderPath, PROJECT_FILENAME), compactJson);
    const summary = extractSummaryFromRawProject(updatedProject, folderPath);
    if (summary) {
      await writeFileAtomic(path.join(folderPath, SUMMARY_FILENAME), JSON.stringify(summary));
    }

    const meta = await this.writeSnapshot(folderPath, updatedProject, compactJson, {
      kind: 'edition',
      label: `Edition ${nextEdition}`,
      description: notes.trim() || undefined,
      editionNumber: nextEdition,
      parentEditionNumber,
      pinned: true,
    });
    if (!meta) {
      throw new Error('Failed to write Edition snapshot.');
    }

    return { meta, latestEditionNumber: nextEdition, project: updatedProject };
  }

  /**
   * Saves a permanent user-described Alternate Version inside the book folder (zero photo duplication).
   */
  async createAlternateVersion(
    bookId: string,
    label: string,
    description: string,
    project: Record<string, unknown>
  ): Promise<BookVersionMeta> {
    await this.flushAll();
    const titleHint = typeof project.title === 'string' ? project.title : bookId;
    const folderPath = await this.bookIndex.resolveOrCreateFolder(bookId, titleHint);
    await ensureBookDirectories(folderPath);

    const cleanLabel = label.trim() || 'Alternate Version';
    const compactJson = JSON.stringify(project);
    const meta = await this.writeSnapshot(folderPath, project, compactJson, {
      kind: 'alternate',
      label: cleanLabel,
      description: description.trim() || undefined,
      pinned: true,
    });
    if (!meta) {
      throw new Error('Failed to save Alternate Version snapshot.');
    }
    return meta;
  }

  async inspectVersion(
    bookId: string,
    filename: string
  ): Promise<{ meta: BookVersionMeta | null; project: Record<string, unknown> } | null> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return null;
    const safeName = path.basename(filename);
    const backupPath = path.join(folderPath, BACKUPS_DIR, safeName);

    const gz = await fs.readFile(backupPath);
    const raw = (await gunzipAsync(gz)).toString('utf-8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const versions = await this.readVersionIndex(folderPath);
    const meta = versions.find((v) => v.filename === safeName) ?? null;

    return { meta, project: parsed };
  }

  async renameVersion(
    bookId: string,
    filename: string,
    label: string,
    description?: string
  ): Promise<BookVersionMeta | null> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return null;
    const safeName = path.basename(filename);
    const versions = await this.readVersionIndex(folderPath);
    let updated: BookVersionMeta | null = null;
    const next = versions.map((v) => {
      if (v.filename !== safeName) return v;
      updated = {
        ...v,
        label: label.trim() || v.label,
        description: description !== undefined ? description.trim() || undefined : v.description,
      };
      return updated;
    });
    if (updated) {
      await this.writeVersionIndex(folderPath, next);
    }
    return updated;
  }

  async deleteVersion(bookId: string, filename: string): Promise<void> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return;
    const safeName = path.basename(filename);
    const backupsDir = path.join(folderPath, BACKUPS_DIR);
    await fs.unlink(path.join(backupsDir, safeName)).catch(() => {});

    const versions = await this.readVersionIndex(folderPath);
    const next = versions.filter((v) => v.filename !== safeName);
    await this.writeVersionIndex(folderPath, next);
  }

  /**
   * Restores any Edition, Alternate, Backup, or Recovery snapshot safely:
   * automatically writes a permanent 'pre-restore' safety snapshot of current project.json first!
   */
  async restoreVersion(
    bookId: string,
    backupFilename: string,
    createSafetySnapshot = true
  ): Promise<LoadBookResult | null> {
    await this.flushAll();
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return null;

    const safeName = path.basename(backupFilename);
    const backupPath = path.join(folderPath, BACKUPS_DIR, safeName);
    const projectPath = path.join(folderPath, PROJECT_FILENAME);

    // 1. Read and validate target snapshot BEFORE touching project.json
    const gz = await fs.readFile(backupPath);
    const raw = (await gunzipAsync(gz)).toString('utf-8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed.id !== 'string' || !Array.isArray(parsed.pages)) {
      throw new Error(`Snapshot file ${safeName} is not a valid BookSmith project.`);
    }

    // 2. Capture automatic 'pre-restore' snapshot of current working state if valid
    let preservedMaxEdition =
      typeof parsed.latestEditionNumber === 'number' ? parsed.latestEditionNumber : 0;

    if (createSafetySnapshot) {
      try {
        const currentRaw = await fs.readFile(projectPath, 'utf-8');
        const currentParsed = JSON.parse(currentRaw) as Record<string, unknown>;
        if (currentParsed && typeof currentParsed.id === 'string' && Array.isArray(currentParsed.pages)) {
          if (
            typeof currentParsed.latestEditionNumber === 'number' &&
            currentParsed.latestEditionNumber > preservedMaxEdition
          ) {
            preservedMaxEdition = currentParsed.latestEditionNumber;
          }
          await this.writeSnapshot(folderPath, currentParsed, currentRaw, {
            kind: 'pre-restore',
            label: 'Before Restore',
            description: `Automatic safety snapshot taken before restoring ${safeName}`,
            pinned: true,
          });
        }
      } catch {
        // Current project.json was corrupted — proceed cleanly without pre-restore snapshot
      }
    }

    // Keep highest published edition number intact across rollbacks
    const versions = await this.readVersionIndex(folderPath);
    for (const v of versions) {
      if (v.kind === 'edition' && v.editionNumber && v.editionNumber > preservedMaxEdition) {
        preservedMaxEdition = v.editionNumber;
      }
    }

    const restoredProject: Record<string, unknown> = {
      ...parsed,
      latestEditionNumber: preservedMaxEdition,
      updatedAt: new Date().toISOString(),
    };
    const finalJson = JSON.stringify(restoredProject);

    await writeFileAtomic(projectPath, finalJson);
    const summary = extractSummaryFromRawProject(restoredProject, folderPath);
    if (summary) {
      await writeFileAtomic(
        path.join(folderPath, SUMMARY_FILENAME),
        JSON.stringify(summary)
      ).catch(() => {});
    }

    return {
      folderPath,
      project: restoredProject,
      recoveredFromBackup: true,
      backupFilename: safeName,
    };
  }

  /** Backward-compatible alias */
  async restoreBackup(bookId: string, backupFilename: string): Promise<LoadBookResult | null> {
    return this.restoreVersion(bookId, backupFilename, true);
  }

  /**
   * Officially rolls a tagged Recovery state into the main book version.
   */
  async promoteRecoveryToMain(bookId: string): Promise<Record<string, unknown> | null> {
    await this.flushAll();
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return null;

    const projectPath = path.join(folderPath, PROJECT_FILENAME);
    const raw = await fs.readFile(projectPath, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const promoted: Record<string, unknown> = {
      ...parsed,
      pendingRecovery: undefined,
      updatedAt: new Date().toISOString(),
    };

    const compact = JSON.stringify(promoted);
    await writeFileAtomic(projectPath, compact);
    const summary = extractSummaryFromRawProject(promoted, folderPath);
    if (summary) {
      await writeFileAtomic(path.join(folderPath, SUMMARY_FILENAME), JSON.stringify(summary));
    }

    // Tag any recovery version metadata entries as rolled into main
    const versions = await this.readVersionIndex(folderPath);
    let touched = false;
    const nextVersions = versions.map((v) => {
      if (v.kind === 'recovery' && !v.description?.includes('[Rolled into Main]')) {
        touched = true;
        return {
          ...v,
          description: `${v.description ? v.description + ' · ' : ''}[Rolled into Main]`,
        };
      }
      return v;
    });
    if (touched) {
      await this.writeVersionIndex(folderPath, nextVersions);
    }

    return promoted;
  }

  /**
   * Loads a book safely. If project.json is missing or corrupted, recovers from the newest valid
   * snapshot, tags a 'recovery' entry + pendingRecovery flag so the user can inspect and roll it in.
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
          await this.writeSnapshot(folderPath, parsed, raw, {
            kind: 'open',
            label: 'Session Start Backup',
            pinned: false,
          });
          this.lastBackupAt.set(bookId, Date.now());
        }
        return { folderPath, project: parsed, recoveredFromBackup: false };
      }
    } catch (err) {
      console.error(
        `[BookSmith] Primary project.json corrupted for ${bookId}, attempting backup recovery:`,
        err
      );
    }

    const versions = await this.listVersions(bookId);
    for (const ver of versions) {
      try {
        const restored = await this.restoreVersion(bookId, ver.filename, false);
        if (restored) {
          const taggedProject: Record<string, unknown> = {
            ...restored.project,
            pendingRecovery: {
              recoveredAtIso: new Date().toISOString(),
              sourceFilename: ver.filename,
              sourceLabel: ver.label,
            },
          };
          const taggedJson = JSON.stringify(taggedProject);
          await writeFileAtomic(projectPath, taggedJson);
          const summary = extractSummaryFromRawProject(taggedProject, folderPath);
          if (summary) {
            await writeFileAtomic(
              path.join(folderPath, SUMMARY_FILENAME),
              JSON.stringify(summary)
            ).catch(() => {});
          }
          await this.writeSnapshot(folderPath, taggedProject, taggedJson, {
            kind: 'recovery',
            label: `Recovered (${ver.label})`,
            description: `Automatically recovered from ${ver.filename}`,
            pinned: true,
          });
          console.warn(`[BookSmith] Recovered book ${bookId} from ${ver.filename}`);
          return {
            folderPath,
            project: taggedProject,
            recoveredFromBackup: true,
            backupFilename: ver.filename,
          };
        }
      } catch {
        // Try next older snapshot
      }
    }

    return null;
  }

  /**
   * Estimates the disk footprint of a book's quarantined media for the Separate Copy warning dialog.
   */
  async estimateBookDiskSize(bookId: string): Promise<BookDiskSizeEstimate> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) {
      return { totalBytes: 0, photoCount: 0, usesCopyOnWriteHint: process.platform === 'darwin' };
    }
    const [photosBytes, previewsBytes, thumbsBytes, fontsBytes] = await Promise.all([
      computeDirSizeBytes(path.join(folderPath, PHOTOS_DIR)),
      computeDirSizeBytes(path.join(folderPath, PREVIEWS_DIR)),
      computeDirSizeBytes(path.join(folderPath, THUMBNAILS_DIR)),
      computeDirSizeBytes(path.join(folderPath, FONTS_DIR)),
    ]);

    let photoCount = 0;
    try {
      const files = await fs.readdir(path.join(folderPath, PHOTOS_DIR));
      photoCount = files.length;
    } catch {
      photoCount = 0;
    }

    return {
      totalBytes: photosBytes + previewsBytes + thumbsBytes + fontsBytes,
      photoCount,
      usesCopyOnWriteHint: process.platform === 'darwin',
    };
  }

  /**
   * Forks any version (or 'current') into a brand-new independent book folder on the My Books shelf.
   * Uses APFS Copy-on-Write on macOS (COPYFILE_FICLONE) with full byte-copy fallback on Windows.
   */
  async forkVersionToNewBook(
    bookId: string,
    filename: string,
    newTitle: string
  ): Promise<{ newBookId: string; folderPath: string; project: Record<string, unknown> }> {
    await this.flushAll();
    const srcFolder = await this.bookIndex.getFolderForBook(bookId);
    if (!srcFolder) {
      throw new Error(`Source book ${bookId} not found.`);
    }

    let sourceProject: Record<string, unknown>;
    if (filename === 'current') {
      const raw = await fs.readFile(path.join(srcFolder, PROJECT_FILENAME), 'utf-8');
      sourceProject = JSON.parse(raw) as Record<string, unknown>;
    } else {
      const inspected = await this.inspectVersion(bookId, filename);
      if (!inspected) {
        throw new Error(`Snapshot ${filename} not found.`);
      }
      sourceProject = inspected.project;
    }

    const newBookId = `book_${crypto.randomUUID().slice(0, 8)}`;
    const cleanTitle =
      newTitle.trim() ||
      `${typeof sourceProject.title === 'string' ? sourceProject.title : 'Untitled Book'} (Copy)`;
    const destFolder = await this.bookIndex.resolveOrCreateFolder(newBookId, cleanTitle);

    // Independently clone media folders using APFS CoW on macOS / full copy on Windows
    await Promise.all([
      copyDirectoryWithCow(path.join(srcFolder, PHOTOS_DIR), path.join(destFolder, PHOTOS_DIR)),
      copyDirectoryWithCow(path.join(srcFolder, PREVIEWS_DIR), path.join(destFolder, PREVIEWS_DIR)),
      copyDirectoryWithCow(
        path.join(srcFolder, THUMBNAILS_DIR),
        path.join(destFolder, THUMBNAILS_DIR)
      ),
      copyDirectoryWithCow(path.join(srcFolder, FONTS_DIR), path.join(destFolder, FONTS_DIR)),
    ]);

    const now = new Date().toISOString();
    const forkedProject = rewriteProjectMediaUrls(
      {
        ...sourceProject,
        id: newBookId,
        title: cleanTitle,
        latestEditionNumber: 0,
        pendingRecovery: undefined,
        createdAt: now,
        updatedAt: now,
      },
      destFolder
    );

    const compactJson = JSON.stringify(forkedProject);
    await writeFileAtomic(path.join(destFolder, PROJECT_FILENAME), compactJson);
    const summary = extractSummaryFromRawProject(forkedProject, destFolder);
    if (summary) {
      await writeFileAtomic(path.join(destFolder, SUMMARY_FILENAME), JSON.stringify(summary));
    }

    return { newBookId, folderPath: destFolder, project: forkedProject };
  }

  async flushAll(): Promise<void> {
    while (this.inFlight.size > 0) {
      await Promise.allSettled(Array.from(this.inFlight.values()));
    }
  }
}
