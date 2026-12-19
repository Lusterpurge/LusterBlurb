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
