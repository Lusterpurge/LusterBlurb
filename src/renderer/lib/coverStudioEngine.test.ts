// @ts-ignore Node built-in test runner executed via tsx --test
import test from 'node:test';
// @ts-ignore Node built-in assertion module executed via tsx --test
import assert from 'node:assert/strict';
import {
  computeAutoSpineFontSizePx,
  COVER_ARCHETYPES,
  COVER_HEADLINE_FONTS,
  COVER_MANUAL_TEMPLATES,
  convertStudioCoverToElements,
  formatSpineText,
  getCoverArchetypeById,
  getStudioRegistrationForSection,
  hexContrastRatio,
  instantiateCoverManualTemplate,
  resolveCoverStudioMetrics,
  resolveCoverStudioPalette,
  resolveCoverWrapText,
} from './coverStudioEngine';
import { getPhotoPlacementTargets } from './blurbSpecs';
import { APP_VERSION, formatDisplayVersion } from '../../shared/version';
import { isSinglePageSection } from './chapterSections';
import { getDevLayoutPrefs } from './devLayoutPrefs';
import type { BlurbFormatId, BookPage, CoverStudioConfig, CoverType } from '../uiTypes';

const MOCK_THEME = {
  coverBg: '#292524',
  coverText: '#FAFAF9',
  pageBg: '#FDFCFA',
  textPrimary: '#1C1917',
  textMuted: '#57534E',
  accent: '#B45309',
  headingFont: 'Fraunces',
  bodyFont: 'Plus Jakarta Sans',
  captionFont: 'Lora',
  borderDefault: '#D6D3D1',
};

test('version formatting hides trailing letter suffix outside Developer Mode', () => {
  assert.equal(APP_VERSION, '0.4.5a');
  assert.equal(formatDisplayVersion('0.4.5a', false), '0.4.5');
  assert.equal(formatDisplayVersion('0.4.5a', true), '0.4.5a');
  assert.equal(formatDisplayVersion('v0.4.5b', false), '0.4.5');
  assert.equal(formatDisplayVersion('v0.4.5b', true), '0.4.5b');
});

test('computeAutoSpineFontSizePx scales long titles to fit vertical spine box without clipping', () => {
  const shortFont = computeAutoSpineFontSizePx({
    text: 'KYOTO',
    availableHeightPx: 260,
    spineWidthPx: 26,
    unit: 1,
  });
  const longFont = computeAutoSpineFontSizePx({
    text: 'PACIFIC LIGHT · CLARA & THOMAS LINDQVIST',
    availableHeightPx: 260,
    spineWidthPx: 26,
    unit: 1,
  });
  const obiFont = computeAutoSpineFontSizePx({
    text: 'PACIFIC LIGHT · LINDQVIST',
    availableHeightPx: 155,
    spineWidthPx: 22,
    unit: 0.9,
  });
  assert.ok(shortFont > longFont, 'Long spine titles must auto-size smaller than short titles');
  assert.ok(longFont >= 5.5 && longFont <= 14, 'Long title font stays within legible range');
  assert.ok(obiFont >= 5.5 && obiFont <= 12, 'Kyoto Obi upper spine text auto-fits cleanly');

  const thinSpineFont = computeAutoSpineFontSizePx({
    text: 'SHORT',
    availableHeightPx: 300,
    spineWidthPx: 14,
    unit: 1,
  });
  assert.ok(thinSpineFont <= 14 * 0.56 + 0.1, 'Font size never exceeds spine thickness cap');
});

test('default developer layout preferences use single-click text editing and overlay cover mode', () => {
  const prefs = getDevLayoutPrefs();
  assert.equal(prefs.textBoxEditMode, 'single-click');
  assert.equal(prefs.coverStudioEditMode, 'overlay');
});

