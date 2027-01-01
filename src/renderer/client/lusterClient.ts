import type {
  AutosaveRecoveryMeta,
  BlurbFormatId,
  BookDiskSizeEstimate,
  BookPage,
  BookProject,
  BookSummary,
  BookThemeSelection,
  BookVersionMeta,
  CoverType,
  PaperType,
  PhotoAsset,
  PhotoBatchProgress,
  PreviewQuality,
  SaveStatus,
  SectionType,
  SpannedPhotoElement,
  ThemeId,
} from '../uiTypes';
import { legacyThemeIdToSelection, resolveBookTheme } from '@shared/themePacks';
import { countPlacedPhotos } from '@shared/versionDiff';
import { APP_VERSION } from '@shared/version';

export interface RendererUpdateAvailability {
  available: boolean;
  version: string;
  sizeBytes?: number;
  signed: boolean;
  manifestUrl?: string;
  bundleUrl?: string;
  reason?: string;
}

export interface RendererUpdateState {
  shellVersion: string;
  activeVersion: string;
  isHotUpdated: boolean;
  signed: boolean;
  ipcApiVersion: number;
  signatureVerificationEnabled: boolean;
  installedAtIso: string | null;
}

export interface InstallRendererUpdateResult {
  ok: boolean;
  version?: string;
  signed?: boolean;
  error?: string;
  requiresFullInstaller?: boolean;
}

export interface UpdateCheckResult {
  status: 'up-to-date' | 'update-available' | 'no-release-published' | 'offline-or-error';
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  notes?: string;
  message: string;
  checkedAtIso: string;
  rendererUpdate?: RendererUpdateAvailability;
}

export interface StartupDiagnosticCheck {
  id: string;
  label: string;
  status: 'ok' | 'warn' | 'error';
  detail: string;
  remediation?: string;
}

export interface StartupDiagnosticsReport {
  timestampIso: string;
  appVersion: string;
  platform: string;
  arch: string;
  osRelease: string;
  electronVersion: string;
  nodeVersion: string;
  isPackaged: boolean;
  appPath: string;
  booksDir: string;
  userDataDir: string;
  logsDir: string;
  logFilePath: string | null;
  overallStatus: 'ok' | 'warn' | 'error';
  checks: StartupDiagnosticCheck[];
}
import {
  BLURB_FORMATS,
  computeCoverDimensions,
  PAPER_TYPE_SPECS,
  syncAutoTocPages,
} from '../lib/blurbSpecs';
import {
  BOOK_THEMES,
  closestLegacyThemeId,
  createElementId,
  getEffectiveBookTheme,
  PAGE_TEMPLATES,
} from '../lib/themesAndTemplates';
import {
  hydrateSectionSmartText,
  type SectionSmartTextContext,
} from '../lib/templateRegistry';
import {
  createSamplePhotoAssets,
  SAMPLE_PHOTO_PACKS,
  type SamplePackId,
  type SamplePhotoPackMeta,
} from '../lib/samplePhotoLibrary';
import { createShowcaseSampleBooks } from '../lib/showcaseSampleBooks';

const STORAGE_KEY = 'lusterblurb_books_v1';

// High-fidelity built-in studio demo photography assets (ES imports for Electron file:// compatibility)
import DEMO_IMG_COAST from '../assets/images/coastal_cliff_sunrise_1797579433644.jpg';
import DEMO_IMG_MAPLE from '../assets/images/maple_bridge_autumn_1797579434598.jpg';
import DEMO_IMG_TABLE from '../assets/images/artisan_table_morning_1797579435062.jpg';
import DEMO_IMG_CABIN from '../assets/images/alpine_cabin_dusk_1797579435035.jpg';
import DEMO_IMG_GLASSHOUSE from '../assets/images/botanical_glasshouse_light_1797579435131.jpg';
import DEMO_IMG_HARBOR from '../assets/images/harbor_wooden_boats_1797579433330.jpg';

const defaultStrips = () => ({
  headerEnabled: false,
  headerText: '',
  footerEnabled: false,
  footerText: '',
  siderEnabled: false,
  siderText: '',
});

