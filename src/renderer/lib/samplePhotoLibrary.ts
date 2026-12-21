import type { PhotoAsset } from '../uiTypes';
import { createElementId } from './themesAndTemplates';

import IMG_COASTAL_SUNRISE from '../assets/images/coastal_cliff_sunrise_1797579433644.jpg';
import IMG_HARBOR_BOATS from '../assets/images/harbor_wooden_boats_1797579433330.jpg';
import IMG_LIGHTHOUSE_DUSK from '../assets/images/ocean_lighthouse_dusk_1797837734327.jpg';
import IMG_DOLOMITES_RIDGE from '../assets/images/dolomites_ridge_panorama_1797837731971.jpg';
import IMG_MAPLE_BRIDGE from '../assets/images/maple_bridge_autumn_1797579434598.jpg';
import IMG_ALPINE_CABIN from '../assets/images/alpine_cabin_dusk_1797579435035.jpg';
import IMG_TUSCAN_CYPRESS from '../assets/images/tuscan_cypress_mist_1797837732556.jpg';
import IMG_ARTISAN_TABLE from '../assets/images/artisan_table_morning_1797579435062.jpg';
import IMG_CERAMIC_STUDIO from '../assets/images/ceramic_pottery_studio_1797837734266.jpg';
import IMG_GLASSHOUSE_LIGHT from '../assets/images/botanical_glasshouse_light_1797579435131.jpg';
import IMG_KYOTO_LANTERN from '../assets/images/kyoto_lantern_alley_1797837732693.jpg';
import IMG_OAK_LIBRARY from '../assets/images/sunlit_oak_library_1797837735780.jpg';

export const BUNDLED_STUDIO_IMAGES = {
  coastalSunrise: IMG_COASTAL_SUNRISE,
  harborBoats: IMG_HARBOR_BOATS,
  lighthouseDusk: IMG_LIGHTHOUSE_DUSK,
  dolomitesRidge: IMG_DOLOMITES_RIDGE,
  mapleBridge: IMG_MAPLE_BRIDGE,
  alpineCabin: IMG_ALPINE_CABIN,
  tuscanCypress: IMG_TUSCAN_CYPRESS,
  artisanTable: IMG_ARTISAN_TABLE,
  ceramicStudio: IMG_CERAMIC_STUDIO,
  glasshouseLight: IMG_GLASSHOUSE_LIGHT,
  kyotoLantern: IMG_KYOTO_LANTERN,
  oakLibrary: IMG_OAK_LIBRARY,
} as const;

export type SamplePackId =
  | 'all-12'
  | 'coastal-alpine'
  | 'craft-interiors'
  | 'qa-edge-cases';

export interface SamplePhotoSpec {
  key: string;
  filename: string;
  src: string;
  widthPx: number;
  heightPx: number;
  takenAt: string;
  fileHash: string;
  cameraModel: string;
  sizeBytes: number;
  relativeFolder: string;
  tags: string[];
  packGroups: Array<'coastal-alpine' | 'craft-interiors'>;
}

export interface SamplePhotoPackMeta {
  id: SamplePackId;
  label: string;
  shortLabel: string;
  countLabel: string;
  description: string;
  previewSrcs: string[];
  isQaPack?: boolean;
}

/**
 * Built-in high-resolution studio photographs (300+ DPI at Blurb full-page & 2-page spread sizes).
 * Organized across 4 folders and varied aspect ratios (16:9 panoramic, 4:3 landscape, 3:4 portrait, 1:1 square)
 * so every BookSmith workflow (cropping, spanned spreads, folder tree, tags, DPI meters, smart auto-fill)
 * can be tested without local disk access in browser preview mode.
 */
