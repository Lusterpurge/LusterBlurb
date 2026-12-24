import type {
  BlurbFormatId,
  BookProject,
  BookTheme,
  CoverArchetypeId,
  CoverMode,
  CoverRegion,
  CoverStudioConfig,
  CoverType,
  PageElement,
  PhotoBoxElement,
  ResolvedBookTheme,
  SectionType,
  TextBoxElement,
} from '../uiTypes';
import { BLURB_FORMATS } from './blurbSpecs';

export interface CoverHeadlineFontOption {
  name: string;
  cssFamily: string;
  category: string;
  recommendedFor: string;
}

export const COVER_HEADLINE_FONTS: CoverHeadlineFontOption[] = [
  {
    name: 'Archivo Black',
    cssFamily: "'Archivo Black', 'DM Sans', sans-serif",
    category: 'Swiss Grotesque Display',
    recommendedFor: 'Zurich Grid & architectural titles',
  },
  {
    name: 'Cormorant Garamond',
    cssFamily: "'Cormorant Garamond', Georgia, serif",
    category: 'French Monograph Serif',
    recommendedFor: 'Paris Monograph & gallery plates',
  },
  {
    name: 'Bodoni Moda',
    cssFamily: "'Bodoni Moda', 'Playfair Display', serif",
    category: 'Italian Didone Display',
    recommendedFor: 'Milanese Arch & high-contrast luxury',
  },
  {
    name: 'Bricolage Grotesque',
    cssFamily: "'Bricolage Grotesque', 'Plus Jakarta Sans', sans-serif",
    category: 'Contemporary Editorial Sans',
    recommendedFor: 'Göttingen Linen & tactile monographs',
  },
  {
    name: 'Shippori Mincho',
    cssFamily: "'Shippori Mincho', 'Cormorant Garamond', serif",
    category: 'Kyoto Editorial Mincho',
    recommendedFor: 'Kyoto Obi & tranquil Asian photobooks',
  },
  {
    name: 'Antonio',
    cssFamily: "'Antonio', 'Oswald', sans-serif",
    category: 'Architectural Condensed',
    recommendedFor: 'Tokyo Vertical & dramatic side spines',
  },
  {
    name: 'Fraunces',
    cssFamily: "'Fraunces', Georgia, serif",
    category: 'Soft Optical Serif',
    recommendedFor: 'Seoul Overlook & atmospheric travel monographs',
  },
  {
    name: 'Playfair Display',
    cssFamily: "'Playfair Display', Georgia, serif",
    category: 'Classical Display Serif',
    recommendedFor: 'Silk Road Folio & heritage editions',
  },
  {
    name: 'Libre Baskerville',
    cssFamily: "'Libre Baskerville', Georgia, serif",
    category: 'Americana Literary Serif',
    recommendedFor: 'Pacific Highway & documentary monographs',
  },
  {
    name: 'Bebas Neue',
    cssFamily: "'Bebas Neue', 'Antonio', sans-serif",
    category: 'Monumental Poster Sans',
    recommendedFor: 'Mid-Century Poster & WPA travel covers',
  },
  {
    name: 'Syne',
    cssFamily: "'Syne', 'Plus Jakarta Sans', sans-serif",
    category: 'Avant-Garde Reportage Sans',
    recommendedFor: 'Magnum Reportage & bold modern titles',
  },
  {
    name: 'Abril Fatface',
    cssFamily: "'Abril Fatface', 'Playfair Display', serif",
    category: 'Poster Fatface Serif',
    recommendedFor: 'Phaidon Split & high-impact atlases',
  },
  {
    name: 'Plus Jakarta Sans',
    cssFamily: "'Plus Jakarta Sans', sans-serif",
    category: 'Clean Editorial Sans',
    recommendedFor: 'Balanced subtitles & clean modern covers',
  },
  {
    name: 'DM Sans',
    cssFamily: "'DM Sans', sans-serif",
    category: 'Geometric Sans',
    recommendedFor: 'Minimalist Swiss & Nordic editions',
  },
  {
    name: 'Lora',
    cssFamily: "'Lora', Georgia, serif",
    category: 'Warm Book Serif',
    recommendedFor: 'Classic narrative travel essays',
  },
  {
    name: 'Caveat',
    cssFamily: "'Caveat', cursive",
    category: 'Handwritten Script',
    recommendedFor: 'Intimate personal travel notebooks',
  },
];

export function resolveCoverFontStack(fontName: string | null | undefined, fallback: string): string {
  if (!fontName) return fallback;
  const found = COVER_HEADLINE_FONTS.find((f) => f.name.toLowerCase() === fontName.toLowerCase());
  return found ? found.cssFamily : `'${fontName}', ${fallback}`;
}

export interface CoverColorPaletteOption {
  id: string;
  name: string;
  boardColor: string;
  inkColor: string;
  mutedColor: string;
  accentColor: string;
  bandColor?: string;
}

export interface CoverArchetypeDefinition {
  id: CoverArchetypeId;
  name: string;
  region: CoverRegion;
  regionLabel: string;
  origin: string;
  movement: string;
  historicalInfluence: string;
  compositionSummary: string;
  /** When true, a single panoramic photograph spans continuously across Back Cover → Spine → Front Cover. */
  wrapSpanning?: boolean;
  headlineFont: string;
  secondaryFont: string;
  headlineWeight: number;
  headlineUppercase: boolean;
  headlineLetterSpacing: string;
  preferredPalette: CoverColorPaletteOption;
  alternativePalettes: [CoverColorPaletteOption, CoverColorPaletteOption];
}

