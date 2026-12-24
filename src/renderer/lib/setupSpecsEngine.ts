import type {
  BlurbFormatId,
  BookThemeSelection,
  CoverType,
  PaperType,
  SectionType,
} from '../uiTypes';
import { BLURB_FORMATS, PAPER_TYPE_SPECS } from './blurbSpecs';

export const BLURB_PRICING_CALCULATOR_URL = 'https://www.blurb.com/pricing';

export const SETUP_FORMAT_ORDER: BlurbFormatId[] = [
  '5x5',
  '7x7',
  '8x10',
  '10x8',
  '12x12',
  '13x11',
];

export const SETUP_COVER_ORDER: CoverType[] = [
  'hardcover-dust-jacket',
  'hardcover-imagewrap',
  'softcover',
  'layflat-imagewrap',
];

export const SETUP_PAPER_ORDER: PaperType[] = [
  'standard-matte',
  'proline-uncoated',
  'proline-pearl',
  'layflat-matte',
];

export interface BlurbFormatGuide {
  id: BlurbFormatId;
  tagline: string;
  blurbDescription: string;
  dimensionsMetric: string;
  minPages: number;
  maxPages: number;
  supportedCovers: CoverType[];
}

export const BLURB_FORMAT_GUIDES: Record<BlurbFormatId, BlurbFormatGuide> = {
  '5x5': {
    id: '5x5',
    tagline: 'Pocket keepsake square',
    blurbDescription:
      'Compact 5×5 in square format designed for giftable photo keepsakes and Instagram-style series. Available in Softcover up to 240 pages.',
    dimensionsMetric: '13 × 13 cm',
    minPages: 20,
    maxPages: 240,
    supportedCovers: ['softcover'],
  },
  '7x7': {
    id: '7x7',
    tagline: 'Classic small square',
    blurbDescription:
      'Versatile 7×7 in square book that showcases both square and cropped frames cleanly in a compact, shelf-friendly size.',
    dimensionsMetric: '18 × 18 cm',
    minPages: 20,
    maxPages: 440,
    supportedCovers: ['hardcover-dust-jacket', 'hardcover-imagewrap', 'softcover', 'layflat-imagewrap'],
  },
  '8x10': {
    id: '8x10',
    tagline: 'Traditional vertical monograph',
    blurbDescription:
      'Timeless 8×10 in portrait trim suited to vertical portraiture, family yearbooks, and editorial photo essays with generous captions.',
    dimensionsMetric: '20 × 25 cm',
    minPages: 20,
    maxPages: 440,
    supportedCovers: ['hardcover-dust-jacket', 'hardcover-imagewrap', 'softcover', 'layflat-imagewrap'],
  },
  '10x8': {
    id: '10x8',
    tagline: 'Bestselling landscape album',
    blurbDescription:
      'Blurb’s most popular 10×8 in landscape trim—naturally frames 3:2 and 4:3 camera photography with sweeping two-page spread presence.',
    dimensionsMetric: '25 × 20 cm',
    minPages: 20,
    maxPages: 440,
    supportedCovers: ['hardcover-dust-jacket', 'hardcover-imagewrap', 'softcover', 'layflat-imagewrap'],
  },
  '12x12': {
    id: '12x12',
    tagline: 'Coffee-table square showcase',
    blurbDescription:
      'Statement 12×12 in gallery square with dramatic visual scale for weddings, fine-art portfolios, and heirloom collections.',
    dimensionsMetric: '30 × 30 cm',
    minPages: 20,
    maxPages: 240,
    supportedCovers: ['hardcover-dust-jacket', 'hardcover-imagewrap', 'softcover', 'layflat-imagewrap'],
  },
  '13x11': {
    id: '13x11',
    tagline: 'Flagship panoramic exhibition',
    blurbDescription:
      'Blurb’s largest 13×11 in horizontal exhibition format—crafted for wide landscapes, architectural monographs, and panoramic spreads.',
    dimensionsMetric: '33 × 28 cm',
    minPages: 20,
    maxPages: 240,
    supportedCovers: ['hardcover-dust-jacket', 'hardcover-imagewrap', 'softcover', 'layflat-imagewrap'],
  },
};

