import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, BookOpen, Copy, Trash2 } from 'lucide-react';
import type { BookPage, PhotoAsset, SectionType } from '../uiTypes';
import { BLURB_FORMATS, buildSpreads } from '../lib/blurbSpecs';
import { BOOK_THEMES } from '../lib/themesAndTemplates';
import { useBookStore } from '../store/bookStore';

const ADDABLE_SECTIONS: Array<{ id: Exclude<SectionType, 'cover'>; label: string }> = [
  { id: 'body', label: 'Main Body Photo Page' },
  { id: 'subsection', label: 'Subsection Divider' },
  { id: 'toc', label: 'Table of Contents' },
  { id: 'about-author', label: 'About Author' },
  { id: 'copyright', label: 'Copyright Page' },
  { id: 'misc', label: 'Blank / Misc Page' },
];

const SPREAD_OVERSCAN = 10; // Generous overscan left & right so scrolling across 200+ pages stays smooth

export const PageFilmstrip: React.FC = () => {
  const activeBook = useBookStore((s) => s.activeBook);
  const activeSpreadIndex = useBookStore((s) => s.activeSpreadIndex);
  const activePageId = useBookStore((s) => s.activePageId);
  const setActiveSpread = useBookStore((s) => s.setActiveSpread);
  const addPage = useBookStore((s) => s.addPage);
  const addSpread = useBookStore((s) => s.addSpread);
  const duplicateSpread = useBookStore((s) => s.duplicateSpread);
  const deleteSpread = useBookStore((s) => s.deleteSpread);

  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const stripRef = useRef<HTMLDivElement>(null);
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

      {/* Add Page / Spread Popover Button */}
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setAddMenuOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-dashed border-amber-500/80 bg-amber-50/70 hover:bg-amber-100/70 text-xs font-semibold text-amber-900 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Page / Spread
        </button>

        {addMenuOpen && (
          <div
            role="menu"
            className="absolute bottom-full right-0 mb-2 w-60 bg-white rounded-xl border border-stone-200 shadow-xl py-1.5 z-40"
          >
            <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
              Spread Actions
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                addSpread(activePageId ?? undefined);
                setAddMenuOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50 transition-colors cursor-pointer flex items-center gap-2"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-700" />
              + Add 2-Page Photo Spread
            </button>

            {(() => {
              const cur = spreads.find((s) => s.index === activeSpreadIndex);
              if (!cur || cur.kind === 'cover') return null;
              return (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      duplicateSpread(cur.leftPage?.id ?? null, cur.rightPage?.id ?? null);
                      setAddMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-stone-700 hover:bg-amber-50 hover:text-amber-900 transition-colors cursor-pointer flex items-center gap-2"
                  >
                    <Copy className="w-3.5 h-3.5 text-stone-500" />
                    Duplicate Current Spread
                  </button>
                  {activeBook.pages.length > 4 && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        deleteSpread(cur.leftPage?.id ?? null, cur.rightPage?.id ?? null);
                        setAddMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer flex items-center gap-2"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                      Delete Current Spread
                    </button>
                  )}
                </>
              );
            })()}

            <div className="my-1 border-t border-stone-100" />
            <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
              Insert Single Page
            </div>
            {ADDABLE_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  addPage(sec.id, activePageId ?? undefined);
                  setAddMenuOpen(false);
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-stone-800 hover:bg-amber-50 hover:text-amber-900 transition-colors cursor-pointer"
              >
                {sec.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
};
