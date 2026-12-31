import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  ArrowLeft,
  ArrowRight,
  Check,
  Sparkles,
  Lock,
  FolderPlus,
  ImagePlus,
  Upload,
  BookOpen,
  Palette,
  Type,
  LayoutTemplate,
  Layers,
  Copy,
  Images,
  Trash2,
} from 'lucide-react';
import type {
  BlurbFormatId,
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
  getAllTemplateFamilies,
  legacyThemeIdToSelection,
  resolveBookTheme,
} from '@shared/themePacks';
import {
  BLURB_FORMATS,
  COVER_TYPE_LABELS,
  PAPER_TYPE_SPECS,
  SECTION_LABELS,
} from '../lib/blurbSpecs';
import { CURATED_FONTS, createElementId } from '../lib/themesAndTemplates';
import { SAMPLE_PHOTO_PACKS, type SamplePackId } from '../lib/samplePhotoLibrary';
import { lusterClient } from '../client/lusterClient';
import { useBookStore } from '../store/bookStore';

interface CreationWizardProps {
  /** 'create' = full 4-step wizard for a new book; 'edit-dialog' = re-opened inside Editing phase */
  mode: 'create' | 'edit-dialog';
  initialTab?: CreationDialogTab;
  onClose: () => void;
}

const FORMAT_LIST: BlurbFormatId[] = ['5x5', '7x7', '8x10', '10x8', '12x12', '13x11'];
const COVER_LIST: CoverType[] = [
  'hardcover-dust-jacket',
  'hardcover-imagewrap',
  'softcover',
  'layflat-imagewrap',
];
const PAPER_LIST: PaperType[] = [
  'proline-uncoated',
  'standard-matte',
  'proline-pearl',
  'layflat-matte',
];

const SELECTABLE_SECTIONS: Array<{
  id: Exclude<SectionType, 'cover'>;
  label: string;
  desc: string;
}> = [
  { id: 'title-page', label: 'Title Page / Half-Title', desc: 'Opening title leaf & frontispiece' },
  { id: 'copyright', label: 'Copyright / Edition', desc: 'Edition notice & publication details' },
  { id: 'dedication', label: 'Dedication / Epigraph', desc: 'Short personal dedication or quote' },
  { id: 'foreword', label: 'Foreword / Introduction', desc: 'Opening essay or travel note' },
  { id: 'about-author', label: 'About the Author', desc: 'Portrait & short biography' },
  { id: 'toc', label: 'Table of Contents', desc: 'Auto-updating chapter page list' },
  { id: 'subsection', label: 'Chapter Titles', desc: 'Chapter opener pages' },
  { id: 'body', label: 'Photo Pages', desc: 'Photo spreads & story pages' },
  { id: 'colophon', label: 'Colophon / Gear & Notes', desc: 'Camera gear, route & paper notes' },
  { id: 'index', label: 'Index', desc: 'Closing dates, places, or photo index' },
];

const TABS: Array<{ id: CreationDialogTab; stepNum: number; label: string }> = [
  { id: 'specs', stepNum: 1, label: 'Specs' },
  { id: 'theme', stepNum: 2, label: 'Theme Studio' },
  { id: 'import', stepNum: 3, label: 'Import Photos' },
  { id: 'sections', stepNum: 4, label: 'Layout & Sections' },
];