export function createDemoBookPacificLight(): BookProject {
  const theme = BOOK_THEMES['modern-gallery'];
  const w = BLURB_FORMATS['10x8'].trimWidthIn;
  const h = BLURB_FORMATS['10x8'].trimHeightIn;

  const photos: PhotoAsset[] = [
    {
      id: 'photo-coast-01',
      filename: 'IMG_4012_SeaStacks_Sunrise.jpg',
      src: DEMO_IMG_COAST,
      thumbnailSrc: DEMO_IMG_COAST,
      widthPx: 6000,
      heightPx: 3375,
      takenAt: '2026-10-04T06:42:00Z',
      fileHash: 'sha256-coast-01',
      cameraModel: 'Leica Q3 · 28mm f/4',
      sizeBytes: 8420100,
    },
    {
      id: 'photo-harbor-02',
      filename: 'IMG_4029_WoodenBoats_Mist.jpg',
      src: DEMO_IMG_HARBOR,
      thumbnailSrc: DEMO_IMG_HARBOR,
      widthPx: 4800,
      heightPx: 3600,
      takenAt: '2026-10-04T08:15:00Z',
      fileHash: 'sha256-harbor-02',
      cameraModel: 'Leica Q3 · 28mm f/2.8',
      sizeBytes: 6390400,
    },
    {
      id: 'photo-maple-03',
      filename: 'IMG_4088_CedarBridge_Maple.jpg',
      src: DEMO_IMG_MAPLE,
      thumbnailSrc: DEMO_IMG_MAPLE,
      widthPx: 4600,
      heightPx: 3450,
      takenAt: '2026-10-05T16:10:00Z',
      fileHash: 'sha256-maple-03',
      cameraModel: 'Fujifilm GFX 50S II · 45mm',
      sizeBytes: 7112000,
    },
    {
      id: 'photo-table-04',
      filename: 'IMG_4115_Sourdough_MorningLight.jpg',
      src: DEMO_IMG_TABLE,
      thumbnailSrc: DEMO_IMG_TABLE,
      widthPx: 4400,
      heightPx: 3300,
      takenAt: '2026-10-06T09:05:00Z',
      fileHash: 'sha256-table-04',
      cameraModel: 'Leica Q3 · 28mm f/2',
      sizeBytes: 5890200,
    },
    {
      id: 'photo-glasshouse-05',
      filename: 'IMG_4152_Conservatory_Sunbeams.jpg',
      src: DEMO_IMG_GLASSHOUSE,
      thumbnailSrc: DEMO_IMG_GLASSHOUSE,
      widthPx: 3600,
      heightPx: 4800,
      takenAt: '2026-10-07T10:30:00Z',
      fileHash: 'sha256-glass-05',
      cameraModel: 'Fujifilm GFX 50S II · 55mm',
      sizeBytes: 6410900,
    },
    {
      id: 'photo-cabin-06',
      filename: 'IMG_4198_AlpineCabin_Twilight.jpg',
      src: DEMO_IMG_CABIN,
      thumbnailSrc: DEMO_IMG_CABIN,
      widthPx: 4800,
      heightPx: 3600,
      takenAt: '2026-10-08T18:48:00Z',
      fileHash: 'sha256-cabin-06',
      cameraModel: 'Leica Q3 · 28mm f/1.7',
      sizeBytes: 7240300,
    },
    {
      id: 'photo-cabin-lowres-07',
      filename: 'SMS_Cabin_Crop_Preview.jpg',
      src: DEMO_IMG_CABIN,
      thumbnailSrc: DEMO_IMG_CABIN,
      widthPx: 960,
      heightPx: 720,
      takenAt: '2026-10-08T19:02:00Z',
      fileHash: 'sha256-cabin-lowres-07',
      cameraModel: 'Phone Export (Compressed)',
      sizeBytes: 248000,
    },
    {
      id: 'photo-maple-dup-08',
      filename: 'IMG_4088_CedarBridge_Copy.jpg',
      src: DEMO_IMG_MAPLE,
      thumbnailSrc: DEMO_IMG_MAPLE,
      widthPx: 4600,
      heightPx: 3450,
      takenAt: '2026-10-05T16:10:00Z',
      fileHash: 'sha256-maple-03', // Intentional duplicate hash
      cameraModel: 'Fujifilm GFX 50S II · 45mm',
      sizeBytes: 7112000,
    },
    {
      id: 'photo-harbor-unused-09',
      filename: 'IMG_4210_Harbor_SecondRoll.jpg',
      src: DEMO_IMG_HARBOR,
      thumbnailSrc: DEMO_IMG_HARBOR,
      widthPx: 5000,
      heightPx: 3750,
      takenAt: '2026-10-09T07:55:00Z',
      fileHash: 'sha256-harbor-unused-09',
      cameraModel: 'Leica Q3 · 28mm f/4',
      sizeBytes: 6812000,
    },
    {
      id: 'photo-table-unused-10',
      filename: 'IMG_4224_LinenTable_QuietNoon.jpg',
      src: DEMO_IMG_TABLE,
      thumbnailSrc: DEMO_IMG_TABLE,
      widthPx: 4500,
      heightPx: 3375,
      takenAt: '2026-10-09T12:14:00Z',
      fileHash: 'sha256-table-unused-10',
      cameraModel: 'Leica Q3 · 28mm f/2.8',
      sizeBytes: 6040500,
    },
  ];

  // Page 1 (Right solo): Copyright & Dedication
  const page1: BookPage = {
    id: 'pg-01-copyright',
    section: 'copyright',
    templateId: 'copyright-classic',
    background: { mode: 'theme-default' },
    pageNumber: { visible: false, pinOnTop: false },
    strips: defaultStrips(),
    elements: [
      {
        id: 'el-p1-title',
        type: 'text',
        rect: { x: 1.0, y: 1.4, width: w - 2.0, height: 0.7 },
        content: 'Pacific Light',
        fontFamily: theme.headingFont,
        fontSizePt: 26,
        bold: true,
        italic: false,
        underline: false,
        align: 'left',
        color: theme.textPrimary,
        role: 'title',
      },
      {
        id: 'el-p1-sub',
        type: 'text',
        rect: { x: 1.0, y: 2.15, width: w - 2.2, height: 0.55 },
        content: 'A Coastal Autumn Journal · October 2026',
        fontFamily: theme.captionFont,
        fontSizePt: 13,
        bold: false,
        italic: true,
        underline: false,
        align: 'left',
        color: theme.textMuted,
        role: 'subtitle',
      },
      {
        id: 'el-p1-copy',
        type: 'text',
        rect: { x: 1.0, y: 5.5, width: w - 2.2, height: 1.65 },
        content:
          'First Edition · Printed on ProLine Uncoated 148 gsm via Blurb PDF-to-Book.\nCopyright © 2026 Clara & Thomas Lindqvist. All photographs and notes reserved.\n\nCrafted with LusterBlurb Photo Book Studio.',
        fontFamily: theme.bodyFont,
        fontSizePt: 9.5,
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
        color: theme.textMuted,
        role: 'copyright',
      },
    ],
  };

  // Page 2 (Left): About Author
  const page2: BookPage = {
    id: 'pg-02-about',
    section: 'about-author',
    templateId: 'about-author-portrait',
    background: { mode: 'theme-default' },
    pageNumber: { visible: false, pinOnTop: false },
    strips: defaultStrips(),
    elements: [
      {
        id: 'el-p2-photo',
        type: 'photo',
        rect: { x: 0.75, y: 1.1, width: 3.65, height: 5.8 },
        photoId: 'photo-glasshouse-05',
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0,
        borderColor: theme.borderDefault,
      },
      {
        id: 'el-p2-heading',
        type: 'text',
        rect: { x: 4.9, y: 1.4, width: 4.3, height: 0.7 },
        content: 'Notes From the Road',
        fontFamily: theme.headingFont,
        fontSizePt: 22,
        bold: true,
        italic: false,
        underline: false,
        align: 'left',
        color: theme.textPrimary,
        role: 'title',
      },
      {
        id: 'el-p2-body',
        type: 'text',
        rect: { x: 4.9, y: 2.3, width: 4.3, height: 4.4 },
        content:
          'Every October we pack two cameras, wool sweaters, and a small notebook and drive north along the rain-washed headlands.\n\nThis volume gathers six quiet days between the tidepools, cedar footbridges, and the warm hearth of our rented cabin above the pines.',
        fontFamily: theme.bodyFont,
        fontSizePt: 11,
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
        color: theme.textMuted,
        role: 'body',
      },
    ],
  };

  // Page 3 (Right): Auto-Updating Table of Contents
  const page3: BookPage = {
    id: 'pg-03-toc',
    section: 'toc',
    templateId: 'toc-editorial',
    tocAutoUpdate: true,
    background: { mode: 'theme-default' },
    pageNumber: { visible: false, pinOnTop: false },
    strips: defaultStrips(),
    elements: [
      {
        id: 'el-p3-title',
        type: 'text',
        rect: { x: 1.0, y: 1.1, width: w - 2.0, height: 0.75 },
        content: 'Contents',
        fontFamily: theme.headingFont,
        fontSizePt: 26,
        bold: true,
        italic: false,
        underline: false,
        align: 'left',
        color: theme.textPrimary,
        role: 'title',
      },
      {
        id: 'el-p3-toc',
        type: 'text',
        rect: { x: 1.0, y: 2.2, width: w - 2.0, height: 4.6 },
        content: '',
        fontFamily: theme.bodyFont,
        fontSizePt: 12.5,
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
        color: theme.textPrimary,
        role: 'toc-entry',
      },
    ],
  };

  // Page 4 (Left): Subsection Divider 1
  const page4: BookPage = {
    id: 'pg-04-sub1',
    section: 'subsection',
    templateId: 'subsection-centered',
    subsectionTitle: 'I. Morning Along the Headlands',
    background: { mode: 'texture', texture: 'linen', color: '#F7F3EB' },
    pageNumber: { visible: true, pinOnTop: false },
    strips: defaultStrips(),
    elements: [
      {
        id: 'el-p4-title',
        type: 'text',
        rect: { x: 1.0, y: 3.1, width: w - 2.0, height: 0.85 },
        content: 'I. Morning Along the Headlands',
        fontFamily: theme.headingFont,
        fontSizePt: 26,
        bold: true,
        italic: false,
        underline: false,
        align: 'center',
        color: theme.textPrimary,
        role: 'title',
      },
      {
        id: 'el-p4-sub',
        type: 'text',
        rect: { x: 1.5, y: 4.15, width: w - 3.0, height: 0.65 },
        content: 'Low tide reflections, cedar bridges, and wooden boats in the harbor mist.',
        fontFamily: theme.captionFont,
        fontSizePt: 12,
        bold: false,
        italic: true,
        underline: false,
        align: 'center',
        color: theme.textMuted,
        role: 'subtitle',
      },
    ],
  };

  // Page 5 (Right): 1 Photo + Linked Caption
  const page5: BookPage = {
    id: 'pg-05-body1',
    section: 'body',
    templateId: 'body-1-captioned',
    background: { mode: 'theme-default' },
    pageNumber: { visible: true, pinOnTop: false },
    strips: {
      ...defaultStrips(),
      headerEnabled: true,
      headerText: 'PACIFIC LIGHT · HEADLANDS',
    },
    elements: [
      {
        id: 'el-p5-photo',
        type: 'photo',
        rect: { x: 0.75, y: 0.8, width: w - 1.5, height: 5.7 },
        photoId: 'photo-maple-03',
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0,
        borderColor: theme.borderDefault,
        linkedCaptionId: 'el-p5-cap',
      },
      {
        id: 'el-p5-cap',
        type: 'text',
        rect: { x: 0.75, y: 6.7, width: w - 1.5, height: 0.52 },
        content: 'Crossing the old cedar footbridge at dusk as bigleaf maples turned amber over the creek.',
        fontFamily: theme.captionFont,
        fontSizePt: 10,
        bold: false,
        italic: true,
        underline: false,
        align: 'left',
        color: theme.textMuted,
        linkedPhotoBoxId: 'el-p5-photo',
        role: 'caption',
      },
    ],
  };

  // Pages 6–7: Spanned 2-Page Panoramic Sunrise Spread!
  const page6: BookPage = {
    id: 'pg-06-span-left',
    section: 'body',
    templateId: 'blank-canvas',
    background: { mode: 'theme-default' },
    pageNumber: { visible: true, pinOnTop: true },
    strips: defaultStrips(),
    elements: [],
  };

  const page7: BookPage = {
    id: 'pg-07-span-right',
    section: 'body',
    templateId: 'blank-canvas',
    background: { mode: 'theme-default' },
    pageNumber: { visible: true, pinOnTop: true },
    strips: defaultStrips(),
    elements: [
      {
        id: 'el-p7-cap',
        type: 'text',
        rect: { x: 5.5, y: 6.95, width: 3.7, height: 0.45 },
        content: 'First light at low tide, 6:42 AM — Sea Stacks Basin',
        fontFamily: theme.captionFont,
        fontSizePt: 9.5,
        bold: false,
        italic: true,
        underline: false,
        align: 'right',
        color: '#FAFAF9',
        role: 'caption',
      },
    ],
  };

  const spannedPhotos: SpannedPhotoElement[] = [
    {
      id: 'span-06-07',
      type: 'spanned-photo',
      leftPageId: page6.id,
      rightPageId: page7.id,
      rect: { x: 0, y: 0, width: w * 2, height: h },
      photoId: 'photo-coast-01',
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 0,
      borderWidthIn: 0,
      borderColor: theme.borderDefault,
    },
  ];

  // Page 8 (Left): Subsection Divider 2
  const page8: BookPage = {
    id: 'pg-08-sub2',
    section: 'subsection',
    templateId: 'subsection-centered',
    subsectionTitle: 'II. Hearth, Table & Harbor',
    background: { mode: 'texture', texture: 'cotton', color: '#F8F5F0' },
    pageNumber: { visible: true, pinOnTop: false },
    strips: defaultStrips(),
    elements: [
      {
        id: 'el-p8-title',
        type: 'text',
        rect: { x: 1.0, y: 3.1, width: w - 2.0, height: 0.85 },
        content: 'II. Hearth, Table & Harbor',
        fontFamily: theme.headingFont,
        fontSizePt: 26,
        bold: true,
        italic: false,
        underline: false,
        align: 'center',
        color: theme.textPrimary,
        role: 'title',
      },
      {
        id: 'el-p8-sub',
        type: 'text',
        rect: { x: 1.5, y: 4.15, width: w - 3.0, height: 0.65 },
        content: 'Warm sourdough by the window, quiet moorings, and dusk among the evergreens.',
        fontFamily: theme.captionFont,
        fontSizePt: 12,
        bold: false,
        italic: true,
        underline: false,
        align: 'center',
        color: theme.textMuted,
        role: 'subtitle',
      },
    ],
  };

  // Page 9 (Right): 2 Photos Side-by-Side + Captions
  const page9: BookPage = {
    id: 'pg-09-body2',
    section: 'body',
    templateId: 'body-2-captioned',
    background: { mode: 'theme-default' },
    pageNumber: { visible: true, pinOnTop: false },
    strips: defaultStrips(),
    elements: [
      {
        id: 'el-p9-ph1',
        type: 'photo',
        rect: { x: 0.7, y: 0.9, width: 4.12, height: 5.45 },
        photoId: 'photo-table-04',
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0,
        borderColor: theme.borderDefault,
        linkedCaptionId: 'el-p9-cap1',
      },
      {
        id: 'el-p9-cap1',
        type: 'text',
        rect: { x: 0.7, y: 6.5, width: 4.12, height: 0.55 },
        content: 'Morning sourdough and dark roast after the rain cleared.',
        fontFamily: theme.captionFont,
        fontSizePt: 9.5,
        bold: false,
        italic: true,
        underline: false,
        align: 'left',
        color: theme.textMuted,
        linkedPhotoBoxId: 'el-p9-ph1',
        role: 'caption',
      },
      {
        id: 'el-p9-ph2',
        type: 'photo',
        rect: { x: 5.18, y: 0.9, width: 4.12, height: 5.45 },
        photoId: 'photo-harbor-02',
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0,
        borderColor: theme.borderDefault,
        linkedCaptionId: 'el-p9-cap2',
      },
      {
        id: 'el-p9-cap2',
        type: 'text',
        rect: { x: 5.18, y: 6.5, width: 4.12, height: 0.55 },
        content: 'Classic wooden sloops resting in glassy amber harbor reflections.',
        fontFamily: theme.captionFont,
        fontSizePt: 9.5,
        bold: false,
        italic: true,
        underline: false,
        align: 'left',
        color: theme.textMuted,
        linkedPhotoBoxId: 'el-p9-ph2',
        role: 'caption',
      },
    ],
  };

  // Page 10 (Left): 2 Photos — one intentional Low-Res photo box to demonstrate Live DPI Meter & Preflight
  const page10: BookPage = {
    id: 'pg-10-body3',
    section: 'body',
    templateId: 'body-1-gallery-framed',
    background: { mode: 'theme-default' },
    pageNumber: { visible: true, pinOnTop: false },
    strips: defaultStrips(),
    elements: [
      {
        id: 'el-p10-ph1',
        type: 'photo',
        rect: { x: 0.85, y: 0.85, width: w - 1.7, height: h - 1.7 },
        photoId: 'photo-cabin-lowres-07', // Intentional Low Res (960x720 at 8.3x6.3in => ~114 DPI)
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0.04,
        borderColor: '#D6D3D1',
      },
    ],
  };

  // Page 11 (Right): 3-Photo Feature + Pair with 1 open empty slot ready for drag & drop
  const page11: BookPage = {
    id: 'pg-11-body4',
    section: 'body',
    templateId: 'body-3-feature-left',
    background: { mode: 'theme-default' },
    pageNumber: { visible: true, pinOnTop: false },
    strips: defaultStrips(),
    elements: [
      {
        id: 'el-p11-ph1',
        type: 'photo',
        rect: { x: 0.7, y: 0.75, width: 4.7, height: 6.5 },
        photoId: 'photo-glasshouse-05',
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0,
        borderColor: theme.borderDefault,
      },
      {
        id: 'el-p11-ph2',
        type: 'photo',
        rect: { x: 5.7, y: 0.75, width: 3.6, height: 3.1 },
        photoId: 'photo-cabin-06',
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0,
        borderColor: theme.borderDefault,
      },
      {
        id: 'el-p11-ph3',
        type: 'photo',
        rect: { x: 5.7, y: 4.15, width: 3.6, height: 3.1 },
        photoId: null, // Intentionally ready for drop or preflight reminder
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0,
        borderColor: theme.borderDefault,
      },
    ],
  };

  // Page 12 (Left solo): Closing Note
  const page12: BookPage = {
    id: 'pg-12-misc',
    section: 'misc',
    templateId: 'blank-canvas',
    background: { mode: 'theme-default' },
    pageNumber: { visible: false, pinOnTop: false },
    strips: defaultStrips(),
    elements: [
      {
        id: 'el-p12-note',
        type: 'text',
        rect: { x: 1.5, y: 3.4, width: w - 3.0, height: 1.1 },
        content: 'Until the next October tide.\n— C & T',
        fontFamily: theme.captionFont,
        fontSizePt: 14,
        bold: false,
        italic: true,
        underline: false,
        align: 'center',
        color: theme.textMuted,
        role: 'subtitle',
      },
    ],
  };

  const pages = syncAutoTocPages([
    page1,
    page2,
    page3,
    page4,
    page5,
    page6,
    page7,
    page8,
    page9,
    page10,
    page11,
    page12,
  ]);

  return {
    id: 'demo-pacific-light',
    title: 'Pacific Light',
    subtitle: 'A Coastal Autumn Journal',
    author: 'Clara & Thomas Lindqvist',
    formatId: '10x8',
    coverType: 'hardcover-dust-jacket',
    paperType: 'proline-uncoated',
    themeId: 'modern-gallery',
    createdAt: '2026-10-12T10:15:00Z',
    updatedAt: '2026-12-16T18:22:00Z',
    photos,
    cover: {
      frontPhotoId: 'photo-coast-01',
      frontZoom: 1,
      frontPanX: 0,
      frontPanY: 0,
      backPhotoId: 'photo-harbor-02',
      backBlurb:
        'Six quiet autumn days along the northern headlands — sea stacks at dawn, wooden boats in harbor fog, cedar bridges, and sourdough fresh from the cabin oven.',
      frontFlapText:
        'PACIFIC LIGHT gathers fifty-two frames exposed on a misty October week between Oregon tidepools and the timber ridgelines of the Cascades.\n\nPrinted on archival ProLine Uncoated paper with generous gallery margins.',
      backFlapText:
        'ABOUT THE AUTHORS\nClara & Thomas Lindqvist are documentary photographers and lifelong photo book makers living in Portland, Oregon.',
      spineText: 'PACIFIC LIGHT  ·  LINDQVIST',
    },
    coverOverride: { enabled: false },
    pages,
    spannedPhotos,
    customLayouts: [],
    customFonts: [],
  };
}