export const COVER_ARCHETYPES: CoverArchetypeDefinition[] = [
  // ── EUROPEAN (4) ────────────────────────────────────────────────────────────
  {
    id: 'zurich-grid',
    name: 'Zurich Grid',
    region: 'european',
    regionLabel: 'European',
    origin: 'Switzerland',
    movement: 'International Typographic Style',
    historicalInfluence:
      'Rooted in Josef Müller-Brockmann and Karl Gerstner’s 1950s–60s Swiss Kunsthalle exhibition catalogs, where strict mathematical grids, flush-left neo-grotesque typography, and crisp hairline rules frame photography with objective architectural clarity.',
    compositionSummary: 'Structural top grid masthead & hairline rule above a clean Swiss-margin photo plate.',
    headlineFont: 'Archivo Black',
    secondaryFont: 'DM Sans',
    headlineWeight: 400,
    headlineUppercase: true,
    headlineLetterSpacing: '-0.02em',
    preferredPalette: {
      id: 'alpine-paper',
      name: 'Alpine Paper',
      boardColor: '#F7F6F2',
      inkColor: '#141413',
      mutedColor: '#57534E',
      accentColor: '#C8281E',
    },
    alternativePalettes: [
      {
        id: 'basel-concrete',
        name: 'Basel Concrete',
        boardColor: '#E5E3DD',
        inkColor: '#18181B',
        mutedColor: '#52525B',
        accentColor: '#1D4ED8',
      },
      {
        id: 'kunsthalle-nocturne',
        name: 'Kunsthalle Nocturne',
        boardColor: '#161616',
        inkColor: '#F5F4F0',
        mutedColor: '#A1A1AA',
        accentColor: '#D97706',
      },
    ],
  },
  {
    id: 'paris-monograph',
    name: 'Paris Monograph',
    region: 'european',
    regionLabel: 'European',
    origin: 'France',
    movement: 'French Fine-Art Monographs',
    historicalInfluence:
      'Inspired by Éditions Xavier Barral and Actes Sud, treating the travel photobook as a quiet sculptural object—defined by luminous cotton paper, aristocratic classical proportions, wide tracking, and an unhurried tipped-in photographic plate.',
    compositionSummary: 'Generous cotton-paper margins framing a centered tipped-in plate and wide-tracked serif title.',
    headlineFont: 'Cormorant Garamond',
    secondaryFont: 'Lora',
    headlineWeight: 600,
    headlineUppercase: true,
    headlineLetterSpacing: '0.16em',
    preferredPalette: {
      id: 'ivory-cotton',
      name: 'Ivory Cotton',
      boardColor: '#F8F4EC',
      inkColor: '#261E18',
      mutedColor: '#6E6258',
      accentColor: '#9A6F43',
    },
    alternativePalettes: [
      {
        id: 'seine-slate',
        name: 'Seine Slate',
        boardColor: '#EAECEE',
        inkColor: '#1B222C',
        mutedColor: '#5D6673',
        accentColor: '#7C8A99',
      },
      {
        id: 'provence-linen',
        name: 'Provence Linen',
        boardColor: '#EDE6D8',
        inkColor: '#232B24',
        mutedColor: '#646B62',
        accentColor: '#A85532',
      },
    ],
  },
  {
    id: 'milanese-arch',
    name: 'Milanese Arch',
    region: 'european',
    regionLabel: 'European',
    origin: 'Italy',
    movement: 'Italian Rationalism & Grand Tour Books',
    historicalInfluence:
      'Draws from 20th-century Italian book design (Bruno Munari, Franco Maria Ricci, and Italian Touring Club editions), uniting sculpted Roman architectural arches with regal high-contrast Didone capitals and rich sun-baked pigment boards.',
    compositionSummary: 'Sculpted architectural arch portal revealing one hero photograph inside a double-ruled pigment board.',
    headlineFont: 'Bodoni Moda',
    secondaryFont: 'Plus Jakarta Sans',
    headlineWeight: 600,
    headlineUppercase: true,
    headlineLetterSpacing: '0.1em',
    preferredPalette: {
      id: 'siena-plaster',
      name: 'Siena Plaster',
      boardColor: '#EFE4D4',
      inkColor: '#1E1915',
      mutedColor: '#6D5B4B',
      accentColor: '#A44225',
    },
    alternativePalettes: [
      {
        id: 'ricci-nero',
        name: 'Ricci Nero',
        boardColor: '#151413',
        inkColor: '#F6ECD9',
        mutedColor: '#B9A78B',
        accentColor: '#C9A25B',
      },
      {
        id: 'amalfi-ultramarine',
        name: 'Amalfi Ultramarine',
        boardColor: '#1A2D4A',
        inkColor: '#F8F6F0',
        mutedColor: '#B8C5D6',
        accentColor: '#D99B43',
      },
    ],
  },
  {
    id: 'gottingen-linen',
    name: 'Göttingen Linen',
    region: 'european',
    regionLabel: 'European',
    origin: 'Germany / UK',
    movement: 'Steidl & MACK Tactile Minimalism',
    historicalInfluence:
      'Channeling Gerhard Steidl in Göttingen and MACK in London—celebrated for raw clothbound materiality, bold asymmetric edge-bleeding plates, and restrained modern typography that lets one atmospheric photograph breathe effortlessly.',
    compositionSummary: 'Tactile linen board with an off-center edge-bleeding photograph and quiet editorial side typography.',
    headlineFont: 'Bricolage Grotesque',
    secondaryFont: 'DM Sans',
    headlineWeight: 600,
    headlineUppercase: false,
    headlineLetterSpacing: '-0.02em',
    preferredPalette: {
      id: 'raw-buckram',
      name: 'Raw Buckram',
      boardColor: '#DDD7CC',
      inkColor: '#1F1E1C',
      mutedColor: '#5F5B54',
      accentColor: '#9E4B2E',
    },
    alternativePalettes: [
      {
        id: 'baltic-cloth',
        name: 'Baltic Cloth',
        boardColor: '#C9D0D4',
        inkColor: '#182128',
        mutedColor: '#4E5B65',
        accentColor: '#3B5C73',
      },
      {
        id: 'obsidian-linen',
        name: 'Obsidian Linen',
        boardColor: '#21201E',
        inkColor: '#F2EFE9',
        mutedColor: '#A6A096',
        accentColor: '#C58B43',
      },
    ],
  },

  // ── ASIAN (4) ───────────────────────────────────────────────────────────────
  {
    id: 'kyoto-obi',
    name: 'Kyoto Obi',
    region: 'asian',
    regionLabel: 'Asian',
    origin: 'Japan',
    movement: 'Japanese Photobooks & Obi Belly-Bands',
    historicalInfluence:
      'Inspired by iconic Japanese photobooks (Shomei Tomatsu, Akio Nagasawa, and classic tankōbon jacket craft), pairing an atmospheric full-bleed travel frame with a crisp horizontal washi paper belly-band (obi) and a subtle hanko-inspired seal.',
    compositionSummary: 'Full-bleed travel photograph wrapped across the lower third by a refined tactile obi sash band.',
    headlineFont: 'Shippori Mincho',
    secondaryFont: 'DM Sans',
    headlineWeight: 600,
    headlineUppercase: false,
    headlineLetterSpacing: '0.06em',
    preferredPalette: {
      id: 'washi-ink',
      name: 'Washi & Ink',
      boardColor: '#23201E',
      bandColor: '#F5EFE2',
      inkColor: '#1A1817',
      mutedColor: '#665E54',
      accentColor: '#B93122',
    },
    alternativePalettes: [
      {
        id: 'indigo-aizome',
        name: 'Indigo Aizome',
        boardColor: '#131D2B',
        bandColor: '#1D2E45',
        inkColor: '#F5F2EB',
        mutedColor: '#B8C4D4',
        accentColor: '#D4A359',
      },
      {
        id: 'sumi-charcoal',
        name: 'Sumi Charcoal',
        boardColor: '#121212',
        bandColor: '#1E1D1C',
        inkColor: '#F2F0EC',
        mutedColor: '#A8A29E',
        accentColor: '#C94432',
      },
    ],
  },
  {
    id: 'tokyo-vertical',
    name: 'Tokyo Vertical',
    region: 'asian',
    regionLabel: 'Asian',
    origin: 'Japan',
    movement: 'Postwar Japanese Avant-Garde',
    historicalInfluence:
      'Pays homage to Kohei Sugiura, Katsumi Asaba, and Provoke-era graphic masters who fused tategaki vertical typographic flow with decisive negative space (ma), creating electric contrast beside bold street and travel photography.',
    compositionSummary: 'Architectural side column with vertical rotated display title beside a tall dramatic photo crop.',
    headlineFont: 'Antonio',
    secondaryFont: 'Shippori Mincho',
    headlineWeight: 700,
    headlineUppercase: true,
    headlineLetterSpacing: '0.08em',
    preferredPalette: {
      id: 'ginza-paper',
      name: 'Ginza Paper',
      boardColor: '#FFFFFF',
      inkColor: '#111111',
      mutedColor: '#666666',
      accentColor: '#C81E2B',
    },
    alternativePalettes: [
      {
        id: 'shinjuku-midnight',
        name: 'Shinjuku Midnight',
        boardColor: '#111113',
        inkColor: '#F7F7F5',
        mutedColor: '#9C9CA6',
        accentColor: '#E59A34',
      },
      {
        id: 'moss-temple',
        name: 'Moss Temple',
        boardColor: '#233027',
        inkColor: '#F2EEE4',
        mutedColor: '#A9B6AA',
        accentColor: '#C9A159',
      },
    ],
  },
  {
    id: 'seoul-overlook',
    name: 'Seoul Overlook',
    region: 'asian',
    regionLabel: 'Asian',
    origin: 'Korea',
    movement: 'Contemporary Korean Cinema & Architectural Photobooks',
    historicalInfluence:
      'Inspired by contemporary Seoul photobooks and Korean art-house cinema monographs (Datz Press, IANN Books, and architectural print editions)—pairing an uninterrupted full-bleed travel photograph with a refined top masthead suspended over a soft atmospheric sky scrim.',
    compositionSummary:
      'Edge-to-edge full-bleed photograph anchored by a refined top hairline masthead and centered serif title across the upper sky.',
    headlineFont: 'Fraunces',
    secondaryFont: 'Plus Jakarta Sans',
    headlineWeight: 600,
    headlineUppercase: false,
    headlineLetterSpacing: '0.01em',
    preferredPalette: {
      id: 'namsan-twilight',
      name: 'Namsan Twilight',
      boardColor: '#151920',
      inkColor: '#FAF8F4',
      mutedColor: '#D4D8DF',
      accentColor: '#E0B46C',
    },
    alternativePalettes: [
      {
        id: 'bukchon-vermilion',
        name: 'Bukchon Charcoal',
        boardColor: '#1E1B18',
        inkColor: '#FCF9F4',
        mutedColor: '#D6CEC4',
        accentColor: '#D95D39',
      },
      {
        id: 'jeju-celadon',
        name: 'Jeju Slate',
        boardColor: '#18262A',
        inkColor: '#F4F7F6',
        mutedColor: '#C5D4D6',
        accentColor: '#7FB7A6',
      },
    ],
  },
  {
    id: 'silk-road-folio',
    name: 'Silk Road Folio',
    region: 'asian',
    regionLabel: 'Asian',
    origin: 'East & South Asia',
    movement: 'Archival Expedition Folios & Cartouche Framing',
    historicalInfluence:
      'Echoes heritage Asian expedition portfolios and woodblock print margins (ukiyo-e cartouche framing), nesting a single landscape inside a colored pigment border, fine inner keyline, and a dignified collector’s title cartouche.',
    compositionSummary: 'Richly bordered landscape plate with an inner keyline rule and poised top-anchored title cartouche.',
    headlineFont: 'Playfair Display',
    secondaryFont: 'Lora',
    headlineWeight: 600,
    headlineUppercase: false,
    headlineLetterSpacing: '0.03em',
    preferredPalette: {
      id: 'saffron-parchment',
      name: 'Saffron Parchment',
      boardColor: '#E8DAC2',
      bandColor: '#F9F3E7',
      inkColor: '#2A1D12',
      mutedColor: '#6D5540',
      accentColor: '#B57025',
    },
    alternativePalettes: [
      {
        id: 'lacquer-rouge',
        name: 'Lacquer Rouge',
        boardColor: '#5C1E1B',
        bandColor: '#F8F2E7',
        inkColor: '#2B1513',
        mutedColor: '#76524B',
        accentColor: '#C59A4B',
      },
      {
        id: 'himalayan-slate',
        name: 'Himalayan Slate',
        boardColor: '#2E3B46',
        bandColor: '#F4F1EA',
        inkColor: '#1E272E',
        mutedColor: '#5A6772',
        accentColor: '#B5633A',
      },
    ],
  },

  // ── AMERICAN & TRANSATLANTIC (4) ────────────────────────────────────────────
  {
    id: 'pacific-highway',
    name: 'Pacific Highway',
    region: 'american',
    regionLabel: 'American',
    origin: 'United States',
    movement: 'American Documentary & Road Monographs',
    historicalInfluence:
      'Grounded in classic American road-trip monographs (Walker Evans’ American Photographs, Stephen Shore’s Uncommon Places, and historic Aperture editions)—favoring deadpan clarity, generous archival framing, and authoritative literary serif type.',
    compositionSummary: 'Generous museum-proportioned upper photographic plate paired with understated American literary serif typography.',
    headlineFont: 'Libre Baskerville',
    secondaryFont: 'Plus Jakarta Sans',
    headlineWeight: 700,
    headlineUppercase: false,
    headlineLetterSpacing: '-0.01em',
    preferredPalette: {
      id: 'archival-bone',
      name: 'Archival Bone',
      boardColor: '#F4F0E8',
      inkColor: '#1B1917',
      mutedColor: '#635C54',
      accentColor: '#A64B2A',
    },
    alternativePalettes: [
      {
        id: 'desert-sand',
        name: 'Desert Sand',
        boardColor: '#E3D5C3',
        inkColor: '#2A1F18',
        mutedColor: '#6D5748',
        accentColor: '#9C3E22',
      },
      {
        id: 'pacific-fog',
        name: 'Pacific Fog',
        boardColor: '#DDE2E5',
        inkColor: '#17212B',
        mutedColor: '#51606E',
        accentColor: '#3F657A',
      },
    ],
  },
  {
    id: 'mid-century-poster',
    name: 'Mid-Century Poster',
    region: 'american',
    regionLabel: 'American',
    origin: 'United States',
    movement: 'American Graphic Modernism & WPA Travel',
    historicalInfluence:
      'Inspired by Saul Bass, Paul Rand, Alvin Lustig, and vintage Holiday magazine & WPA National Park travel editions—celebrating fearless condensed display mastheads, crisp horizontal rhythm, and sunlit graphic optimism.',
    compositionSummary: 'Monumental all-caps condensed display masthead spanning above a bold cropped travel frame.',
    headlineFont: 'Bebas Neue',
    secondaryFont: 'DM Sans',
    headlineWeight: 400,
    headlineUppercase: true,
    headlineLetterSpacing: '0.06em',
    preferredPalette: {
      id: 'canyon-ochre',
      name: 'Canyon Ochre',
      boardColor: '#F6EFE2',
      inkColor: '#231A14',
      mutedColor: '#6B5748',
      accentColor: '#C87D20',
    },
    alternativePalettes: [
      {
        id: 'palm-springs-cobalt',
        name: 'Palm Springs Cobalt',
        boardColor: '#FAFAFA',
        inkColor: '#133C8B',
        mutedColor: '#4E6288',
        accentColor: '#DC3F27',
      },
      {
        id: 'sequoia-pine',
        name: 'Sequoia Pine',
        boardColor: '#1E352B',
        inkColor: '#F5EBD8',
        mutedColor: '#B5C2B8',
        accentColor: '#D98A2B',
      },
    ],
  },
  {
    id: 'magnum-reportage',
    name: 'Magnum Reportage',
    region: 'american',
    regionLabel: 'American',
    origin: 'USA / Global',
    movement: 'Magnum Photos & Editorial Photojournalism',
    historicalInfluence:
      'Inspired by Magnum Photos travel and reportage monographs (Robert Frank, Elliott Erwitt, Alex Webb)—putting an unapologetic full-bleed cinematic frame front and center, anchored by a calibrated optical scrim and modern flush-left typography.',
    compositionSummary: 'Edge-to-edge full-bleed photograph with a calibrated gradient scrim and bold flush-left modern title.',
    headlineFont: 'Syne',
    secondaryFont: 'Plus Jakarta Sans',
    headlineWeight: 700,
    headlineUppercase: false,
    headlineLetterSpacing: '-0.02em',
    preferredPalette: {
      id: 'silver-gelatin',
      name: 'Silver Gelatin',
      boardColor: '#161616',
      inkColor: '#FFFFFF',
      mutedColor: '#D6D3D1',
      accentColor: '#E59A34',
    },
    alternativePalettes: [
      {
        id: 'warm-sepia',
        name: 'Warm Sepia Scrim',
        boardColor: '#261C16',
        inkColor: '#FBF5EC',
        mutedColor: '#DACBB8',
        accentColor: '#D97B48',
      },
      {
        id: 'editorial-newsprint',
        name: 'Editorial Newsprint',
        boardColor: '#16202B',
        inkColor: '#F8FAFC',
        mutedColor: '#CBD5E1',
        accentColor: '#E11D48',
      },
    ],
  },
  {
    id: 'phaidon-split',
    name: 'Phaidon Split',
    region: 'american',
    regionLabel: 'American',
    origin: 'Transatlantic',
    movement: 'Phaidon Architectural & Travel Atlases',
    historicalInfluence:
      'Modeled on Phaidon’s iconic visual atlases and monograph surveys—locking a bold saturated pigment field sharply against an edge-cropped hero photograph, automatically rotating split axis between Portrait and Landscape trims.',
    compositionSummary: 'Bold geometric color-block split (top/bottom on Portrait, left/right on Landscape & Square) with poster typography.',
    headlineFont: 'Abril Fatface',
    secondaryFont: 'DM Sans',
    headlineWeight: 400,
    headlineUppercase: false,
    headlineLetterSpacing: '0.01em',
    preferredPalette: {
      id: 'atlas-terracotta',
      name: 'Atlas Terracotta',
      boardColor: '#9E4126',
      inkColor: '#FBF6EE',
      mutedColor: '#F0D5C6',
      accentColor: '#E6B87A',
    },
    alternativePalettes: [
      {
        id: 'phaidon-cobalt',
        name: 'Phaidon Cobalt',
        boardColor: '#1B3D78',
        inkColor: '#FFFFFF',
        mutedColor: '#C9D8F0',
        accentColor: '#93C5FD',
      },
      {
        id: 'monolith-charcoal',
        name: 'Monolith Charcoal',
        boardColor: '#1D1C1A',
        inkColor: '#F8F6F2',
        mutedColor: '#B5B0A8',
        accentColor: '#D4A048',
      },
    ],
  },
  // ── CONTINUOUS FULL-WRAP SPANNING ARCHETYPES (2) ───────────────────────────
  {
    id: 'patagonia-panorama',
    name: 'Patagonia Panorama',
    region: 'american',
    regionLabel: 'American',
    origin: 'Patagonia / Andes',
    movement: 'Panoramic Expedition Monographs',
    historicalInfluence:
      'Inspired by large-format panoramic travel editions from Aperture and Nazraeli Press, wrapping one uninterrupted horizon edge-to-edge from the back board across the spine onto the front cover so laying the book open reveals a sweeping landscape.',
    compositionSummary:
      'Single full-bleed photograph spanning Back Cover, Spine, and Front Cover continuously with calibrated editorial scrims.',
    wrapSpanning: true,
    headlineFont: 'Syne',
    secondaryFont: 'Plus Jakarta Sans',
    headlineWeight: 700,
    headlineUppercase: true,
    headlineLetterSpacing: '0.06em',
    preferredPalette: {
      id: 'fitz-roy-slate',
      name: 'Fitz Roy Slate',
      boardColor: '#131A22',
      inkColor: '#F8FAFC',
      mutedColor: '#CBD5E1',
      accentColor: '#E5A95C',
    },
    alternativePalettes: [
      {
        id: 'atacama-ochre',
        name: 'Atacama Ochre',
        boardColor: '#231A15',
        inkColor: '#FAF5EE',
        mutedColor: '#DFCBB8',
        accentColor: '#D97B48',
      },
      {
        id: 'glacier-ink',
        name: 'Glacier Ink',
        boardColor: '#0E171D',
        inkColor: '#F1F5F9',
        mutedColor: '#94A3B8',
        accentColor: '#7DD3FC',
      },
    ],
  },
  {
    id: 'nordic-frieze',
    name: 'Nordic Frieze',
    region: 'european',
    regionLabel: 'European',
    origin: 'Denmark / Sweden',
    movement: 'Scandinavian Architectural Monographs',
    historicalInfluence:
      'Rooted in Danish museum and architectural monographs (Strandberg Publishing and Louisiana editions), where a single panoramic photograph cuts a framed horizontal ribbon across back, spine, and front—balanced by serene chalk-linen margins above and below.',
    compositionSummary:
      'Framed non-full-bleed panoramic photo ribbon spanning Back Cover, Spine, and Front Cover between architectural paper margins.',
    wrapSpanning: true,
    headlineFont: 'Bricolage Grotesque',
    secondaryFont: 'DM Sans',
    headlineWeight: 600,
    headlineUppercase: false,
    headlineLetterSpacing: '-0.015em',
    preferredPalette: {
      id: 'copenhagen-chalk',
      name: 'Copenhagen Chalk',
      boardColor: '#F3F1EC',
      inkColor: '#1D232A',
      mutedColor: '#5B6470',
      accentColor: '#2F5D7C',
    },
    alternativePalettes: [
      {
        id: 'oslo-birch',
        name: 'Oslo Birch',
        boardColor: '#ECE6DA',
        inkColor: '#26211C',
        mutedColor: '#6D6257',
        accentColor: '#8B5A3C',
      },
      {
        id: 'reykjavik-basalt',
        name: 'Reykjavik Basalt',
        boardColor: '#1F2429',
        inkColor: '#F2F4F7',
        mutedColor: '#A3AEBC',
        accentColor: '#7FA8C9',
      },
    ],
  },
];

