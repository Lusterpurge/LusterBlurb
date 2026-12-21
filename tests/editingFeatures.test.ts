import { describe, expect, it } from 'vitest';
import { computeEffectiveDpi } from '../src/renderer/lib/blurbSpecs';
import {
  clonePageWithFreshIds,
  computeVisiblePhotoGeometry,
  FLOURISH_LIBRARY,
  getMarginSlotRect,
  hasSafeMarginViolation,
  isFrameMoveLocked,
  isMarginSlotCoveredByPhoto,
  isPhotoContentLocked,
  isTextContentLocked,
  MARGIN_POSITIONS,
} from '../src/renderer/lib/editingHelpers';
import type { BookPage, PhotoBoxElement, TextBoxElement } from '../src/renderer/uiTypes';

function makeSamplePage(): BookPage {
  const photo: PhotoBoxElement = {
    id: 'ph_1',
    type: 'photo',
    rect: { x: 0.1, y: 0.1, width: 3.0, height: 2.0 },
    photoId: 'img_1',
    zoom: 1,
    panX: 0,
    panY: 0,
    rotation: 0,
    borderWidthIn: 0,
    borderColor: '#ffffff',
    linkedCaptionId: 'tx_1',
  };
  const caption: TextBoxElement = {
    id: 'tx_1',
    type: 'text',
    rect: { x: 0.5, y: 2.3, width: 3.0, height: 0.6 },
    content: 'Sunset at the coast',
    fontFamily: 'Inter',
    fontSizePt: 11,
    bold: false,
    italic: true,
    underline: false,
    align: 'left',
    color: '#222222',
    role: 'caption',
    linkedPhotoBoxId: 'ph_1',
  };
  return {
    id: 'pg_1',
    section: 'body',
    templateId: 'body-1-full',
    background: { mode: 'theme-default' },
    pageNumber: { visible: true, pinOnTop: false },
    strips: {
      headerEnabled: false,
      headerText: '',
      footerEnabled: false,
      footerText: '',
      siderEnabled: false,
      siderText: '',
    },
    elements: [photo, caption],
  };
}

describe('Milestone B — Granular Locks', () => {
  it('lockAllFrames locks box movement/resize while still allowing photo swaps and text editing', () => {
    const page = makeSamplePage();
    const [photo, text] = page.elements;
    const locks = { lockAllFrames: true, lockAllPhotos: false, lockAllText: false };

    expect(isFrameMoveLocked(locks, page, photo)).toBe(true);
    expect(isFrameMoveLocked(locks, page, text)).toBe(true);
    expect(isPhotoContentLocked(locks, page, photo)).toBe(false);
    expect(isTextContentLocked(locks, page, text)).toBe(false);
  });

  it('lockAllPhotos locks photo boxes without locking text boxes', () => {
    const page = makeSamplePage();
    const [photo, text] = page.elements;
    const locks = { lockAllFrames: false, lockAllPhotos: true, lockAllText: false };

    expect(isPhotoContentLocked(locks, page, photo)).toBe(true);
    expect(isFrameMoveLocked(locks, page, photo)).toBe(true);
    expect(isTextContentLocked(locks, page, text)).toBe(false);
    expect(isFrameMoveLocked(locks, page, text)).toBe(false);
  });

  it('page.locked and element.locked override global unlocked state', () => {
    const page = makeSamplePage();
    page.locked = true;
    const [photo, text] = page.elements;
    const unlocked = { lockAllFrames: false, lockAllPhotos: false, lockAllText: false };

    expect(isFrameMoveLocked(unlocked, page, photo)).toBe(true);
    expect(isPhotoContentLocked(unlocked, page, photo)).toBe(true);
    expect(isTextContentLocked(unlocked, page, text)).toBe(true);

    page.locked = false;
    text.locked = true;
    expect(isTextContentLocked(unlocked, page, text)).toBe(true);
    expect(isPhotoContentLocked(unlocked, page, photo)).toBe(false);
  });

  it('page.framesLocked blocks moving/resizing frames while permitting photo swaps and text edits', () => {
    const page = makeSamplePage();
    page.framesLocked = true;
    const [photo, text] = page.elements;
    const unlocked = { lockAllFrames: false, lockAllPhotos: false, lockAllText: false };

    expect(isFrameMoveLocked(unlocked, page, photo)).toBe(true);
    expect(isFrameMoveLocked(unlocked, page, text)).toBe(true);
    expect(isPhotoContentLocked(unlocked, page, photo)).toBe(false);
    expect(isTextContentLocked(unlocked, page, text)).toBe(false);
  });
});