test('Cover Designer Studio provides 14 researched global archetypes including 2 continuous wrap-spanning designs', () => {
  assert.equal(COVER_ARCHETYPES.length, 14);
  const eu = COVER_ARCHETYPES.filter((a) => a.region === 'european');
  const as = COVER_ARCHETYPES.filter((a) => a.region === 'asian');
  const us = COVER_ARCHETYPES.filter((a) => a.region === 'american');
  const wrapSpanning = COVER_ARCHETYPES.filter((a) => a.wrapSpanning);
  assert.equal(eu.length, 5);
  assert.equal(as.length, 4);
  assert.equal(us.length, 5);
  assert.equal(wrapSpanning.length, 2);
  assert.deepEqual(
    wrapSpanning.map((a) => a.id).sort(),
    ['nordic-frieze', 'patagonia-panorama']
  );

  const uniqueHeadlineFonts = new Set(COVER_ARCHETYPES.map((a) => a.headlineFont));
  assert.ok(uniqueHeadlineFonts.size >= 10, 'Archetypes should use diverse display headline fonts');
  assert.ok(COVER_HEADLINE_FONTS.length >= 12);

  for (const arch of COVER_ARCHETYPES) {
    assert.ok(arch.historicalInfluence.length > 40, `${arch.id} must have historical influence`);
    assert.equal(arch.alternativePalettes.length, 2, `${arch.id} must have 2 alternative palettes`);
    assert.ok(arch.preferredPalette.boardColor.startsWith('#'));
    assert.ok(arch.preferredPalette.inkColor.startsWith('#'));
  }
});

test('Cover Studio palette resolution supports preferred, alternative, book-theme, and custom modes', () => {
  const kyoto = getCoverArchetypeById('kyoto-obi');
  const baseConfig: CoverStudioConfig = {
    archetypeId: 'kyoto-obi',
    showTitle: true,
    showSubtitle: true,
    showAuthor: true,
    showEdition: false,
    photoId: 'p1',
    usePhoto: true,
    photoZoom: 1,
    photoPanX: 0,
    photoPanY: 0,
    paletteMode: 'preferred',
  };

  const pref = resolveCoverStudioPalette(kyoto, baseConfig, MOCK_THEME);
  assert.equal(pref.label, 'Washi & Ink');
  assert.equal(pref.accentColor, kyoto.preferredPalette.accentColor);

  const alt = resolveCoverStudioPalette(
    kyoto,
    { ...baseConfig, paletteMode: 'alternative', paletteVariantId: 'indigo-aizome' },
    MOCK_THEME
  );
  assert.equal(alt.label, 'Indigo Aizome');
  assert.equal(alt.bandColor, '#1D2E45');

  const themed = resolveCoverStudioPalette(
    kyoto,
    { ...baseConfig, paletteMode: 'book-theme' },
    MOCK_THEME
  );
  assert.equal(themed.boardColor, MOCK_THEME.coverBg);
  assert.equal(themed.accentColor, MOCK_THEME.accent);

  const custom = resolveCoverStudioPalette(
    kyoto,
    {
      ...baseConfig,
      paletteMode: 'custom',
      customBoardColor: '#123456',
      customInkColor: '#F0F0F0',
      customAccentColor: '#FFAA00',
    },
    MOCK_THEME
  );
  assert.equal(custom.boardColor, '#123456');
  assert.equal(custom.inkColor, '#F0F0F0');
  assert.equal(custom.accentColor, '#FFAA00');
});

test('Cover Studio metrics adapt cleanly across all 6 Blurb trims and 4 cover types', () => {
  const formats: BlurbFormatId[] = ['5x5', '7x7', '8x10', '10x8', '12x12', '13x11'];
  const covers: CoverType[] = [
    'hardcover-dust-jacket',
    'hardcover-imagewrap',
    'softcover',
    'layflat-imagewrap',
  ];
  const cfg: CoverStudioConfig = {
    archetypeId: 'phaidon-split',
    showTitle: true,
    showSubtitle: false,
    showAuthor: true,
    showEdition: true,
    editionLabel: '2026',
    photoId: null,
    usePhoto: true,
    photoZoom: 1,
    photoPanX: 0,
    photoPanY: 0,
    paletteMode: 'preferred',
  };

  for (const fmt of formats) {
    for (const cov of covers) {
      const m = resolveCoverStudioMetrics(fmt, cov, cfg, {
        title: 'Kyoto Autumn',
        subtitle: 'Should be hidden',
        author: 'A. Traveler',
      });
      assert.equal(m.displayTitle, 'Kyoto Autumn');
      assert.equal(m.displaySubtitle, '');
      assert.equal(m.displayAuthor, 'A. Traveler');
      assert.equal(m.displayEdition, '2026');
      assert.equal(m.hasHinge, cov !== 'softcover');
      if (fmt === '8x10') assert.equal(m.splitAxis, 'vertical');
      if (fmt === '10x8' || fmt === '13x11') assert.equal(m.splitAxis, 'horizontal');
      if (fmt === '5x5') assert.equal(m.isCompact, true);
    }
  }
});

