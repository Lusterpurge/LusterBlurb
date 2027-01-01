import { create } from 'zustand';
import type {
  ApplyScope,
  AutosaveRecoveryMeta,
  BlurbFormatId,
  BookLockState,
  BookPage,
  BookProject,
  BookSummary,
  BookThemeSelection,
  CoverCalculatorOverride,
  CoverMode,
  CoverPanelContent,
  CoverStudioConfig,
  CoverType,
  CreationDialogTab,
  CustomLayoutPreset,
  PageBackground,
  PageElement,
  PageMarginSlots,
  PageNumberSettings,
  PageStripSettings,
  PaperType,
  PhotoAsset,
  PhotoBatchProgress,
  PhotoBoxElement,
  PreviewQuality,
  RectInches,
  SaveStatus,
  ScrollWheelMode,
  SectionType,
  SpannedPhotoElement,
  StudioPhase,
  TextBoxElement,
  ThemeId,
} from '../uiTypes';
import { legacyThemeIdToSelection, resolveBookTheme } from '@shared/themePacks';
import { clonePageWithFreshIds } from '../lib/editingHelpers';
import {
  BLURB_FORMATS,
  buildSpreads,
  computeCoverDimensions,
  findSpreadIndexForPage,
  PAPER_TYPE_SPECS,
  syncAutoTocPages,
} from '../lib/blurbSpecs';
import {
  applyTemplatePreservingPhotos,
  AutoFillDensity,
  BOOK_THEMES,
  closestLegacyThemeId,
  createElementId,
  generateAutoFillPages,
  getEffectiveBookTheme,
  PAGE_TEMPLATES,
} from '../lib/themesAndTemplates';
import {
  classifySpreadPhotoRect,
  getPageSide,
  mirrorMarginSlots,
  mirrorPageForSideChange,
  reconcilePagesAfterParityShift,
  reconcileSpannedPhotosForPages,
} from '../lib/pageMirroring';
import {
  applyPageTemplateDefinition,
  applySpreadTemplateDefinition,
  DEFAULT_SECTION_TEMPLATE_IDS,
  getTemplateDefinitionById,
  hydrateSectionSmartText,
  instantiatePageTemplate,
  type SectionSmartTextContext,
} from '../lib/templateRegistry';
import {
  getMatchingPageIdsForScope,
  getTwoPageSpreadPairsForScope,
} from '../lib/chapterSections';
import {
  removeCoverSnapshot,
  saveCoverSnapshotForBook,
} from '../lib/coverSnapshotCache';
import {
  convertStudioCoverToElements,
  createDefaultCoverStudioConfig,
  getCoverArchetypeById,
  getEffectiveCoverStudioConfig,
  instantiateCoverManualTemplate,
  resolveCoverStudioPalette,
} from '../lib/coverStudioEngine';
import { CreateBookInput, lusterClient } from '../client/lusterClient';

function buildSectionSmartTextContext(
  book: BookProject,
  page?: Pick<BookPage, 'subsectionTitle' | 'subsectionSubtitle'>
): SectionSmartTextContext {
  const format = BLURB_FORMATS[book.formatId];
  const paper = PAPER_TYPE_SPECS[book.paperType];
  const theme = getEffectiveBookTheme(book);
  return {
    title: book.title,
    subtitle: book.subtitle,
    author: book.author,
    formatLabel: format?.label ?? book.formatId,
    paperLabel: paper?.label ?? book.paperType,
    headingFont: theme.headingFont,
    bodyFont: theme.bodyFont,
    subsectionTitle: page?.subsectionTitle,
    subsectionSubtitle: page?.subsectionSubtitle,
  };
}

export const MAX_HISTORY = 30;
export const HISTORY_COALESCE_WINDOW_MS = 1200;

export interface HistoryCoalesceState {
  key: string | null;
  timestampMs: number;
}

/**
 * Pure helper for bounded, action-coalesced undo history.
 * Rapid edits sharing the same coalesceKey within 1200ms (e.g. typing a caption
 * or dragging a slider) collapse into a single undo snapshot.
 */
export function pushCoalescedHistory<T>(
  past: T[],
  previousSnapshot: T,
  lastMeta: HistoryCoalesceState,
  coalesceKey: string | null,
  nowMs: number,
  maxSteps = MAX_HISTORY
): { past: T[]; meta: HistoryCoalesceState } {
  const canCoalesce =
    coalesceKey !== null &&
    lastMeta.key === coalesceKey &&
    nowMs - lastMeta.timestampMs <= HISTORY_COALESCE_WINDOW_MS &&
    past.length > 0;

  if (canCoalesce) {
    return {
      past,
      meta: { key: coalesceKey, timestampMs: nowMs },
    };
  }

  return {
    past: [...past.slice(-(maxSteps - 1)), previousSnapshot],
    meta: { key: coalesceKey, timestampMs: nowMs },
  };
}

let lastHistoryMeta: HistoryCoalesceState = { key: null, timestampMs: 0 };

interface BookStudioState {
  view: 'library' | 'new-book-setup' | 'editor';
  books: BookSummary[];
  loadingLibrary: boolean;
  activeBook: BookProject | null;
  activeSetupDraft: BookProject | null;
  isDirty: boolean;
  saveStatus: SaveStatus;
  lastSaveKind: 'manual' | 'auto' | null;
  lastSavedAt: string | null;
  saveFlashVisible: boolean;
  importProgress: PhotoBatchProgress | null;
  recoveredFromBackup: string | null;
  pendingAutosaveRecovery: AutosaveRecoveryMeta | null;

  // Undo / Redo snapshots of activeBook (structurally shared, max 30 steps)
  past: BookProject[];
  future: BookProject[];

  // Editor workspace view state
  studioPhase: StudioPhase;
  setupTab: CreationDialogTab;
  creationDialogTab: CreationDialogTab | null;
  activeSpreadIndex: number; // -1 = Cover, 0..N = interior spreads
  selectedSpreadIndices: number[]; // Sorted unique interior spread indices (>= 0) when multiple spreads are selected
  selectionAnchorSpreadIndex: number | null;
  finalizingPreviewSpreadIndex: number | null; // Last previewed spread in Finalizing (resets on book close)
  activePageId: string | null;
  selectedElementId: string | null;
  selectedCoverElementId: string | null;
  selectedSpannedId: string | null;
  coverStudioOpen: boolean;
  zoomMode: 'fit' | 'manual';
  zoomPercent: number;
  showPrintGuides: boolean;
  scrollWheelMode: ScrollWheelMode;
  inspectorTab: 'page' | 'layout' | 'element' | 'theme';
  lightboxPhotoId: string | null;
  photoLibraryModalOpen: boolean;
  brokenPhotoIds: Record<string, boolean>;

  // Lifecycle & Library actions
  loadLibrary: () => Promise<void>;
  loadSampleBooks: () => Promise<number>;
  startNewBookSetup: () => void;
  resumeSetupDraft: (bookId: string) => Promise<void>;
  autosaveSetupDraft: (draft: BookProject) => Promise<void>;
  discardSetupDraft: (bookId: string) => Promise<void>;
  cancelNewBookSetup: () => void;
  setSetupTab: (tab: CreationDialogTab) => void;
  openBook: (bookId: string, startOnSpread?: number) => Promise<void>;
  closeToLibrary: () => Promise<void>;
  createBook: (input: CreateBookInput) => Promise<void>;
  deleteBook: (bookId: string) => Promise<void>;
  importBookFile: (file: File) => Promise<boolean>;

  // Undo / Redo
  undo: () => void;
  redo: () => void;

  // Navigation & Selection
  setActiveSpread: (spreadIndex: number, focusPageId?: string) => void;
  selectSpreadRange: (targetSpreadIndex: number) => void;
  toggleSpreadSelection: (targetSpreadIndex: number) => void;
  clearSpreadSelection: () => void;
  setActivePage: (pageId: string, preferredTab?: 'page' | 'layout' | 'element' | 'theme') => void;
  selectElement: (pageId: string, elementId: string | null) => void;
  selectSpanned: (spannedId: string | null) => void;
  clearSelection: (preferredTab?: 'page' | 'layout' | 'element' | 'theme') => void;
  setInspectorTab: (tab: 'page' | 'layout' | 'element' | 'theme') => void;
  setZoomFit: () => void;
  stepZoom: (delta: number) => void;
  togglePrintGuides: () => void;
  setScrollWheelMode: (mode: ScrollWheelMode) => void;
  setLightboxPhoto: (photoId: string | null) => void;
  setPhotoLibraryModalOpen: (open: boolean) => void;
  markPhotoBroken: (photoId: string, broken: boolean) => void;
  setBrokenPhotoScanResults: (brokenIds: string[]) => void;
  batchReplacePhotoAssets: (replacementsByPhotoId: Record<string, PhotoAsset>) => number;
  restoreAllBrokenPhotos: () => Promise<boolean>;

  // Book-level edits
  setStudioPhase: (phase: StudioPhase) => void;
  setFinalizingPreviewSpreadIndex: (spreadIndex: number | null) => void;
  openCreationDialog: (tab: CreationDialogTab | null) => void;
  updateBookTitle: (title: string) => void;
  updateBookSpecs: (patch: {
    title?: string;
    subtitle?: string;
    author?: string;
    coverType?: CoverType;
    paperType?: PaperType;
  }) => void;
  updateThemeSelection: (selection: BookThemeSelection) => void;
  saveAsNewProjectWithFormat: (newFormatId: BlurbFormatId, newTitle: string) => Promise<boolean>;
  updateCover: (patch: Partial<CoverPanelContent>) => void;
  setCoverMode: (mode: CoverMode) => void;
  setCoverStudioOpen: (open: boolean) => void;
  applyCoverStudio: (config: CoverStudioConfig) => void;
  addCoverStudioOverlayPhotoBox: () => void;
  addCoverStudioOverlayTextBox: () => void;
  updateCoverStudioOverlayElement: (
    elementId: string,
    patch: Partial<PhotoBoxElement> | Partial<TextBoxElement>
  ) => void;
  placePhotoInCoverStudioOverlayBox: (elementId: string, photoId: string | null) => void;
  deleteCoverStudioOverlayElement: (elementId: string) => void;
  convertCoverStudioToEditable: () => void;
  clearCoverManualBackdrop: () => void;
  selectCoverElement: (elementId: string | null) => void;
  applyCoverManualTemplate: (templateId: string) => void;
  addCoverManualPhotoBox: () => void;
  addCoverManualTextBox: () => void;
  updateCoverManualElement: (
    elementId: string,
    patch: Partial<PhotoBoxElement> | Partial<TextBoxElement>
  ) => void;
  placePhotoInCoverManualBox: (elementId: string, photoId: string | null) => void;
  deleteCoverManualElement: (elementId: string) => void;
  updateCoverOverride: (patch: Partial<CoverCalculatorOverride>) => void;
  switchTheme: (themeId: ThemeId, scope?: ApplyScope, pageId?: string) => void;
  addPhotos: (newPhotos: PhotoAsset[]) => void;
  deletePhotoFromLibrary: (photoId: string) => void;
  replacePhotoAsset: (photoId: string, replacement: PhotoAsset) => void;
  reorderPhotosInLibrary: (fromPhotoId: string, toPhotoId: string) => void;
  createVirtualFolder: (folderName: string) => void;
  renameVirtualFolder: (oldName: string, newName: string) => void;
  deleteVirtualFolder: (folderName: string) => void;
  assignPhotosToFolder: (photoIds: string[], folderName: string | undefined) => void;
  updatePhotoTags: (photoId: string, tags: string[]) => void;
  addCustomFont: (fontName: string) => void;
  setPreviewQuality: (quality: PreviewQuality) => void;
  rebuildPreviews: (quality: PreviewQuality) => Promise<void>;
  setImportProgress: (progress: PhotoBatchProgress | null) => void;
  cancelImport: () => Promise<void>;
  flushSave: (forceBackup?: boolean) => Promise<void>;
  manualSave: () => Promise<void>;
  discardAndCloseToLibrary: () => Promise<void>;
  recoverFromAutosave: () => Promise<void>;
  discardAutosaveRecovery: () => Promise<void>;
  relinkPhotoLibrary: () => Promise<void>;
  dismissRecoveryBanner: () => void;
  publishEdition: (notes: string) => Promise<number>;
  saveAlternateVersion: (label: string, description: string) => Promise<void>;
  restoreBookVersion: (bookId: string, filename: string) => Promise<boolean>;
  promoteRecoveryToMain: () => Promise<void>;
  forkVersionToNewBook: (
    bookId: string,
    filename: string,
    newTitle: string,
    openImmediately?: boolean
  ) => Promise<boolean>;

  // Page & Section actions
  addPage: (section?: Exclude<SectionType, 'cover'>, insertAfterPageId?: string, blank?: boolean) => void;
  addSpread: (insertAfterPageId?: string) => void;
  duplicatePage: (pageId: string) => void;
  duplicateSpread: (leftPageId: string | null, rightPageId: string | null) => void;
  deletePage: (pageId: string) => void;
  deleteSpread: (leftPageId: string | null, rightPageId: string | null) => void;
  deletePages: (pageIds: string[]) => void;
  reorderPages: (fromIndex: number, toIndex: number) => void;
  swapSpreadPages: (leftPageId: string, rightPageId: string) => void;
  updatePageSection: (pageId: string, section: Exclude<SectionType, 'cover'>) => void;
  updateSubsectionTitle: (pageId: string, title: string) => void;
  updateSubsectionSubtitle: (pageId: string, subtitle: string) => void;
  setTocAutoUpdate: (pageId: string, auto: boolean) => void;
  setAutoMirrorTemplates: (enabled: boolean) => void;
  applyTemplateToPage: (pageId: string, templateId: string, scope?: ApplyScope) => void;
  applySpreadTemplate: (
    leftPageId: string,
    rightPageId: string,
    templateId: string,
    scope?: ApplyScope
  ) => void;
  applyCustomLayoutToPage: (pageId: string, layoutId: string) => void;
  saveCurrentPageAsCustomLayout: (pageId: string, name: string) => void;
  updatePageBackground: (pageId: string, patch: Partial<PageBackground>, scope?: ApplyScope) => void;
  updatePageNumberSettings: (pageId: string, patch: Partial<PageNumberSettings>, scope?: ApplyScope) => void;
  updatePageStrips: (pageId: string, patch: Partial<PageStripSettings>, scope?: ApplyScope) => void;
  applyMarginSlotsToScope: (pageId: string, marginSlots: PageMarginSlots, scope: ApplyScope) => void;
  applyElementStyleToScope: (
    pageId: string,
    elementId: string,
    elementType: 'photo' | 'text',
    patch: Partial<PhotoBoxElement> | Partial<TextBoxElement>,
    scope: ApplyScope
  ) => void;
  applySpannedStyleToScope: (
    spannedId: string,
    patch: Partial<Pick<PhotoBoxElement, 'borderWidthIn' | 'borderColor' | 'cornerRadiusIn' | 'shadow'>>,
    scope: ApplyScope
  ) => void;

  // Granular Lock actions
  updateBookLocks: (patch: Partial<BookLockState>) => void;
  togglePageLock: (pageId: string) => void;
  toggleElementLock: (pageId: string, elementId: string) => void;
  setFrameLockScope: (pageId: string, locked: boolean, scope: ApplyScope) => void;
  setElementLockScope: (pageId: string, elementId: string, locked: boolean, scope: ApplyScope) => void;
  setSpannedLockScope: (spannedId: string, locked: boolean, scope: ApplyScope) => void;