export interface BlurbCoverGuide {
  id: CoverType;
  label: string;
  shortLabel: string;
  tagline: string;
  blurbDescription: string;
  constructionNote: string;
  maxPages: number;
}

export const BLURB_COVER_GUIDES: Record<CoverType, BlurbCoverGuide> = {
  'hardcover-dust-jacket': {
    id: 'hardcover-dust-jacket',
    label: 'Hardcover Dust Jacket',
    shortLabel: 'Dust Jacket',
    tagline: 'Cloth hardcover + folded printed jacket',
    blurbDescription:
      'Classic linen-textured hardbound case wrapped in a matte-laminated paper dust jacket with customizable front/back cover panels and folded interior flaps.',
    constructionNote: 'Includes front & back inner flaps (3.25 in) · rigid 0.125 in board overhang',
    maxPages: 440,
  },
  'hardcover-imagewrap': {
    id: 'hardcover-imagewrap',
    label: 'Hardcover ImageWrap',
    shortLabel: 'ImageWrap',
    tagline: 'Artwork printed directly onto rigid boards',
    blurbDescription:
      'Seamless hardcover with your photography and typography printed directly onto a durable matte-laminated wrap bonded around sturdy book boards—no loose jacket.',
    constructionNote: 'Clean wraparound spine & cover · 0.75 in interior board turn-in',
    maxPages: 440,
  },
  softcover: {
    id: 'softcover',
    label: 'Softcover',
    shortLabel: 'Softcover',
    tagline: 'Flexible lightweight perfect-bound cover',
    blurbDescription:
      'Economical, lightweight glossy or matte laminated card cover with crisp square spine—ideal for travel journals, zines, and multi-copy family gifts.',
    constructionNote: 'Flexible 250 gsm cover stock · flush trim with zero board overhang',
    maxPages: 440,
  },
  'layflat-imagewrap': {
    id: 'layflat-imagewrap',
    label: 'Layflat Hardcover',
    shortLabel: 'Layflat',
    tagline: 'Seamless 180° flat-opening thick spreads',
    blurbDescription:
      'Hardcover ImageWrap paired with double-thick flush-mounted archival spreads that open completely flat at 180° so two-page panoramas run across the center uninterrupted.',
    constructionNote: 'Zero gutter loss · pairs with 380 gsm Layflat Archival Matte · 20–110 pages',
    maxPages: 110,
  },
};

export interface BlurbPaperGuide {
  id: PaperType;
  label: string;
  shortLabel: string;
  gsmLabel: string;
  finishLabel: string;
  blurbDescription: string;
  maxPages: number;
  swatchTop: string;
  swatchBottom: string;
  sheenOpacity: number;
}