export const SAMPLE_PHOTO_CATALOG: SamplePhotoSpec[] = [
  {
    key: 'coast-sunrise',
    filename: 'IMG_4012_SeaStacks_Sunrise.jpg',
    src: IMG_COASTAL_SUNRISE,
    widthPx: 6000,
    heightPx: 3375,
    takenAt: '2026-09-14T06:42:00Z',
    fileHash: 'sha256-sample-coast-sunrise',
    cameraModel: 'Hasselblad X2D 100C',
    sizeBytes: 9_420_800,
    relativeFolder: 'Coastal & Sea',
    tags: ['panoramic', 'golden-hour', 'nature'],
    packGroups: ['coastal-alpine'],
  },
  {
    key: 'harbor-boats',
    filename: 'IMG_4029_WoodenBoats_Mist.jpg',
    src: IMG_HARBOR_BOATS,
    widthPx: 4800,
    heightPx: 3600,
    takenAt: '2026-09-14T08:15:00Z',
    fileHash: 'sha256-sample-harbor-boats',
    cameraModel: 'Fujifilm GFX 100S',
    sizeBytes: 8_240_000,
    relativeFolder: 'Coastal & Sea',
    tags: ['landscape', 'travel', 'water'],
    packGroups: ['coastal-alpine'],
  },
  {
    key: 'lighthouse-dusk',
    filename: 'IMG_4046_Headland_Lighthouse_Dusk.jpg',
    src: IMG_LIGHTHOUSE_DUSK,
    widthPx: 6000,
    heightPx: 3375,
    takenAt: '2026-09-14T19:54:00Z',
    fileHash: 'sha256-sample-lighthouse-dusk',
    cameraModel: 'Sony A7R V',
    sizeBytes: 9_110_400,
    relativeFolder: 'Coastal & Sea',
    tags: ['panoramic', 'golden-hour', 'travel'],
    packGroups: ['coastal-alpine'],
  },
  {
    key: 'dolomites-ridge',
    filename: 'IMG_4071_Dolomites_Meadow_Panorama.jpg',
    src: IMG_DOLOMITES_RIDGE,
    widthPx: 6400,
    heightPx: 3600,
    takenAt: '2026-09-18T17:38:00Z',
    fileHash: 'sha256-sample-dolomites-ridge',
    cameraModel: 'Hasselblad X2D 100C',
    sizeBytes: 10_580_000,
    relativeFolder: 'Alpine & Trails',
    tags: ['panoramic', 'golden-hour', 'nature'],
    packGroups: ['coastal-alpine'],
  },
  {
    key: 'maple-bridge',
    filename: 'IMG_4088_CedarBridge_Maple.jpg',
    src: IMG_MAPLE_BRIDGE,
    widthPx: 4800,
    heightPx: 3600,
    takenAt: '2026-09-19T15:20:00Z',
    fileHash: 'sha256-sample-maple-bridge',
    cameraModel: 'Leica Q3',
    sizeBytes: 8_690_000,
    relativeFolder: 'Alpine & Trails',
    tags: ['landscape', 'autumn', 'nature'],
    packGroups: ['coastal-alpine'],
  },
  {
    key: 'alpine-cabin',
    filename: 'IMG_4104_AlpineCabin_Twilight.jpg',
    src: IMG_ALPINE_CABIN,
    widthPx: 4800,
    heightPx: 3600,
    takenAt: '2026-09-19T20:11:00Z',
    fileHash: 'sha256-sample-alpine-cabin',
    cameraModel: 'Nikon Z8',
    sizeBytes: 8_940_000,
    relativeFolder: 'Alpine & Trails',
    tags: ['landscape', 'twilight', 'travel'],
    packGroups: ['coastal-alpine'],
  },
  {
    key: 'tuscan-cypress',
    filename: 'IMG_4128_TuscanHills_MorningMist.jpg',
    src: IMG_TUSCAN_CYPRESS,
    widthPx: 4200,
    heightPx: 4200,
    takenAt: '2026-09-22T06:58:00Z',
    fileHash: 'sha256-sample-tuscan-cypress',
    cameraModel: 'Hasselblad X2D 100C',
    sizeBytes: 8_820_000,
    relativeFolder: 'Alpine & Trails',
    tags: ['square', 'golden-hour', 'travel'],
    packGroups: ['craft-interiors'],
  },
  {
    key: 'artisan-table',
    filename: 'IMG_4145_Sourdough_MorningLight.jpg',
    src: IMG_ARTISAN_TABLE,
    widthPx: 4800,
    heightPx: 3600,
    takenAt: '2026-09-23T09:12:00Z',
    fileHash: 'sha256-sample-artisan-table',
    cameraModel: 'Leica Q3',
    sizeBytes: 7_980_000,
    relativeFolder: 'Hearth & Craft',
    tags: ['landscape', 'editorial', 'craft'],
    packGroups: ['craft-interiors'],
  },
  {
    key: 'ceramic-studio',
    filename: 'IMG_4163_Stoneware_PotteryTable.jpg',
    src: IMG_CERAMIC_STUDIO,
    widthPx: 4800,
    heightPx: 3600,
    takenAt: '2026-09-23T11:40:00Z',
    fileHash: 'sha256-sample-ceramic-studio',
    cameraModel: 'Fujifilm GFX 100S',
    sizeBytes: 8_310_000,
    relativeFolder: 'Hearth & Craft',
    tags: ['landscape', 'editorial', 'craft'],
    packGroups: ['craft-interiors'],
  },
  {
    key: 'glasshouse-light',
    filename: 'IMG_4179_Conservatory_Sunbeams.jpg',
    src: IMG_GLASSHOUSE_LIGHT,
    widthPx: 3600,
    heightPx: 4800,
    takenAt: '2026-09-24T13:25:00Z',
    fileHash: 'sha256-sample-glasshouse-light',
    cameraModel: 'Sony A7R V',
    sizeBytes: 9_150_000,
    relativeFolder: 'Architecture & Light',
    tags: ['portrait', 'architecture', 'nature'],
    packGroups: ['craft-interiors'],
  },
  {
    key: 'kyoto-lantern',
    filename: 'IMG_4196_KyotoLane_Lanterns.jpg',
    src: IMG_KYOTO_LANTERN,
    widthPx: 3600,
    heightPx: 4800,
    takenAt: '2026-09-26T18:47:00Z',
    fileHash: 'sha256-sample-kyoto-lantern',
    cameraModel: 'Leica Q3',
    sizeBytes: 8_410_000,
    relativeFolder: 'Architecture & Light',
    tags: ['portrait', 'twilight', 'travel', 'architecture'],
    packGroups: ['craft-interiors'],
  },
  {
    key: 'oak-library',
    filename: 'IMG_4218_OakLibrary_Afternoon.jpg',
    src: IMG_OAK_LIBRARY,
    widthPx: 3600,
    heightPx: 4800,
    takenAt: '2026-09-27T16:15:00Z',
    fileHash: 'sha256-sample-oak-library',
    cameraModel: 'Nikon Z8',
    sizeBytes: 8_770_000,
    relativeFolder: 'Architecture & Light',
    tags: ['portrait', 'editorial', 'architecture'],
    packGroups: ['craft-interiors'],
  },
];

