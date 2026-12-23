// @ts-ignore Node built-in test runner executed via tsx --test
import test from 'node:test';
// @ts-ignore Node built-in assertion module executed via tsx --test
import assert from 'node:assert/strict';
import type { BookPage, SpannedPhotoElement, TextBoxElement } from '../uiTypes';
import { computeDeletePlan, formatPageNumberRanges, isPageBlank } from './pageDeletion';
import { getTemplateDefinitionById, instantiatePageTemplate } from './templateRegistry';
import { BOOK_THEMES } from './themesAndTemplates';

function makePage(id: string, elements: BookPage['elements'] = []): BookPage {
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

test('isPageBlank ignores empty photo frames and non-printing ghost text placeholders', () => {
  const blankWithGhost = makePage('p1', [
    {
      id: 'ph1',
      type: 'photo',
      rect: { x: 1, y: 1, width: 4, height: 3 },
      photoId: null,
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 0,
      borderWidthIn: 0,
      borderColor: '#000',
    },
    {
      id: 'tx1',
      type: 'text',
      rect: { x: 1, y: 4.2, width: 4, height: 0.5 },
      content: '   ',
      placeholder: 'Write a caption for this photograph…',
      fontFamily: 'Lora',
      fontSizePt: 10,
      bold: false,
      italic: true,
      underline: false,
      align: 'left',
      color: '#444',
      role: 'caption',
    },
  ]);

  assert.equal(isPageBlank(blankWithGhost), true);

  const withPlacedPhoto = makePage('p2', [
    {
      id: 'ph2',
      type: 'photo',
      rect: { x: 1, y: 1, width: 4, height: 3 },
      photoId: 'img-1',
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 0,
      borderWidthIn: 0,
      borderColor: '#000',
    },
  ]);
  assert.equal(isPageBlank(withPlacedPhoto), false);

  const withUserText = makePage('p3', [
    {
      id: 'tx2',
      type: 'text',
      rect: { x: 1, y: 1, width: 4, height: 1 },
      content: 'Morning fog over Kyoto',
      fontFamily: 'Lora',
      fontSizePt: 11,
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      color: '#111',
      role: 'body',
    },
  ]);
  assert.equal(isPageBlank(withUserText), false);

  const spannedEmpty: SpannedPhotoElement = {
    id: 'sp1',
    type: 'spanned-photo',
    leftPageId: 'p1',
    rightPageId: 'p4',
    rect: { x: 5, y: 1, width: 10, height: 6 },
    photoId: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    rotation: 0,
    borderWidthIn: 0,
    borderColor: '#000',
  };
  assert.equal(isPageBlank(blankWithGhost, [spannedEmpty]), true);
  assert.equal(isPageBlank(blankWithGhost, [{ ...spannedEmpty, photoId: 'img-span' }]), false);
});

test('formatPageNumberRanges groups contiguous numbers cleanly', () => {
  assert.equal(formatPageNumberRanges([4]), '4');
  assert.equal(formatPageNumberRanges([3, 2]), '2–3');
  assert.equal(formatPageNumberRanges([2, 3, 5, 11, 12, 13]), '2–3, 5, 11–13');
  assert.equal(formatPageNumberRanges([7, 7, 1, 2]), '1–2, 7');
});

test('computeDeletePlan updates title when Delete all blank pages is toggled and enforces 2-page minimum', () => {
  const filled = (id: string) =>
    makePage(id, [
      {
        id: `tx-${id}`,
        type: 'text',
        rect: { x: 1, y: 1, width: 3, height: 1 },
        content: 'Text',
        fontFamily: 'Lora',
        fontSizePt: 11,
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
        color: '#111',
      },
    ]);

  // 6 pages: p1 filled, p2 blank, p3 blank, p4 filled, p5 blank, p6 filled
  const pages = [filled('p1'), makePage('p2'), makePage('p3'), filled('p4'), makePage('p5'), filled('p6')];

  const singlePlan = computeDeletePlan(pages, [], ['p4'], false);
  assert.equal(singlePlan.title, 'Delete page 4?');
  assert.deepEqual(singlePlan.pageIdsToDelete, ['p4']);
  assert.equal(singlePlan.allBlankPageIds.length, 3);
  assert.equal(singlePlan.clampedByMinPages, false);

  const withBlanksPlan = computeDeletePlan(pages, [], ['p4'], true);
  assert.equal(withBlanksPlan.title, 'Delete pages 2–5?');
  assert.deepEqual(withBlanksPlan.pageIdsToDelete, ['p2', 'p3', 'p4', 'p5']);
  assert.equal(withBlanksPlan.clampedByMinPages, false);

  // Clamping test: 4 all-blank pages -> cannot delete more than 2 (leaves 2 interior pages)
  const fourBlank = [makePage('a'), makePage('b'), makePage('c'), makePage('d')];
  const clampedPlan = computeDeletePlan(fourBlank, [], ['c'], true);
  assert.equal(clampedPlan.pageIdsToDelete.length, 2);
  assert.equal(clampedPlan.clampedByMinPages, true);
  assert.equal(clampedPlan.title, 'Delete pages 1, 3?');
});

test('template caption and chapter title defaults use empty ghost placeholders and Photos title', () => {
  const theme = BOOK_THEMES['modern-gallery'];
  const captionTpl = getTemplateDefinitionById('body-1-captioned')!;
  const instCap = instantiatePageTemplate(captionTpl, 10, 8, theme, 'right', true);
  const capEl = instCap.elements.find((e): e is TextBoxElement => e.type === 'text')!;
  assert.equal(capEl.content, '');
  assert.equal(capEl.placeholder, 'Write a caption for this photograph…');

  const chapterTpl = getTemplateDefinitionById('subsection-centered')!;
  const instChap = instantiatePageTemplate(chapterTpl, 10, 8, theme, 'right', true);
  const titleEl = instChap.elements.find(
    (e): e is TextBoxElement => e.type === 'text' && e.role === 'title'
  )!;
  const subEl = instChap.elements.find(
    (e): e is TextBoxElement => e.type === 'text' && e.role === 'subtitle'
  )!;
  assert.equal(titleEl.content, 'Photos');
  assert.equal(subEl.content, '');
  assert.equal(subEl.placeholder, 'Optional subtitle…');
});
