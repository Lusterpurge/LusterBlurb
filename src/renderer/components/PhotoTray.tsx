import React, { useMemo, useRef, useState } from 'react';
import {
  FolderPlus,
  ImagePlus,
  Check,
  AlertTriangle,
  Copy,
  ArrowUpDown,
  ZoomIn,
} from 'lucide-react';
import { useBookStore } from '../store/bookStore';
import { computePhotoUsageStats } from '../lib/blurbSpecs';
import { lusterClient } from '../client/lusterClient';

type PhotoFilter = 'all' | 'unused' | 'used' | 'duplicates';
type PhotoSort = 'oldest' | 'newest' | 'filename';

export const PhotoTray: React.FC = () => {
  const activeBook = useBookStore((s) => s.activeBook);
  const addPhotos = useBookStore((s) => s.addPhotos);
  const setLightboxPhoto = useBookStore((s) => s.setLightboxPhoto);

  const [filter, setFilter] = useState<PhotoFilter>('all');
  const [sortBy, setSortBy] = useState<PhotoSort>('oldest');
  const [importing, setImporting] = useState(false);

  const filesInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const stats = useMemo(
    () => (activeBook ? computePhotoUsageStats(activeBook) : null),
    [activeBook]
  );

  const filteredPhotos = useMemo(() => {
    if (!activeBook || !stats) return [];
    const list = activeBook.photos.filter((photo) => {
      const count = stats.countByPhotoId[photo.id] ?? 0;
      if (filter === 'unused') return count === 0;
      if (filter === 'used') return count > 0;
      if (filter === 'duplicates') return stats.duplicatePhotoIds.has(photo.id);
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.takenAt.localeCompare(b.takenAt);
      if (sortBy === 'newest') return b.takenAt.localeCompare(a.takenAt);
      return a.filename.localeCompare(b.filename);
    });
  }, [activeBook, stats, filter, sortBy]);

  if (!activeBook || !stats) return null;

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImporting(true);
    try {
      const imported = await lusterClient.importLocalPhotos(files);
      if (imported.length > 0) {
        addPhotos(imported);
      }
    } finally {
      setImporting(false);
    }
  };

  const handleDesktopImport = async (mode: 'folder' | 'files') => {
    if (!lusterClient.isDesktop()) {
      if (mode === 'folder') folderInputRef.current?.click();
      else filesInputRef.current?.click();
      return;
    }
    setImporting(true);
    try {
      const imported = await lusterClient.importPhotosViaDialog(
        activeBook.id,
        activeBook.title,
        mode
      );
      if (imported.length > 0) {
        addPhotos(imported);
      }
    } finally {
      setImporting(false);
    }
  };

  const unusedCount = activeBook.photos.filter(
    (p) => (stats.countByPhotoId[p.id] ?? 0) === 0
  ).length;
  const usedCount = activeBook.photos.length - unusedCount;
  const dupCount = stats.duplicatePhotoIds.size;

  return (
    <aside
      aria-label="Photo Tray"
      className="w-72 shrink-0 bg-white border-r border-stone-200 flex flex-col h-full select-none"
    >
      {/* Hidden native inputs for Add Photos and Import Folder */}
      <input
        ref={filesInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        accept="image/*"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          void handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top Tray Header & Import Actions */}
      <div className="p-3.5 border-b border-stone-200 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-stone-900">Photos</h2>
          <span className="text-xs text-stone-500 font-mono-tabular">
            {activeBook.photos.length} total
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={importing}
            onClick={() => void handleDesktopImport('folder')}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-medium text-stone-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            Import Folder
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={() => void handleDesktopImport('files')}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <ImagePlus className="w-3.5 h-3.5 shrink-0" />
            Add Photos
          </button>
        </div>

        {/* Sort Control */}
        <div className="flex items-center gap-2">
          <ArrowUpDown className="w-3.5 h-3.5 text-stone-400 shrink-0" />
          <label htmlFor="photo-tray-sort" className="sr-only">
            Sort photos
          </label>
          <select
            id="photo-tray-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as PhotoSort)}
            className="flex-1 text-xs bg-stone-50 border border-stone-200 rounded-md px-2 py-1.5 text-stone-700 focus:outline-none focus:ring-1 focus:ring-amber-600"
          >
            <option value="oldest">Oldest → Newest (EXIF)</option>
            <option value="newest">Newest → Oldest (EXIF)</option>
            <option value="filename">Filename (A → Z)</option>
          </select>
        </div>

        {/* Interactive Filter Segmented Bar */}
        <div
          role="group"
          aria-label="Filter photos"
          className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-stone-100"
        >
          {(
            [
              { id: 'all', label: 'All', count: activeBook.photos.length },
              { id: 'unused', label: 'Unused', count: unusedCount },
              { id: 'used', label: 'Used', count: usedCount },
              { id: 'duplicates', label: 'Dups', count: dupCount },
            ] as const
          ).map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.id)}
                className={`px-1.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable 2-Column Thumbnail Grid */}
      <div className="flex-1 overflow-y-auto studio-scroll p-3">
        {filteredPhotos.length === 0 ? (
          <div className="py-12 px-4 text-center text-xs text-stone-500">
            No photos match this filter.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {filteredPhotos.map((photo) => {
              const count = stats.countByPhotoId[photo.id] ?? 0;
              const isDup = stats.duplicatePhotoIds.has(photo.id);
              const isLowRes = stats.lowResPhotoIds.has(photo.id);

              return (
                <div
                  key={photo.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-luster-photo-id', photo.id);
                    e.dataTransfer.setData('text/plain', photo.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className="group relative rounded-lg overflow-hidden border border-stone-200 bg-stone-100 hover:border-amber-500 transition-colors cursor-grab active:cursor-grabbing"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(photo.id)}
                    aria-label={`Inspect ${photo.filename}`}
                    className="block w-full aspect-[4/3] relative overflow-hidden bg-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-pointer"
                  >
                    <img
                      src={photo.thumbnailSrc}
                      alt={photo.filename}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    <span className="absolute inset-0 bg-stone-950/0 group-hover:bg-stone-950/20 transition-colors flex items-center justify-center">
                      <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
                    </span>
                  </button>

                  {/* Top-Left Status Badges (Used / Dup / Low Res) */}
                  <div className="absolute top-1.5 left-1.5 flex flex-col gap-1 pointer-events-none">
                    {count > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-700/95 text-white text-[10px] font-semibold shadow-xs font-mono-tabular">
                        <Check className="w-2.5 h-2.5" />
                        Used{count > 1 ? ` ×${count}` : ''}
                      </span>
                    )}
                    {isDup && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-600/95 text-white text-[10px] font-semibold shadow-xs">
                        <Copy className="w-2.5 h-2.5" />
                        Dup
                      </span>
                    )}
                    {isLowRes && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-red-600/95 text-white text-[10px] font-semibold shadow-xs">
                        <AlertTriangle className="w-2.5 h-2.5" />
                        Low Res
                      </span>
                    )}
                  </div>

                  {/* Subtle Caption Bar */}
                  <div className="px-2 py-1.5 bg-white border-t border-stone-100">
                    <p className="text-[11px] font-medium text-stone-700 truncate">
                      {photo.filename}
                    </p>
                    <p className="text-[10px] text-stone-400 font-mono-tabular">
                      {photo.widthPx}×{photo.heightPx}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quiet Drag Tip */}
      <div className="px-3.5 py-2.5 border-t border-stone-200 bg-stone-50 text-[11px] text-stone-500">
        Drag any photo onto a page box, or click to inspect full resolution.
      </div>
    </aside>
  );
};
