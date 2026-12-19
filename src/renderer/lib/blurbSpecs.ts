import type {
  BlurbFormatId,
  BlurbFormatSpec,
  BookPage,
  BookProject,
  CoverType,
  DpiMeasurement,
  PaperType,
  PhotoAsset,
  PhotoBoxElement,
  PreflightIssue,
  RectInches,
  RotationDegrees,
  SpannedPhotoElement,
  SpreadSlot,
  TocEntry,
} from '../uiTypes';

export const BLURB_FORMATS: Record<BlurbFormatId, BlurbFormatSpec> = {
  '5x5': {
    id: '5x5',
    label: '5×5 Mini Square',
    shortLabel: '5×5 Square',
    orientation: 'Square',
    trimWidthIn: 5,
    trimHeightIn: 5,
    bleedIn: 0.125,
    safeMarginIn: 0.375,
    gutterSafeIn: 0.5,
  },
  '7x7': {
    id: '7x7',
    label: '7×7 Small Square',
    shortLabel: '7×7 Square',
    orientation: 'Square',
    trimWidthIn: 7,
    trimHeightIn: 7,
    bleedIn: 0.125,
    safeMarginIn: 0.5,
    gutterSafeIn: 0.625,
  },
  '8x10': {
    id: '8x10',
    label: '8×10 Standard Portrait',
    shortLabel: '8×10 Portrait',
    orientation: 'Portrait',
    trimWidthIn: 8,
    trimHeightIn: 10,
    bleedIn: 0.125,
    safeMarginIn: 0.5,
    gutterSafeIn: 0.625,
  },
  '10x8': {
    id: '10x8',
    label: '10×8 Standard Landscape',
    shortLabel: '10×8 Landscape',
    orientation: 'Landscape',
    trimWidthIn: 10,
    trimHeightIn: 8,
    bleedIn: 0.125,
    safeMarginIn: 0.5,
    gutterSafeIn: 0.625,
  },
  '12x12': {
    id: '12x12',
    label: '12×12 Large Square',
    shortLabel: '12×12 Square',
    orientation: 'Square',
    trimWidthIn: 12,
    trimHeightIn: 12,
    bleedIn: 0.125,
    safeMarginIn: 0.5,
    gutterSafeIn: 0.625,
  },
  '13x11': {
    id: '13x11',
    label: '13×11 Large Landscape',
    shortLabel: '13×11 Landscape',
    orientation: 'Landscape',
    trimWidthIn: 13,
    trimHeightIn: 11,
    bleedIn: 0.125,
    safeMarginIn: 0.5,
    gutterSafeIn: 0.625,
  },
};

export const COVER_TYPE_LABELS: Record<CoverType, { label: string; description: string; hasFlaps: boolean }> = {
  'hardcover-dust-jacket': {
    label: 'Hardcover Dust Jacket',
    description: 'Linen case with wraparound printed jacket and front/back flaps',
    hasFlaps: true,
  },
  'hardcover-imagewrap': {
    label: 'Hardcover ImageWrap',
    description: 'Printed photo artwork laminated directly onto rigid boards',
    hasFlaps: false,
  },
  softcover: {
    label: 'Softcover',
    description: 'Flexible matte or glossy wrap cover ideal for travel journals',
    hasFlaps: false,
  },
  'layflat-imagewrap': {
    label: 'Layflat ImageWrap',
    description: 'Double-thick seamless pages that open completely flat at the gutter',
    hasFlaps: false,
  },
};

export const PAPER_TYPE_SPECS: Record<
  PaperType,
  { label: string; description: string; caliperInPerLeaf: number }
> = {
  'standard-matte': {
    label: 'Standard Matte (148 gsm)',
    description: 'Smooth satin finish with warm tones and crisp color',
    caliperInPerLeaf: 0.0052,
  },
  'proline-uncoated': {
    label: 'ProLine Uncoated (148 gsm)',
    description: 'Archival toothy editorial paper reminiscent of fine art monographs',
    caliperInPerLeaf: 0.0061,
  },
  'proline-pearl': {
    label: 'ProLine Pearl Photo (190 gsm)',
    description: 'Heavyweight luster photographic stock with deep blacks',
    caliperInPerLeaf: 0.0074,
  },
  'layflat-matte': {
    label: 'Layflat Archival Matte (380 gsm)',
    description: 'Double-thick flush-mount spreads with zero gutter loss',
    caliperInPerLeaf: 0.0145,
  },
};

