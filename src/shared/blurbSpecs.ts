import {
  AspectCategory,
  BlurbFormatId,
  BookPage,
  CoverDimensionOverride,
  CoverType,
  PaperType,
  PhotoAsset,
  RectInches,
} from './types';

export interface BlurbFormatSpec {
  id: BlurbFormatId;
  label: string;
  trimWidthIn: number;
  trimHeightIn: number;
  aspectCategory: AspectCategory;
  bleedIn: number;
  safeMarginIn: number;
  gutterMarginIn: number;
  layflatGutterMarginIn: number;
  minPages: number;
  maxPages: number;
  supportedCovers: CoverType[];
}

export const BLURB_FORMATS: Record<BlurbFormatId, BlurbFormatSpec> = {
  '5x5': {
    id: '5x5',
    label: 'Mini Square (5×5 in)',
    trimWidthIn: 5,
    trimHeightIn: 5,
    aspectCategory: 'square',
    bleedIn: 0.125,
    safeMarginIn: 0.25,
    gutterMarginIn: 0.5,
    layflatGutterMarginIn: 0.125,
    minPages: 20,
    maxPages: 240,
    supportedCovers: ['softcover'],
  },
  '7x7': {
    id: '7x7',
    label: 'Small Square (7×7 in)',
    trimWidthIn: 7,
    trimHeightIn: 7,
    aspectCategory: 'square',
    bleedIn: 0.125,
    safeMarginIn: 0.25,
    gutterMarginIn: 0.5,
    layflatGutterMarginIn: 0.125,
    minPages: 20,
    maxPages: 440,
    supportedCovers: [
      'hardcover-dust-jacket',
      'hardcover-imagewrap',
      'softcover',
      'layflat-imagewrap',
    ],
  },
  '8x10': {
    id: '8x10',
    label: 'Standard Portrait (8×10 in)',
    trimWidthIn: 8,
    trimHeightIn: 10,
    aspectCategory: 'portrait',
    bleedIn: 0.125,
    safeMarginIn: 0.25,
    gutterMarginIn: 0.5,
    layflatGutterMarginIn: 0.125,
    minPages: 20,
    maxPages: 440,
    supportedCovers: [
      'hardcover-dust-jacket',
      'hardcover-imagewrap',
      'softcover',
      'layflat-imagewrap',
    ],
  },
  '10x8': {
    id: '10x8',
    label: 'Standard Landscape (10×8 in)',
    trimWidthIn: 10,
    trimHeightIn: 8,
    aspectCategory: 'landscape',
    bleedIn: 0.125,
    safeMarginIn: 0.25,
    gutterMarginIn: 0.5,
    layflatGutterMarginIn: 0.125,
    minPages: 20,
    maxPages: 440,
    supportedCovers: [
      'hardcover-dust-jacket',
      'hardcover-imagewrap',
      'softcover',
      'layflat-imagewrap',
    ],
  },
  '12x12': {
    id: '12x12',
    label: 'Large Square (12×12 in)',
    trimWidthIn: 12,
    trimHeightIn: 12,
    aspectCategory: 'square',
    bleedIn: 0.125,
    safeMarginIn: 0.25,
    gutterMarginIn: 0.5,
    layflatGutterMarginIn: 0.125,
    minPages: 20,
    maxPages: 240,
    supportedCovers: [
      'hardcover-dust-jacket',
      'hardcover-imagewrap',
      'softcover',
      'layflat-imagewrap',
    ],
  },
  '13x11': {
    id: '13x11',
    label: 'Large Landscape (13×11 in)',
    trimWidthIn: 13,
    trimHeightIn: 11,
    aspectCategory: 'landscape',
    bleedIn: 0.125,
    safeMarginIn: 0.25,
    gutterMarginIn: 0.5,
    layflatGutterMarginIn: 0.125,
    minPages: 20,
    maxPages: 240,
    supportedCovers: [
      'hardcover-dust-jacket',
      'hardcover-imagewrap',
      'softcover',
      'layflat-imagewrap',
    ],
  },
};

export interface PaperSpec {
  id: PaperType;
  label: string;
  caliperPerLeafIn: number; // Thickness of 1 physical sheet (2 pages) in inches
}

