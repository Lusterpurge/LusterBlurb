import React, { useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  Sliders,
  Palette,
  RotateCw,
  Trash2,
  Unlink,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  BookmarkPlus,
  Upload,
  Check,
  CheckCircle2,
  AlertTriangle,
  Info,
  Image as ImageIcon,
  Lock,
  Unlock,
  Copy,
  BookOpen,
  Sparkles,
} from 'lucide-react';
import type {
  ApplyScope,
  BackgroundMode,
  PageTemplate,
  RotationDegrees,
  SectionType,
  TextAlign,
  ThemeId,
} from '../uiTypes';
import {
  BLURB_FORMATS,
  buildSpreads,
  computeEffectiveDpi,
  COVER_TYPE_LABELS,
  SECTION_LABELS,
} from '../lib/blurbSpecs';
import { isTextContentLocked } from '../lib/editingHelpers';
import {
  BOOK_THEMES,
  CURATED_FONTS,
  getTemplatesForSection,
} from '../lib/themesAndTemplates';
import { useBookStore } from '../store/bookStore';

const SECTION_OPTIONS: Array<Exclude<SectionType, 'cover'>> = [
  'copyright',
  'about-author',
  'toc',
  'subsection',
  'body',
  'misc',
];

const THEME_OPTIONS: ThemeId[] = [
  'modern-gallery',
  'warm-heirloom',
  'nordic-minimal',
  'travel-journal',
  'midnight-studio',
];

const SOLID_BG_SWATCHES = ['#FDFCFA', '#F9F5EE', '#F5F5F4', '#E7E5E4', '#292524', '#1C1917'];

interface InspectorPanelProps {
  onOpenMarginElements?: (pageId: string) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({ onOpenMarginElements }) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const activeSpreadIndex = useBookStore((s) => s.activeSpreadIndex);
  const activePageId = useBookStore((s) => s.activePageId);
  const selectedElementId = useBookStore((s) => s.selectedElementId);
  const selectedSpannedId = useBookStore((s) => s.selectedSpannedId);
  const inspectorTab = useBookStore((s) => s.inspectorTab);

  const setInspectorTab = useBookStore((s) => s.setInspectorTab);
  const updateCover = useBookStore((s) => s.updateCover);
  const updatePageSection = useBookStore((s) => s.updatePageSection);
  const updateSubsectionTitle = useBookStore((s) => s.updateSubsectionTitle);
  const setTocAutoUpdate = useBookStore((s) => s.setTocAutoUpdate);
  const applyTemplateToPage = useBookStore((s) => s.applyTemplateToPage);
  const applyCustomLayoutToPage = useBookStore((s) => s.applyCustomLayoutToPage);
  const saveCurrentPageAsCustomLayout = useBookStore((s) => s.saveCurrentPageAsCustomLayout);
  const updatePageBackground = useBookStore((s) => s.updatePageBackground);
  const updatePageNumberSettings = useBookStore((s) => s.updatePageNumberSettings);
  const updatePageStrips = useBookStore((s) => s.updatePageStrips);
  const addSpread = useBookStore((s) => s.addSpread);
  const duplicatePage = useBookStore((s) => s.duplicatePage);
  const duplicateSpread = useBookStore((s) => s.duplicateSpread);
  const togglePageLock = useBookStore((s) => s.togglePageLock);
  const toggleElementLock = useBookStore((s) => s.toggleElementLock);
  const updateElement = useBookStore((s) => s.updateElement);
  const updateSpanned = useBookStore((s) => s.updateSpanned);
  const unlinkCaptionFromPhoto = useBookStore((s) => s.unlinkCaptionFromPhoto);
  const deleteElement = useBookStore((s) => s.deleteElement);
  const deleteSpanned = useBookStore((s) => s.deleteSpanned);
  const switchTheme = useBookStore((s) => s.switchTheme);
  const addCustomFont = useBookStore((s) => s.addCustomFont);

  const [photoCountFilter, setPhotoCountFilter] = useState<'all' | '0' | '1' | '2' | '3' | '4'>('all');
  const [captionFilter, setCaptionFilter] = useState<'all' | 'with' | 'without'>('all');
  const [applyScope, setApplyScope] = useState<ApplyScope>('page');
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const fontFileRef = useRef<HTMLInputElement>(null);

  const activePage = useMemo(
    () => activeBook?.pages.find((p) => p.id === activePageId) ?? null,
    [activeBook, activePageId]
  );

  const selectedElement = useMemo(
    () => activePage?.elements.find((e) => e.id === selectedElementId) ?? null,
    [activePage, selectedElementId]
  );

  const selectedSpanned = useMemo(
    () => activeBook?.spannedPhotos.find((sp) => sp.id === selectedSpannedId) ?? null,
    [activeBook, selectedSpannedId]
  );

  if (!activeBook) return null;

  const isCoverView = activeSpreadIndex === -1;
  const format = BLURB_FORMATS[activeBook.formatId];
  const theme = BOOK_THEMES[activeBook.themeId];
  const pageNumber = activePage
    ? activeBook.pages.findIndex((p) => p.id === activePage.id) + 1
    : null;

  const templatesForPage = activePage
    ? getTemplatesForSection(activePage.section).filter((tpl) => {
        if (photoCountFilter !== 'all' && tpl.photoCount !== Number(photoCountFilter)) {
          return false;
        }
        if (captionFilter === 'with' && !tpl.hasCaptions) return false;
        if (captionFilter === 'without' && tpl.hasCaptions) return false;
        return true;
      })
    : [];

