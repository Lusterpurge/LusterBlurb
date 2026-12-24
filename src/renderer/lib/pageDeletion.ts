import type { BookPage, SpannedPhotoElement } from '../uiTypes';

/**
 * Returns true if a page contains no placed photos (single or spanned),
 * no photo background, and no user-written text (ignoring empty text boxes
 * that only display non-printing ghost placeholders).
 */
export function isPageBlank(
  page: BookPage,
  spannedPhotos: SpannedPhotoElement[] = []
): boolean {
  if (page.background.mode === 'photo' && Boolean(page.background.photoId)) {
    return false;
  }

  for (const el of page.elements) {
    if (el.type === 'photo' && Boolean(el.photoId)) {
      return false;
    }
    if (el.type === 'text' && el.content.trim().length > 0) {
      return false;
    }
  }

  for (const span of spannedPhotos) {
    if ((span.leftPageId === page.id || span.rightPageId === page.id) && Boolean(span.photoId)) {
      return false;
    }
  }

  return true;
}

/**
 * Formats 1-based page numbers into compact ascending ranges.
 * Example: [2, 3, 5, 11, 12, 13] -> "2–3, 5, 11–13"
 */
export function formatPageNumberRanges(pageNumbers: number[]): string {
  const uniqueSorted = Array.from(
    new Set(pageNumbers.filter((n) => Number.isInteger(n) && n >= 1))
  ).sort((a, b) => a - b);

  if (uniqueSorted.length === 0) return '';

  const ranges: string[] = [];
  let start = uniqueSorted[0];
  let end = uniqueSorted[0];

  for (let i = 1; i < uniqueSorted.length; i += 1) {
    const n = uniqueSorted[i];
    if (n === end + 1) {
      end = n;
    } else {
      ranges.push(start === end ? `${start}` : `${start}–${end}`);
      start = n;
      end = n;
    }
  }
  ranges.push(start === end ? `${start}` : `${start}–${end}`);
  return ranges.join(', ');
}

export interface DeletePagesPlan {
  pageIdsToDelete: string[];
  pageNumbers: number[];
  formattedRange: string;
  title: string;
  allBlankPageIds: string[];
  additionalBlankCount: number;
  clampedByMinPages: boolean;
}

const MIN_BOOK_PAGES = 2;

/**
 * Computes the exact set of pages to delete for a delete confirmation dialog,
 * optionally adding all blank pages in the book while preserving the 2-page minimum.
 */
export function computeDeletePlan(
  pages: BookPage[],
  spannedPhotos: SpannedPhotoElement[],
  basePageIds: string[],
  includeAllBlankPages: boolean
): DeletePagesPlan {
  const indexById = new Map<string, number>();
  pages.forEach((p, idx) => indexById.set(p.id, idx));

  const validBaseIds = Array.from(
    new Set(basePageIds.filter((id) => indexById.has(id)))
  );
  const baseSet = new Set(validBaseIds);

  const allBlankPageIds = pages
    .filter((p) => isPageBlank(p, spannedPhotos))
    .map((p) => p.id);

  const additionalBlankIds = allBlankPageIds.filter((id) => !baseSet.has(id));
  const maxDeletable = Math.max(0, pages.length - MIN_BOOK_PAGES);

  const desiredIds = includeAllBlankPages
    ? [...validBaseIds, ...additionalBlankIds]
    : [...validBaseIds];

  let clampedByMinPages = false;
  let finalIds: string[];

  if (desiredIds.length <= maxDeletable) {
    finalIds = desiredIds;
  } else {
    clampedByMinPages = true;
    finalIds = desiredIds.slice(0, maxDeletable);
  }

  const finalSet = new Set(finalIds);
  // Preserve document page order
  const orderedIds: string[] = [];
  const pageNumbers: number[] = [];
  pages.forEach((p, idx) => {
    if (finalSet.has(p.id)) {
      orderedIds.push(p.id);
      pageNumbers.push(idx + 1);
    }
  });

  const formattedRange = formatPageNumberRanges(pageNumbers);
  const title =
    pageNumbers.length === 0
      ? 'No pages can be deleted'
      : pageNumbers.length === 1
      ? `Delete page ${pageNumbers[0]}?`
      : `Delete pages ${formattedRange}?`;

  return {
    pageIdsToDelete: orderedIds,
    pageNumbers,
    formattedRange,
    title,
    allBlankPageIds,
    additionalBlankCount: additionalBlankIds.length,
    clampedByMinPages,
  };
}
