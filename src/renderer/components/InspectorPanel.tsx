import React, { useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  FileText,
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
  ImageOff,
  Lock,
  Unlock,
  Sparkles,
  ChevronDown,
  ArrowLeftRight,
  Plus,
  Type,
  Wand2,
} from 'lucide-react';
import type {
  ApplyScope,
  BackgroundMode,
  PhotoBoxElement,
  PhotoShadowStyle,
  RectInches,
  RotationDegrees,
  SectionType,
  TemplateScope,
  TemplateStyleId,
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
import { getPageSide } from '../lib/pageMirroring';
import { resolvePageSectionContext } from '../lib/chapterSections';
import {
  filterTemplates,
  getAllTemplateStyles,
  instantiatePageTemplate,
  instantiateSpreadTemplate,
  type TemplateDefinition,
} from '../lib/templateRegistry';
import { BOOK_THEMES, CURATED_FONTS, getEffectiveBookTheme } from '../lib/themesAndTemplates';
import {
  COVER_MANUAL_TEMPLATES,
  createDefaultCoverStudioConfig,
  getCoverArchetypeById,
  resolveCoverStudioPalette,
} from '../lib/coverStudioEngine';
import { useBookStore } from '../store/bookStore';
import { ColorSwatchPicker } from './ColorSwatchPicker';

const SECTION_OPTIONS: Array<Exclude<SectionType, 'cover'>> = [
  'title-page',
  'copyright',
  'dedication',
  'foreword',
  'about-author',
  'toc',
  'subsection',
  'body',
  'colophon',
  'index',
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

interface ApplyToAllButtonProps {
  singular: string;
  plural: string;
  sectionName: string;
  allowSectionApply?: boolean;
  allowChapterTitlesApply?: boolean;
  selectedSpreadCount?: number;
  hideSinglePage?: boolean;
  onApply: (scope: ApplyScope) => void;
}

const ApplyToAllButton: React.FC<ApplyToAllButtonProps> = ({
  singular,
  plural,
  sectionName,
  allowSectionApply = true,
  allowChapterTitlesApply = false,
  selectedSpreadCount = 0,
  hideSinglePage = false,
  onApply,
}) => {
  const [open, setOpen] = useState(false);
  const [appliedLabel, setAppliedLabel] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const hasSelectedSpreads = selectedSpreadCount > 1;

  const toggleMenu = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const menuW = 264;
      const itemCount =
        (hasSelectedSpreads ? 1 : 0) +
        (hideSinglePage ? 0 : 1) +
        2 +
        (allowSectionApply ? 1 : 0) +
        (allowChapterTitlesApply ? 1 : 0);
      const menuH = itemCount * 32 + 16;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < menuH + 12
          ? Math.max(8, rect.top - menuH - 4)
          : Math.min(window.innerHeight - menuH - 8, rect.bottom + 4);
      const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, rect.left));
      setMenuPos({ top, left });
    }
    setOpen((v) => !v);
  };

  const handleChoose = (scope: ApplyScope, label: string) => {
    onApply(scope);
    setOpen(false);
    setAppliedLabel(label);
    setTimeout(() => setAppliedLabel(null), 1600);
  };

  return (
    <div className="relative pt-1">
      <button
        ref={btnRef}
        type="button"
        onClick={toggleMenu}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-stone-200 bg-stone-50 hover:bg-amber-50 hover:border-amber-300 text-[11px] font-medium text-stone-600 hover:text-amber-900 transition-colors cursor-pointer"
      >
        <span>{appliedLabel ? `✓ ${appliedLabel}` : 'Apply to all…'}</span>
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            role="menu"
            style={{ top: menuPos.top, left: menuPos.left, width: 264 }}
            className="fixed bg-white rounded-lg border border-stone-200 shadow-xl py-1 z-50"
          >
            {hasSelectedSpreads && (
              <button
                type="button"
                role="menuitem"
                data-testid="apply-scope-selected-spreads"
                onClick={() =>
                  handleChoose('selected-spreads', `${selectedSpreadCount} selected spreads`)
                }
                className="w-full text-left px-3 py-1.5 text-[11px] font-semibold text-amber-950 bg-amber-50/80 hover:bg-amber-100 border-b border-amber-200/80 cursor-pointer"
              >
                Apply to selected spreads ({selectedSpreadCount})
              </button>
            )}
            {!hideSinglePage && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleChoose('page', `This ${singular}`)}
                className="w-full text-left px-3 py-1.5 text-[11px] text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
              >
                Apply to just this {singular}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => handleChoose('spread', 'This spread')}
              className="w-full text-left px-3 py-1.5 text-[11px] text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
            >
              {plural === 'spreads'
                ? 'Apply to this spread'
                : `Apply to all ${plural} in this spread`}
            </button>
            {allowChapterTitlesApply && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleChoose('chapter-titles', 'All Chapter Title pages')}
                className="w-full text-left px-3 py-1.5 text-[11px] text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
              >
                {plural === 'pages'
                  ? 'Apply to all Chapter Title pages'
                  : `Apply to all ${plural} on Chapter Title pages`}
              </button>
            )}
            {allowSectionApply && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleChoose('section', sectionName)}
                className="w-full text-left px-3 py-1.5 text-[11px] text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
              >
                Apply to all {plural} in {sectionName}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => handleChoose('book', 'Entire book')}
              className="w-full text-left px-3 py-1.5 text-[11px] text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
            >
              Apply to all {plural} in the book
            </button>
          </div>
        </>
      )}
    </div>
  );
};

interface ScopedLockButtonProps {
  isLocked: boolean;
  labelLocked: string;
  labelUnlocked: string;
  singular: string;
  plural: string;
  sectionName: string;
  allowSectionApply?: boolean;
  allowChapterTitlesApply?: boolean;
  selectedSpreadCount?: number;
  onApplyLock: (nextLocked: boolean, scope: ApplyScope) => void;
}

