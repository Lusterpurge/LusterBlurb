import type {
  BlurbFormatId,
  BookProject,
  BookThemeSelection,
  CoverPanelContent,
  CoverType,
  PhotoAsset,
  ThemeId,
} from '../uiTypes';

const COVER_SNAPSHOT_STORAGE_KEY = 'booksmith.coverSnapshots.v1';

export interface BookCoverSnapshot {
  bookId: string;
  updatedAt: string;
  title: string;
  subtitle: string;
  author: string;
  formatId: BlurbFormatId;
  coverType: CoverType;
  pageCount: number;
  themeId: ThemeId;
  themeSelection?: BookThemeSelection;
  cover: CoverPanelContent;
  coverPhotos: PhotoAsset[];
}

function collectReferencedCoverPhotoIds(cover: CoverPanelContent): Set<string> {
  const ids = new Set<string>();
  if (cover.frontPhotoId) ids.add(cover.frontPhotoId);
  if (cover.backPhotoId) ids.add(cover.backPhotoId);
  if (cover.studio?.photoId) ids.add(cover.studio.photoId);
  if (cover.studio?.backPhotoId) ids.add(cover.studio.backPhotoId);
  for (const el of cover.studio?.overlayElements ?? []) {
    if (el.type === 'photo' && el.photoId) ids.add(el.photoId);
  }
  for (const el of cover.manual?.frontElements ?? []) {
    if (el.type === 'photo' && el.photoId) ids.add(el.photoId);
  }
  for (const el of cover.manual?.wrapElements ?? []) {
    if (el.type === 'photo' && el.photoId) ids.add(el.photoId);
  }
  return ids;
}

export function extractCoverSnapshot(book: BookProject): BookCoverSnapshot {
  const photoIds = collectReferencedCoverPhotoIds(book.cover);
  const coverPhotos = book.photos
    .filter((p) => photoIds.has(p.id))
    .map((p) => ({
      ...p,
      // Prefer compact thumbnailSrc for fast bookshelf loading while keeping full dimensions for crop math
      src: p.thumbnailSrc || p.previewSrc || p.src,
      previewSrc: p.thumbnailSrc || p.previewSrc,
      thumbnailSrc: p.thumbnailSrc || p.previewSrc || p.src,
    }));

  return {
    bookId: book.id,
    updatedAt: book.updatedAt,
    title: book.title,
    subtitle: book.subtitle,
    author: book.author,
    formatId: book.formatId,
    coverType: book.coverType,
    pageCount: book.pages.length,
    themeId: book.themeId,
    ...(book.themeSelection ? { themeSelection: book.themeSelection } : {}),
    cover: book.cover,
    coverPhotos,
  };
}

export function readAllCoverSnapshots(): Record<string, BookCoverSnapshot> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(COVER_SNAPSHOT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, BookCoverSnapshot>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCoverSnapshotForBook(book: BookProject): BookCoverSnapshot {
  const snapshot = extractCoverSnapshot(book);
  if (typeof window === 'undefined') return snapshot;
  try {
    const all = readAllCoverSnapshots();
    all[book.id] = snapshot;
    // Keep cache compact (cap at 40 books)
    const entries = Object.entries(all);
    if (entries.length > 40) {
      entries.sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt));
      window.localStorage.setItem(
        COVER_SNAPSHOT_STORAGE_KEY,
        JSON.stringify(Object.fromEntries(entries.slice(0, 40)))
      );
    } else {
      window.localStorage.setItem(COVER_SNAPSHOT_STORAGE_KEY, JSON.stringify(all));
    }
  } catch {
    // Ignore storage quota errors
  }
  return snapshot;
}

export function removeCoverSnapshot(bookId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const all = readAllCoverSnapshots();
    if (bookId in all) {
      delete all[bookId];
      window.localStorage.setItem(COVER_SNAPSHOT_STORAGE_KEY, JSON.stringify(all));
    }
  } catch {
    // Ignore
  }
}
