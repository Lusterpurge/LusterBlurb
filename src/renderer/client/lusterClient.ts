import type {
  BlurbFormatId,
  BookPage,
  BookProject,
  BookSummary,
  CoverType,
  PaperType,
  PhotoAsset,
  SpannedPhotoElement,
  ThemeId,
} from '../uiTypes';
import { BLURB_FORMATS, computeCoverDimensions, syncAutoTocPages } from '../lib/blurbSpecs';
import { BOOK_THEMES, createElementId, PAGE_TEMPLATES } from '../lib/themesAndTemplates';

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

function createDemoBookPacificLight(): BookProject {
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

function createDemoBookKitchenTable(): BookProject {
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
  title: string;
  subtitle: string;
  author: string;
  formatId: BlurbFormatId;
  coverType: CoverType;
  paperType: PaperType;
  themeId: ThemeId;
}

export function buildNewBookProject(input: CreateBookInput): BookProject {
  const format = BLURB_FORMATS[input.formatId];
  const theme = BOOK_THEMES[input.themeId];
  const w = format.trimWidthIn;
  const h = format.trimHeightIn;

  const copyTpl = PAGE_TEMPLATES.find((t) => t.id === 'copyright-classic')!;
  const tocTpl = PAGE_TEMPLATES.find((t) => t.id === 'toc-editorial')!;
  const subTpl = PAGE_TEMPLATES.find((t) => t.id === 'subsection-centered')!;
  const body1Tpl = PAGE_TEMPLATES.find((t) => t.id === 'body-1-captioned')!;
  const body2Tpl = PAGE_TEMPLATES.find((t) => t.id === 'body-2-side-by-side')!;

  const now = new Date().toISOString();

  const pages = syncAutoTocPages([
    {
      id: createElementId('pg'),
      section: 'copyright',
      templateId: copyTpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: copyTpl.buildElements(w, h, theme).map((el) =>
        el.type === 'text' && el.role === 'copyright'
          ? {
              ...el,
              content: `Copyright © ${new Date().getFullYear()} ${input.author || 'The Author'}. All rights reserved.\n\nFormatted for Blurb ${format.label} PDF-to-Book.`,
            }
          : el
      ),
    },
    {
      id: createElementId('pg'),
      section: 'toc',
      templateId: tocTpl.id,
      tocAutoUpdate: true,
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
      strips: defaultStrips(),
      elements: tocTpl.buildElements(w, h, theme),
    },
    {
      id: createElementId('pg'),
      section: 'subsection',
      templateId: subTpl.id,
      subsectionTitle: 'Chapter One',
      background: { mode: 'theme-default' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: defaultStrips(),
      elements: subTpl.buildElements(w, h, theme),
    },
    {
      id: createElementId('pg'),
      section: 'body',
      templateId: body1Tpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: defaultStrips(),
      elements: body1Tpl.buildElements(w, h, theme),
    },
    {
      id: createElementId('pg'),
      section: 'body',
      templateId: body2Tpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: defaultStrips(),
      elements: body2Tpl.buildElements(w, h, theme),
    },
    {
      id: createElementId('pg'),
      section: 'body',
      templateId: body1Tpl.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: defaultStrips(),
      elements: body1Tpl.buildElements(w, h, theme),
    },
  ]);

  // Seed starter demo photos so the user can immediately drag & drop in a new book too
  const starterPhotos: PhotoAsset[] = [
    {
      id: createElementId('ph-asset'),
      filename: 'Sample_SeaStacks_Sunrise.jpg',
      src: DEMO_IMG_COAST,
      thumbnailSrc: DEMO_IMG_COAST,
      widthPx: 6000,
      heightPx: 3375,
      takenAt: '2026-10-04T06:42:00Z',
      fileHash: 'sha256-sample-coast',
      cameraModel: 'Starter Sample',
    },
    {
      id: createElementId('ph-asset'),
      filename: 'Sample_CedarBridge_Autumn.jpg',
      src: DEMO_IMG_MAPLE,
      thumbnailSrc: DEMO_IMG_MAPLE,
      widthPx: 4600,
      heightPx: 3450,
      takenAt: '2026-10-05T16:10:00Z',
      fileHash: 'sha256-sample-maple',
      cameraModel: 'Starter Sample',
    },
    {
      id: createElementId('ph-asset'),
      filename: 'Sample_Harbor_Boats.jpg',
      src: DEMO_IMG_HARBOR,
      thumbnailSrc: DEMO_IMG_HARBOR,
      widthPx: 4800,
      heightPx: 3600,
      takenAt: '2026-10-06T08:15:00Z',
      fileHash: 'sha256-sample-harbor',
      cameraModel: 'Starter Sample',
    },
  ];

  return {
    id: createElementId('book'),
    title: input.title.trim(),
    subtitle: input.subtitle.trim(),
    author: input.author.trim(),
    formatId: input.formatId,
    coverType: input.coverType,
    paperType: input.paperType,
    themeId: input.themeId,
    createdAt: now,
    updatedAt: now,
    photos: starterPhotos,
    cover: {
      frontPhotoId: null,
      frontZoom: 1,
      frontPanX: 0,
      frontPanY: 0,
      backPhotoId: null,
      backBlurb: input.subtitle || 'A handcrafted photo book created with LusterBlurb.',
      frontFlapText: `${input.title.toUpperCase()}\n\nAdd your front flap jacket synopsis here.`,
      backFlapText: `ABOUT THE AUTHOR\n${input.author || 'Add an author biography here.'}`,
      spineText: input.author ? `${input.title.toUpperCase()}  ·  ${input.author.toUpperCase()}` : input.title.toUpperCase(),
    },
    coverOverride: { enabled: false },
    pages,
    spannedPhotos: [],
    customLayouts: [],
    customFonts: [],
  };
}

function toSummary(book: BookProject): BookSummary {
  const coverPhoto = book.cover.frontPhotoId
    ? book.photos.find((p) => p.id === book.cover.frontPhotoId)
    : book.photos[0];
  return {
    id: book.id,
    title: book.title,
    subtitle: book.subtitle,
    author: book.author,
    formatId: book.formatId,
    coverType: book.coverType,
    paperType: book.paperType,
    themeId: book.themeId,
    pageCount: book.pages.length,
    photoCount: book.photos.length,
    updatedAt: book.updatedAt,
    coverThumbnailSrc: coverPhoto?.thumbnailSrc ?? null,
  };
}

function readAllBooks(): BookProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BookProject[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh seeded demo books if storage is unavailable
  }
  const seeded = [createDemoBookPacificLight(), createDemoBookKitchenTable()];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
  } catch {
    // Ignore quota errors
  }
  return seeded;
}

