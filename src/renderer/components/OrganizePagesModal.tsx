import React, { useMemo, useState } from 'react';
import { X, GripVertical, ArrowLeft, ArrowRight, Trash2, Plus } from 'lucide-react';
import type { PhotoAsset } from '../uiTypes';
import { BLURB_FORMATS, SECTION_LABELS } from '../lib/blurbSpecs';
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
  const deletePages = useBookStore((s) => s.deletePages);
  const addPage = useBookStore((s) => s.addPage);
  const setActivePage = useBookStore((s) => s.setActivePage);

  const [dragIndex, setDragIndex] = useState<number | null>(null);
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

  if (!activeBook) return null;

  const format = BLURB_FORMATS[activeBook.formatId];
  const theme = getEffectiveBookTheme(activeBook);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="organize-pages-title"
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 bg-stone-50 flex items-center justify-between gap-4">
          <div>
            <h2
              id="organize-pages-title"
              className="font-display text-xl font-semibold text-stone-900"
            >
              Organize Pages
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Drag and drop pages to reorder your book. Auto-updating Table of Contents page numbers sync immediately.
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
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {activeBook.pages.map((page, index) => {
              const isDropTarget = overIndex === index && dragIndex !== null && dragIndex !== index;
              const firstPhotoEl = page.elements.find((e) => e.type === 'photo' && e.photoId);
              const thumbAsset =
                firstPhotoEl?.type === 'photo' && firstPhotoEl.photoId
                  ? photoMap.get(firstPhotoEl.photoId)
                  : null;

              return (
                <div
                  key={page.id}
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOverIndex(index);
                  }}
                  onDragLeave={() => setOverIndex(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null && dragIndex !== index) {
                      reorderPages(dragIndex, index);
                    }
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                  className={`group rounded-xl border p-2.5 bg-white flex flex-col gap-2 transition-all cursor-grab active:cursor-grabbing ${
                    isDropTarget
                      ? 'border-amber-600 ring-2 ring-amber-500/40 bg-amber-50/40'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                  style={{ contentVisibility: 'auto', containIntrinsicSize: '180px 210px' }}
                >
                  <div className="flex items-center justify-between gap-1.5 text-[11px] text-stone-500">
                    <span className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-stone-800 whitespace-nowrap shrink-0">
                      <GripVertical className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      Page {index + 1}
                    </span>
                    {(() => {
                      const ctx = sectionContexts.get(page.id);
                      const label = ctx?.displayLabel ?? SECTION_LABELS[page.section];
                      return (
                        <span
                          title={label}
                          className={`min-w-0 flex-1 text-right truncate text-[10px] font-medium ${
                            page.section === 'subsection'
                              ? 'text-amber-900 font-semibold'
                              : ctx?.chapterTitle
                              ? 'text-amber-800'
                              : 'text-stone-600'
                          }`}
                        >
                          {label}
                        </span>
                      );
                    })()}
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
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="px-2 text-[10px] text-stone-500 text-center line-clamp-2">
                        {page.subsectionTitle ||
                          sectionContexts.get(page.id)?.displayLabel ||
                          SECTION_LABELS[page.section]}
                      </span>
                    )}
                  </button>

                  {/* Accessible Reorder & Delete Controls */}
                  <div className="flex items-center justify-between pt-1 border-t border-stone-100">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        aria-label={`Move Page ${index + 1} earlier`}
                        onClick={() => reorderPages(index, index - 1)}
                        className="p-1 rounded text-stone-500 hover:text-stone-900 hover:bg-stone-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === activeBook.pages.length - 1}
                        aria-label={`Move Page ${index + 1} later`}
                        onClick={() => reorderPages(index, index + 1)}
                        className="p-1 rounded text-stone-500 hover:text-stone-900 hover:bg-stone-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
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
                      className="p-1 rounded text-stone-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
