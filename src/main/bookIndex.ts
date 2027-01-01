import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  BACKUPS_DIR,
  EXPORTS_DIR,
  FONTS_DIR,
  PHOTOS_DIR,
  PREVIEWS_DIR,
  PROJECT_FILENAME,
  SUMMARY_FILENAME,
  THUMBNAILS_DIR,
  findPrimarySaveFile,
} from './projectStore';

export interface FastBookSummary {
  id: string;
  folderPath: string;
  title: string;
  subtitle: string;
  author: string;
  formatId: string;
  coverType: string;
  paperType: string;
  themeId: string;
  themeSelection?: Record<string, unknown>;
  isSetupDraft?: boolean;
  setupDraftTab?: string;
  pageCount: number;
  photoCount: number;
  latestEditionNumber: number;
  hasPendingRecovery?: boolean;
  updatedAt: string;
  coverThumbnailSrc: string | null;
}

const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function sanitizeFolderSlug(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, '-')
    .replace(/[. ]+$/g, '')
    .slice(0, 64)
    .replace(/[. -]+$/g, '');
  if (!cleaned) return 'Untitled-Book';
  return WINDOWS_RESERVED_NAMES.test(cleaned) ? `${cleaned}-Book` : cleaned;
}

/**
 * Cross-platform path containment guard (handles Windows drive-letter case differences cleanly).
 */
export function isPathInsideDir(parentDir: string, candidatePath: string): boolean {
  const resolvedParent = path.resolve(parentDir);
  const resolvedCandidate = path.resolve(candidatePath);
  const normParent =
    process.platform === 'win32' ? resolvedParent.toLowerCase() : resolvedParent;
  const normCandidate =
    process.platform === 'win32' ? resolvedCandidate.toLowerCase() : resolvedCandidate;
  const rel = path.relative(normParent, normCandidate);
  return rel.length > 0 && !rel.startsWith('..') && !path.isAbsolute(rel);
}

export function normalizeRelativeMediaPath(val: string): string | null {
  const slashNormalized = val.replace(/\\/g, '/');
  if (
    slashNormalized.startsWith('photos/') ||
    slashNormalized.startsWith('previews/') ||
    slashNormalized.startsWith('thumbnails/')
  ) {
    return slashNormalized;
  }
  return null;
}

export async function ensureBookDirectories(folderPath: string): Promise<void> {
  await Promise.all([
    fs.mkdir(path.join(folderPath, PHOTOS_DIR), { recursive: true }),
    fs.mkdir(path.join(folderPath, PREVIEWS_DIR), { recursive: true }),
    fs.mkdir(path.join(folderPath, THUMBNAILS_DIR), { recursive: true }),
    fs.mkdir(path.join(folderPath, BACKUPS_DIR), { recursive: true }),
    fs.mkdir(path.join(folderPath, FONTS_DIR), { recursive: true }),
    fs.mkdir(path.join(folderPath, EXPORTS_DIR), { recursive: true }),
  ]);
}

export function resolveMediaUrlForFolder(
  relOrUrl: unknown,
  folderPath: string,
  cacheBust?: string
): string | null {
  if (typeof relOrUrl !== 'string' || relOrUrl.length === 0) return null;
  if (relOrUrl.startsWith('luster-media://')) {
    try {
      const parsed = new URL(relOrUrl);
      parsed.searchParams.set('book', folderPath);
      if (cacheBust) parsed.searchParams.set('v', cacheBust);
      return parsed.toString();
    } catch {
      return relOrUrl;
    }
  }
  const normalizedRel = normalizeRelativeMediaPath(relOrUrl);
  if (normalizedRel) {
    const params = new URLSearchParams({ book: folderPath, file: normalizedRel });
    if (cacheBust) params.set('v', cacheBust);
    return `luster-media://local?${params.toString()}`;
  }
  return relOrUrl;
}

