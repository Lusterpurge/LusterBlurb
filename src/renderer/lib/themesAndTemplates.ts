import type {
  BookPage,
  BookTheme,
  BookThemeSelection,
  PageTemplate,
  PhotoAsset,
  PhotoBoxElement,
  SectionType,
  TextBoxElement,
  ThemeId,
} from '../uiTypes';
import {
  getAllColorPalettes,
  resolveBookTheme,
} from '@shared/themePacks';
import { BLURB_FORMATS } from './blurbSpecs';
import { getPageSide, type PageSide } from './pageMirroring';
import {
  applyPageTemplateDefinition,
  getSinglePageTemplatesAdapter,
  getTemplateDefinitionById,
  instantiatePageTemplate,
} from './templateRegistry';

export const BOOK_THEMES: Record<ThemeId, BookTheme> = {
  'modern-gallery': {
    id: 'modern-gallery',
    name: 'Modern Gallery',
    description: 'Crisp archival paper, refined Fraunces titles, generous white margins.',
    pageBg: '#FDFCFA',
    coverBg: '#292524',
    coverText: '#FAFAF9',
    textPrimary: '#1C1917',
    textMuted: '#57534E',
    accent: '#B45309',
    headingFont: 'Fraunces',
    bodyFont: 'Plus Jakarta Sans',
    captionFont: 'Lora',
    borderDefault: '#D6D3D1',
  },
  'warm-heirloom': {
    id: 'warm-heirloom',
    name: 'Warm Heirloom',
    description: 'Soft ivory cotton stock paired with classic Playfair & Lora serifs.',
    pageBg: '#F9F5EE',
    coverBg: '#4A3728',
    coverText: '#FDF8F0',
    textPrimary: '#2E231B',
    textMuted: '#6E5A4B',
    accent: '#9A3412',
    headingFont: 'Playfair Display',
    bodyFont: 'Lora',
    captionFont: 'Cormorant Garamond',
    borderDefault: '#DDD2C2',
  },
  'nordic-minimal': {
    id: 'nordic-minimal',
    name: 'Nordic Minimal',
    description: 'Pure studio white, calm geometric DM Sans, understated stone rules.',
    pageBg: '#FFFFFF',
    coverBg: '#E7E5E4',
    coverText: '#1C1917',
    textPrimary: '#18181B',
    textMuted: '#71717A',
    accent: '#57534E',
    headingFont: 'DM Sans',
    bodyFont: 'DM Sans',
    captionFont: 'Plus Jakarta Sans',
    borderDefault: '#E4E4E7',
  },
  'travel-journal': {
    id: 'travel-journal',
    name: 'Travel Journal',
    description: 'Sun-warmed notebook paper with expressive handwritten caption accents.',
    pageBg: '#FAF6F0',
    coverBg: '#2B3A35',
    coverText: '#F5F1EA',
    textPrimary: '#242926',
    textMuted: '#5B645E',
    accent: '#C2410C',
    headingFont: 'Fraunces',
    bodyFont: 'DM Sans',
    captionFont: 'Caveat',
    borderDefault: '#D8CFC2',
  },
  'midnight-studio': {
    id: 'midnight-studio',
    name: 'Midnight Studio',
    description: 'Gallery-dark charcoal pages that make illuminated photographs glow.',
    pageBg: '#1C1917',
    coverBg: '#11100F',
    coverText: '#F5F5F4',
    textPrimary: '#F5F5F4',
    textMuted: '#A8A29E',
    accent: '#D97706',
    headingFont: 'Cormorant Garamond',
    bodyFont: 'Plus Jakarta Sans',
    captionFont: 'Lora',
    borderDefault: '#44403C',
  },
};

export function closestLegacyThemeId(selection?: BookThemeSelection): ThemeId {
  if (!selection) return 'modern-gallery';
  switch (selection.colorPaletteId) {
    case 'warm-ivory':
    case 'blush-keepsake':
    case 'autumn-gold':
      return 'warm-heirloom';
    case 'nordic-slate':
    case 'coastal-navy':
      return 'nordic-minimal';
    case 'terracotta-sun':
    case 'sage-botanical':
    case 'forest-cabin':
      return 'travel-journal';
    case 'midnight-charcoal':
      return 'midnight-studio';
    case 'gallery-white':
    default:
      return 'modern-gallery';
  }
}

