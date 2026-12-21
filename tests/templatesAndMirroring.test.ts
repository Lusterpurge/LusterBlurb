import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { BookPage, BookProject, PhotoBoxElement, TextBoxElement } from '../src/renderer/uiTypes';
import { BOOK_THEMES } from '../src/renderer/lib/themesAndTemplates';
import {
  classifySpreadPhotoRect,
  getPageSide,
  getSpreadPageIdsForPage,
  mirrorMarginSlots,
  mirrorPageElements,
  reconcilePagesAfterParityShift,
  reconcileSpannedPhotosForPages,
} from '../src/renderer/lib/pageMirroring';
import {
  applyPageTemplateDefinition,
  applySpreadTemplateDefinition,
  filterTemplates,
  getAllTemplateDefinitions,
  getAllTemplateStyles,
  getTemplateDefinitionById,
  instantiatePageTemplate,
  instantiateSpreadTemplate,
} from '../src/renderer/lib/templateRegistry';

const THEME = BOOK_THEMES['modern-gallery'];

function makeBlankPage(id: string, elements: BookPage['elements'] = []): BookPage {
  return {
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
    elements,
  };
}

test('getPageSide maps page 1 to right, page 2 to left, page 32 to left, page 33 to right', () => {
  assert.equal(getPageSide(0), 'right'); // Page 1
  assert.equal(getPageSide(1), 'left'); // Page 2
  assert.equal(getPageSide(2), 'right'); // Page 3
  assert.equal(getPageSide(31), 'left'); // Page 32
  assert.equal(getPageSide(32), 'right'); // Page 33
});

test('mirrorMarginSlots swaps left and right corners while preserving center and outer-side', () => {
  const mirrored = mirrorMarginSlots({
    'top-left': { kind: 'flourish', flourishId: 'classic-rule', visibilityMode: 'always' },
    'bottom-right': { kind: 'page-number', visibilityMode: 'always' },
    'top-center': { kind: 'text', text: 'Header', visibilityMode: 'always' },
  });
  if (!mirrored) throw new Error('Expected mirrored margin slots');
  assert.equal(mirrored['top-right']?.kind, 'flourish');
  assert.equal(mirrored['top-left'], undefined);
  assert.equal(mirrored['bottom-left']?.kind, 'page-number');
  assert.equal(mirrored['bottom-right'], undefined);
  assert.equal(mirrored['top-center']?.text, 'Header');
});

test('mirrorPageElements flips horizontal x coordinates and left/right text alignment', () => {
  const photo: PhotoBoxElement = {
    id: 'ph-1',
    type: 'photo',
    rect: { x: 1, y: 1, width: 3, height: 4 },
    photoId: 'img-1',
    zoom: 1,
    panX: 0,
    panY: 0,
    rotation: 0,
    borderWidthIn: 0,
    borderColor: '#000',
  };
  const caption: TextBoxElement = {
    id: 'tx-1',
    type: 'text',
    rect: { x: 1, y: 5.5, width: 3, height: 0.5 },
    content: 'Caption',
    fontFamily: 'Lora',
    fontSizePt: 10,
    bold: false,
    italic: true,
    underline: false,
    align: 'left',
    color: '#333',
    role: 'caption',
  };
  const centered: TextBoxElement = {
    ...caption,
    id: 'tx-2',
    align: 'center',
  };

  const mirrored = mirrorPageElements([photo, caption, centered], 10);
  assert.equal(mirrored[0].rect.x, 6); // 10 - (1 + 3)
  assert.equal(mirrored[1].rect.x, 6);
  assert.equal((mirrored[1] as TextBoxElement).align, 'right');
  assert.equal((mirrored[2] as TextBoxElement).align, 'center');
});

test('reconcilePagesAfterParityShift always mirrors flourishes and respects mirrorElements flag', () => {
  const p1 = makeBlankPage('p1');
  const p2: BookPage = {
    ...makeBlankPage('p2', [
      {
        id: 'ph-a',
        type: 'photo',
        rect: { x: 0.5, y: 1, width: 3, height: 3 },
        photoId: 'img-1',
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0,
        borderColor: '#000',
      },
    ]),
    marginSlots: {
      'top-left': { kind: 'flourish', flourishId: 'classic-rule', visibilityMode: 'always' },
    },
  };
  const inserted = makeBlankPage('p-new');

  // Inserting 1 page before p2 shifts p2 from index 1 (left) to index 2 (right)
  const shiftedWithMirror = reconcilePagesAfterParityShift(
    [p1, p2],
    [p1, inserted, p2],
    10,
    true
  );
  assert.equal(shiftedWithMirror[2].elements[0].rect.x, 6.5); // 10 - (0.5 + 3)
  assert.equal(shiftedWithMirror[2].marginSlots?.['top-right']?.kind, 'flourish');
  assert.equal(shiftedWithMirror[2].marginSlots?.['top-left'], undefined);

  // When mirrorElements === false, flourishes STILL mirror but photo box stays at x = 0.5
  const shiftedNoElementMirror = reconcilePagesAfterParityShift(
    [p1, p2],
    [p1, inserted, p2],
    10,
    false
  );
  assert.equal(shiftedNoElementMirror[2].elements[0].rect.x, 0.5);
  assert.equal(shiftedNoElementMirror[2].marginSlots?.['top-right']?.kind, 'flourish');
});