export const SECTION_LABELS: Record<Exclude<BookPage['section'], 'cover'>, string> = {
  copyright: 'Copyright',
  'about-author': 'About Author',
  toc: 'Table of Contents',
  index: 'Index',
  subsection: 'Subsection Divider',
  body: 'Main Body',
  misc: 'Miscellaneous',
};

export interface CoverDimensionsInches {
  frontWidthIn: number;
  backWidthIn: number;
  spineWidthIn: number;
  flapWidthIn: number;
  heightIn: number;
  totalWidthIn: number;
  bleedIn: number;
  hasFlaps: boolean;
}

export function computeCoverDimensions(book: Pick<BookProject, 'formatId' | 'coverType' | 'paperType' | 'pages' | 'coverOverride'>): CoverDimensionsInches {
  const format = BLURB_FORMATS[book.formatId];
  const paper = PAPER_TYPE_SPECS[book.paperType];
  const hasFlaps = COVER_TYPE_LABELS[book.coverType].hasFlaps;

  const pageCount = Math.max(20, book.pages.length);
  const leaves = Math.ceil(pageCount / 2);
  const boardAllowance = book.coverType === 'softcover' ? 0.04 : 0.22;
  const computedSpine = Number(Math.max(0.25, leaves * paper.caliperInPerLeaf + boardAllowance).toFixed(3));
  const computedFlap = hasFlaps ? 3.25 : 0;

  const spineWidthIn =
    book.coverOverride.enabled && book.coverOverride.spineWidthIn
      ? book.coverOverride.spineWidthIn
      : computedSpine;

  const flapWidthIn = hasFlaps
    ? book.coverOverride.enabled && book.coverOverride.flapWidthIn
      ? book.coverOverride.flapWidthIn
      : computedFlap
    : 0;

  const heightIn =
    book.coverOverride.enabled && book.coverOverride.totalCoverHeightIn
      ? book.coverOverride.totalCoverHeightIn
      : Number((format.trimHeightIn + (book.coverType === 'softcover' ? 0 : 0.25)).toFixed(3));

  const naturalTotal = Number(
    (flapWidthIn * 2 + format.trimWidthIn * 2 + spineWidthIn).toFixed(3)
  );
  const totalWidthIn =
    book.coverOverride.enabled && book.coverOverride.totalCoverWidthIn
      ? book.coverOverride.totalCoverWidthIn
      : naturalTotal;

  return {
    frontWidthIn: format.trimWidthIn,
    backWidthIn: format.trimWidthIn,
    spineWidthIn,
    flapWidthIn,
    heightIn,
    totalWidthIn,
    bleedIn: format.bleedIn,
    hasFlaps,
  };
}

/**
 * Computes effective print DPI for a placed photo accounting for object-cover scaling,
 * user zoom factor (1.0x - 3.0x), and 90°/270° rotation.
 */