test('resolveCoverWrapText respects toggles and overrides across spine, back blurb, and flaps', () => {
  const cfg: CoverStudioConfig = {
    archetypeId: 'kyoto-obi',
    showTitle: true,
    showSubtitle: true,
    showAuthor: true,
    showEdition: false,
    photoId: 'p1',
    usePhoto: true,
    photoZoom: 1,
    photoPanX: 0,
    photoPanY: 0,
    paletteMode: 'preferred',
    showSpine: true,
    spineOverride: 'KYOTO · AUTUMN',
    showBackBlurb: true,
    backBlurbOverride: 'Custom back jacket blurb.',
    showBackPhoto: true,
    backPhotoId: 'p2',
    showFlaps: false,
    frontFlapOverride: 'Hidden flap',
  };
  const resolved = resolveCoverWrapText(
    cfg,
    {
      spineText: 'Default Spine',
      backBlurb: 'Default Blurb',
      frontFlapText: 'Default Front Flap',
      backFlapText: 'Default Back Flap',
      backPhotoId: 'p-default',
    },
    'Fallback Title'
  );
  assert.equal(resolved.spineText, 'KYOTO · AUTUMN');
  assert.equal(resolved.backBlurb, 'Custom back jacket blurb.');
  assert.equal(resolved.backPhotoId, 'p2');
  assert.equal(resolved.frontFlapText, '');
  assert.equal(resolved.backFlapText, '');
});