export function getEffectiveBookThemeFromSelection(
  selection?: BookThemeSelection,
  legacyThemeId: ThemeId = 'modern-gallery'
): BookTheme {
  const base = BOOK_THEMES[legacyThemeId] ?? BOOK_THEMES['modern-gallery'];
  if (!selection) return base;
  const resolved = resolveBookTheme(selection, legacyThemeId);
  const palette = getAllColorPalettes().find((p) => p.id === resolved.colorPaletteId);
  return {
    id: closestLegacyThemeId(selection),
    name: palette?.name ?? base.name,
    description: base.description,
    pageBg: resolved.pageBg,
    coverBg: resolved.coverBg,
    coverText: resolved.coverText,
    textPrimary: resolved.textPrimary,
    textMuted: resolved.textMuted,
    accent: resolved.accent,
    headingFont: resolved.headingFont,
    bodyFont: resolved.bodyFont,
    captionFont: resolved.captionFont,
    borderDefault: resolved.borderDefault,
  };
}

export function getEffectiveBookTheme(book: {
  themeId: ThemeId;
  themeSelection?: BookThemeSelection;
}): BookTheme {
  return getEffectiveBookThemeFromSelection(book.themeSelection, book.themeId);
}

export const CURATED_FONTS = [
  { name: 'Fraunces', category: 'Editorial Serif' },
  { name: 'Playfair Display', category: 'Classic Serif' },
  { name: 'Cormorant Garamond', category: 'Monograph Serif' },
  { name: 'Bodoni Moda', category: 'Italian Didone Display' },
  { name: 'Shippori Mincho', category: 'Kyoto Editorial Mincho' },
  { name: 'Libre Baskerville', category: 'Americana Literary Serif' },
  { name: 'Abril Fatface', category: 'Poster Fatface Display' },
  { name: 'Lora', category: 'Book Serif' },
  { name: 'Archivo Black', category: 'Swiss Display Sans' },
  { name: 'Bricolage Grotesque', category: 'Contemporary Grotesque' },
  { name: 'Antonio', category: 'Condensed Display' },
  { name: 'Bebas Neue', category: 'Monumental Poster Sans' },
  { name: 'Syne', category: 'Editorial Reportage Sans' },
  { name: 'Plus Jakarta Sans', category: 'Clean Sans' },
  { name: 'DM Sans', category: 'Geometric Sans' },
  { name: 'Caveat', category: 'Handwritten Script' },
];