export const BLURB_PAPERS: Record<PaperType, PaperSpec> = {
  standard: {
    id: 'standard',
    label: 'Standard Landscape / Matte (118 gsm)',
    caliperPerLeafIn: 0.0046,
  },
  'premium-lustre': {
    id: 'premium-lustre',
    label: 'ProLine / Premium Lustre (148 gsm)',
    caliperPerLeafIn: 0.0053,
  },
  'premium-matte': {
    id: 'premium-matte',
    label: 'Premium Matte (148 gsm)',
    caliperPerLeafIn: 0.0061,
  },
  'mohawk-eggshell': {
    id: 'mohawk-eggshell',
    label: 'Mohawk Superfine Eggshell (148 gsm)',
    caliperPerLeafIn: 0.0072,
  },
  'mohawk-pearl': {
    id: 'mohawk-pearl',
    label: 'Mohawk proPhoto Pearl (190 gsm)',
    caliperPerLeafIn: 0.0078,
  },
};

export interface InteriorPageGeometry {
  trimWidthIn: number;
  trimHeightIn: number;
  pdfWidthIn: number;  // trimWidth + outer bleed (0.125")
  pdfHeightIn: number; // trimHeight + top & bottom bleed (0.25")
  bleedIn: number;
  safeRectRightPage: RectInches; // Safe text/photo box inside trim for odd/right pages
  safeRectLeftPage: RectInches;  // Safe text/photo box inside trim for even/left pages
}

export function getInteriorGeometry(
  formatId: BlurbFormatId,
  coverType: CoverType
): InteriorPageGeometry {
  const fmt = BLURB_FORMATS[formatId];
  const gutter =
    coverType === 'layflat-imagewrap' ? fmt.layflatGutterMarginIn : fmt.gutterMarginIn;
  const outer = fmt.safeMarginIn;

  return {
    trimWidthIn: fmt.trimWidthIn,
    trimHeightIn: fmt.trimHeightIn,
    pdfWidthIn: roundIn(fmt.trimWidthIn + fmt.bleedIn),
    pdfHeightIn: roundIn(fmt.trimHeightIn + fmt.bleedIn * 2),
    bleedIn: fmt.bleedIn,
    // Right-hand page: gutter is on the left edge, outer trim on right
    safeRectRightPage: {
      x: gutter,
      y: outer,
      width: roundIn(fmt.trimWidthIn - gutter - outer),
      height: roundIn(fmt.trimHeightIn - outer * 2),
    },
    // Left-hand page: outer trim on left, gutter is on the right edge
    safeRectLeftPage: {
      x: outer,
      y: outer,
      width: roundIn(fmt.trimWidthIn - gutter - outer),
      height: roundIn(fmt.trimHeightIn - outer * 2),
    },
  };
}

export interface CoverGeometry {
  totalWidthIn: number;
  totalHeightIn: number;
  spineWidthIn: number;
  frontPanelWidthIn: number;
  backPanelWidthIn: number;
  flapWidthIn: number;
  bleedOrWrapIn: number;
  isOverridden: boolean;
}