test('convertStudioCoverToElements explodes standard and wrap-spanning Studio covers into wrap coordinates while preserving backdrop', () => {
  const standardConfig: CoverStudioConfig = {
    archetypeId: 'kyoto-obi',
    showTitle: true,
    showSubtitle: true,
    showAuthor: true,
    showEdition: false,
    photoId: 'photo-front',
    usePhoto: true,
    photoZoom: 1,
    photoPanX: 0,
    photoPanY: 0,
    paletteMode: 'preferred',
    showSpine: true,
    showBackBlurb: true,
    backBlurbOverride: 'Back cover travel notes.',
    showBackPhoto: true,
    backPhotoId: 'photo-back',
    showFlaps: true,
    frontFlapOverride: 'Front flap synopsis.',
    backFlapOverride: 'About the photographer.',
  };

  const standardBook = {
    title: 'Kyoto Light',
    subtitle: 'Autumn Walks',
    author: 'H. Sato',
    formatId: '8x10' as BlurbFormatId,
    coverType: 'hardcover-dust-jacket' as CoverType,
    cover: {
      frontPhotoId: 'photo-front',
      backPhotoId: 'photo-back',
      frontZoom: 1,
      frontPanX: 0,
      frontPanY: 0,
      spineText: 'Kyoto Light',
      backBlurb: 'Back cover travel notes.',
      frontFlapText: 'Front flap synopsis.',
      backFlapText: 'About the photographer.',
    },
  };

  const standardConverted = convertStudioCoverToElements(
    standardConfig,
    standardBook,
    {
      hasFlaps: true,
      flapWidthIn: 3.25,
      backWidthIn: 8,
      spineWidthIn: 0.6,
      frontWidthIn: 8,
      totalWidthIn: 23.1,
      heightIn: 10,
    },
    MOCK_THEME
  );

  const photos = standardConverted.wrapElements.filter((e) => e.type === 'photo');
  assert.equal(photos.length, 2, 'Should include front photo and back cover photo');
  const titleEl = standardConverted.wrapElements.find(
    (e) => e.type === 'text' && e.role === 'title'
  );
  if (!titleEl || titleEl.type !== 'text') {
    throw new Error('Expected a title text element in converted cover elements');
  }
  assert.equal(titleEl.content, 'Kyoto Light');
  assert.ok(
    titleEl.rect.x >= 3.25 + 8 + 0.6,
    'Front cover title must sit inside front cover x-band'
  );
  assert.equal(standardConverted.backdropStudio.archetypeId, 'kyoto-obi');
  assert.equal(standardConverted.backdropStudio.overlayElements?.length, 0);

  // Wrap-spanning archetype (Patagonia Panorama) should produce a single continuous photo spanning Back + Spine + Front
  const wrapConfig: CoverStudioConfig = {
    ...standardConfig,
    archetypeId: 'patagonia-panorama',
    showBackPhoto: false,
  };
  const wrapBook = {
    ...standardBook,
    title: 'Patagonia',
    subtitle: 'Southern Andes',
    author: 'C. Torres',
    formatId: '10x8' as BlurbFormatId,
    coverType: 'hardcover-imagewrap' as CoverType,
  };
  const wrapDims = {
    hasFlaps: false,
    flapWidthIn: 0,
    backWidthIn: 10,
    spineWidthIn: 0.5,
    frontWidthIn: 10,
    totalWidthIn: 20.5,
    heightIn: 8,
  };

  const wrapConverted = convertStudioCoverToElements(wrapConfig, wrapBook, wrapDims, MOCK_THEME);
  const spanPhoto = wrapConverted.wrapElements.find((e) => e.type === 'photo');
  if (!spanPhoto || spanPhoto.type !== 'photo') {
    throw new Error('Expected wrap-spanning photo element for Patagonia Panorama');
  }
  assert.equal(spanPhoto.rect.x, 0);
  assert.ok(
    Math.abs(spanPhoto.rect.width - 20.5) < 0.01,
    'Patagonia full-bleed photo should span back + spine + front'
  );
  assert.equal(spanPhoto.rect.height, 8);

  // Nordic Frieze should span back + spine + front horizontally, framed in middle band (50% height)
  const friezeConverted = convertStudioCoverToElements(
    { ...wrapConfig, archetypeId: 'nordic-frieze' },
    { ...wrapBook, title: 'Lofoten', subtitle: 'Arctic Horizons', author: 'S. Lind' },
    wrapDims,
    MOCK_THEME
  );
  const friezePhoto = friezeConverted.wrapElements.find((e) => e.type === 'photo');
  if (!friezePhoto || friezePhoto.type !== 'photo') {
    throw new Error('Expected wrap-spanning photo element for Nordic Frieze');
  }
  assert.ok(
    Math.abs(friezePhoto.rect.width - 20.5) < 0.01,
    'Nordic Frieze photo ribbon should span back + spine + front'
  );
  assert.equal(friezePhoto.rect.height, 4, 'Nordic Frieze ribbon should be 50% of 8" height');
  assert.equal(friezePhoto.rect.y, 2, 'Nordic Frieze ribbon should start at 25% of 8" height');
});

test('Cover Manual templates instantiate editable elements and preserve photos/text on switch', () => {
  assert.ok(COVER_MANUAL_TEMPLATES.some((t) => t.style === 'basic'));
  assert.ok(COVER_MANUAL_TEMPLATES.some((t) => t.style === 'modern'));

  const initial = instantiateCoverManualTemplate(
    'cover-basic-full-bleed',
    8,
    10,
    MOCK_THEME,
    { title: 'Amalfi Light', subtitle: 'Summer Notes', author: 'E. Vance', photoId: 'photo-1' }
  );
  assert.equal(initial.filter((e) => e.type === 'photo').length, 1);

  const switched = instantiateCoverManualTemplate(
    'cover-modern-bold-gallery',
    8,
    10,
    MOCK_THEME,
    { title: 'Fallback', subtitle: '', author: '', photoId: null },
    initial
  );
  const photo = switched.find((e) => e.type === 'photo');
  const title = switched.find((e) => e.type === 'text' && e.role === 'title');
  assert.ok(photo && photo.type === 'photo' && photo.photoId === 'photo-1');
  assert.ok(title && title.type === 'text' && title.content === 'Amalfi Light');
});