export function createDemoBookKitchenTable(): BookProject {
  const theme = BOOK_THEMES['warm-heirloom'];
  const w = BLURB_FORMATS['8x10'].trimWidthIn;
  const h = BLURB_FORMATS['8x10'].trimHeightIn;

  const photos: PhotoAsset[] = [
    {
      id: 'kt-01',
      filename: 'Sunday_Sourdough_OakTable.jpg',
      src: DEMO_IMG_TABLE,
      thumbnailSrc: DEMO_IMG_TABLE,
      widthPx: 4400,
      heightPx: 3300,
      takenAt: '2026-11-01T09:15:00Z',
      fileHash: 'sha256-kt-01',
      cameraModel: 'Nikon Zf · 40mm f/2',
    },
    {
      id: 'kt-02',
      filename: 'Greenhouse_Herbs_Morning.jpg',
      src: DEMO_IMG_GLASSHOUSE,
      thumbnailSrc: DEMO_IMG_GLASSHOUSE,
      widthPx: 3600,
      heightPx: 4800,
      takenAt: '2026-11-02T10:05:00Z',
      fileHash: 'sha256-kt-02',
      cameraModel: 'Nikon Zf · 40mm f/2',
    },
    {
      id: 'kt-03',
      filename: 'Cabin_Evening_Supper.jpg',
      src: DEMO_IMG_CABIN,
      thumbnailSrc: DEMO_IMG_CABIN,
      widthPx: 4800,
      heightPx: 3600,
      takenAt: '2026-11-04T17:45:00Z',
      fileHash: 'sha256-kt-03',
      cameraModel: 'Nikon Zf · 40mm f/2',
    },
  ];

  const copyTpl = PAGE_TEMPLATES.find((t) => t.id === 'copyright-classic')!;
  const tocTpl = PAGE_TEMPLATES.find((t) => t.id === 'toc-editorial')!;
  const subTpl = PAGE_TEMPLATES.find((t) => t.id === 'subsection-centered')!;
  const body1Tpl = PAGE_TEMPLATES.find((t) => t.id === 'body-1-captioned')!;

  const p4Els = body1Tpl.buildElements(w, h, theme);
  if (p4Els[0].type === 'photo') p4Els[0].photoId = 'kt-01';
  if (p4Els[1].type === 'text') p4Els[1].content = 'Country loaf baked in cast iron, cooled on linen by the east window.';

  const p5Els = body1Tpl.buildElements(w, h, theme);
  if (p5Els[0].type === 'photo') p5Els[0].photoId = 'kt-02';
  if (p5Els[1].type === 'text') p5Els[1].content = 'Morning light over the conservatory ferns and potted rosemary.';

  const pages = syncAutoTocPages([
    {
      id: 'kt-p1',
      section: 'copyright',
      templateId: copyTpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: copyTpl.buildElements(w, h, theme),
    },
    {
      id: 'kt-p2',
      section: 'toc',
      templateId: tocTpl.id,
      tocAutoUpdate: true,
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: tocTpl.buildElements(w, h, theme),
    },
    {
      id: 'kt-p3',
      section: 'subsection',
      templateId: subTpl.id,
      subsectionTitle: 'Autumn Breads & Morning Coffee',
      background: { mode: 'theme-default' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: defaultStrips(),
      elements: subTpl.buildElements(w, h, theme).map((el) =>
        el.type === 'text' && el.role === 'title' ? { ...el, content: 'Autumn Breads & Morning Coffee' } : el
      ),
    },
    {
      id: 'kt-p4',
      section: 'body',
      templateId: body1Tpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: defaultStrips(),
      elements: p4Els,
    },
    {
      id: 'kt-p5',
      section: 'body',
      templateId: body1Tpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: defaultStrips(),
      elements: p5Els,
    },
    {
      id: 'kt-p6',
      section: 'misc',
      templateId: 'blank-canvas',
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: [],
    },
  ]);

  return {
    id: 'demo-kitchen-table',
    title: 'The Kitchen Table',
    subtitle: 'Family Recipes & Slow Mornings',
    author: 'Elena Sorensen',
    formatId: '8x10',
    coverType: 'hardcover-imagewrap',
    paperType: 'proline-pearl',
    themeId: 'warm-heirloom',
    createdAt: '2026-11-03T12:00:00Z',
    updatedAt: '2026-12-10T14:35:00Z',
    photos,
    cover: {
      frontPhotoId: 'kt-01',
      frontZoom: 1,
      frontPanX: 0,
      frontPanY: 0,
      backPhotoId: null,
      backBlurb: 'Heirloom loaves, handwritten notes, and Sunday mornings gathered around weathered oak.',
      frontFlapText: '',
      backFlapText: '',
      spineText: 'THE KITCHEN TABLE · SORENSEN',
    },
    coverOverride: { enabled: false },
    pages,
    spannedPhotos: [],
    customLayouts: [],
    customFonts: [],
  };
}

export interface CreateBookInput {
  draftId?: string;
  title: string;
  subtitle: string;
  author: string;
  formatId: BlurbFormatId;
  coverType: CoverType;
  paperType: PaperType;
  themeId: ThemeId;
  themeSelection?: BookThemeSelection;
  previewQuality?: PreviewQuality;
  targetPageCount?: number;
  includedSections?: Array<Exclude<SectionType, 'cover'>>;
  initialPhotos?: PhotoAsset[];
  virtualFolders?: string[];
  featuredCoverPhotoId?: string | null;
  autoPopulate?: boolean;
}

export function buildNewBookProject(input: CreateBookInput): BookProject {
  const format = BLURB_FORMATS[input.formatId];
  const w = format.trimWidthIn;
  const h = format.trimHeightIn;

  const copyTpl = PAGE_TEMPLATES.find((t) => t.id === 'copyright-classic')!;
  const tocTpl = PAGE_TEMPLATES.find((t) => t.id === 'toc-editorial')!;
  const subTpl = PAGE_TEMPLATES.find((t) => t.id === 'subsection-centered')!;
  const body1Tpl = PAGE_TEMPLATES.find((t) => t.id === 'body-1-captioned')!;
  const body2Tpl = PAGE_TEMPLATES.find((t) => t.id === 'body-2-side-by-side')!;

  const now = new Date().toISOString();
  const themeSelection = input.themeSelection ?? legacyThemeIdToSelection(input.themeId);
  const resolved = resolveBookTheme(themeSelection, input.themeId);
  const syncedThemeId = input.themeSelection
    ? closestLegacyThemeId(themeSelection)
    : input.themeId;
  const effectiveTheme = getEffectiveBookTheme({
    themeId: syncedThemeId,
    themeSelection,
  });
  const isModernStyle = themeSelection.templateFamilyId === 'modern';
  const defaultPhotoBorderW = isModernStyle ? Math.max(0.08, resolved.defaultBorderWidthIn || 0.1) : 0;
  const defaultPhotoBorderColor = isModernStyle
    ? resolved.textPrimary
    : resolved.borderDefault;

  const included = new Set<Exclude<SectionType, 'cover'>>(
    input.includedSections && input.includedSections.length > 0
      ? input.includedSections
      : ['copyright', 'toc', 'subsection', 'body']
  );

  const smartTextCtx: SectionSmartTextContext = {
    title: input.title.trim() || 'Untitled Photo Book',
    subtitle: input.subtitle.trim(),
    author: input.author.trim(),
    formatLabel: format.label,
    paperLabel: PAPER_TYPE_SPECS[input.paperType]?.label ?? input.paperType,
    headingFont: effectiveTheme.headingFont,
    bodyFont: effectiveTheme.bodyFont,
    subsectionTitle: 'Photos',
    subsectionSubtitle: '',
  };

  const builtPages: BookPage[] = [];
  if (included.has('title-page')) {
    const titleTpl = PAGE_TEMPLATES.find((t) => t.id === 'title-page-classic') ?? body1Tpl;
    builtPages.push({
      id: createElementId('pg'),
      section: 'title-page',
      templateId: titleTpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: hydrateSectionSmartText(
        titleTpl.buildElements(w, h, effectiveTheme),
        'title-page',
        smartTextCtx
      ),
    });
  }
  if (included.has('copyright')) {
    builtPages.push({
      id: createElementId('pg'),
      section: 'copyright',
      templateId: copyTpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: hydrateSectionSmartText(
        copyTpl.buildElements(w, h, effectiveTheme),
        'copyright',
        smartTextCtx
      ),
    });
  }
  if (included.has('dedication')) {
    const dedTpl = PAGE_TEMPLATES.find((t) => t.id === 'dedication-centered') ?? body1Tpl;
    builtPages.push({
      id: createElementId('pg'),
      section: 'dedication',
      templateId: dedTpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: hydrateSectionSmartText(
        dedTpl.buildElements(w, h, effectiveTheme),
        'dedication',
        smartTextCtx
      ),
    });
  }
  if (included.has('foreword')) {
    const fwdTpl = PAGE_TEMPLATES.find((t) => t.id === 'foreword-essay') ?? body1Tpl;
    builtPages.push({
      id: createElementId('pg'),
      section: 'foreword',
      templateId: fwdTpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: hydrateSectionSmartText(
        fwdTpl.buildElements(w, h, effectiveTheme),
        'foreword',
        smartTextCtx
      ),
    });
  }
  if (included.has('about-author')) {
    const aboutTpl = PAGE_TEMPLATES.find((t) => t.id === 'about-author-portrait') ?? body1Tpl;
    builtPages.push({
      id: createElementId('pg'),
      section: 'about-author',
      templateId: aboutTpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: hydrateSectionSmartText(
        aboutTpl.buildElements(w, h, effectiveTheme),
        'about-author',
        smartTextCtx
      ),
    });
  }
  if (included.has('toc')) {
    builtPages.push({
      id: createElementId('pg'),
      section: 'toc',
      templateId: tocTpl.id,
      tocAutoUpdate: true,
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: hydrateSectionSmartText(
        tocTpl.buildElements(w, h, effectiveTheme),
        'toc',
        smartTextCtx
      ),
    });
  }
  if (included.has('subsection')) {
    builtPages.push({
      id: createElementId('pg'),
      section: 'subsection',
      templateId: subTpl.id,
      subsectionTitle: 'Photos',
      subsectionSubtitle: '',
      background: { mode: 'theme-default' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: defaultStrips(),
      elements: hydrateSectionSmartText(
        subTpl.buildElements(w, h, effectiveTheme),
        'subsection',
        smartTextCtx
      ),
    });
  }

  const photosList: PhotoAsset[] = input.initialPhotos ? [...input.initialPhotos] : [];

  const targetTotal = Math.max(4, input.targetPageCount ?? 6);
  const reserveTail = (included.has('colophon') ? 1 : 0) + (included.has('index') ? 1 : 0);
  let bodyPhotoCursor = 0;

  while (builtPages.length + reserveTail < targetTotal) {
    const useTwo = builtPages.length % 2 === 1;
    const tpl = useTwo ? body2Tpl : body1Tpl;
    const els = tpl.buildElements(w, h, effectiveTheme).map((el) =>
      el.type === 'photo'
        ? {
            ...el,
            borderWidthIn: defaultPhotoBorderW,
            borderColor: defaultPhotoBorderColor,
          }
        : el
    );
    if (input.autoPopulate && bodyPhotoCursor < photosList.length) {
      for (const el of els) {
        if (el.type === 'photo' && bodyPhotoCursor < photosList.length) {
          el.photoId = photosList[bodyPhotoCursor++].id;
        }
      }
    }
    builtPages.push({
      id: createElementId('pg'),
      section: 'body',
      templateId: tpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: defaultStrips(),
      elements: els,
    });
  }

  if (included.has('colophon')) {
    const colTpl = PAGE_TEMPLATES.find((t) => t.id === 'colophon-gear-notes') ?? body1Tpl;
    builtPages.push({
      id: createElementId('pg'),
      section: 'colophon',
      templateId: colTpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: hydrateSectionSmartText(
        colTpl.buildElements(w, h, effectiveTheme),
        'colophon',
        smartTextCtx
      ),
    });
  }

  if (included.has('index')) {
    const indexTpl = PAGE_TEMPLATES.find((t) => t.id === 'index-columns') ?? tocTpl;
    builtPages.push({
      id: createElementId('pg'),
      section: 'index',
      templateId: indexTpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: defaultStrips(),
      elements: hydrateSectionSmartText(
        indexTpl.buildElements(w, h, effectiveTheme),
        'index',
        smartTextCtx
      ),
    });
  }

  const pages = syncAutoTocPages(builtPages);

  return {
    id: input.draftId || createElementId('book'),
    title: input.title.trim() || 'Untitled Photo Book',
    subtitle: input.subtitle.trim(),
    author: input.author.trim(),
    formatId: input.formatId,
    coverType: input.coverType,
    paperType: input.paperType,
    themeId: syncedThemeId,
    themeSelection,
    previewQuality: input.previewQuality ?? 'balanced',
    isSetupDraft: undefined,
    setupDraft: undefined,
    createdAt: now,
    updatedAt: now,
    photos: photosList,
    virtualFolders: input.virtualFolders ? [...input.virtualFolders] : [],
    cover: {
      frontPhotoId: input.featuredCoverPhotoId ?? null,
      frontZoom: 1,
      frontPanX: 0,
      frontPanY: 0,
      backPhotoId: null,
      backBlurb: input.subtitle || 'A handcrafted photo book created with BookSmith.',
      frontFlapText: `${(input.title.trim() || 'UNTITLED PHOTO BOOK').toUpperCase()}\n\nAdd your front flap jacket synopsis here.`,
      backFlapText: `ABOUT THE AUTHOR\n${input.author || 'Add an author biography here.'}`,
      spineText: input.author
        ? `${(input.title.trim() || 'UNTITLED').toUpperCase()}  ·  ${input.author.toUpperCase()}`
        : (input.title.trim() || 'UNTITLED PHOTO BOOK').toUpperCase(),
    },
    coverOverride: { enabled: false },
    pages,
    spannedPhotos: [],
    customLayouts: [],
    customFonts: [],
  };
}

function toSummary(book: BookProject): BookSummary {
  const preferredCoverId =
    book.cover.frontPhotoId ?? book.setupDraft?.featuredPhotoId ?? null;
  const coverPhoto = preferredCoverId
    ? book.photos.find((p) => p.id === preferredCoverId) ?? book.photos[0]
    : book.photos[0];
  return {
    id: book.id,
    title: book.title || 'Untitled Book Setup',
    subtitle: book.subtitle,
    author: book.author,
    formatId: book.formatId,
    coverType: book.coverType,
    paperType: book.paperType,
    themeId: book.themeId,
    themeSelection: book.themeSelection,
    pageCount: book.isSetupDraft
      ? book.setupDraft?.targetPageCount ?? Math.max(20, book.pages.length)
      : book.pages.length,
    photoCount: book.photos.length,
    latestEditionNumber: book.latestEditionNumber ?? 0,
    hasPendingRecovery: Boolean(book.pendingRecovery),
    isSetupDraft: Boolean(book.isSetupDraft),
    setupDraftTab: book.setupDraft?.lastTab,
    updatedAt: book.updatedAt,
    coverThumbnailSrc: coverPhoto?.thumbnailSrc ?? null,
  };
}

// In-memory session cache protects large local photo arrays / blob URLs from localStorage quota limits
let sessionBooksCache: BookProject[] | null = null;

function readAllBooks(): BookProject[] {
  if (sessionBooksCache) {
    return sessionBooksCache;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BookProject[];
      if (Array.isArray(parsed)) {
        sessionBooksCache = parsed;
        return parsed;
      }
    }
  } catch {
    // Fall back to empty shelf if storage is unavailable
  }
  sessionBooksCache = [];
  return [];
}

function writeAllBooks(books: BookProject[]): void {
  sessionBooksCache = books;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
  } catch {
    // Fallback: persist metadata + non-oversized entries so drafts still survive reloads
    try {
      const compact = books.map((b) => ({
        ...b,
        photos: b.photos.map((p) => ({
          ...p,
          src: p.src.startsWith('data:') && p.src.length > 12000 ? '' : p.src,
          previewSrc:
            p.previewSrc && p.previewSrc.startsWith('data:') && p.previewSrc.length > 12000
              ? ''
              : p.previewSrc,
          thumbnailSrc:
            p.thumbnailSrc.startsWith('data:') && p.thumbnailSrc.length > 12000
              ? ''
              : p.thumbnailSrc,
        })),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }
}

export interface LocalPhotoImportOptions {
  previewQuality?: PreviewQuality;
  signal?: AbortSignal;
  onProgress?: (progress: PhotoBatchProgress) => void;
  onBatch?: (batch: PhotoAsset[]) => void;
}

function previewMaxEdgeForQuality(quality: PreviewQuality): number {
  if (quality === 'high') return 2200;
  if (quality === 'performance') return 1024;
  return 1600;
}

async function renderCanvasBlobUrl(
  bitmap: ImageBitmap,
  maxEdge: number,
  jpegQuality: number
): Promise<string | null> {
  const longest = Math.max(bitmap.width, bitmap.height);
  const scale = longest > maxEdge ? maxEdge / longest : 1;
  const targetW = Math.max(1, Math.round(bitmap.width * scale));
  const targetH = Math.max(1, Math.round(bitmap.height * scale));
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const offscreen = new OffscreenCanvas(targetW, targetH);
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, targetW, targetH);
        const blob = await offscreen.convertToBlob({
          type: 'image/jpeg',
          quality: jpegQuality,
        });
        return URL.createObjectURL(blob);
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', jpegQuality)
    );
    return blob ? URL.createObjectURL(blob) : null;
  } catch {
    return null;
  }
}

async function processSingleBrowserPhotoFile(
  file: File,
  previewQuality: PreviewQuality
): Promise<PhotoAsset> {
  const objectUrl = URL.createObjectURL(file);
  let widthPx = 2400;
  let heightPx = 1800;
  let thumbnailSrc = objectUrl;
  let previewSrc = objectUrl;

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      widthPx = bitmap.width || 2400;
      heightPx = bitmap.height || 1800;
      const thumbUrl = await renderCanvasBlobUrl(bitmap, 320, 0.78);
      if (thumbUrl) thumbnailSrc = thumbUrl;
      const maxPreviewEdge = previewMaxEdgeForQuality(previewQuality);
      if (Math.max(widthPx, heightPx) > maxPreviewEdge) {
        const prevUrl = await renderCanvasBlobUrl(bitmap, maxPreviewEdge, 0.85);
        if (prevUrl) previewSrc = prevUrl;
      }
      bitmap.close();
    } catch {
      const dims = await readImageDimensions(objectUrl);
      widthPx = dims.width;
      heightPx = dims.height;
    }
  } else {
    const dims = await readImageDimensions(objectUrl);
    widthPx = dims.width;
    heightPx = dims.height;
  }

  const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? '';
  const slashIdx = relPath.lastIndexOf('/');
  const relativeFolder = slashIdx > 0 ? relPath.slice(0, slashIdx) : undefined;
  const hash = `local-${file.name.toLowerCase()}-${file.size}-${widthPx}x${heightPx}`;

  return {
    id: createElementId('ph-local'),
    filename: file.name,
    src: objectUrl,
    previewSrc,
    thumbnailSrc,
    widthPx,
    heightPx,
    takenAt: new Date(file.lastModified || Date.now()).toISOString(),
    fileHash: hash,
    sizeBytes: file.size,
    relativeFolder,
  };
}

function readImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 2400, height: img.naturalHeight || 1800 });
    img.onerror = () => resolve({ width: 2400, height: 1800 });
    img.src = url;
  });
}

interface ElectronDesktopBridge {
  isElectron?: boolean;
  getPathForFile?: (file: File) => string;
  resolveBookFolder?: (bookId: string, titleHint?: string) => Promise<string>;
  listBookSummaries?: () => Promise<Array<BookSummary & { folderPath: string }>>;
  listRawBooks?: () => Promise<Array<{ folderPath: string; project: Record<string, unknown> }>>;
  loadRawBook?: (
    bookId: string
  ) => Promise<{
    folderPath: string;
    project: Record<string, unknown>;
    recoveredFromBackup?: boolean;
    backupFilename?: string;
    hasAutosaveRecovery?: boolean;
    autosaveMeta?: AutosaveRecoveryMeta;
  } | null>;
  saveRawBook?: (
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>,
    forceBackup?: boolean
  ) => Promise<{ folderPath: string; bytesWritten?: number; backupCreated?: boolean; savedAtIso?: string }>;
  manualSaveBook?: (
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>
  ) => Promise<{ folderPath: string; saveFilePath?: string; bytesWritten?: number; backupCreated?: boolean; savedAtIso: string }>;
  writeTempAutosave?: (
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>
  ) => Promise<AutosaveRecoveryMeta>;
  clearTempAutosave?: (bookId: string) => Promise<void>;
  recoverAutosave?: (
    bookId: string
  ) => Promise<{ folderPath: string; project: Record<string, unknown> } | null>;
  relinkPhotoLibraryDialog?: (bookId: string) => Promise<Record<string, unknown> | null>;
  deleteRawBook?: (bookId: string) => Promise<void>;
  importPhotosFromFolder?: (
    folderPath: string,
    previewQuality?: PreviewQuality,
    recursive?: boolean
  ) => Promise<
    Array<{
      id: string;
      originalName: string;
      quarantinedFile: string;
      previewFile?: string;
      thumbnailFile: string;
      contentHash: string;
      widthPx: number;
      heightPx: number;
      dateTakenIso: string | null;
      importedAtIso: string;
      relativeFolder?: string;
    }>
  >;
  importPhotosFromFiles?: (
    folderPath: string,
    previewQuality?: PreviewQuality
  ) => Promise<
    Array<{
      id: string;
      originalName: string;
      quarantinedFile: string;
      previewFile?: string;
      thumbnailFile: string;
      contentHash: string;
      widthPx: number;
      heightPx: number;
      dateTakenIso: string | null;
      importedAtIso: string;
      relativeFolder?: string;
    }>
  >;
  importPhotoPaths?: (
    folderPath: string,
    droppedPaths: string[],
    previewQuality?: PreviewQuality,
    recursive?: boolean
  ) => Promise<
    Array<{
      id: string;
      originalName: string;
      quarantinedFile: string;
      previewFile?: string;
      thumbnailFile: string;
      contentHash: string;
      widthPx: number;
      heightPx: number;
      dateTakenIso: string | null;
      importedAtIso: string;
      relativeFolder?: string;
    }>
  >;
  cancelPhotoBatch?: () => Promise<void>;
  rebuildBookPreviews?: (
    bookId: string,
    photos: Array<{ id: string; quarantinedFile: string }>,
    previewQuality: PreviewQuality
  ) => Promise<{
    folderPath: string;
    rebuilt: Record<string, string>;
    failed: number;
    cancelled: boolean;
  }>;
  logRendererError?: (message: string, stack?: string) => Promise<void>;
  onPhotoBatchProgress?: (callback: (progress: PhotoBatchProgress) => void) => () => void;
  onRequestFlushBeforeClose?: (callback: () => Promise<void> | void) => () => void;
  listVersions?: (bookId: string) => Promise<BookVersionMeta[]>;
  publishEdition?: (
    bookId: string,
    notes: string,
    project: Record<string, unknown>
  ) => Promise<{ meta: BookVersionMeta; latestEditionNumber: number; project: Record<string, unknown> }>;
  createAlternateVersion?: (
    bookId: string,
    label: string,
    description: string,
    project: Record<string, unknown>
  ) => Promise<BookVersionMeta>;
  renameVersion?: (
    bookId: string,
    filename: string,
    label: string,
    description?: string
  ) => Promise<BookVersionMeta | null>;
  deleteVersion?: (bookId: string, filename: string) => Promise<void>;
  inspectVersion?: (
    bookId: string,
    filename: string
  ) => Promise<{ meta: BookVersionMeta | null; project: Record<string, unknown> } | null>;
  restoreVersion?: (
    bookId: string,
    filename: string
  ) => Promise<{ folderPath: string; project: Record<string, unknown>; backupFilename?: string } | null>;
  promoteRecoveryToMain?: (bookId: string) => Promise<Record<string, unknown> | null>;
  estimateBookDiskSize?: (bookId: string) => Promise<BookDiskSizeEstimate>;
  forkVersionToNewBook?: (
    bookId: string,
    filename: string,
    newTitle: string
  ) => Promise<{ newBookId: string; folderPath: string; project: Record<string, unknown> }>;
  checkForUpdates?: () => Promise<UpdateCheckResult>;
  getRendererUpdateState?: () => Promise<RendererUpdateState>;
  installRendererUpdate?: (
    manifestUrl: string,
    bundleUrl: string,
    reloadAfter?: boolean
  ) => Promise<InstallRendererUpdateResult>;
  confirmRendererUpdateBoot?: () => Promise<boolean>;
  rollbackRendererUpdate?: (forceBuiltIn?: boolean) => Promise<RendererUpdateState>;
  openExternalUrl?: (url: string) => Promise<boolean>;
  onOpenAboutModal?: (callback: () => void) => () => void;
  onMenuSaveBook?: (callback: () => void) => () => void;
  setWindowDirtyState?: (dirty: boolean, bookId: string | null, title?: string) => void;
  onRequestSaveForClose?: (callback: () => Promise<void> | void) => () => void;
  getStartupDiagnostics?: (refresh?: boolean) => Promise<StartupDiagnosticsReport>;
  openLogsFolder?: () => Promise<string>;
}

