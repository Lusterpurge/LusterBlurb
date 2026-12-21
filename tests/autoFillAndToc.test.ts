import { describe, expect, it } from 'vitest';
import {
  deletePhotoBoxFromPage,
  generateAutoFillPages,
  unlinkCaptionFromPhotoBox,
} from '@shared/autoFill';
import { resolveTableOfContents } from '@shared/blurbSpecs';
import { BOOK_THEMES } from '@shared/themes';
import type { BookPage, PhotoAsset, PhotoBoxElement } from '@shared/types';

function makePhoto(id: string, w: number, h: number, dateIso: string): PhotoAsset {
  return {
    id,
    originalName: `${id}.jpg`,
    quarantinedFile: `photos/${id}.jpg`,
    thumbnailFile: `thumbnails/${id}.webp`,
    contentHash: `hash_${id}`,
    widthPx: w,
    heightPx: h,
    dateTakenIso: dateIso,
    importedAtIso: '2026-12-17T00:00:00Z',
  };
}

describe('Smart Auto-Fill, Linked Captions & Auto-Updating TOC', () => {
  const theme = BOOK_THEMES[0];

  it('auto-fills photos chronologically with linked captions', () => {
    const photos = [
      makePhoto('later', 4000, 3000, '2026-06-02T10:00:00Z'),
      makePhoto('earlier', 4000, 3000, '2026-06-01T10:00:00Z'),
    ];
    const pages = generateAutoFillPages(photos, '10x8', 'hardcover-imagewrap', theme, {
      photosPerPage: 2,
      includeCaptions: true,
    });

    expect(pages).toHaveLength(1);
    const photoBoxes = pages[0].elements.filter(
      (e): e is PhotoBoxElement => e.type === 'photo'
    );
    expect(photoBoxes.map((b) => b.photoId)).toEqual(['earlier', 'later']);
    expect(photoBoxes[0].linkedCaptionId).toBeTruthy();
  });

  it('deletes linked caption when photo box is deleted, unless unlinked first', () => {
    const photos = [makePhoto('p1', 4000, 3000, '2026-06-01T10:00:00Z')];
    const [page] = generateAutoFillPages(photos, '10x8', 'hardcover-imagewrap', theme, {
      photosPerPage: 1,
      includeCaptions: true,
    });
    const pbox = page.elements.find((e): e is PhotoBoxElement => e.type === 'photo')!;
    expect(page.elements).toHaveLength(2); // photo + linked caption

    // Deleting directly removes both photo box and linked caption
    const afterDirectDelete = deletePhotoBoxFromPage(page, pbox.id);
    expect(afterDirectDelete.elements).toHaveLength(0);

    // Unlinking first preserves the caption when photo box is deleted
    const unlinked = unlinkCaptionFromPhotoBox(page, pbox.id);
    const afterUnlinkedDelete = deletePhotoBoxFromPage(unlinked, pbox.id);
    expect(afterUnlinkedDelete.elements).toHaveLength(1);
    expect(afterUnlinkedDelete.elements[0].type).toBe('text');
  });

  it('auto-resolves Table of Contents entries from subsection pages and updates when reordered', () => {
    const pages: BookPage[] = [
      { id: 'p1', sectionType: 'copyright', templateId: null, background: { kind: 'theme' }, pageNumber: { visible: false, pinOnTop: false }, elements: [] },
      { id: 'p2', sectionType: 'toc', templateId: 'toc-classic', tocAutoUpdate: true, background: { kind: 'theme' }, pageNumber: { visible: false, pinOnTop: false }, elements: [] },
      { id: 'p3', sectionType: 'subsection', subsectionTitle: 'Summer in Italy', templateId: 'subsection-editorial', background: { kind: 'theme' }, pageNumber: { visible: true, pinOnTop: false }, elements: [] },
      { id: 'p4', sectionType: 'body', templateId: null, background: { kind: 'theme' }, pageNumber: { visible: true, pinOnTop: false }, elements: [] },
      { id: 'p5', sectionType: 'subsection', subsectionTitle: 'Autumn Road Trip', templateId: 'subsection-minimal', background: { kind: 'theme' }, pageNumber: { visible: true, pinOnTop: false }, elements: [] },
    ];

    expect(resolveTableOfContents(pages)).toEqual([
      { pageId: 'p3', pageNumber: 3, title: 'Summer in Italy' },
      { pageId: 'p5', pageNumber: 5, title: 'Autumn Road Trip' },
    ]);

    // Insert a page before p3 and verify TOC page numbers shift automatically
    const reordered = [pages[0], pages[1], pages[3], pages[2], pages[4]];
    expect(resolveTableOfContents(reordered)).toEqual([
      { pageId: 'p3', pageNumber: 4, title: 'Summer in Italy' },
      { pageId: 'p5', pageNumber: 5, title: 'Autumn Road Trip' },
    ]);
  });
});