export const BLURB_PAPER_GUIDES: Record<PaperType, BlurbPaperGuide> = {
  'standard-matte': {
    id: 'standard-matte',
    label: 'Standard Matte (118–148 gsm)',
    shortLabel: 'Standard Matte',
    gsmLabel: '118–148 gsm',
    finishLabel: 'Smooth Semi-Matte',
    blurbDescription:
      'Blurb’s economical everyday coated photo paper with clean color reproduction, subtle sheen, and the highest page-count capacity for long travel or family books.',
    maxPages: 440,
    swatchTop: '#FDFDFB',
    swatchBottom: '#F2F0EC',
    sheenOpacity: 0.14,
  },
  'proline-uncoated': {
    id: 'proline-uncoated',
    label: 'ProLine Uncoated · Mohawk Superfine Eggshell (148 gsm)',
    shortLabel: 'ProLine Uncoated',
    gsmLabel: '148 gsm',
    finishLabel: 'Archival Matte Eggshell',
    blurbDescription:
      'Archival acid-free Mohawk Superfine Eggshell paper with a warm, tactile fine-art tooth and zero glare—favored for editorial monographs, portraits, and black-and-white work.',
    maxPages: 240,
    swatchTop: '#FBF8F1',
    swatchBottom: '#EFE8DA',
    sheenOpacity: 0.03,
  },
  'proline-pearl': {
    id: 'proline-pearl',
    label: 'ProLine Pearl · Mohawk proPhoto Pearl (190 gsm)',
    shortLabel: 'ProLine Pearl',
    gsmLabel: '190 gsm',
    finishLabel: 'Heavy Satin Pearl',
    blurbDescription:
      'Heavyweight archival photographic stock with a subtle pearl-luster sheen that delivers deep darkroom blacks, luminous highlights, and vivid color saturation.',
    maxPages: 240,
    swatchTop: '#FFFFFF',
    swatchBottom: '#EAEDF2',
    sheenOpacity: 0.34,
  },
  'layflat-matte': {
    id: 'layflat-matte',
    label: 'Layflat Archival Matte (380 gsm)',
    shortLabel: 'Layflat Archival',
    gsmLabel: '380 gsm',
    finishLabel: 'Double-Thick Matte',
    blurbDescription:
      'Museum-grade double-thick archival matte sheets bound flat without a center seam, giving every spread substantial rigid feel and uninterrupted panoramic continuity.',
    maxPages: 110,
    swatchTop: '#FAF9F6',
    swatchBottom: '#E9E5DC',
    sheenOpacity: 0.06,
  },
};

export interface SetupSectionGuide {
  id: Exclude<SectionType, 'cover'>;
  label: string;
  shortLabel: string;
  desc: string;
  sampleCaption: string;
}

export const SETUP_SELECTABLE_SECTIONS: SetupSectionGuide[] = [
  {
    id: 'title-page',
    label: 'Title Page / Half-Title',
    shortLabel: 'Title Page',
    desc: 'Classic opening right-hand interior title page echoing the book cover',
    sampleCaption: 'Opening monograph title plate & subtitle',
  },
  {
    id: 'copyright',
    label: 'Copyright / Edition',
    shortLabel: 'Copyright',
    desc: 'Edition statement, imprint details, and rights notice',
    sampleCaption: 'Opening edition & publication details',
  },
  {
    id: 'dedication',
    label: 'Dedication / Epigraph',
    shortLabel: 'Dedication',
    desc: 'Quiet, high-whitespace opener for a personal dedication or quote',
    sampleCaption: 'Poised dedication line & epigraph',
  },
  {
    id: 'foreword',
    label: 'Foreword / Introduction',
    shortLabel: 'Foreword',
    desc: 'Editorial essay opener framing the journey, place, or exhibition',
    sampleCaption: 'Structured introduction & essay opener',
  },
  {
    id: 'about-author',
    label: 'About the Author',
    shortLabel: 'About Author',
    desc: 'Author portrait paired with a short personal note or biography',
    sampleCaption: 'Portrait frame & editorial biography',
  },
  {
    id: 'toc',
    label: 'Table of Contents',
    shortLabel: 'Contents',
    desc: 'Auto-updating chapter listing synced to Chapter Titles',
    sampleCaption: 'Auto-synced chapters & page leaders',
  },
  {
    id: 'subsection',
    label: 'Chapter Titles',
    shortLabel: 'Chapter Titles',
    desc: 'Quiet full-page chapter openers separating stories or trips',
    sampleCaption: 'Dedicated chapter title opener spread',
  },
  {
    id: 'body',
    label: 'Photo Pages',
    shortLabel: 'Photo Pages',
    desc: 'Primary photo spreads, gallery grids, and captioned layouts',
    sampleCaption: 'Core photography spreads & captions',
  },
  {
    id: 'colophon',
    label: 'Colophon / Gear & Notes',
    shortLabel: 'Colophon',
    desc: 'Back-matter camera & lens notes, trip itinerary, and print colophon',
    sampleCaption: 'Camera notes, locations & edition colophon',
  },
  {
    id: 'index',
    label: 'Index',
    shortLabel: 'Index',
    desc: 'Closing list of locations, dates, people, or plate numbers',
    sampleCaption: 'Structured multi-column reference index',
  },
];

