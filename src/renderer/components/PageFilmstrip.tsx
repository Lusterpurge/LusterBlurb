import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, BookOpen, Copy, Trash2, MoreVertical } from 'lucide-react';
import type { BookPage, PhotoAsset } from '../uiTypes';
import { BLURB_FORMATS, buildSpreads } from '../lib/blurbSpecs';
import { BOOK_THEMES } from '../lib/themesAndTemplates';
import { useBookStore } from '../store/bookStore';

const SPREAD_OVERSCAN = 10; // Generous overscan left & right so scrolling across 200+ pages stays smooth

export const PageFilmstrip: React.FC = () => {
  const activeBook = useBookStore((s) => s.activeBook);
  const activeSpreadIndex = useBookStore((s) => s.activeSpreadIndex);
  const activePageId = useBookStore((s) => s.activePageId);
  const setActiveSpread = useBookStore((s) => s.setActiveSpread);
  const addPage = useBookStore((s) => s.addPage);
  const addSpread = useBookStore((s) => s.addSpread);
  const duplicatePage = useBookStore((s) => s.duplicatePage);
  const duplicateSpread = useBookStore((s) => s.duplicateSpread);
  const deletePage = useBookStore((s) => s.deletePage);
  const deleteSpread = useBookStore((s) => s.deleteSpread);

  const [pageActionMode, setPageActionMode] = useState<'add' | 'duplicate' | 'delete'>('add');
  const [pageActionTarget, setPageActionTarget] = useState<'page' | 'spread'>('page');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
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

  const photoMap = useMemo(
    () =>
      new Map<string, PhotoAsset>(
        (activeBook?.photos ?? []).map((p) => [p.id, p])
      ),
    [activeBook]
  );

  const formatForScroll = activeBook ? BLURB_FORMATS[activeBook.formatId] : null;
  const itemPitchForScroll = formatForScroll
    ? Math.round((formatForScroll.trimWidthIn / formatForScroll.trimHeightIn) * 54) * 2 + 28
    : 164;

  // Automatically center the active spread in the bottom filmstrip (including when returning from Finalizing)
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
  const theme = BOOK_THEMES[activeBook.themeId];
  const thumbH = 54;
  const thumbW = Math.round((format.trimWidthIn / format.trimHeightIn) * thumbH);
  const itemPitchPx = thumbW * 2 + 28; // Spread card width + gap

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

  const renderMiniPage = (page: BookPage | null) => {
    if (!page) {
      return (
        <div
          style={{ width: thumbW, height: thumbH }}
          className="bg-stone-200/80 border border-stone-300/60"
        />
      );
    }

    return (
      <div
        style={{
          width: thumbW,
          height: thumbH,
          backgroundColor:
            page.background.mode === 'solid' || page.background.mode === 'texture'
              ? page.background.color || theme.pageBg
              : theme.pageBg,
        }}
        className="relative overflow-hidden border border-stone-300/70"
      >
        {page.elements.map((el) => {
          const style: React.CSSProperties = {
            left: `${(el.rect.x / format.trimWidthIn) * 100}%`,
            top: `${(el.rect.y / format.trimHeightIn) * 100}%`,
            width: `${(el.rect.width / format.trimWidthIn) * 100}%`,
            height: `${(el.rect.height / format.trimHeightIn) * 100}%`,
          };
          if (el.type === 'photo') {
            const asset = el.photoId ? photoMap.get(el.photoId) : null;
            return (
              <div key={el.id} style={style} className="absolute overflow-hidden bg-stone-200">
                {asset && (
                  <img
                    src={asset.thumbnailSrc}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            );
          }
          return (
            <div
              key={el.id}
              style={style}
              className="absolute bg-stone-400/35 rounded-[1px]"
            />
          );
        })}
      </div>
    );
  };

  return (
    <nav
      aria-label="Page Filmstrip"
      className="h-28 shrink-0 bg-white border-t border-stone-200 px-4 flex items-center gap-3 relative"
    >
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
          const coverPhoto = activeBook.cover.frontPhotoId
            ? photoMap.get(activeBook.cover.frontPhotoId)
            : null;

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
                    width: thumbW + 10,
                    height: thumbH,
                    backgroundColor: activeBook.cover.backgroundColor || theme.coverBg,
                  }}
                  className="relative rounded-xs overflow-hidden shadow-xs border border-stone-400/50 flex items-center justify-center"
                >
                  {coverPhoto ? (
                    <img
                      src={coverPhoto.thumbnailSrc}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <BookOpen className="w-4 h-4 text-white/70" />
                  )}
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

          const sectionBadge =
            spread.leftPage?.section === 'subsection' || spread.rightPage?.section === 'subsection'
              ? 'Subsection'
              : spread.leftPage?.section === 'toc' || spread.rightPage?.section === 'toc'
              ? 'TOC'
              : spread.rightPage?.section === 'copyright'
              ? 'Copyright'
              : null;

          const spannedOnThisSpread =
            spread.kind === 'spread' && spread.leftPage && spread.rightPage
              ? activeBook.spannedPhotos.find(
                  (sp) =>
                    sp.leftPageId === spread.leftPage!.id &&
                    sp.rightPageId === spread.rightPage!.id
                )
              : null;
          const spannedPhoto = spannedOnThisSpread?.photoId
            ? photoMap.get(spannedOnThisSpread.photoId)
            : null;

          return (
            <button
              key={`spread-${spread.index}`}
              type="button"
              onClick={() => setActiveSpread(spread.index)}
              className={`shrink-0 flex flex-col items-center gap-1 p-1.5 rounded-lg transition-colors cursor-pointer ${
                isActive
                  ? 'bg-amber-50 ring-2 ring-amber-600'
                  : 'hover:bg-stone-100'
              }`}
            >
              <div className="relative flex shadow-xs rounded-[2px] overflow-hidden">
                {renderMiniPage(spread.leftPage)}
                {renderMiniPage(spread.rightPage)}
                {spannedPhoto && (
                  <img
                    src={spannedPhoto.thumbnailSrc}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover opacity-95"
                  />
                )}
              </div>
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-medium text-stone-700 font-mono-tabular whitespace-nowrap">
                  {label}
                </span>
                {sectionBadge && (
                  <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-stone-200 text-stone-700">
                    {sectionBadge}
                  </span>
                )}
              </div>
            </button>
          );
        })}

        {rightSpacerPx > 0 && (
          <div style={{ width: rightSpacerPx }} className="shrink-0" aria-hidden="true" />
        )}
      </div>

      {/* Vertical [Add | Dup | Del] [Page | Spread] + Execute Button */}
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
              addSpread(activePageId ?? undefined);
            }
          } else if (pageActionMode === 'duplicate') {
            if (pageActionTarget === 'page' && activePageId) {
              duplicatePage(activePageId);
            } else if (curSpread && curSpread.kind !== 'cover') {
              duplicateSpread(curSpread.leftPage?.id ?? null, curSpread.rightPage?.id ?? null);
            }
          } else if (pageActionMode === 'delete') {
            if (pageActionTarget === 'page' && activePageId) {
              deletePage(activePageId);
            } else if (curSpread && curSpread.kind !== 'cover') {
              deleteSpread(curSpread.leftPage?.id ?? null, curSpread.rightPage?.id ?? null);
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
          <div className="relative shrink-0 flex items-center pl-2 border-l border-stone-200">
            <div className="inline-flex items-stretch rounded-xl overflow-hidden shadow-xs">
              {/* Primary Action Button (updates dynamically with popup selection) */}
              <button
                type="button"
                disabled={!canExecute}
                onClick={handleExecute}
                title={actionLabel}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed rounded-l-xl ${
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
    </nav>
  );
};