  // Element & Spanned Photo actions
  addPhotoBoxToPage: (pageId: string) => void;
  addTextBoxToPage: (pageId: string) => void;
  addSpannedPhotoToCurrentSpread: () => void;
  assignPhotoToBox: (pageId: string, elementId: string, photoId: string | null) => void;
  assignPhotoToSpanned: (spannedId: string, photoId: string | null) => void;
  swapPhotosBetweenTargets: (
    source:
      | { kind: 'page'; pageId: string; elementId: string }
      | { kind: 'spanned'; spannedId: string },
    target:
      | { kind: 'page'; pageId: string; elementId: string }
      | { kind: 'spanned'; spannedId: string }
  ) => void;
  updateElement: (pageId: string, elementId: string, updater: (el: PageElement) => PageElement, skipHistory?: boolean) => void;
  updateElementRect: (pageId: string, elementId: string, rect: RectInches, commitHistory?: boolean) => void;
  commitPhotoBoxSpreadRect: (
    source: { kind: 'page'; pageId: string; elementId: string } | { kind: 'spanned'; spannedId: string },
    spreadRect: RectInches,
    leftPageId: string,
    rightPageId: string
  ) => void;
  updateSpanned: (spannedId: string, patch: Partial<SpannedPhotoElement>, skipHistory?: boolean) => void;
  unlinkCaptionFromPhoto: (pageId: string, photoBoxId: string) => void;
  deleteElement: (pageId: string, elementId: string, includeLinkedCaption?: boolean) => void;
  deleteSpanned: (spannedId: string) => void;
  runSmartAutoFill: (opts: {
    source: 'unused' | 'all';
    density: AutoFillDensity;
    includeCaptions: boolean;
  }) => number;
}

function commitBookMutation(
  state: BookStudioState,
  mutate: (book: BookProject) => BookProject,
  skipHistory = false,
  coalesceKey: string | null = null
): Partial<BookStudioState> {
  if (!state.activeBook) return {};
  const previous = state.activeBook;
  const nextRaw = mutate(previous);
  const next: BookProject = {
    ...nextRaw,
    pages: syncAutoTocPages(nextRaw.pages),
    updatedAt: new Date().toISOString(),
  };

  // Never trigger disk writes on transient 60 FPS drag/resize/pan frames (skipHistory === true).
  // Committed edits schedule a gentle 3s-idle / 15s-max-wait coalesced save.
  if (!skipHistory) {
    lusterClient.scheduleSave(next);
  }

  let past = state.past;
  if (!skipHistory) {
    const res = pushCoalescedHistory(
      state.past,
      previous,
      lastHistoryMeta,
      coalesceKey,
      Date.now(),
      MAX_HISTORY
    );
    past = res.past;
    lastHistoryMeta = res.meta;
  }

  const pageOrderChanged =
    previous.pages.length !== next.pages.length ||
    previous.pages.some((p, idx) => next.pages[idx]?.id !== p.id);

  return {
    activeBook: next,
    past,
    future: skipHistory ? state.future : [],
    isDirty: skipHistory ? state.isDirty : true,
    saveStatus: skipHistory ? state.saveStatus : 'dirty',
    ...(pageOrderChanged && state.selectedSpreadIndices.length > 0
      ? { selectedSpreadIndices: [], selectionAnchorSpreadIndex: null }
      : {}),
  };
}

let saveFlashTimer: ReturnType<typeof setTimeout> | null = null;

