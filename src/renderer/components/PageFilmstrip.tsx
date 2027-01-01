import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Copy,
  Trash2,
  MoreVertical,
  LayoutGrid,
  ArrowLeftRight,
  Check,
  X,
} from 'lucide-react';
import type { BookPage, PhotoAsset } from '../uiTypes';
import { BLURB_FORMATS, buildSpreads } from '../lib/blurbSpecs';
import { resolvePageSectionContexts } from '../lib/chapterSections';
import { computeDeletePlan } from '../lib/pageDeletion';
import { getEffectiveBookTheme } from '../lib/themesAndTemplates';
import { useDevLayoutPrefs } from '../lib/devLayoutPrefs';
import { useDevMode } from '../lib/devMode';
import { useBookStore } from '../store/bookStore';
import { MiniPagePreview, MiniSpannedPhotosOverlay } from './MiniPagePreview';
import { MiniCoverPreview } from './MiniCoverPreview';

const SPREAD_OVERSCAN = 10; // Generous overscan left & right so scrolling across 200+ pages stays smooth
const FILMSTRIP_SIZE_STORAGE_KEY = 'booksmith.filmstripSizePreset.v1';

type FilmstripSizePreset = 'sm' | 'md' | 'lg';
const FILMSTRIP_THUMB_HEIGHTS: Record<FilmstripSizePreset, number> = {
  sm: 52,
  md: 76,
  lg: 108,
};

function readInitialFilmstripSize(): FilmstripSizePreset {
  if (typeof window === 'undefined') return 'md';
  try {
    const raw = window.localStorage.getItem(FILMSTRIP_SIZE_STORAGE_KEY);
    if (raw === 'sm' || raw === 'md' || raw === 'lg') return raw;
  } catch {
    // ignore
  }
  return 'md';
}

interface PageFilmstripProps {
  onOpenOrganizePages?: () => void;
}

interface PendingDeleteConfirm {
  kind: 'page' | 'spread';
  basePageIds: string[];
}

interface DraggedFilmstripPage {
  spreadIndex: number;
  side: 'left' | 'right';
  pageId: string;
  pageIndex: number;
}

