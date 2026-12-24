import fs from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, PDFFont, PDFPage, StandardFonts, degrees, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import sharp from 'sharp';
import { EXPORTS_DIR, FONTS_DIR } from './projectStore';

sharp.cache(false);

const PT_PER_IN = 72;
const EXPORT_DPI = 300;
const MAX_IMAGE_EDGE_PX = 4200;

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
  defaultMarginSlots?: Record<string, PdfMarginSlot | undefined>;
  photos: PdfPhotoAsset[];
  cover: {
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
  'premium-lustre': 0.0052,
  'premium-matte': 0.0054,
  'proline-uncoated': 0.0055,
  'proline-pearl': 0.0058,
  'mohawk-eggshell': 0.0056,
  'mohawk-pearl': 0.0058,
};

const THEME_DEFAULTS: Record<string, { pageBg: string; coverBg: string; coverText: string; textMuted: string }> = {
  'modern-gallery': { pageBg: '#FDFCFA', coverBg: '#1C1917', coverText: '#FAF9F6', textMuted: '#57534E' },
  'warm-heirloom': { pageBg: '#FAF6F0', coverBg: '#3D2E25', coverText: '#FAF5EE', textMuted: '#6B5A4D' },
  'nordic-minimal': { pageBg: '#F8FAFC', coverBg: '#334155', coverText: '#F8FAFC', textMuted: '#64748B' },
  'travel-journal': { pageBg: '#FBF8F1', coverBg: '#1E3A34', coverText: '#FBF8F1', textMuted: '#5E6056' },
  'midnight-studio': { pageBg: '#1C1917', coverBg: '#0C0A09', coverText: '#F5F5F4', textMuted: '#A8A29E' },
};