export const CreationWizard: React.FC<CreationWizardProps> = ({
  mode,
  initialTab = 'specs',
  onClose,
}) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const createBook = useBookStore((s) => s.createBook);
  const updateBookSpecs = useBookStore((s) => s.updateBookSpecs);
  const updateThemeSelection = useBookStore((s) => s.updateThemeSelection);
  const addPhotos = useBookStore((s) => s.addPhotos);
  const addPage = useBookStore((s) => s.addPage);
  const runSmartAutoFill = useBookStore((s) => s.runSmartAutoFill);
  const saveAsNewProjectWithFormat = useBookStore((s) => s.saveAsNewProjectWithFormat);
  const importProgress = useBookStore((s) => s.importProgress);

  const isEditMode = mode === 'edit-dialog' && Boolean(activeBook);
  const draftIdRef = useRef<string>(createElementId('book'));

  const [tab, setTab] = useState<CreationDialogTab>(initialTab);
  const [title, setTitle] = useState(isEditMode ? activeBook!.title : '');
  const [subtitle, setSubtitle] = useState(isEditMode ? activeBook!.subtitle : '');
  const [author, setAuthor] = useState(isEditMode ? activeBook!.author : '');
  const [formatId, setFormatId] = useState<BlurbFormatId>(
    isEditMode ? activeBook!.formatId : '10x8'
  );
  const [coverType, setCoverType] = useState<CoverType>(
    isEditMode ? activeBook!.coverType : 'hardcover-dust-jacket'
  );
  const [paperType, setPaperType] = useState<PaperType>(
    isEditMode ? activeBook!.paperType : 'proline-uncoated'
  );

  // Fork-with-new-size helper (only when Book Size is locked in Edit mode)
  const [forkSizeOpen, setForkSizeOpen] = useState(false);
  const [forkTargetFormat, setForkTargetFormat] = useState<BlurbFormatId>('10x8');
  const [forkNewTitle, setForkNewTitle] = useState('');

  // 3-Axis Theme Selection
  const fontPacks = useMemo(() => getAllFontPacks(), []);
  const colorPalettes = useMemo(() => getAllColorPalettes(), []);
  const templateFamilies = useMemo(() => getAllTemplateFamilies(), []);

  const [themeSel, setThemeSel] = useState<BookThemeSelection>(() =>
    isEditMode
      ? activeBook!.themeSelection ?? legacyThemeIdToSelection(activeBook!.themeId)
      : {
          fontPackId: fontPacks[0].id,
          colorPaletteId: colorPalettes[0].id,
          templateFamilyId: templateFamilies[0].id,
        }
  );
  const [showCustomOverrides, setShowCustomOverrides] = useState(false);

  const resolvedTheme = useMemo(() => resolveBookTheme(themeSel), [themeSel]);

  // Step 3: Photo Import
  const [includeSubfolders, setIncludeSubfolders] = useState(true);
  const [previewQuality, setPreviewQuality] = useState<PreviewQuality>(
    isEditMode ? activeBook!.previewQuality ?? 'balanced' : 'balanced'
  );
  const [stagedPhotos, setStagedPhotos] = useState<PhotoAsset[]>(
    isEditMode ? activeBook!.photos : []
  );
  const [importing, setImporting] = useState(false);
  const [sampleFeedback, setSampleFeedback] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // Step 4: Layout & Sections
  const [targetPageCount, setTargetPageCount] = useState<number>(20);
  const [includedSections, setIncludedSections] = useState<Array<Exclude<SectionType, 'cover'>>>([
    'copyright',
    'toc',
    'subsection',
    'body',
  ]);
  const autoPopulate = false;
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const stepIndex = TABS.findIndex((t) => t.id === tab);
  const canAutoPopulate = false; // Deferred until full smart layout engine is built

  const toggleSection = (sec: Exclude<SectionType, 'cover'>) => {
    setIncludedSections((prev) =>
      prev.includes(sec) ? prev.filter((s) => s !== sec) : [...prev, sec]
    );
  };

  const handleLoadSamplePack = (packId: SamplePackId) => {
    const { added, skippedCount } = lusterClient.loadSamplePhotos(packId, stagedPhotos);
    if (added.length > 0) {
      if (isEditMode) {
        addPhotos(added);
      }
      setStagedPhotos((prev) => [...prev, ...added]);
      setSampleFeedback(
        skippedCount > 0
          ? `Added ${added.length} high-res sample photo${added.length === 1 ? '' : 's'} (${skippedCount} already staged).`
          : `Loaded ${added.length} high-res sample photo${added.length === 1 ? '' : 's'} ready for layout & 300+ DPI print tests.`
      );
    } else {
      setSampleFeedback('All photos from this sample pack are already staged in your book.');
    }
  };

  const handleBrowserFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImporting(true);
    try {
      const imported = await lusterClient.importLocalPhotos(files);
      if (isEditMode) {
        addPhotos(imported);
      }
      setStagedPhotos((prev) => [...prev, ...imported]);
    } finally {
      setImporting(false);
    }
  };

  const handleDesktopBrowse = async (kind: 'folder' | 'files') => {
    if (!lusterClient.isDesktop()) {
      if (kind === 'folder') folderInputRef.current?.click();
      else filesInputRef.current?.click();
      return;
    }
    const targetBookId = isEditMode ? activeBook!.id : draftIdRef.current;
    const targetTitle = isEditMode ? activeBook!.title : title.trim() || 'New Book';
    setImporting(true);
    try {
      const imported = await lusterClient.importPhotosViaDialog(
        targetBookId,
        targetTitle,
        kind,
        previewQuality,
        includeSubfolders
      );
      if (isEditMode && imported.length > 0) {
        addPhotos(imported);
      }
      if (imported.length > 0) {
        setStagedPhotos((prev) => [...prev, ...imported]);
      }
    } finally {
      setImporting(false);
    }
  };

  const handleDropZoneDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;

    // In Electron 32+, use webUtils.getPathForFile via preload bridge for full folder + subfolder ingestion
    const desktopPaths = Array.from(files)
      .map((f) => lusterClient.getPathForDroppedFile(f))
      .filter((p): p is string => Boolean(p));

    if (lusterClient.isDesktop() && desktopPaths.length > 0) {
      const targetBookId = isEditMode ? activeBook!.id : draftIdRef.current;
      const targetTitle = isEditMode ? activeBook!.title : title.trim() || 'New Book';
      setImporting(true);
      try {
        const imported = await lusterClient.importDroppedPaths(
          targetBookId,
          targetTitle,
          desktopPaths,
          previewQuality,
          includeSubfolders
        );
        if (isEditMode && imported.length > 0) addPhotos(imported);
        if (imported.length > 0) setStagedPhotos((prev) => [...prev, ...imported]);
      } finally {
        setImporting(false);
      }
      return;
    }

    await handleBrowserFiles(files);
  };

  const handleFinishCreate = async () => {
    if (!title.trim()) {
      setTab('specs');
      setError('Please enter a book title before creating your book.');
      return;
    }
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
        themeId: 'modern-gallery',
        themeSelection: themeSel,
        previewQuality,
        targetPageCount,
        includedSections,
        initialPhotos: stagedPhotos.length > 0 ? stagedPhotos : undefined,
        autoPopulate: autoPopulate && canAutoPopulate,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyEditDialog = () => {
    if (!isEditMode) return;
    if (tab === 'specs') {
      updateBookSpecs({
        title: title.trim() || activeBook!.title,
        subtitle,
        author,
        coverType,
        paperType,
      });
    } else if (tab === 'theme') {
      updateThemeSelection(themeSel);
    } else if (tab === 'sections') {
      // Add any newly requested sections that aren't already in the book
      const existing = new Set(activeBook!.pages.map((p) => p.section));
      for (const sec of includedSections) {
        if (sec !== 'body' && !existing.has(sec)) {
          addPage(sec);
        }
      }
      if (autoPopulate && activeBook!.photos.length > 0) {
        runSmartAutoFill({
          source: 'unused',
          density: 'auto-mix',
          includeCaptions: resolvedTheme.defaultIncludeCaptions,
        });
      }
    }
    onClose();
  };

  const handleForkNewSize = async () => {
    setSubmitting(true);
    try {
      const ok = await saveAsNewProjectWithFormat(
        forkTargetFormat,
        forkNewTitle.trim() || `${activeBook!.title} (${forkTargetFormat})`
      );
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="creation-wizard-title"
      className="fixed inset-0 z-50 bg-stone-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <input
        ref={filesInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleBrowserFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        accept="image/*"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          void handleBrowserFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Header + 4-Step Creation Stepper */}
        <div className="px-6 py-4 border-b border-stone-200 bg-stone-50 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                {isEditMode ? 'Book Setup & Theme Settings' : 'Phase 1 · Creation Wizard'}
              </p>
              <h2
                id="creation-wizard-title"
                className="font-display text-xl font-semibold text-stone-900"
              >
                {isEditMode ? `Configure "${activeBook!.title}"` : 'Create a New Photo Book'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close wizard"
              className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {TABS.map((t) => {
              const active = t.id === tab;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setError(null);
                    setTab(t.id);
                  }}
                  className={`px-3 py-2 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer flex items-center gap-2 ${
                    active
                      ? 'border-amber-600 bg-amber-50 text-amber-950 shadow-xs'
                      : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 ${
                      active ? 'bg-amber-700 text-white' : 'bg-stone-200 text-stone-700'
                    }`}
                  >
                    {t.stepNum}
                  </span>
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-6 space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
              {error}
            </div>
          )}

          {/* STEP 1: SPECS */}
          {tab === 'specs' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Book Title *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Summer in Tuscany 2026"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30 focus:border-amber-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Author
                  </label>
                  <input
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="e.g. Mom"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30 focus:border-amber-600"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Subtitle (optional)
                  </label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="A family keepsake photo album"
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30 focus:border-amber-600"
                  />
                </div>
              </div>

              {/* Book Size (Locked after creation!) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
                    <span>Blurb Book Size</span>
                    {isEditMode && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-200 text-stone-700 text-[10px] font-semibold">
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
                      className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:underline cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Change Size via Save as New Project…
                    </button>
                  )}
                </div>

                {forkSizeOpen && isEditMode && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2.5">
                    <p className="text-xs text-amber-950">
                      Save a new copy of this project with a different physical book size (your original book stays untouched):
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={forkTargetFormat}
                        onChange={(e) => setForkTargetFormat(e.target.value as BlurbFormatId)}
                        className="text-xs bg-white border border-amber-300 rounded-lg px-2.5 py-1.5"
                      >
                        {FORMAT_LIST.map((fId) => (
                          <option key={fId} value={fId}>
                            {BLURB_FORMATS[fId].label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={forkNewTitle}
                        onChange={(e) => setForkNewTitle(e.target.value)}
                        className="text-xs bg-white border border-amber-300 rounded-lg px-2.5 py-1.5"
                        placeholder="New project title"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setForkSizeOpen(false)}
                        className="text-xs text-stone-600 cursor-pointer"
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

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {FORMAT_LIST.map((id) => {
                    const spec = BLURB_FORMATS[id];
                    const selected = formatId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={isEditMode}
                        onClick={() => setFormatId(id)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          isEditMode
                            ? selected
                              ? 'border-amber-600 bg-amber-50/70 opacity-90 cursor-not-allowed'
                              : 'border-stone-200 bg-stone-50 opacity-45 cursor-not-allowed'
                            : selected
                            ? 'border-amber-600 bg-amber-50 ring-1 ring-amber-500/40 cursor-pointer'
                            : 'border-stone-200 hover:border-stone-300 bg-white cursor-pointer'
                        }`}
                      >
                        <div className="text-xs font-semibold text-stone-900">{spec.shortLabel}</div>
                        <div className="text-[10px] text-stone-500 mt-0.5">{spec.orientation}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cover Type & Paper Type (Always Modifiable!) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-stone-700">
                    Cover Type <span className="font-normal text-stone-400">(editable anytime)</span>
                  </label>
                  <div className="space-y-2">
                    {COVER_LIST.map((cId) => {
                      const info = COVER_TYPE_LABELS[cId];
                      const active = coverType === cId;
                      return (
                        <button
                          key={cId}
                          type="button"
                          onClick={() => setCoverType(cId)}
                          className={`w-full p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-amber-600 bg-amber-50'
                              : 'border-stone-200 bg-white hover:border-stone-300'
                          }`}
                        >
                          <div className="text-xs font-semibold text-stone-900">{info.label}</div>
                          <div className="text-[11px] text-stone-500 mt-0.5">{info.description}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-stone-700">
                    Paper Stock <span className="font-normal text-stone-400">(editable anytime)</span>
                  </label>
                  <div className="space-y-2">
                    {PAPER_LIST.map((pId) => {
                      const info = PAPER_TYPE_SPECS[pId];
                      const active = paperType === pId;
                      return (
                        <button
                          key={pId}
                          type="button"
                          onClick={() => setPaperType(pId)}
                          className={`w-full p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-amber-600 bg-amber-50'
                              : 'border-stone-200 bg-white hover:border-stone-300'
                          }`}
                        >
                          <div className="text-xs font-semibold text-stone-900">{info.label}</div>
                          <div className="text-[11px] text-stone-500 mt-0.5">{info.description}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: 3-AXIS THEME STUDIO (Fonts + Colors + Template Family) */}
          {tab === 'theme' && (
            <div className="space-y-6">
              {/* Live Preview Strip */}
              <div
                className="p-5 rounded-2xl border border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-4"
                style={{ backgroundColor: resolvedTheme.pageBg, color: resolvedTheme.textPrimary }}
              >
                <div className="space-y-1">
                  <div
                    className="text-xl font-semibold"
                    style={{ fontFamily: resolvedTheme.headingFont }}
                  >
                    {title.trim() || 'Your Photo Book Title'}
                  </div>
                  <p
                    className="text-xs"
                    style={{
                      fontFamily: resolvedTheme.bodyFont,
                      color: resolvedTheme.textMuted,
                    }}
                  >
                    Live 3-axis preview · {resolvedTheme.headingFont} + {resolvedTheme.bodyFont} ·{' '}
                    {resolvedTheme.templateFamilyId} templates
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-16 h-12 bg-stone-300/80 shadow-xs"
                    style={{
                      borderRadius: `${resolvedTheme.defaultCornerRadiusIn * 40}px`,
                      borderWidth: `${Math.max(1, resolvedTheme.defaultBorderWidthIn * 36)}px`,
                      borderColor: resolvedTheme.borderDefault,
                      borderStyle: 'solid',
                    }}
                  />
                  <div
                    className="w-10 h-12 flex items-center justify-center text-[10px] font-semibold"
                    style={{
                      backgroundColor: resolvedTheme.coverBg,
                      color: resolvedTheme.coverText,
                      borderRadius: '4px',
                    }}
                  >
                    Cover
                  </div>
                </div>
              </div>

              {/* Axis 1: Template Family */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                  <LayoutTemplate className="w-4 h-4 text-amber-700" />
                  1. Template Family
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {templateFamilies.map((fam) => {
                    const active = themeSel.templateFamilyId === fam.id;
                    return (
                      <button
                        key={fam.id}
                        type="button"
                        onClick={() =>
                          setThemeSel((s) => ({ ...s, templateFamilyId: fam.id }))
                        }
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'border-amber-600 bg-amber-50 ring-1 ring-amber-500/40'
                            : 'border-stone-200 bg-white hover:border-stone-300'
                        }`}
                      >
                        <div className="text-xs font-semibold text-stone-900">{fam.name}</div>
                        <p className="text-[11px] text-stone-500 mt-1 leading-snug">
                          {fam.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Axis 2: Color Palette */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-amber-700" />
                  2. Color Palette ({colorPalettes.length} choices)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {colorPalettes.map((pal) => {
                    const active = themeSel.colorPaletteId === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() =>
                          setThemeSel((s) => ({
                            ...s,
                            colorPaletteId: pal.id,
                            customColors: undefined,
                          }))
                        }
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'border-amber-600 bg-amber-50 ring-1 ring-amber-500/40'
                            : 'border-stone-200 bg-white hover:border-stone-300'
                        }`}
                      >
                        <div className="flex items-center gap-1 mb-1.5">
                          <span
                            className="w-5 h-5 rounded-md border border-stone-300"
                            style={{ backgroundColor: pal.pageBg }}
                          />
                          <span
                            className="w-5 h-5 rounded-md border border-stone-300"
                            style={{ backgroundColor: pal.coverBg }}
                          />
                          <span
                            className="w-5 h-5 rounded-md border border-stone-300"
                            style={{ backgroundColor: pal.accent }}
                          />
                        </div>
                        <div className="text-xs font-medium text-stone-800 truncate">{pal.name}</div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Axis 3: Font Pack */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                  <Type className="w-4 h-4 text-amber-700" />
                  3. Font Pack
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {fontPacks.map((fp) => {
                    const active = themeSel.fontPackId === fp.id;
                    return (
                      <button
                        key={fp.id}
                        type="button"
                        onClick={() =>
                          setThemeSel((s) => ({
                            ...s,
                            fontPackId: fp.id,
                            customFonts: undefined,
                          }))
                        }
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'border-amber-600 bg-amber-50 ring-1 ring-amber-500/40'
                            : 'border-stone-200 bg-white hover:border-stone-300'
                        }`}
                      >
                        <div
                          className="text-sm font-semibold text-stone-900"
                          style={{ fontFamily: fp.headingFont }}
                        >
                          {fp.name}
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5">{fp.description}</p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Optional Custom User Overrides */}
              <div className="border-t border-stone-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCustomOverrides((v) => !v)}
                  className="text-xs font-semibold text-amber-800 hover:underline cursor-pointer"
                >
                  {showCustomOverrides ? 'Hide Custom Font & Color Overrides' : 'Customize Individual Fonts & Colors…'}
                </button>
                {showCustomOverrides && (
                  <div className="mt-3 p-4 rounded-xl bg-stone-50 border border-stone-200 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                        Heading Font
                      </label>
                      <select
                        value={resolvedTheme.headingFont}
                        onChange={(e) =>
                          setThemeSel((s) => ({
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
                        Page Background
                      </label>
                      <input
                        type="color"
                        value={resolvedTheme.pageBg}
                        onChange={(e) =>
                          setThemeSel((s) => ({
                            ...s,
                            customColors: { ...s.customColors, pageBg: e.target.value },
                          }))
                        }
                        className="h-8 w-full rounded border border-stone-300 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                        Accent Color
                      </label>
                      <input
                        type="color"
                        value={resolvedTheme.accent}
                        onChange={(e) =>
                          setThemeSel((s) => ({
                            ...s,
                            customColors: { ...s.customColors, accent: e.target.value },
                          }))
                        }
                        className="h-8 w-full rounded border border-stone-300 cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 3: IMPORT PHOTOS (Drag & Drop + Recursive Subfolders) */}
          {tab === 'import' && (
            <div className="space-y-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => void handleDropZoneDrop(e)}
                className={`p-8 rounded-2xl border-2 border-dashed text-center transition-colors ${
                  dragOver
                    ? 'border-amber-600 bg-amber-50'
                    : 'border-stone-300 bg-stone-50 hover:border-stone-400'
                }`}
              >
                <Upload className="w-8 h-8 text-amber-700 mx-auto mb-2" />
                <p className="text-sm font-semibold text-stone-900">
                  Drag &amp; drop a folder or photos here
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  Supports JPEG, PNG, WebP, TIFF &amp; Apple HEIC — photos are quarantined safely per book.
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => void handleDesktopBrowse('folder')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                  >
                    <FolderPlus className="w-4 h-4" />
                    Choose Photo Folder
                  </button>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => void handleDesktopBrowse('files')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-50 text-stone-800 text-xs font-medium cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4 text-amber-700" />
                    Select Individual Photos
                  </button>
                </div>
              </div>

              {/* Built-In High-Res Sample Photo Library */}
              <div className="p-4 rounded-2xl border border-amber-200/90 bg-amber-50/55 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
                      <Images className="w-4 h-4 text-amber-700" />
                      Built-In High-Resolution Studio Sample Photos
                    </div>
                    <p className="text-[11px] text-stone-600 mt-0.5">
                      Load bundled 300+ DPI photographs (panoramics, portraits, landscapes &amp; square with folders and tags) to test layouts immediately.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLoadSamplePack('all-12')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer shadow-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Load All 12 High-Res Samples
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {SAMPLE_PHOTO_PACKS.filter((p) => p.id !== 'all-12').map((pack) => (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => handleLoadSamplePack(pack.id)}
                      className="p-2.5 rounded-xl border border-stone-200 bg-white hover:border-amber-500 hover:bg-amber-50/40 text-left transition-colors cursor-pointer flex items-center gap-2.5"
                    >
                      <div className="flex -space-x-2 shrink-0">
                        {pack.previewSrcs.slice(0, 2).map((src, idx) => (
                          <img
                            key={idx}
                            src={src}
                            alt={`${pack.label} preview ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-lg object-cover border border-white shadow-xs"
                          />
                        ))}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-stone-900 truncate">
                          {pack.label}
                        </div>
                        <div className="text-[10px] text-stone-500 truncate">
                          {pack.countLabel}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                {sampleFeedback && (
                  <p className="text-[11px] font-medium text-amber-900 bg-white/80 border border-amber-200 rounded-lg px-3 py-1.5">
                    {sampleFeedback}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-stone-50 border border-stone-200">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSubfolders}
                    onChange={(e) => setIncludeSubfolders(e.target.checked)}
                    className="rounded border-stone-300 text-amber-700 focus:ring-amber-600"
                  />
                  Include subfolders (preserves folder structure in Photo Tray)
                </label>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-stone-600">Preview Quality:</span>
                  <select
                    value={previewQuality}
                    onChange={(e) => setPreviewQuality(e.target.value as PreviewQuality)}
                    className="text-xs bg-white border border-stone-300 rounded-lg px-2.5 py-1.5"
                  >
                    <option value="performance">Best Performance (1024px)</option>
                    <option value="balanced">Balanced (1600px)</option>
                    <option value="high">Best Quality (2400px)</option>
                  </select>
                </div>
              </div>

              {importProgress && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                  Importing {importProgress.processed} / {importProgress.total} —{' '}
                  <span className="font-mono">{importProgress.currentFile}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-stone-600">
                  <span>
                    <strong>{stagedPhotos.length}</strong> photo{stagedPhotos.length === 1 ? '' : 's'} ready for this book
                  </span>
                  {stagedPhotos.length > 0 && !isEditMode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setStagedPhotos([]);
                        setSampleFeedback(null);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear staged
                    </button>
                  ) : stagedPhotos.length === 0 && !isEditMode ? (
                    <span className="text-stone-400">
                      Optional — starter samples load automatically if left empty.
                    </span>
                  ) : null}
                </div>

                {stagedPhotos.length > 0 && (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-40 overflow-y-auto studio-scroll p-2 rounded-xl bg-stone-50 border border-stone-200">
                    {stagedPhotos.map((photo) => (
                      <div
                        key={photo.id}
                        title={`${photo.filename} · ${photo.widthPx}×${photo.heightPx}px${photo.relativeFolder ? ` · ${photo.relativeFolder}` : ''}`}
                        className="rounded-lg overflow-hidden border border-stone-200 bg-white"
                      >
                        <div className="aspect-[4/3] bg-stone-100 overflow-hidden">
                          <img
                            src={photo.thumbnailSrc}
                            alt={photo.filename}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="px-1.5 py-0.5 text-[9px] text-stone-600 truncate font-mono-tabular">
                          {photo.widthPx}×{photo.heightPx}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: LAYOUT & SECTIONS */}
          {tab === 'sections' && (
            <div className="space-y-6">
              {/* Blurb Page Count Cutoffs */}
              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-amber-700" />
                  Target Page Count (Blurb Pricing &amp; Binding Cutoffs)
                </label>
                <div className="flex flex-wrap gap-2">
                  {BLURB_PAGE_CUTOFFS.map((count) => {
                    const active = targetPageCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setTargetPageCount(count)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-mono-tabular font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'border-amber-600 bg-amber-50 text-amber-950'
                            : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        {count} pp
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Included Sections */}
              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-amber-700" />
                  Sections to Include
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {SELECTABLE_SECTIONS.map((sec) => {
                    const checked = includedSections.includes(sec.id);
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => toggleSection(sec.id)}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                          checked
                            ? 'border-amber-600 bg-amber-50'
                            : 'border-stone-200 bg-white hover:border-stone-300'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                            checked ? 'bg-amber-700 text-white' : 'border border-stone-300'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <div>
                          <div className="text-xs font-semibold text-stone-900">
                            {SECTION_LABELS[sec.id]}
                          </div>
                          <div className="text-[11px] text-stone-500 mt-0.5">{sec.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Auto-Populate (temporarily disabled pending full layout engine) */}
              <div className="p-4 rounded-xl border border-stone-200 bg-stone-100/70 opacity-65 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-stone-400" />
                    Auto-Populate Photo Pages
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-stone-200 text-stone-600">
                      Coming Soon
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Temporarily disabled while a smarter layout engine is developed. Use manual placement or Smart Auto-Fill inside the Editing phase.
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled
                  checked={false}
                  readOnly
                  className="mt-1 h-4 w-4 rounded border-stone-300 text-stone-400 cursor-not-allowed"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-3">
          {isEditMode ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-200/70 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleApplyEditDialog}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Apply Changes
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  if (stepIndex === 0) onClose();
                  else setTab(TABS[stepIndex - 1].id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-stone-700 hover:bg-stone-200/70 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {stepIndex === 0 ? 'Cancel' : 'Back'}
              </button>

              {stepIndex < TABS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (tab === 'specs' && !title.trim()) {
                      setError('Please enter a book title to continue.');
                      return;
                    }
                    setError(null);
                    setTab(TABS[stepIndex + 1].id);
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Next: {TABS[stepIndex + 1].label}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleFinishCreate()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  {submitting ? 'Creating Book…' : 'Create & Open Editor'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