test('New special book sections are registered as single-page sections and Cover Studio is registered', () => {
  assert.equal(isSinglePageSection('title-page'), true);
  assert.equal(isSinglePageSection('dedication'), true);
  assert.equal(isSinglePageSection('foreword'), true);
  assert.equal(isSinglePageSection('colophon'), true);
  assert.equal(isSinglePageSection('body'), false);

  const coverStudioReg = getStudioRegistrationForSection('cover');
  assert.ok(coverStudioReg && coverStudioReg.enabled);
  assert.equal(getStudioRegistrationForSection('body'), null);
});

test('Seoul Overlook replaces Seoul Horizon with legacy ID migration', () => {
  const overlook = getCoverArchetypeById('seoul-overlook');
  assert.equal(overlook.id, 'seoul-overlook');
  assert.equal(overlook.name, 'Seoul Overlook');
  assert.equal(overlook.region, 'asian');

  const migrated = getCoverArchetypeById('seoul-horizon');
  assert.equal(migrated.id, 'seoul-overlook');
});

test('Every cover archetype and palette produces WCAG-readable (>=4.5:1) spine/wrap text contrast', () => {
  for (const arch of COVER_ARCHETYPES) {
    const configs: CoverStudioConfig[] = [
      {
        archetypeId: arch.id,
        showTitle: true,
        showSubtitle: true,
        showAuthor: true,
        showEdition: false,
        photoId: null,
        usePhoto: true,
        photoZoom: 1,
        photoPanX: 0,
        photoPanY: 0,
        paletteMode: 'preferred',
      },
      ...arch.alternativePalettes.map(
        (alt): CoverStudioConfig => ({
          archetypeId: arch.id,
          showTitle: true,
          showSubtitle: true,
          showAuthor: true,
          showEdition: false,
          photoId: null,
          usePhoto: true,
          photoZoom: 1,
          photoPanX: 0,
          photoPanY: 0,
          paletteMode: 'alternative',
          paletteVariantId: alt.id,
        })
      ),
      {
        archetypeId: arch.id,
        showTitle: true,
        showSubtitle: true,
        showAuthor: true,
        showEdition: false,
        photoId: null,
        usePhoto: true,
        photoZoom: 1,
        photoPanX: 0,
        photoPanY: 0,
        paletteMode: 'book-theme',
      },
    ];

    for (const cfg of configs) {
      const resolved = resolveCoverStudioPalette(arch, cfg, MOCK_THEME);
      const ratio = hexContrastRatio(resolved.boardColor, resolved.wrapInkColor);
      assert.ok(
        ratio >= 4.5,
        `${arch.id} (${resolved.label}) spine contrast too low: ${ratio.toFixed(2)} (${resolved.wrapInkColor} on ${resolved.boardColor})`
      );
    }
  }
});

test('spineAllCaps transforms vertical spine text to uppercase without mutating source text', () => {
  assert.equal(formatSpineText('Kyoto Journey by Maya', false), 'Kyoto Journey by Maya');
  assert.equal(formatSpineText('Kyoto Journey by Maya', true), 'KYOTO JOURNEY BY MAYA');

  const baseCfg: CoverStudioConfig = {
    archetypeId: 'kyoto-obi',
    showTitle: true,
    showSubtitle: true,
    showAuthor: true,
    showEdition: false,
    photoId: null,
    usePhoto: true,
    photoZoom: 1,
    photoPanX: 0,
    photoPanY: 0,
    paletteMode: 'preferred',
    showSpine: true,
    spineOverride: 'Kyoto Journey by Maya',
    spineAllCaps: true,
  };
  const capsResolved = resolveCoverWrapText(
    baseCfg,
    {
      spineText: 'Kyoto Journey by Maya',
      spineAllCaps: false,
      backBlurb: '',
      frontFlapText: '',
      backFlapText: '',
      backPhotoId: null,
    },
    'Fallback'
  );
  assert.equal(capsResolved.spineText, 'KYOTO JOURNEY BY MAYA');

  // Falls back to bookCover.spineAllCaps when studio config leaves spineAllCaps undefined
  const inheritedResolved = resolveCoverWrapText(
    { ...baseCfg, spineAllCaps: undefined },
    {
      spineText: 'Japanese Gardens',
      spineAllCaps: true,
      backBlurb: '',
      frontFlapText: '',
      backFlapText: '',
      backPhotoId: null,
    },
    'Fallback'
  );
  assert.equal(inheritedResolved.spineText, 'KYOTO JOURNEY BY MAYA');
});

