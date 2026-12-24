import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Eye,
  Image as ImageIcon,
  Layers,
  Palette,
  RotateCcw,
  Sparkles,
  Square,
  Star,
  Type,
  X,
} from 'lucide-react';
import type {
  CoverArchetypeId,
  CoverRegion,
  CoverStudioConfig,
  PhotoAsset,
} from '../uiTypes';
import { useBookStore } from '../store/bookStore';
import { BLURB_FORMATS, COVER_TYPE_LABELS, computeCoverDimensions } from '../lib/blurbSpecs';
import { getEffectiveBookTheme } from '../lib/themesAndTemplates';
import {
  COVER_ARCHETYPES,
  COVER_HEADLINE_FONTS,
  getCoverArchetypeById,
  getEffectiveCoverStudioConfig,
  loadCoverShortlist,
  resolveCoverStudioPalette,
  toggleCoverShortlistId,
} from '../lib/coverStudioEngine';
import { CoverStudioRenderer } from './CoverStudioRenderer';
import { CoverStudioFullWrapRenderer } from './CoverStudioFullWrapRenderer';

type RegionFilter = 'all' | CoverRegion | 'wrap-span' | 'shortlisted';
type StudioViewMode = 'front' | 'full';
type StudioLeftTab = 'front' | 'wrap';