export function getSupportedCoversForFormat(formatId: BlurbFormatId): CoverType[] {
  return BLURB_FORMAT_GUIDES[formatId].supportedCovers;
}

export function getSupportedPapersForCover(coverType: CoverType): PaperType[] {
  if (coverType === 'layflat-imagewrap') {
    return ['layflat-matte'];
  }
  return ['standard-matte', 'proline-uncoated', 'proline-pearl'];
}

export function coerceSpecsCompatibility(
  formatId: BlurbFormatId,
  coverType: CoverType,
  paperType: PaperType
): { coverType: CoverType; paperType: PaperType } {
  const allowedCovers = getSupportedCoversForFormat(formatId);
  const nextCover = allowedCovers.includes(coverType) ? coverType : allowedCovers[0];
  const allowedPapers = getSupportedPapersForCover(nextCover);
  const nextPaper = allowedPapers.includes(paperType) ? paperType : allowedPapers[0];
  return { coverType: nextCover, paperType: nextPaper };
}

export function getPageCountBounds(
  formatId: BlurbFormatId,
  coverType: CoverType,
  paperType: PaperType
): { minPages: number; maxPages: number } {
  const fmt = BLURB_FORMAT_GUIDES[formatId];
  const cov = BLURB_COVER_GUIDES[coverType];
  const pap = BLURB_PAPER_GUIDES[paperType];
  return {
    minPages: fmt.minPages,
    maxPages: Math.min(fmt.maxPages, cov.maxPages, pap.maxPages),
  };
}

export interface BookEstimateResult {
  pageCount: number;
  minPages: number;
  maxPages: number;
  spineWidthIn: number;
  spineWidthMm: number;
  totalThicknessIn: number;
  totalThicknessMm: number;
  base20Usd: number;
  perExtraPageUsd: number;
  estimatedUsd: number;
  lowUsd: number;
  highUsd: number;
  formattedRange: string;
  calculatorUrl: string;
}

// Approximate Blurb 20-page base USD prices (Standard Matte baseline) by format & cover
const BASE_20_USD: Record<BlurbFormatId, Record<CoverType, number>> = {
  '5x5': {
    softcover: 11,
    'hardcover-imagewrap': 22,
    'hardcover-dust-jacket': 24,
    'layflat-imagewrap': 65,
  },
  '7x7': {
    softcover: 16,
    'hardcover-imagewrap': 30,
    'hardcover-dust-jacket': 32,
    'layflat-imagewrap': 89,
  },
  '8x10': {
    softcover: 24,
    'hardcover-imagewrap': 45,
    'hardcover-dust-jacket': 47,
    'layflat-imagewrap': 109,
  },
  '10x8': {
    softcover: 24,
    'hardcover-imagewrap': 45,
    'hardcover-dust-jacket': 47,
    'layflat-imagewrap': 109,
  },
  '12x12': {
    softcover: 49,
    'hardcover-imagewrap': 79,
    'hardcover-dust-jacket': 82,
    'layflat-imagewrap': 149,
  },
  '13x11': {
    softcover: 54,
    'hardcover-imagewrap': 89,
    'hardcover-dust-jacket': 92,
    'layflat-imagewrap': 159,
  },
};

// Approximate USD per additional page above 20 pages (Standard Matte baseline)
const PER_EXTRA_PAGE_USD: Record<BlurbFormatId, number> = {
  '5x5': 0.22,
  '7x7': 0.28,
  '8x10': 0.38,
  '10x8': 0.38,
  '12x12': 0.56,
  '13x11': 0.62,
};

// Paper stock pricing multiplier & base uplift over Standard Matte
const PAPER_PRICE_FACTOR: Record<
  PaperType,
  { baseUpliftUsd: number; perPageMultiplier: number }
> = {
  'standard-matte': { baseUpliftUsd: 0, perPageMultiplier: 1.0 },
  'proline-uncoated': { baseUpliftUsd: 6, perPageMultiplier: 1.32 },
  'proline-pearl': { baseUpliftUsd: 9, perPageMultiplier: 1.48 },
  'layflat-matte': { baseUpliftUsd: 0, perPageMultiplier: 3.1 },
};