const ScopedLockButton: React.FC<ScopedLockButtonProps> = ({
  isLocked,
  labelLocked,
  labelUnlocked,
  singular,
  plural,
  sectionName,
  allowSectionApply = true,
  allowChapterTitlesApply = false,
  selectedSpreadCount = 0,
  onApplyLock,
}) => {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const verb = isLocked ? 'Unlock' : 'Lock';
  const hasSelectedSpreads = selectedSpreadCount > 1;

  const toggleMenu = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const menuW = 260;
      const itemCount =
        (hasSelectedSpreads ? 1 : 0) +
        3 +
        (allowSectionApply ? 1 : 0) +
        (allowChapterTitlesApply ? 1 : 0);
      const menuH = itemCount * 32 + 36;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < menuH + 12
          ? Math.max(8, rect.top - menuH - 4)
          : Math.min(window.innerHeight - menuH - 8, rect.bottom + 4);
      const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, rect.right - menuW));
      setMenuPos({ top, left });
    }
    setOpen((v) => !v);
  };

  const handleChoose = (scope: ApplyScope) => {
    onApplyLock(!isLocked, scope);
    setOpen(false);
  };

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={toggleMenu}
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors shrink-0 ${
          isLocked
            ? 'bg-amber-100 border-amber-400 text-amber-900 hover:bg-amber-200/70'
            : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
        }`}
      >
        {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
        <span>{isLocked ? labelLocked : labelUnlocked}</span>
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            role="menu"
            style={{ top: menuPos.top, left: menuPos.left, width: 260 }}
            className="fixed bg-white rounded-lg border border-stone-200 shadow-xl py-1 z-50"
          >
            <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
              {verb} Scope
            </div>
            {hasSelectedSpreads && (
              <button
                type="button"
                role="menuitem"
                data-testid="lock-scope-selected-spreads"
                onClick={() => handleChoose('selected-spreads')}
                className="w-full text-left px-3 py-1.5 text-[11px] font-semibold text-amber-950 bg-amber-50/80 hover:bg-amber-100 border-b border-amber-200/80 cursor-pointer"
              >
                {verb} selected spreads ({selectedSpreadCount})
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => handleChoose('page')}
              className="w-full text-left px-3 py-1.5 text-[11px] text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
            >
              {verb} just this {singular}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleChoose('spread')}
              className="w-full text-left px-3 py-1.5 text-[11px] text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
            >
              {verb} all {plural} in this spread
            </button>
            {allowChapterTitlesApply && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleChoose('chapter-titles')}
                className="w-full text-left px-3 py-1.5 text-[11px] text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
              >
                {verb} all {plural} on Chapter Title pages
              </button>
            )}
            {allowSectionApply && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleChoose('section')}
                className="w-full text-left px-3 py-1.5 text-[11px] text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
              >
                {verb} all {plural} in {sectionName}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => handleChoose('book')}
              className="w-full text-left px-3 py-1.5 text-[11px] text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
            >
              {verb} all {plural} in the book
            </button>
          </div>
        </>
      )}
    </div>
  );
};

interface InspectorPanelProps {
  onOpenMarginElements?: (pageId: string) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({ onOpenMarginElements }) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const activeSpreadIndex = useBookStore((s) => s.activeSpreadIndex);
  const selectedSpreadIndices = useBookStore((s) => s.selectedSpreadIndices);
  const selectedSpreadCount = selectedSpreadIndices.length;
  const activePageId = useBookStore((s) => s.activePageId);
  const selectedElementId = useBookStore((s) => s.selectedElementId);
  const selectedSpannedId = useBookStore((s) => s.selectedSpannedId);
  const selectedCoverElementId = useBookStore((s) => s.selectedCoverElementId);
  const inspectorTab = useBookStore((s) => s.inspectorTab);

  const setInspectorTab = useBookStore((s) => s.setInspectorTab);
  const setCoverStudioOpen = useBookStore((s) => s.setCoverStudioOpen);
  const setCoverMode = useBookStore((s) => s.setCoverMode);
  const applyCoverManualTemplate = useBookStore((s) => s.applyCoverManualTemplate);
  const addCoverManualPhotoBox = useBookStore((s) => s.addCoverManualPhotoBox);
  const addCoverManualTextBox = useBookStore((s) => s.addCoverManualTextBox);
  const updateCoverManualElementStore = useBookStore((s) => s.updateCoverManualElement);
  const placePhotoInCoverManualBoxStore = useBookStore((s) => s.placePhotoInCoverManualBox);
  const deleteCoverManualElementStore = useBookStore((s) => s.deleteCoverManualElement);
  const addCoverStudioOverlayPhotoBox = useBookStore((s) => s.addCoverStudioOverlayPhotoBox);
  const addCoverStudioOverlayTextBox = useBookStore((s) => s.addCoverStudioOverlayTextBox);
  const updateCoverStudioOverlayElement = useBookStore((s) => s.updateCoverStudioOverlayElement);
  const placePhotoInCoverStudioOverlayBox = useBookStore((s) => s.placePhotoInCoverStudioOverlayBox);
  const deleteCoverStudioOverlayElement = useBookStore((s) => s.deleteCoverStudioOverlayElement);
  const convertCoverStudioToEditable = useBookStore((s) => s.convertCoverStudioToEditable);
  const updateCover = useBookStore((s) => s.updateCover);
  const updatePageSection = useBookStore((s) => s.updatePageSection);
  const updateSubsectionTitle = useBookStore((s) => s.updateSubsectionTitle);
  const updateSubsectionSubtitle = useBookStore((s) => s.updateSubsectionSubtitle);
  const setTocAutoUpdate = useBookStore((s) => s.setTocAutoUpdate);
  const setAutoMirrorTemplates = useBookStore((s) => s.setAutoMirrorTemplates);
  const applyTemplateToPage = useBookStore((s) => s.applyTemplateToPage);
  const applySpreadTemplate = useBookStore((s) => s.applySpreadTemplate);
  const applyCustomLayoutToPage = useBookStore((s) => s.applyCustomLayoutToPage);
  const updatePageBackground = useBookStore((s) => s.updatePageBackground);
  const updatePageNumberSettings = useBookStore((s) => s.updatePageNumberSettings);
  const updatePageStrips = useBookStore((s) => s.updatePageStrips);
  const applyMarginSlotsToScope = useBookStore((s) => s.applyMarginSlotsToScope);
  const applyElementStyleToScope = useBookStore((s) => s.applyElementStyleToScope);
  const applySpannedStyleToScope = useBookStore((s) => s.applySpannedStyleToScope);
  const setFrameLockScope = useBookStore((s) => s.setFrameLockScope);
  const setElementLockScope = useBookStore((s) => s.setElementLockScope);
  const setSpannedLockScope = useBookStore((s) => s.setSpannedLockScope);
  const updateElement = useBookStore((s) => s.updateElement);
  const updateSpanned = useBookStore((s) => s.updateSpanned);
  const unlinkCaptionFromPhoto = useBookStore((s) => s.unlinkCaptionFromPhoto);
  const deleteElement = useBookStore((s) => s.deleteElement);
  const deleteSpanned = useBookStore((s) => s.deleteSpanned);
  const switchTheme = useBookStore((s) => s.switchTheme);
  const openCreationDialog = useBookStore((s) => s.openCreationDialog);
  const addCustomFont = useBookStore((s) => s.addCustomFont);

  const [photoCountFilter, setPhotoCountFilter] = useState<'all' | '0' | '1' | '2' | '3' | '4' | '5+'>('all');
  const [layoutScope, setLayoutScope] = useState<TemplateScope>('page');
  const [captionFilter, setCaptionFilter] = useState<'any' | 'with' | 'without'>('any');
  const [styleFilter, setStyleFilter] = useState<'all' | TemplateStyleId>('all');
  const [selectedThemeId, setSelectedThemeId] = useState<ThemeId>(activeBook?.themeId ?? 'modern-gallery');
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

  const currentSpread = useMemo(() => {
    if (!activeBook) return null;
    const spreads = buildSpreads(activeBook.pages);
    return spreads.find((sp) => sp.index === activeSpreadIndex) ?? null;
  }, [activeBook, activeSpreadIndex]);

  const availableStyles = useMemo(() => getAllTemplateStyles(), []);

  if (!activeBook) return null;

  const isCoverView = activeSpreadIndex === -1;
  const coverMode = activeBook.cover.coverMode ?? 'studio';
  const activeCoverStudio =
    activeBook.cover.studio ?? createDefaultCoverStudioConfig(activeBook);
  const activeCoverArchetype = getCoverArchetypeById(activeCoverStudio.archetypeId);
  const selectedCoverElement =
    isCoverView && selectedCoverElementId
      ? coverMode === 'studio'
        ? activeCoverStudio.overlayElements?.find((e) => e.id === selectedCoverElementId) ?? null
        : (activeBook.cover.manual?.wrapElements ?? activeBook.cover.manual?.frontElements ?? []).find(
            (e) => e.id === selectedCoverElementId
          ) ?? null
      : null;
  const isSelectedCoverOverlay =
    coverMode === 'studio' && Boolean(selectedCoverElement);
  const updateCoverManualElement = isSelectedCoverOverlay
    ? updateCoverStudioOverlayElement
    : updateCoverManualElementStore;
  const placePhotoInCoverManualBox = isSelectedCoverOverlay
    ? placePhotoInCoverStudioOverlayBox
    : placePhotoInCoverManualBoxStore;
  const deleteCoverManualElement = isSelectedCoverOverlay
    ? deleteCoverStudioOverlayElement
    : deleteCoverManualElementStore;
  const format = BLURB_FORMATS[activeBook.formatId];
  const theme = getEffectiveBookTheme(activeBook);
  const activeCoverPalette = resolveCoverStudioPalette(
    activeCoverArchetype,
    activeCoverStudio,
    theme
  );
  const activePageIdx = activePage
    ? activeBook.pages.findIndex((p) => p.id === activePage.id)
    : -1;
  const pageNumber = activePageIdx >= 0 ? activePageIdx + 1 : null;
  const activePageSide = activePageIdx >= 0 ? getPageSide(activePageIdx) : 'right';
  const autoMirrorEnabled = activeBook.autoMirrorTemplates !== false;

  const canUseSpread = Boolean(
    currentSpread &&
      currentSpread.kind === 'spread' &&
      currentSpread.leftPage &&
      currentSpread.rightPage
  );

  const effectiveSection = activePage?.section ?? 'body';
  const activeSectionCtx = activePage
    ? resolvePageSectionContext(activeBook.pages, activePage.id)
    : null;
  const activeSectionName =
    activeSectionCtx?.sectionScopeLabel ?? SECTION_LABELS[effectiveSection];
  const activeAllowSectionApply = activeSectionCtx ? activeSectionCtx.allowSectionApply : false;
  const activeAllowChapterTitlesApply = activeSectionCtx
    ? activeSectionCtx.allowChapterTitlesApply
    : false;

  const photoTargetPageId = selectedSpanned?.leftPageId ?? activePage?.id ?? null;
  const photoTargetSectionCtx = photoTargetPageId
    ? resolvePageSectionContext(activeBook.pages, photoTargetPageId)
    : activeSectionCtx;
  const photoTargetSectionName =
    photoTargetSectionCtx?.sectionScopeLabel ?? activeSectionName;
  const photoAllowSectionApply = photoTargetSectionCtx
    ? photoTargetSectionCtx.allowSectionApply
    : activeAllowSectionApply;
  const photoAllowChapterTitlesApply = photoTargetSectionCtx
    ? photoTargetSectionCtx.allowChapterTitlesApply
    : activeAllowChapterTitlesApply;
  const templatesToShow = activePage
    ? filterTemplates({
        section:
          layoutScope === 'spread' &&
          effectiveSection !== 'body' &&
          effectiveSection !== 'misc'
            ? 'body'
            : effectiveSection,
        scope: layoutScope,
        photoCount: photoCountFilter,
        captionMode: captionFilter,
        styleId: styleFilter,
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
      // Gracefully register name even if FontFace parsing fails
    }
    addCustomFont(cleanName);
    if (activePage && selectedElement?.type === 'text') {
      updateElement(activePage.id, selectedElement.id, (el) =>
        el.type === 'text' ? { ...el, fontFamily: cleanName } : el
      );
    }
  };

  const renderPageTemplateWireframe = (tpl: TemplateDefinition) => {
    const { elements: previewEls } = instantiatePageTemplate(
      tpl,
      format.trimWidthIn,
      format.trimHeightIn,
      theme,
      activePageSide,
      autoMirrorEnabled
    );
    const hasThickBorder = (tpl.design?.photoStyle?.borderWidthIn ?? 0) >= 0.08;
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
                ? hasThickBorder
                  ? 'bg-stone-300/90 border-2 border-stone-800 rounded-[1px]'
                  : 'bg-stone-300/90 border border-stone-400/50 rounded-[1px]'
                : 'bg-amber-700/30 rounded-[1px]'
            }`}
          />
        ))}
      </div>
    );
  };

  const renderSpreadTemplateWireframe = (tpl: TemplateDefinition) => {
    const { leftElements, rightElements, spannedPhotos } = instantiateSpreadTemplate(
      tpl,
      'preview-l',
      'preview-r',
      format.trimWidthIn,
      format.trimHeightIn,
      theme
    );
    const spreadW = format.trimWidthIn * 2;
    const hasThickBorder = (tpl.design?.photoStyle?.borderWidthIn ?? 0) >= 0.08;
    const photoCls = hasThickBorder
      ? 'bg-stone-300/90 border-2 border-stone-800 rounded-[1px]'
      : 'bg-stone-300/90 border border-stone-400/50 rounded-[1px]';

    return (
      <div
        className="w-full bg-stone-50 border border-stone-200 rounded-[3px] relative overflow-hidden"
        style={{ aspectRatio: `${spreadW} / ${format.trimHeightIn}` }}
      >
        {/* Center spine fold line */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-px border-l border-dashed border-stone-400/80 z-20 pointer-events-none"
        />

        {leftElements.map((el, i) => (
          <div
            key={`l-${i}`}
            style={{
              left: `${(el.rect.x / spreadW) * 100}%`,
              top: `${(el.rect.y / format.trimHeightIn) * 100}%`,
              width: `${(el.rect.width / spreadW) * 100}%`,
              height: `${(el.rect.height / format.trimHeightIn) * 100}%`,
            }}
            className={`absolute ${el.type === 'photo' ? photoCls : 'bg-amber-700/30 rounded-[1px]'}`}
          />
        ))}
        {rightElements.map((el, i) => (
          <div
            key={`r-${i}`}
            style={{
              left: `${((el.rect.x + format.trimWidthIn) / spreadW) * 100}%`,
              top: `${(el.rect.y / format.trimHeightIn) * 100}%`,
              width: `${(el.rect.width / spreadW) * 100}%`,
              height: `${(el.rect.height / format.trimHeightIn) * 100}%`,
            }}
            className={`absolute ${el.type === 'photo' ? photoCls : 'bg-amber-700/30 rounded-[1px]'}`}
          />
        ))}
        {spannedPhotos.map((sp, i) => (
          <div
            key={`s-${i}`}
            style={{
              left: `${(sp.rect.x / spreadW) * 100}%`,
              top: `${(sp.rect.y / format.trimHeightIn) * 100}%`,
              width: `${(sp.rect.width / spreadW) * 100}%`,
              height: `${(sp.rect.height / format.trimHeightIn) * 100}%`,
            }}
            className={`absolute z-10 ${photoCls}`}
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

      {/* 4-Tab Bar: Page | Layout | Element | Theme */}
      <div
        role="tablist"
        aria-label="Inspector tabs"
        className="grid grid-cols-4 border-b border-stone-200 bg-stone-50/70 p-1.5 gap-1 shrink-0"
      >
        {(
          [
            { id: 'page', label: 'Page', icon: FileText },
            { id: 'layout', label: 'Layout', icon: LayoutGrid },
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
              className={`inline-flex items-center justify-center gap-1 py-2 px-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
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
        {/* === LAYOUT TAB (Templates Only) === */}
        {inspectorTab === 'layout' && (
          <>
            {isCoverView ? (
              coverMode === 'studio' ? (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-stone-900">Cover Studio Active</h3>
                    <p className="text-[11px] text-stone-500 leading-relaxed">
                      Choose from 14 international full-wrap art &amp; travel photobook cover archetypes across front, spine, back, and flaps.
                    </p>
                  </div>

                  {/* Active Archetype Card */}
                  <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/80 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block text-[10px] uppercase tracking-wider font-semibold text-amber-800">
                          {activeCoverArchetype.regionLabel} · {activeCoverArchetype.origin}
                        </span>
                        <span className="block text-sm font-semibold text-stone-900 truncate">
                          {activeCoverArchetype.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-stone-300"
                          style={{ backgroundColor: activeCoverPalette.boardColor }}
                          title="Cover Board"
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-stone-300"
                          style={{ backgroundColor: activeCoverPalette.accentColor }}
                          title="Cover Accent"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      {activeCoverArchetype.compositionSummary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setCoverStudioOpen(true)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium shadow-xs transition-colors cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Open Cover Designer Studio
                  </button>

                  <div className="pt-3 border-t border-stone-200 space-y-2">
                    <p className="text-[11px] text-stone-500 leading-relaxed">
                      Want full freeform control over cover photo boxes and text layers? Switch to Manual Canvas to browse Cover Templates.
                    </p>
                    <button
                      type="button"
                      onClick={() => setCoverMode('manual')}
                      className="w-full py-1.5 px-3 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                    >
                      Switch to Manual Canvas Templates
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-stone-900">Cover Templates</h3>
                      <p className="text-[11px] text-stone-500">
                        Manual Canvas mode · Basic &amp; Modern starters.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {COVER_MANUAL_TEMPLATES.map((tpl) => {
                      const active = activeBook.cover.manual?.templateId === tpl.id;
                      const aspect = format.trimWidthIn / format.trimHeightIn;
                      const w = 104;
                      const h = Math.round(Math.max(66, Math.min(118, w / aspect)));
                      const previewEls = tpl.buildElements(
                        format.trimWidthIn,
                        format.trimHeightIn,
                        theme,
                        {
                          title: activeBook.title,
                          subtitle: activeBook.subtitle,
                          author: activeBook.author,
                          photoId: null,
                        }
                      );
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => applyCoverManualTemplate(tpl.id)}
                          className={`p-2 rounded-lg border text-left transition-all cursor-pointer space-y-1.5 ${
                            active
                              ? 'border-amber-600 bg-amber-50/70 ring-1 ring-amber-600'
                              : 'border-stone-200 hover:border-stone-300 bg-white'
                          }`}
                        >
                          <div
                            style={{ width: w, height: h }}
                            className="relative mx-auto rounded-[2px] bg-stone-800/90 border border-stone-300 overflow-hidden"
                          >
                            {previewEls.map((el) => {
                              const leftPct = (el.rect.x / format.trimWidthIn) * 100;
                              const topPct = (el.rect.y / format.trimHeightIn) * 100;
                              const wPct = (el.rect.width / format.trimWidthIn) * 100;
                              const hPct = (el.rect.height / format.trimHeightIn) * 100;
                              if (el.type === 'photo') {
                                return (
                                  <div
                                    key={el.id}
                                    style={{
                                      left: `${leftPct}%`,
                                      top: `${topPct}%`,
                                      width: `${wPct}%`,
                                      height: `${hPct}%`,
                                    }}
                                    className="absolute bg-amber-200/75 border border-amber-500/70"
                                  />
                                );
                              }
                              return (
                                <div
                                  key={el.id}
                                  style={{
                                    left: `${leftPct}%`,
                                    top: `${topPct}%`,
                                    width: `${wPct}%`,
                                    height: `${Math.max(hPct, 8)}%`,
                                  }}
                                  className="absolute flex items-center justify-center"
                                >
                                  <span className="w-4/5 h-[3px] rounded-full bg-white/85" />
                                </div>
                              );
                            })}
                          </div>
                          <div className="space-y-0.5">
                            <span className="block text-[11px] font-medium text-stone-800 leading-tight truncate">
                              {tpl.name}
                            </span>
                            <span className="block text-[10px] text-amber-800 font-medium leading-none capitalize">
                              {tpl.style}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-stone-200 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => addCoverManualPhotoBox()}
                      className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-700" />
                      Photo Box
                    </button>
                    <button
                      type="button"
                      onClick={() => addCoverManualTextBox()}
                      className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                    >
                      <Type className="w-3.5 h-3.5 text-amber-700" />
                      Text Box
                    </button>
                  </div>

                  <div className="pt-2 border-t border-stone-200">
                    <button
                      type="button"
                      onClick={() => {
                        setCoverMode('studio');
                        setCoverStudioOpen(true);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100/80 text-xs font-medium text-amber-900 cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Explore Cover Designer Studio
                    </button>
                  </div>
                </div>
              )
            ) : activePage ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-stone-900">
                      {layoutScope === 'spread' && canUseSpread
                        ? `Pages ${currentSpread!.leftPageNumber}–${currentSpread!.rightPageNumber} Spreads`
                        : `Page ${pageNumber} Templates`}
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      {layoutScope === 'spread'
                        ? 'Preserves existing photos across both pages.'
                        : 'Switching templates preserves placed photos.'}
                    </p>
                  </div>
                  <span className="text-[10px] font-mono-tabular text-stone-500 shrink-0 mt-0.5">
                    {layoutScope === 'spread'
                      ? '2-Page'
                      : activePageSide === 'left'
                      ? 'Left'
                      : 'Right'}
                  </span>
                </div>

                {/* Two-Row Template Filter Bar + Style & Mirror Controls */}
                <div className="space-y-1.5">
                  {/* Top Row: [All | 1 | 2 | 3 | 4 | 5+ | Blank] */}
                  <div
                    role="group"
                    aria-label="Photo count filter"
                    className="grid grid-cols-7 gap-0.5 p-0.5 bg-stone-100 rounded-md"
                  >
                    {(['all', '1', '2', '3', '4', '5+', '0'] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        aria-pressed={photoCountFilter === cnt}
                        onClick={() => setPhotoCountFilter(cnt)}
                        className={`py-1 px-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                          photoCountFilter === cnt
                            ? 'bg-white text-stone-900 shadow-xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {cnt === 'all' ? 'All' : cnt === '0' ? 'Blank' : cnt}
                      </button>
                    ))}
                  </div>

                  {/* Bottom Row: Cycle toggles for [Single Page ↔ Spread] and [Any Captions → With Captions → No Captions] */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setLayoutScope((prev) => (prev === 'page' ? 'spread' : 'page'))
                      }
                      title="Click to switch between Single Page and Spread templates"
                      aria-label={`Template scope: ${
                        layoutScope === 'page' ? 'Single Page' : 'Spread'
                      }`}
                      className={`inline-flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shadow-xs ${
                        layoutScope === 'spread'
                          ? 'bg-amber-50 border-amber-400/90 text-amber-950 hover:bg-amber-100/70'
                          : 'bg-white border-stone-200 text-stone-800 hover:bg-stone-50'
                      }`}
                    >
                      <span>{layoutScope === 'page' ? 'Single Page' : 'Spread'}</span>
                      <ArrowLeftRight className="w-3 h-3 shrink-0 opacity-50" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setCaptionFilter((prev) =>
                          prev === 'any' ? 'with' : prev === 'with' ? 'without' : 'any'
                        )
                      }
                      title="Click to cycle: Any Captions → With Captions → No Captions"
                      aria-label={`Caption filter: ${
                        captionFilter === 'with'
                          ? 'With Captions'
                          : captionFilter === 'without'
                          ? 'No Captions'
                          : 'Any Captions'
                      }`}
                      className={`inline-flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shadow-xs ${
                        captionFilter !== 'any'
                          ? 'bg-amber-50 border-amber-400/90 text-amber-950 hover:bg-amber-100/70'
                          : 'bg-white border-stone-200 text-stone-800 hover:bg-stone-50'
                      }`}
                    >
                      <span>
                        {captionFilter === 'with'
                          ? 'With Captions'
                          : captionFilter === 'without'
                          ? 'No Captions'
                          : 'Any Captions'}
                      </span>
                      <ArrowLeftRight className="w-3 h-3 shrink-0 opacity-50" />
                    </button>
                  </div>

                  {/* Style Selector + Inline Mirror Templates Toggle */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <label
                        htmlFor="inspector-template-style"
                        className="text-[11px] font-medium text-stone-600 shrink-0"
                      >
                        Style
                      </label>
                      <select
                        id="inspector-template-style"
                        value={styleFilter}
                        onChange={(e) => setStyleFilter(e.target.value as 'all' | TemplateStyleId)}
                        className="px-2 py-1 text-[11px] rounded-md border border-stone-300 bg-white text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                      >
                        <option value="all">All Styles</option>
                        {availableStyles.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <label
                      title="Automatically mirrors single-page templates on Left pages and mirrors elements when page shifts change Left/Right parity. Page numbers & flourishes always mirror."
                      className="inline-flex items-center gap-1.5 text-[11px] text-stone-700 cursor-pointer shrink-0 select-none"
                    >
                      <input
                        type="checkbox"
                        aria-label="Mirror templates on Left pages and page shifts"
                        checked={autoMirrorEnabled}
                        onChange={(e) => setAutoMirrorTemplates(e.target.checked)}
                        className="w-3.5 h-3.5 accent-amber-700 cursor-pointer"
                      />
                      <span className="whitespace-nowrap">Mirror Left Pages</span>
                    </label>
                  </div>
                </div>

                {/* Template Cards Grid */}
                {layoutScope === 'spread' && !canUseSpread ? (
                  <div className="py-6 px-3 rounded-lg bg-stone-50 border border-stone-200 text-center space-y-1">
                    <p className="text-xs font-medium text-stone-700">Solo Page Focused</p>
                    <p className="text-[11px] text-stone-500">
                      Navigate to a 2-page interior spread to apply spread templates.
                    </p>
                  </div>
                ) : templatesToShow.length === 0 ? (
                  <div className="py-6 px-3 rounded-lg bg-stone-50 border border-stone-200 text-center space-y-1">
                    <p className="text-xs font-medium text-stone-700">No matching templates</p>
                    <p className="text-[11px] text-stone-500">
                      Try clearing the photo count, caption, or style filter.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {templatesToShow.map((tpl) => {
                      const active =
                        layoutScope === 'spread' && canUseSpread
                          ? currentSpread!.leftPage!.templateId === tpl.id &&
                            currentSpread!.rightPage!.templateId === tpl.id
                          : activePage.templateId === tpl.id;
                      const styleLabel =
                        tpl.style !== 'basic'
                          ? availableStyles.find((s) => s.id === tpl.style)?.name ?? tpl.style
                          : null;

                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          aria-label={tpl.name}
                          onClick={() => {
                            if (layoutScope === 'spread' && canUseSpread) {
                              applySpreadTemplate(
                                currentSpread!.leftPage!.id,
                                currentSpread!.rightPage!.id,
                                tpl.id
                              );
                            } else {
                              applyTemplateToPage(activePage.id, tpl.id, 'page');
                            }
                          }}
                          className={`p-2 rounded-lg border text-left transition-all cursor-pointer space-y-1.5 ${
                            active
                              ? 'border-amber-600 bg-amber-50/70 ring-1 ring-amber-600'
                              : 'border-stone-200 hover:border-stone-300 bg-white'
                          }`}
                        >
                          {layoutScope === 'spread'
                            ? renderSpreadTemplateWireframe(tpl)
                            : renderPageTemplateWireframe(tpl)}
                          <div className="space-y-0.5">
                            <span className="block text-[11px] font-medium text-stone-800 leading-tight truncate">
                              {tpl.name}
                            </span>
                            {styleLabel && (
                              <span className="block text-[10px] text-amber-800 font-medium leading-none">
                                {styleLabel}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {layoutScope === 'page' && (
                  <ApplyToAllButton
                    singular="page"
                    plural="pages"
                    sectionName={activeSectionName}
                    allowSectionApply={activeAllowSectionApply}
                    allowChapterTitlesApply={activeAllowChapterTitlesApply}
                    selectedSpreadCount={selectedSpreadCount}
                    onApply={(scope) =>
                      applyTemplateToPage(activePage.id, activePage.templateId, scope)
                    }
                  />
                )}

                {layoutScope === 'spread' && canUseSpread && currentSpread?.leftPage && currentSpread?.rightPage && (() => {
                  const spreadTplId =
                    currentSpread.leftPage.templateId === currentSpread.rightPage.templateId
                      ? currentSpread.leftPage.templateId
                      : null;
                  const isSpreadTemplateActive =
                    spreadTplId !== null && templatesToShow.some((t) => t.id === spreadTplId);
                  if (!isSpreadTemplateActive || !spreadTplId) return null;
                  return (
                    <ApplyToAllButton
                      singular="spread"
                      plural="spreads"
                      sectionName={activeSectionName}
                      allowSectionApply={activeAllowSectionApply}
                      allowChapterTitlesApply={false}
                      selectedSpreadCount={selectedSpreadCount}
                      hideSinglePage
                      onApply={(scope) =>
                        applySpreadTemplate(
                          currentSpread.leftPage!.id,
                          currentSpread.rightPage!.id,
                          spreadTplId,
                          scope
                        )
                      }
                    />
                  );
                })()}

                {/* Greyed-out Save Layout to Template (Deferred) */}
                <div className="pt-2 border-t border-stone-200">
                  <button
                    type="button"
                    disabled
                    title="Coming soon — save custom page layouts as reusable templates"
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-200 bg-stone-100 text-xs font-medium text-stone-400 cursor-not-allowed opacity-70"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    Save Layout to Template (Coming Soon)
                  </button>
                </div>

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
            ) : (
              <p className="text-xs text-stone-500">Select a page to choose a template.</p>
            )}
          </>
        )}

        {/* === PAGE TAB (Section Type, Frame Lock, Background, Page Numbers & Margins) === */}
        {inspectorTab === 'page' && (
          <>
            {isCoverView ? (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-stone-900">Cover Settings</h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {COVER_TYPE_LABELS[activeBook.coverType].label} · Front cover mode &amp; wrap settings.
                  </p>
                </div>

                {/* Separate Non-Destructive Cover Mode Switcher */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-stone-700">
                    Front Cover Mode
                  </span>
                  <div
                    role="group"
                    aria-label="Front cover mode"
                    className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-stone-100 border border-stone-200/80"
                  >
                    <button
                      type="button"
                      aria-pressed={coverMode === 'studio'}
                      onClick={() => setCoverMode('studio')}
                      className={`py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        coverMode === 'studio'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Cover Studio
                    </button>
                    <button
                      type="button"
                      aria-pressed={coverMode === 'manual'}
                      onClick={() => setCoverMode('manual')}
                      className={`py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        coverMode === 'manual'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Manual Canvas
                    </button>
                  </div>
                  <p className="text-[11px] text-stone-500 leading-snug">
                    Both modes are preserved independently when switching.
                  </p>
                </div>

                {coverMode === 'studio' ? (
                  <div className="p-3 rounded-xl border border-amber-200/90 bg-amber-50/50 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-stone-900 truncate">
                        {activeCoverArchetype.name}
                      </span>
                      <span className="text-[10px] font-medium text-amber-800 shrink-0">
                        {activeCoverArchetype.origin}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCoverStudioOpen(true)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium shadow-xs transition-colors cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Open Cover Designer Studio
                    </button>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl border border-stone-200 bg-stone-50 space-y-2">
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      Drag, resize, or double-click text boxes on the Front Cover canvas. Browse templates in the <strong>Layout</strong> tab.
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => addCoverManualPhotoBox()}
                        className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-[11px] font-medium text-stone-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-amber-700" />
                        Photo Box
                      </button>
                      <button
                        type="button"
                        onClick={() => addCoverManualTextBox()}
                        className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-[11px] font-medium text-stone-800 cursor-pointer"
                      >
                        <Type className="w-3 h-3 text-amber-700" />
                        Text Box
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="cover-spine-input" className="block text-xs font-semibold text-stone-700">
                      Spine Text
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-stone-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        data-testid="inspector-spine-all-caps-toggle"
                        checked={Boolean(
                          activeBook.cover.studio?.spineAllCaps !== undefined && coverMode === 'studio'
                            ? activeBook.cover.studio.spineAllCaps
                            : activeBook.cover.spineAllCaps
                        )}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          updateCover({
                            spineAllCaps: checked,
                            ...(activeBook.cover.studio
                              ? { studio: { ...activeBook.cover.studio, spineAllCaps: checked } }
                              : {}),
                          });
                        }}
                        className="accent-amber-700 cursor-pointer"
                        aria-label="Convert spine text to all caps"
                      />
                      All Caps
                    </label>
                  </div>
                  <input
                    id="cover-spine-input"
                    type="text"
                    value={
                      coverMode === 'studio' && activeBook.cover.studio?.spineOverride !== undefined
                        ? activeBook.cover.studio.spineOverride
                        : activeBook.cover.spineText
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      updateCover({
                        spineText: val,
                        ...(activeBook.cover.studio
                          ? { studio: { ...activeBook.cover.studio, spineOverride: val } }
                          : {}),
                      });
                    }}
                    className={`w-full px-3 py-2 text-xs rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-600/30 ${
                      (coverMode === 'studio' && activeBook.cover.studio?.spineAllCaps !== undefined
                        ? activeBook.cover.studio.spineAllCaps
                        : activeBook.cover.spineAllCaps)
                        ? 'uppercase'
                        : ''
                    }`}
                  />
                </div>

                {coverMode === 'studio' && (
                  <div>
                    <label htmlFor="cover-front-photo" className="block text-xs font-semibold text-stone-700 mb-1">
                      Front Cover Photo
                    </label>
                    <select
                      id="cover-front-photo"
                      value={activeBook.cover.studio?.photoId ?? activeBook.cover.frontPhotoId ?? ''}
                      onChange={(e) => updateCover({ frontPhotoId: e.target.value || null })}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 bg-white"
                    >
                      <option value="">None (Typographic Cover)</option>
                      {activeBook.photos.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.filename}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="cover-back-photo" className="block text-xs font-semibold text-stone-700 mb-1">
                    Back Cover Photo
                  </label>
                  <select
                    id="cover-back-photo"
                    value={activeBook.cover.backPhotoId ?? ''}
                    onChange={(e) => updateCover({ backPhotoId: e.target.value || null })}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 bg-white"
                  >
                    <option value="">None (Solid Cover Wrap)</option>
                    {activeBook.photos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.filename}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cover-bg-color" className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Spine &amp; Back Wrap Color
                  </label>
                  <div className="flex items-center gap-2">
                    <ColorSwatchPicker
                      ariaLabel="Cover wrap color"
                      value={activeBook.cover.backgroundColor || theme.coverBg}
                      onChange={(hex) => updateCover({ backgroundColor: hex })}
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
                {/* Page Header */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-stone-900">
                        Page {pageNumber} Settings
                      </h3>
                      <span className="text-[11px] font-mono-tabular text-stone-500">
                        {pageNumber && pageNumber % 2 === 0 ? 'Left Page' : 'Right Page'}
                      </span>
                    </div>
                    <ScopedLockButton
                      isLocked={Boolean(
                        activePage.framesLocked || activePage.locked || activeBook.locks?.lockAllFrames
                      )}
                      labelLocked="Unlock…"
                      labelUnlocked="Lock…"
                      singular="page"
                      plural="pages"
                      sectionName={activeSectionName}
                      allowSectionApply={activeAllowSectionApply}
                      allowChapterTitlesApply={activeAllowChapterTitlesApply}
                      selectedSpreadCount={selectedSpreadCount}
                      onApplyLock={(nextLocked, scope) =>
                        setFrameLockScope(activePage.id, nextLocked, scope)
                      }
                    />
                  </div>

                  {/* Section Type */}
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

                  {/* Active Cascading Chapter Indicator on Photo Pages */}
                  {activePage.section === 'body' && activeSectionCtx?.chapterTitle && (
                    <div className="px-3 py-2 rounded-lg bg-amber-50/70 border border-amber-200/80 text-[11px] text-amber-950">
                      In chapter section:{' '}
                      <strong className="font-semibold">
                        &ldquo;{activeSectionCtx.chapterTitle}&rdquo;
                      </strong>
                    </div>
                  )}

                  {/* Chapter Title & Optional Subtitle Live Two-Way Sync Inputs */}
                  {activePage.section === 'subsection' && (
                    <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200/80 space-y-2.5">
                      <div className="space-y-1">
                        <label
                          htmlFor="inspector-subsection-title"
                          className="block text-xs font-semibold text-amber-950"
                        >
                          Chapter Title (syncs with Table of Contents)
                        </label>
                        <input
                          id="inspector-subsection-title"
                          type="text"
                          value={activePage.subsectionTitle ?? ''}
                          onChange={(e) =>
                            updateSubsectionTitle(activePage.id, e.target.value)
                          }
                          placeholder="e.g. Kyoto"
                          className="w-full px-2.5 py-1.5 text-xs rounded-md border border-amber-300 bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="inspector-subsection-subtitle"
                          className="block text-xs font-semibold text-amber-950"
                        >
                          Optional Subtitle
                        </label>
                        <input
                          id="inspector-subsection-subtitle"
                          type="text"
                          value={activePage.subsectionSubtitle ?? ''}
                          onChange={(e) =>
                            updateSubsectionSubtitle(activePage.id, e.target.value)
                          }
                          placeholder="Optional subtitle or date range…"
                          className="w-full px-2.5 py-1.5 text-xs rounded-md border border-amber-300 bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                        />
                      </div>
                      <p className="text-[11px] text-amber-900/80 leading-snug">
                        Applies chapter section{' '}
                        <strong>
                          &ldquo;
                          {activePage.subsectionTitle?.trim() || 'Untitled Chapter'}
                          &rdquo;
                        </strong>{' '}
                        to following Photo Pages until the next chapter or section.
                      </p>
                    </div>
                  )}

                  {/* TOC Auto-Update Toggle */}
                  {activePage.section === 'toc' && (
                    <div className="p-3 rounded-lg bg-stone-50 border border-stone-200 space-y-2">
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <div>
                          <span className="text-xs font-semibold text-stone-800 block">
                            Auto-Update from Chapter Titles
                          </span>
                          <span className="text-[11px] text-stone-500">
                            Keeps chapter titles and page numbers synced live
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
                            'page'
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
                            onClick={() => updatePageBackground(activePage.id, { color: hex }, 'page')}
                            style={{ backgroundColor: hex }}
                            className={`w-6 h-6 rounded-full border cursor-pointer ${
                              activePage.background.color === hex
                                ? 'border-amber-600 ring-2 ring-amber-600/30'
                                : 'border-stone-300'
                            }`}
                          />
                        ))}
                        <ColorSwatchPicker
                          ariaLabel="Custom background color"
                          size="sm"
                          value={activePage.background.color || theme.pageBg}
                          onChange={(hex) => updatePageBackground(activePage.id, { color: hex }, 'page')}
                        />
                      </div>

                      {activePage.background.mode === 'texture' && (
                        <div className="flex items-center gap-2">
                          {(['linen', 'cotton'] as const).map((tex) => (
                            <button
                              key={tex}
                              type="button"
                              onClick={() => updatePageBackground(activePage.id, { texture: tex }, 'page')}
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
                          updatePageBackground(activePage.id, { photoId: e.target.value || null }, 'page')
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
                            updatePageBackground(
                              activePage.id,
                              { photoOpacity: Number(e.target.value) },
                              'page'
                            )
                          }
                          className="w-full accent-amber-700"
                        />
                      </div>
                    </div>
                  )}

                  <ApplyToAllButton
                    singular="page"
                    plural="pages"
                    sectionName={activeSectionName}
                    allowSectionApply={activeAllowSectionApply}
                    allowChapterTitlesApply={activeAllowChapterTitlesApply}
                    selectedSpreadCount={selectedSpreadCount}
                    onApply={(scope) =>
                      updatePageBackground(activePage.id, { ...activePage.background }, scope)
                    }
                  />
                </div>

                {/* Page Numbers, Margins & Flourishes */}
                <div className="pt-4 border-t border-stone-200 space-y-3">
                  <h4 className="text-xs font-semibold text-stone-800">
                    Page Numbers, Margins &amp; Flourishes
                  </h4>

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
                        updatePageNumberSettings(activePage.id, { visible: e.target.checked }, 'page')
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
                        updatePageNumberSettings(activePage.id, { pinOnTop: e.target.checked }, 'page')
                      }
                      className="w-4 h-4 accent-amber-700 cursor-pointer"
                    />
                  </label>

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
                            updatePageStrips(
                              activePage.id,
                              { [`${strip.key}Enabled`]: e.target.checked },
                              'page'
                            )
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
                            updatePageStrips(
                              activePage.id,
                              { [`${strip.key}Text`]: e.target.value },
                              'page'
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded-md border border-stone-300 bg-white"
                        />
                      )}
                    </div>
                  ))}

                  <ApplyToAllButton
                    singular="page"
                    plural="pages"
                    sectionName={activeSectionName}
                    allowSectionApply={activeAllowSectionApply}
                    allowChapterTitlesApply={activeAllowChapterTitlesApply}
                    selectedSpreadCount={selectedSpreadCount}
                    onApply={(scope) => {
                      updatePageNumberSettings(activePage.id, { ...activePage.pageNumber }, scope);
                      updatePageStrips(activePage.id, { ...activePage.strips }, scope);
                      if (activePage.marginSlots) {
                        applyMarginSlotsToScope(activePage.id, activePage.marginSlots, scope);
                      }
                    }}
                  />
                </div>
              </>
            ) : (
              <p className="text-xs text-stone-500">Select a page to edit its settings and background.</p>
            )}
          </>
        )}

        {/* === ELEMENT TAB === */}
        {inspectorTab === 'element' && (
          <>
            {isCoverView ? (
              coverMode === 'studio' && !selectedCoverElement ? (
                <div className="py-6 px-3 text-center space-y-3">
                  <Wand2 className="w-7 h-7 text-amber-700 mx-auto" />
                  <p className="text-xs font-semibold text-stone-800">Cover Studio Mode Active</p>
                  <p className="text-[11px] text-stone-500 leading-relaxed">
                    Add overlay photo or text boxes anywhere across the full cover wrap, or open Cover Designer Studio to customize the full wrap.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => addCoverStudioOverlayPhotoBox()}
                      className="py-1.5 px-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                    >
                      + Photo Box
                    </button>
                    <button
                      type="button"
                      onClick={() => addCoverStudioOverlayTextBox()}
                      className="py-1.5 px-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                    >
                      + Text Box
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCoverStudioOpen(true)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Open Cover Designer Studio
                  </button>
                  <div className="flex items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => convertCoverStudioToEditable()}
                      className="text-[11px] font-medium text-stone-600 hover:text-stone-900 hover:underline cursor-pointer"
                    >
                      Convert to Editable
                    </button>
                    <span className="text-stone-300">·</span>
                    <button
                      type="button"
                      onClick={() => setCoverMode('manual')}
                      className="text-[11px] font-medium text-amber-800 hover:underline cursor-pointer"
                    >
                      Manual Canvas
                    </button>
                  </div>
                </div>
              ) : selectedCoverElement?.type === 'photo' ? (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-stone-900">Cover Photo Box</h3>
                    <p className="text-xs text-stone-500 font-mono-tabular mt-0.5">
                      {selectedCoverElement.rect.width.toFixed(2)}" × {selectedCoverElement.rect.height.toFixed(2)}"
                    </p>
                  </div>

                  <div>
                    <label htmlFor="cover-manual-photo-select" className="block text-xs font-semibold text-stone-700 mb-1">
                      Assigned Photo
                    </label>
                    <select
                      id="cover-manual-photo-select"
                      value={selectedCoverElement.photoId ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        placePhotoInCoverManualBox(selectedCoverElement.id, val || null);
                      }}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 bg-white"
                    >
                      <option value="">Empty Photo Box</option>
                      {activeBook.photos.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.filename}
                        </option>
                      ))}
                    </select>
                  </div>

                  {renderDpiMeter(
                    selectedCoverElement.photoId,
                    selectedCoverElement.rect,
                    selectedCoverElement.zoom,
                    selectedCoverElement.rotation
                  )}

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-stone-700">
                      <span className="font-medium">Zoom / Crop</span>
                      <span className="font-mono-tabular">{selectedCoverElement.zoom.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={3}
                      step={0.05}
                      value={selectedCoverElement.zoom}
                      onChange={(e) =>
                        updateCoverManualElement(selectedCoverElement.id, {
                          zoom: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-700"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateCoverManualElement(selectedCoverElement.id, {
                        rotation: (((selectedCoverElement.rotation + 90) % 360) as RotationDegrees),
                      })
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-amber-700" />
                    Rotate 90° ({selectedCoverElement.rotation}°)
                  </button>

                  <div className="pt-3 border-t border-stone-200 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-700">Frame Border</span>
                      <span className="font-mono-tabular text-stone-500">
                        {selectedCoverElement.borderWidthIn === 0
                          ? 'None'
                          : `${selectedCoverElement.borderWidthIn.toFixed(2)}"`}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={0.2}
                        step={0.02}
                        value={selectedCoverElement.borderWidthIn}
                        onChange={(e) =>
                          updateCoverManualElement(selectedCoverElement.id, {
                            borderWidthIn: Number(e.target.value),
                          })
                        }
                        className="flex-1 accent-amber-700"
                      />
                      <ColorSwatchPicker
                        ariaLabel="Cover photo border color"
                        value={selectedCoverElement.borderColor}
                        onChange={(hex) =>
                          updateCoverManualElement(selectedCoverElement.id, {
                            borderColor: hex,
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-stone-200 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-700">Corner Radius</span>
                      <span className="font-mono-tabular text-stone-500">
                        {(selectedCoverElement.cornerRadiusIn ?? 0) === 0
                          ? 'Sharp'
                          : `${(selectedCoverElement.cornerRadiusIn ?? 0).toFixed(2)}"`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.4}
                      step={0.02}
                      value={selectedCoverElement.cornerRadiusIn ?? 0}
                      onChange={(e) =>
                        updateCoverManualElement(selectedCoverElement.id, {
                          cornerRadiusIn: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-700"
                    />
                  </div>

                  <div className="pt-3 border-t border-stone-200 space-y-2">
                    <button
                      type="button"
                      data-testid="remove-photo-from-box-btn"
                      disabled={!selectedCoverElement.photoId}
                      onClick={() =>
                        updateCoverManualElement(selectedCoverElement.id, {
                          photoId: null,
                          zoom: 1,
                          panX: 0,
                          panY: 0,
                          rotation: 0,
                        })
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-medium text-stone-700 transition-colors cursor-pointer"
                    >
                      <ImageOff className="w-3.5 h-3.5 text-stone-500" />
                      Remove Photo from Photo Box
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCoverManualElement(selectedCoverElement.id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Cover Photo Box
                    </button>
                  </div>
                </div>
              ) : selectedCoverElement?.type === 'text' ? (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-stone-900">Cover Text Box</h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Edit on the Front Cover canvas or below.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="cover-text-editor" className="block text-xs font-semibold text-stone-700">
                      Text Content
                    </label>
                    <textarea
                      id="cover-text-editor"
                      rows={3}
                      value={selectedCoverElement.content}
                      onChange={(e) =>
                        updateCoverManualElement(selectedCoverElement.id, {
                          content: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="cover-text-font" className="block text-xs font-semibold text-stone-700">
                      Font Family
                    </label>
                    <select
                      id="cover-text-font"
                      value={selectedCoverElement.fontFamily}
                      onChange={(e) =>
                        updateCoverManualElement(selectedCoverElement.id, {
                          fontFamily: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 bg-white"
                    >
                      {CURATED_FONTS.map((f) => (
                        <option key={f.name} value={f.name}>
                          {f.name} ({f.category})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-stone-700">
                      <span className="font-medium">Font Size</span>
                      <span className="font-mono-tabular">{selectedCoverElement.fontSizePt} pt</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={64}
                      step={1}
                      value={selectedCoverElement.fontSizePt}
                      onChange={(e) =>
                        updateCoverManualElement(selectedCoverElement.id, {
                          fontSizePt: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-700"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 flex items-center gap-1 p-0.5 bg-stone-100 rounded-lg">
                      <button
                        type="button"
                        aria-label="Bold"
                        onClick={() =>
                          updateCoverManualElement(selectedCoverElement.id, {
                            bold: !selectedCoverElement.bold,
                          })
                        }
                        className={`flex-1 py-1.5 rounded-md flex items-center justify-center cursor-pointer ${
                          selectedCoverElement.bold ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                        }`}
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Italic"
                        onClick={() =>
                          updateCoverManualElement(selectedCoverElement.id, {
                            italic: !selectedCoverElement.italic,
                          })
                        }
                        className={`flex-1 py-1.5 rounded-md flex items-center justify-center cursor-pointer ${
                          selectedCoverElement.italic ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                        }`}
                      >
                        <Italic className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Underline"
                        onClick={() =>
                          updateCoverManualElement(selectedCoverElement.id, {
                            underline: !selectedCoverElement.underline,
                          })
                        }
                        className={`flex-1 py-1.5 rounded-md flex items-center justify-center cursor-pointer ${
                          selectedCoverElement.underline ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                        }`}
                      >
                        <Underline className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex-1 flex items-center gap-1 p-0.5 bg-stone-100 rounded-lg">
                      {(
                        [
                          { id: 'left', icon: AlignLeft },
                          { id: 'center', icon: AlignCenter },
                          { id: 'right', icon: AlignRight },
                        ] as const
                      ).map((a) => {
                        const Icon = a.icon;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() =>
                              updateCoverManualElement(selectedCoverElement.id, {
                                align: a.id,
                              })
                            }
                            className={`flex-1 py-1.5 rounded-md flex items-center justify-center cursor-pointer ${
                              selectedCoverElement.align === a.id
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

                  <div className="flex items-center justify-between pt-2 border-t border-stone-200">
                    <span className="text-xs font-medium text-stone-700">Text Color</span>
                    <ColorSwatchPicker
                      ariaLabel="Cover text color"
                      value={selectedCoverElement.color}
                      onChange={(hex) =>
                        updateCoverManualElement(selectedCoverElement.id, {
                          color: hex,
                        })
                      }
                    />
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-stone-200">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-700">Scrim / Box Fill</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-stone-500">
                          {Math.round((selectedCoverElement.backgroundOpacity ?? 0) * 100)}%
                        </span>
                        <ColorSwatchPicker
                          ariaLabel="Cover text box fill"
                          size="sm"
                          value={selectedCoverElement.backgroundColor ?? '#1C1917'}
                          onChange={(hex) =>
                            updateCoverManualElement(selectedCoverElement.id, {
                              backgroundColor: hex,
                              backgroundOpacity:
                                (selectedCoverElement.backgroundOpacity ?? 0) === 0
                                  ? 0.55
                                  : selectedCoverElement.backgroundOpacity,
                            })
                          }
                        />
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedCoverElement.backgroundOpacity ?? 0}
                      onChange={(e) =>
                        updateCoverManualElement(selectedCoverElement.id, {
                          backgroundColor: selectedCoverElement.backgroundColor ?? '#1C1917',
                          backgroundOpacity: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-700"
                    />
                  </div>

                  <div className="pt-3 border-t border-stone-200">
                    <button
                      type="button"
                      onClick={() => deleteCoverManualElement(selectedCoverElement.id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Cover Text Box
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-10 px-4 text-center space-y-2.5">
                  <ImageIcon className="w-8 h-8 text-stone-300 mx-auto" />
                  <p className="text-xs font-semibold text-stone-700">No Cover Element Selected</p>
                  <p className="text-[11px] text-stone-500 leading-relaxed">
                    Click any photo box or text layer on the Front Cover canvas to adjust crop, border, or typography.
                  </p>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => addCoverManualPhotoBox()}
                      className="py-1.5 px-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                    >
                      + Photo Box
                    </button>
                    <button
                      type="button"
                      onClick={() => addCoverManualTextBox()}
                      className="py-1.5 px-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                    >
                      + Text Box
                    </button>
                  </div>
                </div>
              )
            ) : (
              <>
            {(() => {
              const photoTarget:
                | {
                    isSpanned: boolean;
                    rect: RectInches;
                    photoId: string | null;
                    zoom: number;
                    rotation: RotationDegrees;
                    borderWidthIn: number;
                    borderColor: string;
                    cornerRadiusIn?: number;
                    shadow?: PhotoShadowStyle;
                    locked?: boolean;
                    linkedCaptionId?: string;
                    onPatch: (
                      patch: Partial<
                        Pick<
                          PhotoBoxElement,
                          | 'zoom'
                          | 'panX'
                          | 'panY'
                          | 'rotation'
                          | 'borderWidthIn'
                          | 'borderColor'
                          | 'cornerRadiusIn'
                          | 'shadow'
                        >
                      >
                    ) => void;
                    onApplyStyle: (
                      patch: Partial<
                        Pick<
                          PhotoBoxElement,
                          'borderWidthIn' | 'borderColor' | 'cornerRadiusIn' | 'shadow'
                        >
                      >,
                      scope: ApplyScope
                    ) => void;
                    onApplyLock: (nextLocked: boolean, scope: ApplyScope) => void;
                    onUnlinkCaption?: () => void;
                    onRemovePhoto: () => void;
                    onDelete: (includeCaption: boolean) => void;
                  }
                | null = selectedSpanned
                ? {
                    isSpanned: true,
                    rect: selectedSpanned.rect,
                    photoId: selectedSpanned.photoId,
                    zoom: selectedSpanned.zoom,
                    rotation: selectedSpanned.rotation,
                    borderWidthIn: selectedSpanned.borderWidthIn,
                    borderColor: selectedSpanned.borderColor,
                    cornerRadiusIn: selectedSpanned.cornerRadiusIn,
                    shadow: selectedSpanned.shadow,
                    locked: selectedSpanned.locked,
                    onPatch: (patch) => updateSpanned(selectedSpanned.id, patch),
                    onApplyStyle: (patch, scope) =>
                      applySpannedStyleToScope(selectedSpanned.id, patch, scope),
                    onApplyLock: (nextLocked, scope) =>
                      setSpannedLockScope(selectedSpanned.id, nextLocked, scope),
                    onRemovePhoto: () =>
                      updateSpanned(selectedSpanned.id, {
                        photoId: null,
                        zoom: 1,
                        panX: 0,
                        panY: 0,
                        rotation: 0,
                      }),
                    onDelete: () => deleteSpanned(selectedSpanned.id),
                  }
                : activePage && selectedElement?.type === 'photo'
                ? {
                    isSpanned: false,
                    rect: selectedElement.rect,
                    photoId: selectedElement.photoId,
                    zoom: selectedElement.zoom,
                    rotation: selectedElement.rotation,
                    borderWidthIn: selectedElement.borderWidthIn,
                    borderColor: selectedElement.borderColor,
                    cornerRadiusIn: selectedElement.cornerRadiusIn,
                    shadow: selectedElement.shadow,
                    locked: selectedElement.locked,
                    linkedCaptionId: selectedElement.linkedCaptionId,
                    onPatch: (patch) =>
                      updateElement(activePage.id, selectedElement.id, (el) =>
                        el.type === 'photo' ? { ...el, ...patch } : el
                      ),
                    onApplyStyle: (patch, scope) =>
                      applyElementStyleToScope(
                        activePage.id,
                        selectedElement.id,
                        'photo',
                        patch,
                        scope
                      ),
                    onApplyLock: (nextLocked, scope) =>
                      setElementLockScope(activePage.id, selectedElement.id, nextLocked, scope),
                    onUnlinkCaption: selectedElement.linkedCaptionId
                      ? () => unlinkCaptionFromPhoto(activePage.id, selectedElement.id)
                      : undefined,
                    onRemovePhoto: () =>
                      updateElement(activePage.id, selectedElement.id, (el) =>
                        el.type === 'photo'
                          ? { ...el, photoId: null, zoom: 1, panX: 0, panY: 0, rotation: 0 }
                          : el
                      ),
                    onDelete: (includeCaption) =>
                      deleteElement(activePage.id, selectedElement.id, includeCaption),
                  }
                : null;

              if (!photoTarget) return null;

              return (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-stone-900">
                        Photo Box
                        {photoTarget.isSpanned && (
                          <span className="ml-1.5 text-[11px] font-medium text-amber-800">
                            · Spans 2 Pages
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-stone-500 font-mono-tabular mt-0.5">
                        {photoTarget.rect.width.toFixed(2)}" × {photoTarget.rect.height.toFixed(2)}"
                        {photoTarget.isSpanned ? ' across spread' : ''}
                      </p>
                    </div>
                    <ScopedLockButton
                      isLocked={Boolean(
                        photoTarget.locked || activeBook.locks?.lockAllPhotos
                      )}
                      labelLocked="Unlock…"
                      labelUnlocked="Lock…"
                      singular="photo box"
                      plural="photo boxes"
                      sectionName={photoTargetSectionName}
                      allowSectionApply={photoAllowSectionApply}
                      allowChapterTitlesApply={photoAllowChapterTitlesApply}
                      onApplyLock={photoTarget.onApplyLock}
                    />
                  </div>

                  {renderDpiMeter(
                    photoTarget.photoId,
                    photoTarget.rect,
                    photoTarget.zoom,
                    photoTarget.rotation
                  )}

                  {/* Zoom / Crop Slider */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-stone-700">
                      <label htmlFor="photo-zoom-slider" className="font-medium">
                        Zoom / Crop
                      </label>
                      <span className="font-mono-tabular">{photoTarget.zoom.toFixed(2)}×</span>
                    </div>
                    <input
                      id="photo-zoom-slider"
                      type="range"
                      min={0.25}
                      max={3}
                      step={0.05}
                      value={photoTarget.zoom}
                      onChange={(e) => photoTarget.onPatch({ zoom: Number(e.target.value) })}
                      className="w-full accent-amber-700"
                    />
                    <div className="flex justify-between text-[11px] text-stone-400">
                      <span>Below 1× shrinks inside box · Drag to position</span>
                      <button
                        type="button"
                        onClick={() => photoTarget.onPatch({ zoom: 1, panX: 0, panY: 0 })}
                        className="text-amber-800 hover:underline cursor-pointer shrink-0 ml-2"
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
                        photoTarget.onPatch({
                          rotation: (((photoTarget.rotation + 90) % 360) as RotationDegrees),
                        })
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5 text-amber-700" />
                      Rotate 90° ({photoTarget.rotation}°)
                    </button>
                  </div>

                  {/* Frame Border */}
                  <div className="pt-3 border-t border-stone-200 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="photo-border-width" className="font-medium text-stone-700">
                        Frame Border
                      </label>
                      <span className="font-mono-tabular text-stone-500">
                        {photoTarget.borderWidthIn === 0
                          ? 'None'
                          : `${photoTarget.borderWidthIn.toFixed(2)}"`}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        id="photo-border-width"
                        type="range"
                        min={0}
                        max={0.2}
                        step={0.02}
                        value={photoTarget.borderWidthIn}
                        onChange={(e) =>
                          photoTarget.onPatch({ borderWidthIn: Number(e.target.value) })
                        }
                        className="flex-1 accent-amber-700"
                      />
                      <ColorSwatchPicker
                        ariaLabel="Photo border color"
                        value={photoTarget.borderColor}
                        onChange={(hex) => photoTarget.onPatch({ borderColor: hex })}
                      />
                    </div>
                    <ApplyToAllButton
                      singular="photo box"
                      plural="photo boxes"
                      sectionName={photoTargetSectionName}
                      allowSectionApply={photoAllowSectionApply}
                      allowChapterTitlesApply={photoAllowChapterTitlesApply}
                      onApply={(scope) =>
                        photoTarget.onApplyStyle(
                          {
                            borderWidthIn: photoTarget.borderWidthIn,
                            borderColor: photoTarget.borderColor,
                          },
                          scope
                        )
                      }
                    />
                  </div>

                  {/* Corner Radius */}
                  <div className="pt-3 border-t border-stone-200 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="photo-corner-radius" className="font-medium text-stone-700">
                        Corner Radius
                      </label>
                      <span className="font-mono-tabular text-stone-500">
                        {(photoTarget.cornerRadiusIn ?? 0) === 0
                          ? 'Sharp'
                          : `${(photoTarget.cornerRadiusIn ?? 0).toFixed(2)}"`}
                      </span>
                    </div>
                    <input
                      id="photo-corner-radius"
                      type="range"
                      min={0}
                      max={0.4}
                      step={0.02}
                      value={photoTarget.cornerRadiusIn ?? 0}
                      onChange={(e) =>
                        photoTarget.onPatch({ cornerRadiusIn: Number(e.target.value) })
                      }
                      className="w-full accent-amber-700"
                    />
                    <ApplyToAllButton
                      singular="photo box"
                      plural="photo boxes"
                      sectionName={photoTargetSectionName}
                      allowSectionApply={photoAllowSectionApply}
                      allowChapterTitlesApply={photoAllowChapterTitlesApply}
                      onApply={(scope) =>
                        photoTarget.onApplyStyle(
                          { cornerRadiusIn: photoTarget.cornerRadiusIn ?? 0 },
                          scope
                        )
                      }
                    />
                  </div>

                  {/* Drop Shadow */}
                  <div className="pt-3 border-t border-stone-200 space-y-2">
                    <span className="block text-xs font-medium text-stone-700">Photo Shadow</span>
                    <div className="grid grid-cols-3 gap-1 p-0.5 bg-stone-100 rounded-lg">
                      {(
                        [
                          { id: 'none', label: 'None' },
                          { id: 'soft', label: 'Soft' },
                          { id: 'lifted', label: 'Lifted' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => photoTarget.onPatch({ shadow: opt.id })}
                          className={`py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                            (photoTarget.shadow ?? 'none') === opt.id
                              ? 'bg-white text-stone-900 shadow-xs'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <ApplyToAllButton
                      singular="photo box"
                      plural="photo boxes"
                      sectionName={photoTargetSectionName}
                      allowSectionApply={photoAllowSectionApply}
                      allowChapterTitlesApply={photoAllowChapterTitlesApply}
                      onApply={(scope) =>
                        photoTarget.onApplyStyle(
                          { shadow: photoTarget.shadow ?? 'none' },
                          scope
                        )
                      }
                    />
                  </div>

                  {/* Linked Caption Controls (Single-Page Photo Boxes) */}
                  {photoTarget.linkedCaptionId && photoTarget.onUnlinkCaption && (
                    <div className="pt-3 border-t border-stone-200 space-y-2">
                      <p className="text-xs font-semibold text-stone-800">Linked Caption</p>
                      <button
                        type="button"
                        onClick={photoTarget.onUnlinkCaption}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-medium text-stone-800 cursor-pointer"
                      >
                        <Unlink className="w-3.5 h-3.5 text-amber-700" />
                        Unlink Caption
                      </button>
                      <button
                        type="button"
                        onClick={() => photoTarget.onDelete(true)}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Photo &amp; Caption
                      </button>
                    </div>
                  )}

                  {/* Remove Photo & Delete Photo Box */}
                  <div className="pt-3 border-t border-stone-200 space-y-2">
                    <button
                      type="button"
                      data-testid="remove-photo-from-box-btn"
                      disabled={!photoTarget.photoId}
                      onClick={() => photoTarget.onRemovePhoto()}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-medium text-stone-700 transition-colors cursor-pointer"
                    >
                      <ImageOff className="w-3.5 h-3.5 text-stone-500" />
                      Remove Photo from Photo Box
                    </button>
                    <button
                      type="button"
                      onClick={() => photoTarget.onDelete(false)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 hover:border-red-300 hover:bg-red-50 hover:text-red-700 text-xs font-medium text-stone-700 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Photo Box
                    </button>
                  </div>
                </div>
              );
            })()}
            {!selectedSpanned && activePage && selectedElement?.type === 'text' ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-stone-900">Text Box</h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Edit on the canvas or in the box below.
                    </p>
                  </div>
                  <ScopedLockButton
                    isLocked={Boolean(
                      selectedElement.locked || activeBook.locks?.lockAllText
                    )}
                    labelLocked="Unlock…"
                    labelUnlocked="Lock…"
                    singular="text box"
                    plural="text boxes"
                    sectionName={activeSectionName}
                    allowSectionApply={activeAllowSectionApply}
                    allowChapterTitlesApply={activeAllowChapterTitlesApply}
                    onApplyLock={(nextLocked, scope) =>
                      setElementLockScope(activePage.id, selectedElement.id, nextLocked, scope)
                    }
                  />
                </div>

                {/* Dual Sidebar Text Editor */}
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
                    placeholder={selectedElement.placeholder || 'Type caption or story…'}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-600/30 disabled:bg-stone-100 disabled:text-stone-400 resize-y"
                  />
                </div>

                {/* Font Family */}
                <div className="pt-3 border-t border-stone-200 space-y-2">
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
                  <ApplyToAllButton
                    singular="text box"
                    plural="text boxes"
                    sectionName={activeSectionName}
                    allowSectionApply={activeAllowSectionApply}
                    allowChapterTitlesApply={activeAllowChapterTitlesApply}
                    onApply={(scope) =>
                      applyElementStyleToScope(
                        activePage.id,
                        selectedElement.id,
                        'text',
                        { fontFamily: selectedElement.fontFamily },
                        scope
                      )
                    }
                  />
                </div>

                {/* Font Size */}
                <div className="pt-3 border-t border-stone-200 space-y-1.5">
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
                  <ApplyToAllButton
                    singular="text box"
                    plural="text boxes"
                    sectionName={activeSectionName}
                    allowSectionApply={activeAllowSectionApply}
                    allowChapterTitlesApply={activeAllowChapterTitlesApply}
                    onApply={(scope) =>
                      applyElementStyleToScope(
                        activePage.id,
                        selectedElement.id,
                        'text',
                        { fontSizePt: selectedElement.fontSizePt },
                        scope
                      )
                    }
                  />
                </div>

                {/* Style & Alignment */}
                <div className="pt-3 border-t border-stone-200 space-y-2">
                  <span className="block text-xs font-semibold text-stone-700">
                    Style &amp; Alignment
                  </span>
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
                  <ApplyToAllButton
                    singular="text box"
                    plural="text boxes"
                    sectionName={activeSectionName}
                    allowSectionApply={activeAllowSectionApply}
                    allowChapterTitlesApply={activeAllowChapterTitlesApply}
                    onApply={(scope) =>
                      applyElementStyleToScope(
                        activePage.id,
                        selectedElement.id,
                        'text',
                        {
                          bold: selectedElement.bold,
                          italic: selectedElement.italic,
                          underline: selectedElement.underline,
                          align: selectedElement.align,
                        },
                        scope
                      )
                    }
                  />
                </div>

                {/* Text Color */}
                <div className="pt-3 border-t border-stone-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="text-color-picker" className="text-xs font-medium text-stone-700">
                      Text Color
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono-tabular text-stone-500">
                        {selectedElement.color}
                      </span>
                      <ColorSwatchPicker
                        ariaLabel="Text color"
                        value={selectedElement.color}
                        onChange={(hex) =>
                          updateElement(activePage.id, selectedElement.id, (el) =>
                            el.type === 'text' ? { ...el, color: hex } : el
                          )
                        }
                      />
                    </div>
                  </div>
                  <ApplyToAllButton
                    singular="text box"
                    plural="text boxes"
                    sectionName={activeSectionName}
                    allowSectionApply={activeAllowSectionApply}
                    allowChapterTitlesApply={activeAllowChapterTitlesApply}
                    onApply={(scope) =>
                      applyElementStyleToScope(
                        activePage.id,
                        selectedElement.id,
                        'text',
                        { color: selectedElement.color },
                        scope
                      )
                    }
                  />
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
                        <ColorSwatchPicker
                          ariaLabel="Text box background color"
                          size="sm"
                          value={selectedElement.backgroundColor ?? '#FFFFFF'}
                          onChange={(hex) =>
                            updateElement(activePage.id, selectedElement.id, (el) =>
                              el.type === 'text'
                                ? {
                                    ...el,
                                    backgroundColor: hex,
                                    backgroundOpacity:
                                      (el.backgroundOpacity ?? 0) === 0 ? 0.85 : el.backgroundOpacity,
                                  }
                                : el
                            )
                          }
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
                        <ColorSwatchPicker
                          ariaLabel="Text box border color"
                          size="sm"
                          value={selectedElement.borderColor ?? theme.borderDefault}
                          onChange={(hex) =>
                            updateElement(activePage.id, selectedElement.id, (el) =>
                              el.type === 'text' ? { ...el, borderColor: hex } : el
                            )
                          }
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

                  <ApplyToAllButton
                    singular="text box"
                    plural="text boxes"
                    sectionName={activeSectionName}
                    allowSectionApply={activeAllowSectionApply}
                    allowChapterTitlesApply={activeAllowChapterTitlesApply}
                    onApply={(scope) =>
                      applyElementStyleToScope(
                        activePage.id,
                        selectedElement.id,
                        'text',
                        {
                          backgroundColor: selectedElement.backgroundColor,
                          backgroundOpacity: selectedElement.backgroundOpacity ?? 0,
                          borderWidthIn: selectedElement.borderWidthIn ?? 0,
                          borderColor: selectedElement.borderColor,
                          paddingIn: selectedElement.paddingIn ?? 0.04,
                        },
                        scope
                      )
                    }
                  />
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
            ) : !selectedSpanned && !(activePage && selectedElement?.type === 'photo') ? (
              <div className="py-12 px-4 text-center space-y-2">
                <ImageIcon className="w-8 h-8 text-stone-300 mx-auto" />
                <p className="text-sm font-medium text-stone-700">No element selected</p>
                <p className="text-xs text-stone-500 leading-relaxed">
                  Click any photo box, spanned spread image, or text box on the canvas to adjust crop, DPI, borders, locks, or typography.
                </p>
              </div>
            ) : null}
              </>
            )}
          </>
        )}

        {/* === THEME TAB === */}
        {inspectorTab === 'theme' && (
          <div className="space-y-4">
            {/* Active Book Theme Summary Card */}
            <div className="rounded-xl border border-stone-200 overflow-hidden bg-white">
              <div
                className="px-3.5 py-3 flex items-center justify-between gap-2"
                style={{ backgroundColor: theme.pageBg, color: theme.textPrimary }}
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider opacity-70">
                    Active Book Theme
                  </p>
                  <p
                    className="text-sm font-semibold truncate"
                    style={{ fontFamily: theme.headingFont }}
                  >
                    {theme.name}
                  </p>
                  <p
                    className="text-[11px] opacity-80 truncate"
                    style={{ fontFamily: theme.bodyFont }}
                  >
                    {theme.headingFont} · {theme.bodyFont}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {[theme.coverBg, theme.pageBg, theme.accent, theme.textPrimary].map((hex, i) => (
                    <span
                      key={i}
                      className="w-4 h-4 rounded-full border border-stone-300/80 shadow-2xs"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              <div className="px-3.5 py-2 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-2">
                <span className="text-[11px] text-stone-600 truncate">
                  Style:{' '}
                  <strong className="text-stone-900 capitalize">
                    {activeBook.themeSelection?.templateFamilyId ?? 'basic'}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => openCreationDialog('theme')}
                  className="text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer shrink-0"
                >
                  Open Theme Studio →
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-stone-900">Quick Theme Presets</h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Switch a single page or apply a preset across a section or the entire book.
              </p>
            </div>

            <div className="space-y-2.5">
              {THEME_OPTIONS.map((id) => {
                const t = BOOK_THEMES[id];
                const active = selectedThemeId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setSelectedThemeId(id);
                      if (activePage) {
                        switchTheme(id, 'page', activePage.id);
                      } else {
                        switchTheme(id, 'book');
                      }
                    }}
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

            <ApplyToAllButton
              singular="page"
              plural="pages"
              sectionName={activeSectionName}
              allowSectionApply={activeAllowSectionApply}
              allowChapterTitlesApply={activeAllowChapterTitlesApply}
              selectedSpreadCount={selectedSpreadCount}
              onApply={(scope) =>
                switchTheme(selectedThemeId, scope, activePage?.id)
              }
            />
          </div>
        )}
      </div>
    </aside>
  );
};