const BROWSER_VERSIONS_PREFIX = 'lusterblurb_versions_v1_';

interface BrowserVersionStoreItem {
  meta: BookVersionMeta;
  project: BookProject;
}

function readBrowserVersions(bookId: string): BrowserVersionStoreItem[] {
  try {
    const raw = localStorage.getItem(BROWSER_VERSIONS_PREFIX + bookId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BrowserVersionStoreItem[]) : [];
  } catch {
    return [];
  }
}

function writeBrowserVersions(bookId: string, items: BrowserVersionStoreItem[]): void {
  try {
    localStorage.setItem(BROWSER_VERSIONS_PREFIX + bookId, JSON.stringify(items));
  } catch {
    // Ignore browser quota errors
  }
}

function getDesktopBridge(): ElectronDesktopBridge | null {
  const api = (window as unknown as { lusterAPI?: ElectronDesktopBridge }).lusterAPI;
  return api?.isElectron ? api : null;
}

function toMediaUrl(bookFolderPath: string, relativeFile: string, cacheBust?: string): string {
  const params = new URLSearchParams({
    book: bookFolderPath,
    file: relativeFile,
  });
  if (cacheBust) {
    params.set('v', cacheBust);
  }
  return `luster-media://local?${params.toString()}`;
}

export interface PdfExportProgress {
  stage: 'preparing' | 'interior' | 'saving-interior' | 'cover' | 'saving-cover' | 'done';
  current: number;
  total: number;
  message: string;
}

export interface ExportResult {
  interiorFilename: string;
  coverFilename: string;
  interiorSpec: string;
  coverSpec: string;
  exportedAt: string;
  interiorPdfPath?: string;
  coverPdfPath?: string;
  interiorBytes?: number;
  coverBytes?: number;
}

export interface LoadBookWithMeta {
  book: BookProject;
  recoveredFromBackup: boolean;
  backupFilename?: string;
  hasAutosaveRecovery?: boolean;
  autosaveMeta?: AutosaveRecoveryMeta;
}

// Temporary crash-recovery autosave scheduler (NEVER overwrites official .booksmith save file)
const AUTOSAVE_DEBOUNCE_MS = 10000;
const AUTOSAVE_MAX_WAIT_MS = 60000;