export function calculateCoverGeometry(
  formatId: BlurbFormatId,
  coverType: CoverType,
  paperType: PaperType,
  pageCount: number,
  override?: CoverDimensionOverride
): CoverGeometry {
  const fmt = BLURB_FORMATS[formatId];
  const safePages = Math.max(fmt.minPages, pageCount);
  const leaves = safePages / 2;

  const isLayflat = coverType === 'layflat-imagewrap';
  const caliper = isLayflat ? 0.0175 : BLURB_PAPERS[paperType].caliperPerLeafIn;

  const boardAllowance =
    coverType === 'softcover' ? 0.02 : isLayflat ? 0.24 : 0.22;
  const computedSpine = roundIn(Math.max(0.25, leaves * caliper + boardAllowance));

  let flapWidthIn = 0;
  let bleedOrWrapIn = 0.125;
  let boardOverhangX = 0;
  let boardOverhangY = 0;

  if (coverType === 'hardcover-dust-jacket') {
    flapWidthIn = fmt.trimWidthIn <= 7 ? 2.75 : 3.25;
    bleedOrWrapIn = 0.125;
    boardOverhangX = 0.125;
    boardOverhangY = 0.25;
  } else if (coverType === 'hardcover-imagewrap' || coverType === 'layflat-imagewrap') {
    flapWidthIn = 0;
    bleedOrWrapIn = 0.75; // Hardcover wrap turn-in
    boardOverhangX = 0.125;
    boardOverhangY = 0.25;
  }

  const panelW = roundIn(fmt.trimWidthIn + boardOverhangX);
  const computedWidth = roundIn(
    bleedOrWrapIn * 2 + flapWidthIn * 2 + panelW * 2 + computedSpine
  );
  const computedHeight = roundIn(
    fmt.trimHeightIn + boardOverhangY + bleedOrWrapIn * 2
  );

  if (override?.enabled) {
    const spineW = roundIn(override.spineWidthIn);
    const flapW = roundIn(override.flapWidthIn ?? flapWidthIn);
    const bleed = roundIn(override.bleedIn ?? bleedOrWrapIn);
    const derivedPanelW = roundIn(
      Math.max(1, (override.totalWidthIn - spineW - flapW * 2 - bleed * 2) / 2)
    );
    return {
      totalWidthIn: roundIn(override.totalWidthIn),
      totalHeightIn: roundIn(override.totalHeightIn),
      spineWidthIn: spineW,
      frontPanelWidthIn: derivedPanelW,
      backPanelWidthIn: derivedPanelW,
      flapWidthIn: flapW,
      bleedOrWrapIn: bleed,
      isOverridden: true,
    };
  }

  return {
    totalWidthIn: computedWidth,
    totalHeightIn: computedHeight,
    spineWidthIn: computedSpine,
    frontPanelWidthIn: panelW,
    backPanelWidthIn: panelW,
    flapWidthIn,
    bleedOrWrapIn,
    isOverridden: false,
  };
}

export interface DpiCheckResult {
  effectiveDpi: number;
  status: 'ok' | 'warning' | 'error';
}

export function calculateEffectiveDpi(
  photo: Pick<PhotoAsset, 'widthPx' | 'heightPx'>,
  boxWidthIn: number,
  boxHeightIn: number,
  zoom = 1,
  rotationDeg: 0 | 90 | 180 | 270 = 0
): DpiCheckResult {
  if (boxWidthIn <= 0 || boxHeightIn <= 0) {
    return { effectiveDpi: 0, status: 'error' };
  }
  const rotated = rotationDeg === 90 || rotationDeg === 270;
  const srcW = rotated ? photo.heightPx : photo.widthPx;
  const srcH = rotated ? photo.widthPx : photo.heightPx;

  // Cover-fit scaling: the limiting dimension determines how much of the source image fills the box
  const srcAspect = srcW / srcH;
  const boxAspect = boxWidthIn / boxHeightIn;

  let visibleSrcW = srcW;
  let visibleSrcH = srcH;
  if (srcAspect > boxAspect) {
    visibleSrcW = srcH * boxAspect;
  } else {
    visibleSrcH = srcW / boxAspect;
  }

  const safeZoom = Math.max(1, zoom);
  const dpiX = visibleSrcW / safeZoom / boxWidthIn;
  const dpiY = visibleSrcH / safeZoom / boxHeightIn;
  const effectiveDpi = Math.round(Math.min(dpiX, dpiY));

  const status =
    effectiveDpi >= 300 ? 'ok' : effectiveDpi >= 200 ? 'warning' : 'error';

  return { effectiveDpi, status };
}

export interface TocEntry {
  pageId: string;
  pageNumber: number; // 1-based interior page number
  title: string;
}

export function resolveTableOfContents(pages: BookPage[]): TocEntry[] {
  const entries: TocEntry[] = [];
  pages.forEach((page, idx) => {
    if (page.sectionType === 'subsection') {
      entries.push({
        pageId: page.id,
        pageNumber: idx + 1,
        title: page.subsectionTitle?.trim() || `Section ${entries.length + 1}`,
      });
    }
  });
  return entries;
}

export function sortPhotosChronologically(photos: PhotoAsset[]): PhotoAsset[] {
  return [...photos].sort((a, b) => {
    const timeA = a.dateTakenIso ?? a.importedAtIso;
    const timeB = b.dateTakenIso ?? b.importedAtIso;
    const diff = Date.parse(timeA) - Date.parse(timeB);
    if (!Number.isNaN(diff) && diff !== 0) return diff;
    return a.originalName.localeCompare(b.originalName);
  });
}

export function inchesToPoints(inches: number): number {
  return inches * 72;
}

export function roundIn(val: number): number {
  return Math.round(val * 1000) / 1000;
}