  const handleImportCustomFont = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    try {
      const buffer = await file.arrayBuffer();
      const face = new FontFace(cleanName, buffer);
      await face.load();
      document.fonts.add(face);
    } catch {
      // Even if browser FontFace parsing fails on mock file, register name gracefully
    }
    addCustomFont(cleanName);
    if (activePage && selectedElement?.type === 'text') {
      updateElement(activePage.id, selectedElement.id, (el) =>
        el.type === 'text' ? { ...el, fontFamily: cleanName } : el
      );
    }
  };

  const renderTemplateMiniPreview = (tpl: PageTemplate) => {
    const previewEls = tpl.buildElements(format.trimWidthIn, format.trimHeightIn, theme);
    return (
      <div
        className="w-full bg-stone-50 border border-stone-200 rounded-[3px] relative overflow-hidden"
        style={{ aspectRatio: `${format.trimWidthIn} / ${format.trimHeightIn}` }}
      >
        {previewEls.map((el, i) => (
          <div
            key={i}
            style={{
              left: `${(el.rect.x / format.trimWidthIn) * 100}%`,
              top: `${(el.rect.y / format.trimHeightIn) * 100}%`,
              width: `${(el.rect.width / format.trimWidthIn) * 100}%`,
              height: `${(el.rect.height / format.trimHeightIn) * 100}%`,
            }}
            className={`absolute ${
              el.type === 'photo'
                ? 'bg-stone-300/90 border border-stone-400/50 rounded-[1px]'
                : 'bg-amber-700/25 rounded-[1px]'
            }`}
          />
        ))}
      </div>
    );
  };

  const renderDpiMeter = (
    photoId: string | null,
    rect: { width: number; height: number },
    zoom: number,
    rotation: RotationDegrees
  ) => {
    const asset = photoId ? activeBook.photos.find((p) => p.id === photoId) : null;
    const measure = computeEffectiveDpi(asset, rect, zoom, rotation);
    const barPercent = Math.min(100, Math.round((measure.dpi / 360) * 100));

    return (
      <div className="p-3 rounded-lg bg-stone-50 border border-stone-200 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-stone-700">Print Quality (DPI)</span>
          <span
            className={`inline-flex items-center gap-1 font-semibold font-mono-tabular ${
              measure.rating === 'great'
                ? 'text-emerald-700'
                : measure.rating === 'fair'
                ? 'text-amber-700'
                : measure.rating === 'low'
                ? 'text-red-700'
                : 'text-stone-500'
            }`}
          >
            {measure.rating === 'great' && <CheckCircle2 className="w-3.5 h-3.5" />}
            {measure.rating === 'fair' && <Info className="w-3.5 h-3.5" />}
            {measure.rating === 'low' && <AlertTriangle className="w-3.5 h-3.5" />}
            {measure.dpi > 0 ? `${measure.dpi} DPI · ${measure.label}` : 'Empty Frame'}
          </span>
        </div>

        <div className="h-2 w-full rounded-full bg-stone-200 overflow-hidden">
          <div
            className={`h-full transition-all duration-150 ${
              measure.rating === 'great'
                ? 'bg-emerald-600'
                : measure.rating === 'fair'
                ? 'bg-amber-500'
                : measure.rating === 'low'
                ? 'bg-red-600'
                : 'bg-stone-300'
            }`}
            style={{ width: `${measure.dpi > 0 ? Math.max(8, barPercent) : 0}%` }}
          />
        </div>

        <p className="text-[11px] text-stone-500 leading-snug">
          {measure.rating === 'great'
            ? '300+ DPI — Crisp museum-grade print sharpness.'
            : measure.rating === 'fair'
            ? '200–299 DPI — Acceptable print detail for most viewing distances.'
            : measure.rating === 'low'
            ? 'Below 200 DPI — Shrink frame or reduce crop zoom for sharper output.'
            : 'Drag a photo from the left tray to measure print resolution.'}
        </p>
      </div>
    );
  };

  return (
    <aside
      aria-label="Inspector Panel"
      className="w-80 shrink-0 bg-white border-l border-stone-200 flex flex-col h-full"
    >
      {/* Hidden Custom Font Importer */}
      <input
        ref={fontFileRef}
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        className="hidden"
        onChange={handleImportCustomFont}
      />

      {/* Context-Aware Tab Bar */}
      <div
        role="tablist"
        aria-label="Inspector tabs"
        className="grid grid-cols-3 border-b border-stone-200 bg-stone-50/70 p-1.5 gap-1 shrink-0"
      >
        {(
          [
            { id: 'page', label: 'Page & Layout', icon: LayoutGrid },
            { id: 'element', label: 'Element', icon: Sliders },
            { id: 'theme', label: 'Theme', icon: Palette },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = inspectorTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setInspectorTab(tab.id)}
              className={`inline-flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-white text-stone-900 shadow-xs border border-stone-200/80'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-5">
        {/* === PAGE & LAYOUT TAB === */}
        {inspectorTab === 'page' && (
          <>
            {isCoverView ? (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-stone-900">Cover Designer</h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {COVER_TYPE_LABELS[activeBook.coverType].label} · Drag photos onto Front or Back panels.
                  </p>
                </div>

                <div>
                  <label htmlFor="cover-spine-input" className="block text-xs font-semibold text-stone-700 mb-1">
                    Spine Text
                  </label>
                  <input
                    id="cover-spine-input"
                    type="text"
                    value={activeBook.cover.spineText}
                    onChange={(e) => updateCover({ spineText: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                  />
                </div>

                <div>
                  <label htmlFor="cover-front-photo" className="block text-xs font-semibold text-stone-700 mb-1">
                    Front Cover Photo
                  </label>
                  <select
                    id="cover-front-photo"
                    value={activeBook.cover.frontPhotoId ?? ''}
                    onChange={(e) => updateCover({ frontPhotoId: e.target.value || null })}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 bg-white"
                  >
                    <option value="">None (Solid Linen / Theme Color)</option>
                    {activeBook.photos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.filename}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cover-bg-color" className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Cover Wrap Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="cover-bg-color"
                      type="color"
                      value={activeBook.cover.backgroundColor || theme.coverBg}
                      onChange={(e) => updateCover({ backgroundColor: e.target.value })}
                      className="w-8 h-8 rounded border border-stone-300 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => updateCover({ backgroundColor: undefined, textColor: undefined })}
                      className="text-xs text-amber-800 hover:underline cursor-pointer"
                    >
                      Reset to Theme Default
                    </button>
                  </div>
                </div>
              </div>
            ) : activePage ? (
              <>
                {/* Section Type */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-stone-900">
                      Page {pageNumber} Settings
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => togglePageLock(activePage.id)}
                        title={activePage.locked ? 'Unlock this page' : 'Lock all elements on this page'}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                          activePage.locked
                            ? 'bg-amber-100 border-amber-400 text-amber-900'
                            : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                        }`}
                      >
                        {activePage.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        {activePage.locked ? 'Locked' : 'Lock'}
                      </button>
                      <span className="text-[11px] font-mono-tabular text-stone-500">
                        {pageNumber && pageNumber % 2 === 0 ? 'Left' : 'Right'}
                      </span>
                    </div>
                  </div>

                  {/* Quick Page & Spread Actions */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => duplicatePage(activePage.id)}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-medium text-stone-700 cursor-pointer"
                      title="Duplicate this single page"
                    >
                      <Copy className="w-3 h-3 text-amber-700" />
                      Dup. Page
                    </button>
                    <button
                      type="button"
                      onClick={() => addSpread(activePage.id)}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-medium text-stone-700 cursor-pointer"
                      title="Insert a new 2-page photo spread after this page"
                    >
                      <BookOpen className="w-3 h-3 text-amber-700" />
                      + Spread
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const spreads = buildSpreads(activeBook.pages);
                        const sp = spreads.find((s) => s.index === activeSpreadIndex);
                        if (sp) duplicateSpread(sp.leftPage?.id ?? null, sp.rightPage?.id ?? null);
                      }}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-medium text-stone-700 cursor-pointer"
                      title="Duplicate the current 2-page spread"
                    >
                      <Copy className="w-3 h-3 text-amber-700" />
                      Dup. Spread
                    </button>
                  </div>

                  {/* Scope Bar for Templates & Backgrounds */}
                  <div className="p-2 rounded-lg bg-amber-50/60 border border-amber-200/80 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-amber-900">
                      <span>Apply Layout &amp; Background To</span>
                      <span className="font-mono-tabular">
                        {applyScope === 'page'
                          ? '1 page'
                          : applyScope === 'section'
                          ? `${activeBook.pages.filter((p) => p.section === activePage.section).length} pages`
                          : `${activeBook.pages.length} pages`}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'page', label: 'This Page' },
                          { id: 'section', label: 'Section' },
                          { id: 'book', label: 'Entire Book' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setApplyScope(opt.id)}
                          className={`py-1 px-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                            applyScope === opt.id
                              ? 'bg-amber-800 text-white shadow-xs'
                              : 'bg-white text-stone-700 border border-stone-200 hover:border-amber-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="inspector-section-type"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Section Type
                    </label>
                    <select
                      id="inspector-section-type"
                      value={activePage.section}
                      onChange={(e) =>
                        updatePageSection(
                          activePage.id,
                          e.target.value as Exclude<SectionType, 'cover'>
                        )
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                    >
                      {SECTION_OPTIONS.map((sec) => (
                        <option key={sec} value={sec}>
                          {SECTION_LABELS[sec]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Subsection Live Title Input */}
                  {activePage.section === 'subsection' && (
                    <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                      <label
                        htmlFor="inspector-subsection-title"
                        className="block text-xs font-semibold text-amber-950"
                      >
                        Subsection Title (syncs Table of Contents)
                      </label>
                      <input
                        id="inspector-subsection-title"
                        type="text"
                        value={activePage.subsectionTitle ?? ''}
                        onChange={(e) =>
                          updateSubsectionTitle(activePage.id, e.target.value)
                        }
                        placeholder="e.g. I. Morning Along the Headlands"
                        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-amber-300 bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                      />
                    </div>
                  )}

                  {/* TOC Auto-Update Toggle */}
                  {activePage.section === 'toc' && (
                    <div className="p-3 rounded-lg bg-stone-50 border border-stone-200 space-y-2">
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <div>
                          <span className="text-xs font-semibold text-stone-800 block">
                            Auto-Update from Subsections
                          </span>
                          <span className="text-[11px] text-stone-500">
                            Keeps titles and page numbers synced live
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={activePage.tocAutoUpdate !== false}
                          onChange={(e) => setTocAutoUpdate(activePage.id, e.target.checked)}
                          className="w-4 h-4 accent-amber-700 cursor-pointer"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Page Templates */}
                <div className="pt-4 border-t border-stone-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-stone-800">Page Templates</h4>
                    <span className="text-[11px] text-stone-500">Keeps placed photos</span>
                  </div>

                  {/* Photo Count Filter */}
                  {(activePage.section === 'body' || activePage.section === 'misc') && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-6 gap-1 p-0.5 bg-stone-100 rounded-md">
                        {(['all', '1', '2', '3', '4', '0'] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setPhotoCountFilter(cnt)}
                            className={`py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                              photoCountFilter === cnt
                                ? 'bg-white text-stone-900 shadow-xs'
                                : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            {cnt === 'all' ? 'All' : cnt === '0' ? 'Blank' : cnt}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-1 p-0.5 bg-stone-100 rounded-md">
                        {(
                          [
                            { id: 'all', label: 'Any Caption' },
                            { id: 'with', label: 'With Captions' },
                            { id: 'without', label: 'No Captions' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setCaptionFilter(opt.id)}
                            className={`py-1 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                              captionFilter === opt.id
                                ? 'bg-white text-stone-900 shadow-xs'
                                : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    {templatesForPage.map((tpl) => {
                      const active = activePage.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          aria-label={tpl.name}
                          onClick={() => applyTemplateToPage(activePage.id, tpl.id, applyScope)}
                          className={`p-2 rounded-lg border text-left transition-all cursor-pointer space-y-1.5 ${
                            active
                              ? 'border-amber-600 bg-amber-50/70 ring-1 ring-amber-600'
                              : 'border-stone-200 hover:border-stone-300 bg-white'
                          }`}
                        >
                          {renderTemplateMiniPreview(tpl)}
                          <span className="block text-[11px] font-medium text-stone-800 leading-tight truncate">
                            {tpl.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Save Current Page as My Layout */}
                  <button
                    type="button"
                    onClick={() => {
                      const count = activePage.elements.filter((e) => e.type === 'photo').length;
                      const label = `My Layout #${activeBook.customLayouts.length + 1} (${count}p)`;
                      saveCurrentPageAsCustomLayout(activePage.id, label);
                      setSavedToast(`Saved "${label}"`);
                      setTimeout(() => setSavedToast(null), 2500);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-medium text-stone-800 transition-colors cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5 text-amber-700" />
                    Save Current Page as "My Layout"
                  </button>

                  {savedToast && (
                    <p role="status" className="text-[11px] text-emerald-700 font-medium text-center">
                      {savedToast}
                    </p>
                  )}

                  {activeBook.customLayouts.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-semibold text-stone-600">My Saved Layouts</p>
                      <div className="space-y-1.5">
                        {activeBook.customLayouts.map((layout) => (
                          <button
                            key={layout.id}
                            type="button"
                            onClick={() => applyCustomLayoutToPage(activePage.id, layout.id)}
                            className="w-full text-left px-3 py-2 rounded-lg border border-stone-200 hover:border-amber-500 bg-stone-50 hover:bg-amber-50/50 text-xs font-medium text-stone-800 transition-colors cursor-pointer"
                          >
                            {layout.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Page Background Selector */}
                <div className="pt-4 border-t border-stone-200 space-y-3">
                  <h4 className="text-xs font-semibold text-stone-800">Page Background</h4>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'theme-default', label: 'Theme Default' },
                        { id: 'solid', label: 'Solid Color' },
                        { id: 'texture', label: 'Subtle Texture' },
                        { id: 'photo', label: 'Full-Bleed Photo' },
                      ] as Array<{ id: BackgroundMode; label: string }>
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          updatePageBackground(
                            activePage.id,
                            {
                              mode: mode.id,
                              color: activePage.background.color || theme.pageBg,
                              texture: activePage.background.texture || 'linen',
                              photoId:
                                mode.id === 'photo'
                                  ? activePage.background.photoId || activeBook.photos[0]?.id || null
                                  : activePage.background.photoId,
                              photoOpacity: activePage.background.photoOpacity ?? 0.25,
                            },
                            applyScope
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                          activePage.background.mode === mode.id
                            ? 'border-amber-600 bg-amber-50 text-amber-950'
                            : 'border-stone-200 text-stone-700 hover:border-stone-300'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  {(activePage.background.mode === 'solid' ||
                    activePage.background.mode === 'texture') && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        {SOLID_BG_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`Set background color ${hex}`}
                            onClick={() => updatePageBackground(activePage.id, { color: hex }, applyScope)}
                            style={{ backgroundColor: hex }}
                            className={`w-6 h-6 rounded-full border cursor-pointer ${
                              activePage.background.color === hex
                                ? 'border-amber-600 ring-2 ring-amber-600/30'
                                : 'border-stone-300'
                            }`}
                          />
                        ))}
                        <input
                          type="color"
                          aria-label="Custom background color"
                          value={activePage.background.color || theme.pageBg}
                          onChange={(e) =>
                            updatePageBackground(activePage.id, { color: e.target.value }, applyScope)
                          }
                          className="w-6 h-6 rounded cursor-pointer border border-stone-300"
                        />
                      </div>

                      {activePage.background.mode === 'texture' && (
                        <div className="flex items-center gap-2">
                          {(['linen', 'cotton'] as const).map((tex) => (
                            <button
                              key={tex}
                              type="button"
                              onClick={() => updatePageBackground(activePage.id, { texture: tex }, applyScope)}
                              className={`px-2.5 py-1 rounded text-xs capitalize border cursor-pointer ${
                                (activePage.background.texture ?? 'linen') === tex
                                  ? 'border-amber-600 bg-amber-50 text-amber-950'
                                  : 'border-stone-200 text-stone-600'
                              }`}
                            >
                              {tex} Paper
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {activePage.background.mode === 'photo' && (
                    <div className="space-y-2.5 p-3 rounded-lg bg-stone-50 border border-stone-200">
                      <select
                        aria-label="Background photo"
                        value={activePage.background.photoId ?? ''}
                        onChange={(e) =>
                          updatePageBackground(activePage.id, { photoId: e.target.value || null })
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded border border-stone-300 bg-white"
                      >
                        <option value="">Choose a photograph…</option>
                        {activeBook.photos.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.filename}
                          </option>
                        ))}
                      </select>

                      <div>
                        <div className="flex justify-between text-[11px] text-stone-600 mb-1">
                          <span>Background Opacity</span>
                          <span className="font-mono-tabular">
                            {Math.round((activePage.background.photoOpacity ?? 0.25) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={activePage.background.photoOpacity ?? 0.25}
                          onChange={(e) =>
                            updatePageBackground(activePage.id, {
                              photoOpacity: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-700"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Page Numbers & Running Strips */}
                <div className="pt-4 border-t border-stone-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-stone-800">
                      Page Numbers &amp; Margins
                    </h4>
                  </div>

                  {onOpenMarginElements && (
                    <button
                      type="button"
                      onClick={() => onOpenMarginElements(activePage.id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-950 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                      Configure 7-Slot Margins &amp; Flourishes…
                    </button>
                  )}

                  <label className="flex items-center justify-between text-xs text-stone-700 cursor-pointer">
                    <span>Show Page Number</span>
                    <input
                      type="checkbox"
                      checked={activePage.pageNumber.visible}
                      onChange={(e) =>
                        updatePageNumberSettings(activePage.id, { visible: e.target.checked })
                      }
                      className="w-4 h-4 accent-amber-700 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between text-xs text-stone-700 cursor-pointer">
                    <span>Pin Page Number Above Photos</span>
                    <input
                      type="checkbox"
                      checked={activePage.pageNumber.pinOnTop}
                      onChange={(e) =>
                        updatePageNumberSettings(activePage.id, { pinOnTop: e.target.checked })
                      }
                      className="w-4 h-4 accent-amber-700 cursor-pointer"
                    />
                  </label>

                  {/* Header / Footer / Sider */}
                  {(
                    [
                      { key: 'header', label: 'Header Strip', enabled: activePage.strips.headerEnabled, text: activePage.strips.headerText },
                      { key: 'footer', label: 'Footer Strip', enabled: activePage.strips.footerEnabled, text: activePage.strips.footerText },
                      { key: 'sider', label: 'Sider Strip (Outer Edge)', enabled: activePage.strips.siderEnabled, text: activePage.strips.siderText },
                    ] as const
                  ).map((strip) => (
                    <div key={strip.key} className="space-y-1.5">
                      <label className="flex items-center justify-between text-xs text-stone-700 cursor-pointer">
                        <span>{strip.label}</span>
                        <input
                          type="checkbox"
                          checked={strip.enabled}
                          onChange={(e) =>
                            updatePageStrips(activePage.id, {
                              [`${strip.key}Enabled`]: e.target.checked,
                            })
                          }
                          className="w-4 h-4 accent-amber-700 cursor-pointer"
                        />
                      </label>
                      {strip.enabled && (
                        <input
                          type="text"
                          value={strip.text}
                          placeholder={`Custom ${strip.key} text…`}
                          onChange={(e) =>
                            updatePageStrips(activePage.id, {
                              [`${strip.key}Text`]: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded-md border border-stone-300 bg-white"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-stone-500">Select a page to edit its layout and background.</p>
            )}
          </>
        )}

        {/* === ELEMENT TAB === */}
        {inspectorTab === 'element' && (
          <>
            {selectedSpanned ? (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-stone-900">
                    Spanned 2-Page Photo
                  </h3>
                  <p className="text-xs text-stone-500 font-mono-tabular mt-0.5">
                    {selectedSpanned.rect.width.toFixed(2)}" × {selectedSpanned.rect.height.toFixed(2)}" across spread
                  </p>
                </div>

                {renderDpiMeter(
                  selectedSpanned.photoId,
                  selectedSpanned.rect,
                  selectedSpanned.zoom,
                  selectedSpanned.rotation
                )}

                <div>
                  <div className="flex justify-between text-xs text-stone-700 mb-1">
                    <span className="font-medium">Zoom / Crop</span>
                    <span className="font-mono-tabular">{selectedSpanned.zoom.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Spanned photo zoom"
                    min={1}
                    max={3}
                    step={0.05}
                    value={selectedSpanned.zoom}
                    onChange={(e) =>
                      updateSpanned(selectedSpanned.id, { zoom: Number(e.target.value) })
                    }
                    className="w-full accent-amber-700"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateSpanned(selectedSpanned.id, {
                        rotation: (((selectedSpanned.rotation + 90) % 360) as RotationDegrees),
                      })
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Rotate 90°
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSpanned(selectedSpanned.id)}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ) : activePage && selectedElement?.type === 'photo' ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-stone-900">Photo Box</h3>
                    <p className="text-xs text-stone-500 font-mono-tabular mt-0.5">
                      {selectedElement.rect.width.toFixed(2)}" × {selectedElement.rect.height.toFixed(2)}" · X {selectedElement.rect.x.toFixed(2)}", Y {selectedElement.rect.y.toFixed(2)}"
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleElementLock(activePage.id, selectedElement.id)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer shrink-0 ${
                      selectedElement.locked
                        ? 'bg-amber-100 border-amber-400 text-amber-900'
                        : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    {selectedElement.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    {selectedElement.locked ? 'Locked' : 'Lock'}
                  </button>
                </div>

                {/* Live Print Quality DPI Meter */}
                {renderDpiMeter(
                  selectedElement.photoId,
                  selectedElement.rect,
                  selectedElement.zoom,
                  selectedElement.rotation
                )}

                {/* Zoom / Crop Slider */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-stone-700">
                    <label htmlFor="photo-zoom-slider" className="font-medium">
                      Zoom / Crop
                    </label>
                    <span className="font-mono-tabular">{selectedElement.zoom.toFixed(2)}×</span>
                  </div>
                  <input
                    id="photo-zoom-slider"
                    type="range"
                    min={1}
                    max={3}
                    step={0.05}
                    value={selectedElement.zoom}
                    onChange={(e) =>
                      updateElement(activePage.id, selectedElement.id, (el) =>
                        el.type === 'photo' ? { ...el, zoom: Number(e.target.value) } : el
                      )
                    }
                    className="w-full accent-amber-700"
                  />
                  <div className="flex justify-between text-[11px] text-stone-400">
                    <span>Drag image on canvas to pan</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateElement(activePage.id, selectedElement.id, (el) =>
                          el.type === 'photo' ? { ...el, zoom: 1, panX: 0, panY: 0 } : el
                        )
                      }
                      className="text-amber-800 hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                {/* Rotate 90° */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateElement(activePage.id, selectedElement.id, (el) =>
                        el.type === 'photo'
                          ? { ...el, rotation: (((el.rotation + 90) % 360) as RotationDegrees) }
                          : el
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-amber-700" />
                    Rotate 90° ({selectedElement.rotation}°)
                  </button>
                </div>

                {/* Border Width & Color */}
                <div className="pt-3 border-t border-stone-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="photo-border-width" className="font-medium text-stone-700">
                      Frame Border
                    </label>
                    <span className="font-mono-tabular text-stone-500">
                      {selectedElement.borderWidthIn === 0
                        ? 'None'
                        : `${selectedElement.borderWidthIn.toFixed(2)}"`}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      id="photo-border-width"
                      type="range"
                      min={0}
                      max={0.2}
                      step={0.02}
                      value={selectedElement.borderWidthIn}
                      onChange={(e) =>
                        updateElement(activePage.id, selectedElement.id, (el) =>
                          el.type === 'photo'
                            ? { ...el, borderWidthIn: Number(e.target.value) }
                            : el
                        )
                      }
                      className="flex-1 accent-amber-700"
                    />
                    <input
                      type="color"
                      aria-label="Photo border color"
                      value={selectedElement.borderColor}
                      onChange={(e) =>
                        updateElement(activePage.id, selectedElement.id, (el) =>
                          el.type === 'photo' ? { ...el, borderColor: e.target.value } : el
                        )
                      }
                      className="w-7 h-7 rounded border border-stone-300 cursor-pointer shrink-0"
                    />
                  </div>

                  {/* Corner Radius */}
                  <div className="pt-1 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="photo-corner-radius" className="font-medium text-stone-700">
                        Corner Radius
                      </label>
                      <span className="font-mono-tabular text-stone-500">
                        {(selectedElement.cornerRadiusIn ?? 0) === 0
                          ? 'Sharp'
                          : `${(selectedElement.cornerRadiusIn ?? 0).toFixed(2)}"`}
                      </span>
                    </div>
                    <input
                      id="photo-corner-radius"
                      type="range"
                      min={0}
                      max={0.4}
                      step={0.02}
                      value={selectedElement.cornerRadiusIn ?? 0}
                      onChange={(e) =>
                        updateElement(activePage.id, selectedElement.id, (el) =>
                          el.type === 'photo'
                            ? { ...el, cornerRadiusIn: Number(e.target.value) }
                            : el
                        )
                      }
                      className="w-full accent-amber-700"
                    />
                  </div>
                </div>

                {/* Linked Caption Controls */}
                {selectedElement.linkedCaptionId && (
                  <div className="pt-3 border-t border-stone-200 space-y-2">
                    <p className="text-xs font-semibold text-stone-800">Linked Caption</p>
                    <button
                      type="button"
                      onClick={() => unlinkCaptionFromPhoto(activePage.id, selectedElement.id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-medium text-stone-800 cursor-pointer"
                    >
                      <Unlink className="w-3.5 h-3.5 text-amber-700" />
                      Unlink Caption
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteElement(activePage.id, selectedElement.id, true)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Photo &amp; Caption
                    </button>
                  </div>
                )}

                {/* Delete Photo Box */}
                <div className="pt-3 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={() => deleteElement(activePage.id, selectedElement.id, false)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 hover:border-red-300 hover:bg-red-50 hover:text-red-700 text-xs font-medium text-stone-700 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Photo Box
                  </button>
                </div>
              </div>
            ) : activePage && selectedElement?.type === 'text' ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-stone-900">Text Box</h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Edit on the canvas or in the box below.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleElementLock(activePage.id, selectedElement.id)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer shrink-0 ${
                      selectedElement.locked
                        ? 'bg-amber-100 border-amber-400 text-amber-900'
                        : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    {selectedElement.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    {selectedElement.locked ? 'Locked' : 'Lock'}
                  </button>
                </div>

                {/* Dual Sidebar Text Editor (Synced Live with Canvas) */}
                <div className="space-y-1">
                  <label htmlFor="sidebar-text-editor" className="block text-xs font-semibold text-stone-700">
                    Text Content
                  </label>
                  <textarea
                    id="sidebar-text-editor"
                    rows={4}
                    spellCheck={true}
                    disabled={isTextContentLocked(activeBook.locks, activePage, selectedElement)}
                    value={selectedElement.content}
                    onChange={(e) =>
                      updateElement(activePage.id, selectedElement.id, (el) =>
                        el.type === 'text' ? { ...el, content: e.target.value } : el
                      )
                    }
                    placeholder="Type caption or story…"
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-600/30 disabled:bg-stone-100 disabled:text-stone-400 resize-y"
                  />
                </div>

                {/* Font Family + Import Custom Font */}
                <div className="space-y-2">
                  <label htmlFor="text-font-family" className="block text-xs font-semibold text-stone-700">
                    Font Family
                  </label>
                  <select
                    id="text-font-family"
                    value={selectedElement.fontFamily}
                    onChange={(e) =>
                      updateElement(activePage.id, selectedElement.id, (el) =>
                        el.type === 'text' ? { ...el, fontFamily: e.target.value } : el
                      )
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 bg-white"
                  >
                    {CURATED_FONTS.map((f) => (
                      <option key={f.name} value={f.name}>
                        {f.name} ({f.category})
                      </option>
                    ))}
                    {activeBook.customFonts.map((cf) => (
                      <option key={cf} value={cf}>
                        {cf} (Custom Font)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => fontFileRef.current?.click()}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-medium text-stone-700 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-amber-700" />
                    Import Custom Font (.ttf / .otf / .woff2)
                  </button>
                </div>

                {/* Font Size */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-stone-700">
                    <label htmlFor="text-font-size" className="font-medium">
                      Font Size
                    </label>
                    <span className="font-mono-tabular">{selectedElement.fontSizePt} pt</span>
                  </div>
                  <input
                    id="text-font-size"
                    type="range"
                    min={7}
                    max={48}
                    step={0.5}
                    value={selectedElement.fontSizePt}
                    onChange={(e) =>
                      updateElement(activePage.id, selectedElement.id, (el) =>
                        el.type === 'text' ? { ...el, fontSizePt: Number(e.target.value) } : el
                      )
                    }
                    className="w-full accent-amber-700"
                  />
                </div>

                {/* Style & Alignment */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
                    <button
                      type="button"
                      aria-label="Bold"
                      aria-pressed={selectedElement.bold}
                      onClick={() =>
                        updateElement(activePage.id, selectedElement.id, (el) =>
                          el.type === 'text' ? { ...el, bold: !el.bold } : el
                        )
                      }
                      className={`flex-1 py-1.5 rounded-md flex items-center justify-center cursor-pointer ${
                        selectedElement.bold ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                      }`}
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Italic"
                      aria-pressed={selectedElement.italic}
                      onClick={() =>
                        updateElement(activePage.id, selectedElement.id, (el) =>
                          el.type === 'text' ? { ...el, italic: !el.italic } : el
                        )
                      }
                      className={`flex-1 py-1.5 rounded-md flex items-center justify-center cursor-pointer ${
                        selectedElement.italic ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                      }`}
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Underline"
                      aria-pressed={selectedElement.underline}
                      onClick={() =>
                        updateElement(activePage.id, selectedElement.id, (el) =>
                          el.type === 'text' ? { ...el, underline: !el.underline } : el
                        )
                      }
                      className={`flex-1 py-1.5 rounded-md flex items-center justify-center cursor-pointer ${
                        selectedElement.underline ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                      }`}
                    >
                      <Underline className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
                    {(
                      [
                        { id: 'left', icon: AlignLeft, label: 'Align left' },
                        { id: 'center', icon: AlignCenter, label: 'Align center' },
                        { id: 'right', icon: AlignRight, label: 'Align right' },
                      ] as Array<{ id: TextAlign; icon: React.ComponentType<{ className?: string }>; label: string }>
                    ).map((a) => {
                      const Icon = a.icon;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          aria-label={a.label}
                          aria-pressed={selectedElement.align === a.id}
                          onClick={() =>
                            updateElement(activePage.id, selectedElement.id, (el) =>
                              el.type === 'text' ? { ...el, align: a.id } : el
                            )
                          }
                          className={`flex-1 py-1.5 rounded-md flex items-center justify-center cursor-pointer ${
                            selectedElement.align === a.id
                              ? 'bg-white text-stone-900 shadow-xs'
                              : 'text-stone-600'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Text Color */}
                <div className="flex items-center justify-between pt-1">
                  <label htmlFor="text-color-picker" className="text-xs font-medium text-stone-700">
                    Text Color
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono-tabular text-stone-500">
                      {selectedElement.color}
                    </span>
                    <input
                      id="text-color-picker"
                      type="color"
                      value={selectedElement.color}
                      onChange={(e) =>
                        updateElement(activePage.id, selectedElement.id, (el) =>
                          el.type === 'text' ? { ...el, color: e.target.value } : el
                        )
                      }
                      className="w-7 h-7 rounded border border-stone-300 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Text Box Background & Border */}
                <div className="pt-3 border-t border-stone-200 space-y-3">
                  <h4 className="text-xs font-semibold text-stone-800">Box Fill &amp; Border</h4>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-700">Background Fill</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-stone-500">
                          {Math.round((selectedElement.backgroundOpacity ?? 0) * 100)}%
                        </span>
                        <input
                          type="color"
                          aria-label="Text box background color"
                          value={selectedElement.backgroundColor ?? '#FFFFFF'}
                          onChange={(e) =>
                            updateElement(activePage.id, selectedElement.id, (el) =>
                              el.type === 'text'
                                ? {
                                    ...el,
                                    backgroundColor: e.target.value,
                                    backgroundOpacity:
                                      (el.backgroundOpacity ?? 0) === 0 ? 0.85 : el.backgroundOpacity,
                                  }
                                : el
                            )
                          }
                          className="w-6 h-6 rounded border border-stone-300 cursor-pointer"
                        />
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label="Text box background opacity"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedElement.backgroundOpacity ?? 0}
                      onChange={(e) =>
                        updateElement(activePage.id, selectedElement.id, (el) =>
                          el.type === 'text'
                            ? {
                                ...el,
                                backgroundColor: el.backgroundColor ?? '#FFFFFF',
                                backgroundOpacity: Number(e.target.value),
                              }
                            : el
                        )
                      }
                      className="w-full accent-amber-700"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-700">Box Border</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-stone-500">
                          {(selectedElement.borderWidthIn ?? 0) === 0
                            ? 'None'
                            : `${(selectedElement.borderWidthIn ?? 0).toFixed(2)}"`}
                        </span>
                        <input
                          type="color"
                          aria-label="Text box border color"
                          value={selectedElement.borderColor ?? theme.borderDefault}
                          onChange={(e) =>
                            updateElement(activePage.id, selectedElement.id, (el) =>
                              el.type === 'text' ? { ...el, borderColor: e.target.value } : el
                            )
                          }
                          className="w-6 h-6 rounded border border-stone-300 cursor-pointer"
                        />
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label="Text box border width"
                      min={0}
                      max={0.12}
                      step={0.01}
                      value={selectedElement.borderWidthIn ?? 0}
                      onChange={(e) =>
                        updateElement(activePage.id, selectedElement.id, (el) =>
                          el.type === 'text'
                            ? {
                                ...el,
                                borderWidthIn: Number(e.target.value),
                                borderColor: el.borderColor ?? theme.borderDefault,
                              }
                            : el
                        )
                      }
                      className="w-full accent-amber-700"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-700">Inner Padding</span>
                      <span className="font-mono-tabular text-stone-500">
                        {(selectedElement.paddingIn ?? 0.04).toFixed(2)}"
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Text box padding"
                      min={0}
                      max={0.25}
                      step={0.02}
                      value={selectedElement.paddingIn ?? 0.04}
                      onChange={(e) =>
                        updateElement(activePage.id, selectedElement.id, (el) =>
                          el.type === 'text' ? { ...el, paddingIn: Number(e.target.value) } : el
                        )
                      }
                      className="w-full accent-amber-700"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={() => deleteElement(activePage.id, selectedElement.id, false)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Text Box
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-12 px-4 text-center space-y-2">
                <ImageIcon className="w-8 h-8 text-stone-300 mx-auto" />
                <p className="text-sm font-medium text-stone-700">No element selected</p>
                <p className="text-xs text-stone-500 leading-relaxed">
                  Click any photo box, spanned spread image, or text box on the canvas to adjust crop, DPI, borders, or typography.
                </p>
              </div>
            )}
          </>
        )}

        {/* === THEME TAB === */}
        {inspectorTab === 'theme' && (
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-stone-900">Book Modern Theme</h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Updates paper tone, typography pairings, and cover accents across the entire book.
              </p>
            </div>

            <div className="space-y-2.5">
              {THEME_OPTIONS.map((id) => {
                const t = BOOK_THEMES[id];
                const active = activeBook.themeId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => switchTheme(id)}
                    className={`w-full text-left rounded-xl border overflow-hidden transition-all cursor-pointer ${
                      active
                        ? 'border-amber-600 ring-1 ring-amber-600'
                        : 'border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <div
                      className="px-3.5 py-3 flex items-center justify-between"
                      style={{ backgroundColor: t.pageBg, color: t.textPrimary }}
                    >
                      <div>
                        <p className="text-sm font-semibold" style={{ fontFamily: t.headingFont }}>
                          {t.name}
                        </p>
                        <p className="text-[11px] opacity-75" style={{ fontFamily: t.bodyFont }}>
                          {t.headingFont} + {t.bodyFont}
                        </p>
                      </div>
                      {active && (
                        <span className="w-5 h-5 rounded-full bg-amber-700 text-white flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="px-3.5 py-2 bg-white border-t border-stone-100 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-stone-500 truncate">{t.description}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        {[t.coverBg, t.pageBg, t.accent].map((hex, i) => (
                          <span
                            key={i}
                            className="w-3.5 h-3.5 rounded-full border border-stone-300"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