let pendingBookToAutosave: BookProject | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let maxWaitTimer: ReturnType<typeof setTimeout> | null = null;
let saveStatusListener:
  | ((status: SaveStatus, saveKind?: 'manual' | 'auto', savedAtIso?: string) => void)
  | null = null;

function clearSaveTimers(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (maxWaitTimer) {
    clearTimeout(maxWaitTimer);
    maxWaitTimer = null;
  }
}

async function performTempAutosave(book: BookProject): Promise<void> {
  const bridge = getDesktopBridge();
  saveStatusListener?.('autosaving');
  try {
    if (bridge?.writeTempAutosave) {
      const meta = await bridge.writeTempAutosave(
        book.id,
        book.title,
        book as unknown as Record<string, unknown>
      );
      saveStatusListener?.('dirty', 'auto', meta.savedAtIso);
    } else {
      try {
        localStorage.setItem(`lusterblurb_autosave_${book.id}`, JSON.stringify(book));
      } catch {
        // Ignore quota errors
      }
      saveStatusListener?.('dirty', 'auto', new Date().toISOString());
    }
  } catch {
    saveStatusListener?.('dirty');
  }
}

async function performImmediateSave(
  book: BookProject,
  forceBackup = true
): Promise<BookProject> {
  const savedAtIso = new Date().toISOString();
  const updated: BookProject = {
    ...book,
    updatedAt: savedAtIso,
  };

  saveStatusListener?.('saving');
  try {
    const bridge = getDesktopBridge();
    if (bridge?.manualSaveBook) {
      await bridge.manualSaveBook(
        updated.id,
        updated.title,
        updated as unknown as Record<string, unknown>
      );
    } else if (bridge?.saveRawBook) {
      await bridge.saveRawBook(
        updated.id,
        updated.title,
        updated as unknown as Record<string, unknown>,
        forceBackup
      );
    } else {
      const books = readAllBooks();
      const idx = books.findIndex((b) => b.id === updated.id);
      if (idx >= 0) {
        books[idx] = updated;
      } else {
        books.unshift(updated);
      }
      writeAllBooks(books);
      try {
        localStorage.removeItem(`lusterblurb_autosave_${updated.id}`);
      } catch {
        // Ignore
      }
    }
    saveStatusListener?.('saved', 'manual', savedAtIso);
    return updated;
  } catch (err) {
    saveStatusListener?.('error');
    throw err;
  }
}

/**
 * Unified client adapter for BookSmith (codename: LusterBlurb).
 * - Inside Electron: persists compact atomic project.json + summary.json + 5-min gzipped backups
 *   in Documents/PhotoBooks/, and imports/optimizes 3-tier photos in worker threads.
 * - Inside a browser preview: falls back smoothly to localStorage + demo books.
 */