export const PageFilmstrip: React.FC<PageFilmstripProps> = ({ onOpenOrganizePages }) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const activeSpreadIndex = useBookStore((s) => s.activeSpreadIndex);
  const selectedSpreadIndices = useBookStore((s) => s.selectedSpreadIndices);
  const activePageId = useBookStore((s) => s.activePageId);
  const setActiveSpread = useBookStore((s) => s.setActiveSpread);
  const selectSpreadRange = useBookStore((s) => s.selectSpreadRange);
  const toggleSpreadSelection = useBookStore((s) => s.toggleSpreadSelection);
  const clearSpreadSelection = useBookStore((s) => s.clearSpreadSelection);
  const addPage = useBookStore((s) => s.addPage);
  const addSpread = useBookStore((s) => s.addSpread);
  const duplicatePage = useBookStore((s) => s.duplicatePage);
  const duplicateSpread = useBookStore((s) => s.duplicateSpread);
  const deletePages = useBookStore((s) => s.deletePages);
  const swapSpreadPages = useBookStore((s) => s.swapSpreadPages);
  const reorderPages = useBookStore((s) => s.reorderPages);
  const [devMode] = useDevMode();
  const [devLayoutPrefs] = useDevLayoutPrefs();

  const [pageActionMode, setPageActionMode] = useState<'add' | 'duplicate' | 'delete'>('add');
  const [pageActionTarget, setPageActionTarget] = useState<'page' | 'spread'>('page');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteConfirm | null>(null);
  const [includeAllBlankOnDelete, setIncludeAllBlankOnDelete] = useState(false);
  const [draggedPage, setDraggedPage] = useState<DraggedFilmstripPage | null>(null);
  const [dropTargetPageId, setDropTargetPageId] = useState<string | null>(null);
  const [filmstripSize, setFilmstripSize] = useState<FilmstripSizePreset>(readInitialFilmstripSize);

  const handleSelectFilmstripSize = (next: FilmstripSizePreset) => {
    setFilmstripSize(next);
    try {
      window.localStorage?.setItem(FILMSTRIP_SIZE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const stripRef = useRef<HTMLDivElement>(null);
  const didInitialCenterRef = useRef(false);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(1100);

  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const updateWidth = () => setViewportWidth(el.clientWidth || 1100);
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const spreads = useMemo(
    () => (activeBook ? buildSpreads(activeBook.pages) : []),
    [activeBook]
  );

  const pageIndexById = useMemo(
    () => new Map((activeBook?.pages ?? []).map((p, idx) => [p.id, idx])),
    [activeBook]
  );

  const sectionContextsById = useMemo(() => {
    if (!activeBook) return new Map<string, ReturnType<typeof resolvePageSectionContexts>[number]>();
    return new Map(resolvePageSectionContexts(activeBook.pages).map((ctx) => [ctx.pageId, ctx]));
  }, [activeBook]);

  const photoMap = useMemo(
    () =>
      new Map<string, PhotoAsset>(
        (activeBook?.photos ?? []).map((p) => [p.id, p])
      ),
    [activeBook]
  );

  const showOrganizeInStrip = Boolean(onOpenOrganizePages);

  const formatForScroll = activeBook ? BLURB_FORMATS[activeBook.formatId] : null;
  const showFilmstripScaleControls = devMode && devLayoutPrefs.filmstripScaleControls;
  const thumbH = showFilmstripScaleControls
    ? FILMSTRIP_THUMB_HEIGHTS[filmstripSize]
    : FILMSTRIP_THUMB_HEIGHTS.md;
  const itemPitchForScroll = formatForScroll
    ? Math.round((formatForScroll.trimWidthIn / formatForScroll.trimHeightIn) * thumbH) * 2 + 28
    : 164;

  // Automatically center the active spread in the bottom filmstrip
  useEffect(() => {
    const el = stripRef.current;
    if (!el || spreads.length === 0) return;
    const pos = spreads.findIndex((s) => s.index === activeSpreadIndex);
    if (pos < 0) return;

    const currentViewport = el.clientWidth || viewportWidth;
    const targetLeft = Math.max(
      0,
      Math.round(pos * itemPitchForScroll - (currentViewport - itemPitchForScroll) / 2)
    );
    const behavior: ScrollBehavior = didInitialCenterRef.current ? 'smooth' : 'auto';
    didInitialCenterRef.current = true;
    el.scrollTo({ left: targetLeft, behavior });
    setScrollLeft(targetLeft);
  }, [activeSpreadIndex, spreads.length, itemPitchForScroll, viewportWidth]);

  if (!activeBook) return null;

  const format = BLURB_FORMATS[activeBook.formatId];
  const theme = getEffectiveBookTheme(activeBook);
  const thumbW = Math.round((format.trimWidthIn / format.trimHeightIn) * thumbH);
  const itemPitchPx = thumbW * 2 + 28;

  // Horizontal overscanned windowing for 200+ page books
  const useWindowing = spreads.length > 30;
  const startIdx = useWindowing
    ? Math.max(0, Math.floor(scrollLeft / itemPitchPx) - SPREAD_OVERSCAN)
    : 0;
  const visibleCount = useWindowing
    ? Math.ceil(viewportWidth / itemPitchPx) + SPREAD_OVERSCAN * 2
    : spreads.length;
  const endIdx = Math.min(spreads.length, startIdx + visibleCount);
  const visibleSpreads = spreads.slice(startIdx, endIdx);
  const leftSpacerPx = startIdx * itemPitchPx;
  const rightSpacerPx = Math.max(0, (spreads.length - endIdx) * itemPitchPx);

  const renderMiniPage = (
    page: BookPage | null,
    dragProps?: {
      spreadIndex: number;
      side: 'left' | 'right';
      pageNumber: number | null;
      sameSpreadPair: { leftPageId: string; rightPageId: string } | null;
    }
  ) => {
    if (!page) {
      return (
        <div
          style={{ width: thumbW, height: thumbH }}
          className="bg-stone-200/80 border border-stone-300/60"
        />
      );
    }

    const pageIndex = pageIndexById.get(page.id) ?? -1;
    const isDraggable = Boolean(dragProps) && pageIndex >= 0;
    const isDropOver =
      isDraggable &&
      dropTargetPageId === page.id &&
      draggedPage !== null &&
      draggedPage.pageId !== page.id;
    const isDraggingThis = isDraggable && draggedPage?.pageId === page.id;

    return (
      <div
        data-testid={`filmstrip-page-${page.id}`}
        draggable={isDraggable}
        title={
          isDraggable
            ? `Page ${dragProps!.pageNumber} — drag to swap within spread or move to another spread`
            : undefined
        }
        onDragStart={
          isDraggable && dragProps
            ? (e) => {
                e.stopPropagation();
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('application/x-booksmith-filmstrip-page', page.id);
                setDraggedPage({
                  spreadIndex: dragProps.spreadIndex,
                  side: dragProps.side,
                  pageId: page.id,
                  pageIndex,
                });
              }
            : undefined
        }
        onDragOver={
          isDraggable
            ? (e) => {
                if (draggedPage && draggedPage.pageId !== page.id) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setDropTargetPageId(page.id);
                }
              }
            : undefined
        }
        onDragLeave={
          isDraggable
            ? () => {
                if (dropTargetPageId === page.id) {
                  setDropTargetPageId(null);
                }
              }
            : undefined
        }
        onDrop={
          isDraggable && dragProps
            ? (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (draggedPage && draggedPage.pageId !== page.id) {
                  if (
                    draggedPage.spreadIndex === dragProps.spreadIndex &&
                    dragProps.sameSpreadPair
                  ) {
                    swapSpreadPages(
                      dragProps.sameSpreadPair.leftPageId,
                      dragProps.sameSpreadPair.rightPageId
                    );
                  } else if (draggedPage.pageIndex >= 0 && pageIndex >= 0) {
                    reorderPages(draggedPage.pageIndex, pageIndex);
                  }
                }
                setDraggedPage(null);
                setDropTargetPageId(null);
              }
            : undefined
        }
        onDragEnd={() => {
          setDraggedPage(null);
          setDropTargetPageId(null);
        }}
        style={{
          width: thumbW,
          height: thumbH,
        }}
        className={`relative overflow-hidden border transition-all ${
          isDropOver
            ? 'border-amber-600 ring-2 ring-amber-500 ring-inset z-10'
            : 'border-stone-300/70'
        } ${isDraggingThis ? 'opacity-45' : ''} ${
          isDraggable ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <MiniPagePreview
          page={page}
          side={dragProps?.side ?? 'right'}
          pageNumber={dragProps?.pageNumber ?? null}
          trimWidthIn={format.trimWidthIn}
          trimHeightIn={format.trimHeightIn}
          safeMarginIn={format.safeMarginIn}
          theme={theme}
          photoMap={photoMap}
          defaultMarginSlots={activeBook.defaultMarginSlots}
          bookTitle={activeBook.title}
          bookSubtitle={activeBook.subtitle}
          bookAuthor={activeBook.author}
          sectionDisplayLabel={sectionContextsById.get(page.id)?.displayLabel}
          widthPx={thumbW}
          heightPx={thumbH}
        />

        {isDropOver && (
          <div className="absolute inset-0 bg-amber-500/20 flex items-center justify-center pointer-events-none z-30">
            <span className="p-1 rounded-full bg-amber-700 text-white shadow-xs">
              <ArrowLeftRight className="w-3 h-3" />
            </span>
          </div>
        )}
      </div>
    );
  };

  const navHeightClass =
    thumbH <= 52 ? 'h-32' : thumbH <= 76 ? 'h-36' : 'h-44';
  const selectedSpreadSet = new Set(selectedSpreadIndices);
  const hasMultiSpreadSelection = selectedSpreadIndices.length > 1;

  return (
    <nav
      aria-label="Page Filmstrip"
      className={`${navHeightClass} shrink-0 bg-white border-t border-stone-200 px-4 flex items-center gap-3 relative select-none`}
    >
      {hasMultiSpreadSelection && (
        <div
          data-testid="filmstrip-multi-select-banner"
          className="absolute -top-7 left-4 z-30 inline-flex items-center gap-2 px-2.5 py-1 rounded-t-lg border border-b-0 border-amber-300 bg-amber-50 text-[11px] font-medium text-amber-950 shadow-xs"
        >
          <span>
            <strong>{selectedSpreadIndices.length}</strong> spreads selected
            <span className="text-amber-800/80 ml-1">
              — use Apply to all… in Page, Layout, or Theme
            </span>
          </span>
          <button
            type="button"
            onClick={clearSpreadSelection}
            title="Clear multi-spread selection"
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white border border-amber-300 hover:bg-amber-100 text-[10px] font-semibold text-amber-900 cursor-pointer"
          >
            <X className="w-2.5 h-2.5" />
            Clear
          </button>
        </div>
      )}

      <div
        ref={stripRef}
        onScroll={(e) => {
          if (useWindowing) setScrollLeft(e.currentTarget.scrollLeft);
        }}
        className="flex-1 flex items-center gap-3 overflow-x-auto studio-scroll py-2"
      >
        {leftSpacerPx > 0 && (
          <div style={{ width: leftSpacerPx }} className="shrink-0" aria-hidden="true" />
        )}

        {visibleSpreads.map((spread) => {
          const isActive = spread.index === activeSpreadIndex;
          const isMultiSelected = hasMultiSpreadSelection && selectedSpreadSet.has(spread.index);

          if (spread.kind === 'cover') {
            return (
              <button
                key="cover"
                type="button"
                onClick={() => setActiveSpread(-1)}
                className={`shrink-0 flex flex-col items-center gap-1 p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-amber-50 ring-2 ring-amber-600'
                    : 'hover:bg-stone-100'
                }`}
              >
                <div
                  style={{
                    width: thumbW,
                    height: thumbH,
                  }}
                  className="relative rounded-r-[3px] rounded-l-[1px] overflow-hidden shadow-xs border border-stone-400/50"
                >
                  <MiniCoverPreview
                    title={activeBook.title}
                    subtitle={activeBook.subtitle}
                    author={activeBook.author}
                    formatId={activeBook.formatId}
                    coverType={activeBook.coverType}
                    pageCount={activeBook.pages.length}
                    cover={activeBook.cover}
                    theme={theme}
                    photoMap={photoMap}
                    widthPx={thumbW}
                    heightPx={thumbH}
                    showBindingCues
                  />
                </div>
                <span className="text-[11px] font-semibold text-stone-800 whitespace-nowrap">
                  Cover
                </span>
              </button>
            );
          }

          const label =
            spread.kind === 'single-right'
              ? 'Page 1'
              : spread.kind === 'single-left'
              ? `Page ${spread.leftPageNumber}`
              : `${spread.leftPageNumber}–${spread.rightPageNumber}`;

          const leftCtx = spread.leftPage ? sectionContextsById.get(spread.leftPage.id) : null;
          const rightCtx = spread.rightPage ? sectionContextsById.get(spread.rightPage.id) : null;

          const sectionBadge =
            spread.leftPage?.section === 'subsection'
              ? leftCtx?.chapterTitle || 'Chapter'
              : spread.rightPage?.section === 'subsection'
              ? rightCtx?.chapterTitle || 'Chapter'
              : spread.leftPage?.section === 'toc' || spread.rightPage?.section === 'toc'
              ? 'TOC'
              : spread.rightPage?.section === 'copyright'
              ? 'Copyright'
              : leftCtx?.chapterTitle || rightCtx?.chapterTitle || null;

          const spannedOnThisSpread =
            spread.kind === 'spread' && spread.leftPage && spread.rightPage
              ? activeBook.spannedPhotos.filter(
                  (sp) =>
                    sp.leftPageId === spread.leftPage!.id &&
                    sp.rightPageId === spread.rightPage!.id
                )
              : [];

          const isTwoPageSpread =
            spread.kind === 'spread' && Boolean(spread.leftPage) && Boolean(spread.rightPage);

          return (
            <div
              key={`spread-${spread.index}`}
              role="button"
              tabIndex={0}
              aria-label={`Select spread ${label}`}
              aria-pressed={isActive || isMultiSelected}
              data-testid={`filmstrip-spread-${spread.index}`}
              title="Click to open · Shift+Click to select a range · Cmd/Ctrl+Click to toggle selection"
              onClick={(e) => {
                if (e.shiftKey) {
                  e.preventDefault();
                  selectSpreadRange(spread.index);
                } else if (e.metaKey || e.ctrlKey) {
                  e.preventDefault();
                  toggleSpreadSelection(spread.index);
                } else {
                  setActiveSpread(spread.index);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (e.shiftKey) {
                    selectSpreadRange(spread.index);
                  } else if (e.metaKey || e.ctrlKey) {
                    toggleSpreadSelection(spread.index);
                  } else {
                    setActiveSpread(spread.index);
                  }
                }
              }}
              className={`relative shrink-0 flex flex-col items-center gap-1 p-1.5 rounded-lg transition-colors cursor-pointer ${
                isMultiSelected
                  ? isActive
                    ? 'bg-amber-100/90 ring-2 ring-amber-600'
                    : 'bg-amber-50/95 ring-2 ring-amber-500/80'
                  : isActive
                  ? 'bg-amber-50 ring-2 ring-amber-600'
                  : 'hover:bg-stone-100'
              }`}
            >
              {isMultiSelected && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-1 z-30 w-4 h-4 rounded-full bg-amber-600 text-white flex items-center justify-center shadow-xs"
                >
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              )}
              <div className="relative flex shadow-xs rounded-[2px] overflow-hidden">
                {renderMiniPage(
                  spread.leftPage,
                  spread.leftPage
                    ? {
                        spreadIndex: spread.index,
                        side: 'left',
                        pageNumber: spread.leftPageNumber,
                        sameSpreadPair:
                          isTwoPageSpread && spread.rightPage
                            ? {
                                leftPageId: spread.leftPage.id,
                                rightPageId: spread.rightPage.id,
                              }
                            : null,
                      }
                    : undefined
                )}
                {renderMiniPage(
                  spread.rightPage,
                  spread.rightPage
                    ? {
                        spreadIndex: spread.index,
                        side: 'right',
                        pageNumber: spread.rightPageNumber,
                        sameSpreadPair:
                          isTwoPageSpread && spread.leftPage
                            ? {
                                leftPageId: spread.leftPage.id,
                                rightPageId: spread.rightPage.id,
                              }
                            : null,
                      }
                    : undefined
                )}
                {spannedOnThisSpread.length > 0 && (
                  <MiniSpannedPhotosOverlay
                    spannedPhotos={spannedOnThisSpread}
                    trimWidthIn={format.trimWidthIn}
                    trimHeightIn={format.trimHeightIn}
                    spreadWidthPx={thumbW * 2}
                    spreadHeightPx={thumbH}
                    theme={theme}
                    photoMap={photoMap}
                  />
                )}
              </div>
              <div className="flex items-center gap-1 max-w-[152px]">
                <span className="text-[11px] font-medium text-stone-700 font-mono-tabular whitespace-nowrap">
                  {label}
                </span>
                {sectionBadge && (
                  <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-stone-200 text-stone-700 truncate max-w-[74px]">
                    {sectionBadge}
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {rightSpacerPx > 0 && (
          <div style={{ width: rightSpacerPx }} className="shrink-0" aria-hidden="true" />
        )}
      </div>

      {/* Right-Edge Stacked Controls: Organize Pages (when in Filmstrip mode) + Page/Spread Action Split Button */}
      {(() => {
        const curSpread = spreads.find((s) => s.index === activeSpreadIndex);
        const isCover = !curSpread || curSpread.kind === 'cover';
        const canExecute =
          pageActionMode === 'add'
            ? true
            : pageActionMode === 'duplicate'
            ? !isCover && Boolean(activePageId || curSpread?.leftPage || curSpread?.rightPage)
            : !isCover &&
              (pageActionTarget === 'page'
                ? activeBook.pages.length > 2 && Boolean(activePageId)
                : activeBook.pages.length > 4);

        const handleExecute = () => {
          if (!canExecute) return;
          if (pageActionMode === 'add') {
            if (pageActionTarget === 'page') {
              addPage('body', activePageId ?? undefined, true);
            } else {
              // Always append new spread AFTER the active spread (never split between its left & right pages)
              const afterSpreadPageId =
                curSpread && curSpread.kind !== 'cover'
                  ? curSpread.rightPage?.id ?? curSpread.leftPage?.id ?? undefined
                  : undefined;
              addSpread(afterSpreadPageId);
            }
          } else if (pageActionMode === 'duplicate') {
            if (pageActionTarget === 'page' && activePageId) {
              duplicatePage(activePageId);
            } else if (curSpread && curSpread.kind !== 'cover') {
              duplicateSpread(curSpread.leftPage?.id ?? null, curSpread.rightPage?.id ?? null);
            }
          } else if (pageActionMode === 'delete') {
            if (pageActionTarget === 'page' && activePageId) {
              setIncludeAllBlankOnDelete(false);
              setPendingDelete({
                kind: 'page',
                basePageIds: [activePageId],
              });
            } else if (curSpread && curSpread.kind !== 'cover') {
              const ids = [curSpread.leftPage?.id, curSpread.rightPage?.id].filter(
                (id): id is string => Boolean(id)
              );
              if (ids.length > 0) {
                setIncludeAllBlankOnDelete(false);
                setPendingDelete({
                  kind: 'spread',
                  basePageIds: ids,
                });
              }
            }
          }
        };

        const actionLabel =
          pageActionMode === 'add'
            ? `Add Blank ${pageActionTarget === 'page' ? 'Page' : 'Spread'}`
            : pageActionMode === 'duplicate'
            ? `Duplicate ${pageActionTarget === 'page' ? 'Page' : 'Spread'}`
            : `Delete ${pageActionTarget === 'page' ? 'Page' : 'Spread'}`;

        const buttonText =
          pageActionMode === 'add'
            ? `Add ${pageActionTarget === 'page' ? 'Page' : 'Spread'}`
            : pageActionMode === 'duplicate'
            ? `Duplicate ${pageActionTarget === 'page' ? 'Page' : 'Spread'}`
            : `Delete ${pageActionTarget === 'page' ? 'Page' : 'Spread'}`;

        return (
          <div className="relative shrink-0 flex flex-col justify-center gap-1.5 pl-3 border-l border-stone-200">
            {showFilmstripScaleControls && (
              <div
                role="group"
                aria-label="Filmstrip thumbnail size"
                className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-stone-100 border border-stone-200"
              >
                {(
                  [
                    { id: 'sm', label: 'Compact' },
                    { id: 'md', label: 'Medium' },
                    { id: 'lg', label: 'Large' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectFilmstripSize(preset.id)}
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                      filmstripSize === preset.id
                        ? 'bg-white text-amber-900 shadow-xs'
                        : 'text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
            {showOrganizeInStrip && onOpenOrganizePages && (
              <button
                type="button"
                onClick={onOpenOrganizePages}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-stone-500" />
                Organize Pages
              </button>
            )}

            <div className="inline-flex items-stretch rounded-xl overflow-hidden shadow-xs">
              {/* Primary Action Button */}
              <button
                type="button"
                disabled={!canExecute}
                onClick={handleExecute}
                title={actionLabel}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed rounded-l-xl ${
                  pageActionMode === 'delete'
                    ? 'border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700'
                    : 'border-amber-400 bg-amber-50/80 hover:bg-amber-100 text-amber-900'
                }`}
              >
                {pageActionMode === 'add' ? (
                  <Plus className="w-4 h-4" />
                ) : pageActionMode === 'duplicate' ? (
                  <Copy className="w-3.5 h-3.5" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{buttonText}</span>
              </button>

              {/* Compact icon-only button opening popup with Add/Dup/Del & Page/Spread toggles */}
              <button
                type="button"
                onClick={() => setMoreMenuOpen((v) => !v)}
                title="Change action (Add / Duplicate / Delete · Page / Spread)"
                aria-label="More page actions"
                aria-expanded={moreMenuOpen}
                className={`inline-flex items-center justify-center w-7 border border-l-0 rounded-r-xl transition-colors cursor-pointer ${
                  moreMenuOpen
                    ? 'border-amber-500 bg-amber-100 text-amber-900'
                    : pageActionMode === 'delete'
                    ? 'border-rose-300 bg-rose-50/60 hover:bg-rose-100 text-rose-700'
                    : 'border-amber-400 bg-amber-50/40 hover:bg-amber-100 text-amber-800'
                }`}
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
            </div>

            {moreMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setMoreMenuOpen(false)}
                />
                <div
                  role="dialog"
                  aria-label="Configure page action"
                  className="absolute bottom-full right-0 mb-2 w-56 bg-white rounded-xl border border-stone-200 shadow-xl p-3 z-40 space-y-2.5"
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                    Action Mode
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-stone-100 border border-stone-200">
                    {(
                      [
                        { id: 'add', label: 'Add' },
                        { id: 'duplicate', label: 'Duplicate' },
                        { id: 'delete', label: 'Delete' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPageActionMode(m.id)}
                        className={`py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                          pageActionMode === m.id
                            ? m.id === 'delete'
                              ? 'bg-rose-600 text-white shadow-xs'
                              : 'bg-white text-stone-900 shadow-xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 pt-0.5">
                    Target
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-stone-100 border border-stone-200">
                    {(
                      [
                        { id: 'page', label: 'Page' },
                        { id: 'spread', label: 'Spread' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setPageActionTarget(t.id)}
                        className={`py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                          pageActionTarget === t.id
                            ? 'bg-white text-stone-900 shadow-xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setMoreMenuOpen(false)}
                      className="px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-medium cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        );
      })()}

      {/* Delete Page / Spread Confirmation Dialog */}
      {pendingDelete && (() => {
        const plan = computeDeletePlan(
          activeBook.pages,
          activeBook.spannedPhotos,
          pendingDelete.basePageIds,
          includeAllBlankOnDelete
        );
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-delete-page-title"
            className="fixed inset-0 z-50 bg-stone-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl max-w-sm w-full p-5 space-y-4">
              <div className="space-y-1">
                <h3
                  id="confirm-delete-page-title"
                  className="font-display text-lg font-semibold text-stone-900"
                >
                  {plan.title}
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  This removes{' '}
                  {plan.pageIdsToDelete.length === 1
                    ? '1 page'
                    : `${plan.pageIdsToDelete.length} pages`}{' '}
                  from your book. You can restore anytime with Undo (Ctrl+Z).
                </p>
              </div>

              <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-stone-200 bg-stone-50/80 hover:bg-stone-100/70 transition-colors cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeAllBlankOnDelete}
                  onChange={(e) => setIncludeAllBlankOnDelete(e.target.checked)}
                  className="mt-0.5 rounded border-stone-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-stone-800">
                    Delete all blank pages
                    <span className="ml-1.5 font-mono-tabular text-[11px] text-stone-500">
                      ({plan.allBlankPageIds.length} blank)
                    </span>
                  </div>
                  <div className="text-[11px] text-stone-500 leading-snug mt-0.5">
                    Includes pages with no placed photos or text.
                    {plan.clampedByMinPages && (
                      <span className="block text-amber-800 mt-0.5">
                        At least 2 interior pages must remain in the book.
                      </span>
                    )}
                  </div>
                </div>
              </label>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPendingDelete(null);
                    setIncludeAllBlankOnDelete(false);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium text-stone-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={plan.pageIdsToDelete.length === 0}
                  onClick={() => {
                    deletePages(plan.pageIdsToDelete);
                    setPendingDelete(null);
                    setIncludeAllBlankOnDelete(false);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </nav>
  );
};
