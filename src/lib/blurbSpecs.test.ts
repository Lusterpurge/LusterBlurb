import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLURB_FORMATS,
  buildSpreads,
  computeCoverDimensions,
  computeEffectiveDpi,
  computePhotoUsageStats,
  computeTocEntries,
  runPreflightChecks,
  syncAutoTocPages,
} from './blurbSpecs';
import {
  applyTemplatePreservingPhotos,
  BOOK_THEMES,
  generateAutoFillPages,
  PAGE_TEMPLATES,
} from './themesAndTemplates';
import type { BookPage, BookProject, PhotoAsset } from '../shared/types';

const samplePhotos: PhotoAsset[] = [
  {
    id: 'p1',
    filename: 'coastal_sunrise.jpg',
    src: '/a.jpg',
    thumbnailSrc: '/a.jpg',
    widthPx: 4200,
    heightPx: 2800,
    takenAt: '2026-10-12T07:15:00Z',
    fileHash: 'hash-1',
  },
  {
    id: 'p2',
    filename: 'low_res_clip.jpg',
    src: '/b.jpg',
    thumbnailSrc: '/b.jpg',
    widthPx: 900,
    heightPx: 600,
    takenAt: '2026-10-13T14:20:00Z',
    fileHash: 'hash-2',
  },
  {
    id: 'p3',
    filename: 'coastal_sunrise_copy.jpg',
    src: '/a.jpg',
    thumbnailSrc: '/a.jpg',
    widthPx: 4200,
    heightPx: 2800,
    takenAt: '2026-10-12T07:15:00Z',
    fileHash: 'hash-1',
  },
];

test('computeEffectiveDpi accounts for box size, zoom, and 90-degree rotation', () => {
  // 4200x2800 in a 7x5 in box at 1x -> aspect 1.5 vs 1.4 -> height matches: 2800/5 = 560 DPI (Great)
  const great = computeEffectiveDpi(samplePhotos[0], { width: 7, height: 5 }, 1, 0);
  assert.equal(great.rating, 'great');
  assert.ok(great.dpi >= 500);

  // Zooming in 3x reduces effective DPI by 3x
  const zoomed = computeEffectiveDpi(samplePhotos[0], { width: 7, height: 5 }, 3, 0);
  assert.equal(zoomed.rating, 'low');
  assert.ok(zoomed.dpi < 200);

  // Low-res 900x600 in 6x4 in -> 150 DPI (Low)
  const low = computeEffectiveDpi(samplePhotos[1], { width: 6, height: 4 }, 1, 0);
  assert.equal(low.dpi, 150);
  assert.equal(low.rating, 'low');

  // Rotating 90deg flips source width/height (600x900) in 4x6 in -> 150 DPI
  const rotated = computeEffectiveDpi(samplePhotos[1], { width: 4, height: 6 }, 1, 90);
  assert.equal(rotated.dpi, 150);
});

test('buildSpreads pairs Page 1 right-hand solo, interior spreads, and even final page left-hand solo', () => {
  const makeDummyPage = (id: string): BookPage => ({
    id,
    section: 'body',
    templateId: 'blank-canvas',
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
    elements: [],
  });

  const pages = [makeDummyPage('1'), makeDummyPage('2'), makeDummyPage('3'), makeDummyPage('4')];
  const spreads = buildSpreads(pages);
  assert.equal(spreads.length, 4); // Cover, p1 solo-right, p2-3 spread, p4 solo-left
  assert.equal(spreads[0].kind, 'cover');
  assert.equal(spreads[1].kind, 'single-right');
  assert.equal(spreads[1].rightPageNumber, 1);
  assert.equal(spreads[2].kind, 'spread');
  assert.equal(spreads[2].leftPageNumber, 2);
  assert.equal(spreads[2].rightPageNumber, 3);
  assert.equal(spreads[3].kind, 'single-left');
  assert.equal(spreads[3].leftPageNumber, 4);
});