export function computeEffectiveDpi(
  photo: Pick<PhotoAsset, 'widthPx' | 'heightPx'> | undefined | null,
  rect: Pick<RectInches, 'width' | 'height'>,
  zoom = 1,
  rotation: RotationDegrees = 0
): DpiMeasurement {
  if (!photo || rect.width <= 0 || rect.height <= 0) {
    return { dpi: 0, rating: 'empty', label: 'No Photo' };
  }

  const rotated = rotation === 90 || rotation === 270;
  const srcW = rotated ? photo.heightPx : photo.widthPx;
  const srcH = rotated ? photo.widthPx : photo.heightPx;

  const boxAspect = rect.width / rect.height;
  const imgAspect = srcW / srcH;

  // In object-fit: cover, the limiting dimension maps the full box dimension
  let visiblePixelsW: number;
  let visiblePixelsH: number;
  if (imgAspect > boxAspect) {
    // Image is wider than box -> height fills box, width is cropped
    visiblePixelsH = srcH / Math.max(1, zoom);
    visiblePixelsW = visiblePixelsH * boxAspect;
  } else {
    // Image is taller than box -> width fills box, height is cropped
    visiblePixelsW = srcW / Math.max(1, zoom);
    visiblePixelsH = visiblePixelsW / boxAspect;
  }

  const dpiW = visiblePixelsW / rect.width;
  const dpiH = visiblePixelsH / rect.height;
  const dpi = Math.round(Math.min(dpiW, dpiH));

  if (dpi >= 300) {
    return { dpi, rating: 'great', label: 'Great' };
  }
  if (dpi >= 200) {
    return { dpi, rating: 'fair', label: 'Fair' };
  }
  return { dpi, rating: 'low', label: 'Low' };
}

/**
 * Builds BookSmart-style spread sequence:
 * - Index -1: Cover
 * - Index 0: Page 1 right-hand solo (inside front cover on left)
 * - Interior pairs: (2, 3), (4, 5), ...
 * - Final page: left-hand solo if total pages is even
 */
export function buildSpreads(pages: BookPage[]): SpreadSlot[] {
  const spreads: SpreadSlot[] = [
    {
      index: -1,
      kind: 'cover',
      leftPage: null,
      rightPage: null,
      leftPageNumber: null,
      rightPageNumber: null,
    },
  ];

  if (pages.length === 0) return spreads;

  // Page 1 is always right-hand solo
  spreads.push({
    index: 0,
    kind: 'single-right',
    leftPage: null,
    rightPage: pages[0],
    leftPageNumber: null,
    rightPageNumber: 1,
  });

  let spreadIdx = 1;
  for (let i = 1; i < pages.length; i += 2) {
    const leftPage = pages[i];
    const rightPage = pages[i + 1] ?? null;
    spreads.push({
      index: spreadIdx++,
      kind: rightPage ? 'spread' : 'single-left',
      leftPage,
      rightPage,
      leftPageNumber: i + 1,
      rightPageNumber: rightPage ? i + 2 : null,
    });
  }

  return spreads;
}

export function findSpreadIndexForPage(pages: BookPage[], pageId: string): number {
  const spreads = buildSpreads(pages);
  const found = spreads.find(
    (s) => s.leftPage?.id === pageId || s.rightPage?.id === pageId
  );
  return found ? found.index : 0;
}

export function computeTocEntries(pages: BookPage[]): TocEntry[] {
  const entries: TocEntry[] = [];
  pages.forEach((page, idx) => {
    if (page.section === 'subsection') {
      entries.push({
        pageId: page.id,
        title: page.subsectionTitle?.trim() || 'Untitled Section',
        pageNumber: idx + 1,
      });
    }
  });
  return entries;
}

export function formatTocText(entries: TocEntry[]): string {
  if (entries.length === 0) {
    return 'No subsection dividers yet.\nAdd a Subsection Divider page to populate your contents automatically.';
  }
  return entries
    .map((entry) => `${entry.title}  · · · · · ·  ${entry.pageNumber}`)
    .join('\n');
}

export function syncAutoTocPages(pages: BookPage[]): BookPage[] {
  // Fast exit if no auto-updating TOC page exists
  let hasAutoToc = false;
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    if (p.section === 'toc' && p.tocAutoUpdate !== false) {
      hasAutoToc = true;
      break;
    }
  }
  if (!hasAutoToc) return pages;

  const entries = computeTocEntries(pages);
  const formatted = formatTocText(entries);

  let anyPageChanged = false;
  const nextPages = pages.map((page) => {
    if (page.section !== 'toc' || page.tocAutoUpdate === false) {
      return page;
    }
    let pageChanged = false;
    const nextElements = page.elements.map((el) => {
      if (el.type === 'text' && el.role === 'toc-entry' && el.content !== formatted) {
        pageChanged = true;
        return { ...el, content: formatted };
      }
      return el;
    });
    if (!pageChanged) return page;
    anyPageChanged = true;
    return { ...page, elements: nextElements };
  });

  return anyPageChanged ? nextPages : pages;
}