describe('Milestone B — 7-Position Margin Slots & Flourishes', () => {
  it('defines all 7 margin slots and 6 vector flourishes', () => {
    expect(MARGIN_POSITIONS).toHaveLength(7);
    expect(Object.keys(FLOURISH_LIBRARY)).toHaveLength(6);
  });

  it('mirrors outer-side between left and right pages', () => {
    const leftRect = getMarginSlotRect('outer-side', 10, 8, 'left');
    const rightRect = getMarginSlotRect('outer-side', 10, 8, 'right');
    expect(leftRect.x).toBeLessThan(1);
    expect(rightRect.x).toBeGreaterThan(9);
  });

  it('detects when a placed photo covers a margin slot and ignores empty photo frames', () => {
    const page = makeSamplePage();
    // Photo at (0.1, 0.1, 3x2) covers top-left corner slot, but not bottom-right
    expect(isMarginSlotCoveredByPhoto(page, 'top-left', 10, 8, 'left')).toBe(true);
    expect(isMarginSlotCoveredByPhoto(page, 'bottom-right', 10, 8, 'left')).toBe(false);

    // If the photo frame is empty (photoId: null), it should NOT hide the margin slot
    (page.elements[0] as PhotoBoxElement).photoId = null;
    expect(isMarginSlotCoveredByPhoto(page, 'top-left', 10, 8, 'left')).toBe(false);
  });
});

describe('Milestone B — Page Duplication', () => {
  it('clones a page with fresh IDs while preserving linked caption references', () => {
    const original = makeSamplePage();
    const copy = clonePageWithFreshIds(original);

    expect(copy.id).not.toBe(original.id);
    expect(copy.elements).toHaveLength(2);
    const [copiedPhoto, copiedCaption] = copy.elements;
    expect(copiedPhoto.id).not.toBe(original.elements[0].id);
    expect(copiedCaption.id).not.toBe(original.elements[1].id);
    if (copiedPhoto.type === 'photo' && copiedCaption.type === 'text') {
      expect(copiedPhoto.linkedCaptionId).toBe(copiedCaption.id);
      expect(copiedCaption.linkedPhotoBoxId).toBe(copiedPhoto.id);
    }
  });
});

describe('Milestone C — Free Photo Positioning, Visible-Portion Borders & Margin Alerts', () => {
  it('fills box at 1x, shrinks below 1x, moves naturally with positive pan, and clamps visible border rect', () => {
    // 1x centered fills 400x300 box
    const full = computeVisiblePhotoGeometry(400, 300, 1200, 900, 1, 0, 0, 0);
    expect(full.visibleLeft).toBe(0);
    expect(full.visibleTop).toBe(0);
    expect(full.visibleWidth).toBe(400);
    expect(full.visibleHeight).toBe(300);

    // 0.5x shrinks to 200x150 centered at (100, 75)
    const shrunk = computeVisiblePhotoGeometry(400, 300, 1200, 900, 0.5, 0, 0, 0);
    expect(shrunk.visibleWidth).toBe(200);
    expect(shrunk.visibleHeight).toBe(150);
    expect(shrunk.visibleLeft).toBe(100);
    expect(shrunk.visibleTop).toBe(75);

    // Positive panX moves photo RIGHT and clamps visible rect cleanly inside box
    const shiftedRight = computeVisiblePhotoGeometry(400, 300, 1200, 900, 0.5, 40, 0, 0);
    expect(shiftedRight.visibleLeft).toBeGreaterThan(shrunk.visibleLeft);
    expect(shiftedRight.visibleLeft + shiftedRight.visibleWidth).toBeLessThanOrEqual(400);
  });

  it('detects text boxes violating outer safe margin or gutter margin', () => {
    const page = makeSamplePage();
    const text = page.elements[1] as TextBoxElement;
    // Safe at x=0.5, y=2.3, w=3, h=0.6 on 10x8 page with 0.375 outer / 0.5 gutter
    expect(hasSafeMarginViolation(text, 10, 8, 0.375, 0.5, 'left')).toBe(false);

    // Violates outer left margin when x=0.1
    const edgeText: TextBoxElement = { ...text, rect: { x: 0.1, y: 2.0, width: 2, height: 0.5 } };
    expect(hasSafeMarginViolation(edgeText, 10, 8, 0.375, 0.5, 'left')).toBe(true);
  });

  it('computes accurate effective DPI when zoomed below 100% (shrunk smaller than box)', () => {
    // 1200x900 photo in 4x3 in box: 300 DPI at 1x, 600 DPI at 0.5x, 150 DPI at 2x
    const at1x = computeEffectiveDpi({ widthPx: 1200, heightPx: 900 }, { width: 4, height: 3 }, 1, 0);
    const atHalf = computeEffectiveDpi({ widthPx: 1200, heightPx: 900 }, { width: 4, height: 3 }, 0.5, 0);
    const at2x = computeEffectiveDpi({ widthPx: 1200, heightPx: 900 }, { width: 4, height: 3 }, 2, 0);

    expect(at1x.dpi).toBe(300);
    expect(atHalf.dpi).toBe(600);
    expect(atHalf.rating).toBe('great');
    expect(at2x.dpi).toBe(150);
    expect(at2x.rating).toBe('low');
  });
});
