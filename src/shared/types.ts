export type BlurbFormatId = '5x5' | '7x7' | '8x10' | '10x8' | '12x12' | '13x11';

export type AspectCategory = 'square' | 'portrait' | 'landscape';

export type CoverType =
  | 'hardcover-dust-jacket'
  | 'hardcover-imagewrap'
  | 'softcover'
  | 'layflat-imagewrap';

export type PaperType =
  | 'standard'
  | 'premium-lustre'
  | 'premium-matte'
  | 'mohawk-eggshell'
  | 'mohawk-pearl';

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

export interface RectInches {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CoverDimensionOverride {
  enabled: boolean;
  totalWidthIn: number;
  totalHeightIn: number;
  spineWidthIn: number;
  flapWidthIn?: number;
  bleedIn?: number;
}

export interface BookSettings {
  title: string;
  subtitle: string;
  author: string;
  formatId: BlurbFormatId;
  coverType: CoverType;
  paperType: PaperType;
  themeId: string;
  showPageNumbersByDefault: boolean;
  pageNumberPosition: 'bottom-outer' | 'bottom-center' | 'top-outer';
  defaultHeaderText: string;
  defaultFooterText: string;
  defaultSiderText: string;
  coverOverride?: CoverDimensionOverride;
}

export type PreviewQuality = 'performance' | 'balanced' | 'high';

export interface PhotoAsset {
  id: string;
  originalName: string;
  quarantinedFile: string;     // Relative path inside photos/
  previewFile?: string;        // Relative path inside previews/ (1024/1600/2400px WebP)
  thumbnailFile: string;       // Relative path inside thumbnails/ (400px WebP)
  contentHash: string;         // SHA-256 hash for exact duplicate detection
  widthPx: number;
  heightPx: number;
  dateTakenIso: string | null; // EXIF DateTimeOriginal (fallback: file mtime)
  importedAtIso: string;
  relativeFolder?: string;     // Preserved subfolder path (e.g. "Day 1 - Venice")
}

export interface PhotoCrop {
  zoom: number;                // >= 1.0 (1.0 = cover fit)
  panX: number;                // -1..1 normalized pan offset
  panY: number;                // -1..1 normalized pan offset
  rotationDeg: 0 | 90 | 180 | 270;
}

export interface ElementBorder {
  widthPt: number;
  color: string;
}

export interface PhotoBoxElement {
  id: string;
  type: 'photo';
  rect: RectInches;
  photoId: string | null;
  crop: PhotoCrop;
  border?: ElementBorder;
  linkedCaptionId?: string | null;
  zIndex: number;
  locked?: boolean;
}

export interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
}

export type TextRole =
  | 'caption'
  | 'heading'
  | 'body'
  | 'header'
  | 'footer'
  | 'sider'
  | 'toc-entry';

export interface TextBoxElement {
  id: string;
  type: 'text';
  role: TextRole;
  rect: RectInches;
  runs: TextRun[];
  fontFamily: string;
  fontSizePt: number;
  lineHeight: number;
  color: string;
  align: 'left' | 'center' | 'right' | 'justify';
  backgroundColor?: string;
  border?: ElementBorder;
  linkedPhotoBoxId?: string | null;
  zIndex: number;
  locked?: boolean;
}

export type PageElement = PhotoBoxElement | TextBoxElement;

export interface PageBackground {
  kind: 'theme' | 'solid' | 'texture' | 'photo';
  color?: string;
  textureId?: string;
  photoId?: string;
  photoOpacity?: number; // 0.1..1.0
}

export interface PageNumberConfig {
  visible: boolean;
  pinOnTop: boolean; // When true, renders above photos/elements
}

export interface BookPage {
  id: string;
  sectionType: SectionType;
  templateId: string | null;
  subsectionTitle?: string;      // Used when sectionType === 'subsection' for auto-TOC
  tocAutoUpdate?: boolean;       // Used when sectionType === 'toc'
  background: PageBackground;
  pageNumber: PageNumberConfig;
  showHeader?: boolean;
  showFooter?: boolean;
  showSider?: boolean;
  headerTextOverride?: string;
  footerTextOverride?: string;
  siderTextOverride?: string;
  elements: PageElement[];
}