/**
 * Deterministic Blurb spine thickness and sample print pricing estimator.
 * Pricing reflects approximate Blurb retail ranges (20-page base + incremental pages)
 * for planning guidance only; exact print pricing is always finalized on blurb.com/pricing.
 */
export function calculateBookEstimate(
  formatId: BlurbFormatId,
  coverType: CoverType,
  paperType: PaperType,
  requestedPages: number
): BookEstimateResult {
  const { minPages, maxPages } = getPageCountBounds(formatId, coverType, paperType);
  const clampedRaw = Math.max(minPages, Math.min(maxPages, Math.round(requestedPages)));
  const pageCount = clampedRaw % 2 === 0 ? clampedRaw : Math.min(maxPages, clampedRaw + 1);

  const paper = PAPER_TYPE_SPECS[paperType];
  const leaves = Math.ceil(pageCount / 2);
  const isLayflat = coverType === 'layflat-imagewrap' || paperType === 'layflat-matte';
  const caliper = isLayflat ? PAPER_TYPE_SPECS['layflat-matte'].caliperInPerLeaf : paper.caliperInPerLeaf;
  const boardAllowance = coverType === 'softcover' ? 0.04 : isLayflat ? 0.24 : 0.22;

  const spineWidthIn = Number(Math.max(0.25, leaves * caliper + boardAllowance).toFixed(3));
  const spineWidthMm = Number((spineWidthIn * 25.4).toFixed(1));

  // Total closed-book thickness roughly equals spine width (boards + text block)
  const totalThicknessIn = Number((leaves * caliper + boardAllowance).toFixed(3));
  const totalThicknessMm = Number((totalThicknessIn * 25.4).toFixed(1));

  const paperPricing = PAPER_PRICE_FACTOR[paperType];
  const base20Usd = Number(
    (BASE_20_USD[formatId][coverType] + (coverType === 'layflat-imagewrap' ? 0 : paperPricing.baseUpliftUsd)).toFixed(2)
  );
  const perExtraPageUsd = Number(
    (PER_EXTRA_PAGE_USD[formatId] * (coverType === 'layflat-imagewrap' ? PAPER_PRICE_FACTOR['layflat-matte'].perPageMultiplier : paperPricing.perPageMultiplier)).toFixed(2)
  );

  const extraPages = Math.max(0, pageCount - 20);
  const estimatedUsd = Number((base20Usd + extraPages * perExtraPageUsd).toFixed(2));
  const lowUsd = Math.max(8, Math.floor(estimatedUsd * 0.92));
  const highUsd = Math.ceil(estimatedUsd * 1.08);

  return {
    pageCount,
    minPages,
    maxPages,
    spineWidthIn,
    spineWidthMm,
    totalThicknessIn,
    totalThicknessMm,
    base20Usd,
    perExtraPageUsd,
    estimatedUsd,
    lowUsd,
    highUsd,
    formattedRange: `~$${lowUsd}–$${highUsd} USD`,
    calculatorUrl: BLURB_PRICING_CALCULATOR_URL,
  };
}

export function formatSpecSummaryLine(args: {
  formatId: BlurbFormatId;
  coverType: CoverType;
  paperType: PaperType;
  pageCount: number;
  photoCount: number;
}): string {
  const fmt = BLURB_FORMATS[args.formatId];
  const cover = BLURB_COVER_GUIDES[args.coverType];
  const paper = BLURB_PAPER_GUIDES[args.paperType];
  return `${fmt.shortLabel} · ${cover.shortLabel} · ${paper.shortLabel} · ${args.pageCount} pp · ${args.photoCount} ${args.photoCount === 1 ? 'photo' : 'photos'}`;
}

export interface SetupDraftSnapshot {
  title: string;
  subtitle: string;
  author: string;
  formatId: BlurbFormatId;
  coverType: CoverType;
  paperType: PaperType;
  targetPageCount: number;
  includedSections: Array<Exclude<SectionType, 'cover'>>;
  themeSelection: BookThemeSelection;
  photoCount: number;
}

