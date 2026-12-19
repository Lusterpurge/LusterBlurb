import React, { useEffect } from 'react';
import { X, Calendar, Maximize2, Camera, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useBookStore } from '../store/bookStore';
import { computePhotoUsageStats } from '../lib/blurbSpecs';

export const LightboxModal: React.FC = () => {
  const activeBook = useBookStore((s) => s.activeBook);
  const lightboxPhotoId = useBookStore((s) => s.lightboxPhotoId);
  const setLightboxPhoto = useBookStore((s) => s.setLightboxPhoto);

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
  const usageCount = stats.countByPhotoId[photo.id] ?? 0;
  const isDup = stats.duplicatePhotoIds.has(photo.id);
  const isLowRes = stats.lowResPhotoIds.has(photo.id);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo inspection: ${photo.filename}`}
      className="fixed inset-0 z-50 bg-stone-950/85 backdrop-blur-xs flex items-center justify-center p-6"
      onClick={() => setLightboxPhoto(null)}
    >
      <div
        className="bg-stone-900 border border-stone-700 rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-stone-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-stone-100 truncate">{photo.filename}</h2>
            <p className="text-xs text-stone-400 font-mono-tabular mt-0.5">
              {photo.widthPx} × {photo.heightPx} px
              {photo.sizeBytes ? ` · ${(photo.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            aria-label="Close photo lightbox"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 bg-stone-950 flex items-center justify-center p-6 overflow-hidden min-h-[320px]">
          <img
            src={photo.src}
            alt={photo.filename}
            referrerPolicy="no-referrer"
            className="max-h-[64vh] max-w-full object-contain rounded shadow-lg"
          />
        </div>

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
          </div>

          <div className="flex items-center gap-3">
            {usageCount > 0 ? (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Placed {usageCount} {usageCount === 1 ? 'time' : 'times'}
              </span>
            ) : (
              <span className="text-stone-400">Not placed yet</span>
            )}
            {isDup && (
              <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                <AlertTriangle className="w-3.5 h-3.5" />
                Duplicate file detected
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