export function extractSummaryFromRawProject(
  project: Record<string, unknown>,
  folderPath: string
): FastBookSummary | null {
  const id = typeof project.id === 'string' ? project.id : null;
  const title =
    typeof project.title === 'string'
      ? project.title
      : typeof (project.settings as Record<string, unknown> | undefined)?.title === 'string'
        ? ((project.settings as Record<string, unknown>).title as string)
        : null;
  const pages = Array.isArray(project.pages) ? project.pages : null;
  if (!id || !title || !pages) return null;

  const photos = Array.isArray(project.photos)
    ? (project.photos as Array<Record<string, unknown>>)
    : [];
  const cover = (project.cover as Record<string, unknown> | undefined) ?? {};
  const studio = (cover.studio as Record<string, unknown> | undefined) ?? undefined;
  const frontPhotoId =
    (typeof studio?.photoId === 'string' ? studio.photoId : null) ??
    (typeof cover.frontPhotoId === 'string' ? cover.frontPhotoId : null);
  const coverPhoto =
    (frontPhotoId ? photos.find((p) => p.id === frontPhotoId) : undefined) ?? photos[0];
  const rawCoverCandidate = coverPhoto
    ? coverPhoto.thumbnailFile ??
      coverPhoto.thumbnailSrc ??
      coverPhoto.previewFile ??
      coverPhoto.previewSrc ??
      coverPhoto.quarantinedFile ??
      coverPhoto.src
    : null;
  const coverThumbnailSrc =
    typeof rawCoverCandidate === 'string' && rawCoverCandidate.length > 0
      ? rawCoverCandidate
      : null;

  const latestEditionNumber =
    typeof project.latestEditionNumber === 'number' && project.latestEditionNumber > 0
      ? project.latestEditionNumber
      : 0;

  const setupDraft = (project.setupDraft as Record<string, unknown> | undefined) ?? undefined;
  const isSetupDraft = Boolean(setupDraft?.isDraft);
  const setupDraftTab =
    typeof setupDraft?.lastTab === 'string' ? setupDraft.lastTab : undefined;
  const themeSelection =
    project.themeSelection && typeof project.themeSelection === 'object'
      ? (project.themeSelection as Record<string, unknown>)
      : undefined;

  return {
    id,
    folderPath,
    title,
    subtitle: typeof project.subtitle === 'string' ? project.subtitle : '',
    author: typeof project.author === 'string' ? project.author : '',
    formatId: typeof project.formatId === 'string' ? project.formatId : '10x8',
    coverType:
      typeof project.coverType === 'string' ? project.coverType : 'hardcover-dust-jacket',
    paperType: typeof project.paperType === 'string' ? project.paperType : 'proline-uncoated',
    themeId: typeof project.themeId === 'string' ? project.themeId : 'modern-gallery',
    ...(themeSelection ? { themeSelection } : {}),
    ...(isSetupDraft ? { isSetupDraft: true } : {}),
    ...(setupDraftTab ? { setupDraftTab } : {}),
    pageCount: pages.length,
    photoCount: photos.length,
    latestEditionNumber,
    hasPendingRecovery: Boolean(project.pendingRecovery),
    updatedAt:
      typeof project.updatedAt === 'string'
        ? project.updatedAt
        : typeof project.updatedAtIso === 'string'
          ? project.updatedAtIso
          : new Date().toISOString(),
    coverThumbnailSrc,
  };
}

/**
 * Strips absolute folder paths before saving to `.booksmith` / `project.json` so moving a book
 * folder across drives or between macOS and Windows never breaks photo links.
 */
