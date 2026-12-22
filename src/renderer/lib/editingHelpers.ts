import type {
  BookLockState,
  BookPage,
  FlourishId,
  MarginPosition,
  PageElement,
  RectInches,
} from '../uiTypes';
import { createElementId } from './themesAndTemplates';

export const DEFAULT_BOOK_LOCKS: BookLockState = {
  lockAllFrames: false,
  lockAllPhotos: false,
  lockAllText: false,
};

export function isFrameMoveLocked(
  locks: BookLockState | undefined,
  page: BookPage,
  el: PageElement
): boolean {
  if (page.locked || page.framesLocked || el.locked) return true;
  if (locks?.lockAllFrames) return true;
  if (el.type === 'photo' && locks?.lockAllPhotos) return true;
  if (el.type === 'text' && locks?.lockAllText) return true;
  return false;
}

export function isPhotoContentLocked(
  locks: BookLockState | undefined,
  page: BookPage,
  el: PageElement
): boolean {
  if (page.locked || el.locked) return true;
  return Boolean(locks?.lockAllPhotos);
}

export function isTextContentLocked(
  locks: BookLockState | undefined,
  page: BookPage,
  el: PageElement
): boolean {
  if (page.locked || el.locked) return true;
  return Boolean(locks?.lockAllText);
}

export const MARGIN_POSITIONS: Array<{ id: MarginPosition; label: string; short: string }> = [
  { id: 'top-left', label: 'Top Left Corner', short: 'Top Left' },
  { id: 'top-center', label: 'Top Center (Header)', short: 'Top Center' },
  { id: 'top-right', label: 'Top Right Corner', short: 'Top Right' },
  { id: 'outer-side', label: 'Outer Side (Sider)', short: 'Outer Side' },
  { id: 'bottom-left', label: 'Bottom Left Corner', short: 'Bottom Left' },
  { id: 'bottom-center', label: 'Bottom Center (Footer)', short: 'Bottom Center' },
  { id: 'bottom-right', label: 'Bottom Right Corner', short: 'Bottom Right' },
];

export const FLOURISH_LIBRARY: Record<
  FlourishId,
  { name: string; svgPath: string; viewBox: string }
> = {
  botanical: {
    name: 'Botanical Sprig',
    viewBox: '0 0 80 20',
    svgPath: 'M6 10 Q24 2 40 10 Q56 18 74 10 M28 7 Q34 3 38 9 M52 13 Q46 17 42 11',
  },
  'classic-rule': {
    name: 'Classic Editorial Rule',
    viewBox: '0 0 80 12',
    svgPath: 'M4 6 L34 6 M46 6 L76 6 M40 2 L44 6 L40 10 L36 6 Z',
  },
  'corner-bracket': {
    name: 'Heirloom Corner',
    viewBox: '0 0 28 28',
    svgPath: 'M4 22 L4 4 L22 4 M8 18 L8 8 L18 8',
  },
  'star-trio': {
    name: 'Three Stars',
    viewBox: '0 0 60 16',
    svgPath: 'M12 8 L14 4 L16 8 L14 12 Z M28 8 L30 2 L32 8 L30 14 Z M44 8 L46 4 L48 8 L46 12 Z',
  },
  heart: {
    name: 'Keepsake Heart',
    viewBox: '0 0 24 20',
    svgPath: 'M12 17 C6 12 3 9 3 6 A4 4 0 0 1 11 4 L12 5 L13 4 A4 4 0 0 1 21 6 C21 9 18 12 12 17 Z',
  },
  'diamond-divider': {
    name: 'Minimalist Diamond',
    viewBox: '0 0 80 14',
    svgPath: 'M8 7 L32 7 M48 7 L72 7 M40 3 L45 7 L40 11 L35 7 Z',
  },
};

/**
 * Returns the physical inch bounding rect of one of the 7 margin slots on a page.
 */