test('classifySpreadPhotoRect classifies left, right, and gutter-spanning rectangles accurately', () => {
  assert.equal(classifySpreadPhotoRect({ x: 0.5, y: 1, width: 4, height: 4 }, 10), 'left');
  assert.equal(classifySpreadPhotoRect({ x: 10.5, y: 1, width: 4, height: 4 }, 10), 'right');
  assert.equal(classifySpreadPhotoRect({ x: 7.5, y: 1, width: 5, height: 4 }, 10), 'spanned');
  // Edge touching gutter within epsilon stays on its page
  assert.equal(classifySpreadPhotoRect({ x: 0, y: 0, width: 10.02, height: 8 }, 10), 'left');
  assert.equal(classifySpreadPhotoRect({ x: 9.98, y: 0, width: 10, height: 8 }, 10), 'right');
});

test('reconcileSpannedPhotosForPages keeps only adjacent (Left, Right) interior spread pairs', () => {
  const p1 = makeBlankPage('p1');
  const p2 = makeBlankPage('p2');
  const p3 = makeBlankPage('p3');
  const p4 = makeBlankPage('p4');
  const spans = [
    {
      id: 'sp-1',
      type: 'spanned-photo' as const,
      leftPageId: 'p2',
      rightPageId: 'p3',
      rect: { x: 5, y: 1, width: 10, height: 6 },
      photoId: null,
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 0 as const,
      borderWidthIn: 0,
      borderColor: '#000',
    },
  ];
  assert.equal(reconcileSpannedPhotosForPages(spans, [p1, p2, p3, p4]).length, 1);
  // Deleting p1 shifts p2 to index 0 (solo right), breaking the (p2, p3) spread
  assert.equal(reconcileSpannedPhotosForPages(spans, [p2, p3, p4]).length, 0);
});

test('JSON template extension packs register Basic + Modern styles and filter accurately', () => {
  const styles = getAllTemplateStyles();
  assert.ok(styles.some((s) => s.id === 'basic'));
  assert.ok(styles.some((s) => s.id === 'modern'));

  const allDefs = getAllTemplateDefinitions();
  assert.ok(allDefs.length >= 30);

  // Single-page 5+ filter
  const single5Plus = filterTemplates({
    section: 'body',
    scope: 'page',
    photoCount: '5+',
    captionMode: 'any',
    styleId: 'all',
  });
  assert.ok(single5Plus.length >= 2);
  assert.ok(single5Plus.every((t) => t.photoCount >= 5 && t.scope === 'page'));

  // Spread templates range from Blank (0) and 1 to 5+
  for (const cnt of ['0', '1', '2', '3', '4', '5+'] as const) {
    const res = filterTemplates({
      section: 'body',
      scope: 'spread',
      photoCount: cnt,
      captionMode: 'any',
      styleId: 'all',
    });
    assert.ok(res.length >= 1, `Expected at least 1 spread template for count ${cnt}`);
  }

  // Modern style pack filter
  const modernSingle = filterTemplates({
    section: 'body',
    scope: 'page',
    photoCount: 'all',
    captionMode: 'any',
    styleId: 'modern',
  });
  const modernSpread = filterTemplates({
    section: 'body',
    scope: 'spread',
    photoCount: 'all',
    captionMode: 'any',
    styleId: 'modern',
  });
  assert.ok(modernSingle.length >= 2);
  assert.ok(modernSpread.length >= 2);
});

