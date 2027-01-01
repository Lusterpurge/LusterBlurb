import fs from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import {
  AUTOSAVE_FILENAME,
  AUTOSAVE_META_FILENAME,
  BACKUPS_DIR,
  FONTS_DIR,
  PHOTOS_DIR,
  PREVIEWS_DIR,
  SUMMARY_FILENAME,
  THUMBNAILS_DIR,
  findPrimarySaveFile,
  getBooksmithFilename,
} from './projectStore';
import {
  BookIndex,
  ensureBookDirectories,
  extractSummaryFromRawProject,
  isPathInsideDir,
  normalizeRelativeMediaPath,
  rewriteProjectMediaUrls,
  stripMediaUrlsToRelative,
} from './bookIndex';
import { materializeBundledPhotosInProject } from './bundledAssets';
import {
  AutosaveRecoveryMeta,
  BookVersionKind,
  BookVersionMeta,
  DiffableBook,
  countPlacedPhotos,
} from '../shared/versionDiff';

const gzipAsync = promisify(zlib.gzip);
const gunzipAsync = promisify(zlib.gunzip);

const VERSIONS_INDEX_FILENAME = 'versions-index.json';
const RETRYABLE_FS_CODES = new Set(['EPERM', 'EBUSY', 'EACCES', 'EMFILE']);
export const MAX_MANUAL_SAVES_PER_VERSION = 3;

export interface SaveQueueOptions {
  /** Maximum manual save snapshots retained per version scope (default: 3) */
  maxManualSavesPerVersion?: number;
  /** Legacy option retained for compatibility with older tests */
  backupIntervalMs?: number;
  /** Legacy option retained for compatibility */
  maxBackups?: number;
}

export interface BackupEntry {
  filename: string;
  createdAtIso: string;
  sizeBytes: number;
}

export interface LoadBookResult {
  folderPath: string;
  saveFilePath?: string;
  project: Record<string, unknown>;
  recoveredFromBackup: boolean;
  backupFilename?: string;
  hasAutosaveRecovery?: boolean;
  autosaveMeta?: AutosaveRecoveryMeta;
}

