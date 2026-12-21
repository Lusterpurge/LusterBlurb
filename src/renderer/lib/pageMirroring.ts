import type {
  BookPage,
  MarginPosition,
  PageElement,
  PageMarginSlots,
  RectInches,
  SpannedPhotoElement,
  TextAlign,
} from '../uiTypes';

export type PageSide = 'left' | 'right';

/**
 * In standard book pagination:
 * - Index 0 (Page 1) sits solo on the Right (recto).
 * - Odd indices (Pages 2, 4, 6...) sit on the Left (verso).
 * - Even indices > 0 (Pages 3, 5, 7...) sit on the Right (recto).
 */
export function getPageSide(pageIndex: number): PageSide {
  return pageIndex % 2 === 1 ? 'left' : 'right';
}

export function mirrorRectHorizontally(
  rect: RectInches,
  trimWidthIn: number
): RectInches {
  return {
    ...rect,
    x: Number((trimWidthIn - (rect.x + rect.width)).toFixed(3)),
  };
}

export function mirrorTextAlign(align: TextAlign): TextAlign {
  if (align === 'left') return 'right';
  if (align === 'right') return 'left';
  return 'center';
}

/**
 * Page-level chrome (margin flourishes, corner ornaments, headers/footers) ALWAYS
 * mirrors horizontally between Left and Right pages regardless of the template mirror toggle.
 */
export function mirrorMarginSlots(
  slots?: PageMarginSlots
): PageMarginSlots | undefined {
  if (!slots) return undefined;
  const mirrored: PageMarginSlots = {};
  const swapMap: Record<MarginPosition, MarginPosition> = {
    'top-left': 'top-right',
    'top-right': 'top-left',
    'top-center': 'top-center',
    'bottom-left': 'bottom-right',
    'bottom-right': 'bottom-left',
    'bottom-center': 'bottom-center',
    'outer-side': 'outer-side',
  };

  (Object.keys(slots) as MarginPosition[]).forEach((pos) => {
    const cfg = slots[pos];
    if (cfg) {
      mirrored[swapMap[pos]] = { ...cfg };
    }
  });

  return mirrored;
}

/**
 * Mirrors photo boxes and text boxes across a page's horizontal axis,
 * preserving inner gutter margins vs. outer margins when flipping Left <-> Right.
 */
export function mirrorPageElements(
  elements: PageElement[],
  trimWidthIn: number
): PageElement[] {
  return elements.map((el) => {
    const mirroredRect = mirrorRectHorizontally(el.rect, trimWidthIn);
    if (el.type === 'text') {
      return {
        ...el,
        rect: mirroredRect,
        align: mirrorTextAlign(el.align),
      };
    }
    return {
      ...el,
      rect: mirroredRect,
    };
  });
}

/**
 * Mirrors a page when moving between Left and Right sides.
 * Page chrome (margin flourishes/slots) ALWAYS mirrors; content elements mirror
 * when `mirrorElements` is true.
 */
export function mirrorPageForSideChange(
  page: BookPage,
  trimWidthIn: number,
  mirrorElements: boolean
): BookPage {
  return {
    ...page,
    marginSlots: mirrorMarginSlots(page.marginSlots),
    elements: mirrorElements
      ? mirrorPageElements(page.elements, trimWidthIn)
      : page.elements,
  };
}

/**
 * Compares each surviving page's side (left vs right) before and after a page list
 * mutation (insert, delete, reorder). Any page whose side flipped automatically
 * mirrors its page chrome, and mirrors its elements if `mirrorElements` is true.
 */
export function reconcilePagesAfterParityShift(
  prevPages: BookPage[],
  nextPages: BookPage[],
  trimWidthIn: number,
  mirrorElements: boolean
): BookPage[] {
  const prevSideById = new Map<string, PageSide>();
  prevPages.forEach((p, idx) => {
    prevSideById.set(p.id, getPageSide(idx));
  });

  return nextPages.map((page, nextIdx) => {
    const prevSide = prevSideById.get(page.id);
    if (!prevSide) return page;
    const nextSide = getPageSide(nextIdx);
    if (prevSide === nextSide) return page;
    return mirrorPageForSideChange(page, trimWidthIn, mirrorElements);
  });
}

/**
 * Keeps only spanned photos whose (leftPageId, rightPageId) still form an adjacent
 * interior (Left, Right) spread pair in `nextPages`.
 */
export function reconcileSpannedPhotosForPages(
  spannedPhotos: SpannedPhotoElement[],
  nextPages: BookPage[]
): SpannedPhotoElement[] {
  const validPairs = new Set<string>();
  for (let i = 1; i + 1 < nextPages.length; i += 2) {
    validPairs.add(`${nextPages[i].id}::${nextPages[i + 1].id}`);
  }
  return spannedPhotos.filter((sp) =>
    validPairs.has(`${sp.leftPageId}::${sp.rightPageId}`)
  );
}

/**
 * Classifies a photo rectangle in unified 2-page spread coordinates (0 .. 2 * trimWidthIn)
 * into its natural owner: left page, right page, or spanned across the center gutter.
 */
export function classifySpreadPhotoRect(
  spreadRect: RectInches,
  trimWidthIn: number,
  gutterEpsilonIn = 0.04
): 'left' | 'right' | 'spanned' {
  const rightEdge = spreadRect.x + spreadRect.width;
  if (rightEdge <= trimWidthIn + gutterEpsilonIn) {
    return 'left';
  }
  if (spreadRect.x >= trimWidthIn - gutterEpsilonIn) {
    return 'right';
  }
  return 'spanned';
}

/**
 * Returns the set of page IDs sharing the same spread as `pageId`:
 * - Index 0 (Page 1) is solo right -> [page 0]
 * - Odd index i (Pages 2, 4, 6...) pairs with i + 1 if it exists
 * - Even index i >= 2 (Pages 3, 5, 7...) pairs with i - 1
 */
export function getSpreadPageIdsForPage(
  pages: BookPage[],
  pageId: string
): Set<string> {
  const idx = pages.findIndex((p) => p.id === pageId);
  if (idx < 0) return new Set();
  if (idx === 0) return new Set([pages[0].id]);
  if (idx % 2 === 1) {
    const ids = [pages[idx].id];
    if (idx + 1 < pages.length) ids.push(pages[idx + 1].id);
    return new Set(ids);
  }
  return new Set([pages[idx - 1].id, pages[idx].id]);
}