test('Basic templates apply zero forced borders while Modern templates apply thick solid borders', () => {
  const basicTpl = getTemplateDefinitionById('body-3-feature-outer')!;
  const modernTpl = getTemplateDefinitionById('modern-1-bold-frame')!;

  const basicRight = instantiatePageTemplate(basicTpl, 10, 8, THEME, 'right', true);
  const basicLeft = instantiatePageTemplate(basicTpl, 10, 8, THEME, 'left', true);
  const basicPhotosR = basicRight.elements.filter((e): e is PhotoBoxElement => e.type === 'photo');
  const basicPhotosL = basicLeft.elements.filter((e): e is PhotoBoxElement => e.type === 'photo');

  assert.equal(basicPhotosR[0].borderWidthIn, 0);
  // Asymmetric feature photo mirrors across the page on Left side
  assert.ok(
    Math.abs(basicPhotosL[0].rect.x - (10 - basicPhotosR[0].rect.x - basicPhotosR[0].rect.width)) <
      0.01
  );

  const modernInst = instantiatePageTemplate(modernTpl, 10, 8, THEME, 'right', true);
  const modernPhoto = modernInst.elements.find((e): e is PhotoBoxElement => e.type === 'photo')!;
  assert.ok(modernPhoto.borderWidthIn >= 0.1);
});

test('applySpreadTemplateDefinition preserves existing photos across left, spanned, and right in reading order', () => {
  const leftPage = makeBlankPage('p-left', [
    {
      id: 'ph-l1',
      type: 'photo',
      rect: { x: 0.5, y: 1, width: 4, height: 5 },
      photoId: 'photo-A',
      zoom: 1.2,
      panX: 5,
      panY: -5,
      rotation: 0,
      borderWidthIn: 0,
      borderColor: '#D6D3D1',
    },
  ]);
  const rightPage = makeBlankPage('p-right', [
    {
      id: 'ph-r1',
      type: 'photo',
      rect: { x: 1, y: 1, width: 5, height: 5 },
      photoId: 'photo-C',
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 90,
      borderWidthIn: 0,
      borderColor: '#D6D3D1',
    },
  ]);

  const mockBook: BookProject = {
    id: 'b-1',
    title: 'Test',
    subtitle: '',
    author: '',
    formatId: '10x8',
    coverType: 'hardcover-imagewrap',
    paperType: 'proline-uncoated',
    themeId: 'modern-gallery',
    coverOverride: { enabled: false },
    createdAt: '',
    updatedAt: '',
    photos: [],
    cover: {
      frontPhotoId: null,
      frontZoom: 1,
      frontPanX: 0,
      frontPanY: 0,
      backPhotoId: null,
      spineText: '',
      backBlurb: '',
      frontFlapText: '',
      backFlapText: '',
    },
    pages: [makeBlankPage('p-1'), leftPage, rightPage],
    spannedPhotos: [
      {
        id: 'sp-existing',
        type: 'spanned-photo',
        leftPageId: 'p-left',
        rightPageId: 'p-right',
        rect: { x: 7, y: 1, width: 6, height: 5 },
        photoId: 'photo-B',
        zoom: 1.5,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0,
        borderColor: '#D6D3D1',
      },
    ],
    customLayouts: [],
    customFonts: [],
  };

  // Apply Modern 3-photo asymmetric spread (2 left-page boxes at x=0.08 + 1 spanned hero at x=0.70)
  const tpl = getTemplateDefinitionById('modern-spread-3-bold-asymmetric')!;
  const updated = applySpreadTemplateDefinition(mockBook, 'p-left', 'p-right', tpl, 10, 8, THEME);

  const nextLeft = updated.pages.find((p) => p.id === 'p-left')!;
  const nextSpans = updated.spannedPhotos.filter(
    (s) => s.leftPageId === 'p-left' && s.rightPageId === 'p-right'
  );

  // Reading order carries photo-A & photo-B into the 2 left frames, photo-C into the spanned frame
  const leftAssigned = nextLeft.elements.filter((e): e is PhotoBoxElement => e.type === 'photo');
  assert.equal(leftAssigned.length, 2);
  assert.equal(leftAssigned[0].photoId, 'photo-A');
  assert.equal(leftAssigned[1].photoId, 'photo-B');
  assert.ok(leftAssigned[0].borderWidthIn >= 0.1); // Modern thick border applied

  assert.equal(nextSpans.length, 1);
  assert.equal(nextSpans[0].photoId, 'photo-C');
  assert.equal(nextSpans[0].rotation, 90);
  assert.ok(nextSpans[0].borderWidthIn >= 0.1);

  // Also test instantiating a basic spread with selective captions (2 left photos, 1 right photo + 1 caption)
  const selectiveTpl = getTemplateDefinitionById('spread-3-asymmetric-2left-1right')!;
  const inst = instantiateSpreadTemplate(selectiveTpl, 'p-left', 'p-right', 10, 8, THEME);
  assert.equal(inst.leftElements.filter((e) => e.type === 'photo').length, 2);
  assert.equal(inst.rightElements.filter((e) => e.type === 'photo').length, 1);
  assert.equal(inst.leftElements.filter((e) => e.type === 'text').length, 0);
  assert.equal(inst.rightElements.filter((e) => e.type === 'text').length, 1);

  // Verify applyPageTemplateDefinition works cleanly on Left page
  const asymSingle = getTemplateDefinitionById('body-2-asymmetric-pair')!;
  const appliedLeft = applyPageTemplateDefinition(leftPage, asymSingle, 10, 8, THEME, 'left', true);
  const leftPhotos = appliedLeft.elements.filter((e): e is PhotoBoxElement => e.type === 'photo');
  assert.equal(leftPhotos.length, 2);
  assert.equal(leftPhotos[0].photoId, 'photo-A');
});