export interface PhotoUsageStats {
  countByPhotoId: Record<string, number>;
  lowResPhotoIds: Set<string>;
  duplicatePhotoIds: Set<string>;
}

export function computePhotoUsageStats(book: BookProject): PhotoUsageStats {
  const photoMap = new Map<string, PhotoAsset>(book.photos.map((p) => [p.id, p]));
  const countByPhotoId: Record<string, number> = {};
  const lowResPhotoIds = new Set<string>();
  const duplicatePhotoIds = new Set<string>();

  // Duplicate hash detection
  const hashCounts = new Map<string, number>();
  for (const p of book.photos) {
    hashCounts.set(p.fileHash, (hashCounts.get(p.fileHash) ?? 0) + 1);
  }
  for (const p of book.photos) {
    if ((hashCounts.get(p.fileHash) ?? 0) > 1) {
      duplicatePhotoIds.add(p.id);
    }
  }

  const recordUsage = (
    photoId: string | null | undefined,
    rect?: RectInches,
    zoom = 1,
    rotation: RotationDegrees = 0
  ) => {
    if (!photoId) return;
    countByPhotoId[photoId] = (countByPhotoId[photoId] ?? 0) + 1;
    if (rect) {
      const dpi = computeEffectiveDpi(photoMap.get(photoId), rect, zoom, rotation);
      if (dpi.rating === 'low') {
        lowResPhotoIds.add(photoId);
      }
    }
  };

  const format = BLURB_FORMATS[book.formatId];
  recordUsage(book.cover.frontPhotoId, {
    x: 0,
    y: 0,
    width: format.trimWidthIn,
    height: format.trimHeightIn,
  }, book.cover.frontZoom);
  recordUsage(book.cover.backPhotoId);

  for (const page of book.pages) {
    if (page.background.mode === 'photo' && page.background.photoId) {
      recordUsage(page.background.photoId, {
        x: 0,
        y: 0,
        width: format.trimWidthIn,
        height: format.trimHeightIn,
      });
    }
    for (const el of page.elements) {
      if (el.type === 'photo' && el.photoId) {
        recordUsage(el.photoId, el.rect, el.zoom, el.rotation);
      }
    }
  }

  for (const span of book.spannedPhotos) {
    if (span.photoId) {
      recordUsage(span.photoId, span.rect, span.zoom, span.rotation);
    }
  }

  return { countByPhotoId, lowResPhotoIds, duplicatePhotoIds };
}