export function isSetupDraftDirty(
  current: SetupDraftSnapshot,
  baseline: SetupDraftSnapshot
): boolean {
  if (current.title.trim() !== baseline.title.trim()) return true;
  if (current.subtitle.trim() !== baseline.subtitle.trim()) return true;
  if (current.author.trim() !== baseline.author.trim()) return true;
  if (current.formatId !== baseline.formatId) return true;
  if (current.coverType !== baseline.coverType) return true;
  if (current.paperType !== baseline.paperType) return true;
  if (current.targetPageCount !== baseline.targetPageCount) return true;
  if (current.photoCount !== baseline.photoCount) return true;

  const curSections = [...current.includedSections].sort().join(',');
  const baseSections = [...baseline.includedSections].sort().join(',');
  if (curSections !== baseSections) return true;

  const ct = current.themeSelection;
  const bt = baseline.themeSelection;
  if (ct.fontPackId !== bt.fontPackId) return true;
  if (ct.colorPaletteId !== bt.colorPaletteId) return true;
  if (ct.templateFamilyId !== bt.templateFamilyId) return true;
  if (JSON.stringify(ct.customFonts ?? {}) !== JSON.stringify(bt.customFonts ?? {})) return true;
  if (JSON.stringify(ct.customColors ?? {}) !== JSON.stringify(bt.customColors ?? {})) return true;

  return false;
}

export type BookPreviewSizeTier = 'compact' | 'portrait' | 'standard' | 'grand';

export interface FixedScaleGridMetrics {
  ppi: number;
  halfInchPx: number;
  oneInchPx: number;
  bookWidthPx: number;
  bookHeightPx: number;
  physicalWidthIn: number;
  physicalHeightIn: number;
  sizeTier: BookPreviewSizeTier;
  overflowsStageWidth: boolean;
}

const MAX_BLURB_COVER_W_IN = 13;
const MAX_BLURB_COVER_H_IN = 12;

/**
 * Computes a unified fixed pixels-per-inch (PPI) drafting-mat scale anchored to the largest
 * Blurb cover trim so both Book Cover and Sample Spread share the exact same physical scale
 * against the 0.5" × 0.5" dotted grid. Larger open spreads scroll cleanly when wider than
 * the preview stage.
 */
export function computeFixedScaleGridMetrics(
  stageWidthPx: number,
  stageHeightPx: number,
  mode: 'cover' | 'spread',
  formatId: BlurbFormatId
): FixedScaleGridMetrics {
  const format = BLURB_FORMATS[formatId];
  const safeW = Math.max(260, stageWidthPx);
  const safeH = Math.max(220, stageHeightPx);

  // Unified Cover scale for both Book Cover and Sample Spread so physical scale never jumps
  const usableW = safeW * 0.86;
  const usableH = safeH * 0.82;
  const rawPpi = Math.min(usableW / MAX_BLURB_COVER_W_IN, usableH / MAX_BLURB_COVER_H_IN);
  const ppi = Math.max(14, Math.min(44, rawPpi));

  const physicalWidthIn = mode === 'cover' ? format.trimWidthIn : format.trimWidthIn * 2;
  const physicalHeightIn = format.trimHeightIn;
  const bookWidthPx = Math.round(physicalWidthIn * ppi);
  const bookHeightPx = Math.round(physicalHeightIn * ppi);

  const sizeTier: BookPreviewSizeTier =
    formatId === '5x5' || formatId === '7x7'
      ? 'compact'
      : formatId === '8x10'
      ? 'portrait'
      : formatId === '13x11'
      ? 'grand'
      : 'standard';

  return {
    ppi,
    halfInchPx: ppi * 0.5,
    oneInchPx: ppi,
    bookWidthPx,
    bookHeightPx,
    physicalWidthIn,
    physicalHeightIn,
    sizeTier,
    overflowsStageWidth: bookWidthPx > safeW - 48,
  };
}