export const useBookStore = create<BookStudioState>((set, get) => {
  lusterClient.setSaveStatusListener((status, saveKind, savedAtIso) => {
    set((s) => {
      const nextDirty = status === 'saved' ? false : s.isDirty;
      const activeBook = s.activeBook;
      lusterClient.setWindowDirtyState(
        Boolean(activeBook && nextDirty),
        activeBook?.id ?? null,
        activeBook?.title
      );
      return {
        saveStatus: status,
        isDirty: nextDirty,
        lastSaveKind: saveKind ?? s.lastSaveKind,
        lastSavedAt: savedAtIso ?? s.lastSavedAt,
      };
    });
  });

  return {
  view: 'library',
  books: [],
  loadingLibrary: true,
  activeBook: null,
  activeSetupDraft: null,
  isDirty: false,
  saveStatus: 'saved',
  lastSaveKind: null,
  lastSavedAt: null,
  saveFlashVisible: false,
  importProgress: null,
  recoveredFromBackup: null,
  pendingAutosaveRecovery: null,
  past: [],
  future: [],
  studioPhase: 'editing',
  setupTab: 'specs',
  creationDialogTab: null,
  activeSpreadIndex: 1,
  selectedSpreadIndices: [],
  selectionAnchorSpreadIndex: null,
  finalizingPreviewSpreadIndex: null,
  activePageId: null,
  selectedElementId: null,
  selectedCoverElementId: null,
  selectedSpannedId: null,
  coverStudioOpen: false,
  zoomMode: 'fit',
  zoomPercent: 100,
  showPrintGuides: false,
  scrollWheelMode: (() => {
    try {
      const saved = window.localStorage?.getItem('booksmith.scrollWheelMode');
      if (saved === 'zoom' || saved === 'flip' || saved === 'scroll') return saved;
    } catch {
      // ignore storage errors
    }
    return 'zoom';
  })(),
  inspectorTab: 'page',
  lightboxPhotoId: null,
  photoLibraryModalOpen: false,
  brokenPhotoIds: {},

  loadLibrary: async () => {
    set({ loadingLibrary: true });
    const books = await lusterClient.listBooks();
    set({ books, loadingLibrary: false });
  },

  loadSampleBooks: async () => {
    const { addedCount, books } = await lusterClient.loadSampleBooks();
    set({ books });
    return addedCount;
  },

  startNewBookSetup: () => {
    set({
      view: 'new-book-setup',
      activeSetupDraft: null,
      setupTab: 'specs',
      creationDialogTab: null,
    });
  },

  resumeSetupDraft: async (bookId) => {
    const loaded = await lusterClient.loadBook(bookId);
    if (!loaded) return;
    set({
      view: 'new-book-setup',
      activeSetupDraft: loaded,
      setupTab: loaded.setupDraft?.lastTab ?? 'specs',
      creationDialogTab: null,
    });
  },

  autosaveSetupDraft: async (draft) => {
    const saved = await lusterClient.saveSetupDraft(draft);
    const books = await lusterClient.listBooks();
    set((s) => ({
      books,
      activeSetupDraft: s.view === 'new-book-setup' ? saved : s.activeSetupDraft,
    }));
  },

  discardSetupDraft: async (bookId) => {
    await lusterClient.deleteBook(bookId);
    const books = await lusterClient.listBooks();
    set((s) => ({
      books,
      activeSetupDraft: s.activeSetupDraft?.id === bookId ? null : s.activeSetupDraft,
    }));
  },

  cancelNewBookSetup: () => {
    set({
      view: 'library',
      activeSetupDraft: null,
      setupTab: 'specs',
      creationDialogTab: null,
    });
  },

  setSetupTab: (tab) => set({ setupTab: tab }),

  openBook: async (bookId, startOnSpread) => {
    await lusterClient.flushPendingSave(false);
    const loaded = await lusterClient.loadBookWithMeta(bookId);
    if (!loaded) return;
    const book = loaded.book;
    if (book.isSetupDraft) {
      set({
        view: 'new-book-setup',
        activeSetupDraft: book,
        setupTab: book.setupDraft?.lastTab ?? 'specs',
        creationDialogTab: null,
      });
      return;
    }
    lastHistoryMeta = { key: null, timestampMs: 0 };
    const spreads = buildSpreads(book.pages);
    const defaultSpreadIdx =
      typeof startOnSpread === 'number'
        ? startOnSpread
        : spreads.length > 2
        ? 2 // Start on an engaging 2-page spread with imagery if available
        : 0;
    const targetSpread =
      spreads.find((s) => s.index === defaultSpreadIdx) ?? spreads[0];
    const focusPage = targetSpread.leftPage ?? targetSpread.rightPage ?? book.pages[0] ?? null;

    lusterClient.setWindowDirtyState(false, book.id, book.title);
    set({
      view: 'editor',
      activeBook: book,
      activeSetupDraft: null,
      isDirty: false,
      saveStatus: 'saved',
      lastSaveKind: 'manual',
      lastSavedAt: book.updatedAt,
      saveFlashVisible: false,
      recoveredFromBackup: loaded.recoveredFromBackup
        ? loaded.backupFilename ?? 'automatic backup'
        : book.pendingRecovery?.sourceLabel ?? null,
      pendingAutosaveRecovery: loaded.hasAutosaveRecovery
        ? loaded.autosaveMeta ?? null
        : null,
      past: [],
      future: [],
      studioPhase: 'editing',
      activeSpreadIndex: targetSpread.index,
      selectedSpreadIndices: [],
      selectionAnchorSpreadIndex: null,
      finalizingPreviewSpreadIndex: null,
      activePageId: focusPage?.id ?? null,
      selectedElementId: null,
      selectedSpannedId: null,
      inspectorTab: 'page',
      zoomMode: 'fit',
      zoomPercent: 100,
    });
    saveCoverSnapshotForBook(book);
  },

  closeToLibrary: async () => {
    if (get().isDirty) {
      await get().manualSave();
    } else if (get().activeBook) {
      saveCoverSnapshotForBook(get().activeBook!);
    }
    const books = await lusterClient.listBooks();
    lastHistoryMeta = { key: null, timestampMs: 0 };
    lusterClient.setWindowDirtyState(false, null);
    set({
      view: 'library',
      books,
      activeBook: null,
      isDirty: false,
      saveStatus: 'saved',
      lastSaveKind: null,
      saveFlashVisible: false,
      recoveredFromBackup: null,
      pendingAutosaveRecovery: null,
      selectedSpreadIndices: [],
      selectionAnchorSpreadIndex: null,
      selectedElementId: null,
      selectedSpannedId: null,
      lightboxPhotoId: null,
      studioPhase: 'editing',
      finalizingPreviewSpreadIndex: null,
    });
  },

  discardAndCloseToLibrary: async () => {
    const current = get().activeBook;
    if (current) {
      await lusterClient.clearTempAutosave(current.id);
    }
    const books = await lusterClient.listBooks();
    lastHistoryMeta = { key: null, timestampMs: 0 };
    lusterClient.setWindowDirtyState(false, null);
    set({
      view: 'library',
      books,
      activeBook: null,
      isDirty: false,
      saveStatus: 'saved',
      lastSaveKind: null,
      saveFlashVisible: false,
      recoveredFromBackup: null,
      pendingAutosaveRecovery: null,
      selectedElementId: null,
      selectedSpannedId: null,
      lightboxPhotoId: null,
      studioPhase: 'editing',
      finalizingPreviewSpreadIndex: null,
    });
  },

  createBook: async (input) => {
    const book = await lusterClient.createBook(input);
    const books = await lusterClient.listBooks();
    set({
      books,
      view: 'editor',
      activeBook: book,
      activeSetupDraft: null,
      past: [],
      future: [],
      studioPhase: 'editing',
      activeSpreadIndex: -1, // Open freshly created book on Cover view
      finalizingPreviewSpreadIndex: null,
      activePageId: book.pages[0]?.id ?? null,
      selectedElementId: null,
      selectedSpannedId: null,
      inspectorTab: 'page',
      zoomMode: 'fit',
      zoomPercent: 100,
    });
  },

  deleteBook: async (bookId) => {
    await lusterClient.deleteBook(bookId);
    removeCoverSnapshot(bookId);
    const books = await lusterClient.listBooks();
    set({ books });
  },

  importBookFile: async (file) => {
    const imported = await lusterClient.importBookProjectFile(file);
    if (!imported) return false;
    const books = await lusterClient.listBooks();
    set({ books });
    await get().openBook(imported.id, 0);
    return true;
  },

  undo: () => {
    const { past, future, activeBook } = get();
    if (!activeBook || past.length === 0) return;
    const previous = past[past.length - 1];
    const nextPast = past.slice(0, -1);
    lastHistoryMeta = { key: null, timestampMs: 0 };
    lusterClient.scheduleSave(previous);
    set({
      activeBook: previous,
      past: nextPast,
      future: [activeBook, ...future.slice(0, MAX_HISTORY - 1)],
      selectedElementId: null,
      selectedSpannedId: null,
      saveStatus: 'dirty',
    });
  },

  redo: () => {
    const { past, future, activeBook } = get();
    if (!activeBook || future.length === 0) return;
    const next = future[0];
    const nextFuture = future.slice(1);
    lastHistoryMeta = { key: null, timestampMs: 0 };
    lusterClient.scheduleSave(next);
    set({
      activeBook: next,
      past: [...past.slice(-(MAX_HISTORY - 1)), activeBook],
      future: nextFuture,
      selectedElementId: null,
      selectedSpannedId: null,
      saveStatus: 'dirty',
    });
  },

  setActiveSpread: (spreadIndex, focusPageId) => {
    const book = get().activeBook;
    if (!book) return;
    const spreads = buildSpreads(book.pages);
    const target = spreads.find((s) => s.index === spreadIndex) ?? spreads[0];
    const nextPageId =
      focusPageId ??
      target.leftPage?.id ??
      target.rightPage?.id ??
      get().activePageId;
    set((s) => ({
      activeSpreadIndex: target.index,
      selectedSpreadIndices: [],
      selectionAnchorSpreadIndex: target.index >= 0 ? target.index : null,
      activePageId: nextPageId,
      selectedElementId: null,
      selectedSpannedId: null,
      inspectorTab:
        target.index === -1
          ? 'page'
          : s.inspectorTab === 'element'
          ? 'page'
          : s.inspectorTab,
    }));
  },

  selectSpreadRange: (targetSpreadIndex) => {
    const book = get().activeBook;
    if (!book || targetSpreadIndex < 0) return;
    const spreads = buildSpreads(book.pages).filter((sp) => sp.kind !== 'cover');
    const target = spreads.find((sp) => sp.index === targetSpreadIndex);
    if (!target) return;

    const currentState = get();
    const anchor =
      currentState.selectionAnchorSpreadIndex !== null &&
      currentState.selectionAnchorSpreadIndex >= 0
        ? currentState.selectionAnchorSpreadIndex
        : currentState.activeSpreadIndex >= 0
        ? currentState.activeSpreadIndex
        : targetSpreadIndex;

    const lo = Math.min(anchor, targetSpreadIndex);
    const hi = Math.max(anchor, targetSpreadIndex);
    const range = spreads
      .filter((sp) => sp.index >= lo && sp.index <= hi)
      .map((sp) => sp.index);

    const nextPageId =
      target.leftPage?.id ?? target.rightPage?.id ?? currentState.activePageId;

    set((s) => ({
      activeSpreadIndex: target.index,
      activePageId: nextPageId,
      selectedSpreadIndices: range.length > 1 ? range : [],
      selectionAnchorSpreadIndex: anchor,
      selectedElementId: null,
      selectedSpannedId: null,
      inspectorTab: s.inspectorTab === 'element' ? 'page' : s.inspectorTab,
    }));
  },

  toggleSpreadSelection: (targetSpreadIndex) => {
    const book = get().activeBook;
    if (!book || targetSpreadIndex < 0) return;
    const spreads = buildSpreads(book.pages).filter((sp) => sp.kind !== 'cover');
    const target = spreads.find((sp) => sp.index === targetSpreadIndex);
    if (!target) return;

    const currentState = get();
    const validIndices = new Set(spreads.map((sp) => sp.index));
    const nextSet = new Set<number>(
      currentState.selectedSpreadIndices.filter((idx) => validIndices.has(idx))
    );
    if (nextSet.size === 0 && currentState.activeSpreadIndex >= 0 && validIndices.has(currentState.activeSpreadIndex)) {
      nextSet.add(currentState.activeSpreadIndex);
    }

    if (nextSet.has(targetSpreadIndex)) {
      if (nextSet.size > 1) {
        nextSet.delete(targetSpreadIndex);
      }
    } else {
      nextSet.add(targetSpreadIndex);
    }

    const sorted = Array.from(nextSet).sort((a, b) => a - b);
    const focusSpreadIndex = nextSet.has(targetSpreadIndex)
      ? targetSpreadIndex
      : sorted[sorted.length - 1] ?? targetSpreadIndex;
    const focusSpread = spreads.find((sp) => sp.index === focusSpreadIndex) ?? target;
    const nextPageId =
      focusSpread.leftPage?.id ?? focusSpread.rightPage?.id ?? currentState.activePageId;

    set((s) => ({
      activeSpreadIndex: focusSpread.index,
      activePageId: nextPageId,
      selectedSpreadIndices: sorted.length > 1 ? sorted : [],
      selectionAnchorSpreadIndex: focusSpread.index,
      selectedElementId: null,
      selectedSpannedId: null,
      inspectorTab: s.inspectorTab === 'element' ? 'page' : s.inspectorTab,
    }));
  },

  clearSpreadSelection: () => {
    set((s) => ({
      selectedSpreadIndices: [],
      selectionAnchorSpreadIndex: s.activeSpreadIndex >= 0 ? s.activeSpreadIndex : null,
    }));
  },

  setActivePage: (pageId, preferredTab) => {
    const book = get().activeBook;
    if (!book) return;
    const spreadIndex = findSpreadIndexForPage(book.pages, pageId);
    set((s) => ({
      activeSpreadIndex: spreadIndex,
      activePageId: pageId,
      ...(spreadIndex !== s.activeSpreadIndex
        ? {
            selectedSpreadIndices: [],
            selectionAnchorSpreadIndex: spreadIndex >= 0 ? spreadIndex : null,
          }
        : {}),
      selectedElementId: null,
      selectedSpannedId: null,
      inspectorTab:
        preferredTab ?? (s.inspectorTab === 'element' ? 'page' : s.inspectorTab),
    }));
  },

  selectElement: (pageId, elementId) => {
    set((s) => ({
      activePageId: pageId,
      selectedElementId: elementId,
      selectedSpannedId: null,
      inspectorTab: elementId ? 'element' : s.inspectorTab === 'element' ? 'page' : s.inspectorTab,
    }));
  },

  selectSpanned: (spannedId) => {
    set((s) => ({
      selectedElementId: null,
      selectedSpannedId: spannedId,
      inspectorTab: spannedId ? 'element' : s.inspectorTab === 'element' ? 'page' : s.inspectorTab,
    }));
  },

  clearSelection: (preferredTab) => {
    set((s) => ({
      selectedElementId: null,
      selectedSpannedId: null,
      selectedCoverElementId: null,
      inspectorTab: preferredTab ?? s.inspectorTab,
    }));
  },

  setInspectorTab: (tab) => set({ inspectorTab: tab }),

  setZoomFit: () => set({ zoomMode: 'fit', zoomPercent: 100 }),

  stepZoom: (delta) =>
    set((s) => ({
      zoomMode: 'manual',
      zoomPercent: Math.max(50, Math.min(200, s.zoomPercent + delta)),
    })),

  togglePrintGuides: () => set((s) => ({ showPrintGuides: !s.showPrintGuides })),

  setScrollWheelMode: (mode) => {
    try {
      window.localStorage?.setItem('booksmith.scrollWheelMode', mode);
    } catch {
      // ignore storage errors
    }
    set({ scrollWheelMode: mode });
  },

  setLightboxPhoto: (photoId) => set({ lightboxPhotoId: photoId }),
  setPhotoLibraryModalOpen: (open) => set({ photoLibraryModalOpen: open }),

  markPhotoBroken: (photoId, broken) =>
    set((s) => {
      if (Boolean(s.brokenPhotoIds[photoId]) === broken) return s;
      const next = { ...s.brokenPhotoIds };
      if (broken) next[photoId] = true;
      else delete next[photoId];
      return { brokenPhotoIds: next };
    }),

  setBrokenPhotoScanResults: (brokenIds) => {
    const brokenSet = new Set(brokenIds);
    const nextMap: Record<string, boolean> = {};
    for (const id of brokenIds) nextMap[id] = true;
    set((s) => ({
      ...commitBookMutation(s, (book) => ({
        ...book,
        photos: book.photos.map((p) => ({
          ...p,
          broken: brokenSet.has(p.id) ? true : undefined,
        })),
      })),
      brokenPhotoIds: nextMap,
    }));
  },

  batchReplacePhotoAssets: (replacementsByPhotoId) => {
    const keys = Object.keys(replacementsByPhotoId);
    if (keys.length === 0) return 0;
    let restoredCount = 0;
    set((s) => {
      const nextBroken = { ...s.brokenPhotoIds };
      const patch = commitBookMutation(s, (book) => ({
        ...book,
        photos: book.photos.map((p) => {
          const rep = replacementsByPhotoId[p.id];
          if (!rep) return p;
          restoredCount += 1;
          delete nextBroken[p.id];
          return {
            ...p,
            filename: rep.filename || p.filename,
            src: rep.src,
            previewSrc: rep.previewSrc,
            thumbnailSrc: rep.thumbnailSrc,
            quarantinedFile: rep.quarantinedFile ?? p.quarantinedFile,
            previewFile: rep.previewFile,
            thumbnailFile: rep.thumbnailFile,
            widthPx: rep.widthPx || p.widthPx,
            heightPx: rep.heightPx || p.heightPx,
            sizeBytes: rep.sizeBytes ?? p.sizeBytes,
            fileHash: rep.fileHash || p.fileHash,
            broken: undefined,
          };
        }),
      }));
      return {
        ...patch,
        brokenPhotoIds: nextBroken,
      };
    });
    return restoredCount;
  },

  restoreAllBrokenPhotos: async () => {
    const book = get().activeBook;
    if (!book) return false;
    await get().relinkPhotoLibrary();
    const updated = get().activeBook;
    if (!updated) return false;
    await get().rebuildPreviews(updated.previewQuality ?? 'balanced');
    set((s) => ({
      ...commitBookMutation(s, (b) => ({
        ...b,
        photos: b.photos.map((p) => (p.broken ? { ...p, broken: undefined } : p)),
      })),
      brokenPhotoIds: {},
    }));
    return true;
  },

  setStudioPhase: (phase) =>
    set((s) => ({
      studioPhase: phase,
      creationDialogTab: phase === 'creation' ? s.setupTab : null,
    })),
  setFinalizingPreviewSpreadIndex: (spreadIndex) =>
    set({ finalizingPreviewSpreadIndex: spreadIndex }),

  openCreationDialog: (tab) =>
    set((s) =>
      tab
        ? {
            studioPhase: 'creation',
            setupTab: tab,
            creationDialogTab: tab,
          }
        : {
            studioPhase: s.studioPhase === 'creation' ? 'editing' : s.studioPhase,
            creationDialogTab: null,
          }
    ),

  updateBookTitle: (title) =>
    set((s) =>
      commitBookMutation(
        s,
        (book) => ({
          ...book,
          title: title.trim() || book.title,
        }),
        false,
        'book:title'
      )
    ),

  updateBookSpecs: (patch) =>
    set((s) =>
      commitBookMutation(
        s,
        (book) => ({
          ...book,
          ...(patch.title !== undefined ? { title: patch.title.trim() || book.title } : {}),
          ...(patch.subtitle !== undefined ? { subtitle: patch.subtitle } : {}),
          ...(patch.author !== undefined ? { author: patch.author } : {}),
          ...(patch.coverType !== undefined ? { coverType: patch.coverType } : {}),
          ...(patch.paperType !== undefined ? { paperType: patch.paperType } : {}),
        }),
        false,
        'book:specs'
      )
    ),

  updateThemeSelection: (selection) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const resolved = resolveBookTheme(selection, book.themeId);
        const syncedThemeId = closestLegacyThemeId(selection);
        const prevFamilyId = book.themeSelection?.templateFamilyId;
        const familyChanged = prevFamilyId !== selection.templateFamilyId;
        const nextBorderWidthIn =
          selection.templateFamilyId === 'modern'
            ? Math.max(0.08, resolved.defaultBorderWidthIn || 0.1)
            : 0;
        const nextBorderColor =
          selection.templateFamilyId === 'modern'
            ? resolved.textPrimary
            : resolved.borderDefault;
        return {
          ...book,
          themeId: syncedThemeId,
          themeSelection: selection,
          pages: book.pages.map((page) => ({
            ...page,
            elements: page.elements.map((el) => {
              if (el.type === 'text') {
                const fontFamily =
                  el.role === 'title'
                    ? resolved.headingFont
                    : el.role === 'caption' || el.role === 'subtitle'
                    ? resolved.captionFont
                    : resolved.bodyFont;
                const color =
                  el.role === 'caption' || el.role === 'subtitle' || el.role === 'copyright'
                    ? resolved.textMuted
                    : resolved.textPrimary;
                return { ...el, fontFamily, color };
              }
              return {
                ...el,
                borderColor: nextBorderColor,
                ...(familyChanged ? { borderWidthIn: nextBorderWidthIn } : {}),
              };
            }),
          })),
        };
      })
    ),

  saveAsNewProjectWithFormat: async (newFormatId, newTitle) => {
    const current = get().activeBook;
    if (!current) return false;
    await get().manualSave();
    const forked = await lusterClient.forkVersionToNewBook(
      current.id,
      'current',
      newTitle.trim() || `${current.title} (${newFormatId})`
    );
    if (!forked) return false;
    const resized: BookProject = { ...forked, formatId: newFormatId };
    await lusterClient.saveBook(resized, true);
    const books = await lusterClient.listBooks();
    set({ books });
    await get().openBook(resized.id, 0);
    return true;
  },

  updateCover: (patch) =>
    set((s) =>
      commitBookMutation(
        s,
        (book) => {
          const nextCover: CoverPanelContent = { ...book.cover, ...patch };
          if (!patch.studio && book.cover.studio) {
            let studioChanged = false;
            const nextStudio = { ...book.cover.studio };
            if (patch.spineAllCaps !== undefined) {
              nextStudio.spineAllCaps = patch.spineAllCaps;
              studioChanged = true;
            }
            if (patch.spineText !== undefined && book.cover.studio.spineOverride !== undefined) {
              nextStudio.spineOverride = patch.spineText;
              studioChanged = true;
            }
            if (studioChanged) {
              nextCover.studio = nextStudio;
            }
          }
          return {
            ...book,
            cover: nextCover,
          };
        },
        false,
        `book:cover:${Object.keys(patch).sort().join(',')}`
      )
    ),

  setCoverStudioOpen: (open) => set({ coverStudioOpen: open }),

  selectCoverElement: (elementId) =>
    set((s) => ({
      selectedCoverElementId: elementId,
      selectedElementId: null,
      selectedSpannedId: null,
      inspectorTab: elementId ? 'element' : s.inspectorTab,
    })),

  setCoverMode: (mode) =>
    set((s) => {
      const book = s.activeBook;
      if (!book) return {};
      const format = BLURB_FORMATS[book.formatId];
      const theme = getEffectiveBookTheme(book);
      const next = commitBookMutation(s, (b) => {
        const nextCover: CoverPanelContent = {
          ...b.cover,
          coverMode: mode,
        };
        if (mode === 'studio' && !nextCover.studio) {
          nextCover.studio = createDefaultCoverStudioConfig(b);
        }
        if (mode === 'manual' && !nextCover.manual) {
          nextCover.manual = {
            templateId: 'cover-basic-full-bleed',
            frontElements: instantiateCoverManualTemplate(
              'cover-basic-full-bleed',
              format.trimWidthIn,
              format.trimHeightIn,
              theme,
              {
                title: b.title,
                subtitle: b.subtitle,
                author: b.author,
                photoId: b.cover.frontPhotoId ?? b.photos[0]?.id ?? null,
              }
            ),
            backgroundColor: b.cover.backgroundColor,
            textColor: b.cover.textColor,
          };
        }
        return { ...b, cover: nextCover };
      });
      return {
        ...next,
        selectedCoverElementId: null,
        inspectorTab: mode === 'manual' ? 'layout' : 'page',
      };
    }),

  applyCoverStudio: (config) =>
    set((s) => {
      const next = commitBookMutation(s, (book) => {
        const existingOverlays =
          config.overlayElements !== undefined
            ? config.overlayElements
            : book.cover.studio?.overlayElements ?? [];
        return {
          ...book,
          cover: {
            ...book.cover,
            coverMode: 'studio',
            studio: { ...config, overlayElements: existingOverlays },
            frontPhotoId: config.usePhoto ? config.photoId : null,
            frontZoom: config.photoZoom,
            frontPanX: config.photoPanX,
            frontPanY: config.photoPanY,
            backPhotoId:
              config.backPhotoId !== undefined ? config.backPhotoId : book.cover.backPhotoId,
            spineText:
              config.spineOverride !== undefined ? config.spineOverride : book.cover.spineText,
            spineAllCaps:
              config.spineAllCaps !== undefined
                ? config.spineAllCaps
                : book.cover.spineAllCaps,
            backBlurb:
              config.backBlurbOverride !== undefined
                ? config.backBlurbOverride
                : book.cover.backBlurb,
            frontFlapText:
              config.frontFlapOverride !== undefined
                ? config.frontFlapOverride
                : book.cover.frontFlapText,
            backFlapText:
              config.backFlapOverride !== undefined
                ? config.backFlapOverride
                : book.cover.backFlapText,
          },
        };
      });
      return {
        ...next,
        coverStudioOpen: false,
        selectedCoverElementId: null,
      };
    }),

  addCoverStudioOverlayPhotoBox: () =>
    set((s) => {
      const book = s.activeBook;
      if (!book) return {};
      const coverDims = computeCoverDimensions(book);
      const frontX =
        (coverDims.hasFlaps ? coverDims.flapWidthIn : 0) +
        coverDims.backWidthIn +
        coverDims.spineWidthIn;
      const w = Math.min(coverDims.frontWidthIn * 0.42, 3.2);
      const h = Math.min(coverDims.heightIn * 0.34, 2.8);
      const newBox: PhotoBoxElement = {
        id: createElementId('cov-ov-photo'),
        type: 'photo',
        rect: {
          x: Number((frontX + (coverDims.frontWidthIn - w) / 2).toFixed(3)),
          y: Number(((coverDims.heightIn - h) / 2).toFixed(3)),
          width: Number(w.toFixed(3)),
          height: Number(h.toFixed(3)),
        },
        photoId: null,
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0.04,
        borderColor: '#FFFFFF',
      };
      const next = commitBookMutation(s, (b) => {
        const currentStudio = getEffectiveCoverStudioConfig(b);
        return {
          ...b,
          cover: {
            ...b.cover,
            coverMode: 'studio',
            studio: {
              ...currentStudio,
              overlayElements: [...(currentStudio.overlayElements ?? []), newBox],
            },
          },
        };
      });
      return {
        ...next,
        selectedCoverElementId: newBox.id,
        inspectorTab: 'element',
      };
    }),

  addCoverStudioOverlayTextBox: () =>
    set((s) => {
      const book = s.activeBook;
      if (!book) return {};
      const coverDims = computeCoverDimensions(book);
      const theme = getEffectiveBookTheme(book);
      const currentStudio = getEffectiveCoverStudioConfig(book);
      const arch = getCoverArchetypeById(currentStudio.archetypeId);
      const pal = resolveCoverStudioPalette(arch, currentStudio, theme);
      const frontX =
        (coverDims.hasFlaps ? coverDims.flapWidthIn : 0) +
        coverDims.backWidthIn +
        coverDims.spineWidthIn;
      const w = Number(Math.min(coverDims.frontWidthIn * 0.64, 4.5).toFixed(3));
      const h = Number(Math.max(0.7, coverDims.heightIn * 0.11).toFixed(3));
      const newText: TextBoxElement = {
        id: createElementId('cov-ov-text'),
        type: 'text',
        rect: {
          x: Number((frontX + (coverDims.frontWidthIn - w) / 2).toFixed(3)),
          y: Number((coverDims.heightIn * 0.42).toFixed(3)),
          width: w,
          height: h,
        },
        content: '',
        placeholder: 'Overlay Caption or Badge',
        fontFamily: currentStudio.headlineFontOverride || arch.headlineFont,
        fontSizePt: 18,
        bold: false,
        italic: false,
        underline: false,
        align: 'center',
        color: pal.wrapInkColor,
        backgroundColor: pal.boardColor,
        backgroundOpacity: 0.78,
        paddingIn: 0.08,
        role: 'subtitle',
      };
      const next = commitBookMutation(s, (b) => {
        const st = getEffectiveCoverStudioConfig(b);
        return {
          ...b,
          cover: {
            ...b.cover,
            coverMode: 'studio',
            studio: {
              ...st,
              overlayElements: [...(st.overlayElements ?? []), newText],
            },
          },
        };
      });
      return {
        ...next,
        selectedCoverElementId: newText.id,
        inspectorTab: 'element',
      };
    }),

  updateCoverStudioOverlayElement: (elementId, patch) =>
    set((s) =>
      commitBookMutation(
        s,
        (book) => {
          const st = getEffectiveCoverStudioConfig(book);
          const list = st.overlayElements ?? [];
          return {
            ...book,
            cover: {
              ...book.cover,
              studio: {
                ...st,
                overlayElements: list.map((el) =>
                  el.id === elementId ? ({ ...el, ...patch } as PageElement) : el
                ),
              },
            },
          };
        },
        false,
        `cover:studio-overlay:${elementId}:${Object.keys(patch).sort().join(',')}`
      )
    ),

  placePhotoInCoverStudioOverlayBox: (elementId, photoId) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const st = getEffectiveCoverStudioConfig(book);
        const list = st.overlayElements ?? [];
        return {
          ...book,
          cover: {
            ...book.cover,
            studio: {
              ...st,
              overlayElements: list.map((el) =>
                el.id === elementId && el.type === 'photo'
                  ? { ...el, photoId, zoom: 1, panX: 0, panY: 0 }
                  : el
              ),
            },
          },
        };
      })
    ),

  deleteCoverStudioOverlayElement: (elementId) =>
    set((s) => {
      const next = commitBookMutation(s, (book) => {
        const st = getEffectiveCoverStudioConfig(book);
        const list = st.overlayElements ?? [];
        return {
          ...book,
          cover: {
            ...book.cover,
            studio: {
              ...st,
              overlayElements: list.filter((el) => el.id !== elementId),
            },
          },
        };
      });
      return {
        ...next,
        selectedCoverElementId:
          s.selectedCoverElementId === elementId ? null : s.selectedCoverElementId,
      };
    }),

  convertCoverStudioToEditable: () =>
    set((s) => {
      const book = s.activeBook;
      if (!book) return {};
      const coverDims = computeCoverDimensions(book);
      const theme = getEffectiveBookTheme(book);
      const currentStudio = getEffectiveCoverStudioConfig(book);
      const arch = getCoverArchetypeById(currentStudio.archetypeId);
      const pal = resolveCoverStudioPalette(arch, currentStudio, theme);
      const { backdropStudio, wrapElements } = convertStudioCoverToElements(
        currentStudio,
        book,
        coverDims,
        theme
      );

      const next = commitBookMutation(s, (b) => ({
        ...b,
        cover: {
          ...b.cover,
          coverMode: 'manual',
          manual: {
            templateId: `converted-${currentStudio.archetypeId}`,
            frontElements: b.cover.manual?.frontElements ?? [],
            wrapElements,
            backdropStudio,
            backgroundColor: pal.boardColor,
            textColor: pal.wrapInkColor,
          },
        },
      }));
      return {
        ...next,
        selectedCoverElementId: wrapElements[0]?.id ?? null,
        inspectorTab: 'element',
        toastMessage: `Converted "${arch.name}" to movable photo & text elements (graphic backdrop preserved).`,
      };
    }),

  clearCoverManualBackdrop: () =>
    set((s) =>
      commitBookMutation(s, (book) => {
        if (!book.cover.manual) return book;
        return {
          ...book,
          cover: {
            ...book.cover,
            manual: {
              ...book.cover.manual,
              backdropStudio: null,
            },
          },
        };
      })
    ),

  applyCoverManualTemplate: (templateId) =>
    set((s) => {
      const book = s.activeBook;
      if (!book) return {};
      const format = BLURB_FORMATS[book.formatId];
      const theme = getEffectiveBookTheme(book);
      const next = commitBookMutation(s, (b) => {
        const existingElements = b.cover.manual?.frontElements;
        const elements = instantiateCoverManualTemplate(
          templateId,
          format.trimWidthIn,
          format.trimHeightIn,
          theme,
          {
            title: b.title,
            subtitle: b.subtitle,
            author: b.author,
            photoId: b.cover.frontPhotoId ?? b.photos[0]?.id ?? null,
          },
          existingElements
        );
        return {
          ...b,
          cover: {
            ...b.cover,
            coverMode: 'manual',
            manual: {
              ...(b.cover.manual ?? { templateId, frontElements: [] }),
              templateId,
              frontElements: elements,
              wrapElements: undefined,
              backdropStudio: null,
            },
          },
        };
      });
      return { ...next, selectedCoverElementId: null };
    }),

  addCoverManualPhotoBox: () =>
    set((s) => {
      const book = s.activeBook;
      if (!book) return {};
      const format = BLURB_FORMATS[book.formatId];
      const coverDims = computeCoverDimensions(book);
      const isWrapManual = Boolean(book.cover.manual?.wrapElements);
      const frontX = isWrapManual
        ? (coverDims.hasFlaps ? coverDims.flapWidthIn : 0) +
          coverDims.backWidthIn +
          coverDims.spineWidthIn
        : 0;
      const w = Math.min(format.trimWidthIn * 0.52, 4.2);
      const h = Math.min(format.trimHeightIn * 0.42, 3.6);
      const newBox: PhotoBoxElement = {
        id: createElementId('cov-photo'),
        type: 'photo',
        rect: {
          x: Number((frontX + (format.trimWidthIn - w) / 2).toFixed(3)),
          y: Number(((format.trimHeightIn - h) / 2).toFixed(3)),
          width: Number(w.toFixed(3)),
          height: Number(h.toFixed(3)),
        },
        photoId: null,
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        borderWidthIn: 0,
        borderColor: '#FFFFFF',
      };
      const next = commitBookMutation(s, (b) => {
        const existing = b.cover.manual ?? {
          templateId: 'cover-basic-blank',
          frontElements: [],
        };
        return {
          ...b,
          cover: {
            ...b.cover,
            coverMode: 'manual',
            manual: existing.wrapElements
              ? {
                  ...existing,
                  wrapElements: [...existing.wrapElements, newBox],
                }
              : {
                  ...existing,
                  frontElements: [...existing.frontElements, newBox],
                },
          },
        };
      });
      return {
        ...next,
        selectedCoverElementId: newBox.id,
        inspectorTab: 'element',
      };
    }),

  addCoverManualTextBox: () =>
    set((s) => {
      const book = s.activeBook;
      if (!book) return {};
      const format = BLURB_FORMATS[book.formatId];
      const coverDims = computeCoverDimensions(book);
      const isWrapManual = Boolean(book.cover.manual?.wrapElements);
      const frontX = isWrapManual
        ? (coverDims.hasFlaps ? coverDims.flapWidthIn : 0) +
          coverDims.backWidthIn +
          coverDims.spineWidthIn
        : 0;
      const theme = getEffectiveBookTheme(book);
      const w = Number((format.trimWidthIn * 0.72).toFixed(3));
      const h = Number(Math.max(0.75, format.trimHeightIn * 0.12).toFixed(3));
      const newText: TextBoxElement = {
        id: createElementId('cov-text'),
        type: 'text',
        rect: {
          x: Number((frontX + (format.trimWidthIn - w) / 2).toFixed(3)),
          y: Number((format.trimHeightIn * 0.16).toFixed(3)),
          width: w,
          height: h,
        },
        content: '',
        placeholder: 'Cover Title or Text',
        fontFamily: theme.headingFont,
        fontSizePt: 24,
        bold: true,
        italic: false,
        underline: false,
        align: 'center',
        color: book.cover.manual?.textColor || book.cover.textColor || theme.coverText,
        role: 'title',
      };
      const next = commitBookMutation(s, (b) => {
        const existing = b.cover.manual ?? {
          templateId: 'cover-basic-blank',
          frontElements: [],
        };
        return {
          ...b,
          cover: {
            ...b.cover,
            coverMode: 'manual',
            manual: existing.wrapElements
              ? {
                  ...existing,
                  wrapElements: [...existing.wrapElements, newText],
                }
              : {
                  ...existing,
                  frontElements: [...existing.frontElements, newText],
                },
          },
        };
      });
      return {
        ...next,
        selectedCoverElementId: newText.id,
        inspectorTab: 'element',
      };
    }),

  updateCoverManualElement: (elementId, patch) =>
    set((s) =>
      commitBookMutation(
        s,
        (book) => {
          const manual = book.cover.manual;
          if (!manual) return book;
          if (manual.wrapElements?.some((el) => el.id === elementId)) {
            return {
              ...book,
              cover: {
                ...book.cover,
                manual: {
                  ...manual,
                  wrapElements: manual.wrapElements.map((el) =>
                    el.id === elementId ? ({ ...el, ...patch } as PageElement) : el
                  ),
                },
              },
            };
          }
          return {
            ...book,
            cover: {
              ...book.cover,
              manual: {
                ...manual,
                frontElements: manual.frontElements.map((el) =>
                  el.id === elementId ? ({ ...el, ...patch } as PageElement) : el
                ),
              },
            },
          };
        },
        false,
        `cover:manual:${elementId}:${Object.keys(patch).sort().join(',')}`
      )
    ),

  placePhotoInCoverManualBox: (elementId, photoId) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const manual = book.cover.manual;
        if (!manual) return book;
        if (manual.wrapElements?.some((el) => el.id === elementId)) {
          return {
            ...book,
            cover: {
              ...book.cover,
              frontPhotoId: photoId ?? book.cover.frontPhotoId,
              manual: {
                ...manual,
                wrapElements: manual.wrapElements.map((el) =>
                  el.id === elementId && el.type === 'photo'
                    ? { ...el, photoId, zoom: 1, panX: 0, panY: 0 }
                    : el
                ),
              },
            },
          };
        }
        return {
          ...book,
          cover: {
            ...book.cover,
            frontPhotoId: photoId ?? book.cover.frontPhotoId,
            manual: {
              ...manual,
              frontElements: manual.frontElements.map((el) =>
                el.id === elementId && el.type === 'photo'
                  ? { ...el, photoId, zoom: 1, panX: 0, panY: 0 }
                  : el
              ),
            },
          },
        };
      })
    ),

  deleteCoverManualElement: (elementId) =>
    set((s) => {
      const next = commitBookMutation(s, (book) => {
        const manual = book.cover.manual;
        if (!manual) return book;
        if (manual.wrapElements?.some((el) => el.id === elementId)) {
          return {
            ...book,
            cover: {
              ...book.cover,
              manual: {
                ...manual,
                wrapElements: manual.wrapElements.filter((el) => el.id !== elementId),
              },
            },
          };
        }
        return {
          ...book,
          cover: {
            ...book.cover,
            manual: {
              ...manual,
              frontElements: manual.frontElements.filter((el) => el.id !== elementId),
            },
          },
        };
      });
      return {
        ...next,
        selectedCoverElementId:
          s.selectedCoverElementId === elementId ? null : s.selectedCoverElementId,
      };
    }),

  updateCoverOverride: (patch) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        coverOverride: { ...book.coverOverride, ...patch },
      }))
    ),

  switchTheme: (themeId, scope = 'book', pageId) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const nextTheme = BOOK_THEMES[themeId];
        const matchedIds =
          scope === 'book'
            ? new Set(book.pages.map((p) => p.id))
            : pageId || scope === 'selected-spreads'
            ? getMatchingPageIdsForScope(book.pages, pageId ?? book.pages[0]?.id ?? '', scope, {
                selectedSpreadIndices: s.selectedSpreadIndices,
              })
            : new Set<string>();
        return {
          ...book,
          themeId: scope === 'book' ? themeId : book.themeId,
          themeSelection:
            scope === 'book'
              ? {
                  ...legacyThemeIdToSelection(themeId),
                  templateFamilyId: book.themeSelection?.templateFamilyId ?? 'basic',
                }
              : book.themeSelection,
          pages: book.pages.map((page) => {
            if (!matchedIds.has(page.id)) return page;
            return {
              ...page,
              background:
                scope === 'book'
                  ? page.background
                  : { mode: 'solid', color: nextTheme.pageBg },
              elements: page.elements.map((el) => {
                if (el.type === 'text') {
                  const fontFamily =
                    el.role === 'title'
                      ? nextTheme.headingFont
                      : el.role === 'caption' || el.role === 'subtitle'
                      ? nextTheme.captionFont
                      : nextTheme.bodyFont;
                  const color =
                    el.role === 'caption' || el.role === 'subtitle' || el.role === 'copyright'
                      ? nextTheme.textMuted
                      : nextTheme.textPrimary;
                  return { ...el, fontFamily, color };
                }
                return { ...el, borderColor: nextTheme.borderDefault };
              }),
            };
          }),
        };
      })
    ),

  addPhotos: (newPhotos) => {
    if (newPhotos.length === 0) return;
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        photos: [...book.photos, ...newPhotos],
      }))
    );
  },

  deletePhotoFromLibrary: (photoId) => {
    set((s) => {
      const patch = commitBookMutation(s, (book) => ({
        ...book,
        photos: book.photos.filter((p) => p.id !== photoId),
        cover: {
          ...book.cover,
          frontPhotoId: book.cover.frontPhotoId === photoId ? null : book.cover.frontPhotoId,
          backPhotoId: book.cover.backPhotoId === photoId ? null : book.cover.backPhotoId,
        },
        spannedPhotos: book.spannedPhotos.map((sp) =>
          sp.photoId === photoId ? { ...sp, photoId: null } : sp
        ),
        pages: book.pages.map((page) => ({
          ...page,
          background:
            page.background.photoId === photoId
              ? { ...page.background, photoId: null }
              : page.background,
          elements: page.elements.map((el) =>
            el.type === 'photo' && el.photoId === photoId ? { ...el, photoId: null } : el
          ),
          stashedPhotos: page.stashedPhotos
            ? page.stashedPhotos.filter((st) => st.photoId !== photoId)
            : undefined,
        })),
      }));
      const nextBroken = { ...s.brokenPhotoIds };
      delete nextBroken[photoId];
      return {
        ...patch,
        brokenPhotoIds: nextBroken,
        lightboxPhotoId: s.lightboxPhotoId === photoId ? null : s.lightboxPhotoId,
      };
    });
  },

  replacePhotoAsset: (photoId, replacement) => {
    set((s) => {
      const patch = commitBookMutation(s, (book) => ({
        ...book,
        photos: book.photos.map((p) =>
          p.id === photoId
            ? {
                ...p,
                filename: replacement.filename || p.filename,
                src: replacement.src,
                previewSrc: replacement.previewSrc,
                thumbnailSrc: replacement.thumbnailSrc,
                quarantinedFile: replacement.quarantinedFile ?? p.quarantinedFile,
                previewFile: replacement.previewFile,
                thumbnailFile: replacement.thumbnailFile,
                widthPx: replacement.widthPx,
                heightPx: replacement.heightPx,
                sizeBytes: replacement.sizeBytes ?? p.sizeBytes,
                fileHash: replacement.fileHash || p.fileHash,
                broken: undefined,
              }
            : p
        ),
      }));
      const nextBroken = { ...s.brokenPhotoIds };
      delete nextBroken[photoId];
      return {
        ...patch,
        brokenPhotoIds: nextBroken,
      };
    });
  },

  reorderPhotosInLibrary: (fromPhotoId, toPhotoId) => {
    if (fromPhotoId === toPhotoId) return;
    set((s) =>
      commitBookMutation(s, (book) => {
        const list = [...book.photos];
        const fromIdx = list.findIndex((p) => p.id === fromPhotoId);
        const toIdx = list.findIndex((p) => p.id === toPhotoId);
        if (fromIdx < 0 || toIdx < 0) return book;
        const [moved] = list.splice(fromIdx, 1);
        list.splice(toIdx, 0, moved);
        return {
          ...book,
          photos: list.map((p, idx) => ({ ...p, sortOrder: idx })),
        };
      })
    );
  },

  createVirtualFolder: (folderName) => {
    const clean = folderName.trim();
    if (!clean) return;
    set((s) =>
      commitBookMutation(s, (book) => {
        const existing = book.virtualFolders ?? [];
        if (existing.includes(clean)) return book;
        return { ...book, virtualFolders: [...existing, clean] };
      })
    );
  },

  renameVirtualFolder: (oldName, newName) => {
    const clean = newName.trim();
    if (!clean || clean === oldName) return;
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        virtualFolders: (book.virtualFolders ?? []).map((f) => (f === oldName ? clean : f)),
        photos: book.photos.map((p) =>
          (p.virtualFolder ?? p.relativeFolder) === oldName
            ? { ...p, virtualFolder: clean }
            : p
        ),
      }))
    );
  },

  deleteVirtualFolder: (folderName) => {
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        virtualFolders: (book.virtualFolders ?? []).filter((f) => f !== folderName),
        photos: book.photos.map((p) =>
          p.virtualFolder === folderName ? { ...p, virtualFolder: undefined } : p
        ),
      }))
    );
  },

  assignPhotosToFolder: (photoIds, folderName) => {
    if (photoIds.length === 0) return;
    const idSet = new Set(photoIds);
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        virtualFolders:
          folderName && !(book.virtualFolders ?? []).includes(folderName)
            ? [...(book.virtualFolders ?? []), folderName]
            : book.virtualFolders,
        photos: book.photos.map((p) =>
          idSet.has(p.id) ? { ...p, virtualFolder: folderName } : p
        ),
      }))
    );
  },

  updatePhotoTags: (photoId, tags) => {
    const cleaned = Array.from(
      new Set(tags.map((t) => t.trim()).filter(Boolean))
    );
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        photos: book.photos.map((p) =>
          p.id === photoId ? { ...p, tags: cleaned } : p
        ),
      }))
    );
  },

  addCustomFont: (fontName) => {
    const clean = fontName.trim();
    if (!clean) return;
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        customFonts: book.customFonts.includes(clean)
          ? book.customFonts
          : [...book.customFonts, clean],
      }))
    );
  },

  setPreviewQuality: (quality) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        previewQuality: quality,
      }))
    ),

  rebuildPreviews: async (quality) => {
    const book = get().activeBook;
    if (!book) return;
    const result = await lusterClient.rebuildBookPreviews(book.id, book.photos, quality);
    if (result.cancelled) return;
    set((s) =>
      commitBookMutation(s, (b) => ({
        ...b,
        previewQuality: quality,
        photos: b.photos.map((p) =>
          result.updatedPreviewUrls[p.id]
            ? { ...p, previewSrc: result.updatedPreviewUrls[p.id] }
            : p
        ),
      }))
    );
  },

  setImportProgress: (progress) => set({ importProgress: progress }),

  cancelImport: async () => {
    await lusterClient.cancelPhotoBatch();
  },

  manualSave: async () => {
    const current = get().activeBook;
    if (!current) return;
    const saved = await lusterClient.saveBook(current, true);
    saveCoverSnapshotForBook(saved);
    const books = await lusterClient.listBooks();
    lusterClient.setWindowDirtyState(false, saved.id, saved.title);
    if (saveFlashTimer) clearTimeout(saveFlashTimer);
    set({
      activeBook: saved,
      books,
      isDirty: false,
      saveStatus: 'saved',
      lastSaveKind: 'manual',
      lastSavedAt: saved.updatedAt,
      saveFlashVisible: true,
      pendingAutosaveRecovery: null,
    });
    saveFlashTimer = setTimeout(() => {
      set({ saveFlashVisible: false });
    }, 2400);
  },

  flushSave: async () => {
    await get().manualSave();
  },

  recoverFromAutosave: async () => {
    const current = get().activeBook;
    if (!current) return;
    const recovered = await lusterClient.recoverAutosave(current.id);
    if (!recovered) {
      set({ pendingAutosaveRecovery: null });
      return;
    }
    lusterClient.setWindowDirtyState(true, recovered.id, recovered.title);
    set({
      activeBook: recovered,
      isDirty: true,
      saveStatus: 'dirty',
      pendingAutosaveRecovery: null,
      recoveredFromBackup: 'Temporary Autosave (save manually to keep)',
      past: [],
      future: [],
    });
  },

  discardAutosaveRecovery: async () => {
    const current = get().activeBook;
    if (current) {
      await lusterClient.clearTempAutosave(current.id);
    }
    set({ pendingAutosaveRecovery: null });
  },

  relinkPhotoLibrary: async () => {
    const current = get().activeBook;
    if (!current) return;
    const relinked = await lusterClient.relinkPhotoLibrary(current.id);
    if (relinked) {
      set({ activeBook: relinked });
    }
  },

  dismissRecoveryBanner: () => set({ recoveredFromBackup: null }),

  publishEdition: async (notes) => {
    await get().flushSave(false);
    const current = get().activeBook;
    if (!current) return 0;
    const res = await lusterClient.publishEdition(current, notes);
    const books = await lusterClient.listBooks();
    set({
      activeBook: res.book,
      books,
      saveStatus: 'saved',
      lastSavedAt: res.book.updatedAt,
      recoveredFromBackup: null,
    });
    return res.latestEditionNumber;
  },

  saveAlternateVersion: async (label, description) => {
    await get().flushSave(false);
    const current = get().activeBook;
    if (!current) return;
    await lusterClient.createAlternateVersion(current, label, description);
  },

  restoreBookVersion: async (bookId, filename) => {
    await get().flushSave(false);
    const restored = await lusterClient.restoreVersion(bookId, filename);
    if (!restored) return false;
    const books = await lusterClient.listBooks();
    if (get().activeBook?.id === bookId) {
      lastHistoryMeta = { key: null, timestampMs: 0 };
      const spreads = buildSpreads(restored.pages);
      const safeSpread = spreads.find((s) => s.index === get().activeSpreadIndex) ?? spreads[0];
      set({
        activeBook: restored,
        books,
        past: [],
        future: [],
        saveStatus: 'saved',
        lastSavedAt: restored.updatedAt,
        activeSpreadIndex: safeSpread.index,
        activePageId: safeSpread.leftPage?.id ?? safeSpread.rightPage?.id ?? restored.pages[0]?.id ?? null,
        selectedElementId: null,
        selectedSpannedId: null,
      });
    } else {
      set({ books });
    }
    return true;
  },

  promoteRecoveryToMain: async () => {
    const current = get().activeBook;
    if (!current) return;
    const promoted = await lusterClient.promoteRecoveryToMain(current.id);
    const books = await lusterClient.listBooks();
    set({
      activeBook: promoted ?? { ...current, pendingRecovery: undefined },
      books,
      recoveredFromBackup: null,
      saveStatus: 'saved',
    });
  },

  forkVersionToNewBook: async (bookId, filename, newTitle, openImmediately = false) => {
    await get().flushSave(false);
    const forked = await lusterClient.forkVersionToNewBook(bookId, filename, newTitle);
    if (!forked) return false;
    const books = await lusterClient.listBooks();
    set({ books });
    if (openImmediately) {
      await get().openBook(forked.id, 0);
    }
    return true;
  },

  addPage: (section = 'body', insertAfterPageId, blank = true) => {
    const state = get();
    const book = state.activeBook;
    if (!book) return;
    const format = BLURB_FORMATS[book.formatId];
    const theme = getEffectiveBookTheme(book);
    const mirrorElements = book.autoMirrorTemplates !== false;

    const targetTemplateId =
      section === 'subsection'
        ? DEFAULT_SECTION_TEMPLATE_IDS.subsection
        : blank
        ? 'blank-canvas'
        : DEFAULT_SECTION_TEMPLATE_IDS[section];
    const tplDef =
      getTemplateDefinitionById(targetTemplateId) ??
      getTemplateDefinitionById('blank-canvas');
    const template =
      PAGE_TEMPLATES.find((t) => t.id === targetTemplateId) ??
      PAGE_TEMPLATES.find((t) => t.id === 'blank-canvas') ??
      PAGE_TEMPLATES[0];

    const insertIdx = (() => {
      const idx = insertAfterPageId
        ? book.pages.findIndex((p) => p.id === insertAfterPageId)
        : book.pages.length - 1;
      return idx >= 0 ? idx + 1 : book.pages.length;
    })();
    const newSide = getPageSide(insertIdx);
    const instantiated = tplDef
      ? instantiatePageTemplate(
          tplDef,
          format.trimWidthIn,
          format.trimHeightIn,
          theme,
          newSide,
          mirrorElements
        )
      : {
          elements: template.buildElements(format.trimWidthIn, format.trimHeightIn, theme),
          pageFlourishes: undefined,
        };

    const hydratedElements =
      targetTemplateId !== 'blank-canvas'
        ? hydrateSectionSmartText(
            instantiated.elements,
            section,
            buildSectionSmartTextContext(book, {
              subsectionTitle: section === 'subsection' ? 'Photos' : undefined,
              subsectionSubtitle: section === 'subsection' ? '' : undefined,
            })
          )
        : instantiated.elements;

    const newPage: BookPage = {
      id: createElementId('pg'),
      section,
      templateId: tplDef?.id ?? template.id,
      subsectionTitle: section === 'subsection' ? 'Photos' : undefined,
      subsectionSubtitle: section === 'subsection' ? '' : undefined,
      tocAutoUpdate: section === 'toc' ? true : undefined,
      background: { mode: 'theme-default' },
      pageNumber: {
        visible: section === 'body' || section === 'subsection',
        pinOnTop: false,
      },
      strips: {
        headerEnabled: false,
        headerText: '',
        footerEnabled: false,
        footerText: '',
        siderEnabled: false,
        siderText: '',
      },
      marginSlots: instantiated.pageFlourishes,
      elements: hydratedElements,
    };

    set((s) => {
      const patch = commitBookMutation(s, (b) => {
        const idx = insertAfterPageId
          ? b.pages.findIndex((p) => p.id === insertAfterPageId)
          : b.pages.length - 1;
        const rawPages = [...b.pages];
        rawPages.splice(idx >= 0 ? idx + 1 : rawPages.length, 0, newPage);
        const reconciledPages = reconcilePagesAfterParityShift(
          b.pages,
          rawPages,
          format.trimWidthIn,
          b.autoMirrorTemplates !== false
        );
        return {
          ...b,
          pages: reconciledPages,
          spannedPhotos: reconcileSpannedPhotosForPages(b.spannedPhotos, reconciledPages),
        };
      });
      const updatedPages = patch.activeBook?.pages ?? book.pages;
      return {
        ...patch,
        activeSpreadIndex: findSpreadIndexForPage(updatedPages, newPage.id),
        activePageId: newPage.id,
        selectedElementId: null,
        selectedSpannedId: null,
        inspectorTab: 'layout',
      };
    });
  },

  addSpread: (insertAfterPageId) => {
    const state = get();
    const book = state.activeBook;
    if (!book) return;
    const format = BLURB_FORMATS[book.formatId];
    const theme = getEffectiveBookTheme(book);
    const template =
      PAGE_TEMPLATES.find((t) => t.id === 'blank-canvas') ?? PAGE_TEMPLATES[0];

    const makeBlankPage = (): BookPage => ({
      id: createElementId('pg'),
      section: 'body',
      templateId: template.id,
      background: { mode: 'theme-default' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: {
        headerEnabled: false,
        headerText: '',
        footerEnabled: false,
        footerText: '',
        siderEnabled: false,
        siderText: '',
      },
      elements: template.buildElements(format.trimWidthIn, format.trimHeightIn, theme),
    });

    const leftNew = makeBlankPage();
    const rightNew = makeBlankPage();

    set((s) => {
      const patch = commitBookMutation(s, (b) => {
        const idx = insertAfterPageId
          ? b.pages.findIndex((p) => p.id === insertAfterPageId)
          : b.pages.length - 1;
        const rawPages = [...b.pages];
        rawPages.splice(idx >= 0 ? idx + 1 : rawPages.length, 0, leftNew, rightNew);
        const reconciledPages = reconcilePagesAfterParityShift(
          b.pages,
          rawPages,
          format.trimWidthIn,
          b.autoMirrorTemplates !== false
        );
        return {
          ...b,
          pages: reconciledPages,
          spannedPhotos: reconcileSpannedPhotosForPages(b.spannedPhotos, reconciledPages),
        };
      });
      const updatedPages = patch.activeBook?.pages ?? book.pages;
      return {
        ...patch,
        activeSpreadIndex: findSpreadIndexForPage(updatedPages, leftNew.id),
        activePageId: leftNew.id,
        selectedElementId: null,
        selectedSpannedId: null,
        inspectorTab: 'layout',
      };
    });
  },

  duplicatePage: (pageId) => {
    const state = get();
    const book = state.activeBook;
    if (!book) return;
    const sourceIdx = book.pages.findIndex((p) => p.id === pageId);
    if (sourceIdx < 0) return;
    const format = BLURB_FORMATS[book.formatId];
    const target = book.pages[sourceIdx];
    const rawCopy = clonePageWithFreshIds(target);
    const insertIdx = sourceIdx + 1;
    // Duplicate lands on the immediately adjacent side (opposite parity of source)
    const copy =
      getPageSide(sourceIdx) !== getPageSide(insertIdx)
        ? mirrorPageForSideChange(rawCopy, format.trimWidthIn, book.autoMirrorTemplates !== false)
        : rawCopy;

    set((s) => {
      const patch = commitBookMutation(s, (b) => {
        const idx = b.pages.findIndex((p) => p.id === pageId);
        const rawPages = [...b.pages];
        rawPages.splice(idx >= 0 ? idx + 1 : rawPages.length, 0, copy);
        const reconciledPages = reconcilePagesAfterParityShift(
          b.pages,
          rawPages,
          format.trimWidthIn,
          b.autoMirrorTemplates !== false
        );
        return {
          ...b,
          pages: reconciledPages,
          spannedPhotos: reconcileSpannedPhotosForPages(b.spannedPhotos, reconciledPages),
        };
      });
      const updatedPages = patch.activeBook?.pages ?? book.pages;
      return {
        ...patch,
        activeSpreadIndex: findSpreadIndexForPage(updatedPages, copy.id),
        activePageId: copy.id,
        selectedElementId: null,
        selectedSpannedId: null,
      };
    });
  },

  duplicateSpread: (leftPageId, rightPageId) => {
    const state = get();
    const book = state.activeBook;
    if (!book) return;
    const format = BLURB_FORMATS[book.formatId];
    const sourceIds = [leftPageId, rightPageId].filter((id): id is string => Boolean(id));
    if (sourceIds.length === 0) return;
    const copies = sourceIds
      .map((id) => book.pages.find((p) => p.id === id))
      .filter((p): p is BookPage => Boolean(p))
      .map((p) => clonePageWithFreshIds(p));
    if (copies.length === 0) return;
    const insertAfterId = sourceIds[sourceIds.length - 1];
    set((s) => {
      const patch = commitBookMutation(s, (b) => {
        const idx = b.pages.findIndex((p) => p.id === insertAfterId);
        const rawPages = [...b.pages];
        rawPages.splice(idx >= 0 ? idx + 1 : rawPages.length, 0, ...copies);
        const reconciledPages = reconcilePagesAfterParityShift(
          b.pages,
          rawPages,
          format.trimWidthIn,
          b.autoMirrorTemplates !== false
        );
        return {
          ...b,
          pages: reconciledPages,
          spannedPhotos: reconcileSpannedPhotosForPages(b.spannedPhotos, reconciledPages),
        };
      });
      const updatedPages = patch.activeBook?.pages ?? book.pages;
      return {
        ...patch,
        activeSpreadIndex: findSpreadIndexForPage(updatedPages, copies[0].id),
        activePageId: copies[0].id,
        selectedElementId: null,
        selectedSpannedId: null,
      };
    });
  },

  deletePage: (pageId) => {
    const state = get();
    if (!state.activeBook || state.activeBook.pages.length <= 2) return;
    const format = BLURB_FORMATS[state.activeBook.formatId];
    set((s) => {
      const patch = commitBookMutation(s, (b) => {
        const rawPages = b.pages.filter((p) => p.id !== pageId);
        const reconciledPages = reconcilePagesAfterParityShift(
          b.pages,
          rawPages,
          format.trimWidthIn,
          b.autoMirrorTemplates !== false
        );
        return {
          ...b,
          pages: reconciledPages,
          spannedPhotos: reconcileSpannedPhotosForPages(b.spannedPhotos, reconciledPages),
        };
      });
      const remaining = patch.activeBook?.pages ?? [];
      const fallback = remaining[0] ?? null;
      return {
        ...patch,
        activePageId: fallback?.id ?? null,
        activeSpreadIndex: fallback ? findSpreadIndexForPage(remaining, fallback.id) : -1,
        selectedElementId: null,
        selectedSpannedId: null,
      };
    });
  },

  deleteSpread: (leftPageId, rightPageId) => {
    const state = get();
    const book = state.activeBook;
    if (!book) return;
    const format = BLURB_FORMATS[book.formatId];
    const idsToRemove = new Set(
      [leftPageId, rightPageId].filter((id): id is string => Boolean(id))
    );
    if (idsToRemove.size === 0 || book.pages.length - idsToRemove.size < 2) return;
    set((s) => {
      const patch = commitBookMutation(s, (b) => {
        const rawPages = b.pages.filter((p) => !idsToRemove.has(p.id));
        const reconciledPages = reconcilePagesAfterParityShift(
          b.pages,
          rawPages,
          format.trimWidthIn,
          b.autoMirrorTemplates !== false
        );
        return {
          ...b,
          pages: reconciledPages,
          spannedPhotos: reconcileSpannedPhotosForPages(b.spannedPhotos, reconciledPages),
        };
      });
      const remaining = patch.activeBook?.pages ?? [];
      const fallback = remaining[0] ?? null;
      return {
        ...patch,
        activePageId: fallback?.id ?? null,
        activeSpreadIndex: fallback ? findSpreadIndexForPage(remaining, fallback.id) : -1,
        selectedElementId: null,
        selectedSpannedId: null,
      };
    });
  },

  deletePages: (pageIds) => {
    const state = get();
    const book = state.activeBook;
    if (!book) return;
    const format = BLURB_FORMATS[book.formatId];
    const maxDeletable = Math.max(0, book.pages.length - 2);
    const uniqueValidIds = Array.from(
      new Set(pageIds.filter((id) => book.pages.some((p) => p.id === id)))
    ).slice(0, maxDeletable);
    if (uniqueValidIds.length === 0) return;

    const idsToRemove = new Set(uniqueValidIds);
    const firstRemovedIdx = book.pages.findIndex((p) => idsToRemove.has(p.id));

    set((s) => {
      const patch = commitBookMutation(s, (b) => {
        const rawPages = b.pages.filter((p) => !idsToRemove.has(p.id));
        const reconciledPages = reconcilePagesAfterParityShift(
          b.pages,
          rawPages,
          format.trimWidthIn,
          b.autoMirrorTemplates !== false
        );
        return {
          ...b,
          pages: reconciledPages,
          spannedPhotos: reconcileSpannedPhotosForPages(b.spannedPhotos, reconciledPages),
        };
      });
      const remaining = patch.activeBook?.pages ?? [];
      const fallback =
        remaining[Math.min(Math.max(0, firstRemovedIdx), Math.max(0, remaining.length - 1))] ??
        remaining[0] ??
        null;
      return {
        ...patch,
        activePageId: fallback?.id ?? null,
        activeSpreadIndex: fallback ? findSpreadIndexForPage(remaining, fallback.id) : -1,
        selectedElementId: null,
        selectedSpannedId: null,
      };
    });
  },

  reorderPages: (fromIndex, toIndex) => {
    set((s) =>
      commitBookMutation(s, (b) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= b.pages.length ||
          toIndex >= b.pages.length ||
          fromIndex === toIndex
        ) {
          return b;
        }
        const format = BLURB_FORMATS[b.formatId];
        const rawPages = [...b.pages];
        const [moved] = rawPages.splice(fromIndex, 1);
        rawPages.splice(toIndex, 0, moved);
        const reconciledPages = reconcilePagesAfterParityShift(
          b.pages,
          rawPages,
          format.trimWidthIn,
          b.autoMirrorTemplates !== false
        );
        return {
          ...b,
          pages: reconciledPages,
          spannedPhotos: reconcileSpannedPhotosForPages(b.spannedPhotos, reconciledPages),
        };
      })
    );
  },

  swapSpreadPages: (leftPageId, rightPageId) => {
    set((s) =>
      commitBookMutation(s, (b) => {
        const leftIdx = b.pages.findIndex((p) => p.id === leftPageId);
        const rightIdx = b.pages.findIndex((p) => p.id === rightPageId);
        if (leftIdx < 0 || rightIdx < 0 || leftIdx === rightIdx) return b;
        const format = BLURB_FORMATS[b.formatId];
        const rawPages = [...b.pages];
        const temp = rawPages[leftIdx];
        rawPages[leftIdx] = rawPages[rightIdx];
        rawPages[rightIdx] = temp;
        const reconciledPages = reconcilePagesAfterParityShift(
          b.pages,
          rawPages,
          format.trimWidthIn,
          b.autoMirrorTemplates !== false
        );
        return {
          ...b,
          pages: reconciledPages,
          spannedPhotos: reconcileSpannedPhotosForPages(b.spannedPhotos, reconciledPages),
        };
      })
    );
  },

  updatePageSection: (pageId, section) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const format = BLURB_FORMATS[book.formatId];
        const theme = getEffectiveBookTheme(book);
        const mirrorElements = book.autoMirrorTemplates !== false;
        const targetPage = book.pages.find((p) => p.id === pageId);
        const clearSpannedForPage =
          Boolean(targetPage && targetPage.section !== section && section !== 'body');
        return {
          ...book,
          spannedPhotos: clearSpannedForPage
            ? book.spannedPhotos.filter(
                (sp) => sp.leftPageId !== pageId && sp.rightPageId !== pageId
              )
            : book.spannedPhotos,
          pages: book.pages.map((page, pageIdx) => {
            if (page.id !== pageId) return page;
            const sectionChanged = page.section !== section;
            const nextTitle =
              section === 'subsection'
                ? page.subsectionTitle || 'Photos'
                : page.subsectionTitle;
            const nextSubtitle =
              section === 'subsection'
                ? page.subsectionSubtitle ?? ''
                : page.subsectionSubtitle;
            let updated: BookPage = {
              ...page,
              section,
              subsectionTitle: nextTitle,
              subsectionSubtitle: nextSubtitle,
              tocAutoUpdate:
                section === 'toc' ? page.tocAutoUpdate ?? true : page.tocAutoUpdate,
            };

            const defaultTplId = DEFAULT_SECTION_TEMPLATE_IDS[section];
            const needsDefaultTemplate =
              sectionChanged ||
              (section === 'toc' &&
                !updated.elements.some((el) => el.type === 'text' && el.role === 'toc-entry'));

            if (needsDefaultTemplate && defaultTplId) {
              const def = getTemplateDefinitionById(defaultTplId);
              if (def && def.scope === 'page') {
                updated = applyPageTemplateDefinition(
                  updated,
                  def,
                  format.trimWidthIn,
                  format.trimHeightIn,
                  theme,
                  getPageSide(pageIdx),
                  mirrorElements,
                  { preserveTitle: false }
                );
              } else {
                const legacy = PAGE_TEMPLATES.find((t) => t.id === defaultTplId);
                if (legacy) {
                  updated = applyTemplatePreservingPhotos(
                    updated,
                    legacy,
                    format.trimWidthIn,
                    format.trimHeightIn,
                    theme,
                    getPageSide(pageIdx),
                    mirrorElements
                  );
                }
              }
              updated = {
                ...updated,
                subsectionTitle: nextTitle,
                subsectionSubtitle: nextSubtitle,
                elements: hydrateSectionSmartText(
                  updated.elements,
                  section,
                  buildSectionSmartTextContext(book, updated)
                ),
              };
            }
            return updated;
          }),
        };
      })
    ),

  updateSubsectionTitle: (pageId, title) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((page) => {
          if (page.id !== pageId) return page;
          const textEls = page.elements.filter((el): el is TextBoxElement => el.type === 'text');
          const titleElId = textEls.find((el) => el.role === 'title')?.id ?? textEls[0]?.id;
          return {
            ...page,
            subsectionTitle: title,
            elements: page.elements.map((el) =>
              el.type === 'text' && el.id === titleElId
                ? { ...el, content: title }
                : el
            ),
          };
        }),
      }))
    ),

  updateSubsectionSubtitle: (pageId, subtitle) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((page) => {
          if (page.id !== pageId) return page;
          const textEls = page.elements.filter((el): el is TextBoxElement => el.type === 'text');
          const titleElId = textEls.find((el) => el.role === 'title')?.id ?? textEls[0]?.id;
          const subElId =
            textEls.find((el) => el.role === 'subtitle')?.id ??
            textEls.find((el) => el.id !== titleElId)?.id;
          return {
            ...page,
            subsectionSubtitle: subtitle,
            elements: page.elements.map((el) =>
              el.type === 'text' && el.id === subElId
                ? { ...el, content: subtitle }
                : el
            ),
          };
        }),
      }))
    ),

  setTocAutoUpdate: (pageId, auto) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((p) =>
          p.id === pageId ? { ...p, tocAutoUpdate: auto } : p
        ),
      }))
    ),

  setAutoMirrorTemplates: (enabled) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        autoMirrorTemplates: enabled,
      }))
    ),

  applyTemplateToPage: (pageId, templateId, scope = 'page') =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const def = getTemplateDefinitionById(templateId);
        const legacyTpl = PAGE_TEMPLATES.find((t) => t.id === templateId);
        if (!def && !legacyTpl) return book;
        const targetPage = book.pages.find((p) => p.id === pageId);
        if (!targetPage) return book;
        const format = BLURB_FORMATS[book.formatId];
        const theme = getEffectiveBookTheme(book);
        const mirrorElements = book.autoMirrorTemplates !== false;
        const matchedIds = getMatchingPageIdsForScope(book.pages, pageId, scope, {
          bookOnlyBodyAndTarget: true,
          selectedSpreadIndices: s.selectedSpreadIndices,
        });
        return {
          ...book,
          pages: book.pages.map((page, pageIdx) => {
            if (!matchedIds.has(page.id) || page.locked) return page;
            const side = getPageSide(pageIdx);
            let nextPage =
              def && def.scope === 'page'
                ? applyPageTemplateDefinition(
                    page,
                    def,
                    format.trimWidthIn,
                    format.trimHeightIn,
                    theme,
                    side,
                    mirrorElements
                  )
                : applyTemplatePreservingPhotos(
                    page,
                    legacyTpl!,
                    format.trimWidthIn,
                    format.trimHeightIn,
                    theme,
                    side,
                    mirrorElements
                  );
            // Preserve synced Chapter Title & Optional Subtitle text when switching chapter templates,
            // and hydrate smart/ghost text for special section templates while keeping user-written copy.
            if (nextPage.section === 'subsection') {
              const textEls = nextPage.elements.filter(
                (el): el is TextBoxElement => el.type === 'text'
              );
              const titleId = textEls.find((el) => el.role === 'title')?.id ?? textEls[0]?.id;
              const subId =
                textEls.find((el) => el.role === 'subtitle')?.id ??
                textEls.find((el) => el.id !== titleId)?.id;
              nextPage = {
                ...nextPage,
                elements: nextPage.elements.map((el) => {
                  if (el.type !== 'text') return el;
                  if (el.id === titleId && nextPage.subsectionTitle !== undefined) {
                    return { ...el, content: nextPage.subsectionTitle };
                  }
                  if (el.id === subId && nextPage.subsectionSubtitle !== undefined) {
                    return { ...el, content: nextPage.subsectionSubtitle };
                  }
                  return el;
                }),
              };
            } else if (nextPage.section !== 'body' && templateId !== 'blank-canvas') {
              const prevByRole = new Map<string, string[]>();
              for (const el of page.elements) {
                if (el.type === 'text' && el.content.trim()) {
                  const key = el.role ?? 'body';
                  const list = prevByRole.get(key) ?? [];
                  list.push(el.content);
                  prevByRole.set(key, list);
                }
              }
              const hydrated = hydrateSectionSmartText(
                nextPage.elements,
                nextPage.section,
                buildSectionSmartTextContext(book, nextPage)
              );
              const roleCursor = new Map<string, number>();
              nextPage = {
                ...nextPage,
                elements: hydrated.map((el) => {
                  if (el.type !== 'text') return el;
                  const key = el.role ?? 'body';
                  const idx = roleCursor.get(key) ?? 0;
                  roleCursor.set(key, idx + 1);
                  const prior = prevByRole.get(key)?.[idx];
                  if (
                    prior &&
                    (key === 'body' ||
                      key === 'copyright' ||
                      (key === 'title' &&
                        nextPage.section !== 'title-page' &&
                        nextPage.section !== 'about-author'))
                  ) {
                    return { ...el, content: prior };
                  }
                  return el;
                }),
              };
            }
            return nextPage;
          }),
        };
      })
    ),

  applySpreadTemplate: (leftPageId, rightPageId, templateId, scope = 'spread') =>
    set((s) => {
      const patch = commitBookMutation(s, (book) => {
        const def = getTemplateDefinitionById(templateId);
        if (!def || def.scope !== 'spread') return book;
        const format = BLURB_FORMATS[book.formatId];
        const theme = getEffectiveBookTheme(book);
        const pairs = getTwoPageSpreadPairsForScope(
          book.pages,
          leftPageId,
          rightPageId,
          scope,
          { selectedSpreadIndices: s.selectedSpreadIndices }
        );
        let nextBook = book;
        for (const pair of pairs) {
          const leftPage = nextBook.pages.find((p) => p.id === pair.leftPageId);
          const rightPage = nextBook.pages.find((p) => p.id === pair.rightPageId);
          if (!leftPage || !rightPage || leftPage.locked || rightPage.locked) continue;
          nextBook = applySpreadTemplateDefinition(
            nextBook,
            pair.leftPageId,
            pair.rightPageId,
            def,
            format.trimWidthIn,
            format.trimHeightIn,
            theme
          );
        }
        return nextBook;
      });
      return {
        ...patch,
        selectedElementId: null,
        selectedSpannedId: null,
      };
    }),

  applyCustomLayoutToPage: (pageId, layoutId) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const layout = book.customLayouts.find((l) => l.id === layoutId);
        if (!layout) return book;
        const theme = getEffectiveBookTheme(book);
        const syntheticTemplate = {
          id: layout.id,
          name: layout.name,
          sections: [layout.section],
          photoCount: layout.photoCount,
          hasCaptions: layout.hasCaptions,
          buildElements: (): PageElement[] =>
            layout.elements.map((item) =>
              item.type === 'photo'
                ? {
                    id: createElementId('ph'),
                    type: 'photo' as const,
                    rect: { ...item.rect },
                    photoId: null,
                    zoom: 1,
                    panX: 0,
                    panY: 0,
                    rotation: 0 as const,
                    borderWidthIn: 0,
                    borderColor: theme.borderDefault,
                  }
                : {
                    id: createElementId('tx'),
                    type: 'text' as const,
                    rect: { ...item.rect },
                    content: item.placeholder,
                    fontFamily: item.role === 'title' ? theme.headingFont : theme.bodyFont,
                    fontSizePt: item.fontSizePt,
                    bold: item.role === 'title',
                    italic: item.role === 'caption',
                    underline: false,
                    align: item.align,
                    color: item.role === 'caption' ? theme.textMuted : theme.textPrimary,
                    role: item.role,
                  }
            ),
        };
        const format = BLURB_FORMATS[book.formatId];
        return {
          ...book,
          pages: book.pages.map((page) =>
            page.id === pageId
              ? applyTemplatePreservingPhotos(
                  page,
                  syntheticTemplate,
                  format.trimWidthIn,
                  format.trimHeightIn,
                  theme
                )
              : page
          ),
        };
      })
    ),

  saveCurrentPageAsCustomLayout: (pageId, name) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const page = book.pages.find((p) => p.id === pageId);
        if (!page) return book;
        const photoCount = page.elements.filter((e) => e.type === 'photo').length;
        const hasCaptions = page.elements.some(
          (e) => e.type === 'text' && (e.role === 'caption' || Boolean(e.linkedPhotoBoxId))
        );
        const preset: CustomLayoutPreset = {
          id: createElementId('mylayout'),
          name: name.trim() || `My Layout (${photoCount} photo${photoCount === 1 ? '' : 's'})`,
          section: page.section,
          photoCount,
          hasCaptions,
          elements: page.elements.map((el) =>
            el.type === 'photo'
              ? { type: 'photo', rect: { ...el.rect }, hasLinkedCaption: Boolean(el.linkedCaptionId) }
              : {
                  type: 'text',
                  rect: { ...el.rect },
                  role: el.role,
                  fontSizePt: el.fontSizePt,
                  align: el.align,
                  placeholder: el.content.slice(0, 60) || 'Text box…',
                }
          ),
        };
        return {
          ...book,
          customLayouts: [preset, ...book.customLayouts],
        };
      })
    ),

  updatePageBackground: (pageId, patch, scope = 'page') =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const matchedIds = getMatchingPageIdsForScope(book.pages, pageId, scope, {
          selectedSpreadIndices: s.selectedSpreadIndices,
        });
        return {
          ...book,
          pages: book.pages.map((p) =>
            matchedIds.has(p.id) ? { ...p, background: { ...p.background, ...patch } } : p
          ),
        };
      })
    ),

  updatePageNumberSettings: (pageId, patch, scope = 'page') =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const matchedIds = getMatchingPageIdsForScope(book.pages, pageId, scope, {
          selectedSpreadIndices: s.selectedSpreadIndices,
        });
        return {
          ...book,
          pages: book.pages.map((p) =>
            matchedIds.has(p.id) ? { ...p, pageNumber: { ...p.pageNumber, ...patch } } : p
          ),
        };
      })
    ),

  updatePageStrips: (pageId, patch, scope = 'page') =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const matchedIds = getMatchingPageIdsForScope(book.pages, pageId, scope, {
          selectedSpreadIndices: s.selectedSpreadIndices,
        });
        return {
          ...book,
          pages: book.pages.map((p) =>
            matchedIds.has(p.id) ? { ...p, strips: { ...p.strips, ...patch } } : p
          ),
        };
      })
    ),

  applyMarginSlotsToScope: (pageId, marginSlots, scope) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const targetIdx = book.pages.findIndex((p) => p.id === pageId);
        const targetSide = targetIdx >= 0 ? getPageSide(targetIdx) : 'right';
        const matchedIds = getMatchingPageIdsForScope(book.pages, pageId, scope, {
          selectedSpreadIndices: s.selectedSpreadIndices,
        });
        const clonedSlots: PageMarginSlots = JSON.parse(JSON.stringify(marginSlots));
        const oppositeSlots: PageMarginSlots = mirrorMarginSlots(clonedSlots) ?? {};
        return {
          ...book,
          defaultMarginSlots: scope === 'book' ? clonedSlots : book.defaultMarginSlots,
          pages: book.pages.map((p, idx) => {
            if (!matchedIds.has(p.id)) return p;
            // Page-level flourishes & corner chrome always mirror across Left/Right sides
            const slotsForPage =
              getPageSide(idx) === targetSide ? clonedSlots : oppositeSlots;
            return { ...p, marginSlots: JSON.parse(JSON.stringify(slotsForPage)) };
          }),
        };
      })
    ),

  applyElementStyleToScope: (pageId, elementId, elementType, patch, scope) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const matchedIds = getMatchingPageIdsForScope(book.pages, pageId, scope, {
          selectedSpreadIndices: s.selectedSpreadIndices,
        });
        const photoStylePatch =
          elementType === 'photo'
            ? (patch as Partial<
                Pick<
                  PhotoBoxElement,
                  'borderWidthIn' | 'borderColor' | 'cornerRadiusIn' | 'shadow'
                >
              >)
            : null;

        return {
          ...book,
          pages: book.pages.map((p) => {
            if (!matchedIds.has(p.id)) return p;
            return {
              ...p,
              elements: p.elements.map((el) => {
                if (el.type !== elementType) return el;
                if (scope === 'page' && el.id !== elementId) return el;
                return { ...el, ...patch } as PageElement;
              }),
            };
          }),
          spannedPhotos:
            photoStylePatch && scope !== 'page'
              ? book.spannedPhotos.map((sp) => {
                  const matches =
                    scope === 'book' ||
                    matchedIds.has(sp.leftPageId) ||
                    matchedIds.has(sp.rightPageId);
                  return matches ? { ...sp, ...photoStylePatch } : sp;
                })
              : book.spannedPhotos,
        };
      })
    ),

  applySpannedStyleToScope: (spannedId, patch, scope) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const targetSpan = book.spannedPhotos.find((sp) => sp.id === spannedId);
        if (!targetSpan) return book;
        const matchedIds = getMatchingPageIdsForScope(book.pages, targetSpan.leftPageId, scope, {
          selectedSpreadIndices: s.selectedSpreadIndices,
        });
        return {
          ...book,
          spannedPhotos: book.spannedPhotos.map((sp) => {
            const matches =
              scope === 'page'
                ? sp.id === spannedId
                : scope === 'book'
                ? true
                : matchedIds.has(sp.leftPageId) || matchedIds.has(sp.rightPageId);
            return matches ? { ...sp, ...patch } : sp;
          }),
          pages:
            scope === 'page'
              ? book.pages
              : book.pages.map((p) => {
                  if (!matchedIds.has(p.id)) return p;
                  return {
                    ...p,
                    elements: p.elements.map((el) =>
                      el.type === 'photo' ? { ...el, ...patch } : el
                    ),
                  };
                }),
        };
      })
    ),

  updateBookLocks: (patch) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        locks: {
          lockAllFrames: false,
          lockAllPhotos: false,
          lockAllText: false,
          ...(book.locks ?? {}),
          ...patch,
        },
      }))
    ),

  togglePageLock: (pageId) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((p) =>
          p.id === pageId ? { ...p, locked: !p.locked } : p
        ),
      }))
    ),

  toggleElementLock: (pageId, elementId) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((p) =>
          p.id === pageId
            ? {
                ...p,
                elements: p.elements.map((el) =>
                  el.id === elementId ? { ...el, locked: !el.locked } : el
                ),
              }
            : p
        ),
      }))
    ),

  setFrameLockScope: (pageId, locked, scope) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const matchedIds = getMatchingPageIdsForScope(book.pages, pageId, scope, {
          selectedSpreadIndices: s.selectedSpreadIndices,
        });
        return {
          ...book,
          // Clear legacy global lockAllFrames so per-page/section unlocking always works cleanly
          locks: book.locks ? { ...book.locks, lockAllFrames: false } : undefined,
          pages: book.pages.map((p) =>
            matchedIds.has(p.id)
              ? { ...p, framesLocked: locked, locked: locked ? p.locked : false }
              : p
          ),
        };
      })
    ),

  setElementLockScope: (pageId, elementId, locked, scope) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const targetPage = book.pages.find((p) => p.id === pageId);
        const targetEl = targetPage?.elements.find((e) => e.id === elementId);
        if (!targetEl) return book;
        const targetType = targetEl.type;
        const matchedIds = getMatchingPageIdsForScope(book.pages, pageId, scope, {
          selectedSpreadIndices: s.selectedSpreadIndices,
        });
        return {
          ...book,
          // Clear legacy global type lock for this type so partial unlocks always work cleanly
          locks: book.locks
            ? {
                ...book.locks,
                lockAllPhotos: targetType === 'photo' ? false : book.locks.lockAllPhotos,
                lockAllText: targetType === 'text' ? false : book.locks.lockAllText,
              }
            : undefined,
          pages: book.pages.map((p) => {
            if (!matchedIds.has(p.id)) return p;
            return {
              ...p,
              elements: p.elements.map((el) => {
                if (el.type !== targetType) return el;
                if (scope === 'page' && el.id !== elementId) return el;
                return { ...el, locked };
              }),
            };
          }),
          spannedPhotos:
            targetType === 'photo' && scope !== 'page'
              ? book.spannedPhotos.map((sp) => {
                  const matches =
                    scope === 'book' ||
                    matchedIds.has(sp.leftPageId) ||
                    matchedIds.has(sp.rightPageId);
                  return matches ? { ...sp, locked } : sp;
                })
              : book.spannedPhotos,
        };
      })
    ),

  setSpannedLockScope: (spannedId, locked, scope) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const targetSpan = book.spannedPhotos.find((sp) => sp.id === spannedId);
        if (!targetSpan) return book;
        const matchedIds = getMatchingPageIdsForScope(book.pages, targetSpan.leftPageId, scope, {
          selectedSpreadIndices: s.selectedSpreadIndices,
        });
        return {
          ...book,
          locks: book.locks ? { ...book.locks, lockAllPhotos: false } : undefined,
          spannedPhotos: book.spannedPhotos.map((sp) => {
            const matches =
              scope === 'page'
                ? sp.id === spannedId
                : scope === 'book'
                ? true
                : matchedIds.has(sp.leftPageId) || matchedIds.has(sp.rightPageId);
            return matches ? { ...sp, locked } : sp;
          }),
          pages:
            scope === 'page'
              ? book.pages
              : book.pages.map((p) => {
                  if (!matchedIds.has(p.id)) return p;
                  return {
                    ...p,
                    elements: p.elements.map((el) =>
                      el.type === 'photo' ? { ...el, locked } : el
                    ),
                  };
                }),
        };
      })
    ),

  addPhotoBoxToPage: (pageId) => {
    const book = get().activeBook;
    if (!book) return;
    const format = BLURB_FORMATS[book.formatId];
    const theme = getEffectiveBookTheme(book);
    const newBox: PhotoBoxElement = {
      id: createElementId('ph'),
      type: 'photo',
      rect: {
        x: Number((format.trimWidthIn * 0.22).toFixed(3)),
        y: Number((format.trimHeightIn * 0.2).toFixed(3)),
        width: Number((format.trimWidthIn * 0.56).toFixed(3)),
        height: Number((format.trimHeightIn * 0.55).toFixed(3)),
      },
      photoId: null,
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 0,
      borderWidthIn: 0,
      borderColor: theme.borderDefault,
    };
    set((s) => ({
      ...commitBookMutation(s, (b) => ({
        ...b,
        pages: b.pages.map((p) =>
          p.id === pageId ? { ...p, elements: [...p.elements, newBox] } : p
        ),
      })),
      activePageId: pageId,
      selectedElementId: newBox.id,
      selectedSpannedId: null,
      inspectorTab: 'element',
    }));
  },

  addTextBoxToPage: (pageId) => {
    const book = get().activeBook;
    if (!book) return;
    const format = BLURB_FORMATS[book.formatId];
    const theme = getEffectiveBookTheme(book);
    const newText: TextBoxElement = {
      id: createElementId('tx'),
      type: 'text',
      rect: {
        x: Number((format.trimWidthIn * 0.15).toFixed(3)),
        y: Number((format.trimHeightIn * 0.72).toFixed(3)),
        width: Number((format.trimWidthIn * 0.7).toFixed(3)),
        height: 0.75,
      },
      content: '',
      placeholder: 'Write your story or caption…',
      fontFamily: theme.bodyFont,
      fontSizePt: 11,
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      color: theme.textPrimary,
      role: 'body',
    };
    set((s) => ({
      ...commitBookMutation(s, (b) => ({
        ...b,
        pages: b.pages.map((p) =>
          p.id === pageId ? { ...p, elements: [...p.elements, newText] } : p
        ),
      })),
      activePageId: pageId,
      selectedElementId: newText.id,
      selectedSpannedId: null,
      inspectorTab: 'element',
    }));
  },

  addSpannedPhotoToCurrentSpread: () => {
    const state = get();
    const book = state.activeBook;
    if (!book) return;
    const spreads = buildSpreads(book.pages);
    const current = spreads.find((sp) => sp.index === state.activeSpreadIndex);
    if (!current || current.kind !== 'spread' || !current.leftPage || !current.rightPage) {
      return;
    }
    const format = BLURB_FORMATS[book.formatId];
    const theme = getEffectiveBookTheme(book);
    const newSpan: SpannedPhotoElement = {
      id: createElementId('span'),
      type: 'spanned-photo',
      leftPageId: current.leftPage.id,
      rightPageId: current.rightPage.id,
      rect: {
        x: 0.5,
        y: 0.75,
        width: Number((format.trimWidthIn * 2 - 1.0).toFixed(3)),
        height: Number((format.trimHeightIn - 1.5).toFixed(3)),
      },
      photoId: null,
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 0,
      borderWidthIn: 0,
      borderColor: theme.borderDefault,
    };

    set((s) => ({
      ...commitBookMutation(s, (b) => ({
        ...b,
        spannedPhotos: [...b.spannedPhotos, newSpan],
      })),
      selectedElementId: null,
      selectedSpannedId: newSpan.id,
      inspectorTab: 'element',
    }));
  },

  assignPhotoToBox: (pageId, elementId, photoId) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((p) =>
          p.id === pageId
            ? {
                ...p,
                elements: p.elements.map((el) =>
                  el.id === elementId && el.type === 'photo'
                    ? { ...el, photoId, zoom: 1, panX: 0, panY: 0 }
                    : el
                ),
              }
            : p
        ),
      }))
    ),

  assignPhotoToSpanned: (spannedId, photoId) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        spannedPhotos: book.spannedPhotos.map((sp) =>
          sp.id === spannedId ? { ...sp, photoId, zoom: 1, panX: 0, panY: 0 } : sp
        ),
      }))
    ),

  swapPhotosBetweenTargets: (source, target) =>
    set((s) => {
      const current = s.activeBook;
      if (!current) return s;

      // Prevent swapping a box with itself
      if (
        source.kind === target.kind &&
        ((source.kind === 'page' &&
          target.kind === 'page' &&
          source.pageId === target.pageId &&
          source.elementId === target.elementId) ||
          (source.kind === 'spanned' &&
            target.kind === 'spanned' &&
            source.spannedId === target.spannedId))
      ) {
        return s;
      }

      const readPhotoId = (
        t:
          | { kind: 'page'; pageId: string; elementId: string }
          | { kind: 'spanned'; spannedId: string }
      ): string | null => {
        if (t.kind === 'spanned') {
          const sp = current.spannedPhotos.find((x) => x.id === t.spannedId);
          return sp?.photoId ?? null;
        }
        const pg = current.pages.find((p) => p.id === t.pageId);
        const el = pg?.elements.find((e) => e.id === t.elementId && e.type === 'photo');
        return el && el.type === 'photo' ? el.photoId : null;
      };

      const sourcePhotoId = readPhotoId(source);
      const targetPhotoId = readPhotoId(target);
      if (!sourcePhotoId) return s;

      const nextState = commitBookMutation(s, (book) => {
        const nextPages = book.pages.map((p) => {
          const touchesSource = source.kind === 'page' && source.pageId === p.id;
          const touchesTarget = target.kind === 'page' && target.pageId === p.id;
          if (!touchesSource && !touchesTarget) return p;
          return {
            ...p,
            elements: p.elements.map((el) => {
              if (el.type !== 'photo') return el;
              if (source.kind === 'page' && p.id === source.pageId && el.id === source.elementId) {
                return { ...el, photoId: targetPhotoId, zoom: 1, panX: 0, panY: 0, rotation: 0 as const };
              }
              if (target.kind === 'page' && p.id === target.pageId && el.id === target.elementId) {
                return { ...el, photoId: sourcePhotoId, zoom: 1, panX: 0, panY: 0, rotation: 0 as const };
              }
              return el;
            }),
          };
        });

        const nextSpanned = book.spannedPhotos.map((sp) => {
          if (source.kind === 'spanned' && sp.id === source.spannedId) {
            return { ...sp, photoId: targetPhotoId, zoom: 1, panX: 0, panY: 0, rotation: 0 as const };
          }
          if (target.kind === 'spanned' && sp.id === target.spannedId) {
            return { ...sp, photoId: sourcePhotoId, zoom: 1, panX: 0, panY: 0, rotation: 0 as const };
          }
          return sp;
        });

        return {
          ...book,
          pages: nextPages,
          spannedPhotos: nextSpanned,
        };
      });

      if (target.kind === 'page') {
        return {
          ...nextState,
          activePageId: target.pageId,
          selectedElementId: target.elementId,
          selectedSpannedId: null,
        };
      }
      return {
        ...nextState,
        selectedElementId: null,
        selectedSpannedId: target.spannedId,
      };
    }),

  updateElement: (pageId, elementId, updater, skipHistory = false) =>
    set((s) =>
      commitBookMutation(
        s,
        (book) => ({
          ...book,
          pages: book.pages.map((p) => {
            if (p.id !== pageId) return p;
            const textEls = p.elements.filter((el): el is TextBoxElement => el.type === 'text');
            const titleElId = textEls.find((el) => el.role === 'title')?.id ?? textEls[0]?.id;
            const subElId =
              textEls.find((el) => el.role === 'subtitle')?.id ??
              textEls.find((el) => el.id !== titleElId)?.id;
            let nextSubsectionTitle = p.subsectionTitle;
            let nextSubsectionSubtitle = p.subsectionSubtitle;
            const nextElements = p.elements.map((el) => {
              if (el.id !== elementId) return el;
              const updated = updater(el);
              if (p.section === 'subsection' && updated.type === 'text') {
                if (updated.id === titleElId) {
                  nextSubsectionTitle = updated.content;
                } else if (updated.id === subElId) {
                  nextSubsectionSubtitle = updated.content;
                }
              }
              return updated;
            });
            return {
              ...p,
              subsectionTitle: nextSubsectionTitle,
              subsectionSubtitle: nextSubsectionSubtitle,
              elements: nextElements,
            };
          }),
        }),
        skipHistory,
        `el:${pageId}:${elementId}`
      )
    ),

  updateElementRect: (pageId, elementId, rect, commitHistory = false) =>
    set((s) =>
      commitBookMutation(
        s,
        (book) => ({
          ...book,
          pages: book.pages.map((p) =>
            p.id === pageId
              ? {
                  ...p,
                  elements: p.elements.map((el) =>
                    el.id === elementId ? { ...el, rect } : el
                  ),
                }
              : p
          ),
        }),
        !commitHistory
      )
    ),

  commitPhotoBoxSpreadRect: (source, spreadRect, leftPageId, rightPageId) => {
    set((s) => {
      const book = s.activeBook;
      if (!book) return {};
      const format = BLURB_FORMATS[book.formatId];
      const trimW = format.trimWidthIn;
      const targetSide = classifySpreadPhotoRect(spreadRect, trimW);

      const round = (n: number) => Number(n.toFixed(3));
      const toLocalRect = (side: 'left' | 'right'): RectInches => {
        const rawX = side === 'left' ? spreadRect.x : spreadRect.x - trimW;
        return {
          x: round(Math.max(-format.bleedIn, Math.min(trimW - 0.25, rawX))),
          y: round(spreadRect.y),
          width: round(Math.max(0.5, Math.min(trimW + format.bleedIn * 2, spreadRect.width))),
          height: round(Math.max(0.5, spreadRect.height)),
        };
      };

      if (source.kind === 'page') {
        const srcPage = book.pages.find((p) => p.id === source.pageId);
        const srcEl = srcPage?.elements.find(
          (e): e is PhotoBoxElement => e.id === source.elementId && e.type === 'photo'
        );
        if (!srcPage || !srcEl) return {};

        const isStayingSamePage =
          (targetSide === 'left' && source.pageId === leftPageId) ||
          (targetSide === 'right' && source.pageId === rightPageId);

        if (isStayingSamePage) {
          const localRect = toLocalRect(targetSide);
          return commitBookMutation(s, (b) => ({
            ...b,
            pages: b.pages.map((p) =>
              p.id === source.pageId
                ? {
                    ...p,
                    elements: p.elements.map((el) =>
                      el.id === source.elementId ? { ...el, rect: localRect } : el
                    ),
                  }
                : p
            ),
          }));
        }

        if (targetSide === 'spanned') {
          const newSpan: SpannedPhotoElement = {
            id: createElementId('span'),
            type: 'spanned-photo',
            leftPageId,
            rightPageId,
            rect: {
              x: round(spreadRect.x),
              y: round(spreadRect.y),
              width: round(spreadRect.width),
              height: round(spreadRect.height),
            },
            photoId: srcEl.photoId,
            zoom: srcEl.zoom,
            panX: srcEl.panX,
            panY: srcEl.panY,
            rotation: srcEl.rotation,
            borderWidthIn: srcEl.borderWidthIn,
            borderColor: srcEl.borderColor,
            cornerRadiusIn: srcEl.cornerRadiusIn,
            shadow: srcEl.shadow,
            locked: srcEl.locked,
          };
          const patch = commitBookMutation(s, (b) => ({
            ...b,
            pages: b.pages.map((p) =>
              p.id === source.pageId
                ? {
                    ...p,
                    elements: p.elements
                      .filter((el) => el.id !== source.elementId)
                      .map((el) =>
                        el.type === 'text' && el.linkedPhotoBoxId === source.elementId
                          ? { ...el, linkedPhotoBoxId: undefined }
                          : el
                      ),
                  }
                : p
            ),
            spannedPhotos: [...b.spannedPhotos, newSpan],
          }));
          return {
            ...patch,
            selectedElementId: null,
            selectedSpannedId: newSpan.id,
            inspectorTab: 'element',
          };
        }

        // Moving cleanly from Left page -> Right page (or vice versa)
        const destPageId = targetSide === 'left' ? leftPageId : rightPageId;
        const movedBox: PhotoBoxElement = {
          ...srcEl,
          rect: toLocalRect(targetSide),
          linkedCaptionId: undefined,
        };
        const patch = commitBookMutation(s, (b) => ({
          ...b,
          pages: b.pages.map((p) => {
            if (p.id === source.pageId) {
              return {
                ...p,
                elements: p.elements
                  .filter((el) => el.id !== source.elementId)
                  .map((el) =>
                    el.type === 'text' && el.linkedPhotoBoxId === source.elementId
                      ? { ...el, linkedPhotoBoxId: undefined }
                      : el
                  ),
              };
            }
            if (p.id === destPageId) {
              return {
                ...p,
                elements: [...p.elements, movedBox],
              };
            }
            return p;
          }),
        }));
        return {
          ...patch,
          activePageId: destPageId,
          selectedElementId: movedBox.id,
          selectedSpannedId: null,
          inspectorTab: 'element',
        };
      }

      // Source is a SpannedPhotoElement
      const srcSpan = book.spannedPhotos.find((sp) => sp.id === source.spannedId);
      if (!srcSpan) return {};

      if (targetSide === 'spanned') {
        return commitBookMutation(s, (b) => ({
          ...b,
          spannedPhotos: b.spannedPhotos.map((sp) =>
            sp.id === source.spannedId
              ? {
                  ...sp,
                  rect: {
                    x: round(spreadRect.x),
                    y: round(spreadRect.y),
                    width: round(spreadRect.width),
                    height: round(spreadRect.height),
                  },
                }
              : sp
          ),
        }));
      }

      // Re-attach Spanned photo onto Left or Right page
      const destPageId = targetSide === 'left' ? leftPageId : rightPageId;
      const demotedBox: PhotoBoxElement = {
        id: createElementId('ph'),
        type: 'photo',
        rect: toLocalRect(targetSide),
        photoId: srcSpan.photoId,
        zoom: srcSpan.zoom,
        panX: srcSpan.panX,
        panY: srcSpan.panY,
        rotation: srcSpan.rotation,
        borderWidthIn: srcSpan.borderWidthIn,
        borderColor: srcSpan.borderColor,
        cornerRadiusIn: srcSpan.cornerRadiusIn,
        shadow: srcSpan.shadow,
        locked: srcSpan.locked,
      };
      const patch = commitBookMutation(s, (b) => ({
        ...b,
        spannedPhotos: b.spannedPhotos.filter((sp) => sp.id !== source.spannedId),
        pages: b.pages.map((p) =>
          p.id === destPageId ? { ...p, elements: [...p.elements, demotedBox] } : p
        ),
      }));
      return {
        ...patch,
        activePageId: destPageId,
        selectedElementId: demotedBox.id,
        selectedSpannedId: null,
        inspectorTab: 'element',
      };
    });
  },

  updateSpanned: (spannedId, patch, skipHistory = false) =>
    set((s) =>
      commitBookMutation(
        s,
        (book) => ({
          ...book,
          spannedPhotos: book.spannedPhotos.map((sp) =>
            sp.id === spannedId ? { ...sp, ...patch } : sp
          ),
        }),
        skipHistory,
        `span:${spannedId}`
      )
    ),

  unlinkCaptionFromPhoto: (pageId, photoBoxId) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((p) => {
          if (p.id !== pageId) return p;
          return {
            ...p,
            elements: p.elements.map((el) => {
              if (el.id === photoBoxId && el.type === 'photo') {
                return { ...el, linkedCaptionId: undefined };
              }
              if (el.type === 'text' && el.linkedPhotoBoxId === photoBoxId) {
                return { ...el, linkedPhotoBoxId: undefined };
              }
              return el;
            }),
          };
        }),
      }))
    ),

  deleteElement: (pageId, elementId, includeLinkedCaption = false) =>
    set((s) => {
      const book = s.activeBook;
      if (!book) return {};
      const page = book.pages.find((p) => p.id === pageId);
      const target = page?.elements.find((e) => e.id === elementId);
      const linkedCaptionId =
        includeLinkedCaption && target?.type === 'photo'
          ? target.linkedCaptionId
          : undefined;

      const patch = commitBookMutation(s, (b) => ({
        ...b,
        pages: b.pages.map((p) =>
          p.id === pageId
            ? {
                ...p,
                elements: p.elements
                  .filter((el) => el.id !== elementId && el.id !== linkedCaptionId)
                  .map((el) => {
                    if (el.type === 'photo' && el.linkedCaptionId === elementId) {
                      return { ...el, linkedCaptionId: undefined };
                    }
                    if (el.type === 'text' && el.linkedPhotoBoxId === elementId) {
                      return { ...el, linkedPhotoBoxId: undefined };
                    }
                    return el;
                  }),
              }
            : p
        ),
      }));

      return {
        ...patch,
        selectedElementId: null,
        inspectorTab: 'page',
      };
    }),

  deleteSpanned: (spannedId) =>
    set((s) => ({
      ...commitBookMutation(s, (b) => ({
        ...b,
        spannedPhotos: b.spannedPhotos.filter((sp) => sp.id !== spannedId),
      })),
      selectedSpannedId: null,
      inspectorTab: 'page',
    })),

  runSmartAutoFill: ({ source, density, includeCaptions }) => {
    const book = get().activeBook;
    if (!book) return 0;

    const usedIds = new Set<string>();
    if (book.cover.frontPhotoId) usedIds.add(book.cover.frontPhotoId);
    if (book.cover.backPhotoId) usedIds.add(book.cover.backPhotoId);
    book.pages.forEach((p) =>
      p.elements.forEach((e) => {
        if (e.type === 'photo' && e.photoId) usedIds.add(e.photoId);
      })
    );
    book.spannedPhotos.forEach((sp) => {
      if (sp.photoId) usedIds.add(sp.photoId);
    });

    const chosen =
      source === 'unused'
        ? book.photos.filter((p) => !usedIds.has(p.id))
        : book.photos;

    if (chosen.length === 0) return 0;

    const lastIsMisc =
      book.pages.length > 1 && book.pages[book.pages.length - 1].section === 'misc';
    const insertStartIdx = lastIsMisc ? book.pages.length - 1 : book.pages.length;
    const format = BLURB_FORMATS[book.formatId];

    const generated = generateAutoFillPages(
      chosen,
      book.formatId,
      book.themeId,
      density,
      includeCaptions,
      insertStartIdx,
      book.autoMirrorTemplates !== false
    );

    set((s) => {
      const patch = commitBookMutation(s, (b) => {
        const rawPages = [...b.pages];
        if (lastIsMisc) {
          rawPages.splice(rawPages.length - 1, 0, ...generated);
        } else {
          rawPages.push(...generated);
        }
        const reconciledPages = reconcilePagesAfterParityShift(
          b.pages,
          rawPages,
          format.trimWidthIn,
          b.autoMirrorTemplates !== false
        );
        return {
          ...b,
          pages: reconciledPages,
          spannedPhotos: reconcileSpannedPhotosForPages(b.spannedPhotos, reconciledPages),
        };
      });
      const firstNew = generated[0];
      const nextPages = patch.activeBook?.pages ?? book.pages;
      return {
        ...patch,
        activeSpreadIndex: findSpreadIndexForPage(nextPages, firstNew.id),
        activePageId: firstNew.id,
        selectedElementId: null,
        selectedSpannedId: null,
      };
    });

    return generated.length;
  },
  };
});