function writeAllBooks(books: BookProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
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
  resolveBookFolder?: (bookId: string, titleHint?: string) => Promise<string>;
  listRawBooks?: () => Promise<Array<{ folderPath: string; project: Record<string, unknown> }>>;
  loadRawBook?: (
    bookId: string
  ) => Promise<{ folderPath: string; project: Record<string, unknown> } | null>;
  saveRawBook?: (
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>
  ) => Promise<{ folderPath: string }>;
  deleteRawBook?: (bookId: string) => Promise<void>;
  importPhotosFromFolder?: (folderPath: string) => Promise<
    Array<{
      id: string;
      originalName: string;
      quarantinedFile: string;
      thumbnailFile: string;
      contentHash: string;
      widthPx: number;
      heightPx: number;
      dateTakenIso: string | null;
      importedAtIso: string;
    }>
  >;
  importPhotosFromFiles?: (folderPath: string) => Promise<
    Array<{
      id: string;
      originalName: string;
      quarantinedFile: string;
      thumbnailFile: string;
      contentHash: string;
      widthPx: number;
      heightPx: number;
      dateTakenIso: string | null;
      importedAtIso: string;
    }>
  >;
}

function getDesktopBridge(): ElectronDesktopBridge | null {
  const api = (window as unknown as { lusterAPI?: ElectronDesktopBridge }).lusterAPI;
  return api?.isElectron ? api : null;
}

function toMediaUrl(bookFolderPath: string, relativeFile: string): string {
  const params = new URLSearchParams({
    book: bookFolderPath,
    file: relativeFile,
  });
  return `luster-media://local?${params.toString()}`;
}

export interface ExportResult {
  interiorFilename: string;
  coverFilename: string;
  interiorSpec: string;
  coverSpec: string;
  exportedAt: string;
}

