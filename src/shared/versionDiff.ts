export type BookVersionKind =
  | 'edition'
  | 'alternate'
  | 'manual'
  | 'autosave'
  | 'auto'
  | 'open'
  | 'pre-restore'
  | 'recovery';

export interface BookVersionMeta {
  id: string;
  filename: string; // Relative filename inside backups/
  kind: BookVersionKind;
  label: string;
  description?: string;
  editionNumber?: number;       // Linear 1, 2, 3... for kind === 'edition'
  parentEditionNumber?: number;
  versionScope?: number;        // 0 = pre-publish draft, 1 = Ed 1, 2 = Ed 2 (keeps 3 recent manual saves per version)
  pinned: boolean;              // True for editions, alternates, pre-restore, recovery
  createdAtIso: string;
  sizeBytes: number;
  pageCount: number;
  photoCount: number;
  placedPhotoCount: number;
  title: string;
}

export interface AutosaveRecoveryMeta {
  savedAtIso: string;
  pageCount: number;
  placedPhotoCount: number;
  title: string;
}

export type PageChangeTag =
  | 'Added'
  | 'Removed'
  | 'Moved'
  | 'Photo swapped'
  | 'Photo adjusted'
  | 'Text edited'
  | 'Background changed'
  | 'Border updated'
  | 'Template changed'
  | 'Section / settings changed';

export interface PageDiffItem {
  pageId: string;
  status: 'added' | 'removed' | 'modified' | 'moved';
  currentPageNumber: number | null; // 1-based in current working book
  targetPageNumber: number | null;  // 1-based in selected/compared version
  tags: PageChangeTag[];
}

export interface BookDiffSummary {
  titleChanged: boolean;
  coverChanged: boolean;
  themeChanged: boolean;
  formatChanged: boolean;
  currentPageCount: number;
  targetPageCount: number;
  pageCountDelta: number; // target - current
  currentPhotoCount: number;
  targetPhotoCount: number;
  photoCountDelta: number;
  currentPlacedPhotoCount: number;
  targetPlacedPhotoCount: number;
  placedPhotoDelta: number;
  changedPages: PageDiffItem[];
  unchangedPageCount: number;
}

interface DiffableElement {
  id: string;
  type: 'photo' | 'text';
  rect?: { x: number; y: number; width: number; height: number };
  photoId?: string | null;
  zoom?: number;
  panX?: number;
  panY?: number;
  rotation?: number;
  borderWidthIn?: number;
  borderColor?: string;
  content?: string;
  fontFamily?: string;
  fontSizePt?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: string;
}

interface DiffablePage {
  id: string;
  section?: string;
  templateId?: string;
  subsectionTitle?: string;
  background?: { mode?: string; color?: string; texture?: string; photoId?: string | null; photoOpacity?: number } & object;
  pageNumber?: object;
  strips?: object;
  elements?: DiffableElement[];
}

export interface DiffableBook {
  title?: string;
  subtitle?: string;
  author?: string;
  formatId?: string;
  coverType?: string;
  paperType?: string;
  themeId?: string;
  cover?: { frontPhotoId?: string | null; backPhotoId?: string | null } & object;
  photos?: readonly unknown[];
  pages?: DiffablePage[];
  spannedPhotos?: Array<{ photoId?: string | null }>;
}

export function countPlacedPhotos(book: DiffableBook): number {
  let count = 0;
  const cover = book.cover;
  if (cover) {
    if (cover.frontPhotoId) count += 1;
    if (cover.backPhotoId) count += 1;
  }
  for (const page of book.pages ?? []) {
    if (page.background && page.background.mode === 'photo' && page.background.photoId) {
      count += 1;
    }
    for (const el of page.elements ?? []) {
      if (el.type === 'photo' && el.photoId) count += 1;
    }
  }
  for (const sp of book.spannedPhotos ?? []) {
    if (sp.photoId) count += 1;
  }
  return count;
}

function stableJson(val: unknown): string {
  return JSON.stringify(val ?? null);
}

