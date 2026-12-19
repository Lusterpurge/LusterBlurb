import type {
  BookPage,
  BookTheme,
  PageElement,
  PageTemplate,
  PhotoAsset,
  PhotoBoxElement,
  SectionType,
  TextBoxElement,
  ThemeId,
} from '../shared/types';
import { BLURB_FORMATS } from './blurbSpecs';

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

export const CURATED_FONTS = [
  { name: 'Fraunces', category: 'Editorial Serif' },
  { name: 'Playfair Display', category: 'Classic Serif' },
  { name: 'Cormorant Garamond', category: 'Monograph Serif' },
  { name: 'Lora', category: 'Book Serif' },
  { name: 'Plus Jakarta Sans', category: 'Clean Sans' },
  { name: 'DM Sans', category: 'Geometric Sans' },
  { name: 'Caveat', category: 'Handwritten Script' },
];

let uidCounter = 1000;
export function createElementId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter}`;
}

function makePhotoBox(
  rect: { x: number; y: number; width: number; height: number },
  linkedCaptionId?: string
): PhotoBoxElement {
  return {
    id: createElementId('ph'),
    type: 'photo',
    rect: {
      x: Number(rect.x.toFixed(3)),
      y: Number(rect.y.toFixed(3)),
      width: Number(rect.width.toFixed(3)),
      height: Number(rect.height.toFixed(3)),
    },
    photoId: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    rotation: 0,
    borderWidthIn: 0,
    borderColor: '#D6D3D1',
    linkedCaptionId,
  };
}

function makeTextBox(
  rect: { x: number; y: number; width: number; height: number },
  content: string,
  theme: BookTheme,
  opts: Partial<TextBoxElement> = {}
): TextBoxElement {
  return {
    id: opts.id ?? createElementId('tx'),
    type: 'text',
    rect: {
      x: Number(rect.x.toFixed(3)),
      y: Number(rect.y.toFixed(3)),
      width: Number(rect.width.toFixed(3)),
      height: Number(rect.height.toFixed(3)),
    },
    content,
    fontFamily: opts.fontFamily ?? theme.bodyFont,
    fontSizePt: opts.fontSizePt ?? 11,
    bold: opts.bold ?? false,
    italic: opts.italic ?? false,
    underline: opts.underline ?? false,
    align: opts.align ?? 'left',
    color: opts.color ?? theme.textPrimary,
    linkedPhotoBoxId: opts.linkedPhotoBoxId,
    role: opts.role ?? 'body',
  };
}

function makePhotoWithCaption(
  photoRect: { x: number; y: number; width: number; height: number },
  captionRect: { x: number; y: number; width: number; height: number },
  theme: BookTheme,
  placeholder = 'Write a caption for this photograph…'
): [PhotoBoxElement, TextBoxElement] {
  const captionId = createElementId('cap');
  const photo = makePhotoBox(photoRect, captionId);
  const caption = makeTextBox(captionRect, placeholder, theme, {
    id: captionId,
    fontFamily: theme.captionFont,
    fontSizePt: theme.captionFont === 'Caveat' ? 14 : 9.5,
    italic: theme.captionFont !== 'Caveat',
    color: theme.textMuted,
    align: 'left',
    linkedPhotoBoxId: photo.id,
    role: 'caption',
  });
  return [photo, caption];
}

export const PAGE_TEMPLATES: PageTemplate[] = [
  // --- Blank ---
  {
    id: 'blank-canvas',
    name: 'Blank Canvas',
    sections: ['body', 'misc', 'copyright', 'about-author', 'subsection', 'toc'],
    photoCount: 0,
    hasCaptions: false,
    buildElements: () => [],
  },
  // --- Copyright ---
  {
    id: 'copyright-classic',
    name: 'Classic Colophon',
    sections: ['copyright'],
    photoCount: 0,
    hasCaptions: false,
    buildElements: (w, h, theme) => [
      makeTextBox(
        { x: 0.85, y: h * 0.56, width: w - 1.7, height: 0.55 },
        'First Edition · Printed via Blurb PDF-to-Book',
        theme,
        { fontFamily: theme.headingFont, fontSizePt: 13, bold: true, role: 'subtitle' }
      ),
      makeTextBox(
        { x: 0.85, y: h * 0.64, width: w - 1.7, height: h * 0.24 },
        'Copyright © 2026 by the Author. All rights reserved. No part of this book may be reproduced without written permission.\n\nDesigned with LusterBlurb Studio.',
        theme,
        { fontSizePt: 9.5, color: theme.textMuted, role: 'copyright' }
      ),
    ],
  },
  // --- About Author ---
  {
    id: 'about-author-portrait',
    name: 'Portrait & Biography',
    sections: ['about-author'],
    photoCount: 1,
    hasCaptions: false,
    buildElements: (w, h, theme) => {
      const m = 0.75;
      const photoW = Math.min((w - m * 2 - 0.5) * 0.44, 3.8);
      return [
        makePhotoBox({ x: m, y: m + 0.4, width: photoW, height: h - m * 2 - 0.8 }),
        makeTextBox(
          { x: m + photoW + 0.5, y: m + 0.5, width: w - m * 2 - photoW - 0.5, height: 0.65 },
          'About the Author',
          theme,
          { fontFamily: theme.headingFont, fontSizePt: 22, bold: true, role: 'title' }
        ),
        makeTextBox(
          { x: m + photoW + 0.5, y: m + 1.35, width: w - m * 2 - photoW - 0.5, height: h - m * 2 - 1.8 },
          'Share the story behind this collection, the places you traveled, and the moments you wanted to preserve in print for years to come.',
          theme,
          { fontSizePt: 10.5, color: theme.textMuted, role: 'body' }
        ),
      ];
    },
  },
  // --- Table of Contents ---
  {
    id: 'toc-editorial',
    name: 'Editorial Contents',
    sections: ['toc'],
    photoCount: 0,
    hasCaptions: false,
    buildElements: (w, h, theme) => [
      makeTextBox(
        { x: 0.9, y: 0.95, width: w - 1.8, height: 0.75 },
        'Contents',
        theme,
        { fontFamily: theme.headingFont, fontSizePt: 26, bold: true, role: 'title' }
      ),
      makeTextBox(
        { x: 0.9, y: 1.95, width: w - 1.8, height: h - 2.9 },
        '',
        theme,
        { fontFamily: theme.bodyFont, fontSizePt: 12, color: theme.textPrimary, role: 'toc-entry' }
      ),
    ],
  },
  // --- Subsection Dividers ---
  {
    id: 'subsection-centered',
    name: 'Minimal Title Plate',
    sections: ['subsection'],
    photoCount: 0,
    hasCaptions: false,
    buildElements: (w, h, theme) => [
      makeTextBox(
        { x: 1.0, y: h * 0.4, width: w - 2.0, height: 0.9 },
        'Chapter One',
        theme,
        { fontFamily: theme.headingFont, fontSizePt: 28, bold: true, align: 'center', role: 'title' }
      ),
      makeTextBox(
        { x: 1.4, y: h * 0.54, width: w - 2.8, height: 0.6 },
        'Autumn light along quiet paths and open water',
        theme,
        { fontFamily: theme.captionFont, fontSizePt: 12, italic: true, color: theme.textMuted, align: 'center', role: 'subtitle' }
      ),
    ],
  },
  {
    id: 'subsection-with-photo',
    name: 'Divider with Inset Photo',
    sections: ['subsection'],
    photoCount: 1,
    hasCaptions: false,
    buildElements: (w, h, theme) => [
      makeTextBox(
        { x: 0.85, y: 0.9, width: w - 1.7, height: 0.75 },
        'Chapter Title',
        theme,
        { fontFamily: theme.headingFont, fontSizePt: 24, bold: true, align: 'center', role: 'title' }
      ),
      makePhotoBox({ x: w * 0.2, y: 1.9, width: w * 0.6, height: h - 3.0 }),
    ],
  },
  // --- 1 Photo Body Templates ---
  {
    id: 'body-1-full-bleed',
    name: '1 Photo · Full Bleed',
    sections: ['body', 'misc'],
    photoCount: 1,
    hasCaptions: false,
    buildElements: (w, h) => [makePhotoBox({ x: 0, y: 0, width: w, height: h })],
  },
  {
    id: 'body-1-gallery-framed',
    name: '1 Photo · Gallery Frame',
    sections: ['body', 'misc'],
    photoCount: 1,
    hasCaptions: false,
    buildElements: (w, h) => {
      const m = 0.85;
      return [makePhotoBox({ x: m, y: m, width: w - m * 2, height: h - m * 2 })];
    },
  },
  {
    id: 'body-1-captioned',
    name: '1 Photo · With Caption',
    sections: ['body', 'misc'],
    photoCount: 1,
    hasCaptions: true,
    buildElements: (w, h, theme) => {
      const m = 0.75;
      const capH = 0.55;
      const [photo, cap] = makePhotoWithCaption(
        { x: m, y: m, width: w - m * 2, height: h - m * 2 - capH - 0.18 },
        { x: m, y: h - m - capH, width: w - m * 2, height: capH },
        theme
      );
      return [photo, cap];
    },
  },
  // --- 2 Photo Body Templates ---
  {
    id: 'body-2-side-by-side',
    name: '2 Photos · Side by Side',
    sections: ['body', 'misc'],
    photoCount: 2,
    hasCaptions: false,
    buildElements: (w, h) => {
      const m = 0.7;
      const gap = 0.35;
      const colW = (w - m * 2 - gap) / 2;
      const boxH = h - m * 2 - 0.4;
      return [
        makePhotoBox({ x: m, y: m + 0.2, width: colW, height: boxH }),
        makePhotoBox({ x: m + colW + gap, y: m + 0.2, width: colW, height: boxH }),
      ];
    },
  },
  {
    id: 'body-2-captioned',
    name: '2 Photos · Side by Side + Captions',
    sections: ['body', 'misc'],
    photoCount: 2,
    hasCaptions: true,
    buildElements: (w, h, theme) => {
      const m = 0.7;
      const gap = 0.35;
      const colW = (w - m * 2 - gap) / 2;
      const capH = 0.48;
      const boxH = h - m * 2 - capH - 0.35;
      const [p1, c1] = makePhotoWithCaption(
        { x: m, y: m + 0.1, width: colW, height: boxH },
        { x: m, y: m + 0.22 + boxH, width: colW, height: capH },
        theme,
        'Caption one…'
      );
      const [p2, c2] = makePhotoWithCaption(
        { x: m + colW + gap, y: m + 0.1, width: colW, height: boxH },
        { x: m + colW + gap, y: m + 0.22 + boxH, width: colW, height: capH },
        theme,
        'Caption two…'
      );
      return [p1, c1, p2, c2];
    },
  },
  {
    id: 'body-2-stacked',
    name: '2 Photos · Stacked Editorial',
    sections: ['body', 'misc'],
    photoCount: 2,
    hasCaptions: false,
    buildElements: (w, h) => {
      const m = 0.75;
      const gap = 0.32;
      const rowH = (h - m * 2 - gap) / 2;
      return [
        makePhotoBox({ x: m, y: m, width: w - m * 2, height: rowH }),
        makePhotoBox({ x: m, y: m + rowH + gap, width: w - m * 2, height: rowH }),
      ];
    },
  },
  // --- 3 Photo Body Templates ---
  {
    id: 'body-3-feature-left',
    name: '3 Photos · Feature + Pair',
    sections: ['body', 'misc'],
    photoCount: 3,
    hasCaptions: false,
    buildElements: (w, h) => {
      const m = 0.7;
      const gap = 0.3;
      const leftW = (w - m * 2 - gap) * 0.56;
      const rightW = w - m * 2 - gap - leftW;
      const halfH = (h - m * 2 - gap) / 2;
      return [
        makePhotoBox({ x: m, y: m, width: leftW, height: h - m * 2 }),
        makePhotoBox({ x: m + leftW + gap, y: m, width: rightW, height: halfH }),
        makePhotoBox({ x: m + leftW + gap, y: m + halfH + gap, width: rightW, height: halfH }),
      ];
    },
  },
  {
    id: 'body-3-story-captioned',
    name: '3 Photos · Story Grid + Caption',
    sections: ['body', 'misc'],
    photoCount: 3,
    hasCaptions: true,
    buildElements: (w, h, theme) => {
      const m = 0.7;
      const gap = 0.28;
      const capH = 0.45;
      const topH = (h - m * 2 - gap - capH - 0.14) * 0.54;
      const botH = h - m * 2 - gap - capH - 0.14 - topH;
      const colW = (w - m * 2 - gap) / 2;
      const [p1, c1] = makePhotoWithCaption(
        { x: m, y: m, width: w - m * 2, height: topH },
        { x: m, y: h - m - capH, width: w - m * 2, height: capH },
        theme,
        'Story note for this page…'
      );
      return [
        p1,
        makePhotoBox({ x: m, y: m + topH + gap, width: colW, height: botH }),
        makePhotoBox({ x: m + colW + gap, y: m + topH + gap, width: colW, height: botH }),
        c1,
      ];
    },
  },
  // --- 4 Photo Body Templates ---
  {
    id: 'body-4-grid',
    name: '4 Photos · Classic Grid',
    sections: ['body', 'misc'],
    photoCount: 4,
    hasCaptions: false,
    buildElements: (w, h) => {
      const m = 0.7;
      const gap = 0.28;
      const colW = (w - m * 2 - gap) / 2;
      const rowH = (h - m * 2 - gap) / 2;
      return [
        makePhotoBox({ x: m, y: m, width: colW, height: rowH }),
        makePhotoBox({ x: m + colW + gap, y: m, width: colW, height: rowH }),
        makePhotoBox({ x: m, y: m + rowH + gap, width: colW, height: rowH }),
        makePhotoBox({ x: m + colW + gap, y: m + rowH + gap, width: colW, height: rowH }),
      ];
    },
  },
  {
    id: 'body-4-grid-captioned',
    name: '4 Photos · Grid + Captions',
    sections: ['body', 'misc'],
    photoCount: 4,
    hasCaptions: true,
    buildElements: (w, h, theme) => {
      const m = 0.65;
      const gap = 0.28;
      const capH = 0.34;
      const colW = (w - m * 2 - gap) / 2;
      const cellH = (h - m * 2 - gap) / 2;
      const imgH = cellH - capH - 0.08;
      const pairs: PageElement[] = [];
      const coords = [
        { x: m, y: m },
        { x: m + colW + gap, y: m },
        { x: m, y: m + cellH + gap },
        { x: m + colW + gap, y: m + cellH + gap },
      ];
      coords.forEach((pos, idx) => {
        const [p, c] = makePhotoWithCaption(
          { x: pos.x, y: pos.y, width: colW, height: imgH },
          { x: pos.x, y: pos.y + imgH + 0.08, width: colW, height: capH },
          theme,
          `Photo ${idx + 1}…`
        );
        pairs.push(p, c);
      });
      return pairs;
    },
  },
];

/**
 * Switches a page's template while preserving all already-placed photos (and their
 * zoom/pan/rotation/caption text) in order!
 */
export function applyTemplatePreservingPhotos(
  page: BookPage,
  template: PageTemplate,
  trimWidthIn: number,
  trimHeightIn: number,
  theme: BookTheme
): BookPage {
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
  includeCaptions: boolean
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

    const template =
      PAGE_TEMPLATES.find(
        (t) =>
          t.sections.includes('body') &&
          t.photoCount === batch.length &&
          t.hasCaptions === includeCaptions
      ) ??
      PAGE_TEMPLATES.find(
        (t) => t.sections.includes('body') && t.photoCount === batch.length
      ) ??
      PAGE_TEMPLATES.find((t) => t.id === 'body-1-gallery-framed')!;

    const rawElements = template.buildElements(
      format.trimWidthIn,
      format.trimHeightIn,
      theme
    );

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
