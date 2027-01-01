import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ArrowLeft,
  ArrowRight,
  Check,
  Lock,
  Copy,
  ExternalLink,
  Images,
  Sparkles,
  Eye,
  Plus,
  Ruler,
  DollarSign,
  SlidersHorizontal,
  Palette,
  Type,
  LayoutTemplate,
} from 'lucide-react';
import type {
  BlurbFormatId,
  BookProject,
  BookThemeSelection,
  CoverType,
  CreationDialogTab,
  PaperType,
  PhotoAsset,
  PreviewQuality,
  SectionType,
} from '../uiTypes';
import {
  BLURB_PAGE_CUTOFFS,
  getAllColorPalettes,
  getAllFontPacks,
  legacyThemeIdToSelection,
  resolveBookTheme,
} from '@shared/themePacks';
import {
  BLURB_FORMATS,
  computePhotoUsageStats,
} from '../lib/blurbSpecs';
import {
  CURATED_FONTS,
  closestLegacyThemeId,
  createElementId,
} from '../lib/themesAndTemplates';
import {
  getAllTemplateStyles,
  getDefaultFontPackForStyle,
} from '../lib/templateRegistry';
import {
  BLURB_COVER_GUIDES,
  BLURB_PAPER_GUIDES,
  SETUP_FORMAT_ORDER,
  SETUP_SELECTABLE_SECTIONS,
  calculateBookEstimate,
  coerceSpecsCompatibility,
  formatSpecSummaryLine,
  getPageCountBounds,
  getSupportedCoversForFormat,
  getSupportedPapersForCover,
  isSetupDraftDirty,
  type SetupDraftSnapshot,
} from '../lib/setupSpecsEngine';
import { lusterClient } from '../client/lusterClient';
import { useBookStore } from '../store/bookStore';
import { SetupLivePreview, type SetupPreviewSubject } from './SetupLivePreview';
import {
  BookSizeScaleDiagram,
  ColorPaletteRoleDiagram,
  CoverTypeVectorDiagram,
  FontPackSpecimenDiagram,
  PaperStockSwatchDiagram,
  TemplateStyleDiagram,
} from './SetupVisualDiagrams';
import { PhotoLibraryManager } from './PhotoLibraryManager';
import { DevLayoutMenu } from './DevLayoutMenu';

interface SetupWorkspaceProps {
  mode: 'create' | 'edit';
  initialDraft?: BookProject | null;
  activeTab: CreationDialogTab;
  onSelectTab: (tab: CreationDialogTab) => void;
  onCancelCreate?: () => void;
  onBackToEditing?: () => void;
}

const SETUP_STEPS: Array<{ id: CreationDialogTab; stepNum: number; label: string }> = [
  { id: 'specs', stepNum: 1, label: 'Specs' },
  { id: 'sections', stepNum: 2, label: 'Sections' },
  { id: 'theme', stepNum: 3, label: 'Theme' },
  { id: 'import', stepNum: 4, label: 'Import' },
];