export function stripMediaUrlsToRelative(
  project: Record<string, unknown>
): Record<string, unknown> {
  if (!Array.isArray(project.photos)) return project;

  const toRel = (val: unknown): string | undefined => {
    if (typeof val !== 'string' || val.length === 0) return undefined;
    if (val.startsWith('luster-media://')) {
      try {
        const parsed = new URL(val);
        const fileParam = parsed.searchParams.get('file');
        return fileParam ? (normalizeRelativeMediaPath(fileParam) ?? fileParam) : undefined;
      } catch {
        return undefined;
      }
    }
    return normalizeRelativeMediaPath(val) ?? undefined;
  };

  return {
    ...project,
    photos: (project.photos as Array<Record<string, unknown>>).map((p) => {
      // Prefer the active URL's relative path FIRST so replacing/restoring a photo
      // never gets reverted back to a stale previewFile/thumbnailFile on save.
      const quarantinedFile =
        toRel(p.src) ??
        (typeof p.quarantinedFile === 'string' && p.quarantinedFile.length > 0
          ? p.quarantinedFile
          : undefined);
      const previewFile =
        toRel(p.previewSrc) ??
        (typeof p.previewFile === 'string' && p.previewFile.length > 0
          ? p.previewFile
          : undefined);
      const thumbnailFile =
        toRel(p.thumbnailSrc) ??
        (typeof p.thumbnailFile === 'string' && p.thumbnailFile.length > 0
          ? p.thumbnailFile
          : undefined);

      // Keep built-in demo asset URLs / data URLs untouched; replace luster-media:// with clean relative paths
      const cleanSrc =
        typeof p.src === 'string' && p.src.startsWith('luster-media://')
          ? quarantinedFile ?? p.src
          : p.src;
      const cleanPreview =
        typeof p.previewSrc === 'string' && p.previewSrc.startsWith('luster-media://')
          ? previewFile ?? p.previewSrc
          : p.previewSrc;
      const cleanThumb =
        typeof p.thumbnailSrc === 'string' && p.thumbnailSrc.startsWith('luster-media://')
          ? thumbnailFile ?? p.thumbnailSrc
          : p.thumbnailSrc;

      return {
        ...p,
        ...(quarantinedFile ? { quarantinedFile } : {}),
        ...(previewFile ? { previewFile } : {}),
        ...(thumbnailFile ? { thumbnailFile } : {}),
        src: cleanSrc,
        ...(cleanPreview ? { previewSrc: cleanPreview } : {}),
        thumbnailSrc: cleanThumb,
      };
    }),
  };
}

/**
 * Rewrites relative photo paths (or stale luster-media:// URLs) inside a project's photos array
 * to point dynamically to the active folderPath on the current machine/drive.
 */
export function rewriteProjectMediaUrls(
  project: Record<string, unknown>,
  newFolderPath: string
): Record<string, unknown> {
  if (!Array.isArray(project.photos)) return project;

  const toMedia = (relOrUrl: unknown): unknown => {
    if (typeof relOrUrl !== 'string' || relOrUrl.length === 0) return relOrUrl;
    if (relOrUrl.startsWith('luster-media://')) {
      try {
        const parsed = new URL(relOrUrl);
        parsed.searchParams.set('book', newFolderPath);
        return parsed.toString();
      } catch {
        return relOrUrl;
      }
    }
    const normalizedRel = normalizeRelativeMediaPath(relOrUrl);
    if (normalizedRel) {
      const params = new URLSearchParams({ book: newFolderPath, file: normalizedRel });
      return `luster-media://local?${params.toString()}`;
    }
    return relOrUrl;
  };

  return {
    ...project,
    photos: (project.photos as Array<Record<string, unknown>>).map((p) => {
      const srcVal = p.quarantinedFile ?? p.src;
      const prevVal = p.previewFile ?? p.previewSrc ?? srcVal;
      const thumbVal = p.thumbnailFile ?? p.thumbnailSrc ?? srcVal;
      return {
        ...p,
        src: toMedia(srcVal),
        previewSrc: toMedia(prevVal),
        thumbnailSrc: toMedia(thumbVal),
      };
    }),
  };
}

/**
 * In-memory bookId -> folderPath index backed by lightweight summary.json sidecars.
 * Automatically guards against duplicate bookId collisions (e.g. external Finder/Explorer copies).
 */
export class BookIndex {
  private readonly idToFolder = new Map<string, string>();
  private hydrated = false;
  private hydratePromise: Promise<void> | null = null;

  constructor(private readonly booksRootDir: string) {}