export interface SpannedPhotoElement {
  id: string;
  type: 'spanned-photo';
  leftPageId: string;
  rightPageId: string;
  spreadRect: RectInches; // Relative to combined 2-page spread width (left + right)
  photoId: string | null;
  crop: PhotoCrop;
  border?: ElementBorder;
  zIndex: number;
  locked?: boolean;
}

export interface CoverDesign {
  templateId: string | null;
  background: PageBackground;
  elements: PageElement[];
  spineText: string;
  spineAllCaps?: boolean;
  spineFontFamily: string;
  spineFontSizePt: number;
  spineColor: string;
}

export interface CustomLayout {
  id: string;
  name: string;
  sectionType: SectionType;
  photoCount: number;
  createdAtIso: string;
  elements: Array<
    | Omit<PhotoBoxElement, 'id' | 'photoId'>
    | Omit<TextBoxElement, 'id'>
  >;
}

export interface BookProject {
  schemaVersion: number;
  id: string;
  createdAtIso: string;
  updatedAtIso: string;
  settings: BookSettings;
  photos: PhotoAsset[];
  cover: CoverDesign;
  pages: BookPage[]; // Interior pages only; index 0 is Page 1 (right-hand)
  spannedPhotos: SpannedPhotoElement[];
  customFonts: string[]; // Filenames inside fonts/
  myLayouts: CustomLayout[];
}

export interface BookSummary {
  id: string;
  folderPath: string;
  title: string;
  formatId: BlurbFormatId;
  coverType: CoverType;
  pageCount: number;
  photoCount: number;
  updatedAtIso: string;
  coverThumbnailPath?: string | null;
}

export interface BookTheme {
  id: string;
  name: string;
  description: string;
  backgroundColor: string;
  surfaceColor: string;
  accentColor: string;
  textColor: string;
  mutedTextColor: string;
  headingFont: string;
  bodyFont: string;
  captionFont: string;
  headingSizePt: number;
  bodySizePt: number;
  captionSizePt: number;
  pageNumberSizePt: number;
}

export interface TemplateSlot {
  id: string;
  type: 'photo' | 'text';
  role?: TextRole;
  // Normalized 0..1 coordinates inside the safe margin area (or full bleed if fullBleed=true)
  nx: number;
  ny: number;
  nw: number;
  nh: number;
  fullBleed?: boolean;
  preferredOrientation?: 'landscape' | 'portrait' | 'square' | 'any';
  linkedToSlotId?: string;
  defaultText?: string;
  align?: 'left' | 'center' | 'right' | 'justify';
}

export interface PageTemplate {
  id: string;
  name: string;
  sectionType: SectionType;
  photoCount: number;
  hasCaptions: boolean;
  description: string;
  slots: TemplateSlot[];
}

export interface PreflightIssue {
  id: string;
  severity: 'error' | 'warning';
  code:
    | 'ODD_PAGE_COUNT'
    | 'PAGE_COUNT_OUT_OF_RANGE'
    | 'LOW_DPI_ERROR'
    | 'LOW_DPI_WARNING'
    | 'EMPTY_PHOTO_BOX'
    | 'TEXT_OVERFLOW'
    | 'UNSAFE_MARGIN';
  message: string;
  pageId?: string;
  pageNumber?: number;
  elementId?: string;
}

export interface LusterAPI {
  getAppVersion(): Promise<string>;
  listBooks(): Promise<BookSummary[]>;
  createBook(settings: BookSettings): Promise<{ project: BookProject; folderPath: string }>;
  openBook(folderPath: string): Promise<BookProject>;
  openBookDialog(): Promise<{ project: BookProject; folderPath: string } | null>;
  saveBook(folderPath: string, project: BookProject): Promise<void>;
  importPhotosFromFolder(folderPath: string): Promise<PhotoAsset[]>;
  importPhotosFromFiles(folderPath: string): Promise<PhotoAsset[]>;
  importCustomFont(folderPath: string): Promise<string | null>;
  exportBlurbPdfs(
    folderPath: string,
    project: BookProject
  ): Promise<{ interiorPdfPath: string; coverPdfPath: string }>;
  checkForUpdates(): Promise<{
    hasUpdate: boolean;
    latestVersion: string;
    releaseUrl: string;
    notes?: string;
  }>;
}