export const SAMPLE_PHOTO_PACKS: SamplePhotoPackMeta[] = [
  {
    id: 'all-12',
    label: 'Complete Studio Pack',
    shortLabel: 'Load 12 High-Res Samples',
    countLabel: '12 photos · 4 folders',
    description:
      'All 12 high-resolution photographs (300+ DPI) spanning 16:9 panoramics, 3:4 portraits, 4:3 editorial prints, and 1:1 square with folders & tags.',
    previewSrcs: [
      IMG_DOLOMITES_RIDGE,
      IMG_KYOTO_LANTERN,
      IMG_CERAMIC_STUDIO,
      IMG_LIGHTHOUSE_DUSK,
    ],
  },
  {
    id: 'coastal-alpine',
    label: 'Landscapes & Panoramics',
    shortLabel: 'Landscapes (6)',
    countLabel: '6 photos · 16:9 & 4:3',
    description:
      'Wide coastal and alpine vistas ideal for full-bleed covers, hero spreads, and 2-page spanned panoramics.',
    previewSrcs: [IMG_COASTAL_SUNRISE, IMG_DOLOMITES_RIDGE, IMG_LIGHTHOUSE_DUSK],
  },
  {
    id: 'craft-interiors',
    label: 'Craft, Portraits & Interiors',
    shortLabel: 'Editorial & Portraits (6)',
    countLabel: '6 photos · 3:4, 1:1 & 4:3',
    description:
      'Vertical architecture, sunlit studio craft, and square medium-format shots ideal for portrait boxes & captions.',
    previewSrcs: [IMG_KYOTO_LANTERN, IMG_OAK_LIBRARY, IMG_TUSCAN_CYPRESS],
  },
  {
    id: 'qa-edge-cases',
    label: 'QA Diagnostics Pack',
    shortLabel: 'Add QA Test Photos (+2)',
    countLabel: '1 Low-Res + 1 Duplicate',
    description:
      'Intentionally adds one 900×675 low-DPI image and one duplicate-hash copy so you can test Preflight warnings and Library Duplicates.',
    previewSrcs: [IMG_ALPINE_CABIN, IMG_MAPLE_BRIDGE],
    isQaPack: true,
  },
];