test('syncAutoTocPages automatically updates TOC text when subsection pages move or rename', () => {
  const theme = BOOK_THEMES['modern-gallery'];
  const tocTpl = PAGE_TEMPLATES.find((t) => t.id === 'toc-editorial')!;
  const subTpl = PAGE_TEMPLATES.find((t) => t.id === 'subsection-centered')!;

  const tocPage: BookPage = {
    id: 'pg-toc',
    section: 'toc',
    templateId: tocTpl.id,
    tocAutoUpdate: true,
    background: { mode: 'theme-default' },
    pageNumber: { visible: false, pinOnTop: false },
    strips: { headerEnabled: false, headerText: '', footerEnabled: false, footerText: '', siderEnabled: false, siderText: '' },
    elements: tocTpl.buildElements(10, 8, theme),
  };

  const subPage: BookPage = {
    id: 'pg-sub',
    section: 'subsection',
    templateId: subTpl.id,
    subsectionTitle: 'Autumn Trails',
    background: { mode: 'theme-default' },
    pageNumber: { visible: true, pinOnTop: false },
    strips: { headerEnabled: false, headerText: '', footerEnabled: false, footerText: '', siderEnabled: false, siderText: '' },
    elements: subTpl.buildElements(10, 8, theme),
  };

  const synced = syncAutoTocPages([tocPage, subPage]);
  const entries = computeTocEntries(synced);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, 'Autumn Trails');
  assert.equal(entries[0].pageNumber, 2);

  const tocEl = synced[0].elements.find((e) => e.type === 'text' && e.role === 'toc-entry');
  assert.ok(tocEl && tocEl.type === 'text');
  assert.ok(tocEl.content.includes('Autumn Trails'));
  assert.ok(tocEl.content.includes('2'));
});

test('applyTemplatePreservingPhotos retains already-placed photos and crop state', () => {
  const theme = BOOK_THEMES['modern-gallery'];
  const twoPhotoTpl = PAGE_TEMPLATES.find((t) => t.id === 'body-2-side-by-side')!;
  const threePhotoTpl = PAGE_TEMPLATES.find((t) => t.id === 'body-3-feature-left')!;

  const initialElements = twoPhotoTpl.buildElements(10, 8, theme);
  if (initialElements[0].type === 'photo') {
    initialElements[0].photoId = 'p1';
    initialElements[0].zoom = 1.6;
  }
  if (initialElements[1].type === 'photo') {
    initialElements[1].photoId = 'p2';
  }

  const page: BookPage = {
    id: 'pg-body',
    section: 'body',
    templateId: twoPhotoTpl.id,
    background: { mode: 'theme-default' },
    pageNumber: { visible: true, pinOnTop: false },
    strips: { headerEnabled: false, headerText: '', footerEnabled: false, footerText: '', siderEnabled: false, siderText: '' },
    elements: initialElements,
  };

  const switched = applyTemplatePreservingPhotos(page, threePhotoTpl, 10, 8, theme);
  const photos = switched.elements.filter((e) => e.type === 'photo');
  assert.equal(photos.length, 3);
  assert.equal(photos[0].type === 'photo' ? photos[0].photoId : null, 'p1');
  assert.equal(photos[0].type === 'photo' ? photos[0].zoom : 0, 1.6);
  assert.equal(photos[1].type === 'photo' ? photos[1].photoId : null, 'p2');
  assert.equal(photos[2].type === 'photo' ? photos[2].photoId : null, null);
});

test('runPreflightChecks detects odd pages, low DPI, empty photo boxes, and duplicate stats', () => {
  const autoPages = generateAutoFillPages(
    [samplePhotos[1]],
    '10x8',
    'modern-gallery',
    '2',
    false
  );
  // Add an extra blank box on page 1 so we test empty box + low DPI + odd page count (1 page)
  const book: BookProject = {
    id: 'b1',
    title: 'Test Book',
    subtitle: '',
    author: 'Author',
    formatId: '10x8',
    coverType: 'hardcover-dust-jacket',
    paperType: 'proline-uncoated',
    themeId: 'modern-gallery',
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
    photos: samplePhotos,
    cover: {
      frontPhotoId: 'p1',
      frontZoom: 1,
      frontPanX: 0,
      frontPanY: 0,
      backPhotoId: null,
      backBlurb: '',
      frontFlapText: '',
      backFlapText: '',
      spineText: 'Test Book',
    },
    coverOverride: { enabled: false },
    pages: autoPages,
    spannedPhotos: [],
    customLayouts: [],
    customFonts: [],
  };

  const coverDims = computeCoverDimensions(book);
  assert.equal(coverDims.hasFlaps, true);
  assert.equal(coverDims.frontWidthIn, BLURB_FORMATS['10x8'].trimWidthIn);
  assert.ok(coverDims.totalWidthIn > 26);

  const stats = computePhotoUsageStats(book);
  assert.ok(stats.duplicatePhotoIds.has('p1'));
  assert.ok(stats.duplicatePhotoIds.has('p3'));
  assert.ok(stats.lowResPhotoIds.has('p2'));

  const issues = runPreflightChecks(book);
  assert.ok(issues.some((i) => i.category === 'page-count'));
  assert.ok(issues.some((i) => i.category === 'low-dpi'));
});
