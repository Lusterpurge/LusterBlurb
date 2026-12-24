import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Calendar,
  Maximize2,
  Camera,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  RefreshCw,
  Minimize2,
  ImageOff,
  Folder,
  Tag,
  ArrowUpRight,
} from 'lucide-react';
import { useBookStore } from '../store/bookStore';
import {
  computePhotoUsageStats,
  getPhotoPlacementTargets,
  type PhotoPlacementTarget,
} from '../lib/blurbSpecs';
import { lusterClient } from '../client/lusterClient';

export const LightboxModal: React.FC = () => {
  const activeBook = useBookStore((s) => s.activeBook);
  const lightboxPhotoId = useBookStore((s) => s.lightboxPhotoId);
  const setLightboxPhoto = useBookStore((s) => s.setLightboxPhoto);
  const setPhotoLibraryModalOpen = useBookStore((s) => s.setPhotoLibraryModalOpen);
  const openCreationDialog = useBookStore((s) => s.openCreationDialog);
  const setStudioPhase = useBookStore((s) => s.setStudioPhase);
  const setActiveSpread = useBookStore((s) => s.setActiveSpread);
  const setActivePage = useBookStore((s) => s.setActivePage);
  const selectElement = useBookStore((s) => s.selectElement);
  const selectSpanned = useBookStore((s) => s.selectSpanned);
  const selectCoverElement = useBookStore((s) => s.selectCoverElement);
  const deletePhotoFromLibrary = useBookStore((s) => s.deletePhotoFromLibrary);
  const replacePhotoAsset = useBookStore((s) => s.replacePhotoAsset);

  const [zoomView, setZoomView] = useState<'fit' | 'actual'>('fit');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setZoomView('fit');
    setConfirmDelete(false);
  }, [lightboxPhotoId]);

  useEffect(() => {
    if (!lightboxPhotoId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhoto(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhotoId, setLightboxPhoto]);

  if (!activeBook || !lightboxPhotoId) return null;
  const photo = activeBook.photos.find((p) => p.id === lightboxPhotoId);
  if (!photo) return null;

  const stats = computePhotoUsageStats(activeBook);
  const placements = getPhotoPlacementTargets(activeBook, photo.id);
  const usageCount = placements.length || (stats.countByPhotoId[photo.id] ?? 0);
  const isDup = stats.duplicatePhotoIds.has(photo.id);
  const isLowRes = stats.lowResPhotoIds.has(photo.id);
  const isBroken = Boolean(photo.broken);
  const folderLabel = photo.virtualFolder ?? photo.relativeFolder;

  const handleJumpToPlacement = (target: PhotoPlacementTarget) => {
    setLightboxPhoto(null);
    setPhotoLibraryModalOpen(false);
    openCreationDialog(null);
    setStudioPhase('editing');

    if (target.kind === 'cover') {
      setActiveSpread(-1);
      if (target.coverElementId) {
        selectCoverElement(target.coverElementId);
      }
      return;
    }

    if (target.kind === 'spanned' && target.spannedId) {
      setActiveSpread(target.spreadIndex, target.pageId);
      selectSpanned(target.spannedId);
      return;
    }

    if (target.pageId) {
      setActiveSpread(target.spreadIndex, target.pageId);
      if (target.elementId) {
        selectElement(target.pageId, target.elementId);
      } else {
        setActivePage(target.pageId, 'page');
      }
    }
  };

  const formattedDate = (() => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(photo.takenAt));
    } catch {
      return photo.takenAt;
    }
  })();

  const handleRestore = async () => {
    if (lusterClient.isDesktop()) {
      const imported = await lusterClient.importPhotosViaDialog(
        activeBook.id,
        activeBook.title,
        'files',
        activeBook.previewQuality ?? 'balanced'
      );
      if (imported.length > 0) {
        replacePhotoAsset(photo.id, imported[0]);
      }
      return;
    }
    restoreInputRef.current?.click();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo inspection: ${photo.filename}`}
      className="fixed inset-0 z-50 bg-stone-950/85 backdrop-blur-xs flex items-center justify-center p-6"
      onClick={() => setLightboxPhoto(null)}
    >
      <input
        ref={restoreInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          e.target.value = '';
          if (files && files.length > 0) {
            void lusterClient.importLocalPhotos(files).then((list) => {
              if (list.length > 0) replacePhotoAsset(photo.id, list[0]);
            });
          }
        }}
      />

      <div
        className="bg-stone-900 border border-stone-700 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar with Fit / 100% Zoom + Restore + Delete */}
        <div className="px-5 py-3.5 border-b border-stone-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-stone-100 truncate">{photo.filename}</h2>
            <p className="text-xs text-stone-400 font-mono-tabular mt-0.5">
              {photo.widthPx} × {photo.heightPx} px
              {photo.sizeBytes ? ` · ${(photo.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Quick Fit / 100% Toggle */}
            <div className="inline-flex items-center rounded-lg bg-stone-800 p-0.5 border border-stone-700">
              <button
                type="button"
                onClick={() => setZoomView('fit')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  zoomView === 'fit'
                    ? 'bg-amber-700 text-white'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Fit
              </button>
              <button
                type="button"
                onClick={() => setZoomView('actual')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  zoomView === 'actual'
                    ? 'bg-amber-700 text-white'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                100%
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleRestore()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-700 bg-stone-800 hover:bg-stone-700 text-xs font-medium text-stone-200 cursor-pointer"
              title="Restore or replace this image file"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
              {isBroken ? 'Restore Image' : 'Replace'}
            </button>

            {confirmDelete ? (
              <div className="inline-flex items-center gap-1.5 bg-red-950/80 border border-red-700 rounded-lg px-2 py-1">
                <span className="text-[11px] text-red-200">
                  {usageCount > 0 ? `Placed ${usageCount}× — delete?` : 'Delete photo?'}
                </span>
                <button
                  type="button"
                  onClick={() => deletePhotoFromLibrary(photo.id)}
                  className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-1.5 py-0.5 text-stone-300 hover:text-white text-[11px] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-900/70 bg-red-950/40 hover:bg-red-900/60 text-xs font-medium text-red-300 cursor-pointer"
                title="Delete photo from library"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}

            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Close photo lightbox"
              className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Preview Stage (Fit vs 100% scrollable full-res) */}
        <div
          className={`flex-1 bg-stone-950 min-h-[340px] ${
            zoomView === 'actual'
              ? 'overflow-auto p-4'
              : 'flex items-center justify-center p-6 overflow-hidden'
          }`}
        >
          {isBroken ? (
            <div className="flex flex-col items-center justify-center text-center text-red-300 space-y-3 py-12">
              <ImageOff className="w-12 h-12 opacity-75" />
              <p className="text-sm font-semibold">This photo link is broken or missing.</p>
              <button
                type="button"
                onClick={() => void handleRestore()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Restore Image File…
              </button>
            </div>
          ) : (
            <img
              src={photo.src}
              alt={photo.filename}
              referrerPolicy="no-referrer"
              onClick={() => setZoomView((v) => (v === 'fit' ? 'actual' : 'fit'))}
              title={zoomView === 'fit' ? 'Click for 100% zoom' : 'Click to fit'}
              className={
                zoomView === 'actual'
                  ? 'max-w-none cursor-zoom-out block mx-auto shadow-lg'
                  : 'max-h-[64vh] max-w-full object-contain rounded shadow-lg cursor-zoom-in'
              }
            />
          )}
        </div>

        {/* Metadata & Detailed Status Footer */}
        <div className="px-5 py-3.5 border-t border-stone-800 bg-stone-900 flex flex-wrap items-center justify-between gap-4 text-xs text-stone-300">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-stone-400" />
              Taken {formattedDate}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono-tabular">
              <Maximize2 className="w-3.5 h-3.5 text-stone-400" />
              {photo.widthPx} × {photo.heightPx} px
            </span>
            {photo.cameraModel && (
              <span className="inline-flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-stone-400" />
                {photo.cameraModel}
              </span>
            )}
            {folderLabel && (
              <span className="inline-flex items-center gap-1.5">
                <Folder className="w-3.5 h-3.5 text-amber-400" />
                {folderLabel}
              </span>
            )}
            {(photo.tags ?? []).length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-stone-400" />
                {(photo.tags ?? []).join(', ')}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {usageCount > 0 ? (
              <div
                data-testid="lightbox-placed-pages"
                className="flex flex-wrap items-center gap-1.5"
              >
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    usageCount > 1 ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  {usageCount > 1 ? (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  Placed {usageCount} {usageCount === 1 ? 'time' : 'times'}:
                </span>
                {placements.map((target, idx) => {
                  const sameLabelCount = placements.filter((p) => p.label === target.label).length;
                  const occurrenceIndex =
                    sameLabelCount > 1
                      ? placements
                          .slice(0, idx + 1)
                          .filter((p) => p.label === target.label).length
                      : 0;
                  const buttonLabel =
                    sameLabelCount > 1 ? `${target.label} (#${occurrenceIndex})` : target.label;
                  return (
                    <button
                      key={target.key}
                      type="button"
                      data-testid={`lightbox-jump-${target.key}`}
                      onClick={() => handleJumpToPlacement(target)}
                      title={`Jump to ${target.label} in Editing`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-stone-700 bg-stone-800 hover:bg-amber-700 hover:border-amber-600 text-stone-100 hover:text-white text-[11px] font-medium font-mono-tabular transition-colors cursor-pointer"
                    >
                      <span>{buttonLabel}</span>
                      <ArrowUpRight className="w-3 h-3 opacity-80" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-stone-400">Not placed yet</span>
            )}
            {isDup && (
              <span className="inline-flex items-center gap-1 text-violet-400 font-medium">
                <AlertTriangle className="w-3.5 h-3.5" />
                Duplicate file in library
              </span>
            )}
            {isLowRes && (
              <span className="inline-flex items-center gap-1 text-red-400 font-medium">
                <AlertTriangle className="w-3.5 h-3.5" />
                Placed below 200 DPI
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