test('getPhotoPlacementTargets lists Cover, interior pages, and 2-page spanned spreads in order', () => {
  const mkPage = (
    id: string,
    photoIds: string[],
    bgPhotoId?: string
  ): BookPage => ({
    id,
    section: 'body',
    templateId: 'body-1-full',
    background: bgPhotoId
      ? { mode: 'photo', color: '#FFFFFF', photoId: bgPhotoId, photoOpacity: 1 }
      : { mode: 'solid', color: '#FFFFFF', photoId: null, photoOpacity: 1 },
    pageNumber: { visible: true, pinOnTop: false },
    strips: {
      headerEnabled: false,
      headerText: '',
      footerEnabled: false,
      footerText: '',
      siderEnabled: false,
      siderText: '',
    },
    elements: photoIds.map((pid, idx) => ({
      id: `${id}-ph-${idx}`,
      type: 'photo' as const,
      rect: { x: 1, y: 1, width: 4, height: 3 },
      photoId: pid,
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 0,
      borderWidthIn: 0,
      borderColor: '#FFFFFF',
    })),
  });

  const mockBook = {
    cover: {
      coverMode: 'studio' as const,
      studio: {
        archetypeId: 'kyoto-obi' as const,
        showTitle: true,
        showSubtitle: false,
        showAuthor: false,
        showEdition: false,
        photoId: 'p-hero',
        usePhoto: true,
        photoZoom: 1,
        photoPanX: 0,
        photoPanY: 0,
        showBackPhoto: true,
        backPhotoId: 'p-hero',
        paletteMode: 'preferred' as const,
        overlayElements: [],
      },
      frontPhotoId: 'p-hero',
      frontZoom: 1,
      frontPanX: 0,
      frontPanY: 0,
      backPhotoId: 'p-hero',
      backBlurb: '',
      frontFlapText: '',
      backFlapText: '',
      spineText: 'Book',
    },
    pages: [
      mkPage('pg-1', ['p-other']),
      mkPage('pg-2', ['p-hero']),
      mkPage('pg-3', []),
      mkPage('pg-4', ['p-hero', 'p-hero']),
      mkPage('pg-5', [], 'p-hero'),
    ],
    spannedPhotos: [
      {
        id: 'span-1',
        type: 'spanned-photo' as const,
        leftPageId: 'pg-2',
        rightPageId: 'pg-3',
        rect: { x: 0, y: 0, width: 20, height: 8 },
        photoId: 'p-hero',
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0 as const,
        borderWidthIn: 0,
        borderColor: '#FFFFFF',
      },
    ],
  };

  const placements = getPhotoPlacementTargets(mockBook, 'p-hero');
  assert.deepEqual(
    placements.map((p) => p.label),
    ['Cover', 'Back Cover', 'Page 2', 'Pages 2–3', 'Page 4', 'Page 4', 'Page 5']
  );
  assert.equal(placements[0].spreadIndex, -1);
  assert.equal(placements[2].spreadIndex, 1);
  assert.equal(placements[2].elementId, 'pg-2-ph-0');
  assert.equal(placements[3].kind, 'spanned');
  assert.equal(placements[3].spannedId, 'span-1');
  assert.equal(placements[6].kind, 'page-bg');
  assert.equal(placements[6].spreadIndex, 2);

  // Unplaced photo yields empty list
  assert.deepEqual(getPhotoPlacementTargets(mockBook, 'p-unused'), []);
});
