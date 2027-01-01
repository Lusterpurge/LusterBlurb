import fs from 'node:fs/promises';
import path from 'node:path';
import {
  PDFDocument,
  PDFFont,
  PDFOperator,
  PDFPage,
  StandardFonts,
  appendBezierCurve,
  clip,
  closePath,
  degrees,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setLineWidth,
  setStrokingColor,
  stroke,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import sharp from 'sharp';
import { EXPORTS_DIR, FONTS_DIR, PHOTOS_DIR } from './projectStore';
import { isPathInsideDir, normalizeRelativeMediaPath } from './bookIndex';
import { writeFileAtomic } from './saveQueue';
import {
  getBundledFontsSearchDirs,
  isBundledAssetUrl,
  resolveBundledAssetDiskPath,
} from './bundledAssets';

sharp.cache(false);

const PT_PER_IN = 72;
const EXPORT_DPI = 300;
const MAX_IMAGE_EDGE_PX = 3600;
const BEZIER_KAPPA = 0.552284749831;

interface RectIn {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PdfPhotoAsset {
  id: string;
  filename?: string;
  src?: string;
  quarantinedFile?: string;
  widthPx: number;
  heightPx: number;
}

interface PdfPageElement {
  id: string;
  type: 'photo' | 'text';
  rect: RectIn;
  // Photo fields
  photoId?: string | null;
  zoom?: number;
  panX?: number;
  panY?: number;
  rotation?: number;
  borderWidthIn?: number;
  borderColor?: string;
  cornerRadiusIn?: number;
  shadow?: 'none' | 'soft' | 'lifted';
  // Text fields
  content?: string;
  fontFamily?: string;
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  backgroundColor?: string;
  backgroundOpacity?: number;
  paddingIn?: number;
  role?: string;
}

interface PdfMarginSlot {
  kind: 'none' | 'page-number' | 'text' | 'flourish';
  text?: string;
  flourishId?: string;
  color?: string;
  fontSizePt?: number;
  visibilityMode?: 'always' | 'hide-if-photo-covers';
}

interface PdfBookPage {
  id: string;
  section: string;
  background?: {
    mode?: string;
    color?: string;
    photoId?: string | null;
    photoOpacity?: number;
  };
  pageNumber?: {
    visible?: boolean;
    pinOnTop?: boolean;
  };
  strips?: {
    headerEnabled?: boolean;
    headerText?: string;
    footerEnabled?: boolean;
    footerText?: string;
    siderEnabled?: boolean;
    siderText?: string;
  };
  marginSlots?: Record<string, PdfMarginSlot | undefined>;
  elements: PdfPageElement[];
}

interface PdfSpannedPhoto {
  id: string;
  leftPageId: string;
  rightPageId: string;
  rect: RectIn;
  photoId: string | null;
  zoom?: number;
  panX?: number;
  panY?: number;
  rotation?: number;
  borderWidthIn?: number;
  borderColor?: string;
  cornerRadiusIn?: number;
}

export interface PdfExportProject {
  id: string;
  title: string;
  subtitle?: string;
  author?: string;
  formatId: string;
  coverType: string;
  paperType: string;
  themeId?: string;
  themeSelection?: {
    fontPackId?: string;
    colorPaletteId?: string;
    customFonts?: {
      headingFont?: string;
      bodyFont?: string;
      captionFont?: string;
    };
  };
  defaultMarginSlots?: Record<string, PdfMarginSlot | undefined>;
  photos: PdfPhotoAsset[];
  cover: {
    coverMode?: 'studio' | 'manual';
    studio?: {
      photoId?: string | null;
      backPhotoId?: string | null;
      spineOverride?: string;
      spineAllCaps?: boolean;
      backBlurbOverride?: string;
      frontFlapOverride?: string;
      backFlapOverride?: string;
      headlineFontOverride?: string | null;
    };
    frontPhotoId?: string | null;
    backPhotoId?: string | null;
    backBlurb?: string;
    frontFlapText?: string;
    backFlapText?: string;
    spineText?: string;
    spineAllCaps?: boolean;
    backgroundColor?: string;
    textColor?: string;
  };
  coverOverride?: {
    enabled?: boolean;
    spineWidthIn?: number;
    totalCoverWidthIn?: number;
    totalCoverHeightIn?: number;
    flapWidthIn?: number;
  };
  pages: PdfBookPage[];
  spannedPhotos?: PdfSpannedPhoto[];
}

export interface PdfExportProgress {
  stage: 'preparing' | 'interior' | 'saving-interior' | 'cover' | 'saving-cover' | 'done';
  current: number;
  total: number;
  message: string;
}

export interface PdfExportOptions {
  onProgress?: (progress: PdfExportProgress) => void;
}

export interface BlurbPdfExportResult {
  interiorPdfPath: string;
  coverPdfPath: string;
  interiorFilename: string;
  coverFilename: string;
  interiorSpec: string;
  coverSpec: string;
  interiorBytes: number;
  coverBytes: number;
  pageCount: number;
  exportedAt: string;
}

const FORMAT_SPECS: Record<string, { label: string; w: number; h: number; bleed: number; safe: number }> = {
  '5x5': { label: 'Mini Square 5×5"', w: 5, h: 5, bleed: 0.125, safe: 0.25 },
  '7x7': { label: 'Small Square 7×7"', w: 7, h: 7, bleed: 0.125, safe: 0.375 },
  '8x10': { label: 'Standard Portrait 8×10"', w: 8, h: 10, bleed: 0.125, safe: 0.375 },
  '10x8': { label: 'Standard Landscape 10×8"', w: 10, h: 8, bleed: 0.125, safe: 0.375 },
  '12x12': { label: 'Large Square 12×12"', w: 12, h: 12, bleed: 0.125, safe: 0.375 },
  '13x11': { label: 'Large Landscape 13×11"', w: 13, h: 11, bleed: 0.125, safe: 0.375 },
};

const PAPER_CALIPER: Record<string, number> = {
  standard: 0.0044,
  'standard-matte': 0.0044,
  'premium-lustre': 0.0052,
  'premium-matte': 0.0054,
  'proline-uncoated': 0.0055,
  'proline-pearl': 0.0058,
  'layflat-matte': 0.0115,
  'mohawk-eggshell': 0.0056,
  'mohawk-pearl': 0.0058,
};

const THEME_DEFAULTS: Record<
  string,
  { pageBg: string; coverBg: string; coverText: string; textMuted: string; headingFont: string; bodyFont: string }
> = {
  'modern-gallery': {
    pageBg: '#FDFCFA',
    coverBg: '#1C1917',
    coverText: '#FAF9F6',
    textMuted: '#57534E',
    headingFont: 'Fraunces',
    bodyFont: 'Plus Jakarta Sans',
  },
  'warm-heirloom': {
    pageBg: '#FAF6F0',
    coverBg: '#3D2E25',
    coverText: '#FAF5EE',
    textMuted: '#6B5A4D',
    headingFont: 'Playfair Display',
    bodyFont: 'Lora',
  },
  'nordic-minimal': {
    pageBg: '#F8FAFC',
    coverBg: '#334155',
    coverText: '#F8FAFC',
    textMuted: '#64748B',
    headingFont: 'DM Sans',
    bodyFont: 'DM Sans',
  },
  'travel-journal': {
    pageBg: '#FBF8F1',
    coverBg: '#1E3A34',
    coverText: '#FBF8F1',
    textMuted: '#5E6056',
    headingFont: 'Fraunces',
    bodyFont: 'DM Sans',
  },
  'midnight-studio': {
    pageBg: '#1C1917',
    coverBg: '#0C0A09',
    coverText: '#F5F5F4',
    textMuted: '#A8A29E',
    headingFont: 'Cormorant Garamond',
    bodyFont: 'Plus Jakarta Sans',
  },
};

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function parseHexColor(hex: string | undefined, fallback = '#292524') {
  const raw = (hex || fallback).trim().replace(/^#/, '');
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const num = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(num)) return rgb(0.16, 0.145, 0.14);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

/**
 * Replaces characters outside WinAnsi encoding for last-resort StandardFonts.
 */
function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '');
}

/**
 * Strips non-printable control chars while preserving Unicode typography for embedded TrueType fonts.
 */
function sanitizeForFont(text: string, isEmbeddedUnicode: boolean): string {
  if (!isEmbeddedUnicode) return sanitizeWinAnsi(text);
  return text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves a photo's full-resolution disk path, automatically copying built-in demo / sample pack
 * images into `<bookFolderPath>/photos/` if they haven't been materialized yet.
 */
async function resolvePhotoDiskPath(
  bookFolderPath: string,
  asset: PdfPhotoAsset
): Promise<string | null> {
  const candidates = [asset.quarantinedFile, asset.src];
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    if (raw.startsWith('luster-media://')) {
      try {
        const parsed = new URL(raw);
        const rel = parsed.searchParams.get('file');
        if (rel) {
          const resolved = path.resolve(bookFolderPath, rel);
          if (isPathInsideDir(bookFolderPath, resolved) && (await fileExists(resolved))) {
            return resolved;
          }
        }
      } catch {
        continue;
      }
    } else {
      const normalizedRel = normalizeRelativeMediaPath(raw);
      if (normalizedRel) {
        const resolved = path.resolve(bookFolderPath, normalizedRel);
        if (isPathInsideDir(bookFolderPath, resolved) && (await fileExists(resolved))) {
          return resolved;
        }
      } else if (isBundledAssetUrl(raw)) {
        // Built-in demo or sample-pack photo -> copy into <bookFolder>/photos/ so the book is self-contained
        const bundledDisk = await resolveBundledAssetDiskPath(raw);
        if (bundledDisk) {
          const photosDir = path.join(bookFolderPath, PHOTOS_DIR);
          await fs.mkdir(photosDir, { recursive: true });
          const safeName = path
            .basename(asset.filename || path.basename(bundledDisk))
            .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
          const destPath = path.join(photosDir, safeName);
          if (!(await fileExists(destPath))) {
            await fs.copyFile(bundledDisk, destPath).catch(() => {});
          }
          return (await fileExists(destPath)) ? destPath : bundledDisk;
        }
      } else if (path.isAbsolute(raw) && (await fileExists(raw))) {
        return raw;
      }
    }
  }
  return null;
}

function computeCoverDims(project: PdfExportProject) {
  const fmt = FORMAT_SPECS[project.formatId] ?? FORMAT_SPECS['10x8'];
  const caliper = PAPER_CALIPER[project.paperType] ?? 0.0055;
  const hasFlaps = project.coverType === 'hardcover-dust-jacket';
  const pageCount = Math.max(20, project.pages.length);
  const leaves = Math.ceil(pageCount / 2);
  const boardAllowance = project.coverType === 'softcover' ? 0.04 : 0.22;
  const computedSpine = Number(Math.max(0.25, leaves * caliper + boardAllowance).toFixed(3));
  const computedFlap = hasFlaps ? 3.25 : 0;

  const ov = project.coverOverride;
  const spineWidthIn = ov?.enabled && ov.spineWidthIn ? ov.spineWidthIn : computedSpine;
  const flapWidthIn = hasFlaps
    ? ov?.enabled && ov.flapWidthIn
      ? ov.flapWidthIn
      : computedFlap
    : 0;
  const heightIn =
    ov?.enabled && ov.totalCoverHeightIn
      ? ov.totalCoverHeightIn
      : Number((fmt.h + (project.coverType === 'softcover' ? 0 : 0.25)).toFixed(3));
  const totalWidthIn =
    ov?.enabled && ov.totalCoverWidthIn
      ? ov.totalCoverWidthIn
      : Number((flapWidthIn * 2 + fmt.w * 2 + spineWidthIn).toFixed(3));

  return {
    frontWidthIn: fmt.w,
    backWidthIn: fmt.w,
    spineWidthIn,
    flapWidthIn,
    heightIn,
    totalWidthIn,
    hasFlaps,
  };
}

function safeMeasureWidth(font: PDFFont, text: string, fontSizePt: number): number {
  try {
    return font.widthOfTextAtSize(text, fontSizePt);
  } catch {
    return font.widthOfTextAtSize(sanitizeWinAnsi(text), fontSizePt);
  }
}

function safeDrawText(
  page: PDFPage,
  text: string,
  options: Parameters<PDFPage['drawText']>[1]
): void {
  try {
    page.drawText(text, options);
  } catch {
    page.drawText(sanitizeWinAnsi(text), options);
  }
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  isUnicode: boolean,
  fontSizePt: number,
  maxWidthPt: number
): string[] {
  const paragraphs = sanitizeForFont(text, isUnicode).split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      const width = safeMeasureWidth(font, candidate, fontSizePt);
      if (width <= maxWidthPt || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

// ============================================================================
// EMBEDDED TRUETYPE FONT MANAGER (Blurb requires 100% embedded fonts)
// ============================================================================

interface ResolvedFont {
  font: PDFFont;
  isUnicode: boolean;
}

const BUNDLED_FONT_FILES: Record<string, { regular: string; bold?: string; italic?: string }> = {
  fraunces: { regular: 'Fraunces-Regular.ttf', bold: 'Fraunces-Bold.ttf' },
  'plus jakarta sans': {
    regular: 'PlusJakartaSans-Regular.ttf',
    bold: 'PlusJakartaSans-Bold.ttf',
    italic: 'PlusJakartaSans-Italic.ttf',
  },
  lora: { regular: 'Lora-Regular.ttf', bold: 'Lora-Bold.ttf', italic: 'Lora-Italic.ttf' },
  'playfair display': {
    regular: 'PlayfairDisplay-Regular.ttf',
    bold: 'PlayfairDisplay-Bold.ttf',
    italic: 'PlayfairDisplay-Italic.ttf',
  },
  'cormorant garamond': {
    regular: 'CormorantGaramond-Regular.ttf',
    bold: 'CormorantGaramond-Bold.ttf',
    italic: 'CormorantGaramond-Italic.ttf',
  },
  'dm sans': {
    regular: 'DMSans-Regular.ttf',
    bold: 'DMSans-Bold.ttf',
    italic: 'DMSans-Italic.ttf',
  },
  caveat: { regular: 'Caveat-Regular.ttf' },
  'jetbrains mono': { regular: 'JetBrainsMono-Regular.ttf' },
  'abril fatface': { regular: 'AbrilFatface-Regular.ttf' },
  antonio: { regular: 'Antonio-Bold.ttf', bold: 'Antonio-Bold.ttf' },
  'archivo black': { regular: 'ArchivoBlack-Regular.ttf', bold: 'ArchivoBlack-Regular.ttf' },
  'bebas neue': { regular: 'BebasNeue-Regular.ttf', bold: 'BebasNeue-Regular.ttf' },
  'bodoni moda': { regular: 'BodoniModa-Regular.ttf', bold: 'BodoniModa-Bold.ttf' },
  'bricolage grotesque': { regular: 'BricolageGrotesque-Bold.ttf', bold: 'BricolageGrotesque-Bold.ttf' },
  'libre baskerville': {
    regular: 'LibreBaskerville-Regular.ttf',
    bold: 'LibreBaskerville-Bold.ttf',
    italic: 'LibreBaskerville-Italic.ttf',
  },
  'shippori mincho': { regular: 'ShipporiMincho-Regular.ttf', bold: 'ShipporiMincho-Bold.ttf' },
  syne: { regular: 'Syne-Bold.ttf', bold: 'Syne-Bold.ttf' },
};

const SYSTEM_FALLBACK_PATHS = {
  sans: [
    'C:\\Windows\\Fonts\\arial.ttf',
    '/System/Library/Fonts/Supplemental/Arial.ttf',
    '/Library/Fonts/Arial.ttf',
  ],
  sansBold: [
    'C:\\Windows\\Fonts\\arialbd.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  ],
  sansItalic: [
    'C:\\Windows\\Fonts\\ariali.ttf',
    '/System/Library/Fonts/Supplemental/Arial Italic.ttf',
  ],
  serif: [
    'C:\\Windows\\Fonts\\georgia.ttf',
    'C:\\Windows\\Fonts\\times.ttf',
    '/System/Library/Fonts/Supplemental/Georgia.ttf',
  ],
  serifBold: [
    'C:\\Windows\\Fonts\\georgiab.ttf',
    'C:\\Windows\\Fonts\\timesbd.ttf',
    '/System/Library/Fonts/Supplemental/Georgia Bold.ttf',
  ],
  serifItalic: [
    'C:\\Windows\\Fonts\\georgiai.ttf',
    'C:\\Windows\\Fonts\\timesi.ttf',
    '/System/Library/Fonts/Supplemental/Georgia Italic.ttf',
  ],
  mono: [
    'C:\\Windows\\Fonts\\consola.ttf',
    'C:\\Windows\\Fonts\\cour.ttf',
    '/System/Library/Fonts/Supplemental/Courier New.ttf',
  ],
};

class EmbeddedFontManager {
  private readonly cache = new Map<string, ResolvedFont>();
  private readonly customFontPaths = new Map<string, string>();
  private bundledFontsDir: string | null = null;
  private initialized = false;

  constructor(
    private readonly doc: PDFDocument,
    private readonly bookFolderPath: string
  ) {
    this.doc.registerFontkit(fontkit);
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    // Locate bundled OFL fonts directory
    for (const dir of getBundledFontsSearchDirs()) {
      if (await fileExists(path.join(dir, 'PlusJakartaSans-Regular.ttf'))) {
        this.bundledFontsDir = dir;
        break;
      }
    }

    // Index any user-imported custom fonts in `<bookFolder>/fonts/`
    try {
      const fontsDir = path.join(this.bookFolderPath, FONTS_DIR);
      const entries = await fs.readdir(fontsDir);
      for (const file of entries) {
        if (!/\.(ttf|otf)$/i.test(file)) continue;
        const cleanName = file.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().toLowerCase();
        this.customFontPaths.set(cleanName, path.join(fontsDir, file));
      }
    } catch {
      // No custom fonts directory
    }
  }

  private async embedFromDisk(filePath: string): Promise<ResolvedFont | null> {
    const cacheKey = `file:${filePath}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;
    try {
      const bytes = await fs.readFile(filePath);
      const font = await this.doc.embedFont(bytes, { subset: true });
      const resolved: ResolvedFont = { font, isUnicode: true };
      this.cache.set(cacheKey, resolved);
      return resolved;
    } catch {
      return null;
    }
  }

  private async embedStandard(std: StandardFonts): Promise<ResolvedFont> {
    const cacheKey = `std:${std}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;
    const font = await this.doc.embedFont(std);
    const resolved: ResolvedFont = { font, isUnicode: false };
    this.cache.set(cacheKey, resolved);
    return resolved;
  }

  async getFont(
    family: string | undefined,
    bold = false,
    italic = false
  ): Promise<ResolvedFont> {
    await this.init();

    const rawKey = (family || '').toLowerCase().trim();
    // Strip CSS fallback stacks like "'Fraunces', Georgia, serif" -> "fraunces"
    const primaryFamily = rawKey.split(',')[0].replace(/['"]/g, '').trim();
    const lookupKey = `${primaryFamily}|${bold ? 1 : 0}|${italic ? 1 : 0}`;
    const cached = this.cache.get(lookupKey);
    if (cached) return cached;

    let resolved: ResolvedFont | null = null;

    // 1. Custom book font in `<bookFolder>/fonts/`
    const customPath = this.customFontPaths.get(primaryFamily);
    if (customPath) {
      resolved = await this.embedFromDisk(customPath);
    }

    // 2. Bundled BookSmith OFL TrueType fonts (`assets/fonts/`)
    if (!resolved && this.bundledFontsDir) {
      const entry = BUNDLED_FONT_FILES[primaryFamily];
      if (entry) {
        const chosenFile =
          (bold && entry.bold) || (italic && entry.italic) || entry.regular;
        resolved = await this.embedFromDisk(path.join(this.bundledFontsDir, chosenFile));
      }
    }

    // 3. Semantic category match to bundled OFL fonts
    if (!resolved && this.bundledFontsDir) {
      const isMono = primaryFamily.includes('mono') || primaryFamily.includes('courier');
      const isHandwriting = primaryFamily.includes('caveat') || primaryFamily.includes('script');
      const isSerif =
        primaryFamily.includes('serif') ||
        primaryFamily.includes('fraunces') ||
        primaryFamily.includes('garamond') ||
        primaryFamily.includes('playfair') ||
        primaryFamily.includes('merriweather') ||
        primaryFamily.includes('lora') ||
        primaryFamily.includes('times') ||
        primaryFamily.includes('baskerville') ||
        primaryFamily.includes('georgia') ||
        primaryFamily.includes('cormorant');

      const fallbackFamily = isMono
        ? 'jetbrains mono'
        : isHandwriting
          ? 'caveat'
          : isSerif
            ? 'lora'
            : 'plus jakarta sans';
      const entry = BUNDLED_FONT_FILES[fallbackFamily];
      if (entry) {
        const chosenFile =
          (bold && entry.bold) || (italic && entry.italic) || entry.regular;
        resolved = await this.embedFromDisk(path.join(this.bundledFontsDir, chosenFile));
      }
    }

    // 4. OS System TrueType fallback (still 100% embedded!)
    if (!resolved) {
      const isMono = primaryFamily.includes('mono') || primaryFamily.includes('courier');
      const isSerif =
        primaryFamily.includes('serif') ||
        primaryFamily.includes('fraunces') ||
        primaryFamily.includes('garamond') ||
        primaryFamily.includes('playfair') ||
        primaryFamily.includes('lora') ||
        primaryFamily.includes('times') ||
        primaryFamily.includes('georgia');
      const sysKey: keyof typeof SYSTEM_FALLBACK_PATHS = isMono
        ? 'mono'
        : isSerif
          ? bold
            ? 'serifBold'
            : italic
              ? 'serifItalic'
              : 'serif'
          : bold
            ? 'sansBold'
            : italic
              ? 'sansItalic'
              : 'sans';
      for (const sysPath of SYSTEM_FALLBACK_PATHS[sysKey]) {
        if (await fileExists(sysPath)) {
          resolved = await this.embedFromDisk(sysPath);
          if (resolved) break;
        }
      }
    }

    // 5. Last-resort StandardFont (only if no TTFs exist anywhere on the system)
    if (!resolved) {
      const isMono = primaryFamily.includes('mono') || primaryFamily.includes('courier');
      const isSerif =
        primaryFamily.includes('serif') ||
        primaryFamily.includes('fraunces') ||
        primaryFamily.includes('garamond') ||
        primaryFamily.includes('playfair') ||
        primaryFamily.includes('lora');
      const std = isMono
        ? StandardFonts.Courier
        : isSerif
          ? bold
            ? StandardFonts.TimesRomanBold
            : italic
              ? StandardFonts.TimesRomanItalic
              : StandardFonts.TimesRoman
          : bold && italic
            ? StandardFonts.HelveticaBoldOblique
            : bold
              ? StandardFonts.HelveticaBold
              : italic
                ? StandardFonts.HelveticaOblique
                : StandardFonts.Helvetica;
      resolved = await this.embedStandard(std);
    }

    this.cache.set(lookupKey, resolved);
    return resolved;
  }
}

// ============================================================================
// PDF VECTOR ROUNDED RECTANGLE OPERATORS (Zero-PNG, Infinite-DPI Corners)
// ============================================================================

function buildRoundedRectOperators(
  x: number,
  y: number,
  w: number,
  h: number,
  rRaw: number
): PDFOperator[] {
  const r = Math.max(0, Math.min(rRaw, w / 2, h / 2));
  const k = r * BEZIER_KAPPA;
  return [
    moveTo(x + r, y),
    lineTo(x + w - r, y),
    appendBezierCurve(x + w - r + k, y, x + w, y + r - k, x + w, y + r),
    lineTo(x + w, y + h - r),
    appendBezierCurve(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h),
    lineTo(x + r, y + h),
    appendBezierCurve(x + r - k, y + h, x, y + h - r + k, x, y + h - r),
    lineTo(x, y + r),
    appendBezierCurve(x, y + r - k, x + r - k, y, x + r, y),
    closePath(),
  ];
}

// ============================================================================
// FAST SINGLE-PASS 300 DPI sRGB JPEG RENDERER
// ============================================================================

/**
 * Renders a photo cropped, rotated, and resampled to exact 300 DPI sRGB JPEG in a single sharp pass.
 * Mirrors the renderer's computeVisiblePhotoGeometry so exported PDFs match the canvas 1:1.
 * Rounded corners are applied via PDF vector clipping paths instead of huge PNGs.
 */
async function renderPhotoToJpegBuffer(
  diskPath: string,
  targetWIn: number,
  targetHIn: number,
  zoom = 1,
  panX = 0,
  panY = 0,
  rotation = 0
): Promise<{
  buffer: Buffer;
  drawOffsetIn: { x: number; y: number; w: number; h: number };
} | null> {
  try {
    const rawMeta = await sharp(diskPath, { failOn: 'none' }).metadata();
    const rawW = rawMeta.width || 1;
    const rawH = rawMeta.height || 1;
    // EXIF orientations 5..8 rotate 90°/270°, swapping width and height after `.rotate()`
    const swapsAxes = Boolean(rawMeta.orientation && rawMeta.orientation >= 5 && rawMeta.orientation <= 8);
    let srcW = swapsAxes ? rawH : rawW;
    let srcH = swapsAxes ? rawW : rawH;

    const customRot = ((rotation || 0) % 360 + 360) % 360;

    // Target box in pixels at 300 DPI (clamped for memory safety)
    const scaleFactor = Math.min(
      1,
      MAX_IMAGE_EDGE_PX / Math.max(targetWIn * EXPORT_DPI, targetHIn * EXPORT_DPI, 1)
    );
    const dpi = EXPORT_DPI * scaleFactor;
    const boxWPx = Math.max(16, Math.round(targetWIn * dpi));
    const boxHPx = Math.max(16, Math.round(targetHIn * dpi));

    let preRotatedBuf: Buffer | null = null;
    if (customRot !== 0) {
      // Only materialize intermediate buffer when explicit user rotation is non-zero
      preRotatedBuf = await sharp(diskPath, { failOn: 'none' })
        .rotate()
        .rotate(customRot)
        .toColorspace('srgb')
        .toBuffer();
      const rotMeta = await sharp(preRotatedBuf, { failOn: 'none' }).metadata();
      srcW = rotMeta.width || srcW;
      srcH = rotMeta.height || srcH;
    }

    const safeZoom = Math.max(0.05, zoom);
    const coverScale = Math.max(boxWPx / srcW, boxHPx / srcH);
    const drawScale = coverScale * safeZoom;

    const scaledW = Math.max(1, Math.round(srcW * drawScale));
    const scaledH = Math.max(1, Math.round(srcH * drawScale));

    // Clamp pan so zoom >= 1 always fills the box edge-to-edge (matching canvas)
    let effPanX = Math.max(-100, Math.min(100, panX));
    let effPanY = Math.max(-100, Math.min(100, panY));
    if (safeZoom >= 1) {
      const maxPanX = Math.max(0, ((scaledW - boxWPx) / 2 / boxWPx) * 100);
      const maxPanY = Math.max(0, ((scaledH - boxHPx) / 2 / boxHPx) * 100);
      effPanX = Math.max(-maxPanX, Math.min(maxPanX, effPanX));
      effPanY = Math.max(-maxPanY, Math.min(maxPanY, effPanY));
    }

    const rawLeft = (boxWPx - scaledW) / 2 + (effPanX / 100) * boxWPx;
    const rawTop = (boxHPx - scaledH) / 2 + (effPanY / 100) * boxHPx;

    // Clamped visible intersection inside box
    const visLeft = Math.max(0, Math.min(boxWPx, Math.round(rawLeft)));
    const visTop = Math.max(0, Math.min(boxHPx, Math.round(rawTop)));
    const visRight = Math.max(0, Math.min(boxWPx, Math.round(rawLeft + scaledW)));
    const visBottom = Math.max(0, Math.min(boxHPx, Math.round(rawTop + scaledH)));
    const visW = Math.max(1, visRight - visLeft);
    const visH = Math.max(1, visBottom - visTop);

    // Map visible box intersection back to source pixel coordinates for single-pass extract -> resize
    const extractLeftScaled = Math.max(0, Math.min(scaledW - 1, Math.round(visLeft - rawLeft)));
    const extractTopScaled = Math.max(0, Math.min(scaledH - 1, Math.round(visTop - rawTop)));
    const extractWScaled = Math.max(1, Math.min(scaledW - extractLeftScaled, visW));
    const extractHScaled = Math.max(1, Math.min(scaledH - extractTopScaled, visH));

    const srcCropLeft = Math.max(0, Math.min(srcW - 1, Math.floor((extractLeftScaled / scaledW) * srcW)));
    const srcCropTop = Math.max(0, Math.min(srcH - 1, Math.floor((extractTopScaled / scaledH) * srcH)));
    const srcCropW = Math.max(1, Math.min(srcW - srcCropLeft, Math.ceil((extractWScaled / scaledW) * srcW)));
    const srcCropH = Math.max(1, Math.min(srcH - srcCropTop, Math.ceil((extractHScaled / scaledH) * srcH)));

    const pipeline = preRotatedBuf
      ? sharp(preRotatedBuf, { failOn: 'none' })
      : sharp(diskPath, { failOn: 'none' }).rotate();

    const buffer = await pipeline
      .extract({ left: srcCropLeft, top: srcCropTop, width: srcCropW, height: srcCropH })
      .resize(extractWScaled, extractHScaled, { fit: 'fill' })
      .toColorspace('srgb')
      .jpeg({ quality: 90 })
      .toBuffer();

    return {
      buffer,
      drawOffsetIn: {
        x: visLeft / dpi,
        y: visTop / dpi,
        w: extractWScaled / dpi,
        h: extractHScaled / dpi,
      },
    };
  } catch {
    return null;
  }
}

async function drawPhotoOnPage(
  doc: PDFDocument,
  pdfPage: PDFPage,
  diskPath: string,
  rectIn: RectIn,
  pageHeightIn: number,
  bleedIn: number,
  opts: {
    zoom?: number;
    panX?: number;
    panY?: number;
    rotation?: number;
    borderWidthIn?: number;
    borderColor?: string;
    cornerRadiusIn?: number;
    opacity?: number;
  }
): Promise<void> {
  const rendered = await renderPhotoToJpegBuffer(
    diskPath,
    rectIn.width,
    rectIn.height,
    opts.zoom ?? 1,
    opts.panX ?? 0,
    opts.panY ?? 0,
    opts.rotation ?? 0
  );
  if (!rendered) return;

  const img = await doc.embedJpg(rendered.buffer);

  const absXIn = bleedIn + rectIn.x + rendered.drawOffsetIn.x;
  const absTopIn = bleedIn + rectIn.y + rendered.drawOffsetIn.y;
  const wPt = rendered.drawOffsetIn.w * PT_PER_IN;
  const hPt = rendered.drawOffsetIn.h * PT_PER_IN;
  const xPt = absXIn * PT_PER_IN;
  // PDF origin is bottom-left
  const yPt = (pageHeightIn - absTopIn - rendered.drawOffsetIn.h) * PT_PER_IN;

  const rPt = (opts.cornerRadiusIn ?? 0) > 0.005
    ? Math.min((opts.cornerRadiusIn ?? 0) * PT_PER_IN, wPt / 2, hPt / 2)
    : 0;

  if (rPt > 0.25) {
    pdfPage.pushOperators(
      pushGraphicsState(),
      ...buildRoundedRectOperators(xPt, yPt, wPt, hPt, rPt),
      clip(),
      endPath()
    );
    pdfPage.drawImage(img, {
      x: xPt,
      y: yPt,
      width: wPt,
      height: hPt,
      ...(typeof opts.opacity === 'number' ? { opacity: opts.opacity } : {}),
    });
    pdfPage.pushOperators(popGraphicsState());
  } else {
    pdfPage.drawImage(img, {
      x: xPt,
      y: yPt,
      width: wPt,
      height: hPt,
      ...(typeof opts.opacity === 'number' ? { opacity: opts.opacity } : {}),
    });
  }

  if (opts.borderWidthIn && opts.borderWidthIn > 0) {
    const bwPt = opts.borderWidthIn * PT_PER_IN;
    const borderCol = parseHexColor(opts.borderColor, '#FFFFFF');
    if (rPt > 0.25) {
      // Stroke crisp concentric vector rounded border
      pdfPage.pushOperators(
        pushGraphicsState(),
        setLineWidth(bwPt),
        setStrokingColor(borderCol),
        ...buildRoundedRectOperators(xPt, yPt, wPt, hPt, rPt),
        stroke(),
        popGraphicsState()
      );
    } else {
      pdfPage.drawRectangle({
        x: xPt,
        y: yPt,
        width: wPt,
        height: hPt,
        borderColor: borderCol,
        borderWidth: bwPt,
      });
    }
  }
}

const BLEED_SNAP_TOLERANCE_IN = 0.03;

/**
 * Expands any photo edge that touches the page/spread trim boundary into Blurb's 0.125" bleed zone
 * so full-bleed photos and 2-page spans print edge-to-edge with zero white borders.
 */
function expandRectToBleed(
  rect: RectIn,
  boundsWIn: number,
  boundsHIn: number,
  bleedIn: number
): RectIn {
  let x = rect.x;
  let y = rect.y;
  let w = rect.width;
  let h = rect.height;

  if (x <= BLEED_SNAP_TOLERANCE_IN) {
    w += x + bleedIn;
    x = -bleedIn;
  }
  if (y <= BLEED_SNAP_TOLERANCE_IN) {
    h += y + bleedIn;
    y = -bleedIn;
  }
  if (rect.x + rect.width >= boundsWIn - BLEED_SNAP_TOLERANCE_IN) {
    w = boundsWIn + bleedIn - x;
  }
  if (rect.y + rect.height >= boundsHIn - BLEED_SNAP_TOLERANCE_IN) {
    h = boundsHIn + bleedIn - y;
  }
  return { x, y, width: w, height: h };
}

/**
 * Moves an existing exported PDF into `<exportsDir>/previous-exports/<name>_<timestamp>.pdf`
 * before writing a new export so previous exports are never silently overwritten.
 */
async function archiveExistingExport(exportsDir: string, targetPath: string): Promise<string | null> {
  if (!(await fileExists(targetPath))) return null;
  const prevDir = path.join(exportsDir, 'previous-exports');
  await fs.mkdir(prevDir, { recursive: true });

  const stat = await fs.stat(targetPath).catch(() => null);
  const d = stat ? stat.mtime : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp =
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-` +
    `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;

  const ext = path.extname(targetPath);
  const stem = path.basename(targetPath, ext);
  let archivePath = path.join(prevDir, `${stem}_${stamp}${ext}`);
  let suffix = 2;
  while (await fileExists(archivePath)) {
    archivePath = path.join(prevDir, `${stem}_${stamp}_${suffix}${ext}`);
    suffix += 1;
  }

  try {
    await fs.rename(targetPath, archivePath);
  } catch {
    await fs.copyFile(targetPath, archivePath);
    await fs.unlink(targetPath).catch(() => {});
  }
  return archivePath;
}

export async function exportBlurbPdfs(
  bookFolderPath: string,
  project: PdfExportProject,
  options: PdfExportOptions = {}
): Promise<BlurbPdfExportResult> {
  const emit = options.onProgress;
  const totalPages = project.pages.length;

  emit?.({
    stage: 'preparing',
    current: 0,
    total: totalPages,
    message: `Preparing "${project.title}" (${totalPages} pages)…`,
  });

  const fmt = FORMAT_SPECS[project.formatId] ?? FORMAT_SPECS['10x8'];
  const theme = THEME_DEFAULTS[project.themeId ?? 'modern-gallery'] ?? THEME_DEFAULTS['modern-gallery'];
  const headingFontName = project.themeSelection?.customFonts?.headingFont ?? theme.headingFont;
  const bodyFontName = project.themeSelection?.customFonts?.bodyFont ?? theme.bodyFont;
  const bleedIn = fmt.bleed;
  const interiorPageWIn = fmt.w + bleedIn * 2;
  const interiorPageHIn = fmt.h + bleedIn * 2;

  const photoMap = new Map(project.photos.map((p) => [p.id, p]));
  const slug =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'booksmith-book';

  const exportsDir = path.join(bookFolderPath, EXPORTS_DIR);
  await fs.mkdir(exportsDir, { recursive: true });

  // Cache resolved disk paths across pages so repeated photos don't hit fs.access repeatedly
  const resolvedPathCache = new Map<string, string | null>();
  const getPhotoDiskPath = async (photoId: string): Promise<string | null> => {
    if (resolvedPathCache.has(photoId)) return resolvedPathCache.get(photoId)!;
    const asset = photoMap.get(photoId);
    const resolved = asset ? await resolvePhotoDiskPath(bookFolderPath, asset) : null;
    resolvedPathCache.set(photoId, resolved);
    return resolved;
  };

  // =========================================================================
  // 1. INTERIOR PDF (Single Pages, Trim + Bleed, 300 DPI sRGB, Embedded TTF)
  // =========================================================================
  const interiorDoc = await PDFDocument.create();
  interiorDoc.setTitle(project.title);
  interiorDoc.setAuthor(project.author || 'BookSmith');
  interiorDoc.setCreator('BookSmith by LusterSoft');
  const interiorFonts = new EmbeddedFontManager(interiorDoc, bookFolderPath);
  await interiorFonts.init();

  for (let i = 0; i < totalPages; i++) {
    const bp = project.pages[i];
    const pageNum = i + 1;
    const isRight = pageNum % 2 === 1;

    emit?.({
      stage: 'interior',
      current: pageNum,
      total: totalPages,
      message: `Rendering interior page ${pageNum} of ${totalPages}…`,
    });

    const pdfPage = interiorDoc.addPage([
      interiorPageWIn * PT_PER_IN,
      interiorPageHIn * PT_PER_IN,
    ]);

    // Background color
    const bgHex =
      bp.background?.mode === 'solid' || bp.background?.mode === 'texture'
        ? bp.background.color || theme.pageBg
        : theme.pageBg;
    pdfPage.drawRectangle({
      x: 0,
      y: 0,
      width: interiorPageWIn * PT_PER_IN,
      height: interiorPageHIn * PT_PER_IN,
      color: parseHexColor(bgHex, '#FDFCFA'),
    });

    // Optional full-bleed background photo
    if (bp.background?.mode === 'photo' && bp.background.photoId) {
      const bgDisk = await getPhotoDiskPath(bp.background.photoId);
      if (bgDisk) {
        const buf = await sharp(bgDisk, { failOn: 'none' })
          .rotate()
          .toColorspace('srgb')
          .resize(
            Math.round(interiorPageWIn * Math.min(EXPORT_DPI, 220)),
            Math.round(interiorPageHIn * Math.min(EXPORT_DPI, 220)),
            { fit: 'cover' }
          )
          .jpeg({ quality: 86 })
          .toBuffer();
        const img = await interiorDoc.embedJpg(buf);
        pdfPage.drawImage(img, {
          x: 0,
          y: 0,
          width: interiorPageWIn * PT_PER_IN,
          height: interiorPageHIn * PT_PER_IN,
          opacity: bp.background.photoOpacity ?? 0.25,
        });
      }
    }

    // Elements (photos + text boxes)
    for (const el of bp.elements) {
      if (el.type === 'photo' && el.photoId) {
        const diskPath = await getPhotoDiskPath(el.photoId);
        if (diskPath) {
          const printRect = expandRectToBleed(el.rect, fmt.w, fmt.h, bleedIn);
          await drawPhotoOnPage(
            interiorDoc,
            pdfPage,
            diskPath,
            printRect,
            interiorPageHIn,
            bleedIn,
            {
              zoom: el.zoom,
              panX: el.panX,
              panY: el.panY,
              rotation: el.rotation,
              borderWidthIn: el.borderWidthIn,
              borderColor: el.borderColor,
              cornerRadiusIn: el.cornerRadiusIn,
            }
          );
        }
      } else if (el.type === 'text') {
        const boxXPt = (bleedIn + el.rect.x) * PT_PER_IN;
        const boxYPt = (interiorPageHIn - bleedIn - el.rect.y - el.rect.height) * PT_PER_IN;
        const boxWPt = el.rect.width * PT_PER_IN;
        const boxHPt = el.rect.height * PT_PER_IN;

        // Optional background fill
        if (el.backgroundColor && (el.backgroundOpacity ?? 0) > 0) {
          pdfPage.drawRectangle({
            x: boxXPt,
            y: boxYPt,
            width: boxWPt,
            height: boxHPt,
            color: parseHexColor(el.backgroundColor, '#FFFFFF'),
            opacity: el.backgroundOpacity,
          });
        }
        // Optional border
        if (el.borderWidthIn && el.borderWidthIn > 0) {
          pdfPage.drawRectangle({
            x: boxXPt,
            y: boxYPt,
            width: boxWPt,
            height: boxHPt,
            borderColor: parseHexColor(el.borderColor, '#D6D3D1'),
            borderWidth: el.borderWidthIn * PT_PER_IN,
          });
        }

        const text = (el.content ?? '').trim();
        if (!text) continue;
        const fontSizePt = el.fontSizePt ?? 11;
        const padPt = (el.paddingIn ?? 0.04) * PT_PER_IN;
        const { font, isUnicode } = await interiorFonts.getFont(
          el.fontFamily || bodyFontName,
          Boolean(el.bold),
          Boolean(el.italic)
        );
        const lines = wrapTextLines(
          text,
          font,
          isUnicode,
          fontSizePt,
          Math.max(20, boxWPt - padPt * 2)
        );
        const lineHeightPt = fontSizePt * 1.4;
        const color = parseHexColor(el.color, '#292524');

        let cursorY = boxYPt + boxHPt - padPt - fontSizePt;
        for (const line of lines) {
          if (cursorY < boxYPt - fontSizePt * 0.5) break;
          const lineW = safeMeasureWidth(font, line, fontSizePt);
          const x =
            el.align === 'center'
              ? boxXPt + (boxWPt - lineW) / 2
              : el.align === 'right'
                ? boxXPt + boxWPt - padPt - lineW
                : boxXPt + padPt;
          safeDrawText(pdfPage, line, { x, y: cursorY, size: fontSizePt, font, color });
          cursorY -= lineHeightPt;
        }
      }
    }

    // Spanned 2-page photos sliced cleanly at gutter
    for (const span of project.spannedPhotos ?? []) {
      if (!span.photoId) continue;
      const isLeftHalf = span.leftPageId === bp.id;
      const isRightHalf = span.rightPageId === bp.id;
      if (!isLeftHalf && !isRightHalf) continue;
      const diskPath = await getPhotoDiskPath(span.photoId);
      if (!diskPath) continue;

      const spreadWIn = fmt.w * 2;
      const spanPrintRect = expandRectToBleed(span.rect, spreadWIn, fmt.h, bleedIn);
      const renderedSpan = await renderPhotoToJpegBuffer(
        diskPath,
        spanPrintRect.width,
        spanPrintRect.height,
        span.zoom ?? 1,
        span.panX ?? 0,
        span.panY ?? 0,
        span.rotation ?? 0
      );
      if (!renderedSpan) continue;

      const spanMeta = await sharp(renderedSpan.buffer).metadata();
      const fullW = spanMeta.width || 1;
      const fullH = spanMeta.height || 1;

      // Determine how much of the spanned rect (including 0.125" bleed on outer/gutter edges) falls on this page
      const visAbsLeft = spanPrintRect.x + renderedSpan.drawOffsetIn.x;
      const visAbsTop = spanPrintRect.y + renderedSpan.drawOffsetIn.y;
      const visAbsW = renderedSpan.drawOffsetIn.w;
      const visAbsH = renderedSpan.drawOffsetIn.h;

      const pageStartIn = isLeftHalf ? -bleedIn : fmt.w - bleedIn;
      const pageEndIn = isLeftHalf ? fmt.w + bleedIn : spreadWIn + bleedIn;
      const sliceStartIn = Math.max(pageStartIn, visAbsLeft);
      const sliceEndIn = Math.min(pageEndIn, visAbsLeft + visAbsW);
      if (sliceEndIn <= sliceStartIn) continue;

      const fracStart = (sliceStartIn - visAbsLeft) / Math.max(0.001, visAbsW);
      const fracEnd = (sliceEndIn - visAbsLeft) / Math.max(0.001, visAbsW);
      const pxLeft = Math.max(0, Math.min(fullW - 1, Math.floor(fracStart * fullW)));
      const pxRight = Math.max(pxLeft + 1, Math.min(fullW, Math.ceil(fracEnd * fullW)));

      const cropped = await sharp(renderedSpan.buffer)
        .extract({
          left: pxLeft,
          top: 0,
          width: Math.max(1, pxRight - pxLeft),
          height: fullH,
        })
        .jpeg({ quality: 90 })
        .toBuffer();

      const img = await interiorDoc.embedJpg(cropped);
      // Offset relative to this page's trim origin (left page: 0, right page: fmt.w)
      const localTrimXIn = sliceStartIn - (isLeftHalf ? 0 : fmt.w);
      const sliceWIn = sliceEndIn - sliceStartIn;

      const drawXPt = (bleedIn + localTrimXIn) * PT_PER_IN;
      const drawYPt = (interiorPageHIn - bleedIn - visAbsTop - visAbsH) * PT_PER_IN;
      const drawWPt = sliceWIn * PT_PER_IN;
      const drawHPt = visAbsH * PT_PER_IN;

      pdfPage.drawImage(img, {
        x: drawXPt,
        y: drawYPt,
        width: drawWPt,
        height: drawHPt,
      });

      if (span.borderWidthIn && span.borderWidthIn > 0) {
        pdfPage.drawRectangle({
          x: drawXPt,
          y: drawYPt,
          width: drawWPt,
          height: drawHPt,
          borderColor: parseHexColor(span.borderColor, '#FFFFFF'),
          borderWidth: span.borderWidthIn * PT_PER_IN,
        });
      }
    }

    // Automatic page number
    if (bp.pageNumber?.visible) {
      const label = String(pageNum);
      const numSize = 9.5;
      const { font: numFont } = await interiorFonts.getFont('JetBrains Mono', false, false);
      const numW = safeMeasureWidth(numFont, label, numSize);
      const xPt = isRight
        ? (interiorPageWIn - bleedIn - fmt.safe * 0.72) * PT_PER_IN - numW
        : (bleedIn + fmt.safe * 0.72) * PT_PER_IN;
      const yPt = (bleedIn + fmt.safe * 0.42) * PT_PER_IN;
      safeDrawText(pdfPage, label, {
        x: xPt,
        y: yPt,
        size: numSize,
        font: numFont,
        color: parseHexColor(theme.textMuted),
      });
    }

    // 7-Position Margin Slots (Page Numbers & Running Text)
    const slots = bp.marginSlots ?? project.defaultMarginSlots;
    if (slots) {
      const mPt = (bleedIn + 0.22) * PT_PER_IN;
      const topY = (interiorPageHIn - bleedIn - 0.34) * PT_PER_IN;
      const botY = (bleedIn + 0.22) * PT_PER_IN;
      const { font: slotFont, isUnicode: slotUnicode } = await interiorFonts.getFont(
        bodyFontName,
        false,
        false
      );
      for (const [pos, cfg] of Object.entries(slots)) {
        if (!cfg || cfg.kind === 'none' || cfg.kind === 'flourish') continue;
        if (pos === 'outer-side') continue;
        const txt =
          cfg.kind === 'page-number'
            ? String(pageNum)
            : sanitizeForFont(cfg.text || project.title, slotUnicode);
        if (!txt) continue;
        const size = cfg.fontSizePt ?? 9;
        const color = parseHexColor(cfg.color ?? theme.textMuted);
        const w = safeMeasureWidth(slotFont, txt, size);
        let x = mPt;
        let y = botY;
        if (pos.startsWith('top')) y = topY;
        if (pos.endsWith('center')) x = (interiorPageWIn * PT_PER_IN - w) / 2;
        if (pos.endsWith('right')) x = interiorPageWIn * PT_PER_IN - mPt - w;
        safeDrawText(pdfPage, txt, { x, y, size, font: slotFont, color });
      }
    }

    // Yield to Electron main-thread event loop after every page so UI stays responsive
    await yieldToEventLoop();
  }

  emit?.({
    stage: 'saving-interior',
    current: totalPages,
    total: totalPages,
    message: 'Writing Interior PDF to disk…',
  });
  await yieldToEventLoop();

  const interiorBytes = await interiorDoc.save({ useObjectStreams: false });
  const interiorFilename = `${slug}_interior_${project.formatId}_${project.pages.length}pp.pdf`;
  const interiorPdfPath = path.join(exportsDir, interiorFilename);
  await archiveExistingExport(exportsDir, interiorPdfPath);
  await writeFileAtomic(interiorPdfPath, Buffer.from(interiorBytes));

  // =========================================================================
  // 2. WRAPAROUND COVER PDF (Single Page: Flaps + Back + Spine + Front)
  // =========================================================================
  emit?.({
    stage: 'cover',
    current: totalPages,
    total: totalPages,
    message: 'Rendering Wraparound Cover PDF…',
  });
  await yieldToEventLoop();

  const coverDims = computeCoverDims(project);
  const coverDoc = await PDFDocument.create();
  coverDoc.setTitle(`${project.title} — Cover`);
  coverDoc.setCreator('BookSmith by LusterSoft');
  const coverFonts = new EmbeddedFontManager(coverDoc, bookFolderPath);
  await coverFonts.init();

  const coverWPt = coverDims.totalWidthIn * PT_PER_IN;
  const coverHPt = coverDims.heightIn * PT_PER_IN;
  const coverPage = coverDoc.addPage([coverWPt, coverHPt]);

  const coverBg = parseHexColor(project.cover.backgroundColor, theme.coverBg);
  const coverText = parseHexColor(project.cover.textColor, theme.coverText);

  coverPage.drawRectangle({ x: 0, y: 0, width: coverWPt, height: coverHPt, color: coverBg });

  const backStartIn = coverDims.flapWidthIn;
  const spineStartIn = backStartIn + coverDims.backWidthIn;
  const frontStartIn = spineStartIn + coverDims.spineWidthIn;
  const frontFlapStartIn = frontStartIn + coverDims.frontWidthIn;

  const studioCfg = project.cover.coverMode !== 'manual' ? project.cover.studio : undefined;
  const effFrontPhotoId = studioCfg?.photoId ?? project.cover.frontPhotoId;
  const effBackPhotoId = studioCfg?.backPhotoId ?? project.cover.backPhotoId;
  const effBackBlurb = studioCfg?.backBlurbOverride ?? project.cover.backBlurb;
  const effFrontFlap = studioCfg?.frontFlapOverride ?? project.cover.frontFlapText;
  const effBackFlap = studioCfg?.backFlapOverride ?? project.cover.backFlapText;
  const effSpineRaw = studioCfg?.spineOverride || project.cover.spineText || project.title;
  const effSpineAllCaps = Boolean(studioCfg?.spineAllCaps ?? project.cover.spineAllCaps);
  const effCoverHeadingFont = studioCfg?.headlineFontOverride || headingFontName;

  // Back Cover Photo (if set, at 35% opacity matching canvas)
  if (effBackPhotoId) {
    const diskPath = await getPhotoDiskPath(effBackPhotoId);
    if (diskPath) {
      await drawPhotoOnPage(
        coverDoc,
        coverPage,
        diskPath,
        { x: backStartIn, y: 0, width: coverDims.backWidthIn, height: coverDims.heightIn },
        coverDims.heightIn,
        0,
        { zoom: 1, panX: 0, panY: 0, opacity: 0.35 }
      );
    }
  }

  // Front Cover Photo
  if (effFrontPhotoId) {
    const diskPath = await getPhotoDiskPath(effFrontPhotoId);
    if (diskPath) {
      await drawPhotoOnPage(
        coverDoc,
        coverPage,
        diskPath,
        { x: frontStartIn, y: 0, width: coverDims.frontWidthIn, height: coverDims.heightIn },
        coverDims.heightIn,
        0,
        { zoom: 1, panX: 0, panY: 0 }
      );
    }
  }

  const { font: titleFont, isUnicode: titleUnicode } = await coverFonts.getFont(
    effCoverHeadingFont,
    true,
    false
  );
  const { font: bodyFont, isUnicode: bodyUnicode } = await coverFonts.getFont(
    bodyFontName,
    false,
    false
  );

  // Front Cover Title Banner
  const titleText = sanitizeForFont(project.title, titleUnicode);
  const titleSize = 26;
  const titleW = safeMeasureWidth(titleFont, titleText, titleSize);
  const frontCenterX = (frontStartIn + coverDims.frontWidthIn / 2) * PT_PER_IN;
  coverPage.drawRectangle({
    x: frontCenterX - titleW / 2 - 22,
    y: coverHPt * 0.14 - 16,
    width: titleW + 44,
    height: project.subtitle ? 64 : 46,
    color: rgb(0.08, 0.07, 0.07),
    opacity: 0.55,
  });
  safeDrawText(coverPage, titleText, {
    x: frontCenterX - titleW / 2,
    y: coverHPt * 0.14 + (project.subtitle ? 16 : 0),
    size: titleSize,
    font: titleFont,
    color: rgb(1, 1, 1),
  });
  if (project.subtitle) {
    const subText = sanitizeForFont(project.subtitle, bodyUnicode);
    const subSize = 12;
    const subW = safeMeasureWidth(bodyFont, subText, subSize);
    safeDrawText(coverPage, subText, {
      x: frontCenterX - subW / 2,
      y: coverHPt * 0.14 - 4,
      size: subSize,
      font: bodyFont,
      color: rgb(0.95, 0.94, 0.92),
    });
  }

  // Back Cover Blurb
  if (effBackBlurb) {
    const maxW = (coverDims.backWidthIn - 2) * PT_PER_IN;
    const lines = wrapTextLines(effBackBlurb, bodyFont, bodyUnicode, 11, maxW);
    let y = coverHPt * 0.58;
    for (const line of lines) {
      const lw = safeMeasureWidth(bodyFont, line, 11);
      safeDrawText(coverPage, line, {
        x: (backStartIn + coverDims.backWidthIn / 2) * PT_PER_IN - lw / 2,
        y,
        size: 11,
        font: bodyFont,
        color: coverText,
      });
      y -= 16;
    }
  }

  // Dust-Jacket Flaps
  if (coverDims.hasFlaps && coverDims.flapWidthIn > 1) {
    const flapPadPt = 0.45 * PT_PER_IN;
    const flapMaxW = (coverDims.flapWidthIn - 0.9) * PT_PER_IN;

    if (effBackFlap?.trim()) {
      const lines = wrapTextLines(effBackFlap, bodyFont, bodyUnicode, 9.5, flapMaxW);
      let y = coverHPt - 0.85 * PT_PER_IN;
      for (const line of lines) {
        if (y < 0.7 * PT_PER_IN) break;
        safeDrawText(coverPage, line, {
          x: flapPadPt,
          y,
          size: 9.5,
          font: bodyFont,
          color: coverText,
        });
        y -= 13.5;
      }
    }

    if (effFrontFlap?.trim()) {
      const lines = wrapTextLines(effFrontFlap, bodyFont, bodyUnicode, 9.5, flapMaxW);
      let y = coverHPt - 0.85 * PT_PER_IN;
      for (const line of lines) {
        if (y < 0.7 * PT_PER_IN) break;
        safeDrawText(coverPage, line, {
          x: frontFlapStartIn * PT_PER_IN + flapPadPt,
          y,
          size: 9.5,
          font: bodyFont,
          color: coverText,
        });
        y -= 13.5;
      }
    }
  }

  // Spine Title (rotated vertically when wide enough)
  const rawSpine = sanitizeForFont(effSpineRaw, titleUnicode);
  const spineText = effSpineAllCaps ? rawSpine.toUpperCase() : rawSpine;
  if (spineText && coverDims.spineWidthIn >= 0.2) {
    const spineSize = Math.max(7, Math.min(12, coverDims.spineWidthIn * PT_PER_IN * 0.45));
    const sw = safeMeasureWidth(titleFont, spineText, spineSize);
    safeDrawText(coverPage, spineText, {
      x: (spineStartIn + coverDims.spineWidthIn / 2) * PT_PER_IN + spineSize * 0.35,
      y: coverHPt / 2 - sw / 2,
      size: spineSize,
      font: titleFont,
      color: coverText,
      rotate: degrees(90),
    });
  }

  emit?.({
    stage: 'saving-cover',
    current: totalPages,
    total: totalPages,
    message: 'Writing Cover PDF to disk…',
  });

  const coverBytes = await coverDoc.save({ useObjectStreams: false });
  const coverFilename = `${slug}_cover_${project.coverType}.pdf`;
  const coverPdfPath = path.join(exportsDir, coverFilename);
  await archiveExistingExport(exportsDir, coverPdfPath);
  await writeFileAtomic(coverPdfPath, Buffer.from(coverBytes));

  emit?.({
    stage: 'done',
    current: totalPages,
    total: totalPages,
    message: 'Export complete!',
  });

  return {
    interiorPdfPath,
    coverPdfPath,
    interiorFilename,
    coverFilename,
    interiorSpec: `${fmt.w}" × ${fmt.h}" trim + ${bleedIn}" bleed · ${project.pages.length} single pages · 300 DPI sRGB · Embedded TTF`,
    coverSpec: `${coverDims.totalWidthIn.toFixed(3)}" × ${coverDims.heightIn.toFixed(3)}" · ${coverDims.spineWidthIn.toFixed(3)}" spine`,
    interiorBytes: interiorBytes.byteLength,
    coverBytes: coverBytes.byteLength,
    pageCount: project.pages.length,
    exportedAt: new Date().toISOString(),
  };
}