export const SetupWorkspace: React.FC<SetupWorkspaceProps> = ({
  mode,
  initialDraft = null,
  activeTab,
  onSelectTab,
  onCancelCreate,
  onBackToEditing,
}) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const createBook = useBookStore((s) => s.createBook);
  const autosaveSetupDraft = useBookStore((s) => s.autosaveSetupDraft);
  const updateBookSpecs = useBookStore((s) => s.updateBookSpecs);
  const updateThemeSelection = useBookStore((s) => s.updateThemeSelection);
  const addPhotos = useBookStore((s) => s.addPhotos);
  const deletePhotoFromLibrary = useBookStore((s) => s.deletePhotoFromLibrary);
  const replacePhotoAsset = useBookStore((s) => s.replacePhotoAsset);
  const reorderPhotosInLibrary = useBookStore((s) => s.reorderPhotosInLibrary);
  const createVirtualFolder = useBookStore((s) => s.createVirtualFolder);
  const deleteVirtualFolder = useBookStore((s) => s.deleteVirtualFolder);
  const assignPhotosToFolder = useBookStore((s) => s.assignPhotosToFolder);
  const updatePhotoTags = useBookStore((s) => s.updatePhotoTags);
  const setLightboxPhoto = useBookStore((s) => s.setLightboxPhoto);
  const setPreviewQualityStore = useBookStore((s) => s.setPreviewQuality);
  const rebuildPreviews = useBookStore((s) => s.rebuildPreviews);
  const addPage = useBookStore((s) => s.addPage);
  const saveAsNewProjectWithFormat = useBookStore((s) => s.saveAsNewProjectWithFormat);
  const importProgress = useBookStore((s) => s.importProgress);

  const subBarRef = useRef<HTMLDivElement>(null);
  const stepsListRef = useRef<HTMLDivElement>(null);
  const specsSummaryRef = useRef<HTMLDivElement>(null);
  const stepBtnRefs = useRef<Partial<Record<CreationDialogTab, HTMLButtonElement | null>>>({});
  const [stepsOffsetX, setStepsOffsetX] = useState<number | null>(null);
  const [stepsAnimReady, setStepsAnimReady] = useState(false);

  const isEditMode = mode === 'edit' && Boolean(activeBook);
  const seedBook = isEditMode ? activeBook : initialDraft;

  // Registered theme & template registries
  const fontPacks = useMemo(() => getAllFontPacks(), []);
  const colorPalettes = useMemo(() => getAllColorPalettes(), []);
  const templateStyles = useMemo(() => getAllTemplateStyles(), []);

  const defaultStyleId = templateStyles[0]?.id ?? 'basic';
  const defaultThemeSelection = useMemo<BookThemeSelection>(
    () => ({
      fontPackId: getDefaultFontPackForStyle(defaultStyleId),
      colorPaletteId: colorPalettes[0].id,
      templateFamilyId: defaultStyleId,
    }),
    [defaultStyleId, colorPalettes]
  );

  // Draft state (Create mode, seeded from resumed draft if any) OR mirrored live state (Edit mode)
  const [title, setTitle] = useState(
    seedBook ? (seedBook.isSetupDraft && seedBook.title === 'Untitled Book Setup' ? '' : seedBook.title) : ''
  );
  const [subtitle, setSubtitle] = useState(seedBook ? seedBook.subtitle : '');
  const [author, setAuthor] = useState(seedBook ? seedBook.author : '');
  const [formatId, setFormatId] = useState<BlurbFormatId>(
    seedBook ? seedBook.formatId : '10x8'
  );
  const [coverType, setCoverType] = useState<CoverType>(
    seedBook ? seedBook.coverType : 'hardcover-dust-jacket'
  );
  const [paperType, setPaperType] = useState<PaperType>(
    seedBook ? seedBook.paperType : 'proline-uncoated'
  );

  // Sync local mirrors if activeBook changes externally (e.g. Undo/Redo or Title edited in top bar)
  useEffect(() => {
    if (!isEditMode || !activeBook) return;
    setTitle(activeBook.title);
    setSubtitle(activeBook.subtitle);
    setAuthor(activeBook.author);
    setFormatId(activeBook.formatId);
    setCoverType(activeBook.coverType);
    setPaperType(activeBook.paperType);
  }, [
    isEditMode,
    activeBook?.id,
    activeBook?.title,
    activeBook?.subtitle,
    activeBook?.author,
    activeBook?.formatId,
    activeBook?.coverType,
    activeBook?.paperType,
  ]);

  // Theme selection
  const [themeSel, setThemeSel] = useState<BookThemeSelection>(() => {
    if (seedBook) {
      const base = seedBook.themeSelection ?? legacyThemeIdToSelection(seedBook.themeId);
      return {
        ...base,
        templateFamilyId: templateStyles.some((st) => st.id === base.templateFamilyId)
          ? base.templateFamilyId
          : defaultStyleId,
      };
    }
    return defaultThemeSelection;
  });

  useEffect(() => {
    if (!isEditMode || !activeBook) return;
    const nextSel = activeBook.themeSelection ?? legacyThemeIdToSelection(activeBook.themeId);
    setThemeSel(nextSel);
  }, [isEditMode, activeBook?.themeSelection, activeBook?.themeId]);

  const [showCustomOverrides, setShowCustomOverrides] = useState(false);

  // Fork-size disclosure (Edit mode)
  const [forkSizeOpen, setForkSizeOpen] = useState(false);
  const [forkTargetFormat, setForkTargetFormat] = useState<BlurbFormatId>('10x8');
  const [forkNewTitle, setForkNewTitle] = useState('');

  // Staged draft photos & virtual folders (Create mode only)
  const [stagedPhotos, setStagedPhotos] = useState<PhotoAsset[]>(() =>
    !isEditMode && initialDraft ? initialDraft.photos : []
  );
  const [stagedFolders, setStagedFolders] = useState<string[]>(() =>
    !isEditMode && initialDraft ? initialDraft.virtualFolders ?? [] : []
  );
  const [stagedPreviewQuality, setStagedPreviewQuality] = useState<PreviewQuality>(() =>
    !isEditMode && initialDraft ? initialDraft.previewQuality ?? 'balanced' : 'balanced'
  );
  const [trayVisibleLimit, setTrayVisibleLimit] = useState(60);

  // Sections & Page count
  const [targetPageCount, setTargetPageCount] = useState<number>(() => {
    if (isEditMode && activeBook) return Math.max(20, activeBook.pages.length);
    if (initialDraft?.setupDraft?.targetPageCount) return initialDraft.setupDraft.targetPageCount;
    return 20;
  });
  const [includedSections, setIncludedSections] = useState<Array<Exclude<SectionType, 'cover'>>>(() => {
    if (!isEditMode && initialDraft?.setupDraft?.includedSections?.length) {
      return initialDraft.setupDraft.includedSections;
    }
    return ['copyright', 'toc', 'subsection', 'body'];
  });

  // Live Preview subject & featured photo
  const [previewSubject, setPreviewSubject] = useState<SetupPreviewSubject>('cover');
  const [featuredPhotoId, setFeaturedPhotoId] = useState<string | null>(() =>
    !isEditMode && initialDraft
      ? initialDraft.setupDraft?.featuredPhotoId ?? initialDraft.cover.frontPhotoId ?? null
      : null
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pairedFontNotice, setPairedFontNotice] = useState<string | null>(null);

  // Setup draft dirty-checking baseline & stable ID (Create mode)
  const draftIdRef = useRef<string>(initialDraft?.id ?? createElementId('draft'));
  const creatingRef = useRef<boolean>(false);
  const cleanBaselineRef = useRef<SetupDraftSnapshot>({
    title: '',
    subtitle: '',
    author: '',
    formatId: '10x8',
    coverType: 'hardcover-dust-jacket',
    paperType: 'proline-uncoated',
    targetPageCount: 20,
    includedSections: ['copyright', 'toc', 'subsection', 'body'],
    themeSelection: defaultThemeSelection,
    photoCount: 0,
  });

  // Auto-switch live preview context smoothly when changing tabs
  useEffect(() => {
    if (activeTab === 'specs') {
      setPreviewSubject('cover');
    } else if (activeTab === 'sections' && previewSubject === 'cover') {
      setPreviewSubject('toc');
    } else if (activeTab === 'theme' && previewSubject === 'cover') {
      setPreviewSubject('body');
    }
  }, [activeTab]);

  const photos = isEditMode ? activeBook!.photos : stagedPhotos;
  const virtualFolders = isEditMode ? activeBook!.virtualFolders ?? [] : stagedFolders;
  const previewQuality = isEditMode
    ? activeBook!.previewQuality ?? 'balanced'
    : stagedPreviewQuality;

  const activePageCount = isEditMode ? Math.max(20, activeBook!.pages.length) : targetPageCount;
  const resolvedTheme = useMemo(() => resolveBookTheme(themeSel), [themeSel]);

  const supportedCovers = useMemo(() => getSupportedCoversForFormat(formatId), [formatId]);
  const supportedPapers = useMemo(() => getSupportedPapersForCover(coverType), [coverType]);
  const pageBounds = useMemo(
    () => getPageCountBounds(formatId, coverType, paperType),
    [formatId, coverType, paperType]
  );
  const estimate = useMemo(
    () => calculateBookEstimate(formatId, coverType, paperType, activePageCount),
    [formatId, coverType, paperType, activePageCount]
  );

  // Clamp target page count in create mode when format/cover/paper limits shrink
  useEffect(() => {
    if (isEditMode) return;
    if (targetPageCount > pageBounds.maxPages) {
      setTargetPageCount(pageBounds.maxPages);
    } else if (targetPageCount < pageBounds.minPages) {
      setTargetPageCount(pageBounds.minPages);
    }
  }, [isEditMode, pageBounds.minPages, pageBounds.maxPages, targetPageCount]);

  const activeUsageStats = useMemo(
    () => (isEditMode && activeBook ? computePhotoUsageStats(activeBook) : undefined),
    [isEditMode, activeBook]
  );

  const existingSectionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (isEditMode && activeBook) {
      for (const p of activeBook.pages) {
        counts[p.section] = (counts[p.section] ?? 0) + 1;
      }
    }
    return counts;
  }, [isEditMode, activeBook]);

  const summaryLine = useMemo(
    () =>
      formatSpecSummaryLine({
        formatId,
        coverType,
        paperType,
        pageCount: estimate.pageCount,
        photoCount: photos.length,
      }),
    [formatId, coverType, paperType, estimate.pageCount, photos.length]
  );

  // --- Live-Apply Mutators ---
  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (error && val.trim()) setError(null);
    if (isEditMode && val.trim()) {
      updateBookSpecs({ title: val });
    }
  };

  const handleSubtitleChange = (val: string) => {
    setSubtitle(val);
    if (isEditMode) updateBookSpecs({ subtitle: val });
  };

  const handleAuthorChange = (val: string) => {
    setAuthor(val);
    if (isEditMode) updateBookSpecs({ author: val });
  };

  const handleFormatChange = (nextFormat: BlurbFormatId) => {
    if (isEditMode) return;
    const compat = coerceSpecsCompatibility(nextFormat, coverType, paperType);
    setFormatId(nextFormat);
    setCoverType(compat.coverType);
    setPaperType(compat.paperType);
  };

  const handleCoverChange = (nextCover: CoverType) => {
    const compat = coerceSpecsCompatibility(formatId, nextCover, paperType);
    setCoverType(compat.coverType);
    setPaperType(compat.paperType);
    if (isEditMode) {
      updateBookSpecs({ coverType: compat.coverType, paperType: compat.paperType });
    }
  };

  const handlePaperChange = (nextPaper: PaperType) => {
    setPaperType(nextPaper);
    if (isEditMode) {
      updateBookSpecs({ paperType: nextPaper });
    }
  };

  const applyThemeSelection = (updater: (prev: BookThemeSelection) => BookThemeSelection) => {
    setThemeSel((prev) => {
      const next = updater(prev);
      if (isEditMode) {
        updateThemeSelection(next);
      }
      return next;
    });
  };

  // --- Staged Draft Photo Handlers (Create Mode) ---
  const handleStagedAddPhotos = (added: PhotoAsset[]) => {
    if (added.length === 0) return;
    setStagedPhotos((prev) => [...prev, ...added]);
  };

  const handleStagedDeletePhoto = (photoId: string) => {
    setStagedPhotos((prev) => prev.filter((p) => p.id !== photoId));
    if (featuredPhotoId === photoId) setFeaturedPhotoId(null);
  };

  const handleStagedReplacePhoto = (photoId: string, replacement: PhotoAsset) => {
    setStagedPhotos((prev) =>
      prev.map((p) => (p.id === photoId ? { ...p, ...replacement, id: p.id } : p))
    );
  };

  const handleStagedReorderPhotos = (fromId: string, toId: string) => {
    setStagedPhotos((prev) => {
      const next = [...prev];
      const fromIdx = next.findIndex((p) => p.id === fromId);
      const toIdx = next.findIndex((p) => p.id === toId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleStagedCreateFolder = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setStagedFolders((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
  };

  const handleStagedDeleteFolder = (name: string) => {
    setStagedFolders((prev) => prev.filter((f) => f !== name));
    setStagedPhotos((prev) =>
      prev.map((p) => (p.virtualFolder === name ? { ...p, virtualFolder: undefined } : p))
    );
  };

  const handleStagedAssignFolder = (photoIds: string[], folderName: string | undefined) => {
    const idSet = new Set(photoIds);
    if (folderName) {
      setStagedFolders((prev) => (prev.includes(folderName) ? prev : [...prev, folderName]));
    }
    setStagedPhotos((prev) =>
      prev.map((p) => (idSet.has(p.id) ? { ...p, virtualFolder: folderName } : p))
    );
  };

  const handleStagedUpdateTags = (photoId: string, tags: string[]) => {
    const cleaned = Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean)));
    setStagedPhotos((prev) =>
      prev.map((p) => (p.id === photoId ? { ...p, tags: cleaned } : p))
    );
  };

  // --- Draft Dirty Detection & Autosave Lifecycle (Create Mode) ---
  const isDraftDirty = useMemo(() => {
    if (isEditMode) return false;
    if (initialDraft) return true;
    return isSetupDraftDirty(
      {
        title,
        subtitle,
        author,
        formatId,
        coverType,
        paperType,
        targetPageCount,
        includedSections,
        themeSelection: themeSel,
        photoCount: stagedPhotos.length,
      },
      cleanBaselineRef.current
    );
  }, [
    isEditMode,
    initialDraft,
    title,
    subtitle,
    author,
    formatId,
    coverType,
    paperType,
    targetPageCount,
    includedSections,
    themeSel,
    stagedPhotos.length,
  ]);

  const buildDraftBookProject = useCallback((): BookProject => {
    const now = new Date().toISOString();
    return {
      id: draftIdRef.current,
      title: title.trim() || 'Untitled Book Setup',
      subtitle: subtitle.trim(),
      author: author.trim(),
      formatId,
      coverType,
      paperType,
      themeId: closestLegacyThemeId(themeSel),
      themeSelection: themeSel,
      previewQuality: stagedPreviewQuality,
      isSetupDraft: true,
      setupDraft: {
        lastTab: activeTab,
        targetPageCount: estimate.pageCount,
        includedSections,
        featuredPhotoId,
      },
      createdAt: initialDraft?.createdAt ?? now,
      updatedAt: now,
      photos: stagedPhotos,
      virtualFolders: stagedFolders,
      cover: {
        frontPhotoId: featuredPhotoId,
        frontZoom: 1,
        frontPanX: 0,
        frontPanY: 0,
        backPhotoId: null,
        backBlurb: subtitle.trim(),
        frontFlapText: '',
        backFlapText: '',
        spineText: title.trim().toUpperCase(),
      },
      coverOverride: { enabled: false },
      pages: [],
      spannedPhotos: [],
      customLayouts: [],
      customFonts: [],
    };
  }, [
    title,
    subtitle,
    author,
    formatId,
    coverType,
    paperType,
    themeSel,
    stagedPreviewQuality,
    activeTab,
    estimate.pageCount,
    includedSections,
    featuredPhotoId,
    initialDraft?.createdAt,
    stagedPhotos,
    stagedFolders,
  ]);

  // Gentle debounced autosave only once user has actually edited something in Setup
  useEffect(() => {
    if (isEditMode || !isDraftDirty || submitting || creatingRef.current) return;
    const timer = setTimeout(() => {
      if (!creatingRef.current) {
        void autosaveSetupDraft(buildDraftBookProject());
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [isEditMode, isDraftDirty, submitting, autosaveSetupDraft, buildDraftBookProject]);

  // Also persist draft if browser tab closes or refreshes mid-setup
  useEffect(() => {
    if (isEditMode || !isDraftDirty) return;
    const onBeforeUnload = () => {
      if (!creatingRef.current) {
        void lusterClient.saveSetupDraft(buildDraftBookProject());
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isEditMode, isDraftDirty, buildDraftBookProject]);

  const handleExitToBookshelf = async () => {
    if (!isEditMode && isDraftDirty && !creatingRef.current) {
      await autosaveSetupDraft(buildDraftBookProject());
    }
    onCancelCreate?.();
  };

  // --- Finish Create Book / Fork Size ---
  const handleCreateBook = async () => {
    if (!title.trim()) {
      onSelectTab('specs');
      setError('Please enter a book title before creating your book.');
      return;
    }
    creatingRef.current = true;
    setSubmitting(true);
    try {
      await createBook({
        draftId: draftIdRef.current,
        title: title.trim(),
        subtitle: subtitle.trim(),
        author: author.trim(),
        formatId,
        coverType,
        paperType,
        themeId: closestLegacyThemeId(themeSel),
        themeSelection: themeSel,
        previewQuality,
        targetPageCount: estimate.pageCount,
        includedSections,
        initialPhotos: stagedPhotos,
        virtualFolders: stagedFolders,
        featuredCoverPhotoId: featuredPhotoId,
        autoPopulate: false,
      });
    } catch (err) {
      creatingRef.current = false;
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const handleForkNewSize = async () => {
    if (!activeBook) return;
    setSubmitting(true);
    try {
      const ok = await saveAsNewProjectWithFormat(
        forkTargetFormat,
        forkNewTitle.trim() || `${activeBook.title} (${forkTargetFormat})`
      );
      if (ok) {
        setForkSizeOpen(false);
        onBackToEditing?.();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const currentStepIdx = SETUP_STEPS.findIndex((s) => s.id === activeTab);
  const showPhotosTray = activeTab !== 'import' && photos.length > 0;

  // Measure Setup sub-bar & top-bar "Setup" tab center synchronously before paint so active step stays centered under "Setup" with no initial fly-in
  useLayoutEffect(() => {
    const computeAlignment = () => {
      const barEl = subBarRef.current;
      const listEl = stepsListRef.current;
      if (!barEl || !listEl) return;

      const barRect = barEl.getBoundingClientRect();
      const listW = listEl.offsetWidth;
      if (barRect.width <= 0 || listW <= 0) return;

      const specsRect = specsSummaryRef.current?.getBoundingClientRect();
      const specsLeftInBar =
        specsRect && specsRect.width > 0 ? specsRect.left - barRect.left : barRect.width - 16;

      const setupTabEl = document.querySelector<HTMLElement>('[data-studio-phase-tab="setup"]');
      const setupCenterX = setupTabEl
        ? setupTabEl.getBoundingClientRect().left +
          setupTabEl.getBoundingClientRect().width / 2 -
          barRect.left
        : barRect.width / 2;

      const activeBtn = stepBtnRefs.current[activeTab];
      const activeMid = activeBtn
        ? activeBtn.offsetLeft + activeBtn.offsetWidth / 2
        : listW / 2;
      const targetLeft = setupCenterX - activeMid;

      const minLeft = 16;
      const maxLeft = Math.max(minLeft, specsLeftInBar - 16 - listW);
      const clamped = Math.round(Math.max(minLeft, Math.min(maxLeft, targetLeft)));
      setStepsOffsetX(clamped);
    };

    computeAlignment();
    const raf = window.requestAnimationFrame(() => {
      computeAlignment();
      setStepsAnimReady(true);
    });
    window.addEventListener('resize', computeAlignment);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && subBarRef.current) {
      ro = new ResizeObserver(computeAlignment);
      ro.observe(subBarRef.current);
      if (stepsListRef.current) ro.observe(stepsListRef.current);
      if (specsSummaryRef.current) ro.observe(specsSummaryRef.current);
    }
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', computeAlignment);
      ro?.disconnect();
    };
  }, [activeTab, summaryLine, title]);

  // --- Setup Secondary Toolbar + Main Workspace Body ---
  const workspaceContent = (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-stone-100">
      {/* Plan Secondary Toolbar (h-10): Active Step Centered Under "Plan" + Right-Aligned Live Spec Summary */}
      <div
        ref={subBarRef}
        aria-label="Plan steps toolbar"
        data-align-mode="active-under-setup"
        data-specs-side="right"
        className="relative h-10 shrink-0 bg-white border-b border-stone-200 px-4 lg:px-6 flex items-center text-xs z-10 overflow-hidden"
      >
        {/* Clean Unboxed Live Spec Summary (Right-aligned) */}
        <div
          ref={specsSummaryRef}
          data-testid="setup-specs-summary"
          className="hidden md:flex items-center gap-2 text-[11px] font-mono-tabular text-stone-500 whitespace-nowrap shrink-0 z-10 ml-auto"
        >
          <span>{summaryLine}</span>
        </div>

        {/* Active-Step-Aligned Step Strip */}
        <div
          ref={stepsListRef}
          role="tablist"
          aria-label="Book plan steps"
          style={
            stepsOffsetX !== null
              ? { transform: `translateX(${stepsOffsetX}px)` }
              : { visibility: 'hidden' }
          }
          className={`absolute left-0 top-1/2 -translate-y-1/2 flex items-center gap-1.5 shrink-0 ${
            stepsAnimReady ? 'transition-transform duration-200 ease-out' : ''
          }`}
        >
          {SETUP_STEPS.map((step) => {
            const active = step.id === activeTab;
            return (
              <button
                key={step.id}
                ref={(el) => {
                  stepBtnRefs.current[step.id] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setError(null);
                  onSelectTab(step.id);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-amber-50 text-amber-950 font-semibold border border-amber-300/80'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100 border border-transparent'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full text-[10px] font-semibold flex items-center justify-center shrink-0 ${
                    active ? 'bg-amber-700 text-white' : 'bg-stone-200 text-stone-600'
                  }`}
                >
                  {step.stepNum}
                </span>
                <span>{step.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Workspace Area */}
      {activeTab === 'import' ? (
        /* STEP 4: EMBEDDED INLINE SHARED PHOTO LIBRARY MANAGER */
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
          <PhotoLibraryManager
            layout="inline"
            bookId={isEditMode ? activeBook!.id : draftIdRef.current}
            bookTitle={isEditMode ? activeBook!.title : title.trim() || 'Untitled Book'}
            photos={photos}
            virtualFolders={virtualFolders}
            usageStats={activeUsageStats}
            previewQuality={previewQuality}
            importProgress={importProgress}
            enableBrokenImagesWizard={isEditMode}
            onSetPreviewQuality={(q) => {
              if (isEditMode) setPreviewQualityStore(q);
              else setStagedPreviewQuality(q);
            }}
            onRebuildPreviews={isEditMode ? rebuildPreviews : undefined}
            onAddPhotos={isEditMode ? addPhotos : handleStagedAddPhotos}
            onDeletePhoto={isEditMode ? deletePhotoFromLibrary : handleStagedDeletePhoto}
            onReplacePhoto={isEditMode ? replacePhotoAsset : handleStagedReplacePhoto}
            onReorderPhotos={isEditMode ? reorderPhotosInLibrary : handleStagedReorderPhotos}
            onCreateFolder={isEditMode ? createVirtualFolder : handleStagedCreateFolder}
            onDeleteFolder={isEditMode ? deleteVirtualFolder : handleStagedDeleteFolder}
            onAssignFolder={isEditMode ? assignPhotosToFolder : handleStagedAssignFolder}
            onUpdateTags={isEditMode ? updatePhotoTags : handleStagedUpdateTags}
            onInspectPhoto={isEditMode ? setLightboxPhoto : undefined}
          />
        </div>
      ) : (
        /* STEPS 1–3: SEAMLESS 2-PANEL → 3-PANEL STUDIO SPLIT */
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* PANEL 1 (LEFT): PHOTOS TRAY — seamlessly slides in once photos exist */}
          <aside
            aria-label="Imported photos preview tray"
            data-testid="setup-photos-panel"
            data-visible={showPhotosTray ? 'true' : 'false'}
            className={`shrink-0 bg-white border-stone-200 flex flex-col overflow-hidden transition-[width,opacity] duration-200 ease-out ${
              showPhotosTray
                ? 'w-56 xl:w-64 border-r opacity-100'
                : 'w-0 border-r-0 opacity-0 pointer-events-none'
            }`}
          >
            {showPhotosTray && (
              <>
                <div className="px-3.5 py-2.5 border-b border-stone-200 bg-stone-50/90 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Images className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span className="text-xs font-semibold text-stone-900 truncate">
                      Photos ({photos.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectTab('import')}
                    className="text-[11px] font-medium text-amber-800 hover:underline cursor-pointer shrink-0"
                  >
                    Manage
                  </button>
                </div>
                <p className="px-3.5 py-2 text-[10px] text-stone-500 border-b border-stone-100 bg-stone-50/40">
                  Click any photo to feature it in your live cover or sample spread.
                </p>
                <div className="flex-1 overflow-y-auto studio-scroll p-2.5 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2 content-start">
                    {photos.slice(0, trayVisibleLimit).map((photo) => {
                      const isFeatured = (featuredPhotoId ?? photos[0]?.id) === photo.id;
                      return (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => setFeaturedPhotoId(photo.id)}
                          title={`Feature ${photo.filename} in live preview`}
                          className={`group rounded-lg overflow-hidden border text-left transition-all cursor-pointer bg-stone-50 ${
                            isFeatured
                              ? 'border-amber-600 ring-2 ring-amber-500/30'
                              : 'border-stone-200 hover:border-stone-400'
                          }`}
                        >
                          <div className="aspect-square bg-stone-100/95 p-1.5 overflow-hidden flex items-center justify-center">
                            <img
                              src={photo.thumbnailSrc}
                              alt={photo.filename}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="max-w-full max-h-full w-auto h-auto object-contain rounded-[2px] shadow-[0_1px_3px_rgba(28,25,23,0.18)] bg-white group-hover:scale-[1.03] transition-transform"
                            />
                          </div>
                          <div className="px-1.5 py-1 text-[9px] text-stone-600 truncate">
                            {photo.filename}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {photos.length > trayVisibleLimit && (
                    <button
                      type="button"
                      onClick={() => setTrayVisibleLimit((n) => n + 60)}
                      className="w-full py-1.5 px-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-medium text-stone-700 cursor-pointer"
                    >
                      Show more ({photos.length - trayVisibleLimit} remaining)
                    </button>
                  )}
                </div>
              </>
            )}
          </aside>

          {/* PANEL 2 (LEFT/CENTER): LIVE INTERACTIVE COVER & SAMPLE SPREAD PREVIEW */}
          <SetupLivePreview
            title={title}
            subtitle={subtitle}
            author={author}
            formatId={formatId}
            coverType={coverType}
            paperType={paperType}
            pageCount={estimate.pageCount}
            theme={resolvedTheme}
            photos={photos}
            featuredPhotoId={featuredPhotoId}
            previewSubject={previewSubject}
            onChangePreviewSubject={setPreviewSubject}
            coverMode={isEditMode ? activeBook?.cover.coverMode : undefined}
            coverStudio={isEditMode ? activeBook?.cover.studio : undefined}
          />

          {/* PANEL 3 (RIGHT): FOCUSED SETUP CONTROLS INSPECTOR RAIL */}
          <aside
            aria-label="Setup controls"
            className="w-[410px] xl:w-[460px] shrink-0 bg-white border-l border-stone-200 flex flex-col min-h-0 overflow-hidden"
          >
            <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-6">
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium"
                >
                  {error}
                </div>
              )}

              {/* STEP 1: SPECS */}
              {activeTab === 'specs' && (
                <div className="space-y-6">
                  {/* Prominent Book Identity Fields — No Placeholder Suggestions */}
                  <section className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-base font-semibold text-stone-900">
                        Book Details
                      </h2>
                      {isEditMode && (
                        <span className="text-[11px] text-stone-400">Changes apply live</span>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="setup-book-title"
                        className="block text-xs font-semibold text-stone-800 mb-1"
                      >
                        Book Title <span className="text-amber-700">*</span>
                      </label>
                      <input
                        id="setup-book-title"
                        type="text"
                        value={title}
                        onChange={(e) => handleTitleChange(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 bg-white text-base font-display font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/25 focus:border-amber-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setup-book-subtitle"
                        className="block text-xs font-semibold text-stone-700 mb-1"
                      >
                        Subtitle
                      </label>
                      <input
                        id="setup-book-subtitle"
                        type="text"
                        value={subtitle}
                        onChange={(e) => handleSubtitleChange(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/25 focus:border-amber-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setup-book-author"
                        className="block text-xs font-semibold text-stone-700 mb-1"
                      >
                        Author
                      </label>
                      <input
                        id="setup-book-author"
                        type="text"
                        value={author}
                        onChange={(e) => handleAuthorChange(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/25 focus:border-amber-600"
                      />
                    </div>
                  </section>

                  <hr className="border-stone-200" />

                  {/* Physical Specifications — Dropdowns + Crisp Vector Diagrams */}
                  <section className="space-y-5">
                    <h2 className="font-display text-base font-semibold text-stone-900">
                      Print Specifications
                    </h2>

                    {/* Book Size Dropdown + Scale Comparison Diagram */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="setup-book-size"
                          className="text-xs font-semibold text-stone-700 inline-flex items-center gap-1.5"
                        >
                          <span>Book Size</span>
                          {isEditMode && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-stone-500">
                              <Lock className="w-3 h-3" />
                              Locked after creation
                            </span>
                          )}
                        </label>
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => {
                              setForkTargetFormat(formatId === '10x8' ? '12x12' : '10x8');
                              setForkNewTitle(`${activeBook!.title} (New Size)`);
                              setForkSizeOpen((v) => !v);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 hover:underline cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            Change Size via Save as New Project…
                          </button>
                        )}
                      </div>

                      <select
                        id="setup-book-size"
                        value={formatId}
                        disabled={isEditMode}
                        onChange={(e) => handleFormatChange(e.target.value as BlurbFormatId)}
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/25 focus:border-amber-600 disabled:bg-stone-100 disabled:text-stone-600 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {SETUP_FORMAT_ORDER.map((id) => {
                          const spec = BLURB_FORMATS[id];
                          return (
                            <option key={id} value={id}>
                              {spec.label} ({spec.orientation})
                            </option>
                          );
                        })}
                      </select>

                      {forkSizeOpen && isEditMode && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2.5">
                          <p className="text-[11px] text-amber-950 leading-relaxed">
                            Save a new copy of this book with a different physical trim size (your
                            original book stays untouched):
                          </p>
                          <div className="space-y-2">
                            <select
                              aria-label="New project book size"
                              value={forkTargetFormat}
                              onChange={(e) =>
                                setForkTargetFormat(e.target.value as BlurbFormatId)
                              }
                              className="w-full text-xs bg-white border border-amber-300 rounded-lg px-2.5 py-1.5"
                            >
                              {SETUP_FORMAT_ORDER.map((fId) => (
                                <option key={fId} value={fId}>
                                  {BLURB_FORMATS[fId].label}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              aria-label="New project title"
                              value={forkNewTitle}
                              onChange={(e) => setForkNewTitle(e.target.value)}
                              className="w-full text-xs bg-white border border-amber-300 rounded-lg px-2.5 py-1.5"
                            />
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setForkSizeOpen(false)}
                              className="px-2.5 py-1 text-xs text-stone-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleForkNewSize()}
                              className="px-3 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium cursor-pointer"
                            >
                              Create Copy with New Size
                            </button>
                          </div>
                        </div>
                      )}

                      <BookSizeScaleDiagram formatId={formatId} />
                    </div>

                    {/* Cover Type Dropdown + Architectural Diagram */}
                    <div className="space-y-2.5">
                      <label
                        htmlFor="setup-cover-type"
                        className="block text-xs font-semibold text-stone-700"
                      >
                        Cover Type
                      </label>
                      <select
                        id="setup-cover-type"
                        value={coverType}
                        onChange={(e) => handleCoverChange(e.target.value as CoverType)}
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/25 focus:border-amber-600 cursor-pointer"
                      >
                        {supportedCovers.map((cId) => (
                          <option key={cId} value={cId}>
                            {BLURB_COVER_GUIDES[cId].label}
                          </option>
                        ))}
                      </select>
                      {supportedCovers.length === 1 && (
                        <p className="text-[11px] text-amber-800">
                          Blurb&apos;s {BLURB_FORMATS[formatId].shortLabel} format is printed exclusively in Softcover.
                        </p>
                      )}
                      <CoverTypeVectorDiagram coverType={coverType} />
                    </div>

                    {/* Paper Stock Dropdown + Finish/Weight Swatch Diagram */}
                    <div className="space-y-2.5">
                      <label
                        htmlFor="setup-paper-stock"
                        className="block text-xs font-semibold text-stone-700"
                      >
                        Paper Stock
                      </label>
                      <select
                        id="setup-paper-stock"
                        value={paperType}
                        onChange={(e) => handlePaperChange(e.target.value as PaperType)}
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/25 focus:border-amber-600 cursor-pointer"
                      >
                        {supportedPapers.map((pId) => (
                          <option key={pId} value={pId}>
                            {BLURB_PAPER_GUIDES[pId].label}
                          </option>
                        ))}
                      </select>
                      <PaperStockSwatchDiagram paperType={paperType} />
                    </div>
                  </section>
                </div>
              )}

              {/* STEP 2: SECTIONS (Page Count, Spine Thickness, Sample Blurb Pricing & Section Previews) */}
              {activeTab === 'sections' && (
                <div className="space-y-6">
                  {/* Page Count + Spine Width + Sample Blurb Pricing */}
                  <section className="space-y-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-base font-semibold text-stone-900">
                        Page Count &amp; Print Estimate
                      </h2>
                      <span className="text-xs font-mono-tabular font-semibold text-amber-800">
                        {estimate.pageCount} pages
                      </span>
                    </div>

                    {!isEditMode ? (
                      <div className="space-y-2.5">
                        <input
                          type="range"
                          aria-label="Target page count"
                          min={pageBounds.minPages}
                          max={pageBounds.maxPages}
                          step={2}
                          value={estimate.pageCount}
                          onChange={(e) => setTargetPageCount(Number(e.target.value))}
                          className="w-full accent-amber-700 cursor-pointer"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {BLURB_PAGE_CUTOFFS.filter(
                            (c) => c >= pageBounds.minPages && c <= pageBounds.maxPages
                          ).map((count) => {
                            const active = estimate.pageCount === count;
                            return (
                              <button
                                key={count}
                                type="button"
                                onClick={() => setTargetPageCount(count)}
                                className={`px-2 py-1 rounded-md border text-[11px] font-mono-tabular font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'border-amber-700 bg-amber-700 text-white'
                                    : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                                }`}
                              >
                                {count} pp
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[11px] text-stone-500">
                          Valid range for {BLURB_FORMATS[formatId].shortLabel} ·{' '}
                          {BLURB_COVER_GUIDES[coverType].shortLabel}:{' '}
                          <span className="font-mono-tabular">
                            {pageBounds.minPages}–{pageBounds.maxPages} pages
                          </span>{' '}
                          (even counts).
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-stone-600">
                        Your open book currently has{' '}
                        <strong className="font-mono-tabular">{activeBook!.pages.length}</strong>{' '}
                        interior pages. Add or reorder pages anytime in <strong>Organize Pages</strong>.
                      </p>
                    )}

                    {/* Spine Thickness & Sample Blurb Price Cards */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700">
                          <Ruler className="w-3.5 h-3.5 text-amber-700" />
                          Est. Spine Width
                        </div>
                        <div className="text-base font-mono-tabular font-semibold text-stone-900">
                          {estimate.spineWidthIn}&quot;{' '}
                          <span className="text-xs font-normal text-stone-500">
                            ({estimate.spineWidthMm} mm)
                          </span>
                        </div>
                        {/* Proportional visual spine width bar */}
                        <div className="pt-1">
                          <div className="h-2 rounded-full bg-stone-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-amber-700 transition-all duration-200"
                              style={{
                                width: `${Math.min(100, Math.max(10, (estimate.spineWidthIn / 1.8) * 100))}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700">
                          <DollarSign className="w-3.5 h-3.5 text-amber-700" />
                          Sample Blurb Price
                        </div>
                        <div className="text-base font-mono-tabular font-semibold text-stone-900">
                          {estimate.formattedRange}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-stone-500">
                          ~${estimate.base20Usd.toFixed(0)} base + ~${estimate.perExtraPageUsd.toFixed(2)}/pg
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500 px-0.5">
                      <span>Approximate USD retail range for planning only.</span>
                      <a
                        href={estimate.calculatorUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          if (lusterClient.isDesktop()) {
                            e.preventDefault();
                            void lusterClient.openExternalUrl(estimate.calculatorUrl);
                          }
                        }}
                        className="inline-flex items-center gap-1 font-medium text-[#0076B6] hover:text-[#005A8D] hover:underline shrink-0"
                      >
                        Blurb Pricing
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </section>

                  <hr className="border-stone-200" />

                  {/* Book Sections with Interactive Live Preview Selection */}
                  <section className="space-y-3">
                    <div className="space-y-0.5">
                      <h2 className="font-display text-base font-semibold text-stone-900">
                        Book Sections
                      </h2>
                      <p className="text-xs text-stone-500">
                        Select any section to preview an example layout live on the left.
                      </p>
                    </div>

                    <div className="space-y-2">
                      {SETUP_SELECTABLE_SECTIONS.map((sec) => {
                        const isPreviewing = previewSubject === sec.id;
                        const existingCount = existingSectionCounts[sec.id] ?? 0;
                        const isIncluded = isEditMode
                          ? existingCount > 0
                          : includedSections.includes(sec.id);

                        return (
                          <div
                            key={sec.id}
                            className={`rounded-xl border transition-colors p-3 flex items-start justify-between gap-3 ${
                              isPreviewing
                                ? 'border-amber-600 bg-amber-50/70'
                                : 'border-stone-200 bg-white hover:border-stone-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setPreviewSubject(sec.id)}
                              className="flex-1 min-w-0 text-left cursor-pointer space-y-0.5"
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-stone-900">
                                  {sec.label}
                                </span>
                                {isPreviewing && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800">
                                    <Eye className="w-3 h-3" />
                                    Previewing
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-stone-500 leading-snug">{sec.desc}</p>
                            </button>

                            <div className="shrink-0 pt-0.5">
                              {isEditMode ? (
                                existingCount > 0 ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-800 font-mono-tabular">
                                    <Check className="w-3 h-3" />
                                    {existingCount} pp
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreviewSubject(sec.id);
                                      addPage(sec.id, undefined, false);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[11px] font-semibold text-amber-900 cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                    Add
                                  </button>
                                )
                              ) : (
                                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-stone-700 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={isIncluded}
                                    disabled={sec.id === 'body'}
                                    aria-label={`Include ${sec.label}`}
                                    onChange={() => {
                                      if (sec.id === 'body') return;
                                      setPreviewSubject(sec.id);
                                      setIncludedSections((prev) =>
                                        prev.includes(sec.id)
                                          ? prev.filter((s) => s !== sec.id)
                                          : [...prev, sec.id]
                                      );
                                    }}
                                    className="w-4 h-4 rounded accent-amber-700 cursor-pointer disabled:opacity-60"
                                  />
                                </label>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>
              )}

              {/* STEP 3: THEME STUDIO (Bound Template Styles + Annotated Color & Font Guides) */}
              {activeTab === 'theme' && (
                <div className="space-y-6">
                  {/* 1. Template Style — Scalable 2-Column Scrollable Grid (10–12+ ready) + Auto Default Font Pairing */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                        <LayoutTemplate className="w-3.5 h-3.5 text-amber-700" />
                        Template Style
                      </h2>
                      <span className="text-[10px] font-mono-tabular text-stone-400">
                        {templateStyles.length} installed
                      </span>
                    </div>

                    <div
                      data-testid="template-style-grid"
                      className="grid grid-cols-2 gap-2 max-h-[252px] overflow-y-auto pr-1 studio-scroll"
                    >
                      {templateStyles.map((style) => {
                        const active = themeSel.templateFamilyId === style.id;
                        const pairedFontId = getDefaultFontPackForStyle(style.id);
                        const pairedFontPack = fontPacks.find((fp) => fp.id === pairedFontId);
                        return (
                          <button
                            key={style.id}
                            type="button"
                            data-style-id={style.id}
                            onClick={() => {
                              applyThemeSelection((prev) => ({
                                ...prev,
                                templateFamilyId: style.id,
                                fontPackId: pairedFontId,
                                customFonts: undefined,
                              }));
                              if (pairedFontPack) {
                                setPairedFontNotice(
                                  `${style.name} paired with ${pairedFontPack.name} — editable below`
                                );
                              }
                            }}
                            className={`p-2 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 flex flex-col ${
                              active
                                ? 'border-amber-600 bg-amber-50/70 ring-1 ring-amber-500/35'
                                : 'border-stone-200 bg-white hover:border-stone-300'
                            }`}
                          >
                            <TemplateStyleDiagram styleId={style.id} active={active} />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-stone-900 flex items-center justify-between gap-1">
                                <span className="truncate">{style.name}</span>
                                {active && <Check className="w-3.5 h-3.5 text-amber-700 shrink-0" />}
                              </div>
                              <p className="text-[10.5px] text-stone-500 mt-0.5 leading-snug line-clamp-2">
                                {style.description}
                              </p>
                              {pairedFontPack && (
                                <p className="text-[10px] text-amber-800/85 mt-1 truncate">
                                  Default font: {pairedFontPack.name}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {pairedFontNotice && (
                      <p className="text-[11px] text-amber-900 bg-amber-50/80 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                        {pairedFontNotice}
                      </p>
                    )}
                  </section>

                  <hr className="border-stone-200" />

                  {/* 2. Color Palette + Explicit Role Mapping Diagram */}
                  <section className="space-y-3">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-amber-700" />
                      Color Palette
                    </h2>

                    <div className="grid grid-cols-2 gap-2">
                      {colorPalettes.map((pal) => {
                        const active = themeSel.colorPaletteId === pal.id;
                        return (
                          <button
                            key={pal.id}
                            type="button"
                            onClick={() =>
                              applyThemeSelection((prev) => ({
                                ...prev,
                                colorPaletteId: pal.id,
                                customColors: undefined,
                              }))
                            }
                            className={`p-2 rounded-lg border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                              active
                                ? 'border-amber-600 bg-amber-50/80 ring-1 ring-amber-500/30'
                                : 'border-stone-200 bg-white hover:border-stone-300'
                            }`}
                          >
                            <div className="flex items-center -space-x-1 shrink-0">
                              <span
                                className="w-4 h-4 rounded-full border border-stone-300"
                                style={{ backgroundColor: pal.pageBg }}
                              />
                              <span
                                className="w-4 h-4 rounded-full border border-stone-300"
                                style={{ backgroundColor: pal.coverBg }}
                              />
                              <span
                                className="w-4 h-4 rounded-full border border-stone-300"
                                style={{ backgroundColor: pal.accent }}
                              />
                            </div>
                            <span className="text-xs font-medium text-stone-800 truncate">
                              {pal.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <ColorPaletteRoleDiagram theme={resolvedTheme} />
                  </section>

                  <hr className="border-stone-200" />

                  {/* 3. Font Pack + Explicit Typography Role Specimen */}
                  <section className="space-y-3">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                      <Type className="w-3.5 h-3.5 text-amber-700" />
                      Font Pack
                    </h2>

                    <div className="grid grid-cols-2 gap-2">
                      {fontPacks.map((fp) => {
                        const active = themeSel.fontPackId === fp.id;
                        return (
                          <button
                            key={fp.id}
                            type="button"
                            onClick={() =>
                              applyThemeSelection((prev) => ({
                                ...prev,
                                fontPackId: fp.id,
                                customFonts: undefined,
                              }))
                            }
                            className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                              active
                                ? 'border-amber-600 bg-amber-50/80 ring-1 ring-amber-500/30'
                                : 'border-stone-200 bg-white hover:border-stone-300'
                            }`}
                          >
                            <div
                              className="text-sm font-semibold text-stone-900 truncate"
                              style={{ fontFamily: fp.headingFont }}
                            >
                              {fp.name}
                            </div>
                            <div className="text-[10px] text-stone-500 truncate mt-0.5">
                              {fp.headingFont} · {fp.bodyFont}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <FontPackSpecimenDiagram theme={resolvedTheme} />
                  </section>

                  {/* Optional Collapsible Custom Font & Color Overrides */}
                  <div className="border-t border-stone-200 pt-3">
                    <button
                      type="button"
                      aria-expanded={showCustomOverrides}
                      onClick={() => setShowCustomOverrides((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 hover:underline cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      {showCustomOverrides
                        ? 'Hide Custom Overrides'
                        : 'Customize Individual Fonts & Colors…'}
                    </button>

                    {showCustomOverrides && (
                      <div className="mt-3 p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                              Heading Font
                            </label>
                            <select
                              value={resolvedTheme.headingFont}
                              onChange={(e) =>
                                applyThemeSelection((s) => ({
                                  ...s,
                                  customFonts: { ...s.customFonts, headingFont: e.target.value },
                                }))
                              }
                              className="w-full text-xs bg-white border border-stone-300 rounded-lg px-2 py-1.5"
                            >
                              {CURATED_FONTS.map((f) => (
                                <option key={f.name} value={f.name}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                              Body Font
                            </label>
                            <select
                              value={resolvedTheme.bodyFont}
                              onChange={(e) =>
                                applyThemeSelection((s) => ({
                                  ...s,
                                  customFonts: { ...s.customFonts, bodyFont: e.target.value },
                                }))
                              }
                              className="w-full text-xs bg-white border border-stone-300 rounded-lg px-2 py-1.5"
                            >
                              {CURATED_FONTS.map((f) => (
                                <option key={f.name} value={f.name}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-semibold text-stone-700 mb-1">
                              Page Bg
                            </label>
                            <input
                              type="color"
                              aria-label="Custom page background color"
                              value={resolvedTheme.pageBg}
                              onChange={(e) =>
                                applyThemeSelection((s) => ({
                                  ...s,
                                  customColors: { ...s.customColors, pageBg: e.target.value },
                                }))
                              }
                              className="h-8 w-full rounded border border-stone-300 cursor-pointer"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-stone-700 mb-1">
                              Cover Bg
                            </label>
                            <input
                              type="color"
                              aria-label="Custom cover background color"
                              value={resolvedTheme.coverBg}
                              onChange={(e) =>
                                applyThemeSelection((s) => ({
                                  ...s,
                                  customColors: { ...s.customColors, coverBg: e.target.value },
                                }))
                              }
                              className="h-8 w-full rounded border border-stone-300 cursor-pointer"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-stone-700 mb-1">
                              Accent
                            </label>
                            <input
                              type="color"
                              aria-label="Custom accent color"
                              value={resolvedTheme.accent}
                              onChange={(e) =>
                                applyThemeSelection((s) => ({
                                  ...s,
                                  customColors: { ...s.customColors, accent: e.target.value },
                                }))
                              }
                              className="h-8 w-full rounded border border-stone-300 cursor-pointer"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Subtle Bottom Sequential Step Footer inside Right Control Rail */}
            <div className="px-5 py-3 border-t border-stone-200 bg-stone-50/90 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                disabled={currentStepIdx <= 0}
                onClick={() => {
                  if (currentStepIdx > 0) {
                    onSelectTab(SETUP_STEPS[currentStepIdx - 1].id);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-stone-700 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>

              <span className="text-[11px] font-mono-tabular text-stone-400">
                Step {currentStepIdx + 1} of {SETUP_STEPS.length}
              </span>

              {currentStepIdx < SETUP_STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => onSelectTab(SETUP_STEPS[currentStepIdx + 1].id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium cursor-pointer"
                >
                  Next: {SETUP_STEPS[currentStepIdx + 1].label}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : isEditMode ? (
                <button
                  type="button"
                  onClick={onBackToEditing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium cursor-pointer"
                >
                  Back to Editing
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCreateBook()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Create Book
                </button>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );

  // In Existing-Book Mode, EditorWorkspace supplies the unified Top Bar
  if (isEditMode) {
    return workspaceContent;
  }

  // In New-Book Creation Mode, render the full-window shell with matching unified 3-zone Top Bar
  return (
    <div className="h-screen w-screen overflow-hidden bg-stone-100 text-stone-900 flex flex-col">
      <header className="h-16 shrink-0 bg-stone-50/95 backdrop-blur border-b border-stone-200 px-4 lg:px-6 grid grid-cols-[1fr_auto_1fr] items-center gap-4 z-20">
        {/* Left: Back to My Bookshelf (autosaves draft if changed) + Live New Book Title */}
        <div className="flex items-center gap-2 min-w-0 justify-self-start">
          <button
            type="button"
            onClick={() => void handleExitToBookshelf()}
            title={
              isDraftDirty
                ? 'Save incomplete plan draft and return to My Bookshelf'
                : 'Return to My Bookshelf'
            }
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-200/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">My Bookshelf</span>
          </button>

          <span aria-hidden="true" className="w-px h-5 bg-stone-200 shrink-0" />

          <span className="font-display text-lg xl:text-xl font-semibold tracking-tight text-stone-900 truncate max-w-[200px] lg:max-w-[260px]">
            {title.trim() || 'Untitled Book'}
          </span>

          {isDraftDirty && (
            <span className="hidden xl:inline text-[11px] text-stone-400 whitespace-nowrap shrink-0">
              · Plan Draft
            </span>
          )}
        </div>

        {/* Center: All 3 Phases — Plan active, Editing & Review disabled until created */}
        <nav aria-label="Studio phases" className="flex items-center h-full gap-6 text-sm justify-self-center">
          <span
            aria-current="page"
            data-studio-phase-tab="setup"
            className="h-full inline-flex items-center border-b-2 border-amber-700 text-stone-900 font-semibold whitespace-nowrap"
          >
            Plan
          </span>
          <button
            type="button"
            disabled
            title="Create your book first to open the Editing studio"
            className="h-full inline-flex items-center border-b-2 border-transparent text-stone-400 font-medium opacity-55 cursor-not-allowed whitespace-nowrap"
          >
            Editing
          </button>
          <button
            type="button"
            disabled
            data-studio-phase-tab="review"
            title="Create your book first to open Review & Export"
            className="h-full inline-flex items-center border-b-2 border-transparent text-stone-400 font-medium opacity-55 cursor-not-allowed whitespace-nowrap"
          >
            Review
          </button>
        </nav>

        {/* Right: Dev Layout Toggles + Primary Dynamic Action — Create Book */}
        <div className="flex items-center gap-2.5 shrink-0 justify-self-end">
          <DevLayoutMenu context="setup" />
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleCreateBook()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-xs sm:text-sm font-medium transition-colors shadow-xs cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            {submitting ? 'Creating…' : 'Create Book'}
          </button>
        </div>
      </header>

      {workspaceContent}
    </div>
  );
};