function parseHexColor(hex: string | undefined, fallback = '#292524') {
  const raw = (hex || fallback).trim().replace(/^#/, '');
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const num = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(num)) return rgb(0.16, 0.145, 0.14);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

/**
 * Replaces characters outside WinAnsi encoding so pdf-lib's StandardFonts never throw.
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

function resolvePhotoDiskPath(bookFolderPath: string, asset: PdfPhotoAsset): string | null {
  const candidates = [asset.quarantinedFile, asset.src];
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    if (raw.startsWith('luster-media://')) {
      try {
        const parsed = new URL(raw);
        const rel = parsed.searchParams.get('file');
        if (rel) {
          const resolved = path.resolve(bookFolderPath, rel);
          if (resolved.startsWith(path.resolve(bookFolderPath) + path.sep)) return resolved;
        }
      } catch {
        continue;
      }
    } else if (raw.startsWith('photos/') || raw.startsWith('previews/') || raw.startsWith('thumbnails/')) {
      const resolved = path.resolve(bookFolderPath, raw);
      if (resolved.startsWith(path.resolve(bookFolderPath) + path.sep)) return resolved;
    } else if (path.isAbsolute(raw)) {
      return raw;
    }
  }
  return null;
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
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

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSizePt: number,
  maxWidthPt: number
): string[] {
  const paragraphs = sanitizeWinAnsi(text).split(/\r?\n/);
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
      const width = font.widthOfTextAtSize(candidate, fontSizePt);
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

interface FontBundle {
  sans: PDFFont;
  sansBold: PDFFont;
  sansItalic: PDFFont;
  sansBoldItalic: PDFFont;
  serif: PDFFont;
  serifBold: PDFFont;
  serifItalic: PDFFont;
  mono: PDFFont;
  custom: Map<string, PDFFont>;
}

async function loadFonts(doc: PDFDocument, bookFolderPath: string): Promise<FontBundle> {
  doc.registerFontkit(fontkit);
  const custom = new Map<string, PDFFont>();

  try {
    const fontsDir = path.join(bookFolderPath, FONTS_DIR);
    const entries = await fs.readdir(fontsDir);
    for (const file of entries) {
      if (!/\.(ttf|otf)$/i.test(file)) continue;
      const bytes = await fs.readFile(path.join(fontsDir, file));
      const embedded = await doc.embedFont(bytes, { subset: true });
      const cleanName = file.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().toLowerCase();
      custom.set(cleanName, embedded);
    }
  } catch {
    // No custom fonts directory or empty — standard fonts cover cleanly
  }

  return {
    sans: await doc.embedFont(StandardFonts.Helvetica),
    sansBold: await doc.embedFont(StandardFonts.HelveticaBold),
    sansItalic: await doc.embedFont(StandardFonts.HelveticaOblique),
    sansBoldItalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
    serif: await doc.embedFont(StandardFonts.TimesRoman),
    serifBold: await doc.embedFont(StandardFonts.TimesRomanBold),
    serifItalic: await doc.embedFont(StandardFonts.TimesRomanItalic),
    mono: await doc.embedFont(StandardFonts.Courier),
    custom,
  };
}

function pickFont(
  fonts: FontBundle,
  family: string | undefined,
  bold: boolean,
  italic: boolean
): PDFFont {
  const key = (family || '').toLowerCase().trim();
  if (fonts.custom.has(key)) return fonts.custom.get(key)!;
  if (key.includes('mono') || key.includes('courier')) return fonts.mono;
  const isSerif =
    key.includes('serif') ||
    key.includes('garamond') ||
    key.includes('playfair') ||
    key.includes('merriweather') ||
    key.includes('lora') ||
    key.includes('times') ||
    key.includes('baskerville') ||
    key.includes('georgia') ||
    key.includes('cormorant');
  if (isSerif) {
    if (bold) return fonts.serifBold;
    if (italic) return fonts.serifItalic;
    return fonts.serif;
  }
  if (bold && italic) return fonts.sansBoldItalic;
  if (bold) return fonts.sansBold;
  if (italic) return fonts.sansItalic;
  return fonts.sans;
}

/**
 * Renders a photo cropped, rotated, and resampled to exact 300 DPI sRGB using sharp.
 * Mirrors the renderer's computeVisiblePhotoGeometry so exported PDFs match the canvas 1:1.
 */
async function renderPhotoToBuffer(
  diskPath: string,
  targetWIn: number,
  targetHIn: number,
  zoom = 1,
  panX = 0,
  panY = 0,
  rotation = 0,
  cornerRadiusIn = 0
): Promise<{
  buffer: Buffer;
  format: 'jpeg' | 'png';
  drawOffsetIn: { x: number; y: number; w: number; h: number };
} | null> {
  try {
    let pipeline = sharp(diskPath).rotate().toColorspace('srgb');
    if (rotation && rotation % 360 !== 0) {
      pipeline = pipeline.rotate(rotation);
    }
    const baseBuf = await pipeline.toBuffer();
    const meta = await sharp(baseBuf).metadata();
    const srcW = meta.width || 1;
    const srcH = meta.height || 1;

    // Target box in pixels at 300 DPI (clamped for memory safety)
    const scaleFactor = Math.min(
      1,
      MAX_IMAGE_EDGE_PX / Math.max(targetWIn * EXPORT_DPI, targetHIn * EXPORT_DPI, 1)
    );
    const dpi = EXPORT_DPI * scaleFactor;
    const boxWPx = Math.max(16, Math.round(targetWIn * dpi));
    const boxHPx = Math.max(16, Math.round(targetHIn * dpi));

    const safeZoom = Math.max(0.1, zoom);
    const coverScale = Math.max(boxWPx / srcW, boxHPx / srcH);
    const containScale = Math.min(boxWPx / srcW, boxHPx / srcH);
    const drawScale = safeZoom < 1 ? containScale * safeZoom : coverScale * safeZoom;

    const scaledW = Math.max(1, Math.round(srcW * drawScale));
    const scaledH = Math.max(1, Math.round(srcH * drawScale));

    const rawLeft = (boxWPx - scaledW) / 2 + (panX / 100) * boxWPx;
    const rawTop = (boxHPx - scaledH) / 2 + (panY / 100) * boxHPx;

    // Clamped visible intersection inside box
    const visLeft = Math.max(0, Math.min(boxWPx, Math.round(rawLeft)));
    const visTop = Math.max(0, Math.min(boxHPx, Math.round(rawTop)));
    const visRight = Math.max(0, Math.min(boxWPx, Math.round(rawLeft + scaledW)));
    const visBottom = Math.max(0, Math.min(boxHPx, Math.round(rawTop + scaledH)));
    const visW = Math.max(1, visRight - visLeft);
    const visH = Math.max(1, visBottom - visTop);

    // Extract region from scaled source
    const extractLeft = Math.max(0, Math.min(scaledW - 1, Math.round(visLeft - rawLeft)));
    const extractTop = Math.max(0, Math.min(scaledH - 1, Math.round(visTop - rawTop)));
    const extractW = Math.max(1, Math.min(scaledW - extractLeft, visW));
    const extractH = Math.max(1, Math.min(scaledH - extractTop, visH));

    let outPipeline = sharp(baseBuf)
      .resize(scaledW, scaledH, { fit: 'fill' })
      .extract({ left: extractLeft, top: extractTop, width: extractW, height: extractH });

    const useRounded = cornerRadiusIn > 0.005;
    if (useRounded) {
      const rPx = Math.min(Math.round(cornerRadiusIn * dpi), Math.floor(Math.min(extractW, extractH) / 2));
      const maskSvg = Buffer.from(
        `<svg width="${extractW}" height="${extractH}"><rect x="0" y="0" width="${extractW}" height="${extractH}" rx="${rPx}" ry="${rPx}" fill="white"/></svg>`
      );
      outPipeline = outPipeline
        .ensureAlpha()
        .composite([{ input: maskSvg, blend: 'dest-in' }]);
      const buffer = await outPipeline.png().toBuffer();
      return {
        buffer,
        format: 'png',
        drawOffsetIn: {
          x: visLeft / dpi,
          y: visTop / dpi,
          w: extractW / dpi,
          h: extractH / dpi,
        },
      };
    }

    const buffer = await outPipeline.jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer();
    return {
      buffer,
      format: 'jpeg',
      drawOffsetIn: {
        x: visLeft / dpi,
        y: visTop / dpi,
        w: extractW / dpi,
        h: extractH / dpi,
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
  }
): Promise<void> {
  const rendered = await renderPhotoToBuffer(
    diskPath,
    rectIn.width,
    rectIn.height,
    opts.zoom ?? 1,
    opts.panX ?? 0,
    opts.panY ?? 0,
    opts.rotation ?? 0,
    opts.cornerRadiusIn ?? 0
  );
  if (!rendered) return;

  const img =
    rendered.format === 'png'
      ? await doc.embedPng(rendered.buffer)
      : await doc.embedJpg(rendered.buffer);

  const absXIn = bleedIn + rectIn.x + rendered.drawOffsetIn.x;
  const absTopIn = bleedIn + rectIn.y + rendered.drawOffsetIn.y;
  const wPt = rendered.drawOffsetIn.w * PT_PER_IN;
  const hPt = rendered.drawOffsetIn.h * PT_PER_IN;
  const xPt = absXIn * PT_PER_IN;
  // PDF origin is bottom-left
  const yPt = (pageHeightIn - absTopIn - rendered.drawOffsetIn.h) * PT_PER_IN;

  pdfPage.drawImage(img, { x: xPt, y: yPt, width: wPt, height: hPt });

  if (opts.borderWidthIn && opts.borderWidthIn > 0) {
    pdfPage.drawRectangle({
      x: xPt,
      y: yPt,
      width: wPt,
      height: hPt,
      borderColor: parseHexColor(opts.borderColor, '#FFFFFF'),
      borderWidth: opts.borderWidthIn * PT_PER_IN,
    });
  }
}

export async function exportBlurbPdfs(
  bookFolderPath: string,
  project: PdfExportProject
): Promise<BlurbPdfExportResult> {
  const fmt = FORMAT_SPECS[project.formatId] ?? FORMAT_SPECS['10x8'];
  const theme = THEME_DEFAULTS[project.themeId ?? 'modern-gallery'] ?? THEME_DEFAULTS['modern-gallery'];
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

  // =========================================================================
  // 1. INTERIOR PDF (Single Pages, Trim + Bleed, 300 DPI sRGB)
  // =========================================================================
  const interiorDoc = await PDFDocument.create();
  interiorDoc.setTitle(project.title);
  interiorDoc.setAuthor(project.author || 'BookSmith');
  interiorDoc.setCreator('BookSmith by LusterSoft');
  const interiorFonts = await loadFonts(interiorDoc, bookFolderPath);

  for (let i = 0; i < project.pages.length; i++) {
    const bp = project.pages[i];
    const pageNum = i + 1;
    const isRight = pageNum % 2 === 1;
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
      const bgAsset = photoMap.get(bp.background.photoId);
      const bgDisk = bgAsset ? resolvePhotoDiskPath(bookFolderPath, bgAsset) : null;
      if (bgDisk && (await fileExists(bgDisk))) {
        const buf = await sharp(bgDisk)
          .rotate()
          .toColorspace('srgb')
          .resize(
            Math.round(interiorPageWIn * Math.min(EXPORT_DPI, 220)),
            Math.round(interiorPageHIn * Math.min(EXPORT_DPI, 220)),
            { fit: 'cover' }
          )
          .jpeg({ quality: 88 })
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
        const asset = photoMap.get(el.photoId);
        const diskPath = asset ? resolvePhotoDiskPath(bookFolderPath, asset) : null;
        if (diskPath && (await fileExists(diskPath))) {
          await drawPhotoOnPage(
            interiorDoc,
            pdfPage,
            diskPath,
            el.rect,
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
        const font = pickFont(interiorFonts, el.fontFamily, Boolean(el.bold), Boolean(el.italic));
        const lines = wrapTextLines(text, font, fontSizePt, Math.max(20, boxWPt - padPt * 2));
        const lineHeightPt = fontSizePt * 1.4;
        const color = parseHexColor(el.color, '#292524');

        let cursorY = boxYPt + boxHPt - padPt - fontSizePt;
        for (const line of lines) {
          if (cursorY < boxYPt - fontSizePt * 0.5) break;
          const lineW = font.widthOfTextAtSize(line, fontSizePt);
          const x =
            el.align === 'center'
              ? boxXPt + (boxWPt - lineW) / 2
              : el.align === 'right'
              ? boxXPt + boxWPt - padPt - lineW
              : boxXPt + padPt;
          pdfPage.drawText(line, { x, y: cursorY, size: fontSizePt, font, color });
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
      const asset = photoMap.get(span.photoId);
      const diskPath = asset ? resolvePhotoDiskPath(bookFolderPath, asset) : null;
      if (!diskPath || !(await fileExists(diskPath))) continue;

      const sliceBuf = await sharp(diskPath)
        .rotate()
        .toColorspace('srgb')
        .resize(
          Math.min(MAX_IMAGE_EDGE_PX, Math.round(span.rect.width * EXPORT_DPI)),
          Math.min(MAX_IMAGE_EDGE_PX, Math.round(span.rect.height * EXPORT_DPI)),
          { fit: 'cover' }
        )
        .toBuffer();
      const meta = await sharp(sliceBuf).metadata();
      const fullW = meta.width || 1;
      const fullH = meta.height || 1;
      const halfW = Math.floor(fullW / 2);

      const cropped = await sharp(sliceBuf)
        .extract({
          left: isLeftHalf ? 0 : halfW,
          top: 0,
          width: isLeftHalf ? halfW : fullW - halfW,
          height: fullH,
        })
        .jpeg({ quality: 92 })
        .toBuffer();
      const img = await interiorDoc.embedJpg(cropped);
      pdfPage.drawImage(img, {
        x: 0,
        y: 0,
        width: interiorPageWIn * PT_PER_IN,
        height: interiorPageHIn * PT_PER_IN,
      });
    }

    // Automatic page number
    if (bp.pageNumber?.visible) {
      const label = String(pageNum);
      const numSize = 9.5;
      const numW = interiorFonts.mono.widthOfTextAtSize(label, numSize);
      const xPt = isRight
        ? (interiorPageWIn - bleedIn - fmt.safe * 0.72) * PT_PER_IN - numW
        : (bleedIn + fmt.safe * 0.72) * PT_PER_IN;
      const yPt = (bleedIn + fmt.safe * 0.42) * PT_PER_IN;
      pdfPage.drawText(label, {
        x: xPt,
        y: yPt,
        size: numSize,
        font: interiorFonts.mono,
        color: parseHexColor(theme.textMuted),
      });
    }

    // 7-Position Margin Slots (Page Numbers & Running Text)
    const slots = bp.marginSlots ?? project.defaultMarginSlots;
    if (slots) {
      const mPt = (bleedIn + 0.22) * PT_PER_IN;
      const topY = (interiorPageHIn - bleedIn - 0.34) * PT_PER_IN;
      const botY = (bleedIn + 0.22) * PT_PER_IN;
      for (const [pos, cfg] of Object.entries(slots)) {
        if (!cfg || cfg.kind === 'none' || cfg.kind === 'flourish') continue;
        const txt = cfg.kind === 'page-number' ? String(pageNum) : sanitizeWinAnsi(cfg.text || project.title);
        if (!txt) continue;
        const size = cfg.fontSizePt ?? 9;
        const color = parseHexColor(cfg.color ?? theme.textMuted);
        const w = interiorFonts.sans.widthOfTextAtSize(txt, size);
        let x = mPt;
        let y = botY;
        if (pos.startsWith('top')) y = topY;
        if (pos.endsWith('center')) x = (interiorPageWIn * PT_PER_IN - w) / 2;
        if (pos.endsWith('right')) x = interiorPageWIn * PT_PER_IN - mPt - w;
        if (pos === 'outer-side') continue; // Skip vertical text for standard layout simplicity
        pdfPage.drawText(txt, { x, y, size, font: interiorFonts.sans, color });
      }
    }
  }

  const interiorBytes = await interiorDoc.save();
  const interiorFilename = `${slug}_interior_${project.formatId}_${project.pages.length}pp.pdf`;
  const interiorPdfPath = path.join(exportsDir, interiorFilename);
  await fs.writeFile(interiorPdfPath, interiorBytes);

  // =========================================================================
  // 2. WRAPAROUND COVER PDF (Single Page: Flaps + Back + Spine + Front)
  // =========================================================================
  const coverDims = computeCoverDims(project);
  const coverDoc = await PDFDocument.create();
  coverDoc.setTitle(`${project.title} — Cover`);
  coverDoc.setCreator('BookSmith by LusterSoft');
  const coverFonts = await loadFonts(coverDoc, bookFolderPath);

  const coverWPt = coverDims.totalWidthIn * PT_PER_IN;
  const coverHPt = coverDims.heightIn * PT_PER_IN;
  const coverPage = coverDoc.addPage([coverWPt, coverHPt]);

  const coverBg = parseHexColor(project.cover.backgroundColor, theme.coverBg);
  const coverText = parseHexColor(project.cover.textColor, theme.coverText);

  coverPage.drawRectangle({ x: 0, y: 0, width: coverWPt, height: coverHPt, color: coverBg });

  const backStartIn = coverDims.flapWidthIn;
  const spineStartIn = backStartIn + coverDims.backWidthIn;
  const frontStartIn = spineStartIn + coverDims.spineWidthIn;

  // Front Cover Photo
  if (project.cover.frontPhotoId) {
    const asset = photoMap.get(project.cover.frontPhotoId);
    const diskPath = asset ? resolvePhotoDiskPath(bookFolderPath, asset) : null;
    if (diskPath && (await fileExists(diskPath))) {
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

  // Front Cover Title Banner
  const titleText = sanitizeWinAnsi(project.title);
  const titleSize = 26;
  const titleW = coverFonts.serifBold.widthOfTextAtSize(titleText, titleSize);
  const frontCenterX = (frontStartIn + coverDims.frontWidthIn / 2) * PT_PER_IN;
  coverPage.drawRectangle({
    x: frontCenterX - titleW / 2 - 22,
    y: coverHPt * 0.14 - 16,
    width: titleW + 44,
    height: project.subtitle ? 64 : 46,
    color: rgb(0.08, 0.07, 0.07),
    opacity: 0.55,
  });
  coverPage.drawText(titleText, {
    x: frontCenterX - titleW / 2,
    y: coverHPt * 0.14 + (project.subtitle ? 16 : 0),
    size: titleSize,
    font: coverFonts.serifBold,
    color: rgb(1, 1, 1),
  });
  if (project.subtitle) {
    const subText = sanitizeWinAnsi(project.subtitle);
    const subSize = 12;
    const subW = coverFonts.sans.widthOfTextAtSize(subText, subSize);
    coverPage.drawText(subText, {
      x: frontCenterX - subW / 2,
      y: coverHPt * 0.14 - 4,
      size: subSize,
      font: coverFonts.sans,
      color: rgb(0.95, 0.94, 0.92),
    });
  }

  // Back Cover Blurb
  if (project.cover.backBlurb) {
    const maxW = (coverDims.backWidthIn - 2) * PT_PER_IN;
    const lines = wrapTextLines(project.cover.backBlurb, coverFonts.sans, 11, maxW);
    let y = coverHPt * 0.58;
    for (const line of lines) {
      const lw = coverFonts.sans.widthOfTextAtSize(line, 11);
      coverPage.drawText(line, {
        x: (backStartIn + coverDims.backWidthIn / 2) * PT_PER_IN - lw / 2,
        y,
        size: 11,
        font: coverFonts.sans,
        color: coverText,
      });
      y -= 16;
    }
  }

  // Spine Title (rotated vertically when wide enough)
  const rawSpine = sanitizeWinAnsi(project.cover.spineText || project.title);
  const spineText = project.cover.spineAllCaps ? rawSpine.toUpperCase() : rawSpine;
  if (spineText && coverDims.spineWidthIn >= 0.2) {
    const spineSize = Math.max(7, Math.min(12, coverDims.spineWidthIn * PT_PER_IN * 0.45));
    const sw = coverFonts.serifBold.widthOfTextAtSize(spineText, spineSize);
    coverPage.drawText(spineText, {
      x: (spineStartIn + coverDims.spineWidthIn / 2) * PT_PER_IN + spineSize * 0.35,
      y: coverHPt / 2 - sw / 2,
      size: spineSize,
      font: coverFonts.serifBold,
      color: coverText,
      rotate: degrees(90),
    });
  }

  const coverBytes = await coverDoc.save();
  const coverFilename = `${slug}_cover_${project.coverType}.pdf`;
  const coverPdfPath = path.join(exportsDir, coverFilename);
  await fs.writeFile(coverPdfPath, coverBytes);

  return {
    interiorPdfPath,
    coverPdfPath,
    interiorFilename,
    coverFilename,
    interiorSpec: `${fmt.w}" × ${fmt.h}" trim + ${bleedIn}" bleed · ${project.pages.length} single pages · 300 DPI sRGB`,
    coverSpec: `${coverDims.totalWidthIn.toFixed(3)}" × ${coverDims.heightIn.toFixed(3)}" · ${coverDims.spineWidthIn.toFixed(3)}" spine`,
    interiorBytes: interiorBytes.byteLength,
    coverBytes: coverBytes.byteLength,
    pageCount: project.pages.length,
    exportedAt: new Date().toISOString(),
  };
}