  getRootDir(): string {
    return this.booksRootDir;
  }

  private async resolveDuplicateIdCollision(
    folderPath: string,
    existingFolderPath: string
  ): Promise<string | null> {
    const projectPath =
      (await findPrimarySaveFile(folderPath)) ?? path.join(folderPath, PROJECT_FILENAME);
    try {
      const raw = await fs.readFile(projectPath, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const newId = `book_${crypto.randomUUID().slice(0, 8)}`;

      // Append "(Copy)" if the title is identical to the existing folder's book
      let nextTitle = typeof parsed.title === 'string' ? parsed.title : path.basename(folderPath);
      try {
        const existingRaw = await fs.readFile(
          path.join(existingFolderPath, SUMMARY_FILENAME),
          'utf-8'
        );
        const existingSummary = JSON.parse(existingRaw) as { title?: string };
        if (existingSummary?.title === nextTitle && !nextTitle.endsWith('(Copy)')) {
          nextTitle = `${nextTitle} (Copy)`;
        }
      } catch {
        // Ignore if summary missing
      }

      const updated = rewriteProjectMediaUrls(
        {
          ...parsed,
          id: newId,
          title: nextTitle,
          updatedAt: new Date().toISOString(),
        },
        folderPath
      );

      await fs.writeFile(projectPath, JSON.stringify(updated), 'utf-8');
      const summary = extractSummaryFromRawProject(updated, folderPath);
      if (summary) {
        await fs.writeFile(
          path.join(folderPath, SUMMARY_FILENAME),
          JSON.stringify(summary),
          'utf-8'
        );
      }
      return newId;
    } catch {
      return null;
    }
  }

  async hydrate(force = false): Promise<void> {
    if (this.hydrated && !force) return;
    if (this.hydratePromise) {
      if (!force) {
        return this.hydratePromise;
      }
      await this.hydratePromise;
    }
    const run = this.performHydrate();
    this.hydratePromise = run;
    try {
      await run;
    } finally {
      if (this.hydratePromise === run) {
        this.hydratePromise = null;
      }
    }
  }

  private async performHydrate(): Promise<void> {
    await fs.mkdir(this.booksRootDir, { recursive: true });
    const previousEntries = Array.from(this.idToFolder.entries());
    this.idToFolder.clear();

    const entries = (await fs.readdir(this.booksRootDir, { withFileTypes: true }))
      .filter((e) => e.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const folderPath = path.join(this.booksRootDir, entry.name);
      let detectedId: string | null = null;

      try {
        const raw = await fs.readFile(path.join(folderPath, SUMMARY_FILENAME), 'utf-8');
        const parsed = JSON.parse(raw) as { id?: string };
        if (typeof parsed?.id === 'string') detectedId = parsed.id;
      } catch {
        // Fall back to project.json
      }

      if (!detectedId) {
        try {
          const savePath = await findPrimarySaveFile(folderPath);
          if (savePath) {
            const raw = await fs.readFile(savePath, 'utf-8');
            const parsed = JSON.parse(raw) as Record<string, unknown>;
            if (typeof parsed?.id === 'string') detectedId = parsed.id;
          }
        } catch {
          // Skip non-project folder
        }
      }

      if (!detectedId) continue;

      const existingFolder = this.idToFolder.get(detectedId);
      if (existingFolder && path.resolve(existingFolder) !== path.resolve(folderPath)) {
        // External duplicate folder detected (e.g. Finder/Explorer copy or Time Machine restore)
        const reassignedId = await this.resolveDuplicateIdCollision(folderPath, existingFolder);
        if (reassignedId) {
          this.idToFolder.set(reassignedId, folderPath);
        }
      } else {
        this.idToFolder.set(detectedId, folderPath);
      }
    }

    // Preserve in-memory mappings for newly staged book folders that have imported photos
    // before their first .booksmith or summary.json file is written to disk.
    const claimedFolders = new Set(
      Array.from(this.idToFolder.values()).map((p) => path.resolve(p))
    );
    for (const [prevId, prevFolder] of previousEntries) {
      if (this.idToFolder.has(prevId)) continue;
      const resolvedPrev = path.resolve(prevFolder);
      if (claimedFolders.has(resolvedPrev)) continue;
      try {
        await fs.access(prevFolder);
        this.idToFolder.set(prevId, prevFolder);
        claimedFolders.add(resolvedPrev);
      } catch {
        // Folder was removed from disk
      }
    }

    this.hydrated = true;
  }

  async getFolderForBook(bookId: string): Promise<string | null> {
    await this.hydrate();
    const cached = this.idToFolder.get(bookId);
    if (cached) {
      try {
        await fs.access(cached);
        return cached;
      } catch {
        this.idToFolder.delete(bookId);
      }
    }
    await this.hydrate(true);
    return this.idToFolder.get(bookId) ?? null;
  }

  async resolveOrCreateFolder(bookId: string, titleHint?: string): Promise<string> {
    const existing = await this.getFolderForBook(bookId);
    if (existing) {
      await ensureBookDirectories(existing);
      return existing;
    }

    await fs.mkdir(this.booksRootDir, { recursive: true });
    const baseName = sanitizeFolderSlug(titleHint || bookId);
    let candidate = path.join(this.booksRootDir, baseName);
    let suffix = 2;
    while (true) {
      try {
        await fs.access(candidate);
        candidate = path.join(this.booksRootDir, `${baseName}-${suffix}`);
        suffix += 1;
      } catch {
        break;
      }
    }
    await ensureBookDirectories(candidate);
    this.idToFolder.set(bookId, candidate);
    return candidate;
  }

  registerFolder(bookId: string, folderPath: string): void {
    this.idToFolder.set(bookId, folderPath);
  }

  unregisterBook(bookId: string): void {
    this.idToFolder.delete(bookId);
  }

  async listSummaries(): Promise<FastBookSummary[]> {
    await this.hydrate(true);
    const snapshot = Array.from(this.idToFolder.entries());

    const results = await Promise.all(
      snapshot.map(async ([bookId, folderPath]): Promise<FastBookSummary | null> => {
        const summaryPath = path.join(folderPath, SUMMARY_FILENAME);
        try {
          const raw = await fs.readFile(summaryPath, 'utf-8');
          const parsed = JSON.parse(raw) as FastBookSummary;
          if (parsed && typeof parsed.id === 'string' && typeof parsed.title === 'string') {
            return {
              ...parsed,
              coverThumbnailSrc: resolveMediaUrlForFolder(
                parsed.coverThumbnailSrc,
                folderPath,
                parsed.updatedAt
              ),
              latestEditionNumber:
                typeof parsed.latestEditionNumber === 'number' ? parsed.latestEditionNumber : 0,
              folderPath,
            };
          }
        } catch {
          // Legacy book without summary.json — read primary save file once and backfill summary.json
        }

        try {
          const savePath = await findPrimarySaveFile(folderPath);
          if (!savePath) {
            // Folder may be a newly staged book importing photos before its first save;
            // omit from shelf summaries without evicting its in-memory idToFolder mapping.
            return null;
          }
          const rawProj = await fs.readFile(savePath, 'utf-8');
          const parsedProj = JSON.parse(rawProj) as Record<string, unknown>;
          const summary = extractSummaryFromRawProject(parsedProj, folderPath);
          if (summary) {
            await fs
              .writeFile(summaryPath, JSON.stringify(summary), 'utf-8')
              .catch(() => {});
            return {
              ...summary,
              coverThumbnailSrc: resolveMediaUrlForFolder(
                summary.coverThumbnailSrc,
                folderPath,
                summary.updatedAt
              ),
            };
          }
          this.idToFolder.delete(bookId);
        } catch {
          // Skip broken directory (recovery happens on explicit open)
        }
        return null;
      })
    );

    const summaries = results.filter((s): s is FastBookSummary => s !== null);
    summaries.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    return summaries;
  }
}