export function runPreflightChecks(book: BookProject): PreflightIssue[] {
  const issues: PreflightIssue[] = [];
  const format = BLURB_FORMATS[book.formatId];
  const photoMap = new Map(book.photos.map((p) => [p.id, p]));

  // 1. Even page count check
  if (book.pages.length % 2 !== 0) {
    issues.push({
      id: 'even-page-count',
      severity: 'error',
      category: 'page-count',
      title: `Odd page count (${book.pages.length} pages)`,
      detail: 'Blurb PDF-to-Book requires an even number of interior pages. Add or remove one page before exporting.',
    });
  }

  // 2. Per-page checks
  book.pages.forEach((page, idx) => {
    const pageNumber = idx + 1;
    const spreadIndex = findSpreadIndexForPage(book.pages, page.id);
    const isLeftPage = pageNumber % 2 === 0;

    page.elements.forEach((el) => {
      if (el.type === 'photo') {
        if (!el.photoId) {
          issues.push({
            id: `empty-${page.id}-${el.id}`,
            severity: 'warning',
            category: 'empty-box',
            title: `Empty photo box on Page ${pageNumber}`,
            detail: 'Drop a photograph into this frame or remove the unused box so no placeholder prints.',
            pageId: page.id,
            pageNumber,
            spreadIndex,
            elementId: el.id,
          });
        } else {
          const asset = photoMap.get(el.photoId);
          const dpi = computeEffectiveDpi(asset, el.rect, el.zoom, el.rotation);
          if (dpi.rating === 'low') {
            issues.push({
              id: `dpi-${page.id}-${el.id}`,
              severity: 'warning',
              category: 'low-dpi',
              title: `Low resolution (${dpi.dpi} DPI) on Page ${pageNumber}`,
              detail: `"${asset?.filename ?? 'Photo'}" prints below 200 DPI at ${el.rect.width.toFixed(1)}" × ${el.rect.height.toFixed(1)}". Reduce box size or zoom out for sharper print detail.`,
              pageId: page.id,
              pageNumber,
              spreadIndex,
              elementId: el.id,
            });
          }
        }
      }

      // Safe margin check for text elements
      if (el.type === 'text' && el.content.trim().length > 0) {
        const leftLimit = isLeftPage ? format.safeMarginIn : format.gutterSafeIn;
        const rightLimit = isLeftPage
          ? format.trimWidthIn - format.gutterSafeIn
          : format.trimWidthIn - format.safeMarginIn;
        const topLimit = format.safeMarginIn;
        const bottomLimit = format.trimHeightIn - format.safeMarginIn;

        const clipsMargin =
          el.rect.x < leftLimit - 0.05 ||
          el.rect.x + el.rect.width > rightLimit + 0.05 ||
          el.rect.y < topLimit - 0.05 ||
          el.rect.y + el.rect.height > bottomLimit + 0.05;

        if (clipsMargin) {
          issues.push({
            id: `margin-${page.id}-${el.id}`,
            severity: 'warning',
            category: 'safe-margin',
            title: `Text near trim or gutter on Page ${pageNumber}`,
            detail: 'Text box extends past the safe margin zone and could be trimmed or folded into the binding gutter.',
            pageId: page.id,
            pageNumber,
            spreadIndex,
            elementId: el.id,
          });
        }
      }
    });
  });

  // 3. Spanned photo checks
  book.spannedPhotos.forEach((span: SpannedPhotoElement) => {
    const leftIdx = book.pages.findIndex((p) => p.id === span.leftPageId);
    const pageNumber = leftIdx >= 0 ? leftIdx + 1 : 2;
    const spreadIndex = leftIdx >= 0 ? findSpreadIndexForPage(book.pages, span.leftPageId) : 1;

    if (!span.photoId) {
      issues.push({
        id: `empty-span-${span.id}`,
        severity: 'warning',
        category: 'empty-box',
        title: `Empty 2-page spread photo on Pages ${pageNumber}–${pageNumber + 1}`,
        detail: 'Drop a panoramic photograph into the spanned photo frame or remove it.',
        pageId: span.leftPageId,
        pageNumber,
        spreadIndex,
        elementId: span.id,
      });
    } else {
      const asset = photoMap.get(span.photoId);
      const dpi = computeEffectiveDpi(asset, span.rect, span.zoom, span.rotation);
      if (dpi.rating === 'low') {
        issues.push({
          id: `dpi-span-${span.id}`,
          severity: 'warning',
          category: 'low-dpi',
          title: `Low resolution (${dpi.dpi} DPI) on Spanned Spread ${pageNumber}–${pageNumber + 1}`,
          detail: `"${asset?.filename ?? 'Photo'}" spans two pages at ${dpi.dpi} DPI. Consider a higher-resolution image.`,
          pageId: span.leftPageId,
          pageNumber,
          spreadIndex,
          elementId: span.id,
        });
      }
    }
  });

  return issues;
}

export function snapValueIn(value: number, targets: number[], threshold = 0.14): { value: number; snappedTo: number | null } {
  for (const target of targets) {
    if (Math.abs(value - target) <= threshold) {
      return { value: Number(target.toFixed(3)), snappedTo: target };
    }
  }
  return { value: Number(value.toFixed(3)), snappedTo: null };
}

export function getPhotoBoxById(page: BookPage, id: string): PhotoBoxElement | undefined {
  const el = page.elements.find((item) => item.id === id && item.type === 'photo');
  return el?.type === 'photo' ? el : undefined;
}