export function getMarginSlotRect(
  pos: MarginPosition,
  trimWidthIn: number,
  trimHeightIn: number,
  side: 'left' | 'right'
): RectInches {
  const m = 0.22;
  const cornerW = 1.2;
  const centerW = Math.min(3.2, trimWidthIn * 0.45);
  const h = 0.28;

  switch (pos) {
    case 'top-left':
      return { x: m, y: m, width: cornerW, height: h };
    case 'top-center':
      return { x: (trimWidthIn - centerW) / 2, y: m, width: centerW, height: h };
    case 'top-right':
      return { x: trimWidthIn - m - cornerW, y: m, width: cornerW, height: h };
    case 'bottom-left':
      return { x: m, y: trimHeightIn - m - h, width: cornerW, height: h };
    case 'bottom-center':
      return {
        x: (trimWidthIn - centerW) / 2,
        y: trimHeightIn - m - h,
        width: centerW,
        height: h,
      };
    case 'bottom-right':
      return { x: trimWidthIn - m - cornerW, y: trimHeightIn - m - h, width: cornerW, height: h };
    case 'outer-side': {
      const stripW = 0.28;
      const stripH = Math.min(3.0, trimHeightIn * 0.42);
      return {
        x: side === 'left' ? m : trimWidthIn - m - stripW,
        y: (trimHeightIn - stripH) / 2,
        width: stripW,
        height: stripH,
      };
    }
  }
}

export function rectsOverlap(a: RectInches, b: RectInches): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/**
 * Checks whether any placed photo box (or full-bleed photo background) covers a given margin slot.
 */
export function isMarginSlotCoveredByPhoto(
  page: BookPage,
  pos: MarginPosition,
  trimWidthIn: number,
  trimHeightIn: number,
  side: 'left' | 'right'
): boolean {
  const slotRect = getMarginSlotRect(pos, trimWidthIn, trimHeightIn, side);
  for (const el of page.elements) {
    if (el.type === 'photo' && el.photoId && rectsOverlap(slotRect, el.rect)) {
      return true;
    }
  }
  return false;
}

/**
 * Deep-clones a BookPage with fresh unique page/element IDs while preserving linked captions.
 */
export function clonePageWithFreshIds(page: BookPage): BookPage {
  const idMap = new Map<string, string>();
  for (const el of page.elements) {
    idMap.set(el.id, createElementId(el.type === 'photo' ? 'ph' : 'tx'));
  }

  return {
    ...page,
    id: createElementId('pg'),
    background: { ...page.background },
    pageNumber: { ...page.pageNumber },
    strips: { ...page.strips },
    marginSlots: page.marginSlots ? JSON.parse(JSON.stringify(page.marginSlots)) : undefined,
    elements: page.elements.map((el) => {
      const nextId = idMap.get(el.id)!;
      if (el.type === 'photo') {
        return {
          ...el,
          id: nextId,
          rect: { ...el.rect },
          linkedCaptionId: el.linkedCaptionId ? idMap.get(el.linkedCaptionId) : undefined,
        };
      }
      return {
        ...el,
        id: nextId,
        rect: { ...el.rect },
        linkedPhotoBoxId: el.linkedPhotoBoxId ? idMap.get(el.linkedPhotoBoxId) : undefined,
      };
    }),
  };
}

export interface VisiblePhotoGeometry {
  /** Clipped visible rectangle of the photo inside the photo box (px relative to box) */
  visibleLeft: number;
  visibleTop: number;
  visibleWidth: number;
  visibleHeight: number;
  /** Full rendered image rectangle relative to the visible wrapper (px) */
  imgLeft: number;
  imgTop: number;
  imgWidth: number;
  imgHeight: number;
  hasVisibleArea: boolean;
}

/**
 * Clamps photo pan percentages so that when zoom >= 1.0 the photo always fills the entire
 * photo box edge-to-edge (no accidental white gaps). When zoom < 1.0, free panning in [-100, 100]
 * is allowed so the photo can be positioned anywhere inside the box.
 */
export function clampPhotoPan(
  boxW: number,
  boxH: number,
  photoW: number,
  photoH: number,
  zoom: number,
  panX: number,
  panY: number,
  rotation: number
): { panX: number; panY: number } {
  const safeZoom = Math.max(0.05, zoom);
  if (safeZoom < 1) {
    return {
      panX: Math.max(-100, Math.min(100, panX)),
      panY: Math.max(-100, Math.min(100, panY)),
    };
  }

  const safeBoxW = Math.max(1, boxW);
  const safeBoxH = Math.max(1, boxH);
  const isRotatedOdd = Math.abs(rotation % 180) === 90;
  const effPhotoW = Math.max(1, isRotatedOdd ? photoH : photoW);
  const effPhotoH = Math.max(1, isRotatedOdd ? photoW : photoH);

  const coverScale = Math.max(safeBoxW / effPhotoW, safeBoxH / effPhotoH);
  const imgW = effPhotoW * coverScale * safeZoom;
  const imgH = effPhotoH * coverScale * safeZoom;

  const maxPanX = Math.max(0, ((imgW - safeBoxW) / 2 / safeBoxW) * 100);
  const maxPanY = Math.max(0, ((imgH - safeBoxH) / 2 / safeBoxH) * 100);

  return {
    panX: Math.max(-maxPanX, Math.min(maxPanX, panX)),
    panY: Math.max(-maxPanY, Math.min(maxPanY, panY)),
  };
}