export function getCoverArchetypeById(id: CoverArchetypeId | string | undefined): CoverArchetypeDefinition {
  const normalizedId = id === 'seoul-horizon' ? 'seoul-overlook' : id;
  return COVER_ARCHETYPES.find((a) => a.id === normalizedId) ?? COVER_ARCHETYPES[0];
}

export function createDefaultCoverStudioConfig(
  book: Pick<BookProject, 'title' | 'subtitle' | 'author' | 'cover' | 'photos'>
): CoverStudioConfig {
  const defaultPhotoId = book.cover.frontPhotoId ?? book.photos[0]?.id ?? null;
  return {
    archetypeId: 'kyoto-obi',
    showTitle: true,
    showSubtitle: Boolean(book.subtitle?.trim()),
    showAuthor: Boolean(book.author?.trim()),
    showEdition: false,
    editionLabel: new Date().getFullYear().toString(),
    photoId: defaultPhotoId,
    usePhoto: true,
    photoZoom: Math.max(1, book.cover.frontZoom || 1),
    photoPanX: book.cover.frontPanX || 0,
    photoPanY: book.cover.frontPanY || 0,
    showSpine: true,
    spineAllCaps: Boolean(book.cover.spineAllCaps),
    showBackBlurb: true,
    showBackPhoto: Boolean(book.cover.backPhotoId),
    backPhotoId: book.cover.backPhotoId ?? null,
    showFlaps: true,
    overlayElements: [],
    paletteMode: 'preferred',
    headlineFontOverride: null,
  };
}

