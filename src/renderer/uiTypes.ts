export type BlurbFormatId = '5x5' | '7x7' | '8x10' | '10x8' | '12x12' | '13x11';

export type CoverType =
  | 'hardcover-dust-jacket'
  | 'hardcover-imagewrap'
  | 'softcover'
  | 'layflat-imagewrap';

export type PaperType =
  | 'standard-matte'
  | 'proline-uncoated'
  | 'proline-pearl'
  | 'layflat-matte';

export type SectionType =
  | 'cover'
  | 'title-page'
  | 'copyright'
  | 'dedication'
  | 'foreword'
  | 'about-author'
  | 'toc'
  | 'subsection'
  | 'body'
  | 'colophon'
  | 'index'
  | 'misc';

export type StudioPhase = 'creation' | 'editing' | 'finalizing';
export type CreationDialogTab = 'specs' | 'theme' | 'import' | 'sections';

export type ThemeId =
  | 'modern-gallery'
  | 'warm-heirloom'
  | 'nordic-minimal'
  | 'travel-journal'
  | 'midnight-studio';

export type BackgroundMode = 'theme-default' | 'solid' | 'texture' | 'photo';
export type TextureStyle = 'linen' | 'cotton';
export type TextAlign = 'left' | 'center' | 'right';
export type RotationDegrees = 0 | 90 | 180 | 270;

