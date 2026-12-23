// @ts-ignore Node built-in test runner executed via tsx --test
import test from 'node:test';
// @ts-ignore Node built-in assertion module executed via tsx --test
import assert from 'node:assert/strict';
import {
  BLURB_COVER_GUIDES,
  BLURB_FORMAT_GUIDES,
  BLURB_PAPER_GUIDES,
  BLURB_PRICING_CALCULATOR_URL,
  SETUP_COVER_ORDER,
  SETUP_FORMAT_ORDER,
  SETUP_PAPER_ORDER,
  SETUP_SELECTABLE_SECTIONS,
  calculateBookEstimate,
  coerceSpecsCompatibility,
  computeFixedScaleGridMetrics,
  formatSpecSummaryLine,
  getPageCountBounds,
  isSetupDraftDirty,
  type SetupDraftSnapshot,
} from './setupSpecsEngine';
import { BLURB_FORMATS, SECTION_LABELS } from './blurbSpecs';
import { getDefaultFontPackForStyle } from './templateRegistry';
import { closestLegacyThemeId, getEffectiveBookTheme } from './themesAndTemplates';
import { resolveBookTheme } from '../../shared/themePacks';

test('every Blurb format, cover, and paper has guide metadata', () => {
  for (const id of SETUP_FORMAT_ORDER) {
    assert.ok(BLURB_FORMAT_GUIDES[id].blurbDescription.length > 20);
  }
  for (const id of SETUP_COVER_ORDER) {
    assert.ok(BLURB_COVER_GUIDES[id].blurbDescription.length > 20);
  }
  for (const id of SETUP_PAPER_ORDER) {
    assert.ok(BLURB_PAPER_GUIDES[id].blurbDescription.length > 20);
  }
});

test('5x5 enforces softcover and layflat enforces layflat-matte paper', () => {
  const mini = coerceSpecsCompatibility('5x5', 'hardcover-dust-jacket', 'proline-uncoated');
  assert.equal(mini.coverType, 'softcover');
  assert.equal(mini.paperType, 'proline-uncoated');

  const layflat = coerceSpecsCompatibility('10x8', 'layflat-imagewrap', 'proline-uncoated');
  assert.equal(layflat.coverType, 'layflat-imagewrap');
  assert.equal(layflat.paperType, 'layflat-matte');

  const nonLayflat = coerceSpecsCompatibility('10x8', 'hardcover-imagewrap', 'layflat-matte');
  assert.equal(nonLayflat.paperType, 'standard-matte');
});

test('spine width and sample price scale monotonically with page count and paper stock', () => {
  const p20 = calculateBookEstimate('10x8', 'hardcover-dust-jacket', 'standard-matte', 20);
  const p80 = calculateBookEstimate('10x8', 'hardcover-dust-jacket', 'standard-matte', 80);
  const p80Pearl = calculateBookEstimate('10x8', 'hardcover-dust-jacket', 'proline-pearl', 80);
  const p80Layflat = calculateBookEstimate('10x8', 'layflat-imagewrap', 'layflat-matte', 80);

  assert.equal(p20.pageCount, 20);
  assert.equal(p80.pageCount, 80);
  assert.ok(p80.spineWidthIn > p20.spineWidthIn, '80 pages should have thicker spine than 20');
  assert.ok(p80.estimatedUsd > p20.estimatedUsd, '80 pages should cost more than 20');
  assert.ok(p80Pearl.estimatedUsd > p80.estimatedUsd, 'ProLine Pearl should cost more than Standard Matte');
  assert.ok(p80Layflat.spineWidthIn > p80Pearl.spineWidthIn, 'Layflat should be thicker than ProLine Pearl');
  assert.ok(p80Layflat.estimatedUsd > p80Pearl.estimatedUsd, 'Layflat should cost more than ProLine Pearl');
  assert.equal(p20.calculatorUrl, BLURB_PRICING_CALCULATOR_URL);
  assert.ok(p80.lowUsd < p80.highUsd);
});

test('page count clamps to valid even bounds for layflat and small formats', () => {
  const bounds = getPageCountBounds('10x8', 'layflat-imagewrap', 'layflat-matte');
  assert.equal(bounds.minPages, 20);
  assert.equal(bounds.maxPages, 110);

  const clamped = calculateBookEstimate('10x8', 'layflat-imagewrap', 'layflat-matte', 200);
  assert.equal(clamped.pageCount, 110);

  const oddRounded = calculateBookEstimate('10x8', 'softcover', 'standard-matte', 41);
  assert.equal(oddRounded.pageCount, 42);
});

test('formatSpecSummaryLine renders clean middot-separated summary', () => {
  const summary = formatSpecSummaryLine({
    formatId: '10x8',
    coverType: 'hardcover-dust-jacket',
    paperType: 'proline-uncoated',
    pageCount: 40,
    photoCount: 1,
  });
  assert.equal(summary, '10×8 Landscape · Dust Jacket · ProLine Uncoated · 40 pp · 1 photo');
});

test('resolveBookTheme preserves basic and modern template style ids', () => {
  const basic = resolveBookTheme({
    fontPackId: 'editorial-serif',
    colorPaletteId: 'gallery-white',
    templateFamilyId: 'basic',
  });
  assert.equal(basic.templateFamilyId, 'basic');
  assert.equal(basic.defaultBorderWidthIn, 0);

  const modern = resolveBookTheme({
    fontPackId: 'editorial-serif',
    colorPaletteId: 'gallery-white',
    templateFamilyId: 'modern',
  });
  assert.equal(modern.templateFamilyId, 'modern');
  assert.ok(modern.defaultBorderWidthIn > 0);
});

