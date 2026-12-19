import React, { useMemo, useState } from 'react';
import { Plus, BookOpen } from 'lucide-react';
import type { BookPage, PhotoAsset, SectionType } from '../shared/types';
import { BLURB_FORMATS, buildSpreads, SECTION_LABELS } from '../lib/blurbSpecs';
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

export const PageFilmstrip: React.FC = () => {
  const activeBook = useBookStore((s) => s.activeBook);
  const activeSpreadIndex = useBookStore((s) => s.activeSpreadIndex);
  const activePageId = useBookStore((s) => s.activePageId);
  const setActiveSpread = useBookStore((s) => s.setActiveSpread);
  const addPage = useBookStore((s) => s.addPage);

  const [addMenuOpen, setAddMenuOpen] = useState(false);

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
      <div className="flex-1 flex items-center gap-3 overflow-x-auto studio-scroll py-2">
        {spreads.map((spread) => {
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
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover opacity-95"
                  />
                )}
              </div>
              <div className="flex items-center gap-1 text-[11px] whitespace-nowrap">
                <span className="font-mono-tabular font-medium text-stone-700">{label}</span>
                {sectionBadge && (
                  <span className="text-[10px] text-amber-800 font-medium">· {sectionBadge}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* + Add Page / Section Popover Button */}
      <div className="shrink-0 relative pl-2 border-l border-stone-200">
        <button
          type="button"
          onClick={() => setAddMenuOpen((v) => !v)}
          aria-expanded={addMenuOpen}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Page / Section
        </button>

        {addMenuOpen && (
          <div
            role="menu"
            className="absolute bottom-full right-0 mb-2 w-56 bg-white rounded-xl border border-stone-200 shadow-xl py-1.5 z-40"
          >
            <p className="px-3 py-1.5 text-[11px] font-semibold text-stone-500 border-b border-stone-100">
              Insert After Current Page
            </p>
            {ADDABLE_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  addPage(sec.id, activePageId ?? undefined);
                  setAddMenuOpen(false);
                }}
                className="w-full text-left px-3 py-2 text-xs text-stone-700 hover:bg-amber-50 hover:text-amber-950 transition-colors cursor-pointer flex items-center justify-between"
              >
                <span>{sec.label}</span>
                <span className="text-[10px] text-stone-400">
                  {SECTION_LABELS[sec.id]}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
};
