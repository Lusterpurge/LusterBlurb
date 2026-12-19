import { describe, expect, it } from 'vitest';
import {
  clonePageWithFreshIds,
  FLOURISH_LIBRARY,
  getMarginSlotRect,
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