test('isSetupDraftDirty returns false when untouched and true when any setup field changes', () => {
  const baseline: SetupDraftSnapshot = {
    title: '',
    subtitle: '',
    author: '',
    formatId: '10x8',
    coverType: 'hardcover-dust-jacket',
    paperType: 'proline-uncoated',
    targetPageCount: 20,
    includedSections: ['copyright', 'toc', 'subsection', 'body'],
    themeSelection: {
      fontPackId: 'editorial-serif',
      colorPaletteId: 'gallery-white',
      templateFamilyId: 'basic',
    },
    photoCount: 0,
  };

  assert.equal(isSetupDraftDirty({ ...baseline, title: '   ' }, baseline), false);
  assert.equal(isSetupDraftDirty({ ...baseline, title: 'Desert Monograph' }, baseline), true);
  assert.equal(isSetupDraftDirty({ ...baseline, formatId: '12x12' }, baseline), true);
  assert.equal(isSetupDraftDirty({ ...baseline, targetPageCount: 40 }, baseline), true);
  assert.equal(isSetupDraftDirty({ ...baseline, photoCount: 1 }, baseline), true);
  assert.equal(
    isSetupDraftDirty({ ...baseline, includedSections: ['copyright', 'body'] }, baseline),
    true
  );
  assert.equal(
    isSetupDraftDirty(
      {
        ...baseline,
        themeSelection: {
          ...baseline.themeSelection,
          colorPaletteId: 'coastal-navy',
        },
      },
      baseline
    ),
    true
  );
});

test('computeFixedScaleGridMetrics keeps fixed 1/2 inch scale so 5x5 renders visibly smaller than 13x11', () => {
  const cover5 = computeFixedScaleGridMetrics(720, 520, 'cover', '5x5');
  const cover10 = computeFixedScaleGridMetrics(720, 520, 'cover', '10x8');
  const cover13 = computeFixedScaleGridMetrics(720, 520, 'cover', '13x11');

  assert.equal(cover5.ppi, cover10.ppi);
  assert.equal(cover10.ppi, cover13.ppi);
  assert.equal(cover5.halfInchPx, cover5.ppi * 0.5);
  assert.ok(cover5.bookWidthPx < cover10.bookWidthPx);
  assert.ok(cover10.bookWidthPx < cover13.bookWidthPx);
  assert.ok(cover5.bookHeightPx < cover10.bookHeightPx);
  assert.ok(cover10.bookHeightPx < cover13.bookHeightPx);

  // Unified Cover/Spread PPI: Sample Spread keeps Cover scale so 2-page spreads are exactly 2x Cover width
  const spread10 = computeFixedScaleGridMetrics(720, 520, 'spread', '10x8');
  assert.equal(spread10.ppi, cover10.ppi);
  assert.equal(spread10.halfInchPx, cover10.halfInchPx);
  assert.ok(Math.abs(spread10.bookWidthPx - cover10.bookWidthPx * 2) <= 1);
  assert.equal(spread10.bookHeightPx, cover10.bookHeightPx);

  const spread13 = computeFixedScaleGridMetrics(720, 520, 'spread', '13x11');
  assert.equal(spread13.ppi, cover13.ppi);
  assert.equal(spread13.overflowsStageWidth, true);

  // Spread aspect ratios match exact Blurb trim inches (2*W / H)
  const spreadPortrait = computeFixedScaleGridMetrics(720, 520, 'spread', '8x10');
  const expectedRatio = (BLURB_FORMATS['8x10'].trimWidthIn * 2) / BLURB_FORMATS['8x10'].trimHeightIn;
  const actualRatio = spreadPortrait.bookWidthPx / spreadPortrait.bookHeightPx;
  assert.ok(Math.abs(actualRatio - expectedRatio) < 0.03);
  assert.equal(spreadPortrait.sizeTier, 'portrait');
  assert.equal(cover5.sizeTier, 'compact');
  assert.equal(cover13.sizeTier, 'grand');
});

test('Template Styles map to associated default font packs and Chapter Titles rename is consistent', () => {
  assert.equal(getDefaultFontPackForStyle('modern'), 'nordic-sans');
  assert.equal(getDefaultFontPackForStyle('basic'), 'editorial-serif');
  assert.equal(SECTION_LABELS.subsection, 'Chapter Title');
  const chapterSection = SETUP_SELECTABLE_SECTIONS.find((s) => s.id === 'subsection');
  assert.equal(chapterSection?.label, 'Chapter Titles');
  assert.equal(chapterSection?.shortLabel, 'Chapter Titles');
});

test('getEffectiveBookTheme honors themeSelection colors and fonts over legacy themeId', () => {
  const effective = getEffectiveBookTheme({
    themeId: 'modern-gallery',
    themeSelection: {
      templateFamilyId: 'modern',
      colorPaletteId: 'coastal-navy',
      fontPackId: 'nordic-sans',
    },
  });
  assert.equal(effective.coverBg, '#1B2E46');
  assert.equal(effective.headingFont, 'DM Sans');
  assert.equal(closestLegacyThemeId({ templateFamilyId: 'modern', colorPaletteId: 'coastal-navy', fontPackId: 'nordic-sans' }), 'nordic-minimal');
});