test('reducing photo boxes stashes overflow photos and restores all 5 on single-page and spread switches', () => {
  // 1) Single-page: 5 photos -> 1 photo -> Blank (0) -> 5 photos
  const tpl5 = filterTemplates({
    section: 'body',
    scope: 'page',
    photoCount: '5+',
    captionMode: 'any',
    styleId: 'basic',
  })[0]!;
  const tpl1 = filterTemplates({
    section: 'body',
    scope: 'page',
    photoCount: '1',
    captionMode: 'any',
    styleId: 'basic',
  })[0]!;
  const tplBlank = filterTemplates({
    section: 'body',
    scope: 'page',
    photoCount: '0',
    captionMode: 'any',
    styleId: 'basic',
  })[0]!;

  const startInst = instantiatePageTemplate(tpl5, 10, 8, THEME, 'right', true);
  let idx = 1;
  const pageWith5 = makeBlankPage(
    'p-stash',
    startInst.elements.map((el) =>
      el.type === 'photo' ? { ...el, photoId: `img-${idx++}` } : el
    )
  );
  const origCount = pageWith5.elements.filter((e) => e.type === 'photo').length;
  assert.ok(origCount >= 5);

  const reducedTo1 = applyPageTemplateDefinition(pageWith5, tpl1, 10, 8, THEME, 'right', true);
  const reducedPhotos = reducedTo1.elements.filter((e): e is PhotoBoxElement => e.type === 'photo');
  assert.equal(reducedPhotos.length, 1);
  assert.equal(reducedPhotos[0].photoId, 'img-1');
  assert.equal(reducedTo1.stashedPhotos?.length, origCount - 1);

  const reducedToBlank = applyPageTemplateDefinition(
    reducedTo1,
    tplBlank,
    10,
    8,
    THEME,
    'right',
    true
  );
  assert.equal(reducedToBlank.elements.filter((e) => e.type === 'photo').length, 0);
  assert.equal(reducedToBlank.stashedPhotos?.length, origCount);

  const restored5 = applyPageTemplateDefinition(
    reducedToBlank,
    tpl5,
    10,
    8,
    THEME,
    'right',
    true
  );
  const restoredIds = restored5.elements
    .filter((e): e is PhotoBoxElement => e.type === 'photo')
    .map((e) => e.photoId);
  assert.deepEqual(
    restoredIds.slice(0, 5),
    ['img-1', 'img-2', 'img-3', 'img-4', 'img-5']
  );
  assert.equal(restored5.stashedPhotos, undefined);

  // 2) Spread: 5 photos -> 1-photo spread -> different 5+ photo spread
  const spread5List = filterTemplates({
    section: 'body',
    scope: 'spread',
    photoCount: '5+',
    captionMode: 'any',
    styleId: 'basic',
  });
  assert.ok(spread5List.length >= 2);
  const spread5A = spread5List[0];
  const spread5B = spread5List[1];
  const spread1 = filterTemplates({
    section: 'body',
    scope: 'spread',
    photoCount: '1',
    captionMode: 'any',
    styleId: 'basic',
  })[0]!;

  const mockBook: BookProject = {
    id: 'b-stash',
    title: 'Stash Test',
    subtitle: '',
    author: '',
    formatId: '10x8',
    coverType: 'hardcover-imagewrap',
    paperType: 'proline-uncoated',
    themeId: 'modern-gallery',
    coverOverride: { enabled: false },
    createdAt: '',
    updatedAt: '',
    photos: [],
    cover: {
      frontPhotoId: null,
      frontZoom: 1,
      frontPanX: 0,
      frontPanY: 0,
      backPhotoId: null,
      spineText: '',
      backBlurb: '',
      frontFlapText: '',
      backFlapText: '',
    },
    pages: [makeBlankPage('p1'), makeBlankPage('p2'), makeBlankPage('p3')],
    spannedPhotos: [],
    customLayouts: [],
    customFonts: [],
  };

  // Seed 5 photos into spread5A
  let seeded = applySpreadTemplateDefinition(mockBook, 'p2', 'p3', spread5A, 10, 8, THEME);
  let spCounter = 1;
  seeded = {
    ...seeded,
    pages: seeded.pages.map((p) =>
      p.id === 'p2' || p.id === 'p3'
        ? {
            ...p,
            elements: p.elements.map((el) =>
              el.type === 'photo' && spCounter <= 5 ? { ...el, photoId: `sp-${spCounter++}` } : el
            ),
          }
        : p
    ),
    spannedPhotos: seeded.spannedPhotos.map((sp) =>
      spCounter <= 5 ? { ...sp, photoId: `sp-${spCounter++}` } : sp
    ),
  };
  assert.equal(spCounter - 1, 5);

  const downTo1 = applySpreadTemplateDefinition(seeded, 'p2', 'p3', spread1, 10, 8, THEME);
  const downLeft = downTo1.pages.find((p) => p.id === 'p2')!;
  assert.equal(downLeft.stashedPhotos?.length, 4);

  const backTo5B = applySpreadTemplateDefinition(downTo1, 'p2', 'p3', spread5B, 10, 8, THEME);
  const placedIdsBack: string[] = [];
  for (const p of backTo5B.pages) {
    if (p.id === 'p2' || p.id === 'p3') {
      for (const el of p.elements) {
        if (el.type === 'photo' && el.photoId) placedIdsBack.push(el.photoId);
      }
    }
  }
  for (const sp of backTo5B.spannedPhotos) {
    if (sp.photoId) placedIdsBack.push(sp.photoId);
  }
  assert.equal(placedIdsBack.length, 5);
  assert.deepEqual(
    [...placedIdsBack].sort(),
    ['sp-1', 'sp-2', 'sp-3', 'sp-4', 'sp-5']
  );
});