function computePageTags(curr: DiffablePage, target: DiffablePage, moved: boolean): PageChangeTag[] {
  const tags = new Set<PageChangeTag>();
  if (moved) tags.add('Moved');

  if (curr.templateId !== target.templateId) {
    tags.add('Template changed');
  }
  if (
    curr.section !== target.section ||
    curr.subsectionTitle !== target.subsectionTitle ||
    stableJson(curr.pageNumber) !== stableJson(target.pageNumber) ||
    stableJson(curr.strips) !== stableJson(target.strips)
  ) {
    tags.add('Section / settings changed');
  }
  if (stableJson(curr.background) !== stableJson(target.background)) {
    tags.add('Background changed');
  }

  const currEls = curr.elements ?? [];
  const targetEls = target.elements ?? [];
  const currById = new Map(currEls.map((e) => [e.id, e]));
  const targetById = new Map(targetEls.map((e) => [e.id, e]));

  const allIds = new Set([...currById.keys(), ...targetById.keys()]);
  for (const id of allIds) {
    const a = currById.get(id);
    const b = targetById.get(id);
    if (!a || !b) {
      const sample = a ?? b!;
      tags.add(sample.type === 'photo' ? 'Photo swapped' : 'Text edited');
      continue;
    }
    if (a.type === 'photo' && b.type === 'photo') {
      if (a.photoId !== b.photoId) {
        tags.add('Photo swapped');
      }
      if (
        a.borderWidthIn !== b.borderWidthIn ||
        a.borderColor !== b.borderColor
      ) {
        tags.add('Border updated');
      }
      if (
        a.zoom !== b.zoom ||
        a.panX !== b.panX ||
        a.panY !== b.panY ||
        a.rotation !== b.rotation ||
        stableJson(a.rect) !== stableJson(b.rect)
      ) {
        tags.add('Photo adjusted');
      }
    } else if (a.type === 'text' && b.type === 'text') {
      if (
        a.content !== b.content ||
        a.fontFamily !== b.fontFamily ||
        a.fontSizePt !== b.fontSizePt ||
        a.color !== b.color ||
        a.bold !== b.bold ||
        a.italic !== b.italic ||
        a.underline !== b.underline ||
        a.align !== b.align ||
        stableJson(a.rect) !== stableJson(b.rect)
      ) {
        tags.add('Text edited');
      }
    }
  }

  return Array.from(tags);
}

/**
 * Computes a fast structural book & page diff between the current working book
 * and a compared target version (Edition, Alternate, Backup, or Recovery).
 */
export function diffBookVersions(
  currentBook: DiffableBook,
  targetBook: DiffableBook
): BookDiffSummary {
  const currPages = currentBook.pages ?? [];
  const targetPages = targetBook.pages ?? [];

  const currIndexById = new Map<string, { page: DiffablePage; num: number }>();
  currPages.forEach((p, idx) => currIndexById.set(p.id, { page: p, num: idx + 1 }));

  const targetIndexById = new Map<string, { page: DiffablePage; num: number }>();
  targetPages.forEach((p, idx) => targetIndexById.set(p.id, { page: p, num: idx + 1 }));

  const changedPages: PageDiffItem[] = [];
  let unchangedPageCount = 0;

  // Walk target version pages (preserving target order for added/modified/moved)
  for (const [pageId, { page: targetPage, num: targetNum }] of targetIndexById.entries()) {
    const currEntry = currIndexById.get(pageId);
    if (!currEntry) {
      changedPages.push({
        pageId,
        status: 'added',
        currentPageNumber: null,
        targetPageNumber: targetNum,
        tags: ['Added'],
      });
      continue;
    }

    const moved = currEntry.num !== targetNum;
    const tags = computePageTags(currEntry.page, targetPage, moved);
    if (tags.length === 0) {
      unchangedPageCount += 1;
    } else {
      changedPages.push({
        pageId,
        status: tags.length === 1 && tags[0] === 'Moved' ? 'moved' : 'modified',
        currentPageNumber: currEntry.num,
        targetPageNumber: targetNum,
        tags,
      });
    }
  }

  // Pages present in current book but absent in target version
  for (const [pageId, { num: currNum }] of currIndexById.entries()) {
    if (!targetIndexById.has(pageId)) {
      changedPages.push({
        pageId,
        status: 'removed',
        currentPageNumber: currNum,
        targetPageNumber: null,
        tags: ['Removed'],
      });
    }
  }

  const currentPlacedPhotoCount = countPlacedPhotos(currentBook);
  const targetPlacedPhotoCount = countPlacedPhotos(targetBook);
  const currentPhotoCount = (currentBook.photos ?? []).length;
  const targetPhotoCount = (targetBook.photos ?? []).length;

  return {
    titleChanged:
      currentBook.title !== targetBook.title ||
      currentBook.subtitle !== targetBook.subtitle ||
      currentBook.author !== targetBook.author,
    coverChanged: stableJson(currentBook.cover) !== stableJson(targetBook.cover),
    themeChanged: currentBook.themeId !== targetBook.themeId,
    formatChanged:
      currentBook.formatId !== targetBook.formatId ||
      currentBook.coverType !== targetBook.coverType ||
      currentBook.paperType !== targetBook.paperType,
    currentPageCount: currPages.length,
    targetPageCount: targetPages.length,
    pageCountDelta: targetPages.length - currPages.length,
    currentPhotoCount,
    targetPhotoCount,
    photoCountDelta: targetPhotoCount - currentPhotoCount,
    currentPlacedPhotoCount,
    targetPlacedPhotoCount,
    placedPhotoDelta: targetPlacedPhotoCount - currentPlacedPhotoCount,
    changedPages,
    unchangedPageCount,
  };
}