/**
 * Unified client adapter for LusterBlurb.
 * - Inside Electron: persists books as self-contained folders in Documents/PhotoBooks/
 *   and imports photos via sharp + heic-convert + exifr + SHA-256 quarantine.
 * - Inside a browser preview: seamlessly falls back to localStorage + demo books.
 */
export const lusterClient = {
  isDesktop(): boolean {
    return getDesktopBridge() !== null;
  },

  async listBooks(): Promise<BookSummary[]> {
    const bridge = getDesktopBridge();
    if (bridge?.listRawBooks && bridge.saveRawBook) {
      let rawBooks = await bridge.listRawBooks();
      const valid = rawBooks
        .map((r) => r.project as unknown as BookProject)
        .filter((b) => b && typeof b.title === 'string' && Array.isArray(b.pages));

      // Seed starter demo books into Documents/PhotoBooks/ on very first desktop launch
      if (valid.length === 0) {
        const seeded = [createDemoBookPacificLight(), createDemoBookKitchenTable()];
        for (const book of seeded) {
          await bridge.saveRawBook(
            book.id,
            book.title,
            book as unknown as Record<string, unknown>
          );
        }
        return seeded
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .map(toSummary);
      }

      return valid
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
        .map(toSummary);
    }

    return readAllBooks()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(toSummary);
  },

  async loadBook(bookId: string): Promise<BookProject | null> {
    const bridge = getDesktopBridge();
    if (bridge?.loadRawBook) {
      const loaded = await bridge.loadRawBook(bookId);
      return loaded ? (loaded.project as unknown as BookProject) : null;
    }

    const books = readAllBooks();
    return books.find((b) => b.id === bookId) ?? null;
  },

  async saveBook(book: BookProject): Promise<BookProject> {
    const updated: BookProject = {
      ...book,
      updatedAt: new Date().toISOString(),
    };
    const bridge = getDesktopBridge();
    if (bridge?.saveRawBook) {
      await bridge.saveRawBook(
        updated.id,
        updated.title,
        updated as unknown as Record<string, unknown>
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
    const bridge = getDesktopBridge();
    if (bridge?.saveRawBook) {
      await bridge.saveRawBook(
        book.id,
        book.title,
        book as unknown as Record<string, unknown>
      );
      return book;
    }

    const books = readAllBooks();
    books.unshift(book);
    writeAllBooks(books);
    return book;
  },

  async deleteBook(bookId: string): Promise<void> {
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
    mode: 'folder' | 'files'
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
        ? await bridge.importPhotosFromFolder(folderPath)
        : await bridge.importPhotosFromFiles(folderPath);

    return assets.map((asset) => ({
      id: asset.id,
      filename: asset.originalName,
      src: toMediaUrl(folderPath, asset.quarantinedFile),
      thumbnailSrc: toMediaUrl(folderPath, asset.thumbnailFile),
      widthPx: asset.widthPx,
      heightPx: asset.heightPx,
      takenAt: asset.dateTakenIso ?? asset.importedAtIso,
      fileHash: asset.contentHash,
    }));
  },

  async importLocalPhotos(files: FileList | File[]): Promise<PhotoAsset[]> {
    const fileArray = Array.from(files).filter((f) =>
      f.type.startsWith('image/') || /\.(jpe?g|png|webp|avif)$/i.test(f.name)
    );
    const results: PhotoAsset[] = [];

    for (const file of fileArray) {
      const objectUrl = URL.createObjectURL(file);
      const dims = await readImageDimensions(objectUrl);
      const hash = `local-${file.name.toLowerCase()}-${file.size}-${dims.width}x${dims.height}`;
      results.push({
        id: createElementId('ph-local'),
        filename: file.name,
        src: objectUrl,
        thumbnailSrc: objectUrl,
        widthPx: dims.width,
        heightPx: dims.height,
        takenAt: new Date(file.lastModified || Date.now()).toISOString(),
        fileHash: hash,
        sizeBytes: file.size,
      });
    }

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
    const format = BLURB_FORMATS[book.formatId];
    const coverDims = computeCoverDimensions(book);
    const slug = book.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'lusterblurb-book';

    const interiorFilename = `${slug}_interior_${format.id}_${book.pages.length}pp.pdf`;
    const coverFilename = `${slug}_cover_${book.coverType}.pdf`;

    const manifest = {
      generator: 'LusterBlurb Studio (Blurb PDF-to-Book Ready)',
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
};