test('applying a Basic style template removes Modern borders, corner radius, and shadows', () => {
  const modernPageTpl = getTemplateDefinitionById('modern-1-bold-frame')!;
  const basicPageTpl = filterTemplates({
    section: 'body',
    scope: 'page',
    photoCount: '1',
    captionMode: 'any',
    styleId: 'basic',
  })[0]!;
  const startPage = makeBlankPage('p-style', [
    {
      id: 'ph-orig',
      type: 'photo',
      rect: { x: 1, y: 1, width: 6, height: 5 },
      photoId: 'photo-hero',
      zoom: 1.25,
      panX: 0,
      panY: 0,
      rotation: 0,
      borderWidthIn: 0.12,
      borderColor: '#1C1917',
      cornerRadiusIn: 0.2,
      shadow: 'lifted',
    },
  ]);

  const withModern = applyPageTemplateDefinition(
    startPage,
    modernPageTpl,
    10,
    8,
    THEME,
    'right',
    true
  );
  const modPhoto = withModern.elements.find((e): e is PhotoBoxElement => e.type === 'photo')!;
  assert.ok(modPhoto.borderWidthIn >= 0.1);
  assert.equal(modPhoto.photoId, 'photo-hero');

  // Switch to Basic style -> removes thick border, corner radius, and shadow while keeping photo + zoom
  const withBasic = applyPageTemplateDefinition(
    {
      ...withModern,
      elements: withModern.elements.map((el) =>
        el.type === 'photo' ? { ...el, cornerRadiusIn: 0.25, shadow: 'lifted' as const } : el
      ),
    },
    basicPageTpl,
    10,
    8,
    THEME,
    'right',
    true
  );
  const basicPhoto = withBasic.elements.find((e): e is PhotoBoxElement => e.type === 'photo')!;
  assert.equal(basicPhoto.photoId, 'photo-hero');
  assert.equal(basicPhoto.zoom, 1.25);
  assert.equal(basicPhoto.borderWidthIn, 0);
  assert.equal(basicPhoto.cornerRadiusIn, 0);
  assert.equal(basicPhoto.shadow, 'none');
});

test('getSpreadPageIdsForPage resolves solo pages and interior 2-page spreads accurately', () => {
  const pages = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id) => makeBlankPage(id));
  assert.deepEqual([...getSpreadPageIdsForPage(pages, 'p1')], ['p1']);
  assert.deepEqual([...getSpreadPageIdsForPage(pages, 'p2')], ['p2', 'p3']);
  assert.deepEqual([...getSpreadPageIdsForPage(pages, 'p3')], ['p2', 'p3']);
  assert.deepEqual([...getSpreadPageIdsForPage(pages, 'p4')], ['p4', 'p5']);
  assert.deepEqual([...getSpreadPageIdsForPage(pages, 'p6')], ['p6']);
});

