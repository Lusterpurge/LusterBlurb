import type {
  BookPage,
  BookProject,
  BookTheme,
  PageElement,
  PageMarginSlots,
  PageTemplate,
  PhotoBoxElement,
  PhotoShadowStyle,
  RectInches,
  SectionType,
  SpannedPhotoElement,
  StashedPhotoItem,
  TemplateScope,
  TemplateSectionId,
  TemplateStyleId,
  TextAlign,
  TextBoxElement,
} from '../uiTypes';
import basicPackJson from '../assets/template-packs/basic-pack.json';
import modernPackJson from '../assets/template-packs/modern-pack.json';
import {
  mirrorMarginSlots,
  mirrorPageElements,
  type PageSide,
} from './pageMirroring';

export interface TemplateStyleMeta {
  id: TemplateStyleId;
  name: string;
  description: string;
  defaultFontPackId?: string;
}

export interface TemplateSectionMeta {
  id: TemplateSectionId;
  label: string;
}

export interface TemplateCaptionSlotSpec {
  x: number;
  y: number;
  width: number;
  height: number;
  align?: TextAlign;
  placeholder?: string;
}

export interface TemplatePhotoSlotSpec {
  /** Single-page: 0..1 relative to page width. Spread: 0..2 relative to single-page trimWidth. */
  x: number;
  y: number;
  width: number;
  height: number;
  caption?: TemplateCaptionSlotSpec;
}

export interface TemplateTextSlotSpec {
  /** Spread templates explicitly assign text boxes to 'left' or 'right' page. */
  page?: 'left' | 'right';
  x: number;
  y: number;
  width: number;
  height: number;
  role?: TextBoxElement['role'];
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  muted?: boolean;
  align?: TextAlign;
  placeholder?: string;
}

export interface TemplatePhotoDesignSpec {
  borderWidthIn?: number;
  borderColor?: string;
  borderColorToken?: 'textPrimary' | 'textMuted' | 'accent' | 'borderDefault';
  cornerRadiusIn?: number;
  shadow?: PhotoShadowStyle;
}

export interface TemplateDesignSpec {
  photoStyle?: TemplatePhotoDesignSpec;
  /** Optional removable page flourishes written to page.marginSlots (always mirrored for Left pages). */
  pageFlourishes?: PageMarginSlots;
}

export interface TemplateDefinition {
  id: string;
  name: string;
  scope: TemplateScope;
  style: TemplateStyleId;
  sections: TemplateSectionId[];
  photoCount: number;
  hasCaptions: boolean;
  design?: TemplateDesignSpec;
  photoSlots: TemplatePhotoSlotSpec[];
  textSlots: TemplateTextSlotSpec[];
}

export interface TemplatePackManifest {
  packId: string;
  packName: string;
  packVersion: string;
  styles?: TemplateStyleMeta[];
  sections?: TemplateSectionMeta[];
  templates: TemplateDefinition[];
}