export interface RectInches {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PreviewQuality = 'performance' | 'balanced' | 'high';
export type SaveStatus = 'saved' | 'dirty' | 'autosaving' | 'saving' | 'error';

export interface PhotoBatchProgress {
  phase: 'scanning' | 'importing' | 'optimizing' | 'complete' | 'cancelled';
  processed: number;
  total: number;
  succeeded: number;
  failed: number;
  currentFile: string;
  etaSeconds: number | null;
}

export interface PhotoAsset {
  id: string;
  filename: string;
  src: string;
  previewSrc?: string;       // 1024/1600/2400px WebP canvas proxy
  thumbnailSrc: string;      // 400px WebP tray/filmstrip thumbnail
  quarantinedFile?: string;  // Relative path inside photos/ for Optimize Library re-scaling
  previewFile?: string;      // Relative path inside previews/
  thumbnailFile?: string;    // Relative path inside thumbnails/
  relativeFolder?: string;   // Preserved subfolder hierarchy from import (e.g. "Day 1 - Venice")
  virtualFolder?: string;    // User-organized virtual folder inside BookSmith Library Manager
  tags?: string[];           // User tags for filtering/organizing
  sortOrder?: number;        // Optional manual sort order index
  broken?: boolean;          // Persisted broken-link flag set by manual Broken Images scan
  widthPx: number;
  heightPx: number;
  takenAt: string; // ISO date string from EXIF
  fileHash: string;
  cameraModel?: string;
  sizeBytes?: number;
}

export type MarginPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'outer-side';

export type FlourishId =
  | 'botanical'
  | 'classic-rule'
  | 'corner-bracket'
  | 'star-trio'
  | 'heart'
  | 'diamond-divider';

export type MarginSlotKind = 'none' | 'page-number' | 'text' | 'flourish';

export interface MarginSlotConfig {
  kind: MarginSlotKind;
  text?: string;
  flourishId?: FlourishId;
  color?: string;
  fontSizePt?: number;
  visibilityMode: 'always' | 'hide-if-photo-covers';
}

export type PageMarginSlots = Partial<Record<MarginPosition, MarginSlotConfig>>;

export type ApplyScope =
  | 'selected-spreads'
  | 'page'
  | 'spread'
  | 'section'
  | 'chapter-titles'
  | 'book';

export interface BookLockState {
  lockAllFrames: boolean; // Locks box positions & sizes (allows photo swap & text edit)
  lockAllPhotos: boolean; // Locks photo boxes & photo swapping (allows text editing)
  lockAllText: boolean;   // Locks text boxes & text editing
}

export type ScrollWheelMode = 'zoom' | 'flip' | 'scroll';
export type PhotoShadowStyle = 'none' | 'soft' | 'lifted';

export interface PhotoBoxElement {
  id: string;
  type: 'photo';
  rect: RectInches;
  photoId: string | null;
  zoom: number; // 0.25 to 3.0
  panX: number; // -100 to 100 (% of box width)
  panY: number; // -100 to 100 (% of box height)
  rotation: RotationDegrees;
  borderWidthIn: number;
  borderColor: string;
  cornerRadiusIn?: number;
  shadow?: PhotoShadowStyle;
  locked?: boolean;
  linkedCaptionId?: string;
}

export interface TextBoxElement {
  id: string;
  type: 'text';
  rect: RectInches;
  content: string;
  /** Non-printing, unselectable editing hint shown when `content` is empty (omitted from final draft/PDF). */
  placeholder?: string;
  fontFamily: string;
  fontSizePt: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: TextAlign;
  color: string;
  backgroundColor?: string;
  backgroundOpacity?: number; // 0..1
  borderWidthIn?: number;
  borderColor?: string;
  paddingIn?: number;
  locked?: boolean;
  linkedPhotoBoxId?: string;
  role?: 'title' | 'subtitle' | 'body' | 'caption' | 'toc-entry' | 'copyright' | 'spine';
}

export type PageElement = PhotoBoxElement | TextBoxElement;

export interface SpannedPhotoElement {
  id: string;
  type: 'spanned-photo';
  /** Spread index pair identifier: references the left page ID of the interior 2-page spread */
  leftPageId: string;
  rightPageId: string;
  /** Coordinates in inches relative to the full 2-page spread (0 .. trimWidth*2, 0 .. trimHeight) */
  rect: RectInches;
  photoId: string | null;
  zoom: number;
  panX: number;
  panY: number;
  rotation: RotationDegrees;
  borderWidthIn: number;
  borderColor: string;
  cornerRadiusIn?: number;
  shadow?: PhotoShadowStyle;
  locked?: boolean;
  linkedCaptionId?: string;
}

export interface PageBackground {
  mode: BackgroundMode;
  color?: string;
  texture?: TextureStyle;
  photoId?: string | null;
  photoOpacity?: number; // 0.05 to 1.0
}

export interface PageNumberSettings {
  visible: boolean;
  pinOnTop: boolean;
}

export interface PageStripSettings {
  headerEnabled: boolean;
  headerText: string;
  footerEnabled: boolean;
  footerText: string;
  siderEnabled: boolean;
  siderText: string;
}

export interface StashedPhotoItem {
  photoId: string;
  zoom: number;
  panX: number;
  panY: number;
  rotation: RotationDegrees;
  borderWidthIn: number;
  borderColor: string;
  cornerRadiusIn?: number;
  shadow?: PhotoShadowStyle;
  caption?: string;
}

export interface BookPage {
  id: string;
  section: Exclude<SectionType, 'cover'>;
  templateId: string;
  subsectionTitle?: string;
  subsectionSubtitle?: string;
  tocAutoUpdate?: boolean;
  locked?: boolean;
  framesLocked?: boolean;
  background: PageBackground;
  pageNumber: PageNumberSettings;
  strips: PageStripSettings;
  marginSlots?: PageMarginSlots;
  elements: PageElement[];
  /** Overflow placed photos preserved when switching to a template with fewer photo slots. */
  stashedPhotos?: StashedPhotoItem[];
}

export type CoverMode = 'studio' | 'manual';

export type CoverRegion = 'european' | 'asian' | 'american';

export type CoverArchetypeId =
  | 'zurich-grid'
  | 'paris-monograph'
  | 'milanese-arch'
  | 'gottingen-linen'
  | 'kyoto-obi'
  | 'tokyo-vertical'
  | 'seoul-overlook'
  | 'silk-road-folio'
  | 'pacific-highway'
  | 'mid-century-poster'
  | 'magnum-reportage'
  | 'phaidon-split'
  | 'patagonia-panorama'
  | 'nordic-frieze';

export type CoverPaletteMode = 'preferred' | 'alternative' | 'book-theme' | 'custom';

export interface CoverStudioConfig {
  archetypeId: CoverArchetypeId;
  showTitle: boolean;
  showSubtitle: boolean;
  showAuthor: boolean;
  showEdition: boolean;
  titleOverride?: string;
  subtitleOverride?: string;
  authorOverride?: string;
  editionLabel?: string;
  photoId: string | null;
  usePhoto: boolean;
  photoZoom: number; // 1.0 to 2.5
  photoPanX: number; // -50 to 50
  photoPanY: number; // -50 to 50
  /** Full-wrap Back, Spine & Dust-Jacket Flap controls */
  showSpine?: boolean;
  spineOverride?: string;
  spineAllCaps?: boolean;
  showBackBlurb?: boolean;
  backBlurbOverride?: string;
  showBackPhoto?: boolean;
  backPhotoId?: string | null;
  showFlaps?: boolean;
  frontFlapOverride?: string;
  backFlapOverride?: string;
  /** Movable/resizable overlay photo & text boxes placed on top of the full cover wrap in Overlay Mode */
  overlayElements?: PageElement[];
  paletteMode: CoverPaletteMode;
  paletteVariantId?: string;
  customBoardColor?: string;
  customInkColor?: string;
  customMutedColor?: string;
  customAccentColor?: string;
  headlineFontOverride?: string | null;
}

export interface CoverManualCanvasState {
  templateId: string;
  frontElements: PageElement[];
  /** Full-wrap editable elements produced when converting a Studio cover to movable elements (inches in 0..totalCoverWidthIn) */
  wrapElements?: PageElement[];
  /** Fixed decorative graphic backdrop preserved from a converted Cover Designer Studio archetype */
  backdropStudio?: CoverStudioConfig | null;
  backgroundColor?: string;
  textColor?: string;
}

export interface CoverPanelContent {
  coverMode?: CoverMode;
  studio?: CoverStudioConfig;
  manual?: CoverManualCanvasState;
  frontPhotoId: string | null;
  frontZoom: number;
  frontPanX: number;
  frontPanY: number;
  backPhotoId: string | null;
  backBlurb: string;
  frontFlapText: string;
  backFlapText: string;
  spineText: string;
  spineAllCaps?: boolean;
  backgroundColor?: string;
  textColor?: string;
}

export interface CoverCalculatorOverride {
  enabled: boolean;
  spineWidthIn?: number;
  totalCoverWidthIn?: number;
  totalCoverHeightIn?: number;
  flapWidthIn?: number;
}

export interface CustomLayoutPreset {
  id: string;
  name: string;
  section: Exclude<SectionType, 'cover'>;
  photoCount: number;
  hasCaptions: boolean;
  elements: Array<
    | {
        type: 'photo';
        rect: RectInches;
        hasLinkedCaption?: boolean;
      }
    | {
        type: 'text';
        rect: RectInches;
        role?: TextBoxElement['role'];
        fontSizePt: number;
        align: TextAlign;
        placeholder: string;
      }
  >;
}

export type {
  AutosaveRecoveryMeta,
  BookVersionKind,
  BookVersionMeta,
  BookDiffSummary,
  PageDiffItem,
  PageChangeTag,
} from '@shared/versionDiff';

export type {
  BookThemeSelection,
  ColorPalette,
  FontPack,
  ResolvedBookTheme,
  TemplateFamily,
  TemplateFamilyId,
} from '@shared/themePacks';

import type { BookThemeSelection } from '@shared/themePacks';

export interface PendingRecoveryInfo {
  recoveredAtIso: string;
  sourceFilename: string;
  sourceLabel: string;
}

export interface BookDiskSizeEstimate {
  totalBytes: number;
  photoCount: number;
  usesCopyOnWriteHint: boolean;
}

export interface SetupDraftMeta {
  lastTab: CreationDialogTab;
  targetPageCount: number;
  includedSections: Array<Exclude<SectionType, 'cover'>>;
  featuredPhotoId: string | null;
}

export interface BookProject {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  formatId: BlurbFormatId;
  coverType: CoverType;
  paperType: PaperType;
  themeId: ThemeId;
  themeSelection?: BookThemeSelection;
  isSetupDraft?: boolean;
  setupDraft?: SetupDraftMeta;
  locks?: BookLockState;
  defaultMarginSlots?: PageMarginSlots;
  /** When true (default), single-page templates mirror for Left pages and page elements mirror when shifting Left <-> Right */
  autoMirrorTemplates?: boolean;
  previewQuality?: PreviewQuality;
  latestEditionNumber?: number;
  pendingRecovery?: PendingRecoveryInfo;
  createdAt: string;
  updatedAt: string;
  photos: PhotoAsset[];
  virtualFolders?: string[];
  cover: CoverPanelContent;
  coverOverride: CoverCalculatorOverride;
  pages: BookPage[];
  spannedPhotos: SpannedPhotoElement[];
  customLayouts: CustomLayoutPreset[];
  customFonts: string[];
}

export interface BookSummary {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  formatId: BlurbFormatId;
  coverType: CoverType;
  paperType: PaperType;
  themeId: ThemeId;
  themeSelection?: BookThemeSelection;
  isSetupDraft?: boolean;
  setupDraftTab?: CreationDialogTab;
  pageCount: number;
  photoCount: number;
  latestEditionNumber?: number;
  hasPendingRecovery?: boolean;
  updatedAt: string;
  coverThumbnailSrc: string | null;
}

export interface BlurbFormatSpec {
  id: BlurbFormatId;
  label: string;
  shortLabel: string;
  orientation: 'Square' | 'Portrait' | 'Landscape';
  trimWidthIn: number;
  trimHeightIn: number;
  bleedIn: number;
  safeMarginIn: number;
  gutterSafeIn: number;
}

export interface BookTheme {
  id: ThemeId;
  name: string;
  description: string;
  pageBg: string;
  coverBg: string;
  coverText: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  headingFont: string;
  bodyFont: string;
  captionFont: string;
  borderDefault: string;
}

export type TemplateScope = 'page' | 'spread';
export type TemplateStyleId = 'basic' | 'modern' | (string & {});
export type TemplateSectionId = Exclude<SectionType, 'cover'> | (string & {});

export interface PageTemplate {
  id: string;
  name: string;
  scope?: TemplateScope;
  style?: TemplateStyleId;
  sections: TemplateSectionId[];
  photoCount: number;
  hasCaptions: boolean;
  buildElements: (
    trimWidthIn: number,
    trimHeightIn: number,
    theme: BookTheme
  ) => PageElement[];
}

export interface SpreadSlot {
  /** -1 represents Cover; 0..N represent interior spreads */
  index: number;
  kind: 'cover' | 'single-right' | 'spread' | 'single-left';
  leftPage: BookPage | null;
  rightPage: BookPage | null;
  leftPageNumber: number | null;
  rightPageNumber: number | null;
}

export interface TocEntry {
  pageId: string;
  title: string;
  pageNumber: number;
}

export interface PreflightIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  category: 'page-count' | 'low-dpi' | 'empty-box' | 'safe-margin';
  title: string;
  detail: string;
  pageId?: string;
  pageNumber?: number;
  spreadIndex?: number;
  elementId?: string;
}

export type DpiRating = 'great' | 'fair' | 'low' | 'empty';

export interface DpiMeasurement {
  dpi: number;
  rating: DpiRating;
  label: string;
}
