import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { BookPage, SectionType } from '../uiTypes';
import {
  getMatchingPageIdsForScope,
  getPageIdsForSelectedSpreads,
  getSpreadPageIds,
  getTwoPageSpreadPairsForScope,
  isSinglePageSection,
  resolvePageSectionContext,
  resolvePageSectionContextMap,
} from './chapterSections';

function makePage(
  id: string,
  section: Exclude<SectionType, 'cover'>,
  subsectionTitle?: string
): BookPage {
  return {
    id,
    section,
    templateId: 'body-1-captioned',
    subsectionTitle,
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
  };
}

test('single-page front-matter sections omit section-wide apply scope', () => {
  assert.equal(isSinglePageSection('copyright'), true);
  assert.equal(isSinglePageSection('about-author'), true);
  assert.equal(isSinglePageSection('toc'), true);
  assert.equal(isSinglePageSection('body'), false);
  assert.equal(isSinglePageSection('subsection'), false);

  const pages: BookPage[] = [
    makePage('p1', 'copyright'),
    makePage('p2', 'about-author'),
    makePage('p3', 'toc'),
    makePage('p4', 'body'),
  ];
  const map = resolvePageSectionContextMap(pages);
  assert.equal(map.get('p1')?.allowSectionApply, false);
  assert.equal(map.get('p2')?.allowSectionApply, false);
  assert.equal(map.get('p3')?.allowSectionApply, false);
  assert.equal(map.get('p4')?.allowSectionApply, true);
  assert.equal(map.get('p4')?.displayLabel, 'Photo Pages');
  assert.equal(map.get('p4')?.sectionScopeLabel, 'Photo Pages');
});

test('cascading chapters assign all subsequent Photo Pages until next chapter or non-body section', () => {
  const pages: BookPage[] = [
    makePage('p1', 'copyright'),
    makePage('p2', 'body'), // before any chapter -> Photo Pages
    makePage('p3', 'subsection', 'Kyoto'),
    makePage('p4', 'body'),
    makePage('p5', 'body'),
    makePage('p6', 'subsection', 'Osaka'),
    makePage('p7', 'body'),
    makePage('p8', 'index'),
    makePage('p9', 'body'), // after index -> resets to Photo Pages
  ];

  const map = resolvePageSectionContextMap(pages);
  assert.equal(map.get('p2')?.displayLabel, 'Photo Pages');
  assert.equal(map.get('p2')?.chapterTitle, null);

  // Kyoto opener + following Photo Pages
  assert.equal(map.get('p3')?.displayLabel, 'Chapter: Kyoto');
  assert.equal(map.get('p3')?.sectionScopeLabel, '"Kyoto"');
  assert.equal(map.get('p3')?.allowChapterTitlesApply, true);
  assert.equal(map.get('p3')?.allowSectionApply, true);

  assert.equal(map.get('p4')?.displayLabel, 'Kyoto');
  assert.equal(map.get('p4')?.sectionScopeLabel, '"Kyoto"');
  assert.equal(map.get('p4')?.allowChapterTitlesApply, false);
  assert.equal(map.get('p5')?.chapterTitle, 'Kyoto');

  // Osaka opener + following Photo Page
  assert.equal(map.get('p6')?.displayLabel, 'Chapter: Osaka');
  assert.equal(map.get('p6')?.sectionScopeLabel, '"Osaka"');
  assert.equal(map.get('p7')?.displayLabel, 'Osaka');
  assert.equal(map.get('p7')?.sectionScopeLabel, '"Osaka"');

  // Index ends Osaka chapter cascade
  assert.equal(map.get('p8')?.displayLabel, 'Index');
  assert.equal(map.get('p9')?.displayLabel, 'Photo Pages');
  assert.equal(map.get('p9')?.chapterTitle, null);
});

test('getMatchingPageIdsForScope resolves page, spread, chapter-titles, cascading section, and book', () => {
  const pages: BookPage[] = [
    makePage('p1', 'toc'), // Page 1 (single-right)
    makePage('p2', 'subsection', 'Kyoto'), // Page 2 (spread left)
    makePage('p3', 'body'), // Page 3 (spread right, in Kyoto)
    makePage('p4', 'body'), // Page 4 (in Kyoto)
    makePage('p5', 'subsection', 'Osaka'), // Page 5 (Chapter Osaka)
    makePage('p6', 'body'), // Page 6 (in Osaka)
  ];

  // Spread pairs: [p1], [p2, p3], [p4, p5], [p6]
  assert.deepEqual([...getSpreadPageIds(pages, 'p1')], ['p1']);
  assert.deepEqual([...getSpreadPageIds(pages, 'p2')], ['p2', 'p3']);
  assert.deepEqual([...getSpreadPageIds(pages, 'p5')], ['p4', 'p5']);

  // Chapter Title page p2 exists in BOTH "chapter-titles" and "Kyoto" section
  assert.deepEqual([...getMatchingPageIdsForScope(pages, 'p2', 'chapter-titles')], ['p2', 'p5']);
  assert.deepEqual([...getMatchingPageIdsForScope(pages, 'p2', 'section')], ['p2', 'p3', 'p4']);

  // Photo page p4 in Kyoto applies to all Kyoto pages (including its opener p2)
  assert.deepEqual([...getMatchingPageIdsForScope(pages, 'p4', 'section')], ['p2', 'p3', 'p4']);

  // Osaka section scope only touches p5 & p6
  assert.deepEqual([...getMatchingPageIdsForScope(pages, 'p6', 'section')], ['p5', 'p6']);

  // Single-page front matter p1 falls back to itself for section scope
  assert.deepEqual([...getMatchingPageIdsForScope(pages, 'p1', 'section')], ['p1']);

  // Book scope touches all 6
  assert.equal(getMatchingPageIdsForScope(pages, 'p2', 'book').size, 6);

  // Direct single-page context helper matches full map
  const ctx = resolvePageSectionContext(pages, 'p3');
  assert.equal(ctx?.chapterTitle, 'Kyoto');

  // Selected spreads scope: spread 0 = [p1], spread 1 = [p2, p3], spread 2 = [p4, p5], spread 3 = [p6]
  assert.deepEqual(
    [...getMatchingPageIdsForScope(pages, 'p2', 'selected-spreads', { selectedSpreadIndices: [1, 2] })],
    ['p2', 'p3', 'p4', 'p5']
  );
  // Cover index (-1) is ignored; empty selection falls back to target page's spread
  assert.deepEqual(
    [...getMatchingPageIdsForScope(pages, 'p2', 'selected-spreads', { selectedSpreadIndices: [-1] })],
    ['p2', 'p3']
  );
  assert.deepEqual(
    [...getPageIdsForSelectedSpreads(pages, [0, 2])],
    ['p1', 'p4', 'p5']
  );
  // 2-page spread pairs skip single cover-adjacent spreads (0 and 3)
  assert.deepEqual(
    getTwoPageSpreadPairsForScope(pages, 'p2', 'p3', 'selected-spreads', {
      selectedSpreadIndices: [0, 1, 2, 3],
    }),
    [
      { leftPageId: 'p2', rightPageId: 'p3' },
      { leftPageId: 'p4', rightPageId: 'p5' },
    ]
  );
});