let tplUidCounter = 2000;
function nextId(prefix: string): string {
  tplUidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${tplUidCounter}`;
}

const registeredTemplatePacks: TemplatePackManifest[] = [
  basicPackJson as TemplatePackManifest,
  modernPackJson as TemplatePackManifest,
];

export function registerTemplatePack(pack: TemplatePackManifest): void {
  const idx = registeredTemplatePacks.findIndex((p) => p.packId === pack.packId);
  if (idx >= 0) {
    registeredTemplatePacks[idx] = pack;
  } else {
    registeredTemplatePacks.push(pack);
  }
}

export function getLoadedTemplatePacks(): TemplatePackManifest[] {
  return [...registeredTemplatePacks];
}

export function getAllTemplateStyles(): TemplateStyleMeta[] {
  const map = new Map<string, TemplateStyleMeta>();
  for (const pack of registeredTemplatePacks) {
    for (const style of pack.styles ?? []) {
      map.set(style.id, style);
    }
  }
  return Array.from(map.values());
}

export function getDefaultFontPackForStyle(styleId: TemplateStyleId): string {
  const found = getAllTemplateStyles().find((s) => s.id === styleId);
  if (found?.defaultFontPackId) return found.defaultFontPackId;
  if (styleId === 'modern') return 'nordic-sans';
  return 'editorial-serif';
}

export function getAllTemplateSections(): TemplateSectionMeta[] {
  const map = new Map<string, TemplateSectionMeta>();
  for (const pack of registeredTemplatePacks) {
    for (const sec of pack.sections ?? []) {
      map.set(sec.id, sec);
    }
  }
  return Array.from(map.values());
}

export function getAllTemplateDefinitions(): TemplateDefinition[] {
  const map = new Map<string, TemplateDefinition>();
  for (const pack of registeredTemplatePacks) {
    for (const tpl of pack.templates) {
      map.set(tpl.id, tpl);
    }
  }
  return Array.from(map.values());
}

export function getTemplateDefinitionById(id: string): TemplateDefinition | undefined {
  return getAllTemplateDefinitions().find((t) => t.id === id);
}

function resolveBorderColor(
  style: TemplatePhotoDesignSpec | undefined,
  theme: BookTheme
): string {
  if (!style) return theme.borderDefault;
  if (style.borderColor) return style.borderColor;
  switch (style.borderColorToken) {
    case 'textPrimary':
      return theme.textPrimary;
    case 'textMuted':
      return theme.textMuted;
    case 'accent':
      return theme.accent;
    case 'borderDefault':
    default:
      return theme.borderDefault;
  }
}

function roundRect(r: RectInches): RectInches {
  return {
    x: Number(r.x.toFixed(3)),
    y: Number(r.y.toFixed(3)),
    width: Number(r.width.toFixed(3)),
    height: Number(r.height.toFixed(3)),
  };
}

function buildTextElement(
  spec: TemplateTextSlotSpec,
  trimWidthIn: number,
  trimHeightIn: number,
  theme: BookTheme,
  tplSections: TemplateSectionId[] = []
): TextBoxElement {
  const role = spec.role ?? 'body';
  const fontFamily =
    role === 'title' || role === 'subtitle'
      ? theme.headingFont
      : role === 'caption'
      ? theme.captionFont
      : theme.bodyFont;
  const defaultSize =
    role === 'caption' ? (theme.captionFont === 'Caveat' ? 14 : 9.5) : 11;

  const isStructuralDefault =
    role === 'copyright' ||
    role === 'toc-entry' ||
    (role === 'subtitle' && tplSections.includes('copyright')) ||
    (role === 'title' &&
      !tplSections.includes('body') &&
      !tplSections.includes('misc') &&
      !tplSections.includes('title-page') &&
      !tplSections.includes('dedication'));

  const placeholderText =
    spec.placeholder ||
    (role === 'toc-entry'
      ? 'Chapters will appear here automatically once you add Chapter Title pages.'
      : '');

  return {
    id: nextId(role === 'caption' ? 'cap' : 'tx'),
    type: 'text',
    rect: roundRect({
      x: spec.x * trimWidthIn,
      y: spec.y * trimHeightIn,
      width: spec.width * trimWidthIn,
      height: spec.height * trimHeightIn,
    }),
    content: isStructuralDefault ? placeholderText : '',
    placeholder: placeholderText || undefined,
    fontFamily,
    fontSizePt: spec.fontSizePt ?? defaultSize,
    bold: spec.bold ?? false,
    italic:
      spec.italic ?? (role === 'caption' ? theme.captionFont !== 'Caveat' : false),
    underline: false,
    align: spec.align ?? 'left',
    color: spec.muted ? theme.textMuted : theme.textPrimary,
    role,
  };
}

/**
 * Canonical default page template for every non-cover BookSmith section type.
 */
export const DEFAULT_SECTION_TEMPLATE_IDS: Record<Exclude<SectionType, 'cover'>, string> = {
  'title-page': 'title-page-classic',
  copyright: 'copyright-classic',
  dedication: 'dedication-centered',
  foreword: 'foreword-essay',
  'about-author': 'about-author-portrait',
  toc: 'toc-editorial',
  subsection: 'subsection-centered',
  body: 'body-1-gallery-framed',
  colophon: 'colophon-gear-notes',
  index: 'index-columns',
  misc: 'misc-story-page',
};

export interface SectionSmartTextContext {
  title: string;
  subtitle?: string;
  author?: string;
  formatLabel: string;
  paperLabel: string;
  headingFont: string;
  bodyFont: string;
  year?: number;
  subsectionTitle?: string;
  subsectionSubtitle?: string;
}

/**
 * Populates smart pre-filled text (using book metadata) and accurate non-printing
 * ghost placeholders for every book section type.
 */
export function hydrateSectionSmartText(
  elements: PageElement[],
  section: Exclude<SectionType, 'cover'>,
  ctx: SectionSmartTextContext
): PageElement[] {
  const year = ctx.year ?? new Date().getFullYear();
  const bookTitle = ctx.title.trim();
  const bookSubtitle = (ctx.subtitle ?? '').trim();
  const bookAuthor = (ctx.author ?? '').trim();
  let colophonBodyIndex = 0;

  return elements.map((el) => {
    if (el.type !== 'text') return el;

    switch (section) {
      case 'title-page': {
        if (el.role === 'title') {
          return {
            ...el,
            content: bookTitle,
            placeholder: el.placeholder || 'Book Title',
          };
        }
        if (el.role === 'subtitle') {
          const fallbackMeta = [bookSubtitle, bookAuthor, String(year)]
            .filter(Boolean)
            .join(' · ');
          const isCombinedSlot = (el.placeholder ?? '').includes('Author');
          return {
            ...el,
            content: isCombinedSlot ? fallbackMeta : bookSubtitle,
            placeholder: el.placeholder || 'Subtitle or Destination Series',
          };
        }
        if (el.role === 'body') {
          return {
            ...el,
            content: bookAuthor ? `Photographs by ${bookAuthor} · First Edition` : '',
            placeholder: el.placeholder || 'Photographs by Author Name · First Edition',
          };
        }
        return el;
      }

      case 'copyright': {
        if (el.role === 'subtitle') {
          const isUpper = (el.placeholder ?? '') === (el.placeholder ?? '').toUpperCase() && Boolean(el.placeholder);
          const heading = bookTitle
            ? `${bookTitle} · First Edition · ${year}`
            : `First Edition · ${year}`;
          return {
            ...el,
            content: isUpper ? heading.toUpperCase() : heading,
            placeholder: el.placeholder || 'First Edition · Printed via Blurb PDF-to-Book',
          };
        }
        if (el.role === 'copyright') {
          const owner = bookAuthor || 'the Author';
          return {
            ...el,
            content: `Copyright © ${year} ${owner}. All rights reserved. No part of this book may be reproduced without written permission.\n\nPrinted on ${ctx.paperLabel} (${ctx.formatLabel}) via Blurb PDF-to-Book.`,
            placeholder: el.placeholder || 'Copyright notice & edition details…',
          };
        }
        return el;
      }

      case 'dedication': {
        return {
          ...el,
          content: '',
          placeholder:
            el.placeholder ||
            (el.role === 'caption'
              ? '— Dedication or Epigraph Attribution'
              : 'For those who wander slowly and notice the quiet light.'),
        };
      }

      case 'foreword': {
        if (el.role === 'title') {
          return {
            ...el,
            content: el.content.trim() || el.placeholder || 'Foreword',
            placeholder: el.placeholder || 'Foreword',
          };
        }
        return {
          ...el,
          content: '',
          placeholder:
            el.placeholder ||
            (el.role === 'subtitle'
              ? 'Notes on place, season, and the journey behind these photographs'
              : 'Write your introduction or travel essay here…'),
        };
      }

      case 'about-author': {
        if (el.role === 'title') {
          return {
            ...el,
            content: bookAuthor ? `About ${bookAuthor}` : 'About the Author',
            placeholder: el.placeholder || 'About the Author',
          };
        }
        return {
          ...el,
          content: '',
          placeholder:
            el.placeholder ||
            'Share the story behind this collection, the places you traveled, and the moments you wanted to preserve in print.',
        };
      }

      case 'toc': {
        if (el.role === 'title') {
          return {
            ...el,
            content: el.content.trim() || el.placeholder || 'Contents',
            placeholder: el.placeholder || 'Contents',
          };
        }
        if (el.role === 'toc-entry') {
          return {
            ...el,
            placeholder:
              el.placeholder ||
              'Chapters will appear here automatically once you add Chapter Title pages.',
          };
        }
        return el;
      }

      case 'subsection': {
        if (el.role === 'title') {
          return {
            ...el,
            content: ctx.subsectionTitle?.trim() || 'Photos',
            placeholder: 'Photos',
          };
        }
        if (el.role === 'subtitle') {
          return {
            ...el,
            content: ctx.subsectionSubtitle ?? '',
            placeholder: el.placeholder || 'Optional subtitle…',
          };
        }
        return el;
      }

      case 'colophon': {
        if (el.role === 'title') {
          return {
            ...el,
            content: el.content.trim() || el.placeholder || 'Colophon & Field Notes',
            placeholder: el.placeholder || 'Colophon & Field Notes',
          };
        }
        if (el.role === 'subtitle') {
          return {
            ...el,
            content: el.content.trim() || el.placeholder || 'Route Notes & Edition Colophon',
            placeholder: el.placeholder || 'Route Notes & Edition Colophon',
          };
        }
        const editionText = [
          'EDITION DETAILS',
          `${bookTitle ? `${bookTitle} · ` : ''}${ctx.formatLabel}`,
          `Paper: ${ctx.paperLabel}`,
          `Type: ${ctx.headingFont} & ${ctx.bodyFont}`,
          `Printed via Blurb PDF-to-Book · ${year}`,
        ].join('\n');
        if (el.role === 'copyright') {
          return {
            ...el,
            content: editionText,
            placeholder: el.placeholder || 'Edition & printing colophon…',
          };
        }
        if (el.role === 'body') {
          const idx = colophonBodyIndex++;
          if (idx === 1) {
            return {
              ...el,
              content: editionText,
              placeholder: el.placeholder || 'Edition & printing colophon…',
            };
          }
          return {
            ...el,
            content: '',
            placeholder:
              el.placeholder ||
              'CAMERA & LENSES\n• Body / Film Stock\n• Primary Lenses\n\nLOCATIONS\n• Cities & Dates',
          };
        }
        return el;
      }

      case 'index': {
        if (el.role === 'title') {
          return {
            ...el,
            content: el.content.trim() || el.placeholder || 'Index',
            placeholder: el.placeholder || 'Index',
          };
        }
        return {
          ...el,
          content: '',
          placeholder: el.placeholder || 'Add locations, subjects, or dates…',
        };
      }

      case 'misc': {
        return {
          ...el,
          content: '',
          placeholder:
            el.placeholder ||
            (el.role === 'title'
              ? 'Field Notes'
              : 'Write a journal entry, reflection, or letter…'),
        };
      }

      case 'body':
      default: {
        return {
          ...el,
          content: el.role === 'caption' ? '' : el.content,
          placeholder:
            el.placeholder ||
            (el.role === 'caption' ? 'Write a caption for this photograph…' : 'Write text…'),
        };
      }
    }
  });
}

function buildPhotoBoxFromRect(
  rect: RectInches,
  design: TemplateDesignSpec | undefined,
  theme: BookTheme,
  linkedCaptionId?: string
): PhotoBoxElement {
  const ps = design?.photoStyle;
  return {
    id: nextId('ph'),
    type: 'photo',
    rect: roundRect(rect),
    photoId: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    rotation: 0,
    borderWidthIn: ps?.borderWidthIn ?? 0,
    borderColor: resolveBorderColor(ps, theme),
    cornerRadiusIn: ps?.cornerRadiusIn,
    shadow: ps?.shadow,
    linkedCaptionId,
  };
}

function buildLinkedCaption(
  cap: TemplateCaptionSlotSpec,
  photoBoxId: string,
  captionId: string,
  trimWidthIn: number,
  trimHeightIn: number,
  theme: BookTheme
): TextBoxElement {
  return {
    id: captionId,
    type: 'text',
    rect: roundRect({
      x: cap.x * trimWidthIn,
      y: cap.y * trimHeightIn,
      width: cap.width * trimWidthIn,
      height: cap.height * trimHeightIn,
    }),
    content: '',
    placeholder: cap.placeholder ?? 'Write a caption for this photograph…',
    fontFamily: theme.captionFont,
    fontSizePt: theme.captionFont === 'Caveat' ? 14 : 9.5,
    bold: false,
    italic: theme.captionFont !== 'Caveat',
    underline: false,
    align: cap.align ?? 'left',
    color: theme.textMuted,
    linkedPhotoBoxId: photoBoxId,
    role: 'caption',
  };
}

/**
 * Instantiates a Single-Page JSON template definition into physical-inch elements
 * and optional removable page flourishes.
 * - Page flourishes ALWAYS mirror when side === 'left'.
 * - Elements mirror when side === 'left' && mirrorElements === true.
 */
export function instantiatePageTemplate(
  tpl: TemplateDefinition,
  trimWidthIn: number,
  trimHeightIn: number,
  theme: BookTheme,
  side: PageSide = 'right',
  mirrorElements = true
): { elements: PageElement[]; pageFlourishes?: PageMarginSlots } {
  const rawElements: PageElement[] = [];

  for (const slot of tpl.photoSlots) {
    const rect: RectInches = {
      x: slot.x * trimWidthIn,
      y: slot.y * trimHeightIn,
      width: slot.width * trimWidthIn,
      height: slot.height * trimHeightIn,
    };
    const captionId = slot.caption ? nextId('cap') : undefined;
    const photoBox = buildPhotoBoxFromRect(rect, tpl.design, theme, captionId);
    rawElements.push(photoBox);
    if (slot.caption && captionId) {
      rawElements.push(
        buildLinkedCaption(
          slot.caption,
          photoBox.id,
          captionId,
          trimWidthIn,
          trimHeightIn,
          theme
        )
      );
    }
  }

  for (const tSlot of tpl.textSlots) {
    rawElements.push(buildTextElement(tSlot, trimWidthIn, trimHeightIn, theme, tpl.sections));
  }

  const elements =
    side === 'left' && mirrorElements
      ? mirrorPageElements(rawElements, trimWidthIn)
      : rawElements;

  const baseFlourishes = tpl.design?.pageFlourishes;
  const pageFlourishes = baseFlourishes
    ? side === 'left'
      ? mirrorMarginSlots(baseFlourishes)
      : JSON.parse(JSON.stringify(baseFlourishes))
    : undefined;

  return { elements, pageFlourishes };
}

/**
 * Instantiates a 2-Page Spread JSON template definition into:
 * - leftElements (photo boxes strictly on 0..1 + left-assigned text boxes)
 * - rightElements (photo boxes strictly on 1..2 + right-assigned text boxes)
 * - spannedPhotos (photo boxes crossing x = 1.0)
 * - optional removable page flourishes (mirrored for Left page automatically)
 */
export function instantiateSpreadTemplate(
  tpl: TemplateDefinition,
  leftPageId: string,
  rightPageId: string,
  trimWidthIn: number,
  trimHeightIn: number,
  theme: BookTheme
): {
  leftElements: PageElement[];
  rightElements: PageElement[];
  spannedPhotos: SpannedPhotoElement[];
  leftFlourishes?: PageMarginSlots;
  rightFlourishes?: PageMarginSlots;
} {
  const leftElements: PageElement[] = [];
  const rightElements: PageElement[] = [];
  const spannedPhotos: SpannedPhotoElement[] = [];
  const ps = tpl.design?.photoStyle;

  for (const slot of tpl.photoSlots) {
    const rightEdge = slot.x + slot.width;
    const isLeftOnly = rightEdge <= 1.005;
    const isRightOnly = slot.x >= 0.995;

    if (isLeftOnly) {
      const captionId = slot.caption ? nextId('cap') : undefined;
      const photoBox = buildPhotoBoxFromRect(
        {
          x: slot.x * trimWidthIn,
          y: slot.y * trimHeightIn,
          width: slot.width * trimWidthIn,
          height: slot.height * trimHeightIn,
        },
        tpl.design,
        theme,
        captionId
      );
      leftElements.push(photoBox);
      if (slot.caption && captionId) {
        leftElements.push(
          buildLinkedCaption(
            slot.caption,
            photoBox.id,
            captionId,
            trimWidthIn,
            trimHeightIn,
            theme
          )
        );
      }
    } else if (isRightOnly) {
      const captionId = slot.caption ? nextId('cap') : undefined;
      const photoBox = buildPhotoBoxFromRect(
        {
          x: (slot.x - 1) * trimWidthIn,
          y: slot.y * trimHeightIn,
          width: slot.width * trimWidthIn,
          height: slot.height * trimHeightIn,
        },
        tpl.design,
        theme,
        captionId
      );
      rightElements.push(photoBox);
      if (slot.caption && captionId) {
        rightElements.push(
          buildLinkedCaption(
            slot.caption,
            photoBox.id,
            captionId,
            trimWidthIn,
            trimHeightIn,
            theme
          )
        );
      }
    } else {
      const span: SpannedPhotoElement = {
        id: nextId('span'),
        type: 'spanned-photo',
        leftPageId,
        rightPageId,
        rect: roundRect({
          x: slot.x * trimWidthIn,
          y: slot.y * trimHeightIn,
          width: slot.width * trimWidthIn,
          height: slot.height * trimHeightIn,
        }),
        photoId: null,
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: ps?.borderWidthIn ?? 0,
        borderColor: resolveBorderColor(ps, theme),
        cornerRadiusIn: ps?.cornerRadiusIn,
        shadow: ps?.shadow,
      };
      spannedPhotos.push(span);
    }
  }

  for (const tSlot of tpl.textSlots) {
    const el = buildTextElement(tSlot, trimWidthIn, trimHeightIn, theme, tpl.sections);
    if (tSlot.page === 'left') {
      leftElements.push(el);
    } else {
      rightElements.push(el);
    }
  }

  const baseFlourishes = tpl.design?.pageFlourishes;
  const leftFlourishes = baseFlourishes ? mirrorMarginSlots(baseFlourishes) : undefined;
  const rightFlourishes = baseFlourishes
    ? JSON.parse(JSON.stringify(baseFlourishes))
    : undefined;

  return {
    leftElements,
    rightElements,
    spannedPhotos,
    leftFlourishes,
    rightFlourishes,
  };
}

export interface TemplateFilterOptions {
  section: TemplateSectionId;
  scope: TemplateScope;
  photoCount: 'all' | '0' | '1' | '2' | '3' | '4' | '5+';
  captionMode: 'any' | 'with' | 'without';
  styleId: 'all' | TemplateStyleId;
}

export function filterTemplates(opts: TemplateFilterOptions): TemplateDefinition[] {
  return getAllTemplateDefinitions().filter((tpl) => {
    if (tpl.scope !== opts.scope) return false;
    if (!tpl.sections.includes(opts.section)) return false;

    if (opts.styleId !== 'all' && tpl.style !== opts.styleId) return false;

    if (opts.photoCount !== 'all') {
      if (opts.photoCount === '5+') {
        if (tpl.photoCount < 5) return false;
      } else if (tpl.photoCount !== Number(opts.photoCount)) {
        return false;
      }
    }

    if (opts.captionMode === 'with' && !tpl.hasCaptions) return false;
    if (opts.captionMode === 'without' && tpl.hasCaptions) return false;

    return true;
  });
}

/**
 * Applies a Single-Page JSON template to a page while preserving existing placed photos
 * (including overflow photos stashed from earlier higher-count templates) and captions/titles.
 * - Basic style templates (`style === 'basic'`) remove element designs (borders, corner radius, shadows).
 * - Styled templates (e.g. Modern) apply their removable design properties cleanly.
 */
export function applyPageTemplateDefinition(
  page: BookPage,
  tpl: TemplateDefinition,
  trimWidthIn: number,
  trimHeightIn: number,
  theme: BookTheme,
  side: PageSide,
  mirrorElements: boolean,
  options?: { preserveTitle?: boolean }
): BookPage {
  const preserveTitle = options?.preserveTitle !== false;
  const existingCaptionsByPhotoBoxId = new Map<string, string>();
  for (const el of page.elements) {
    if (el.type === 'text' && el.linkedPhotoBoxId && el.content.trim()) {
      existingCaptionsByPhotoBoxId.set(el.linkedPhotoBoxId, el.content);
    }
  }
  const existingTitle = page.elements.find(
    (el): el is TextBoxElement => el.type === 'text' && el.role === 'title'
  );

  const livePlaced: StashedPhotoItem[] = page.elements
    .filter((el): el is PhotoBoxElement => el.type === 'photo' && el.photoId !== null)
    .map((el) => ({
      photoId: el.photoId!,
      zoom: el.zoom,
      panX: el.panX,
      panY: el.panY,
      rotation: el.rotation,
      borderWidthIn: el.borderWidthIn,
      borderColor: el.borderColor,
      cornerRadiusIn: el.cornerRadiusIn,
      shadow: el.shadow,
      caption: existingCaptionsByPhotoBoxId.get(el.id),
    }));

  // Combine currently placed photos with any overflow photos stashed from prior templates
  const photoPool: StashedPhotoItem[] = [...livePlaced, ...(page.stashedPhotos ?? [])];

  const { elements: nextElements, pageFlourishes } = instantiatePageTemplate(
    tpl,
    trimWidthIn,
    trimHeightIn,
    theme,
    side,
    mirrorElements
  );

  const isBasicStyle = tpl.style === 'basic';
  const hasStyleDesign = Boolean(tpl.design?.photoStyle);
  let photoIdx = 0;
  const placedCaptionText = new Map<string, string>();

  const hydrated = nextElements.map((el) => {
    if (el.type === 'photo' && photoIdx < photoPool.length) {
      const prev = photoPool[photoIdx++];
      if (el.linkedCaptionId && prev.caption) {
        placedCaptionText.set(el.linkedCaptionId, prev.caption);
      }
      const styleProps = isBasicStyle
        ? {
            borderWidthIn: 0,
            borderColor: theme.borderDefault,
            cornerRadiusIn: 0,
            shadow: 'none' as PhotoShadowStyle,
          }
        : hasStyleDesign
        ? {}
        : {
            borderWidthIn: prev.borderWidthIn,
            borderColor: prev.borderColor,
            cornerRadiusIn: prev.cornerRadiusIn,
            shadow: prev.shadow,
          };
      return {
        ...el,
        photoId: prev.photoId,
        zoom: prev.zoom,
        panX: prev.panX,
        panY: prev.panY,
        rotation: prev.rotation,
        ...styleProps,
      };
    }
    if (el.type === 'photo' && isBasicStyle) {
      return {
        ...el,
        borderWidthIn: 0,
        borderColor: theme.borderDefault,
        cornerRadiusIn: 0,
        shadow: 'none' as PhotoShadowStyle,
      };
    }
    if (
      preserveTitle &&
      el.type === 'text' &&
      el.role === 'title' &&
      existingTitle &&
      existingTitle.content.trim().length > 0
    ) {
      return { ...el, content: existingTitle.content };
    }
    return el;
  });

  const remainingStashed = photoPool.slice(photoIdx);

  const finalElements = hydrated.map((el) =>
    el.type === 'text' && placedCaptionText.has(el.id)
      ? { ...el, content: placedCaptionText.get(el.id)! }
      : el
  );

  return {
    ...page,
    templateId: tpl.id,
    elements: finalElements,
    stashedPhotos: remainingStashed.length > 0 ? remainingStashed : undefined,
    marginSlots: pageFlourishes
      ? { ...(page.marginSlots ?? {}), ...pageFlourishes }
      : page.marginSlots,
  };
}

/**
 * Applies a 2-Page Spread JSON template across (leftPage, rightPage), collecting all
 * existing placed photos from leftPage, spannedPhotos on that spread, and rightPage
 * in natural left-to-right reading order and flowing them into the new spread frames.
 */
export function applySpreadTemplateDefinition(
  book: BookProject,
  leftPageId: string,
  rightPageId: string,
  tpl: TemplateDefinition,
  trimWidthIn: number,
  trimHeightIn: number,
  theme: BookTheme
): BookProject {
  const leftPage = book.pages.find((p) => p.id === leftPageId);
  const rightPage = book.pages.find((p) => p.id === rightPageId);
  if (!leftPage || !rightPage) return book;

  interface CarriedPhoto {
    spreadX: number;
    y: number;
    photoId: string;
    zoom: number;
    panX: number;
    panY: number;
    rotation: PhotoBoxElement['rotation'];
    borderWidthIn: number;
    borderColor: string;
    cornerRadiusIn?: number;
    shadow?: PhotoShadowStyle;
    caption?: string;
  }

  const captionLookup = new Map<string, string>();
  for (const el of [...leftPage.elements, ...rightPage.elements]) {
    if (el.type === 'text' && el.linkedPhotoBoxId && el.content.trim()) {
      captionLookup.set(el.linkedPhotoBoxId, el.content);
    }
  }

  const carried: CarriedPhoto[] = [];
  for (const el of leftPage.elements) {
    if (el.type === 'photo' && el.photoId) {
      carried.push({
        spreadX: el.rect.x,
        y: el.rect.y,
        photoId: el.photoId,
        zoom: el.zoom,
        panX: el.panX,
        panY: el.panY,
        rotation: el.rotation,
        borderWidthIn: el.borderWidthIn,
        borderColor: el.borderColor,
        cornerRadiusIn: el.cornerRadiusIn,
        shadow: el.shadow,
        caption: captionLookup.get(el.id),
      });
    }
  }
  for (const sp of book.spannedPhotos) {
    if (sp.leftPageId === leftPageId && sp.rightPageId === rightPageId && sp.photoId) {
      carried.push({
        spreadX: sp.rect.x,
        y: sp.rect.y,
        photoId: sp.photoId,
        zoom: sp.zoom,
        panX: sp.panX,
        panY: sp.panY,
        rotation: sp.rotation,
        borderWidthIn: sp.borderWidthIn,
        borderColor: sp.borderColor,
        cornerRadiusIn: sp.cornerRadiusIn,
        shadow: sp.shadow,
      });
    }
  }
  for (const el of rightPage.elements) {
    if (el.type === 'photo' && el.photoId) {
      carried.push({
        spreadX: el.rect.x + trimWidthIn,
        y: el.rect.y,
        photoId: el.photoId,
        zoom: el.zoom,
        panX: el.panX,
        panY: el.panY,
        rotation: el.rotation,
        borderWidthIn: el.borderWidthIn,
        borderColor: el.borderColor,
        cornerRadiusIn: el.cornerRadiusIn,
        shadow: el.shadow,
        caption: captionLookup.get(el.id),
      });
    }
  }

  // Natural reading order: left-to-right across the spread, then top-to-bottom
  carried.sort((a, b) => {
    const colDiff = Math.round(a.spreadX * 2) - Math.round(b.spreadX * 2);
    return colDiff !== 0 ? colDiff : a.y - b.y;
  });

  // Append overflow photos stashed from earlier higher-count templates on this spread
  const photoPool: StashedPhotoItem[] = [
    ...carried.map(({ spreadX: _sx, y: _y, ...item }) => item),
    ...(leftPage.stashedPhotos ?? []),
    ...(rightPage.stashedPhotos ?? []),
  ];

  const {
    leftElements,
    rightElements,
    spannedPhotos: newSpanned,
    leftFlourishes,
    rightFlourishes,
  } = instantiateSpreadTemplate(tpl, leftPageId, rightPageId, trimWidthIn, trimHeightIn, theme);

  // Build unified visual reading order across all newly instantiated photo boxes
  type TargetSlot =
    | { kind: 'left'; index: number; spreadX: number; y: number }
    | { kind: 'spanned'; index: number; spreadX: number; y: number }
    | { kind: 'right'; index: number; spreadX: number; y: number };

  const targets: TargetSlot[] = [];
  leftElements.forEach((el, idx) => {
    if (el.type === 'photo') {
      targets.push({ kind: 'left', index: idx, spreadX: el.rect.x, y: el.rect.y });
    }
  });
  newSpanned.forEach((sp, idx) => {
    targets.push({ kind: 'spanned', index: idx, spreadX: sp.rect.x, y: sp.rect.y });
  });
  rightElements.forEach((el, idx) => {
    if (el.type === 'photo') {
      targets.push({
        kind: 'right',
        index: idx,
        spreadX: el.rect.x + trimWidthIn,
        y: el.rect.y,
      });
    }
  });

  targets.sort((a, b) => {
    const colDiff = Math.round(a.spreadX * 2) - Math.round(b.spreadX * 2);
    return colDiff !== 0 ? colDiff : a.y - b.y;
  });

  const isBasicStyle = tpl.style === 'basic';
  const hasStyleDesign = Boolean(tpl.design?.photoStyle);
  const captionTextById = new Map<string, string>();
  let usedCount = 0;

  targets.forEach((slot, i) => {
    const src = photoPool[i];
    const basicReset = isBasicStyle
      ? {
          borderWidthIn: 0,
          borderColor: theme.borderDefault,
          cornerRadiusIn: 0,
          shadow: 'none' as PhotoShadowStyle,
        }
      : null;

    if (!src) {
      if (basicReset) {
        if (slot.kind === 'left') {
          leftElements[slot.index] = {
            ...(leftElements[slot.index] as PhotoBoxElement),
            ...basicReset,
          };
        } else if (slot.kind === 'right') {
          rightElements[slot.index] = {
            ...(rightElements[slot.index] as PhotoBoxElement),
            ...basicReset,
          };
        } else {
          newSpanned[slot.index] = {
            ...newSpanned[slot.index],
            ...basicReset,
          };
        }
      }
      return;
    }

    usedCount = i + 1;
    const styleCarry = basicReset
      ? basicReset
      : hasStyleDesign
      ? {}
      : {
          borderWidthIn: src.borderWidthIn,
          borderColor: src.borderColor,
          cornerRadiusIn: src.cornerRadiusIn,
          shadow: src.shadow,
        };

    if (slot.kind === 'left') {
      const box = leftElements[slot.index] as PhotoBoxElement;
      leftElements[slot.index] = {
        ...box,
        photoId: src.photoId,
        zoom: src.zoom,
        panX: src.panX,
        panY: src.panY,
        rotation: src.rotation,
        ...styleCarry,
      };
      if (box.linkedCaptionId && src.caption) {
        captionTextById.set(box.linkedCaptionId, src.caption);
      }
    } else if (slot.kind === 'right') {
      const box = rightElements[slot.index] as PhotoBoxElement;
      rightElements[slot.index] = {
        ...box,
        photoId: src.photoId,
        zoom: src.zoom,
        panX: src.panX,
        panY: src.panY,
        rotation: src.rotation,
        ...styleCarry,
      };
      if (box.linkedCaptionId && src.caption) {
        captionTextById.set(box.linkedCaptionId, src.caption);
      }
    } else {
      const sp = newSpanned[slot.index];
      newSpanned[slot.index] = {
        ...sp,
        photoId: src.photoId,
        zoom: src.zoom,
        panX: src.panX,
        panY: src.panY,
        rotation: src.rotation,
        ...styleCarry,
      };
    }
  });

  const remainingStashed = photoPool.slice(usedCount);

  const hydrateCaptions = (els: PageElement[]) =>
    els.map((el) =>
      el.type === 'text' && captionTextById.has(el.id)
        ? { ...el, content: captionTextById.get(el.id)! }
        : el
    );

  const otherSpanned = book.spannedPhotos.filter(
    (sp) => !(sp.leftPageId === leftPageId && sp.rightPageId === rightPageId)
  );

  return {
    ...book,
    pages: book.pages.map((p) => {
      if (p.id === leftPageId) {
        return {
          ...p,
          templateId: tpl.id,
          elements: hydrateCaptions(leftElements),
          stashedPhotos: remainingStashed.length > 0 ? remainingStashed : undefined,
          marginSlots: leftFlourishes
            ? { ...(p.marginSlots ?? {}), ...leftFlourishes }
            : p.marginSlots,
        };
      }
      if (p.id === rightPageId) {
        return {
          ...p,
          templateId: tpl.id,
          elements: hydrateCaptions(rightElements),
          stashedPhotos: undefined,
          marginSlots: rightFlourishes
            ? { ...(p.marginSlots ?? {}), ...rightFlourishes }
            : p.marginSlots,
        };
      }
      return p;
    }),
    spannedPhotos: [...otherSpanned, ...newSpanned],
  };
}

/**
 * Adapter that exposes all single-page JSON definitions as PageTemplate objects
 * for existing helpers (e.g., AutoFill, CreationWizard, Demo Books).
 */
export function getSinglePageTemplatesAdapter(): PageTemplate[] {
  return getAllTemplateDefinitions()
    .filter((t) => t.scope === 'page')
    .map((tpl) => ({
      id: tpl.id,
      name: tpl.name,
      scope: tpl.scope,
      style: tpl.style,
      sections: tpl.sections,
      photoCount: tpl.photoCount,
      hasCaptions: tpl.hasCaptions,
      buildElements: (trimWidthIn: number, trimHeightIn: number, theme: BookTheme) =>
        instantiatePageTemplate(tpl, trimWidthIn, trimHeightIn, theme, 'right', false).elements,
    }));
}