function specToPhotoAsset(spec: SamplePhotoSpec, sortOrder: number): PhotoAsset {
  return {
    id: createElementId('ph-sample'),
    filename: spec.filename,
    src: spec.src,
    previewSrc: spec.src,
    thumbnailSrc: spec.src,
    widthPx: spec.widthPx,
    heightPx: spec.heightPx,
    takenAt: spec.takenAt,
    fileHash: spec.fileHash,
    cameraModel: spec.cameraModel,
    sizeBytes: spec.sizeBytes,
    relativeFolder: spec.relativeFolder,
    tags: [...spec.tags],
    sortOrder,
  };
}

/**
 * Creates PhotoAsset entries from a built-in studio sample pack.
 * For standard packs, skips photos whose fileHash is already in existingPhotos so repeated clicks are idempotent.
 * For 'qa-edge-cases', always adds the low-res and duplicate test assets.
 */
export function createSamplePhotoAssets(
  packId: SamplePackId,
  existingPhotos: PhotoAsset[] = []
): { added: PhotoAsset[]; skippedCount: number } {
  const baseOrder = existingPhotos.length;

  if (packId === 'qa-edge-cases') {
    const duplicateSource =
      existingPhotos.find((p) => p.fileHash === 'sha256-sample-maple-bridge') ??
      SAMPLE_PHOTO_CATALOG.find((s) => s.key === 'maple-bridge')!;

    const qaAssets: PhotoAsset[] = [
      {
        id: createElementId('ph-qa-lowres'),
        filename: 'IMG_QA_LowRes_Thumbnail_900px.jpg',
        src: IMG_ALPINE_CABIN,
        previewSrc: IMG_ALPINE_CABIN,
        thumbnailSrc: IMG_ALPINE_CABIN,
        widthPx: 900,
        heightPx: 675,
        takenAt: '2026-09-28T10:05:00Z',
        fileHash: `sha256-qa-lowres-${Date.now().toString(36)}`,
        cameraModel: 'Web Export (Low Res QA)',
        sizeBytes: 215_000,
        relativeFolder: 'QA Diagnostics',
        tags: ['qa-low-res', 'test'],
        sortOrder: baseOrder,
      },
      {
        id: createElementId('ph-qa-dup'),
        filename: 'IMG_4088_CedarBridge_DuplicateCopy.jpg',
        src: IMG_MAPLE_BRIDGE,
        previewSrc: IMG_MAPLE_BRIDGE,
        thumbnailSrc: IMG_MAPLE_BRIDGE,
        widthPx: 4800,
        heightPx: 3600,
        takenAt: '2026-09-19T15:20:00Z',
        fileHash: duplicateSource.fileHash,
        cameraModel: 'Leica Q3',
        sizeBytes: 8_690_000,
        relativeFolder: 'QA Diagnostics',
        tags: ['qa-duplicate', 'test'],
        sortOrder: baseOrder + 1,
      },
    ];
    return { added: qaAssets, skippedCount: 0 };
  }

  const specs =
    packId === 'all-12'
      ? SAMPLE_PHOTO_CATALOG
      : SAMPLE_PHOTO_CATALOG.filter((s) => s.packGroups.includes(packId));

  const existingHashes = new Set(existingPhotos.map((p) => p.fileHash));
  const added: PhotoAsset[] = [];
  let skippedCount = 0;

  for (const spec of specs) {
    if (existingHashes.has(spec.fileHash)) {
      skippedCount++;
      continue;
    }
    added.push(specToPhotoAsset(spec, baseOrder + added.length));
    existingHashes.add(spec.fileHash);
  }

  return { added, skippedCount };
}