export function getEffectiveCoverMode(book: Pick<BookProject, 'cover'>): CoverMode {
  return book.cover.coverMode ?? 'studio';
}

export function getEffectiveCoverStudioConfig(
  book: Pick<BookProject, 'title' | 'subtitle' | 'author' | 'cover' | 'photos'>
): CoverStudioConfig {
  if (book.cover.studio) {
    return {
      showSpine: true,
      spineAllCaps: Boolean(book.cover.spineAllCaps),
      showBackBlurb: true,
      showFlaps: true,
      showBackPhoto: Boolean(book.cover.backPhotoId),
      backPhotoId: book.cover.backPhotoId ?? null,
      overlayElements: [],
      ...book.cover.studio,
    };
  }
  return createDefaultCoverStudioConfig(book);
}

export interface ResolvedCoverWrapText {
  spineText: string;
  backBlurb: string;
  frontFlapText: string;
  backFlapText: string;
  backPhotoId: string | null;
}

export function formatSpineText(text: string, allCaps?: boolean): string {
  return allCaps ? text.toUpperCase() : text;
}

export function resolveCoverWrapText(
  config: CoverStudioConfig,
  bookCover: {
    spineText: string;
    spineAllCaps?: boolean;
    backBlurb: string;
    frontFlapText: string;
    backFlapText: string;
    backPhotoId: string | null;
  },
  fallbackTitle: string
): ResolvedCoverWrapText {
  const showSpine = config.showSpine !== false;
  const showBackBlurb = config.showBackBlurb !== false;
  const showFlaps = config.showFlaps !== false;
  const showBackPhoto = Boolean(config.showBackPhoto);
  const spineAllCaps = Boolean(
    config.spineAllCaps !== undefined ? config.spineAllCaps : bookCover.spineAllCaps
  );

  const rawSpine =
    config.spineOverride !== undefined ? config.spineOverride : bookCover.spineText;
  const rawBack =
    config.backBlurbOverride !== undefined ? config.backBlurbOverride : bookCover.backBlurb;
  const rawFrontFlap =
    config.frontFlapOverride !== undefined
      ? config.frontFlapOverride
      : bookCover.frontFlapText;
  const rawBackFlap =
    config.backFlapOverride !== undefined ? config.backFlapOverride : bookCover.backFlapText;

  const baseSpine = showSpine ? rawSpine.trim() || fallbackTitle.trim() || 'Untitled Book' : '';

  return {
    spineText: formatSpineText(baseSpine, spineAllCaps),
    backBlurb: showBackBlurb ? rawBack : '',
    frontFlapText: showFlaps ? rawFrontFlap : '',
    backFlapText: showFlaps ? rawBackFlap : '',
    backPhotoId: showBackPhoto
      ? config.backPhotoId !== undefined
        ? config.backPhotoId
        : bookCover.backPhotoId
      : null,
  };
}