export const CoverDesignerStudioModal: React.FC = () => {
  const activeBook = useBookStore((s) => s.activeBook);
  const coverStudioOpen = useBookStore((s) => s.coverStudioOpen);
  const setCoverStudioOpen = useBookStore((s) => s.setCoverStudioOpen);
  const applyCoverStudio = useBookStore((s) => s.applyCoverStudio);

  const [draft, setDraft] = useState<CoverStudioConfig | null>(null);
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');
  const [shortlist, setShortlist] = useState<CoverArchetypeId[]>(() => loadCoverShortlist());
  const [showSafeGuides, setShowSafeGuides] = useState(false);
  const [viewMode, setViewMode] = useState<StudioViewMode>('front');
  const [leftTab, setLeftTab] = useState<StudioLeftTab>('front');
  const stageAreaRef = useRef<HTMLDivElement>(null);
  const [stageBounds, setStageBounds] = useState<{ width: number; height: number }>({
    width: 800,
    height: 640,
  });

  // Initialize local draft whenever the modal opens
  useEffect(() => {
    if (coverStudioOpen && activeBook) {
      const initial = getEffectiveCoverStudioConfig(activeBook);
      setDraft(initial);
      setShortlist(loadCoverShortlist());
      const arch = getCoverArchetypeById(initial.archetypeId);
      setViewMode(arch.wrapSpanning ? 'full' : 'front');
      setLeftTab('front');
    }
  }, [coverStudioOpen, activeBook?.id]);

  // Close cleanly on Escape
  useEffect(() => {
    if (!coverStudioOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setCoverStudioOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [coverStudioOpen, setCoverStudioOpen]);

  // Measure the center stage dynamically so Front Only and Full Wrap fill cleanly to the canvas edges
  useEffect(() => {
    if (!coverStudioOpen) return;
    const el = stageAreaRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBounds({
          width: Math.floor(rect.width),
          height: Math.floor(rect.height),
        });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [coverStudioOpen, viewMode]);

  const photoMap = useMemo(() => {
    const map = new Map<string, PhotoAsset>();
    if (activeBook) {
      for (const p of activeBook.photos) map.set(p.id, p);
    }
    return map;
  }, [activeBook]);

  if (!coverStudioOpen || !activeBook || !draft) return null;

  const format = BLURB_FORMATS[activeBook.formatId];
  const coverDims = computeCoverDimensions(activeBook);
  const bookTheme = getEffectiveBookTheme(activeBook);
  const activeArchetype = getCoverArchetypeById(draft.archetypeId);
  const resolvedPalette = resolveCoverStudioPalette(activeArchetype, draft, bookTheme);
  const activePhoto = draft.photoId ? photoMap.get(draft.photoId) ?? null : null;
  const activeBackPhotoId =
    draft.backPhotoId !== undefined ? draft.backPhotoId : activeBook.cover.backPhotoId;
  const activeBackPhoto = activeBackPhotoId ? photoMap.get(activeBackPhotoId) ?? null : null;

  const bookMeta = {
    title: activeBook.title,
    subtitle: activeBook.subtitle,
    author: activeBook.author,
  };

  // Compute edge-to-edge proportional Front-Only stage dimensions from live measured stage bounds
  const aspect = format.trimWidthIn / format.trimHeightIn;
  const frontAvailW = Math.max(240, stageBounds.width - 28);
  const frontAvailH = Math.max(240, stageBounds.height - 28);
  const frontFitScale = Math.min(
    frontAvailW / format.trimWidthIn,
    frontAvailH / format.trimHeightIn
  );
  const stageW = Math.max(180, Math.round(format.trimWidthIn * frontFitScale));
  const stageH = Math.max(180, Math.round(format.trimHeightIn * frontFitScale));

  // Compute edge-to-edge proportional Full-Wrap stage dimensions (Back Flap + Back + Spine + Front + Front Flap)
  const wrapAvailW = Math.max(300, stageBounds.width - 24);
  const wrapAvailH = Math.max(200, stageBounds.height - 42);
  const baseWrapPpi = Math.min(
    wrapAvailW / coverDims.totalWidthIn,
    wrapAvailH / coverDims.heightIn
  );
  const wrapSpineW = Math.max(18, Math.round(coverDims.spineWidthIn * baseWrapPpi));
  const nonSpineWidthIn =
    (coverDims.hasFlaps ? coverDims.flapWidthIn * 2 : 0) +
    coverDims.frontWidthIn +
    coverDims.backWidthIn;
  const remainingWrapW = Math.max(220, wrapAvailW - wrapSpineW);
  const wrapPpi = Math.min(baseWrapPpi, remainingWrapW / Math.max(1, nonSpineWidthIn));
  const wrapFlapW = coverDims.hasFlaps ? Math.round(coverDims.flapWidthIn * wrapPpi) : 0;
  const wrapPanelW = Math.round(coverDims.frontWidthIn * wrapPpi);
  const wrapH = Math.round(coverDims.heightIn * wrapPpi);

  // Gallery thumbnail dimensions preserving exact book aspect ratio
  const thumbW = 122;
  const thumbH = Math.round(Math.max(96, Math.min(156, thumbW / aspect)));

  const filteredArchetypes = COVER_ARCHETYPES.filter((arch) => {
    if (regionFilter === 'all') return true;
    if (regionFilter === 'shortlisted') return shortlist.includes(arch.id);
    if (regionFilter === 'wrap-span') return Boolean(arch.wrapSpanning);
    return arch.region === regionFilter;
  });

  const patchDraft = (patch: Partial<CoverStudioConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleSelectArchetype = (id: CoverArchetypeId) => {
    const nextArch = getCoverArchetypeById(id);
    patchDraft({
      archetypeId: id,
      // Reset alternative palette variant cleanly when switching archetypes unless user is on book-theme/custom
      paletteMode:
        draft.paletteMode === 'alternative' ? 'preferred' : draft.paletteMode,
      paletteVariantId: undefined,
      headlineFontOverride: null,
    });
    if (nextArch.wrapSpanning) {
      setViewMode('full');
    }
  };

  const handleToggleShortlist = (id: CoverArchetypeId, e: React.MouseEvent) => {
    e.stopPropagation();
    setShortlist((prev) => toggleCoverShortlistId(prev, id));
  };

  const handleApply = () => {
    applyCoverStudio(draft);
  };

  const isShortlisted = shortlist.includes(activeArchetype.id);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cover-designer-studio-title"
      data-testid="cover-designer-studio-modal"
      className="fixed inset-0 z-50 bg-stone-950/88 backdrop-blur-xs flex flex-col text-stone-100"
    >
      {/* Top Studio Header */}
      <header className="h-14 shrink-0 px-6 bg-stone-950 border-b border-stone-800 flex items-center justify-between gap-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-700/90 text-stone-50 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2
              id="cover-designer-studio-title"
              className="font-display text-base font-semibold text-stone-50 leading-tight truncate"
            >
              Cover Designer Studio
            </h2>
            <p className="text-[11px] text-stone-400 truncate">
              {viewMode === 'full' ? 'Full Wrap (Back · Spine · Front' + (coverDims.hasFlaps ? ' · Flaps)' : ')') : 'Front Cover'} · {format.label} · {COVER_TYPE_LABELS[activeBook.coverType].label}
            </p>
          </div>
        </div>

        {/* Center 2-View Switcher: Front Only vs Full Wrap */}
        <div
          role="tablist"
          aria-label="Cover Studio preview view"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-900 border border-stone-800 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'front'}
            data-testid="studio-view-front"
            onClick={() => setViewMode('front')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'front'
                ? 'bg-amber-700 text-white shadow-xs'
                : 'text-stone-300 hover:text-stone-50'
            }`}
          >
            <Square className="w-3.5 h-3.5" />
            Front Only
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'full'}
            data-testid="studio-view-full"
            onClick={() => setViewMode('full')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'full'
                ? 'bg-amber-700 text-white shadow-xs'
                : 'text-stone-300 hover:text-stone-50'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Full Wrap
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowSafeGuides((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              showSafeGuides
                ? 'bg-sky-950/70 border-sky-500/60 text-sky-200'
                : 'bg-stone-900 border-stone-700 text-stone-300 hover:text-stone-100 hover:border-stone-600'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Safe Zones
          </button>
          <button
            type="button"
            onClick={() => setCoverStudioOpen(false)}
            aria-label="Close Cover Designer Studio"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-stone-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main 3-Column Studio Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT RAIL — Front & Style vs Back, Spine & Flaps Controls */}
        <aside className="w-[292px] shrink-0 bg-stone-900/95 border-r border-stone-800 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-stone-800 shrink-0">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-stone-950 border border-stone-800">
              <button
                type="button"
                data-testid="studio-left-tab-front"
                onClick={() => setLeftTab('front')}
                className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  leftTab === 'front'
                    ? 'bg-stone-800 text-stone-50 shadow-xs'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Front &amp; Style
              </button>
              <button
                type="button"
                data-testid="studio-left-tab-wrap"
                onClick={() => {
                  setLeftTab('wrap');
                  setViewMode('full');
                }}
                className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  leftTab === 'wrap'
                    ? 'bg-stone-800 text-stone-50 shadow-xs'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Back, Spine{coverDims.hasFlaps ? ' & Flaps' : ''}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {leftTab === 'front' ? (
              <>
                {/* 1. Cover Text Content */}
                <section className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
                    <Type className="w-3.5 h-3.5 text-amber-500" />
                    <span>Front Cover Text</span>
                  </div>

            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="flex items-center justify-between text-[11px] text-stone-400">
                  <span>Title</span>
                  <input
                    type="checkbox"
                    checked={draft.showTitle}
                    onChange={(e) => patchDraft({ showTitle: e.target.checked })}
                    className="accent-amber-600 cursor-pointer"
                    aria-label="Show title on front cover"
                  />
                </span>
                <input
                  type="text"
                  disabled={!draft.showTitle}
                  value={draft.titleOverride ?? activeBook.title}
                  onChange={(e) => patchDraft({ titleOverride: e.target.value })}
                  placeholder="Book Title"
                  className="w-full px-2.5 py-1.5 rounded-md bg-stone-950 border border-stone-700 text-xs text-stone-100 disabled:opacity-40 focus:outline-none focus:border-amber-500"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex items-center justify-between text-[11px] text-stone-400">
                  <span>Subtitle</span>
                  <input
                    type="checkbox"
                    checked={draft.showSubtitle}
                    onChange={(e) => patchDraft({ showSubtitle: e.target.checked })}
                    className="accent-amber-600 cursor-pointer"
                    aria-label="Show subtitle on front cover"
                  />
                </span>
                <input
                  type="text"
                  disabled={!draft.showSubtitle}
                  value={draft.subtitleOverride ?? activeBook.subtitle}
                  onChange={(e) => patchDraft({ subtitleOverride: e.target.value })}
                  placeholder="Optional subtitle or destination"
                  className="w-full px-2.5 py-1.5 rounded-md bg-stone-950 border border-stone-700 text-xs text-stone-100 disabled:opacity-40 focus:outline-none focus:border-amber-500"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex items-center justify-between text-[11px] text-stone-400">
                  <span>Author</span>
                  <input
                    type="checkbox"
                    checked={draft.showAuthor}
                    onChange={(e) => patchDraft({ showAuthor: e.target.checked })}
                    className="accent-amber-600 cursor-pointer"
                    aria-label="Show author on front cover"
                  />
                </span>
                <input
                  type="text"
                  disabled={!draft.showAuthor}
                  value={draft.authorOverride ?? activeBook.author}
                  onChange={(e) => patchDraft({ authorOverride: e.target.value })}
                  placeholder="Author name"
                  className="w-full px-2.5 py-1.5 rounded-md bg-stone-950 border border-stone-700 text-xs text-stone-100 disabled:opacity-40 focus:outline-none focus:border-amber-500"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex items-center justify-between text-[11px] text-stone-400">
                  <span>Edition / Year / Location Tag</span>
                  <input
                    type="checkbox"
                    checked={draft.showEdition}
                    onChange={(e) => patchDraft({ showEdition: e.target.checked })}
                    className="accent-amber-600 cursor-pointer"
                    aria-label="Show edition line on front cover"
                  />
                </span>
                <input
                  type="text"
                  disabled={!draft.showEdition}
                  value={draft.editionLabel ?? ''}
                  onChange={(e) => patchDraft({ editionLabel: e.target.value })}
                  placeholder="e.g. KYOTO · 2026 or Vol. I"
                  className="w-full px-2.5 py-1.5 rounded-md bg-stone-950 border border-stone-700 text-xs text-stone-100 disabled:opacity-40 focus:outline-none focus:border-amber-500"
                />
              </label>
            </div>
          </section>

          {/* 2. Hero Photograph & Focal Crop */}
          <section className="pt-4 border-t border-stone-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
                <ImageIcon className="w-3.5 h-3.5 text-amber-500" />
                <span>Hero Photograph</span>
              </div>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.usePhoto}
                  onChange={(e) => patchDraft({ usePhoto: e.target.checked })}
                  className="accent-amber-600"
                />
                Include photo
              </label>
            </div>

            {draft.usePhoto && (
              <>
                {activeBook.photos.length === 0 ? (
                  <p className="text-[11px] text-stone-400 py-2">
                    Import photos in Plan or the Photo Tray to choose a cover photograph.
                  </p>
                ) : (
                  <div className="grid grid-cols-4 gap-1.5 max-h-32 overflow-y-auto pr-0.5">
                    {activeBook.photos.map((photo) => {
                      const selected = draft.photoId === photo.id;
                      return (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() =>
                            patchDraft({
                              photoId: photo.id,
                              photoZoom: 1,
                              photoPanX: 0,
                              photoPanY: 0,
                            })
                          }
                          title={photo.filename}
                          className={`relative aspect-square rounded overflow-hidden border transition-all cursor-pointer ${
                            selected
                              ? 'border-amber-500 ring-2 ring-amber-500/70'
                              : 'border-stone-700 hover:border-stone-500'
                          }`}
                        >
                          <img
                            src={photo.thumbnailSrc || photo.previewSrc || photo.src}
                            alt={photo.filename}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                {activePhoto && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between text-[11px] text-stone-400">
                      <span>Zoom & Crop (drag preview to pan)</span>
                      <button
                        type="button"
                        onClick={() => patchDraft({ photoZoom: 1, photoPanX: 0, photoPanY: 0 })}
                        className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={1}
                        max={2.4}
                        step={0.05}
                        value={draft.photoZoom}
                        onChange={(e) => patchDraft({ photoZoom: Number(e.target.value) })}
                        aria-label="Cover photo zoom"
                        className="flex-1 accent-amber-600"
                      />
                      <span className="text-[11px] font-mono-tabular text-stone-300 w-10 text-right">
                        {Math.round(draft.photoZoom * 100)}%
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* 3. Display Headline Typography */}
          <section className="pt-4 border-t border-stone-800 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-stone-200">
              <span>Headline Typography</span>
              {draft.headlineFontOverride && (
                <button
                  type="button"
                  onClick={() => patchDraft({ headlineFontOverride: null })}
                  className="text-[11px] font-normal text-amber-400 hover:underline cursor-pointer"
                >
                  Use Default ({activeArchetype.headlineFont})
                </button>
              )}
            </div>
            <select
              aria-label="Cover headline typeface"
              value={draft.headlineFontOverride || activeArchetype.headlineFont}
              onChange={(e) =>
                patchDraft({
                  headlineFontOverride:
                    e.target.value === activeArchetype.headlineFont ? null : e.target.value,
                })
              }
              className="w-full px-2.5 py-1.5 rounded-md bg-stone-950 border border-stone-700 text-xs text-stone-100 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              {COVER_HEADLINE_FONTS.map((f) => (
                <option key={f.name} value={f.name}>
                  {f.name} — {f.category}
                  {f.name === activeArchetype.headlineFont ? ' (Default)' : ''}
                </option>
              ))}
            </select>
          </section>

          {/* 4. Color Palettes (Preferred + 2 Alternatives + Book Theme + Custom) */}
          <section className="pt-4 border-t border-stone-800 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
              <Palette className="w-3.5 h-3.5 text-amber-500" />
              <span>Color Palette</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {/* Preferred palette */}
              <button
                type="button"
                onClick={() => patchDraft({ paletteMode: 'preferred', paletteVariantId: undefined })}
                className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  draft.paletteMode === 'preferred'
                    ? 'border-amber-500 bg-amber-950/35'
                    : 'border-stone-700/90 bg-stone-950/60 hover:border-stone-500'
                }`}
              >
                <div className="flex items-center gap-1 mb-1">
                  <span
                    className="w-3.5 h-3.5 rounded-xs border border-white/20"
                    style={{ backgroundColor: activeArchetype.preferredPalette.boardColor }}
                  />
                  <span
                    className="w-3.5 h-3.5 rounded-xs border border-white/20"
                    style={{ backgroundColor: activeArchetype.preferredPalette.inkColor }}
                  />
                  <span
                    className="w-3.5 h-3.5 rounded-xs border border-white/20"
                    style={{ backgroundColor: activeArchetype.preferredPalette.accentColor }}
                  />
                </div>
                <div className="text-[11px] font-medium text-stone-100 truncate">
                  {activeArchetype.preferredPalette.name}
                </div>
                <div className="text-[10px] text-stone-400">Preferred</div>
              </button>

              {/* 2 Curated Alternatives */}
              {activeArchetype.alternativePalettes.map((alt) => {
                const isSelected =
                  draft.paletteMode === 'alternative' && draft.paletteVariantId === alt.id;
                return (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() =>
                      patchDraft({ paletteMode: 'alternative', paletteVariantId: alt.id })
                    }
                    className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 bg-amber-950/35'
                        : 'border-stone-700/90 bg-stone-950/60 hover:border-stone-500'
                    }`}
                  >
                    <div className="flex items-center gap-1 mb-1">
                      <span
                        className="w-3.5 h-3.5 rounded-xs border border-white/20"
                        style={{ backgroundColor: alt.boardColor }}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-xs border border-white/20"
                        style={{ backgroundColor: alt.inkColor }}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-xs border border-white/20"
                        style={{ backgroundColor: alt.accentColor }}
                      />
                    </div>
                    <div className="text-[11px] font-medium text-stone-100 truncate">
                      {alt.name}
                    </div>
                    <div className="text-[10px] text-stone-400">Alternative</div>
                  </button>
                );
              })}

              {/* Match Book Theme */}
              <button
                type="button"
                onClick={() => patchDraft({ paletteMode: 'book-theme', paletteVariantId: undefined })}
                className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  draft.paletteMode === 'book-theme'
                    ? 'border-amber-500 bg-amber-950/35'
                    : 'border-stone-700/90 bg-stone-950/60 hover:border-stone-500'
                }`}
              >
                <div className="flex items-center gap-1 mb-1">
                  <span
                    className="w-3.5 h-3.5 rounded-xs border border-white/20"
                    style={{ backgroundColor: bookTheme.coverBg }}
                  />
                  <span
                    className="w-3.5 h-3.5 rounded-xs border border-white/20"
                    style={{ backgroundColor: bookTheme.coverText }}
                  />
                  <span
                    className="w-3.5 h-3.5 rounded-xs border border-white/20"
                    style={{ backgroundColor: bookTheme.accent }}
                  />
                </div>
                <div className="text-[11px] font-medium text-stone-100 truncate">
                  My Book Theme
                </div>
                <div className="text-[10px] text-stone-400 truncate">{bookTheme.name}</div>
              </button>
            </div>

            {/* Custom Color Tweaks */}
            <div className="pt-1 space-y-1.5">
              <div className="text-[11px] text-stone-400">Custom Color Override</div>
              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1 text-[10px] text-stone-400">
                  <span>Board</span>
                  <input
                    type="color"
                    value={resolvedPalette.boardColor}
                    onChange={(e) =>
                      patchDraft({
                        paletteMode: 'custom',
                        customBoardColor: e.target.value,
                        customInkColor: draft.customInkColor || resolvedPalette.inkColor,
                        customAccentColor: draft.customAccentColor || resolvedPalette.accentColor,
                      })
                    }
                    className="w-full h-7 rounded bg-stone-950 border border-stone-700 cursor-pointer"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[10px] text-stone-400">
                  <span>Ink</span>
                  <input
                    type="color"
                    value={resolvedPalette.inkColor}
                    onChange={(e) =>
                      patchDraft({
                        paletteMode: 'custom',
                        customBoardColor: draft.customBoardColor || resolvedPalette.boardColor,
                        customInkColor: e.target.value,
                        customAccentColor: draft.customAccentColor || resolvedPalette.accentColor,
                      })
                    }
                    className="w-full h-7 rounded bg-stone-950 border border-stone-700 cursor-pointer"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[10px] text-stone-400">
                  <span>Accent</span>
                  <input
                    type="color"
                    value={resolvedPalette.accentColor}
                    onChange={(e) =>
                      patchDraft({
                        paletteMode: 'custom',
                        customBoardColor: draft.customBoardColor || resolvedPalette.boardColor,
                        customInkColor: draft.customInkColor || resolvedPalette.inkColor,
                        customAccentColor: e.target.value,
                      })
                    }
                    className="w-full h-7 rounded bg-stone-950 border border-stone-700 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </section>
              </>
            ) : (
              <>
                {/* BACK, SPINE & FLAP CONTROLS */}
                <section className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
                    <Layers className="w-3.5 h-3.5 text-amber-500" />
                    <span>Spine Typography</span>
                  </div>
                  <label className="block space-y-1">
                    <span className="flex items-center justify-between text-[11px] text-stone-400">
                      <span>Show spine title</span>
                      <input
                        type="checkbox"
                        checked={draft.showSpine !== false}
                        onChange={(e) => patchDraft({ showSpine: e.target.checked })}
                        className="accent-amber-600 cursor-pointer"
                        aria-label="Show spine title"
                      />
                    </span>
                    <input
                      type="text"
                      disabled={draft.showSpine === false}
                      value={draft.spineOverride ?? activeBook.cover.spineText}
                      onChange={(e) => patchDraft({ spineOverride: e.target.value })}
                      placeholder={activeBook.title || 'Spine Title'}
                      className={`w-full px-2.5 py-1.5 rounded-md bg-stone-950 border border-stone-700 text-xs text-stone-100 disabled:opacity-40 focus:outline-none focus:border-amber-500 ${
                        draft.spineAllCaps ? 'uppercase' : ''
                      }`}
                    />
                  </label>
                  <label className="flex items-start justify-between gap-2 pt-1 cursor-pointer select-none">
                    <span className="space-y-0.5">
                      <span className="block text-[11px] font-medium text-stone-200">
                        Convert spine text to ALL CAPS
                      </span>
                      <span className="block text-[10.5px] text-stone-400 leading-snug">
                        Prevents lowercase descenders (g, j, y) from clipping on narrow spines.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      data-testid="studio-spine-all-caps-toggle"
                      disabled={draft.showSpine === false}
                      checked={Boolean(draft.spineAllCaps)}
                      onChange={(e) => patchDraft({ spineAllCaps: e.target.checked })}
                      className="mt-0.5 accent-amber-600 cursor-pointer disabled:opacity-40"
                      aria-label="Convert spine text to all caps"
                    />
                  </label>
                </section>

                <section className="pt-4 border-t border-stone-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
                      <Type className="w-3.5 h-3.5 text-amber-500" />
                      <span>Back Cover Blurb</span>
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.showBackBlurb !== false}
                        onChange={(e) => patchDraft({ showBackBlurb: e.target.checked })}
                        className="accent-amber-600 cursor-pointer"
                        aria-label="Show back cover blurb"
                      />
                      Show
                    </label>
                  </div>
                  <textarea
                    rows={4}
                    disabled={draft.showBackBlurb === false}
                    value={draft.backBlurbOverride ?? activeBook.cover.backBlurb}
                    onChange={(e) => patchDraft({ backBlurbOverride: e.target.value })}
                    placeholder="Add a book synopsis, travel reflection, or colophon note for the back cover…"
                    className="w-full px-2.5 py-1.5 rounded-md bg-stone-950 border border-stone-700 text-xs text-stone-100 disabled:opacity-40 focus:outline-none focus:border-amber-500 resize-y"
                  />
                </section>

                <section className="pt-4 border-t border-stone-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
                      <ImageIcon className="w-3.5 h-3.5 text-amber-500" />
                      <span>Back Cover Photo</span>
                    </div>
                    {!activeArchetype.wrapSpanning && (
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(draft.showBackPhoto)}
                          onChange={(e) => patchDraft({ showBackPhoto: e.target.checked })}
                          className="accent-amber-600 cursor-pointer"
                          aria-label="Include back cover photo"
                        />
                        Include
                      </label>
                    )}
                  </div>

                  {activeArchetype.wrapSpanning ? (
                    <p className="text-[11px] text-stone-400 leading-relaxed">
                      <strong>{activeArchetype.name}</strong> spans a single continuous photograph across the Back Cover, Spine, and Front Cover. Adjust it from the Front &amp; Style tab or drag directly on the Full Wrap stage.
                    </p>
                  ) : draft.showBackPhoto ? (
                    activeBook.photos.length === 0 ? (
                      <p className="text-[11px] text-stone-400">
                        Import photos to select a back cover vignette image.
                      </p>
                    ) : (
                      <div className="grid grid-cols-4 gap-1.5 max-h-32 overflow-y-auto pr-0.5">
                        {activeBook.photos.map((photo) => {
                          const selected = activeBackPhotoId === photo.id;
                          return (
                            <button
                              key={photo.id}
                              type="button"
                              onClick={() => patchDraft({ backPhotoId: photo.id, showBackPhoto: true })}
                              title={photo.filename}
                              className={`relative aspect-square rounded overflow-hidden border transition-all cursor-pointer ${
                                selected
                                  ? 'border-amber-500 ring-2 ring-amber-500/70'
                                  : 'border-stone-700 hover:border-stone-500'
                              }`}
                            >
                              <img
                                src={photo.thumbnailSrc || photo.previewSrc || photo.src}
                                alt={photo.filename}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    )
                  ) : (
                    <p className="text-[11px] text-stone-500">
                      Enable to place an archetype-framed vignette photo on the back cover.
                    </p>
                  )}
                </section>

                <section className="pt-4 border-t border-stone-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
                      <BookOpen className="w-3.5 h-3.5 text-amber-500" />
                      <span>Dust-Jacket Flaps</span>
                    </div>
                    {coverDims.hasFlaps && (
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.showFlaps !== false}
                          onChange={(e) => patchDraft({ showFlaps: e.target.checked })}
                          className="accent-amber-600 cursor-pointer"
                          aria-label="Show dust-jacket flap text"
                        />
                        Show
                      </label>
                    )}
                  </div>

                  {coverDims.hasFlaps ? (
                    <div className="space-y-2.5">
                      <label className="block space-y-1">
                        <span className="text-[11px] text-stone-400">Front Flap Copy</span>
                        <textarea
                          rows={3}
                          disabled={draft.showFlaps === false}
                          value={draft.frontFlapOverride ?? activeBook.cover.frontFlapText}
                          onChange={(e) => patchDraft({ frontFlapOverride: e.target.value })}
                          placeholder="Inside front flap introduction…"
                          className="w-full px-2.5 py-1.5 rounded-md bg-stone-950 border border-stone-700 text-xs text-stone-100 disabled:opacity-40 focus:outline-none focus:border-amber-500 resize-y"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-stone-400">Back Flap Author Bio</span>
                        <textarea
                          rows={3}
                          disabled={draft.showFlaps === false}
                          value={draft.backFlapOverride ?? activeBook.cover.backFlapText}
                          onChange={(e) => patchDraft({ backFlapOverride: e.target.value })}
                          placeholder="Author biography & credits…"
                          className="w-full px-2.5 py-1.5 rounded-md bg-stone-950 border border-stone-700 text-xs text-stone-100 disabled:opacity-40 focus:outline-none focus:border-amber-500 resize-y"
                        />
                      </label>
                    </div>
                  ) : (
                    <p className="text-[11px] text-stone-500 leading-relaxed">
                      Current binding ({COVER_TYPE_LABELS[activeBook.coverType].label}) does not include dust-jacket flaps. Switch binding to Hardcover Dust Jacket in Plan to design flaps.
                    </p>
                  )}
                </section>
              </>
            )}
          </div>
        </aside>

        {/* CENTER STAGE — Edge-to-Edge Front-Only or Full-Wrap Preview + Slim Curator Note */}
        <main className="flex-1 min-w-0 bg-stone-950 flex flex-col overflow-hidden">
          <div
            ref={stageAreaRef}
            data-testid="cover-studio-preview-stage"
            className="flex-1 min-h-0 w-full flex flex-col items-center justify-center p-3 overflow-hidden"
          >
            {viewMode === 'front' ? (
              <div
                data-testid="cover-studio-front-frame"
                className="relative rounded-[3px] shadow-[0_24px_64px_rgba(0,0,0,0.65)] ring-1 ring-white/10 shrink-0"
              >
                <CoverStudioRenderer
                  config={draft}
                  formatId={activeBook.formatId}
                  coverType={activeBook.coverType}
                  bookMeta={bookMeta}
                  bookTheme={bookTheme}
                  photo={activePhoto}
                  widthPx={stageW}
                  heightPx={stageH}
                  showBindingCues
                  showSafeGuides={showSafeGuides}
                  onPhotoPanChange={(panX, panY) => patchDraft({ photoPanX: panX, photoPanY: panY })}
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 shrink-0">
                <div
                  data-testid="cover-studio-fullwrap-frame"
                  className="relative rounded-[3px] shadow-[0_24px_64px_rgba(0,0,0,0.65)] ring-1 ring-white/10"
                >
                  <CoverStudioFullWrapRenderer
                    config={draft}
                    formatId={activeBook.formatId}
                    coverType={activeBook.coverType}
                    bookMeta={bookMeta}
                    bookCover={{
                      spineText: activeBook.cover.spineText,
                      spineAllCaps: activeBook.cover.spineAllCaps,
                      backBlurb: activeBook.cover.backBlurb,
                      frontFlapText: activeBook.cover.frontFlapText,
                      backFlapText: activeBook.cover.backFlapText,
                      backPhotoId: activeBook.cover.backPhotoId,
                    }}
                    bookTheme={bookTheme}
                    frontPhoto={activePhoto}
                    backPhoto={activeBackPhoto}
                    flapWidthPx={wrapFlapW}
                    panelWidthPx={wrapPanelW}
                    spineWidthPx={wrapSpineW}
                    heightPx={wrapH}
                    hasFlaps={coverDims.hasFlaps}
                    showBindingCues
                    showSafeGuides={showSafeGuides}
                    onPhotoPanChange={(panX, panY) => patchDraft({ photoPanX: panX, photoPanY: panY })}
                  />
                </div>
                <div className="text-[10.5px] text-stone-400 font-mono-tabular">
                  {coverDims.hasFlaps ? 'Back Flap · ' : ''}Back Cover · Spine ({coverDims.spineWidthIn.toFixed(2)}") · Front Cover{coverDims.hasFlaps ? ' · Front Flap' : ''}
                </div>
              </div>
            )}
          </div>

          {/* Quiet Curator Note: Compact bottom bar so the preview stage stays maximized edge-to-edge */}
          <div className="shrink-0 w-full border-t border-stone-800/90 bg-stone-950/95 px-5 py-2.5 text-center space-y-1">
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs text-stone-200">
              <span className="font-semibold">{activeArchetype.name}</span>
              <span className="text-stone-600" aria-hidden="true">·</span>
              <span className="text-stone-400">{activeArchetype.origin}</span>
              <span className="text-stone-600" aria-hidden="true">·</span>
              <span className="text-stone-400">{activeArchetype.movement}</span>
              {activeArchetype.wrapSpanning && (
                <>
                  <span className="text-stone-600" aria-hidden="true">·</span>
                  <span className="text-amber-400 font-medium">Single-Image Wrap Span</span>
                </>
              )}
              <button
                type="button"
                onClick={(e) => handleToggleShortlist(activeArchetype.id, e)}
                aria-label={isShortlisted ? 'Remove from shortlist' : 'Add to shortlist'}
                className={`ml-1 inline-flex items-center gap-1 text-[11px] transition-colors cursor-pointer ${
                  isShortlisted ? 'text-amber-400' : 'text-stone-500 hover:text-stone-200'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${isShortlisted ? 'fill-amber-400' : ''}`} />
                {isShortlisted ? 'Shortlisted' : 'Shortlist'}
              </button>
            </div>
            <p className="text-[11px] text-stone-400 leading-snug max-w-2xl mx-auto line-clamp-2">
              {activeArchetype.historicalInfluence}
            </p>
            <div className="text-[10.5px] text-stone-500 font-mono-tabular">
              {draft.headlineFontOverride || activeArchetype.headlineFont} · {resolvedPalette.label} · {format.label}
            </div>
          </div>
        </main>

        {/* RIGHT RAIL — 14-Design Global Research Gallery */}
        <aside className="w-[320px] shrink-0 bg-stone-900/95 border-l border-stone-800 flex flex-col overflow-hidden">
          <div className="p-3.5 border-b border-stone-800 space-y-2.5 shrink-0">
            <div className="flex items-baseline justify-between">
              <h3 className="text-xs font-semibold text-stone-100">
                Cover Archetypes ({COVER_ARCHETYPES.length} Designs)
              </h3>
              <span className="text-[11px] text-stone-400 font-mono-tabular">
                {shortlist.length} shortlisted
              </span>
            </div>

            {/* Clean Regional & Wrap Filter Bar */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-stone-950 border border-stone-800">
              {(
                [
                  { id: 'all', label: `All (${COVER_ARCHETYPES.length})` },
                  { id: 'wrap-span', label: 'Full Wrap (2)' },
                  { id: 'shortlisted', label: `★ ${shortlist.length}` },
                  { id: 'european', label: 'Europe' },
                  { id: 'asian', label: 'Asia' },
                  { id: 'american', label: 'Americas' },
                ] as Array<{ id: RegionFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`studio-filter-${tab.id}`}
                  onClick={() => setRegionFilter(tab.id)}
                  className={`py-1 px-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    regionFilter === tab.id
                      ? 'bg-stone-800 text-stone-50 shadow-xs'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5">
            {filteredArchetypes.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <p className="text-xs text-stone-400">No covers shortlisted yet.</p>
                <p className="text-[11px] text-stone-500">
                  Click the star on your favorite designs out of the {COVER_ARCHETYPES.length} archetypes to build your shortlist.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {filteredArchetypes.map((arch) => {
                  const selected = draft.archetypeId === arch.id;
                  const starred = shortlist.includes(arch.id);
                  const previewCfg: CoverStudioConfig = {
                    ...draft,
                    archetypeId: arch.id,
                    paletteMode:
                      draft.paletteMode === 'book-theme' || draft.paletteMode === 'custom'
                        ? draft.paletteMode
                        : 'preferred',
                    paletteVariantId: undefined,
                    headlineFontOverride: null,
                  };
                  return (
                    <div
                      key={arch.id}
                      className={`group flex flex-col rounded-lg border p-2 transition-all ${
                        selected
                          ? 'border-amber-500 bg-amber-950/25 ring-1 ring-amber-500/40'
                          : 'border-stone-800 bg-stone-950/60 hover:border-stone-600'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectArchetype(arch.id)}
                        className="flex flex-col items-center text-left w-full cursor-pointer"
                      >
                        <div className="rounded-[2px] overflow-hidden shadow-md ring-1 ring-white/10">
                          <CoverStudioRenderer
                            config={previewCfg}
                            formatId={activeBook.formatId}
                            coverType={activeBook.coverType}
                            bookMeta={bookMeta}
                            bookTheme={bookTheme}
                            photo={activePhoto}
                            widthPx={thumbW}
                            heightPx={thumbH}
                            thumbnail
                          />
                        </div>
                        <div className="w-full mt-2 flex items-start justify-between gap-1">
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-stone-100 truncate">
                              {arch.name}
                            </div>
                            <div className="text-[10px] text-stone-400 truncate">
                              {arch.origin} · {arch.headlineFont}
                            </div>
                          </div>
                        </div>
                      </button>

                      <div className="mt-1.5 pt-1.5 border-t border-stone-800/80 flex items-center justify-between">
                        <span className="text-[9.5px] text-stone-500 truncate">
                          {arch.wrapSpanning ? `${arch.regionLabel} · Full Wrap` : arch.regionLabel}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleToggleShortlist(arch.id, e)}
                          aria-label={
                            starred
                              ? `Remove ${arch.name} from shortlist`
                              : `Shortlist ${arch.name}`
                          }
                          className={`p-0.5 rounded transition-colors cursor-pointer ${
                            starred
                              ? 'text-amber-400'
                              : 'text-stone-600 hover:text-stone-300'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${starred ? 'fill-amber-400' : ''}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Footer Actions */}
      <footer className="h-14 shrink-0 px-6 bg-stone-950 border-t border-stone-800 flex items-center justify-between">
        <div className="text-xs text-stone-400">
          Applying updates your full cover wrap (front, spine, back{coverDims.hasFlaps ? ', and flaps' : ''}) in Cover Studio mode.
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCoverStudioOpen(false)}
            className="px-4 py-1.5 rounded-lg border border-stone-700 bg-stone-900 hover:bg-stone-800 text-xs font-medium text-stone-200 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="cover-studio-apply-btn"
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Apply to Cover
          </button>
        </div>
      </footer>
    </div>
  );
};
