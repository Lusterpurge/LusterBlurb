import React, { useMemo, useState } from 'react';
import { X, GripVertical, ArrowLeft, ArrowRight, ArrowLeftRight, Trash2, Plus } from 'lucide-react';
import type { BookPage, PhotoAsset } from '../uiTypes';
import { BLURB_FORMATS, SECTION_LABELS, buildSpreads } from '../lib/blurbSpecs';
import { resolvePageSectionContextMap } from '../lib/chapterSections';
import { computeDeletePlan } from '../lib/pageDeletion';
import { getEffectiveBookTheme } from '../lib/themesAndTemplates';
import { useBookStore } from '../store/bookStore';

interface OrganizePagesModalProps {
  onClose: () => void;
}

export const OrganizePagesModal: React.FC<OrganizePagesModalProps> = ({ onClose }) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const reorderPages = useBookStore((s) => s.reorderPages);
  const swapSpreadPages = useBookStore((s) => s.swapSpreadPages);
  const deletePages = useBookStore((s) => s.deletePages);
  const addPage = useBookStore((s) => s.addPage);
  const setActivePage = useBookStore((s) => s.setActivePage);

  const [dragState, setDragState] = useState<{ index: number; spreadIndex: number } | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ pageId: string; pageNumber: number } | null>(
    null
  );
  const [includeAllBlankOnDelete, setIncludeAllBlankOnDelete] = useState(false);

  const photoMap = useMemo(
    () =>
      new Map<string, PhotoAsset>(
        (activeBook?.photos ?? []).map((p) => [p.id, p])
      ),
    [activeBook]
  );

  const sectionContexts = useMemo(
    () => (activeBook ? resolvePageSectionContextMap(activeBook.pages) : new Map()),
    [activeBook]
  );

  const interiorSpreads = useMemo(
    () => (activeBook ? buildSpreads(activeBook.pages).filter((s) => s.kind !== 'cover') : []),
    [activeBook]
  );

  const pageIndexById = useMemo(
    () => new Map((activeBook?.pages ?? []).map((p, idx) => [p.id, idx])),
    [activeBook]
  );

  if (!activeBook) return null;

  const format = BLURB_FORMATS[activeBook.formatId];
  const theme = getEffectiveBookTheme(activeBook);

  const renderPageSlot = (
    page: BookPage | null,
    spreadIndex: number,
    side: 'left' | 'right',
    sameSpreadPair: { leftPageId: string; rightPageId: string } | null
  ) => {
    if (!page) {
      return (
        <div className="rounded-lg border border-dashed border-stone-200 bg-stone-50/70 p-2 flex flex-col items-center justify-center text-center min-h-[140px]">
          <span className="text-[10px] font-medium text-stone-400">
            {side === 'left' ? 'Inside Front Cover' : 'Inside Back Cover'}
          </span>
        </div>
      );
    }

    const index = pageIndexById.get(page.id) ?? -1;
    const isDropTarget = overIndex === index && dragState !== null && dragState.index !== index;
    const isDragging = dragState?.index === index;
    const firstPhotoEl = page.elements.find((e) => e.type === 'photo' && e.photoId);
    const thumbAsset =
      firstPhotoEl?.type === 'photo' && firstPhotoEl.photoId
        ? photoMap.get(firstPhotoEl.photoId)
        : null;
    const ctx = sectionContexts.get(page.id);
    const sectionLabel = ctx?.displayLabel ?? SECTION_LABELS[page.section];

    return (
      <div
        key={page.id}
        draggable
        onDragStart={() => setDragState({ index, spreadIndex })}
        onDragOver={(e) => {
          e.preventDefault();
          setOverIndex(index);
        }}
        onDragLeave={() => {
          if (overIndex === index) setOverIndex(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (dragState !== null && dragState.index !== index) {
            if (dragState.spreadIndex === spreadIndex && sameSpreadPair) {
              swapSpreadPages(sameSpreadPair.leftPageId, sameSpreadPair.rightPageId);
            } else if (dragState.index >= 0 && index >= 0) {
              reorderPages(dragState.index, index);
            }
          }
          setDragState(null);
          setOverIndex(null);
        }}
        onDragEnd={() => {
          setDragState(null);
          setOverIndex(null);
        }}
        className={`group rounded-lg border p-2 bg-white flex flex-col gap-1.5 transition-all cursor-grab active:cursor-grabbing ${
          isDropTarget
            ? 'border-amber-600 ring-2 ring-amber-500/40 bg-amber-50/40'
            : 'border-stone-200 hover:border-stone-300'
        } ${isDragging ? 'opacity-45' : ''}`}
      >
        <div className="flex items-center justify-between gap-1 text-[10px] text-stone-500">
          <span className="inline-flex items-center gap-0.5 font-mono-tabular font-semibold text-stone-800 whitespace-nowrap shrink-0">
            <GripVertical className="w-3 h-3 text-stone-400 shrink-0" />
            P.{index + 1}
          </span>
          <span
            title={sectionLabel}
            className={`min-w-0 flex-1 text-right truncate font-medium ${
              page.section === 'subsection'
                ? 'text-amber-900 font-semibold'
                : ctx?.chapterTitle
                ? 'text-amber-800'
                : 'text-stone-500'
            }`}
          >
            {sectionLabel}
          </span>
        </div>

        {/* Mini Preview */}
        <button
          type="button"
          onClick={() => {
            setActivePage(page.id);
            onClose();
          }}
          style={{
            aspectRatio: `${format.trimWidthIn} / ${format.trimHeightIn}`,
            backgroundColor:
              page.background.mode === 'solid' || page.background.mode === 'texture'
                ? page.background.color || theme.pageBg
                : theme.pageBg,
          }}
          className="w-full rounded border border-stone-200 overflow-hidden relative flex items-center justify-center cursor-pointer"
        >
          {thumbAsset ? (
            <img
              src={thumbAsset.thumbnailSrc}
              alt={`Page ${index + 1} preview`}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="px-1.5 text-[10px] text-stone-500 text-center line-clamp-2">
              {page.subsectionTitle || sectionLabel}
            </span>
          )}
        </button>

        {/* Accessible Reorder & Delete Controls */}
        <div className="flex items-center justify-between pt-1 border-t border-stone-100">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={index === 0}
              aria-label={`Move Page ${index + 1} earlier`}
              onClick={() => reorderPages(index, index - 1)}
              className="p-0.5 rounded text-stone-500 hover:text-stone-900 hover:bg-stone-100 disabled:opacity-30 cursor-pointer"
            >
              <ArrowLeft className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={index === activeBook.pages.length - 1}
              aria-label={`Move Page ${index + 1} later`}
              onClick={() => reorderPages(index, index + 1)}
              className="p-0.5 rounded text-stone-500 hover:text-stone-900 hover:bg-stone-100 disabled:opacity-30 cursor-pointer"
            >
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <button
            type="button"
            disabled={activeBook.pages.length <= 2}
            aria-label={`Delete Page ${index + 1}`}
            onClick={() => {
              setIncludeAllBlankOnDelete(false);
              setPendingDelete({ pageId: page.id, pageNumber: index + 1 });
            }}
            className="p-0.5 rounded text-stone-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="organize-pages-title"
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-6xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 bg-stone-50 flex items-center justify-between gap-4">
          <div>
            <h2
              id="organize-pages-title"
              className="font-display text-xl font-semibold text-stone-900"
            >
              Organize Pages &amp; Spreads
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Pages are grouped by facing spreads. Drag any page to swap within a spread or move across spreads — Table of Contents page numbers sync automatically.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => addPage('body')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-amber-700" />
              Add Page
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Organize Pages"
              className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto studio-scroll p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {interiorSpreads.map((spread) => {
              const isTwoPageSpread =
                spread.kind === 'spread' && Boolean(spread.leftPage) && Boolean(spread.rightPage);
              const spreadTitle =
                spread.kind === 'single-right'
                  ? 'Page 1 (Right)'
                  : spread.kind === 'single-left'
                  ? `Page ${spread.leftPageNumber} (Left)`
                  : `Pages ${spread.leftPageNumber}–${spread.rightPageNumber}`;
              const pair =
                isTwoPageSpread && spread.leftPage && spread.rightPage
                  ? { leftPageId: spread.leftPage.id, rightPageId: spread.rightPage.id }
                  : null;

              return (
                <div
                  key={`organize-spread-${spread.index}`}
                  className="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5 flex flex-col gap-2"
                  style={{ contentVisibility: 'auto', containIntrinsicSize: '320px 230px' }}
                >
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <span className="text-[11px] font-semibold font-mono-tabular text-stone-700">
                      {spreadTitle}
                    </span>
                    {pair && (
                      <button
                        type="button"
                        onClick={() => swapSpreadPages(pair.leftPageId, pair.rightPageId)}
                        title="Swap left and right pages in this spread"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-stone-600 hover:text-amber-900 hover:bg-amber-100/70 transition-colors cursor-pointer"
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        Swap
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 relative">
                    {renderPageSlot(spread.leftPage, spread.index, 'left', pair)}
                    {renderPageSlot(spread.rightPage, spread.index, 'right', pair)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-stone-200 bg-stone-50 flex items-center justify-between text-xs text-stone-600">
          <span className="font-mono-tabular">
            Total Interior Pages: <strong>{activeBook.pages.length}</strong>{' '}
            {activeBook.pages.length % 2 === 0 ? '(Even — Ready for Blurb)' : '(Odd — Add or remove 1 page)'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-medium cursor-pointer"
          >
            Done Organizing
          </button>
        </div>

        {pendingDelete && (() => {
          const plan = computeDeletePlan(
            activeBook.pages,
            activeBook.spannedPhotos,
            [pendingDelete.pageId],
            includeAllBlankOnDelete
          );
          return (
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="organize-delete-title"
              className="fixed inset-0 z-60 bg-stone-900/45 flex items-center justify-center p-4"
              onClick={() => {
                setPendingDelete(null);
                setIncludeAllBlankOnDelete(false);
              }}
            >
              <div
                className="bg-white rounded-xl border border-stone-200 shadow-2xl w-full max-w-sm p-5 space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="space-y-1">
                  <h3 id="organize-delete-title" className="text-sm font-semibold text-stone-900">
                    {plan.title}
                  </h3>
                  <p className="text-xs text-stone-500">
                    Removes{' '}
                    {plan.pageIdsToDelete.length === 1
                      ? '1 page'
                      : `${plan.pageIdsToDelete.length} pages`}
                    . You can undo this action from the Editing toolbar.
                  </p>
                </div>

                <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-stone-200 bg-stone-50/80 hover:bg-stone-100/70 transition-colors cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeAllBlankOnDelete}
                    onChange={(e) => setIncludeAllBlankOnDelete(e.target.checked)}
                    className="mt-0.5 rounded border-stone-300 text-red-600 focus:ring-red-500 cursor-pointer"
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

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingDelete(null);
                      setIncludeAllBlankOnDelete(false);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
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
                    className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