/**
 * Computes an auto-fitted spine font size (in px) so vertical spine text fits cleanly inside
 * its vertical spine container without clipping, while remaining clamped to a legible min–max range
 * and respecting the physical thickness of the spine.
 */
export function computeAutoSpineFontSizePx(options: {
  text: string;
  availableHeightPx: number;
  spineWidthPx: number;
  unit?: number;
  letterSpacingEm?: number;
  minFontPx?: number;
  maxFontPx?: number;
}): number {
  const {
    text,
    availableHeightPx,
    spineWidthPx,
    unit = 1,
    letterSpacingEm = 0.1,
    minFontPx,
    maxFontPx,
  } = options;

  const thicknessCap = Math.max(5.5, spineWidthPx * 0.56);
  const resolvedMax = Math.max(
    5.5,
    Math.min(maxFontPx ?? 14 * Math.max(0.35, unit), thicknessCap)
  );
  const resolvedMin = Math.min(
    resolvedMax,
    Math.max(5, minFontPx ?? 5.5 * Math.max(0.5, unit))
  );

  const trimmed = text.trim();
  if (!trimmed || availableHeightPx <= 0) {
    return Number(resolvedMax.toFixed(1));
  }

  // Empirical vertical advance per glyph in writing-mode: vertical-rl (accounting for wide display caps)
  const charAdvanceEm = 0.72 + letterSpacingEm;
  const usableHeightPx = availableHeightPx * 0.88;
  const fitFontPx = usableHeightPx / Math.max(1, trimmed.length * charAdvanceEm);

  const clamped = Math.max(resolvedMin, Math.min(resolvedMax, fitFontPx));
  return Number(clamped.toFixed(1));
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  return null;
}

function hexRelativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0.5;
  const linear = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function hexContrastRatio(hexA: string, hexB: string): number {
  const lA = hexRelativeLuminance(hexA);
  const lB = hexRelativeLuminance(hexB);
  const lighter = Math.max(lA, lB);
  const darker = Math.min(lA, lB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Guarantees crisp, legible ink color on the book's spine, back cover, and dust-jacket flaps.
 * Needed for band/cartouche designs (e.g. Kyoto Obi, Silk Road Folio) where front `inkColor`
 * sits on a light `bandColor` while `boardColor` is deep charcoal, indigo, or lacquer red.
 */
export function resolveReadableWrapInk(
  boardColor: string,
  preferredInk: string,
  bandColor?: string
): string {
  if (hexContrastRatio(boardColor, preferredInk) >= 4.5) {
    return preferredInk;
  }
  if (bandColor && hexContrastRatio(boardColor, bandColor) >= 4.5) {
    return bandColor;
  }
  const warmLight = '#FAF8F4';
  const richDark = '#1A1817';
  return hexContrastRatio(boardColor, warmLight) >= hexContrastRatio(boardColor, richDark)
    ? warmLight
    : richDark;
}

export interface ResolvedCoverPalette {
  boardColor: string;
  bandColor: string;
  inkColor: string;
  /** WCAG-verified readable text color for the spine, back cover, and flaps against `boardColor`. */
  wrapInkColor: string;
  mutedColor: string;
  accentColor: string;
  label: string;
}

export function resolveCoverStudioPalette(
  archetype: CoverArchetypeDefinition,
  config: CoverStudioConfig,
  bookTheme: Pick<BookTheme | ResolvedBookTheme, 'coverBg' | 'coverText' | 'pageBg' | 'textPrimary' | 'textMuted' | 'accent'>
): ResolvedCoverPalette {
  if (config.paletteMode === 'book-theme') {
    const isBandArchetype = archetype.id === 'kyoto-obi' || archetype.id === 'silk-road-folio';
    const boardColor = bookTheme.coverBg;
    const bandColor = isBandArchetype ? bookTheme.pageBg : bookTheme.coverBg;
    const inkColor = isBandArchetype ? bookTheme.textPrimary : bookTheme.coverText;
    return {
      boardColor,
      bandColor,
      inkColor,
      wrapInkColor: resolveReadableWrapInk(boardColor, bookTheme.coverText, bandColor),
      mutedColor: isBandArchetype ? bookTheme.textMuted : bookTheme.coverText,
      accentColor: bookTheme.accent,
      label: 'Book Theme',
    };
  }

  if (config.paletteMode === 'custom') {
    const fallback = archetype.preferredPalette;
    const boardColor = config.customBoardColor || fallback.boardColor;
    const bandColor = config.customBoardColor || fallback.bandColor || fallback.boardColor;
    const inkColor = config.customInkColor || fallback.inkColor;
    return {
      boardColor,
      bandColor,
      inkColor,
      wrapInkColor: resolveReadableWrapInk(boardColor, inkColor, fallback.bandColor),
      mutedColor: config.customMutedColor || config.customInkColor || fallback.mutedColor,
      accentColor: config.customAccentColor || fallback.accentColor,
      label: 'Custom Colors',
    };
  }

  if (config.paletteMode === 'alternative' && config.paletteVariantId) {
    const alt = archetype.alternativePalettes.find((p) => p.id === config.paletteVariantId);
    if (alt) {
      const bandColor = alt.bandColor ?? alt.boardColor;
      return {
        boardColor: alt.boardColor,
        bandColor,
        inkColor: alt.inkColor,
        wrapInkColor: resolveReadableWrapInk(alt.boardColor, alt.inkColor, alt.bandColor),
        mutedColor: alt.mutedColor,
        accentColor: alt.accentColor,
        label: alt.name,
      };
    }
  }

  const pref = archetype.preferredPalette;
  const bandColor = pref.bandColor ?? pref.boardColor;
  return {
    boardColor: pref.boardColor,
    bandColor,
    inkColor: pref.inkColor,
    wrapInkColor: resolveReadableWrapInk(pref.boardColor, pref.inkColor, pref.bandColor),
    mutedColor: pref.mutedColor,
    accentColor: pref.accentColor,
    label: pref.name,
  };
}

export interface ResolvedCoverStudioMetrics {
  aspectKind: 'square' | 'portrait' | 'landscape';
  aspectRatio: number;
  isCompact: boolean;
  isLarge: boolean;
  hasHinge: boolean;
  hingeInsetPct: number;
  outerPadPct: number;
  splitAxis: 'vertical' | 'horizontal';
  titleScaleFactor: number;
  displayTitle: string;
  displaySubtitle: string;
  displayAuthor: string;
  displayEdition: string;
}

export function resolveCoverStudioMetrics(
  formatId: BlurbFormatId,
  coverType: CoverType,
  config: CoverStudioConfig,
  bookMeta: { title: string; subtitle?: string; author?: string }
): ResolvedCoverStudioMetrics {
  const fmt = BLURB_FORMATS[formatId];
  const aspectRatio = fmt.trimWidthIn / fmt.trimHeightIn;
  const aspectKind: 'square' | 'portrait' | 'landscape' =
    Math.abs(aspectRatio - 1) < 0.05 ? 'square' : aspectRatio > 1 ? 'landscape' : 'portrait';
  const isCompact = fmt.trimWidthIn <= 7 && fmt.trimHeightIn <= 7;
  const isLarge = fmt.trimWidthIn >= 12 || fmt.trimHeightIn >= 12;
  const hasHinge = coverType !== 'softcover';
  // Hardcover hinge sits ~0.4-0.5 in from left edge; express as percentage of cover width
  const hingeInsetPct = hasHinge ? Math.min(8.5, Math.max(4.5, (0.45 / fmt.trimWidthIn) * 100)) : 2.5;
  const outerPadPct = isCompact ? 7.5 : isLarge ? 8.5 : 8;
  const splitAxis: 'vertical' | 'horizontal' = aspectKind === 'portrait' ? 'vertical' : 'horizontal';

  const rawTitle = (config.titleOverride !== undefined ? config.titleOverride : bookMeta.title).trim();
  const rawSub = (config.subtitleOverride !== undefined ? config.subtitleOverride : bookMeta.subtitle ?? '').trim();
  const rawAuthor = (config.authorOverride !== undefined ? config.authorOverride : bookMeta.author ?? '').trim();
  const rawEdition = (config.editionLabel ?? '').trim();

  // Gently scale down display title for very long book titles so nothing clips
  const titleLen = rawTitle.length;
  const lengthScale = titleLen > 28 ? 0.72 : titleLen > 18 ? 0.85 : titleLen > 12 ? 0.94 : 1;
  const formatScale = isCompact ? 0.9 : isLarge ? 1.06 : 1;

  return {
    aspectKind,
    aspectRatio,
    isCompact,
    isLarge,
    hasHinge,
    hingeInsetPct,
    outerPadPct,
    splitAxis,
    titleScaleFactor: Number((lengthScale * formatScale).toFixed(3)),
    displayTitle: config.showTitle ? rawTitle || 'Untitled Book' : '',
    displaySubtitle: config.showSubtitle ? rawSub : '',
    displayAuthor: config.showAuthor ? rawAuthor : '',
    displayEdition: config.showEdition ? rawEdition : '',
  };
}

// ── EXTENSIBLE SPECIAL SECTION DESIGNER STUDIO REGISTRY ───────────────────────

export interface SpecialSectionStudioRegistration {
  section: SectionType;
  studioName: string;
  tagline: string;
  enabled: boolean;
}

export const SPECIAL_SECTION_STUDIOS: SpecialSectionStudioRegistration[] = [
  {
    section: 'cover',
    studioName: 'Cover Designer Studio',
    tagline: '14 researched international full-wrap art & travel photobook covers',
    enabled: true,
  },
];

export function getStudioRegistrationForSection(
  section: SectionType
): SpecialSectionStudioRegistration | null {
  return SPECIAL_SECTION_STUDIOS.find((s) => s.section === section && s.enabled) ?? null;
}

export interface CoverWrapDimensionsLike {
  totalWidthIn: number;
  heightIn: number;
  frontWidthIn: number;
  backWidthIn: number;
  spineWidthIn: number;
  flapWidthIn: number;
  hasFlaps: boolean;
}

/**
 * Converts a Cover Designer Studio configuration into movable/resizable PhotoBoxElement and
 * TextBoxElement objects placed in full-wrap coordinates (0 .. totalWidthIn, 0 .. heightIn),
 * while preserving the archetype's decorative bands, borders, and rules as a fixed `backdropStudio`.
 */
export function convertStudioCoverToElements(
  config: CoverStudioConfig,
  book: Pick<BookProject, 'title' | 'subtitle' | 'author' | 'formatId' | 'coverType' | 'cover'>,
  coverDims: CoverWrapDimensionsLike,
  bookTheme: Pick<
    BookTheme | ResolvedBookTheme,
    'coverBg' | 'coverText' | 'pageBg' | 'textPrimary' | 'textMuted' | 'accent' | 'headingFont' | 'bodyFont'
  >
): {
  backdropStudio: CoverStudioConfig;
  wrapElements: PageElement[];
} {
  const archetype = getCoverArchetypeById(config.archetypeId);
  const palette = resolveCoverStudioPalette(archetype, config, bookTheme);
  const metrics = resolveCoverStudioMetrics(book.formatId, book.coverType, config, {
    title: book.title,
    subtitle: book.subtitle,
    author: book.author,
  });
  const wrapText = resolveCoverWrapText(config, book.cover, book.title);

  const flapW = coverDims.hasFlaps ? coverDims.flapWidthIn : 0;
  const backX = flapW;
  const backW = coverDims.backWidthIn;
  const spineX = backX + backW;
  const spineW = coverDims.spineWidthIn;
  const frontX = spineX + spineW;
  const frontW = coverDims.frontWidthIn;
  const frontFlapX = frontX + frontW;
  const h = coverDims.heightIn;

  const titleFont = config.headlineFontOverride || archetype.headlineFont;
  const bodyFont = archetype.secondaryFont;
  const elements: PageElement[] = [];

  const round3 = (n: number) => Number(n.toFixed(3));
  const pushPhoto = (x: number, y: number, width: number, height: number, photoId: string | null) => {
    elements.push({
      id: nextCoverElId('cov-conv-photo'),
      type: 'photo',
      rect: { x: round3(x), y: round3(y), width: round3(width), height: round3(height) },
      photoId,
      zoom: config.photoZoom || 1,
      panX: config.photoPanX || 0,
      panY: config.photoPanY || 0,
      rotation: 0,
      borderWidthIn: 0,
      borderColor: 'transparent',
    });
  };

  // 1. Primary Photograph(s)
  if (config.usePhoto) {
    if (archetype.id === 'patagonia-panorama') {
      pushPhoto(backX, 0, backW + spineW + frontW, h, config.photoId);
    } else if (archetype.id === 'nordic-frieze') {
      pushPhoto(backX, h * 0.25, backW + spineW + frontW, h * 0.5, config.photoId);
    } else if (
      archetype.id === 'seoul-overlook' ||
      archetype.id === 'kyoto-obi' ||
      archetype.id === 'magnum-reportage'
    ) {
      pushPhoto(frontX, 0, frontW, h, config.photoId);
    } else if (archetype.id === 'zurich-grid') {
      pushPhoto(frontX + frontW * 0.08, h * 0.28, frontW * 0.84, h * 0.64, config.photoId);
    } else if (archetype.id === 'paris-monograph' || archetype.id === 'gottingen-linen') {
      pushPhoto(frontX + frontW * 0.16, h * 0.28, frontW * 0.68, h * 0.52, config.photoId);
    } else if (archetype.id === 'tokyo-vertical') {
      pushPhoto(frontX + frontW * 0.26, 0, frontW * 0.74, h, config.photoId);
    } else if (archetype.id === 'phaidon-split') {
      if (metrics.splitAxis === 'vertical') {
        pushPhoto(frontX, h * 0.44, frontW, h * 0.56, config.photoId);
      } else {
        pushPhoto(frontX + frontW * 0.44, 0, frontW * 0.56, h, config.photoId);
      }
    } else {
      pushPhoto(frontX + frontW * 0.12, h * 0.22, frontW * 0.76, h * 0.54, config.photoId);
    }
  }

  // Optional back vignette photo for non-wrap-spanning archetypes
  if (!archetype.wrapSpanning && wrapText.backPhotoId) {
    pushPhoto(backX + backW * 0.22, h * 0.16, backW * 0.56, h * 0.34, wrapText.backPhotoId);
  }

  // 2. Front Cover Typography
  const isTopTitle =
    archetype.id === 'seoul-overlook' ||
    archetype.id === 'zurich-grid' ||
    archetype.id === 'paris-monograph' ||
    archetype.id === 'nordic-frieze' ||
    archetype.id === 'mid-century-poster';
  const isCenteredTitle =
    archetype.id === 'seoul-overlook' ||
    archetype.id === 'paris-monograph' ||
    archetype.id === 'milanese-arch' ||
    archetype.id === 'silk-road-folio' ||
    archetype.id === 'mid-century-poster';
  const titleX =
    archetype.id === 'tokyo-vertical'
      ? frontX + frontW * 0.04
      : frontX + frontW * 0.09;
  const titleW =
    archetype.id === 'tokyo-vertical'
      ? frontW * 0.2
      : archetype.id === 'phaidon-split' && metrics.splitAxis === 'horizontal'
      ? frontW * 0.38
      : frontW * 0.82;
  const titleY = isTopTitle ? h * 0.08 : archetype.id === 'kyoto-obi' ? h * 0.64 : h * 0.68;

  if (metrics.displayTitle) {
    elements.push({
      id: nextCoverElId('cov-conv-title'),
      type: 'text',
      rect: {
        x: round3(titleX),
        y: round3(titleY),
        width: round3(titleW),
        height: round3(h * 0.14),
      },
      content: metrics.displayTitle,
      placeholder: 'Book Title',
      fontFamily: titleFont,
      fontSizePt: Math.round(28 * metrics.titleScaleFactor),
      bold: archetype.headlineWeight >= 600,
      italic: false,
      underline: false,
      align: isCenteredTitle ? 'center' : 'left',
      color: palette.inkColor,
      role: 'title',
    });
  }

  if (metrics.displaySubtitle) {
    elements.push({
      id: nextCoverElId('cov-conv-sub'),
      type: 'text',
      rect: {
        x: round3(titleX),
        y: round3(Math.min(h - 0.85, titleY + h * 0.13)),
        width: round3(titleW),
        height: round3(h * 0.075),
      },
      content: metrics.displaySubtitle,
      placeholder: 'Subtitle',
      fontFamily: bodyFont,
      fontSizePt: 12,
      bold: false,
      italic: archetype.id === 'paris-monograph' || archetype.id === 'silk-road-folio',
      underline: false,
      align: isCenteredTitle ? 'center' : 'left',
      color: palette.mutedColor,
      role: 'subtitle',
    });
  }

  if (metrics.displayAuthor) {
    const authorY = isTopTitle ? h * 0.86 : h * 0.87;
    elements.push({
      id: nextCoverElId('cov-conv-author'),
      type: 'text',
      rect: {
        x: round3(frontX + frontW * 0.1),
        y: round3(authorY),
        width: round3(frontW * 0.8),
        height: round3(h * 0.065),
      },
      content: metrics.displayAuthor,
      placeholder: 'Author Name',
      fontFamily: bodyFont,
      fontSizePt: 10.5,
      bold: false,
      italic: false,
      underline: false,
      align: isCenteredTitle ? 'center' : 'left',
      color: archetype.id === 'kyoto-obi' ? palette.inkColor : palette.mutedColor,
      role: 'body',
    });
  }

  // 3. Back Cover Blurb
  if (wrapText.backBlurb.trim()) {
    const backBlurbY =
      archetype.id === 'nordic-frieze'
        ? h * 0.77
        : !archetype.wrapSpanning && wrapText.backPhotoId
        ? h * 0.55
        : h * 0.36;
    elements.push({
      id: nextCoverElId('cov-conv-back-blurb'),
      type: 'text',
      rect: {
        x: round3(backX + backW * 0.14),
        y: round3(backBlurbY),
        width: round3(backW * 0.72),
        height: round3(archetype.id === 'nordic-frieze' ? h * 0.16 : h * 0.28),
      },
      content: wrapText.backBlurb,
      placeholder: 'Back cover blurb…',
      fontFamily: bodyFont,
      fontSizePt: 10,
      bold: false,
      italic: false,
      underline: false,
      align: isCenteredTitle ? 'center' : 'left',
      color: archetype.id === 'kyoto-obi' ? palette.inkColor : palette.wrapInkColor,
      role: 'body',
    });
  }

  // 4. Dust-Jacket Flaps
  if (coverDims.hasFlaps && flapW > 0.5) {
    if (wrapText.backFlapText.trim()) {
      elements.push({
        id: nextCoverElId('cov-conv-back-flap'),
        type: 'text',
        rect: {
          x: round3(flapW * 0.12),
          y: round3(h * 0.16),
          width: round3(flapW * 0.76),
          height: round3(h * 0.66),
        },
        content: wrapText.backFlapText,
        placeholder: 'Back flap biography…',
        fontFamily: bodyFont,
        fontSizePt: 9,
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
        color: palette.wrapInkColor,
        role: 'body',
      });
    }
    if (wrapText.frontFlapText.trim()) {
      elements.push({
        id: nextCoverElId('cov-conv-front-flap'),
        type: 'text',
        rect: {
          x: round3(frontFlapX + flapW * 0.12),
          y: round3(h * 0.16),
          width: round3(flapW * 0.76),
          height: round3(h * 0.66),
        },
        content: wrapText.frontFlapText,
        placeholder: 'Front flap synopsis…',
        fontFamily: bodyFont,
        fontSizePt: 9,
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
        color: palette.wrapInkColor,
        role: 'body',
      });
    }
  }

  // 5. Carry over any existing Studio overlay elements seamlessly
  if (config.overlayElements && config.overlayElements.length > 0) {
    for (const ov of config.overlayElements) {
      elements.push({ ...ov, rect: { ...ov.rect } });
    }
  }

  return {
    backdropStudio: {
      ...config,
      overlayElements: [],
    },
    wrapElements: elements,
  };
}

// ── COVER MANUAL CANVAS TEMPLATES (BASIC & MODERN) ────────────────────────────

export interface CoverManualTemplate {
  id: string;
  name: string;
  style: 'basic' | 'modern';
  photoCount: number;
  description: string;
  buildElements: (
    w: number,
    h: number,
    theme: Pick<BookTheme, 'headingFont' | 'bodyFont' | 'captionFont' | 'coverText' | 'accent' | 'borderDefault'>,
    meta: { title: string; subtitle: string; author: string; photoId: string | null }
  ) => PageElement[];
}

let coverManualUid = 500;
function nextCoverElId(prefix: string): string {
  coverManualUid += 1;
  return `${prefix}-${Date.now().toString(36)}-${coverManualUid}`;
}

export const COVER_MANUAL_TEMPLATES: CoverManualTemplate[] = [
  {
    id: 'cover-basic-full-bleed',
    name: 'Full-Bleed Title Cover',
    style: 'basic',
    photoCount: 1,
    description: 'Edge-to-edge hero photograph with lower title & author overlay',
    buildElements: (w, h, theme, meta) => {
      const padX = w * 0.09;
      return [
        {
          id: nextCoverElId('cov-photo'),
          type: 'photo',
          rect: { x: 0, y: 0, width: w, height: h },
          photoId: meta.photoId,
          zoom: 1,
          panX: 0,
          panY: 0,
          rotation: 0,
          borderWidthIn: 0,
          borderColor: 'transparent',
        },
        {
          id: nextCoverElId('cov-title'),
          type: 'text',
          rect: { x: padX, y: h * 0.68, width: w - padX * 2, height: h * 0.14 },
          content: meta.title || '',
          placeholder: 'Book Title',
          fontFamily: theme.headingFont,
          fontSizePt: 30,
          bold: true,
          italic: false,
          underline: false,
          align: 'left',
          color: '#FFFFFF',
          backgroundColor: '#000000',
          backgroundOpacity: 0.35,
          paddingIn: 0.14,
          role: 'title',
        },
        {
          id: nextCoverElId('cov-sub'),
          type: 'text',
          rect: { x: padX, y: h * 0.83, width: w - padX * 2, height: h * 0.09 },
          content: [meta.subtitle, meta.author].filter(Boolean).join(' · '),
          placeholder: 'Subtitle · Author',
          fontFamily: theme.bodyFont,
          fontSizePt: 12,
          bold: false,
          italic: false,
          underline: false,
          align: 'left',
          color: '#F5F5F4',
          role: 'subtitle',
        },
      ];
    },
  },
  {
    id: 'cover-basic-framed-plate',
    name: 'Classic Framed Plate',
    style: 'basic',
    photoCount: 1,
    description: 'Generous board margin framing a centered photo with title above and author below',
    buildElements: (w, h, theme, meta) => [
      {
        id: nextCoverElId('cov-title'),
        type: 'text',
        rect: { x: w * 0.1, y: h * 0.08, width: w * 0.8, height: h * 0.11 },
        content: meta.title || '',
        placeholder: 'Book Title',
        fontFamily: theme.headingFont,
        fontSizePt: 26,
        bold: true,
        italic: false,
        underline: false,
        align: 'center',
        color: theme.coverText,
        role: 'title',
      },
      {
        id: nextCoverElId('cov-photo'),
        type: 'photo',
        rect: { x: w * 0.14, y: h * 0.22, width: w * 0.72, height: h * 0.56 },
        photoId: meta.photoId,
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0.02,
        borderColor: theme.coverText,
      },
      {
        id: nextCoverElId('cov-author'),
        type: 'text',
        rect: { x: w * 0.14, y: h * 0.82, width: w * 0.72, height: h * 0.1 },
        content: meta.author || meta.subtitle || '',
        placeholder: 'Author or Subtitle',
        fontFamily: theme.bodyFont,
        fontSizePt: 12,
        bold: false,
        italic: true,
        underline: false,
        align: 'center',
        color: theme.coverText,
        role: 'subtitle',
      },
    ],
  },
  {
    id: 'cover-basic-minimal-type',
    name: 'Typographic Monograph',
    style: 'basic',
    photoCount: 0,
    description: 'Pure typographic cover with poised title, subtitle, and author placement',
    buildElements: (w, h, theme, meta) => [
      {
        id: nextCoverElId('cov-title'),
        type: 'text',
        rect: { x: w * 0.12, y: h * 0.3, width: w * 0.76, height: h * 0.18 },
        content: meta.title || '',
        placeholder: 'Book Title',
        fontFamily: theme.headingFont,
        fontSizePt: 34,
        bold: true,
        italic: false,
        underline: false,
        align: 'center',
        color: theme.coverText,
        role: 'title',
      },
      {
        id: nextCoverElId('cov-sub'),
        type: 'text',
        rect: { x: w * 0.16, y: h * 0.5, width: w * 0.68, height: h * 0.1 },
        content: meta.subtitle || '',
        placeholder: 'Subtitle',
        fontFamily: theme.captionFont,
        fontSizePt: 14,
        bold: false,
        italic: true,
        underline: false,
        align: 'center',
        color: theme.coverText,
        role: 'subtitle',
      },
      {
        id: nextCoverElId('cov-author'),
        type: 'text',
        rect: { x: w * 0.16, y: h * 0.8, width: w * 0.68, height: h * 0.08 },
        content: meta.author || '',
        placeholder: 'Author Name',
        fontFamily: theme.bodyFont,
        fontSizePt: 11,
        bold: false,
        italic: false,
        underline: false,
        align: 'center',
        color: theme.coverText,
        role: 'body',
      },
    ],
  },
  {
    id: 'cover-modern-bold-gallery',
    name: 'Modern · Bold Bordered Showcase',
    style: 'modern',
    photoCount: 1,
    description: 'Architectural heavy-bordered hero photograph with flush-left modern header',
    buildElements: (w, h, theme, meta) => [
      {
        id: nextCoverElId('cov-title'),
        type: 'text',
        rect: { x: w * 0.09, y: h * 0.07, width: w * 0.82, height: h * 0.12 },
        content: meta.title || '',
        placeholder: 'Book Title',
        fontFamily: 'Archivo Black',
        fontSizePt: 26,
        bold: true,
        italic: false,
        underline: false,
        align: 'left',
        color: theme.coverText,
        role: 'title',
      },
      {
        id: nextCoverElId('cov-photo'),
        type: 'photo',
        rect: { x: w * 0.09, y: h * 0.22, width: w * 0.82, height: h * 0.62 },
        photoId: meta.photoId,
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0.1,
        borderColor: theme.coverText,
      },
      {
        id: nextCoverElId('cov-author'),
        type: 'text',
        rect: { x: w * 0.09, y: h * 0.87, width: w * 0.82, height: h * 0.07 },
        content: [meta.subtitle, meta.author].filter(Boolean).join('  ·  '),
        placeholder: 'Subtitle · Author',
        fontFamily: theme.bodyFont,
        fontSizePt: 10.5,
        bold: false,
        italic: false,
        underline: false,
        align: 'right',
        color: theme.coverText,
        role: 'subtitle',
      },
    ],
  },
  {
    id: 'cover-modern-asymmetric-duo',
    name: 'Modern · Asymmetric Duo',
    style: 'modern',
    photoCount: 2,
    description: 'Editorial two-photo asymmetric pairing with bold typographic anchor',
    buildElements: (w, h, theme, meta) => [
      {
        id: nextCoverElId('cov-photo-main'),
        type: 'photo',
        rect: { x: w * 0.08, y: h * 0.08, width: w * 0.56, height: h * 0.64 },
        photoId: meta.photoId,
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0.08,
        borderColor: theme.coverText,
      },
      {
        id: nextCoverElId('cov-photo-accent'),
        type: 'photo',
        rect: { x: w * 0.68, y: h * 0.34, width: w * 0.24, height: h * 0.38 },
        photoId: null,
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0.08,
        borderColor: theme.coverText,
      },
      {
        id: nextCoverElId('cov-title'),
        type: 'text',
        rect: { x: w * 0.08, y: h * 0.76, width: w * 0.84, height: h * 0.11 },
        content: meta.title || '',
        placeholder: 'Book Title',
        fontFamily: theme.headingFont,
        fontSizePt: 24,
        bold: true,
        italic: false,
        underline: false,
        align: 'left',
        color: theme.coverText,
        role: 'title',
      },
      {
        id: nextCoverElId('cov-author'),
        type: 'text',
        rect: { x: w * 0.08, y: h * 0.88, width: w * 0.84, height: h * 0.06 },
        content: meta.author || '',
        placeholder: 'Author Name',
        fontFamily: theme.bodyFont,
        fontSizePt: 10.5,
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
        color: theme.coverText,
        role: 'subtitle',
      },
    ],
  },
  {
    id: 'cover-basic-blank',
    name: 'Blank Cover Canvas',
    style: 'basic',
    photoCount: 0,
    description: 'Clean empty cover canvas to place custom photo and text boxes freely',
    buildElements: () => [],
  },
];

export function instantiateCoverManualTemplate(
  templateId: string,
  trimWidthIn: number,
  trimHeightIn: number,
  theme: Pick<BookTheme, 'headingFont' | 'bodyFont' | 'captionFont' | 'coverText' | 'accent' | 'borderDefault'>,
  meta: { title: string; subtitle: string; author: string; photoId: string | null },
  existingElements?: PageElement[]
): PageElement[] {
  const tpl = COVER_MANUAL_TEMPLATES.find((t) => t.id === templateId) ?? COVER_MANUAL_TEMPLATES[0];
  const next = tpl.buildElements(trimWidthIn, trimHeightIn, theme, meta);

  if (!existingElements || existingElements.length === 0) {
    return next;
  }

  // Preserve placed photos and user-edited text by role when switching cover templates
  const existingPhotos = existingElements.filter(
    (el): el is PhotoBoxElement => el.type === 'photo' && el.photoId !== null
  );
  const existingTexts = existingElements.filter((el): el is TextBoxElement => el.type === 'text');
  const existingTitle = existingTexts.find((t) => t.role === 'title' && t.content.trim().length > 0)?.content;
  const existingSubtitle = existingTexts.find((t) => t.role === 'subtitle' && t.content.trim().length > 0)?.content;

  let photoIdx = 0;
  return next.map((el) => {
    if (el.type === 'photo' && photoIdx < existingPhotos.length) {
      const prev = existingPhotos[photoIdx];
      photoIdx += 1;
      return {
        ...el,
        photoId: prev.photoId,
        zoom: prev.zoom,
        panX: prev.panX,
        panY: prev.panY,
        rotation: prev.rotation,
      };
    }
    if (el.type === 'text') {
      if (el.role === 'title' && existingTitle) {
        return { ...el, content: existingTitle };
      }
      if (el.role === 'subtitle' && existingSubtitle) {
        return { ...el, content: existingSubtitle };
      }
    }
    return el;
  });
}

// ── SHORTLIST PERSISTENCE (12-DESIGN EVALUATION → CURATE ~6) ──────────────────

const SHORTLIST_STORAGE_KEY = 'booksmith:coverStudioShortlist';

export function loadCoverShortlist(): CoverArchetypeId[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SHORTLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set<string>(COVER_ARCHETYPES.map((a) => a.id));
    const migrated = parsed.map((id) => (id === 'seoul-horizon' ? 'seoul-overlook' : id));
    return Array.from(
      new Set(
        migrated.filter((id): id is CoverArchetypeId => typeof id === 'string' && validIds.has(id))
      )
    );
  } catch {
    return [];
  }
}

export function saveCoverShortlist(ids: CoverArchetypeId[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHORTLIST_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors
  }
}

export function toggleCoverShortlistId(
  current: CoverArchetypeId[],
  id: CoverArchetypeId
): CoverArchetypeId[] {
  const exists = current.includes(id);
  const next = exists ? current.filter((item) => item !== id) : [...current, id];
  saveCoverShortlist(next);
  return next;
}