let uidCounter = 1000;
export function createElementId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter}`;
}

/**
 * Single-page templates sourced directly from the bundled JSON template extension packs.
 */
export const PAGE_TEMPLATES: PageTemplate[] = getSinglePageTemplatesAdapter();

/**
 * Switches a page's template while preserving all already-placed photos (and their
 * zoom/pan/rotation/caption text) in order, applying Left/Right mirroring when requested.
 */
export function applyTemplatePreservingPhotos(
  page: BookPage,
  template: PageTemplate,
  trimWidthIn: number,
  trimHeightIn: number,
  theme: BookTheme,
  side: PageSide = 'right',
  mirrorElements = true
): BookPage {
  const def = getTemplateDefinitionById(template.id);
  if (def && def.scope === 'page') {
    return applyPageTemplateDefinition(
      page,
      def,
      trimWidthIn,
      trimHeightIn,
      theme,
      side,
      mirrorElements
    );
  }

  // Fallback for synthetic custom user layout presets
  const existingPhotos = page.elements.filter(
    (el): el is PhotoBoxElement => el.type === 'photo' && Boolean(el.photoId)
  );
  const existingCaptionsByPhotoBoxId = new Map<string, string>();
  page.elements.forEach((el) => {
    if (el.type === 'text' && el.linkedPhotoBoxId && el.content.trim()) {
      existingCaptionsByPhotoBoxId.set(el.linkedPhotoBoxId, el.content);
    }
  });
  const existingTitle = page.elements.find(
    (el): el is TextBoxElement => el.type === 'text' && el.role === 'title'
  );

  const nextElements = template.buildElements(trimWidthIn, trimHeightIn, theme);

  let photoIdx = 0;
  const placedCaptionText = new Map<string, string>();

  const hydrated = nextElements.map((el) => {
    if (el.type === 'photo' && photoIdx < existingPhotos.length) {
      const prev = existingPhotos[photoIdx++];
      if (el.linkedCaptionId) {
        const prevCap = existingCaptionsByPhotoBoxId.get(prev.id);
        if (prevCap) {
          placedCaptionText.set(el.linkedCaptionId, prevCap);
        }
      }
      return {
        ...el,
        photoId: prev.photoId,
        zoom: prev.zoom,
        panX: prev.panX,
        panY: prev.panY,
        rotation: prev.rotation,
        borderWidthIn: prev.borderWidthIn,
        borderColor: prev.borderColor,
        cornerRadiusIn: prev.cornerRadiusIn,
        shadow: prev.shadow,
      };
    }
    if (el.type === 'text' && el.role === 'title' && existingTitle) {
      return { ...el, content: existingTitle.content };
    }
    return el;
  });

  const finalElements = hydrated.map((el) => {
    if (el.type === 'text' && placedCaptionText.has(el.id)) {
      return { ...el, content: placedCaptionText.get(el.id)! };
    }
    return el;
  });

  return {
    ...page,
    templateId: template.id,
    elements: finalElements,
  };
}

export type AutoFillDensity = '1' | '2' | '3' | '4' | 'auto-mix';

export function generateAutoFillPages(
  photos: PhotoAsset[],
  formatId: keyof typeof BLURB_FORMATS,
  themeId: ThemeId,
  density: AutoFillDensity,
  includeCaptions: boolean,
  startPageIndex = 0,
  mirrorElements = true
): BookPage[] {
  const format = BLURB_FORMATS[formatId];
  const theme = BOOK_THEMES[themeId];
  const pages: BookPage[] = [];

  let cursor = 0;
  while (cursor < photos.length) {
    let count: number;
    if (density === 'auto-mix') {
      const remaining = photos.length - cursor;
      const next = photos[cursor];
      const isWidePanoramic = next.widthPx / next.heightPx >= 1.55;
      if (isWidePanoramic || remaining === 1) {
        count = 1;
      } else if (remaining >= 3 && pages.length % 3 === 1) {
        count = 3;
      } else {
        count = Math.min(2, remaining);
      }
    } else {
      count = Math.min(Number(density), photos.length - cursor);
    }

    const batch = photos.slice(cursor, cursor + count);
    cursor += count;

    // Prefer Basic style templates for Auto-Fill so no unexpected borders are forced
    const template =
      PAGE_TEMPLATES.find(
        (t) =>
          t.style === 'basic' &&
          t.sections.includes('body') &&
          t.photoCount === batch.length &&
          t.hasCaptions === includeCaptions
      ) ??
      PAGE_TEMPLATES.find(
        (t) =>
          t.style === 'basic' &&
          t.sections.includes('body') &&
          t.photoCount === batch.length
      ) ??
      PAGE_TEMPLATES.find((t) => t.id === 'body-1-gallery-framed')!;

    const def = getTemplateDefinitionById(template.id);
    const side = getPageSide(startPageIndex + pages.length);
    const rawElements = def
      ? instantiatePageTemplate(
          def,
          format.trimWidthIn,
          format.trimHeightIn,
          theme,
          side,
          mirrorElements
        ).elements
      : template.buildElements(format.trimWidthIn, format.trimHeightIn, theme);

    let bIdx = 0;
    const captionByBoxId = new Map<string, string>();

    const populated = rawElements.map((el) => {
      if (el.type === 'photo' && bIdx < batch.length) {
        const asset = batch[bIdx++];
        if (el.linkedCaptionId) {
          const cleanName = asset.filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
          captionByBoxId.set(el.linkedCaptionId, cleanName);
        }
        return { ...el, photoId: asset.id };
      }
      return el;
    });

    const elements = populated.map((el) =>
      el.type === 'text' && captionByBoxId.has(el.id)
        ? { ...el, content: captionByBoxId.get(el.id)! }
        : el
    );

    pages.push({
      id: createElementId('pg'),
      section: 'body',
      templateId: template.id,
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
    });
  }

  return pages;
}

export function getTemplatesForSection(
  section: Exclude<SectionType, 'cover'>
): PageTemplate[] {
  return PAGE_TEMPLATES.filter((t) => t.sections.includes(section));
}