export const lusterClient = {
  isDesktop(): boolean {
    return getDesktopBridge() !== null;
  },

  setSaveStatusListener(
    listener: ((status: SaveStatus, saveKind?: 'manual' | 'auto', savedAtIso?: string) => void) | null
  ): void {
    saveStatusListener = listener;
  },

  scheduleSave(book: BookProject): void {
    pendingBookToAutosave = book;
    saveStatusListener?.('dirty');

    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const target = pendingBookToAutosave;
      pendingBookToAutosave = null;
      clearSaveTimers();
      if (target) {
        void performTempAutosave(target);
      }
    }, AUTOSAVE_DEBOUNCE_MS);

    if (!maxWaitTimer) {
      maxWaitTimer = setTimeout(() => {
        const target = pendingBookToAutosave;
        pendingBookToAutosave = null;
        clearSaveTimers();
        if (target) {
          void performTempAutosave(target);
        }
      }, AUTOSAVE_MAX_WAIT_MS);
    }
  },

  async flushPendingSave(forceBackup = true): Promise<void> {
    clearSaveTimers();
    const target = pendingBookToAutosave;
    if (!target) return;
    pendingBookToAutosave = null;
    await performImmediateSave(target, forceBackup);
  },

  async clearTempAutosave(bookId: string): Promise<void> {
    clearSaveTimers();
    pendingBookToAutosave = null;
    const bridge = getDesktopBridge();
    if (bridge?.clearTempAutosave) {
      await bridge.clearTempAutosave(bookId);
    } else {
      try {
        localStorage.removeItem(`lusterblurb_autosave_${bookId}`);
      } catch {
        // Ignore
      }
    }
  },

  async recoverAutosave(bookId: string): Promise<BookProject | null> {
    const bridge = getDesktopBridge();
    if (bridge?.recoverAutosave) {
      const res = await bridge.recoverAutosave(bookId);
      return res ? (res.project as unknown as BookProject) : null;
    }
    try {
      const raw = localStorage.getItem(`lusterblurb_autosave_${bookId}`);
      return raw ? (JSON.parse(raw) as BookProject) : null;
    } catch {
      return null;
    }
  },

  async relinkPhotoLibrary(bookId: string): Promise<BookProject | null> {
    const bridge = getDesktopBridge();
    if (!bridge?.relinkPhotoLibraryDialog) return null;
    const res = await bridge.relinkPhotoLibraryDialog(bookId);
    return res ? (res as unknown as BookProject) : null;
  },

  async listBooks(): Promise<BookSummary[]> {
    const bridge = getDesktopBridge();
    if (bridge?.listBookSummaries) {
      const summaries = await bridge.listBookSummaries();
      return summaries.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    }

    return readAllBooks()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(toSummary);
  },

  async loadSampleBooks(): Promise<{ addedCount: number; books: BookSummary[] }> {
    const samples = createShowcaseSampleBooks();
    const bridge = getDesktopBridge();

    if (bridge?.listBookSummaries && bridge.saveRawBook) {
      const existing = await bridge.listBookSummaries();
      const existingIds = new Set(existing.map((b) => b.id));
      let addedCount = 0;
      for (const sample of samples) {
        if (existingIds.has(sample.id)) continue;
        await bridge.saveRawBook(
          sample.id,
          sample.title,
          sample as unknown as Record<string, unknown>,
          true
        );
        addedCount += 1;
      }
      const updated = await bridge.listBookSummaries();
      return {
        addedCount,
        books: updated.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')),
      };
    }

    const current = readAllBooks();
    const existingIds = new Set(current.map((b) => b.id));
    const toAdd = samples.filter((s) => !existingIds.has(s.id));
    if (toAdd.length > 0) {
      writeAllBooks([...toAdd, ...current]);
    }
    const nextAll = readAllBooks();
    return {
      addedCount: toAdd.length,
      books: nextAll.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(toSummary),
    };
  },

  async loadBook(bookId: string): Promise<BookProject | null> {
    const meta = await this.loadBookWithMeta(bookId);
    return meta?.book ?? null;
  },

  async loadBookWithMeta(bookId: string): Promise<LoadBookWithMeta | null> {
    const bridge = getDesktopBridge();
    if (bridge?.loadRawBook) {
      const loaded = await bridge.loadRawBook(bookId);
      if (!loaded) return null;
      return {
        book: loaded.project as unknown as BookProject,
        recoveredFromBackup: Boolean(loaded.recoveredFromBackup),
        backupFilename: loaded.backupFilename,
        hasAutosaveRecovery: Boolean(loaded.hasAutosaveRecovery),
        autosaveMeta: loaded.autosaveMeta,
      };
    }

    const books = readAllBooks();
    const found = books.find((b) => b.id === bookId);
    return found ? { book: found, recoveredFromBackup: false } : null;
  },

  async saveBook(book: BookProject, forceBackup = true): Promise<BookProject> {
    clearSaveTimers();
    pendingBookToAutosave = null;
    return performImmediateSave(book, forceBackup);
  },

  async saveSetupDraft(draft: BookProject): Promise<BookProject> {
    const updated: BookProject = {
      ...draft,
      isSetupDraft: true,
      updatedAt: new Date().toISOString(),
    };
    const bridge = getDesktopBridge();
    if (bridge?.saveRawBook) {
      await bridge.saveRawBook(
        updated.id,
        updated.title || 'Untitled Book Setup',
        updated as unknown as Record<string, unknown>,
        false
      );
      return updated;
    }
    const books = readAllBooks();
    const idx = books.findIndex((b) => b.id === updated.id);
    if (idx >= 0) {
      books[idx] = updated;
    } else {
      books.unshift(updated);
    }
    writeAllBooks(books);
    return updated;
  },

  async createBook(input: CreateBookInput): Promise<BookProject> {
    const book = buildNewBookProject(input);
    return performImmediateSave(book, true);
  },

  async deleteBook(bookId: string): Promise<void> {
    if (pendingBookToAutosave?.id === bookId) {
      clearSaveTimers();
      pendingBookToAutosave = null;
    }
    const bridge = getDesktopBridge();
    if (bridge?.deleteRawBook) {
      await bridge.deleteRawBook(bookId);
      return;
    }

    const books = readAllBooks().filter((b) => b.id !== bookId);
    writeAllBooks(books);
  },

  async importPhotosViaDialog(
    bookId: string,
    bookTitle: string,
    mode: 'folder' | 'files',
    previewQuality: PreviewQuality = 'balanced',
    recursive = false
  ): Promise<PhotoAsset[]> {
    const bridge = getDesktopBridge();
    if (
      !bridge?.resolveBookFolder ||
      !bridge.importPhotosFromFolder ||
      !bridge.importPhotosFromFiles
    ) {
      return [];
    }

    const folderPath = await bridge.resolveBookFolder(bookId, bookTitle);
    const assets =
      mode === 'folder'
        ? await bridge.importPhotosFromFolder(folderPath, previewQuality, recursive)
        : await bridge.importPhotosFromFiles(folderPath, previewQuality);

    return assets.map((asset) => ({
      id: asset.id,
      filename: asset.originalName,
      src: toMediaUrl(folderPath, asset.quarantinedFile),
      previewSrc: asset.previewFile
        ? toMediaUrl(folderPath, asset.previewFile)
        : toMediaUrl(folderPath, asset.quarantinedFile),
      thumbnailSrc: toMediaUrl(folderPath, asset.thumbnailFile),
      quarantinedFile: asset.quarantinedFile,
      relativeFolder: asset.relativeFolder,
      widthPx: asset.widthPx,
      heightPx: asset.heightPx,
      takenAt: asset.dateTakenIso ?? asset.importedAtIso,
      fileHash: asset.contentHash,
    }));
  },

  getPathForDroppedFile(file: File): string {
    const bridge = getDesktopBridge();
    if (bridge?.getPathForFile) {
      const resolved = bridge.getPathForFile(file);
      if (resolved) return resolved;
    }
    return (file as File & { path?: string }).path ?? '';
  },

  async importDroppedPaths(
    bookId: string,
    bookTitle: string,
    droppedPaths: string[],
    previewQuality: PreviewQuality = 'balanced',
    recursive = true
  ): Promise<PhotoAsset[]> {
    const bridge = getDesktopBridge();
    if (!bridge?.resolveBookFolder || !bridge.importPhotoPaths || droppedPaths.length === 0) {
      return [];
    }
    const folderPath = await bridge.resolveBookFolder(bookId, bookTitle);
    const assets = await bridge.importPhotoPaths(
      folderPath,
      droppedPaths,
      previewQuality,
      recursive
    );
    return assets.map((asset) => ({
      id: asset.id,
      filename: asset.originalName,
      src: toMediaUrl(folderPath, asset.quarantinedFile),
      previewSrc: asset.previewFile
        ? toMediaUrl(folderPath, asset.previewFile)
        : toMediaUrl(folderPath, asset.quarantinedFile),
      thumbnailSrc: toMediaUrl(folderPath, asset.thumbnailFile),
      quarantinedFile: asset.quarantinedFile,
      relativeFolder: asset.relativeFolder,
      widthPx: asset.widthPx,
      heightPx: asset.heightPx,
      takenAt: asset.dateTakenIso ?? asset.importedAtIso,
      fileHash: asset.contentHash,
    }));
  },

  async cancelPhotoBatch(): Promise<void> {
    const bridge = getDesktopBridge();
    await bridge?.cancelPhotoBatch?.();
  },

  async rebuildBookPreviews(
    bookId: string,
    photos: PhotoAsset[],
    previewQuality: PreviewQuality
  ): Promise<{ updatedPreviewUrls: Record<string, string>; failed: number; cancelled: boolean }> {
    const bridge = getDesktopBridge();
    if (!bridge?.rebuildBookPreviews) {
      return { updatedPreviewUrls: {}, failed: 0, cancelled: false };
    }

    // Resolve relative quarantinedFile from explicit field or existing luster-media:// URL
    const candidates: Array<{ id: string; quarantinedFile: string }> = [];
    for (const p of photos) {
      if (p.quarantinedFile) {
        candidates.push({ id: p.id, quarantinedFile: p.quarantinedFile });
      } else if (p.src.startsWith('luster-media://')) {
        try {
          const fileParam = new URL(p.src).searchParams.get('file');
          if (fileParam) candidates.push({ id: p.id, quarantinedFile: fileParam });
        } catch {
          // Skip non-media asset
        }
      }
    }

    if (candidates.length === 0) {
      return { updatedPreviewUrls: {}, failed: 0, cancelled: false };
    }

    const res = await bridge.rebuildBookPreviews(bookId, candidates, previewQuality);
    const cacheBust = String(Date.now());
    const updatedPreviewUrls: Record<string, string> = {};
    for (const [photoId, relFile] of Object.entries(res.rebuilt)) {
      updatedPreviewUrls[photoId] = toMediaUrl(res.folderPath, relFile, cacheBust);
    }

    return {
      updatedPreviewUrls,
      failed: res.failed,
      cancelled: res.cancelled,
    };
  },

  onPhotoBatchProgress(callback: (progress: PhotoBatchProgress) => void): () => void {
    const bridge = getDesktopBridge();
    return bridge?.onPhotoBatchProgress?.(callback) ?? (() => {});
  },

  onPdfExportProgress(callback: (progress: PdfExportProgress) => void): () => void {
    const bridge = getDesktopBridge() as unknown as {
      onPdfExportProgress?: (cb: (p: PdfExportProgress) => void) => () => void;
    } | null;
    return bridge?.onPdfExportProgress?.(callback) ?? (() => {});
  },

  onRequestFlushBeforeClose(callback: () => Promise<void> | void): () => void {
    const bridge = getDesktopBridge();
    return bridge?.onRequestFlushBeforeClose?.(callback) ?? (() => {});
  },

  async logError(message: string, stack?: string): Promise<void> {
    const bridge = getDesktopBridge();
    await bridge?.logRendererError?.(message, stack);
  },

  async getStartupDiagnostics(refresh = false): Promise<StartupDiagnosticsReport | null> {
    const bridge = getDesktopBridge();
    if (!bridge?.getStartupDiagnostics) return null;
    return bridge.getStartupDiagnostics(refresh);
  },

  async openLogsFolder(): Promise<string | null> {
    const bridge = getDesktopBridge();
    if (!bridge?.openLogsFolder) return null;
    return bridge.openLogsFolder();
  },

  async checkForUpdates(): Promise<UpdateCheckResult> {
    const bridge = getDesktopBridge();
    if (bridge?.checkForUpdates) {
      return bridge.checkForUpdates();
    }
    return {
      status: 'no-release-published',
      hasUpdate: false,
      currentVersion: APP_VERSION,
      latestVersion: APP_VERSION,
      releaseUrl: 'https://github.com/Lusterpurge/LusterBlurb/releases',
      message: 'Update checking runs in the desktop app once a GitHub release is published.',
      checkedAtIso: new Date().toISOString(),
    };
  },

  async getRendererUpdateState(): Promise<RendererUpdateState | null> {
    const bridge = getDesktopBridge();
    if (!bridge?.getRendererUpdateState) return null;
    return bridge.getRendererUpdateState();
  },

  async installRendererUpdate(
    manifestUrl: string,
    bundleUrl: string,
    reloadAfter = true
  ): Promise<InstallRendererUpdateResult> {
    const bridge = getDesktopBridge();
    if (!bridge?.installRendererUpdate) {
      return { ok: false, error: 'In-app UI updates are only available in the desktop app.' };
    }
    return bridge.installRendererUpdate(manifestUrl, bundleUrl, reloadAfter);
  },

  async confirmRendererUpdateBoot(): Promise<boolean> {
    const bridge = getDesktopBridge();
    if (!bridge?.confirmRendererUpdateBoot) return false;
    return bridge.confirmRendererUpdateBoot();
  },

  async rollbackRendererUpdate(forceBuiltIn = true): Promise<RendererUpdateState | null> {
    const bridge = getDesktopBridge();
    if (!bridge?.rollbackRendererUpdate) return null;
    return bridge.rollbackRendererUpdate(forceBuiltIn);
  },

  async openExternalUrl(url: string): Promise<boolean> {
    const bridge = getDesktopBridge();
    if (bridge?.openExternalUrl) {
      return bridge.openExternalUrl(url);
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  },

  onOpenAboutModal(callback: () => void): () => void {
    const bridge = getDesktopBridge();
    return bridge?.onOpenAboutModal?.(callback) ?? (() => {});
  },

  onMenuSaveBook(callback: () => void): () => void {
    const bridge = getDesktopBridge();
    return bridge?.onMenuSaveBook?.(callback) ?? (() => {});
  },

  setWindowDirtyState(dirty: boolean, bookId: string | null, title?: string): void {
    const bridge = getDesktopBridge();
    bridge?.setWindowDirtyState?.(dirty, bookId, title);
  },

  onRequestSaveForClose(callback: () => Promise<void> | void): () => void {
    const bridge = getDesktopBridge();
    return bridge?.onRequestSaveForClose?.(callback) ?? (() => {});
  },

  // --- 3-Tier Version Management (Editions / Alternate Versions / Backups & Recovery) ---

  async listVersions(bookId: string): Promise<BookVersionMeta[]> {
    const bridge = getDesktopBridge();
    if (bridge?.listVersions) {
      return bridge.listVersions(bookId);
    }
    return readBrowserVersions(bookId)
      .map((item) => item.meta)
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  },

  async publishEdition(
    book: BookProject,
    notes: string
  ): Promise<{ meta: BookVersionMeta; latestEditionNumber: number; book: BookProject }> {
    const bridge = getDesktopBridge();
    if (bridge?.publishEdition) {
      const res = await bridge.publishEdition(
        book.id,
        notes,
        book as unknown as Record<string, unknown>
      );
      return {
        meta: res.meta,
        latestEditionNumber: res.latestEditionNumber,
        book: res.project as unknown as BookProject,
      };
    }

    const items = readBrowserVersions(book.id);
    const maxEd = items.reduce(
      (m, it) => (it.meta.kind === 'edition' && it.meta.editionNumber ? Math.max(m, it.meta.editionNumber) : m),
      book.latestEditionNumber ?? 0
    );
    const nextEdition = maxEd + 1;
    const updated: BookProject = {
      ...book,
      latestEditionNumber: nextEdition,
      pendingRecovery: undefined,
      updatedAt: new Date().toISOString(),
    };
    await performImmediateSave(updated, false);

    const filename = `edition-${nextEdition}-${Date.now()}.json.gz`;
    const meta: BookVersionMeta = {
      id: createElementId('ver'),
      filename,
      kind: 'edition',
      label: `Edition ${nextEdition}`,
      description: notes.trim() || undefined,
      editionNumber: nextEdition,
      parentEditionNumber: nextEdition > 1 ? nextEdition - 1 : undefined,
      pinned: true,
      createdAtIso: new Date().toISOString(),
      sizeBytes: JSON.stringify(updated).length,
      pageCount: updated.pages.length,
      photoCount: updated.photos.length,
      placedPhotoCount: countPlacedPhotos(updated),
      title: updated.title,
    };
    items.unshift({ meta, project: updated });
    writeBrowserVersions(book.id, items);
    return { meta, latestEditionNumber: nextEdition, book: updated };
  },

  async createAlternateVersion(
    book: BookProject,
    label: string,
    description: string
  ): Promise<BookVersionMeta> {
    const bridge = getDesktopBridge();
    if (bridge?.createAlternateVersion) {
      return bridge.createAlternateVersion(
        book.id,
        label,
        description,
        book as unknown as Record<string, unknown>
      );
    }

    const items = readBrowserVersions(book.id);
    const meta: BookVersionMeta = {
      id: createElementId('ver'),
      filename: `alt-${Date.now()}.json.gz`,
      kind: 'alternate',
      label: label.trim() || 'Alternate Version',
      description: description.trim() || undefined,
      pinned: true,
      createdAtIso: new Date().toISOString(),
      sizeBytes: JSON.stringify(book).length,
      pageCount: book.pages.length,
      photoCount: book.photos.length,
      placedPhotoCount: countPlacedPhotos(book),
      title: book.title,
    };
    items.unshift({ meta, project: book });
    writeBrowserVersions(book.id, items);
    return meta;
  },

  async renameVersion(
    bookId: string,
    filename: string,
    label: string,
    description?: string
  ): Promise<BookVersionMeta | null> {
    const bridge = getDesktopBridge();
    if (bridge?.renameVersion) {
      return bridge.renameVersion(bookId, filename, label, description);
    }
    const items = readBrowserVersions(bookId);
    let updated: BookVersionMeta | null = null;
    for (const it of items) {
      if (it.meta.filename === filename) {
        it.meta = {
          ...it.meta,
          label: label.trim() || it.meta.label,
          description: description !== undefined ? description.trim() || undefined : it.meta.description,
        };
        updated = it.meta;
      }
    }
    writeBrowserVersions(bookId, items);
    return updated;
  },

  async deleteVersion(bookId: string, filename: string): Promise<void> {
    const bridge = getDesktopBridge();
    if (bridge?.deleteVersion) {
      await bridge.deleteVersion(bookId, filename);
      return;
    }
    const items = readBrowserVersions(bookId).filter((it) => it.meta.filename !== filename);
    writeBrowserVersions(bookId, items);
  },

  async inspectVersion(
    bookId: string,
    filename: string
  ): Promise<{ meta: BookVersionMeta | null; book: BookProject } | null> {
    const bridge = getDesktopBridge();
    if (bridge?.inspectVersion) {
      const res = await bridge.inspectVersion(bookId, filename);
      return res ? { meta: res.meta, book: res.project as unknown as BookProject } : null;
    }
    const found = readBrowserVersions(bookId).find((it) => it.meta.filename === filename);
    return found ? { meta: found.meta, book: found.project } : null;
  },

  async restoreVersion(bookId: string, filename: string): Promise<BookProject | null> {
    const bridge = getDesktopBridge();
    if (bridge?.restoreVersion) {
      const res = await bridge.restoreVersion(bookId, filename);
      return res ? (res.project as unknown as BookProject) : null;
    }
    const items = readBrowserVersions(bookId);
    const found = items.find((it) => it.meta.filename === filename);
    if (!found) return null;
    const current = await this.loadBook(bookId);
    if (current) {
      items.unshift({
        meta: {
          id: createElementId('ver'),
          filename: `prerestore-${Date.now()}.json.gz`,
          kind: 'pre-restore',
          label: 'Before Restore',
          description: `Safety snapshot before restoring ${found.meta.label}`,
          pinned: true,
          createdAtIso: new Date().toISOString(),
          sizeBytes: JSON.stringify(current).length,
          pageCount: current.pages.length,
          photoCount: current.photos.length,
          placedPhotoCount: countPlacedPhotos(current),
          title: current.title,
        },
        project: current,
      });
      writeBrowserVersions(bookId, items);
    }
    const restored: BookProject = {
      ...found.project,
      updatedAt: new Date().toISOString(),
    };
    await performImmediateSave(restored, false);
    return restored;
  },

  async promoteRecoveryToMain(bookId: string): Promise<BookProject | null> {
    const bridge = getDesktopBridge();
    if (bridge?.promoteRecoveryToMain) {
      const promoted = await bridge.promoteRecoveryToMain(bookId);
      return promoted ? (promoted as unknown as BookProject) : null;
    }
    const current = await this.loadBook(bookId);
    if (!current) return null;
    const next: BookProject = { ...current, pendingRecovery: undefined };
    await performImmediateSave(next, false);
    return next;
  },

  async estimateBookDiskSize(bookId: string): Promise<BookDiskSizeEstimate> {
    const bridge = getDesktopBridge();
    if (bridge?.estimateBookDiskSize) {
      return bridge.estimateBookDiskSize(bookId);
    }
    const book = await this.loadBook(bookId);
    return {
      totalBytes: (book?.photos.length ?? 0) * 4_500_000,
      photoCount: book?.photos.length ?? 0,
      usesCopyOnWriteHint: false,
    };
  },

  async forkVersionToNewBook(
    bookId: string,
    filename: string,
    newTitle: string
  ): Promise<BookProject | null> {
    const bridge = getDesktopBridge();
    if (bridge?.forkVersionToNewBook) {
      const res = await bridge.forkVersionToNewBook(bookId, filename, newTitle);
      return res.project as unknown as BookProject;
    }

    const base =
      filename === 'current'
        ? await this.loadBook(bookId)
        : (await this.inspectVersion(bookId, filename))?.book ?? null;
    if (!base) return null;
    const now = new Date().toISOString();
    const forked: BookProject = {
      ...base,
      id: createElementId('book'),
      title: newTitle.trim() || `${base.title} (Copy)`,
      latestEditionNumber: 0,
      pendingRecovery: undefined,
      createdAt: now,
      updatedAt: now,
    };
    await performImmediateSave(forked, false);
    return forked;
  },

  getSamplePhotoPacks(): SamplePhotoPackMeta[] {
    return SAMPLE_PHOTO_PACKS;
  },

  loadSamplePhotos(
    packId: SamplePackId,
    existingPhotos: PhotoAsset[] = []
  ): { added: PhotoAsset[]; skippedCount: number } {
    return createSamplePhotoAssets(packId, existingPhotos);
  },

  async importLocalPhotos(
    files: FileList | File[],
    optionsOrCallback?:
      | LocalPhotoImportOptions
      | ((processed: number, total: number, currentFile: string) => void)
  ): Promise<PhotoAsset[]> {
    const fileArray = Array.from(files).filter((f) =>
      f.type.startsWith('image/') || /\.(jpe?g|png|webp|avif)$/i.test(f.name)
    );
    const total = fileArray.length;
    if (total === 0) return [];

    const legacyCallback =
      typeof optionsOrCallback === 'function' ? optionsOrCallback : undefined;
    const opts: LocalPhotoImportOptions =
      typeof optionsOrCallback === 'object' && optionsOrCallback
        ? optionsOrCallback
        : {};
    const previewQuality: PreviewQuality = opts.previewQuality ?? 'balanced';
    const signal = opts.signal;

    const results: PhotoAsset[] = [];
    const CONCURRENCY = 4;
    const startedAt = performance.now();
    let processed = 0;
    let succeeded = 0;
    let failed = 0;

    opts.onProgress?.({
      processed: 0,
      total,
      succeeded: 0,
      failed: 0,
      currentFile: fileArray[0]?.name ?? '',
      etaSeconds: null,
      phase: 'importing',
    });

    for (let start = 0; start < total; start += CONCURRENCY) {
      if (signal?.aborted) {
        opts.onProgress?.({
          processed,
          total,
          succeeded,
          failed,
          currentFile: '',
          etaSeconds: 0,
          phase: 'cancelled',
        });
        return results;
      }

      const slice = fileArray.slice(start, start + CONCURRENCY);
      const chunkResults: PhotoAsset[] = [];

      await Promise.all(
        slice.map(async (file) => {
          if (signal?.aborted) return;
          legacyCallback?.(processed, total, file.name);
          try {
            const asset = await processSingleBrowserPhotoFile(file, previewQuality);
            chunkResults.push(asset);
            results.push(asset);
            succeeded += 1;
          } catch {
            failed += 1;
          } finally {
            processed += 1;
            const elapsedSec = (performance.now() - startedAt) / 1000;
            const rate = processed > 0 && elapsedSec > 0.15 ? processed / elapsedSec : 0;
            const remaining = total - processed;
            const etaSeconds = rate > 0 ? Math.max(1, Math.round(remaining / rate)) : null;
            legacyCallback?.(processed, total, file.name);
            opts.onProgress?.({
              processed,
              total,
              succeeded,
              failed,
              currentFile: file.name,
              etaSeconds,
              phase: processed >= total ? 'complete' : 'importing',
            });
          }
        })
      );

      if (chunkResults.length > 0) {
        opts.onBatch?.(chunkResults);
      }

      // Yield a frame so the browser paints progress and keeps UI responsive on 300-500+ photo batches
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    opts.onProgress?.({
      processed,
      total,
      succeeded,
      failed,
      currentFile: '',
      etaSeconds: 0,
      phase: signal?.aborted ? 'cancelled' : 'complete',
    });

    return results;
  },

  async importBookProjectFile(file: File): Promise<BookProject | null> {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BookProject;
      if (!parsed || typeof parsed.title !== 'string' || !Array.isArray(parsed.pages)) {
        return null;
      }
      const imported: BookProject = {
        ...parsed,
        id: createElementId('book-imp'),
        updatedAt: new Date().toISOString(),
      };
      await this.saveBook(imported);
      return imported;
    } catch {
      return null;
    }
  },

  async exportBlurbPackage(book: BookProject): Promise<ExportResult> {
    const bridge = getDesktopBridge() as unknown as {
      exportBlurbPdfs?: (
        bookIdOrFolder: string,
        project: BookProject
      ) => Promise<ExportResult>;
    } | null;

    if (bridge?.exportBlurbPdfs) {
      return bridge.exportBlurbPdfs(book.id, book);
    }

    const format = BLURB_FORMATS[book.formatId];
    const coverDims = computeCoverDimensions(book);
    const slug = book.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'lusterblurb-book';

    const interiorFilename = `${slug}_interior_${format.id}_${book.pages.length}pp.pdf`;
    const coverFilename = `${slug}_cover_${book.coverType}.pdf`;

    const manifest = {
      generator: 'BookSmith Studio (Blurb PDF-to-Book Ready)',
      exportedAt: new Date().toISOString(),
      bookTitle: book.title,
      author: book.author,
      interiorPdf: {
        filename: interiorFilename,
        format: format.label,
        trimInches: { width: format.trimWidthIn, height: format.trimHeightIn },
        bleedInches: format.bleedIn,
        totalPages: book.pages.length,
        paperType: book.paperType,
      },
      coverPdf: {
        filename: coverFilename,
        coverType: book.coverType,
        dimensionsInches: coverDims,
        overrideApplied: book.coverOverride.enabled,
      },
    };

    // Offer a clean downloadable JSON print job ticket in browser preview
    try {
      const blob = new Blob([JSON.stringify(manifest, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}_blurb_export_manifest.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // Safe fallback in headless environments
    }

    return {
      interiorFilename,
      coverFilename,
      interiorSpec: `${format.trimWidthIn}" × ${format.trimHeightIn}" trim + ${format.bleedIn}" bleed · ${book.pages.length} pages`,
      coverSpec: `${coverDims.totalWidthIn.toFixed(3)}" × ${coverDims.heightIn.toFixed(3)}" · ${coverDims.spineWidthIn.toFixed(3)}" spine`,
      exportedAt: manifest.exportedAt,
    };
  },

  revealInFolder(targetPath: string): void {
    const bridge = getDesktopBridge() as unknown as {
      revealInFolder?: (p: string) => Promise<boolean>;
    } | null;
    if (bridge?.revealInFolder) {
      void bridge.revealInFolder(targetPath);
    }
  },
};