export interface BookDiskSizeEstimate {
  totalBytes: number;
  photoCount: number;
  usesCopyOnWriteHint: boolean;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

export async function copyFileWithCowFallback(srcPath: string, destPath: string): Promise<void> {
  try {
    await fs.copyFile(srcPath, destPath, fsConstants.COPYFILE_FICLONE);
  } catch {
    await fs.copyFile(srcPath, destPath);
  }
}

const ALLOWED_MEDIA_PREFIXES = [`${PHOTOS_DIR}/`, `${PREVIEWS_DIR}/`, `${THUMBNAILS_DIR}/`];

/**
 * Ensures any photo referenced via `luster-media://local?book=<otherFolder>&file=<rel>`
 * has its media files copied into `targetFolderPath` BEFORE `stripMediaUrlsToRelative`
 * strips the source folder path. Prevents broken photo links if photos were staged in
 * a different folder or relinked from another directory.
 */
export async function adoptExternalMediaFilesInProject(
  targetFolderPath: string,
  project: Record<string, unknown>
): Promise<number> {
  if (!Array.isArray(project.photos) || project.photos.length === 0) return 0;

  const resolvedTarget = path.resolve(targetFolderPath);
  const srcBookExistsCache = new Map<string, boolean>();
  const seenCopies = new Set<string>();
  let copiedCount = 0;

  const hasSrcBookDir = async (resolvedSrcBook: string): Promise<boolean> => {
    const cached = srcBookExistsCache.get(resolvedSrcBook);
    if (cached !== undefined) return cached;
    let exists = false;
    try {
      await fs.access(resolvedSrcBook);
      exists = true;
    } catch {
      exists = false;
    }
    srcBookExistsCache.set(resolvedSrcBook, exists);
    return exists;
  };

  const copyIfExternal = async (srcFolder: string, rawRelFile: string): Promise<void> => {
    const relFile = normalizeRelativeMediaPath(rawRelFile);
    if (!relFile || !ALLOWED_MEDIA_PREFIXES.some((prefix) => relFile.startsWith(prefix))) return;
    const resolvedSrcBook = path.resolve(srcFolder);
    const sameFolder =
      process.platform === 'win32'
        ? resolvedSrcBook.toLowerCase() === resolvedTarget.toLowerCase()
        : resolvedSrcBook === resolvedTarget;
    if (sameFolder) return;

    const dedupeKey = `${resolvedSrcBook}\0${relFile}`;
    if (seenCopies.has(dedupeKey)) return;
    seenCopies.add(dedupeKey);

    if (!(await hasSrcBookDir(resolvedSrcBook))) return;

    const resolvedSrcFile = path.resolve(resolvedSrcBook, relFile);
    if (!isPathInsideDir(resolvedSrcBook, resolvedSrcFile)) return;

    const resolvedDestFile = path.resolve(resolvedTarget, relFile);
    if (!isPathInsideDir(resolvedTarget, resolvedDestFile)) return;

    try {
      await fs.access(resolvedDestFile);
      return; // Already present in target book folder
    } catch {
      // Missing in target folder — copy from external source if available
    }

    try {
      await fs.access(resolvedSrcFile);
      await fs.mkdir(path.dirname(resolvedDestFile), { recursive: true });
      await copyFileWithCowFallback(resolvedSrcFile, resolvedDestFile);
      copiedCount += 1;
    } catch {
      // Source file does not exist or cannot be copied
    }
  };

  for (const rawPhoto of project.photos as Array<Record<string, unknown>>) {
    const externalBooks = new Set<string>();
    const urlPairs: Array<{ book: string; file: string }> = [];

    for (const key of ['src', 'previewSrc', 'thumbnailSrc'] as const) {
      const val = rawPhoto[key];
      if (typeof val !== 'string' || !val.startsWith('luster-media://')) continue;
      try {
        const parsed = new URL(val);
        const bookParam = parsed.searchParams.get('book');
        const fileParam = parsed.searchParams.get('file');
        if (bookParam && fileParam && path.resolve(bookParam) !== resolvedTarget) {
          externalBooks.add(bookParam);
          urlPairs.push({ book: bookParam, file: fileParam });
        }
      } catch {
        // Ignore malformed URL
      }
    }

    for (const pair of urlPairs) {
      await copyIfExternal(pair.book, pair.file);
    }

    // Also copy companion relative fields (quarantinedFile/previewFile/thumbnailFile) from any external source book
    for (const extBook of externalBooks) {
      for (const relKey of ['quarantinedFile', 'previewFile', 'thumbnailFile'] as const) {
        const relVal = rawPhoto[relKey];
        if (typeof relVal === 'string' && relVal.length > 0) {
          await copyIfExternal(extBook, relVal);
        }
      }
    }
  }

  return copiedCount;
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
    // Missing dir is 0 bytes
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

/**
 * Computes the active version scope:
 * - 0 before Edition 1 is published (draft)
 * - latestEditionNumber + 1 after Edition 1 is published (e.g. working on Edition 2 Draft)
 */
export function getActiveVersionScope(project: Record<string, unknown>): number {
  const latest =
    typeof project.latestEditionNumber === 'number' && project.latestEditionNumber > 0
      ? project.latestEditionNumber
      : 0;
  return latest === 0 ? 0 : latest + 1;
}

interface PendingJob {
  titleHint: string;
  project: Record<string, unknown>;
  recordManualSnapshot: boolean;
  resolvers: Array<{
    resolve: (result: {
      folderPath: string;
      saveFilePath: string;
      bytesWritten: number;
      backupCreated: boolean;
      savedAtIso: string;
    }) => void;
    reject: (err: unknown) => void;
  }>;
}

/**
 * Single-flight, crash-safe SaveQueue & 3-Tier Version Manager:
 * - Primary save file: `<BookTitle>.booksmith` (plain compact JSON with strictly relative media paths)
 * - Manual Saves: official writes + retains 3 most recent manual saves per version scope
 * - Temporary Autosave: single `backups/autosave.json.gz` strictly for unexpected quit recovery,
 *   NEVER overwriting `.booksmith`, cleared on manual save or clean "Don't Save" exit
 * - Published Editions (permanent linear Ed. 1, Ed. 2...) & Alternate Versions (permanent user-described)
 */
export class SaveQueue {
  private readonly maxManualSavesPerVersion: number;
  private readonly inFlight = new Map<string, Promise<void>>();
  private readonly pending = new Map<string, PendingJob>();

  public totalDiskWrites = 0;

  constructor(
    private readonly bookIndex: BookIndex,
    options: SaveQueueOptions = {}
  ) {
    this.maxManualSavesPerVersion =
      options.maxManualSavesPerVersion ?? MAX_MANUAL_SAVES_PER_VERSION;
  }

  private async resolveSaveFilePath(folderPath: string, titleHint: string): Promise<string> {
    const existing = await findPrimarySaveFile(folderPath);
    if (existing && existing.toLowerCase().endsWith('.booksmith')) {
      return existing;
    }
    // New book or migrating from legacy project.json -> write `<Title>.booksmith`
    return path.join(folderPath, getBooksmithFilename(titleHint));
  }

  /**
   * Explicit manual save: writes `<Title>.booksmith` (with relative photo paths),
   * updates `summary.json`, records a manual save snapshot (keeping 3 most recent per version),
   * and clears any temporary autosave file.
   */
  manualSave(
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>
  ): Promise<{
    folderPath: string;
    saveFilePath: string;
    bytesWritten: number;
    backupCreated: boolean;
    savedAtIso: string;
  }> {
    return this.enqueueSaveInternal(bookId, titleHint, project, true);
  }

  /**
   * Writes official save file. Used by tests/createBook/manual saves.
   */
  enqueueSave(
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>,
    recordManualSnapshot = true
  ): Promise<{
    folderPath: string;
    saveFilePath: string;
    bytesWritten: number;
    backupCreated: boolean;
    savedAtIso: string;
  }> {
    return this.enqueueSaveInternal(bookId, titleHint, project, recordManualSnapshot);
  }

  private enqueueSaveInternal(
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>,
    recordManualSnapshot: boolean
  ): Promise<{
    folderPath: string;
    saveFilePath: string;
    bytesWritten: number;
    backupCreated: boolean;
    savedAtIso: string;
  }> {
    return new Promise((resolve, reject) => {
      const existing = this.pending.get(bookId);
      if (existing) {
        existing.titleHint = titleHint;
        existing.project = project;
        existing.recordManualSnapshot = existing.recordManualSnapshot || recordManualSnapshot;
        existing.resolvers.push({ resolve, reject });
      } else {
        this.pending.set(bookId, {
          titleHint,
          project,
          recordManualSnapshot,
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
        const result = await this.executeManualWrite(
          bookId,
          job.titleHint,
          job.project,
          job.recordManualSnapshot
        );
        for (const r of job.resolvers) r.resolve(result);
      } catch (err) {
        for (const r of job.resolvers) r.reject(err);
      }
    }
  }

  private async executeManualWrite(
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>,
    recordManualSnapshot: boolean
  ): Promise<{
    folderPath: string;
    saveFilePath: string;
    bytesWritten: number;
    backupCreated: boolean;
    savedAtIso: string;
  }> {
    const folderPath = await this.bookIndex.resolveOrCreateFolder(bookId, titleHint);
    await ensureBookDirectories(folderPath);

    const savedAtIso = new Date().toISOString();
    const { project: materializedProject } = await materializeBundledPhotosInProject(
      folderPath,
      project
    );
    await adoptExternalMediaFilesInProject(folderPath, materializedProject);
    const portableProject = stripMediaUrlsToRelative({
      ...materializedProject,
      updatedAt: savedAtIso,
      pendingRecovery: undefined,
    });

    const compactJson = JSON.stringify(portableProject);
    const saveFilePath = await this.resolveSaveFilePath(folderPath, titleHint);
    await writeFileAtomic(saveFilePath, compactJson);
    this.totalDiskWrites += 1;

    const summary = extractSummaryFromRawProject(portableProject, folderPath);
    if (summary) {
      await writeFileAtomic(
        path.join(folderPath, SUMMARY_FILENAME),
        JSON.stringify(summary)
      ).catch(() => {});
    }

    let backupCreated = false;
    if (recordManualSnapshot) {
      const versionScope = getActiveVersionScope(portableProject);
      const label =
        versionScope === 0 ? 'Manual Save (Draft)' : `Manual Save (Ed. ${versionScope} Draft)`;
      const meta = await this.writeSnapshot(folderPath, portableProject, compactJson, {
        kind: 'manual',
        label,
        versionScope,
        pinned: false,
      });
      backupCreated = Boolean(meta);
    }

    // Overwriting/clearing temporary autosave on every manual save
    await this.clearTempAutosaveByFolder(folderPath);

    return {
      folderPath,
      saveFilePath,
      bytesWritten: Buffer.byteLength(compactJson, 'utf-8'),
      backupCreated,
      savedAtIso,
    };
  }

  /**
   * Writes ONLY the temporary recovery autosave (`backups/autosave.json.gz`).
   * NEVER touches the user's official `.booksmith` save file!
   */
  async writeTempAutosave(
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>
  ): Promise<AutosaveRecoveryMeta> {
    const folderPath = await this.bookIndex.resolveOrCreateFolder(bookId, titleHint);
    await ensureBookDirectories(folderPath);

    const backupsDir = path.join(folderPath, BACKUPS_DIR);
    await fs.mkdir(backupsDir, { recursive: true });

    const savedAtIso = new Date().toISOString();
    await adoptExternalMediaFilesInProject(folderPath, project);
    const portableProject = stripMediaUrlsToRelative(project);
    const compactJson = JSON.stringify(portableProject);
    const gzBuffer = await gzipAsync(Buffer.from(compactJson, 'utf-8'), {
      level: zlib.constants.Z_DEFAULT_COMPRESSION,
    });

    await writeFileAtomic(path.join(backupsDir, AUTOSAVE_FILENAME), gzBuffer);

    const meta: AutosaveRecoveryMeta = {
      savedAtIso,
      pageCount: Array.isArray(portableProject.pages) ? portableProject.pages.length : 0,
      placedPhotoCount: countPlacedPhotos(portableProject as unknown as DiffableBook),
      title: typeof portableProject.title === 'string' ? portableProject.title : titleHint,
    };
    await writeFileAtomic(path.join(backupsDir, AUTOSAVE_META_FILENAME), JSON.stringify(meta));
    return meta;
  }

  private async clearTempAutosaveByFolder(folderPath: string): Promise<void> {
    const backupsDir = path.join(folderPath, BACKUPS_DIR);
    await Promise.all([
      fs.unlink(path.join(backupsDir, AUTOSAVE_FILENAME)).catch(() => {}),
      fs.unlink(path.join(backupsDir, AUTOSAVE_META_FILENAME)).catch(() => {}),
    ]);
  }

  async clearTempAutosave(bookId: string): Promise<void> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return;
    await this.clearTempAutosaveByFolder(folderPath);
  }

  private async readTempAutosaveMeta(folderPath: string): Promise<AutosaveRecoveryMeta | null> {
    const backupsDir = path.join(folderPath, BACKUPS_DIR);
    try {
      await fs.access(path.join(backupsDir, AUTOSAVE_FILENAME));
      const raw = await fs.readFile(path.join(backupsDir, AUTOSAVE_META_FILENAME), 'utf-8');
      return JSON.parse(raw) as AutosaveRecoveryMeta;
    } catch {
      return null;
    }
  }

  async recoverAutosave(bookId: string): Promise<LoadBookResult | null> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return null;
    const autosavePath = path.join(folderPath, BACKUPS_DIR, AUTOSAVE_FILENAME);
    try {
      const gz = await fs.readFile(autosavePath);
      const raw = (await gunzipAsync(gz)).toString('utf-8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const hydrated = rewriteProjectMediaUrls(parsed, folderPath);
      return {
        folderPath,
        project: hydrated,
        recoveredFromBackup: true,
        backupFilename: AUTOSAVE_FILENAME,
      };
    } catch {
      return null;
    }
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

    let filesOnDisk: Set<string>;
    try {
      const names = (await fs.readdir(backupsDir)).filter(
        (f) => f.endsWith('.json.gz') && f !== AUTOSAVE_FILENAME
      );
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
        let kind: BookVersionKind = 'manual';
        let label = 'Saved Version';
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
          versionScope: 0,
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
      versionScope?: number;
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
            : metaInput.kind === 'manual'
              ? `manual-v${metaInput.versionScope ?? 0}`
              : metaInput.kind === 'pre-restore'
                ? 'prerestore'
                : metaInput.kind === 'recovery'
                  ? 'recovery'
                  : 'backup';
      const filename = `${prefix}-${stamp}-${rand}.json.gz`;

      // Read index BEFORE writing the new file so reconciliation never duplicates it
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
        versionScope: metaInput.versionScope,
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
      const pruned = await this.pruneSnapshots(folderPath, deduped);
      await this.writeVersionIndex(folderPath, pruned);
      return entry;
    } catch (err) {
      console.error('[BookSmith] Snapshot write failed (non-fatal):', err);
      return null;
    }
  }

  /**
   * Retains ONLY the 3 most recent manual saves per version scope (`versionScope`).
   * Published Editions, Alternate Versions, Pre-Restore, and Recovery snapshots are NEVER auto-pruned.
   */
  private async pruneSnapshots(
    folderPath: string,
    index: BookVersionMeta[]
  ): Promise<BookVersionMeta[]> {
    const backupsDir = path.join(folderPath, BACKUPS_DIR);
    const manualCountByScope = new Map<number, number>();
    const keep: BookVersionMeta[] = [];
    const remove: BookVersionMeta[] = [];

    for (const item of index) {
      if (item.kind === 'manual' && !item.pinned && item.filename.startsWith('manual-')) {
        const scope = item.versionScope ?? 0;
        const seen = manualCountByScope.get(scope) ?? 0;
        if (seen < this.maxManualSavesPerVersion) {
          manualCountByScope.set(scope, seen + 1);
          keep.push(item);
        } else {
          remove.push(item);
        }
      } else {
        keep.push(item);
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

  async listBackups(bookId: string): Promise<BackupEntry[]> {
    const versions = await this.listVersions(bookId);
    return versions.map((v) => ({
      filename: v.filename,
      createdAtIso: v.createdAtIso,
      sizeBytes: v.sizeBytes,
    }));
  }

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

    await adoptExternalMediaFilesInProject(folderPath, project);
    const portableProject = stripMediaUrlsToRelative({
      ...project,
      latestEditionNumber: nextEdition,
      pendingRecovery: undefined,
      updatedAt: new Date().toISOString(),
    });

    const compactJson = JSON.stringify(portableProject);
    const saveFilePath = await this.resolveSaveFilePath(folderPath, titleHint);
    await writeFileAtomic(saveFilePath, compactJson);
    const summary = extractSummaryFromRawProject(portableProject, folderPath);
    if (summary) {
      await writeFileAtomic(path.join(folderPath, SUMMARY_FILENAME), JSON.stringify(summary));
    }

    const meta = await this.writeSnapshot(folderPath, portableProject, compactJson, {
      kind: 'edition',
      label: `Edition ${nextEdition}`,
      description: notes.trim() || undefined,
      editionNumber: nextEdition,
      parentEditionNumber,
      versionScope: nextEdition,
      pinned: true,
    });
    if (!meta) {
      throw new Error('Failed to write Edition snapshot.');
    }

    await this.clearTempAutosaveByFolder(folderPath);

    return {
      meta,
      latestEditionNumber: nextEdition,
      project: rewriteProjectMediaUrls(portableProject, folderPath),
    };
  }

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

    await adoptExternalMediaFilesInProject(folderPath, project);
    const portableProject = stripMediaUrlsToRelative(project);
    const cleanLabel = label.trim() || 'Alternate Version';
    const compactJson = JSON.stringify(portableProject);
    const meta = await this.writeSnapshot(folderPath, portableProject, compactJson, {
      kind: 'alternate',
      label: cleanLabel,
      description: description.trim() || undefined,
      versionScope: getActiveVersionScope(portableProject),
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

    return { meta, project: rewriteProjectMediaUrls(parsed, folderPath) };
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
    const existingSave = await findPrimarySaveFile(folderPath);

    const gz = await fs.readFile(backupPath);
    const raw = (await gunzipAsync(gz)).toString('utf-8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed.id !== 'string' || !Array.isArray(parsed.pages)) {
      throw new Error(`Snapshot file ${safeName} is not a valid BookSmith project.`);
    }

    let preservedMaxEdition =
      typeof parsed.latestEditionNumber === 'number' ? parsed.latestEditionNumber : 0;

    if (createSafetySnapshot && existingSave) {
      try {
        const currentRaw = await fs.readFile(existingSave, 'utf-8');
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
        // Primary file corrupted; continue without pre-restore snapshot
      }
    }

    const versions = await this.readVersionIndex(folderPath);
    for (const v of versions) {
      if (v.kind === 'edition' && v.editionNumber && v.editionNumber > preservedMaxEdition) {
        preservedMaxEdition = v.editionNumber;
      }
    }

    const portableRestored = stripMediaUrlsToRelative({
      ...parsed,
      latestEditionNumber: preservedMaxEdition,
      updatedAt: new Date().toISOString(),
    });
    const finalJson = JSON.stringify(portableRestored);

    const targetSavePath =
      existingSave && existingSave.toLowerCase().endsWith('.booksmith')
        ? existingSave
        : path.join(
            folderPath,
            getBooksmithFilename(
              typeof portableRestored.title === 'string' ? portableRestored.title : bookId
            )
          );

    await writeFileAtomic(targetSavePath, finalJson);
    const summary = extractSummaryFromRawProject(portableRestored, folderPath);
    if (summary) {
      await writeFileAtomic(
        path.join(folderPath, SUMMARY_FILENAME),
        JSON.stringify(summary)
      ).catch(() => {});
    }

    await this.clearTempAutosaveByFolder(folderPath);

    return {
      folderPath,
      saveFilePath: targetSavePath,
      project: rewriteProjectMediaUrls(portableRestored, folderPath),
      recoveredFromBackup: true,
      backupFilename: safeName,
    };
  }

  async restoreBackup(bookId: string, backupFilename: string): Promise<LoadBookResult | null> {
    return this.restoreVersion(bookId, backupFilename, true);
  }

  async promoteRecoveryToMain(bookId: string): Promise<Record<string, unknown> | null> {
    await this.flushAll();
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return null;

    const savePath = await findPrimarySaveFile(folderPath);
    if (!savePath) return null;

    const raw = await fs.readFile(savePath, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const promoted = stripMediaUrlsToRelative({
      ...parsed,
      pendingRecovery: undefined,
      updatedAt: new Date().toISOString(),
    });

    const compact = JSON.stringify(promoted);
    await writeFileAtomic(savePath, compact);
    const summary = extractSummaryFromRawProject(promoted, folderPath);
    if (summary) {
      await writeFileAtomic(path.join(folderPath, SUMMARY_FILENAME), JSON.stringify(summary));
    }
    await this.clearTempAutosaveByFolder(folderPath);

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

    return rewriteProjectMediaUrls(promoted, folderPath);
  }

  /**
   * Loads the official `.booksmith` (or legacy `project.json`) save file and checks whether
   * a temporary `autosave.json.gz` was left behind by an unexpected quit/crash.
   */
  async loadBookSafe(bookId: string): Promise<LoadBookResult | null> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return null;

    const savePath = await findPrimarySaveFile(folderPath);
    if (savePath) {
      try {
        const raw = await fs.readFile(savePath, 'utf-8');
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (parsed && typeof parsed.id === 'string' && Array.isArray(parsed.pages)) {
          const autosaveMeta = await this.readTempAutosaveMeta(folderPath);
          const { project: materialized } = await materializeBundledPhotosInProject(
            folderPath,
            parsed
          );
          if (materialized !== parsed) {
            const portable = stripMediaUrlsToRelative(materialized);
            await writeFileAtomic(savePath, JSON.stringify(portable)).catch(() => {});
          }
          const hydrated = rewriteProjectMediaUrls(materialized, folderPath);
          return {
            folderPath,
            saveFilePath: savePath,
            project: hydrated,
            recoveredFromBackup: false,
            hasAutosaveRecovery: Boolean(autosaveMeta),
            autosaveMeta: autosaveMeta ?? undefined,
          };
        }
      } catch (err) {
        console.error(
          `[BookSmith] Primary save file corrupted for ${bookId}, attempting recovery:`,
          err
        );
      }
    }

    // Fallback 1: temporary autosave if present
    const recoveredAuto = await this.recoverAutosave(bookId);
    if (recoveredAuto) {
      return recoveredAuto;
    }

    // Fallback 2: newest valid snapshot in versions index
    const versions = await this.listVersions(bookId);
    for (const ver of versions) {
      try {
        const restored = await this.restoreVersion(bookId, ver.filename, false);
        if (restored) {
          return restored;
        }
      } catch {
        // Try next older snapshot
      }
    }

    return null;
  }

  /**
   * Re-links a book's photo library folder if the user moved a `.booksmith` file separately.
   */
  async relinkPhotoLibrary(
    bookId: string,
    newLibraryFolderPath: string
  ): Promise<Record<string, unknown> | null> {
    const folderPath = await this.bookIndex.getFolderForBook(bookId);
    if (!folderPath) return null;
    const savePath = await findPrimarySaveFile(folderPath);
    if (!savePath) return null;
    const raw = await fs.readFile(savePath, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return rewriteProjectMediaUrls(parsed, newLibraryFolderPath);
  }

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
      const savePath = await findPrimarySaveFile(srcFolder);
      if (!savePath) throw new Error(`Save file not found in ${srcFolder}.`);
      const raw = await fs.readFile(savePath, 'utf-8');
      sourceProject = JSON.parse(raw) as Record<string, unknown>;
    } else {
      const inspected = await this.inspectVersion(bookId, filename);
      if (!inspected) throw new Error(`Snapshot ${filename} not found.`);
      sourceProject = inspected.project;
    }

    const newBookId = `book_${crypto.randomUUID().slice(0, 8)}`;
    const cleanTitle =
      newTitle.trim() ||
      `${typeof sourceProject.title === 'string' ? sourceProject.title : 'Untitled Book'} (Copy)`;
    const destFolder = await this.bookIndex.resolveOrCreateFolder(newBookId, cleanTitle);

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
    const portableFork = stripMediaUrlsToRelative({
      ...sourceProject,
      id: newBookId,
      title: cleanTitle,
      latestEditionNumber: 0,
      pendingRecovery: undefined,
      createdAt: now,
      updatedAt: now,
    });

    const compactJson = JSON.stringify(portableFork);
    const savePath = path.join(destFolder, getBooksmithFilename(cleanTitle));
    await writeFileAtomic(savePath, compactJson);
    const summary = extractSummaryFromRawProject(portableFork, destFolder);
    if (summary) {
      await writeFileAtomic(path.join(destFolder, SUMMARY_FILENAME), JSON.stringify(summary));
    }

    return {
      newBookId,
      folderPath: destFolder,
      project: rewriteProjectMediaUrls(portableFork, destFolder),
    };
  }

  async flushAll(): Promise<void> {
    while (this.inFlight.size > 0) {
      await Promise.allSettled(Array.from(this.inFlight.values()));
    }
  }
}
