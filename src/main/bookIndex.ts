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
  pageCount: number;
  photoCount: number;
  latestEditionNumber: number;
  hasPendingRecovery?: boolean;
  updatedAt: string;
  coverThumbnailSrc: string | null;
}

export function sanitizeFolderSlug(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 64);
  return cleaned || 'Untitled-Book';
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
  const frontPhotoId = typeof cover.frontPhotoId === 'string' ? cover.frontPhotoId : null;
  const coverPhoto =
    (frontPhotoId ? photos.find((p) => p.id === frontPhotoId) : undefined) ?? photos[0];
  const coverThumbnailSrc =
    coverPhoto && typeof coverPhoto.thumbnailSrc === 'string'
      ? coverPhoto.thumbnailSrc
      : null;

  const latestEditionNumber =
    typeof project.latestEditionNumber === 'number' && project.latestEditionNumber > 0
      ? project.latestEditionNumber
      : 0;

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
 * Rewrites luster-media:// URLs inside a project's photos array so they point
 * to the project's actual folderPath (used when forking or resolving copied folders).
 */
export function rewriteProjectMediaUrls(
  project: Record<string, unknown>,
  newFolderPath: string
): Record<string, unknown> {
  if (!Array.isArray(project.photos)) return project;
  const rewriteUrl = (val: unknown): unknown => {
    if (typeof val !== 'string' || !val.startsWith('luster-media://')) return val;
    try {
      const parsed = new URL(val);
      parsed.searchParams.set('book', newFolderPath);
      return parsed.toString();
    } catch {
      return val;
    }
  };

  return {
    ...project,
    photos: (project.photos as Array<Record<string, unknown>>).map((p) => ({
      ...p,
      src: rewriteUrl(p.src),
      previewSrc: rewriteUrl(p.previewSrc),
      thumbnailSrc: rewriteUrl(p.thumbnailSrc),
    })),
  };
}

/**
 * In-memory bookId -> folderPath index backed by lightweight summary.json sidecars.
 * Automatically guards against duplicate bookId collisions (e.g. external Finder/Explorer copies).
 */
export class BookIndex {
  private readonly idToFolder = new Map<string, string>();
  private hydrated = false;

  constructor(private readonly booksRootDir: string) {}

  getRootDir(): string {
    return this.booksRootDir;
  }

  private async resolveDuplicateIdCollision(
    folderPath: string,
    existingFolderPath: string
  ): Promise<string | null> {
    const projectPath = path.join(folderPath, PROJECT_FILENAME);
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
    await fs.mkdir(this.booksRootDir, { recursive: true });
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
          const raw = await fs.readFile(path.join(folderPath, PROJECT_FILENAME), 'utf-8');
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          if (typeof parsed?.id === 'string') detectedId = parsed.id;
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
    const summaries: FastBookSummary[] = [];

    for (const [bookId, folderPath] of this.idToFolder.entries()) {
      const summaryPath = path.join(folderPath, SUMMARY_FILENAME);
      try {
        const raw = await fs.readFile(summaryPath, 'utf-8');
        const parsed = JSON.parse(raw) as FastBookSummary;
        if (parsed && typeof parsed.id === 'string' && typeof parsed.title === 'string') {
          summaries.push({
            ...parsed,
            latestEditionNumber:
              typeof parsed.latestEditionNumber === 'number' ? parsed.latestEditionNumber : 0,
            folderPath,
          });
          continue;
        }
      } catch {
        // Legacy book without summary.json — read project.json once and backfill summary.json
      }

      try {
        const rawProj = await fs.readFile(path.join(folderPath, PROJECT_FILENAME), 'utf-8');
        const parsedProj = JSON.parse(rawProj) as Record<string, unknown>;
        const summary = extractSummaryFromRawProject(parsedProj, folderPath);
        if (summary) {
          summaries.push(summary);
          await fs
            .writeFile(summaryPath, JSON.stringify(summary), 'utf-8')
            .catch(() => {});
        } else {
          this.idToFolder.delete(bookId);
        }
      } catch {
        // Skip broken directory (recovery happens on explicit open)
      }
    }

    summaries.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    return summaries;
  }
}
