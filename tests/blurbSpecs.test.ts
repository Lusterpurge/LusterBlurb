import { describe, expect, it } from 'vitest';
import {
  BLURB_FORMATS,
  calculateCoverGeometry,
  calculateEffectiveDpi,
  getInteriorGeometry,
  sortPhotosChronologically,
} from '@shared/blurbSpecs';
import type { PhotoAsset } from '@shared/types';

describe('Blurb Spec Engine', () => {
  it('defines all 6 standard Blurb photo book sizes', () => {
    expect(Object.keys(BLURB_FORMATS).sort()).toEqual([
      '10x8',
      '12x12',
      '13x11',
      '5x5',
      '7x7',
      '8x10',
    ]);
  });

  it('computes interior PDF dimensions with 0.125 in bleed and asymmetric gutter margins', () => {
    const geom = getInteriorGeometry('10x8', 'hardcover-dust-jacket');
    expect(geom.pdfWidthIn).toBe(10.125);
    expect(geom.pdfHeightIn).toBe(8.25);
    // Right page has 0.5" gutter on left, 0.25" safe margin on right
    expect(geom.safeRectRightPage.x).toBe(0.5);
    expect(geom.safeRectRightPage.width).toBe(9.25);
    // Left page has 0.25" safe margin on left, 0.5" gutter on right
    expect(geom.safeRectLeftPage.x).toBe(0.25);
    expect(geom.safeRectLeftPage.width).toBe(9.25);
  });

  it('relaxes gutter margin for layflat books', () => {
    const geom = getInteriorGeometry('10x8', 'layflat-imagewrap');
    expect(geom.safeRectRightPage.x).toBe(0.125);
  });

  it('scales spine width with page count and paper thickness, and supports manual override', () => {
    const thin = calculateCoverGeometry('10x8', 'hardcover-imagewrap', 'standard', 40);
    const thick = calculateCoverGeometry('10x8', 'hardcover-imagewrap', 'mohawk-pearl', 200);
    expect(thick.spineWidthIn).toBeGreaterThan(thin.spineWidthIn);
    expect(thick.totalWidthIn).toBeGreaterThan(thin.totalWidthIn);
    expect(thin.isOverridden).toBe(false);

    const dustJacket = calculateCoverGeometry('10x8', 'hardcover-dust-jacket', 'premium-lustre', 80);
    expect(dustJacket.flapWidthIn).toBe(3.25);

    const overridden = calculateCoverGeometry('10x8', 'hardcover-dust-jacket', 'premium-lustre', 80, {
      enabled: true,
      totalWidthIn: 27.625,
      totalHeightIn: 8.5,
      spineWidthIn: 0.625,
      flapWidthIn: 3.25,
      bleedIn: 0.125,
    });
    expect(overridden.isOverridden).toBe(true);
    expect(overridden.totalWidthIn).toBe(27.625);
    expect(overridden.spineWidthIn).toBe(0.625);
  });

  it('calculates effective print DPI accurately with zoom and rotation', () => {
    // 3000x2000 px placed in a 10x6.67 in box = ~300 DPI
    const ok = calculateEffectiveDpi({ widthPx: 3000, heightPx: 2000 }, 10, 6.666);
    expect(ok.effectiveDpi).toBeGreaterThanOrEqual(299);
    expect(ok.status).toBe('ok');

    // Zooming in 2x halves the effective DPI -> 150 DPI (error)
    const zoomed = calculateEffectiveDpi({ widthPx: 3000, heightPx: 2000 }, 10, 6.666, 2);
    expect(zoomed.effectiveDpi).toBeLessThan(200);
    expect(zoomed.status).toBe('error');

    // Mid-range 240 DPI -> warning
    const warn = calculateEffectiveDpi({ widthPx: 2400, heightPx: 1600 }, 10, 6.666, 1);
    expect(warn.status).toBe('warning');
  });

  it('sorts photos oldest to newest using EXIF dateTakenIso with importedAt fallback', () => {
    const photos: PhotoAsset[] = [
      {
        id: 'p3',
        originalName: 'c.jpg',
        quarantinedFile: 'photos/c.jpg',
        thumbnailFile: 'thumbnails/c.webp',
        contentHash: 'h3',
        widthPx: 4000,
        heightPx: 3000,
        dateTakenIso: '2026-08-12T10:00:00Z',
        importedAtIso: '2026-12-01T00:00:00Z',
      },
      {
        id: 'p1',
        originalName: 'a.jpg',
        quarantinedFile: 'photos/a.jpg',
        thumbnailFile: 'thumbnails/a.webp',
        contentHash: 'h1',
        widthPx: 4000,
        heightPx: 3000,
        dateTakenIso: '2025-05-01T08:00:00Z',
        importedAtIso: '2026-12-01T00:00:00Z',
      },
      {
        id: 'p2',
        originalName: 'b.jpg',
        quarantinedFile: 'photos/b.jpg',
        thumbnailFile: 'thumbnails/b.webp',
        contentHash: 'h2',
        widthPx: 4000,
        heightPx: 3000,
        dateTakenIso: null,
        importedAtIso: '2026-01-15T12:00:00Z',
      },
    ];
    expect(sortPhotosChronologically(photos).map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
  });
});