/**
 * Computes the natural direct-manipulation photo geometry and its exact clipped
 * visible intersection inside the photo frame box.
 *
 * - Scale is continuous (`coverScale * zoom`) for all zoom levels so 100% -> 95% is a smooth 5% step.
 * - At zoom >= 1.0: photo fills the box edge-to-edge and pan is clamped so no empty gap appears.
 * - At zoom < 1.0 (down to 0.25): photo shrinks proportionally and can be panned freely inside the box.
 * - Positive panX moves photo RIGHT; positive panY moves photo DOWN.
 * - The visible rectangle is clamped to [0..boxW] x [0..boxH], so borders, radii,
 *   and shadows wrap strictly the visible portion of the photo without being cut off.
 */
export function computeVisiblePhotoGeometry(
  boxW: number,
  boxH: number,
  photoW: number,
  photoH: number,
  zoom: number,
  panX: number,
  panY: number,
  rotation: number
): VisiblePhotoGeometry {
  const safeBoxW = Math.max(1, boxW);
  const safeBoxH = Math.max(1, boxH);
  const safeZoom = Math.max(0.05, zoom);
  const isRotatedOdd = Math.abs(rotation % 180) === 90;
  const effPhotoW = Math.max(1, isRotatedOdd ? photoH : photoW);
  const effPhotoH = Math.max(1, isRotatedOdd ? photoW : photoH);

  // Continuous scale across 100% so stepping 100% -> 95% shrinks smoothly by exactly 5%
  const coverScale = Math.max(safeBoxW / effPhotoW, safeBoxH / effPhotoH);
  const baseScale = coverScale * safeZoom;

  const imgW = effPhotoW * baseScale;
  const imgH = effPhotoH * baseScale;

  const clampedPan = clampPhotoPan(
    safeBoxW,
    safeBoxH,
    photoW,
    photoH,
    safeZoom,
    panX,
    panY,
    rotation
  );

  const offsetX = (clampedPan.panX / 100) * safeBoxW;
  const offsetY = (clampedPan.panY / 100) * safeBoxH;

  const rawLeft = (safeBoxW - imgW) / 2 + offsetX;
  const rawTop = (safeBoxH - imgH) / 2 + offsetY;
  const rawRight = rawLeft + imgW;
  const rawBottom = rawTop + imgH;

  const visibleLeft = Math.max(0, Math.min(safeBoxW, rawLeft));
  const visibleTop = Math.max(0, Math.min(safeBoxH, rawTop));
  const visibleRight = Math.max(0, Math.min(safeBoxW, rawRight));
  const visibleBottom = Math.max(0, Math.min(safeBoxH, rawBottom));

  const visibleWidth = Math.max(0, visibleRight - visibleLeft);
  const visibleHeight = Math.max(0, visibleBottom - visibleTop);

  return {
    visibleLeft,
    visibleTop,
    visibleWidth,
    visibleHeight,
    imgLeft: rawLeft - visibleLeft,
    imgTop: rawTop - visibleTop,
    imgWidth: imgW,
    imgHeight: imgH,
    hasVisibleArea: visibleWidth > 1 && visibleHeight > 1,
  };
}

/**
 * Checks whether a text element crosses into the unsafe trim or gutter margin zone.
 */
export function hasSafeMarginViolation(
  el: PageElement,
  trimWidthIn: number,
  trimHeightIn: number,
  safeMarginIn: number,
  gutterSafeIn: number,
  side: 'left' | 'right'
): boolean {
  if (el.type !== 'text') return false;
  const leftSafe = side === 'left' ? safeMarginIn : gutterSafeIn;
  const rightSafe = side === 'left' ? gutterSafeIn : safeMarginIn;
  const eps = 0.02;
  return (
    el.rect.x < leftSafe - eps ||
    el.rect.y < safeMarginIn - eps ||
    el.rect.x + el.rect.width > trimWidthIn - rightSafe + eps ||
    el.rect.y + el.rect.height > trimHeightIn - safeMarginIn + eps
  );
}
