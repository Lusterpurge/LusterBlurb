import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  ArrowUpDown,
  ZoomIn,
  FolderTree,
  LayoutGrid,
  ChevronRight,
  ChevronDown,
  Folder,
  FolderCog,
  ImageOff,
  X,
  Tag,
  Copy,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { PhotoAsset } from '../uiTypes';
import { useBookStore } from '../store/bookStore';
import { computePhotoUsageStats } from '../lib/blurbSpecs';
import { SAMPLE_PHOTO_CATALOG } from '../lib/samplePhotoLibrary';
import { lusterClient } from '../client/lusterClient';
import { PhotoLibraryModal } from './PhotoLibraryModal';

type PhotoFilter = 'all' | 'unused' | 'used' | 'duplicates';
type PhotoSort = 'oldest' | 'newest' | 'filename' | 'manual';

const ROW_HEIGHT_PX = 132;
const ROW_OVERSCAN = 8;

interface PhotoTrayProps {
  onOpenAutoFill?: () => void;
}

export const PhotoTray: React.FC<PhotoTrayProps> = ({ onOpenAutoFill }) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const importProgress = useBookStore((s) => s.importProgress);
  const addPhotos = useBookStore((s) => s.addPhotos);
  const setLightboxPhoto = useBookStore((s) => s.setLightboxPhoto);
  const libraryModalOpen = useBookStore((s) => s.photoLibraryModalOpen);
  const setLibraryModalOpen = useBookStore((s) => s.setPhotoLibraryModalOpen);
  const cancelImport = useBookStore((s) => s.cancelImport);

  const [filter, setFilter] = useState<PhotoFilter>('all');
  const [sortBy, setSortBy] = useState<PhotoSort>('oldest');
  const [viewMode, setViewMode] = useState<'grid' | 'folders' | 'tags'>('grid');
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [collapsedTags, setCollapsedTags] = useState<Record<string, boolean>>({});

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(640);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateHeight = () => setViewportHeight(el.clientHeight || 640);
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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
      if (filter === 'duplicates') return stats.duplicatePhotoIds.has(photo.id) || count > 1;
      return true;
    });

    if (sortBy === 'manual') {
      return [...list].sort((a, b) => (a.sortOrder ?? 999999) - (b.sortOrder ?? 999999));
    }

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.takenAt.localeCompare(b.takenAt);
      if (sortBy === 'newest') return b.takenAt.localeCompare(a.takenAt);
      return a.filename.localeCompare(b.filename);
    });
  }, [activeBook, stats, filter, sortBy]);

  const folderGroups = useMemo(() => {
    const map = new Map<string, PhotoAsset[]>();
    for (const p of filteredPhotos) {
      const key = p.virtualFolder ?? p.relativeFolder ?? 'Unfiled';
      const arr = map.get(key);
      if (arr) arr.push(p);
      else map.set(key, [p]);
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === 'Unfiled') return 1;
      if (b === 'Unfiled') return -1;
      return a.localeCompare(b);
    });
  }, [filteredPhotos]);

  const tagGroups = useMemo(() => {
    const map = new Map<string, PhotoAsset[]>();
    for (const p of filteredPhotos) {
      const tags = p.tags && p.tags.length > 0 ? p.tags : ['Untagged'];
      for (const t of tags) {
        const arr = map.get(t);
        if (arr) arr.push(p);
        else map.set(t, [p]);
      }
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === 'Untagged') return 1;
      if (b === 'Untagged') return -1;
      return a.localeCompare(b);
    });
  }, [filteredPhotos]);

  if (!activeBook || !stats) return null;

  const brokenCount = activeBook.photos.filter((p) => Boolean(p.broken)).length;
  const unusedCount = activeBook.photos.filter(
    (p) => (stats.countByPhotoId[p.id] ?? 0) === 0
  ).length;
  const usedCount = activeBook.photos.length - unusedCount;
  const dupCount = activeBook.photos.filter(
    (p) => stats.duplicatePhotoIds.has(p.id) || (stats.countByPhotoId[p.id] ?? 0) > 1
  ).length;
  const existingHashes = new Set(activeBook.photos.map((p) => p.fileHash));
  const remainingStudioSamples = SAMPLE_PHOTO_CATALOG.filter(
    (s) => !existingHashes.has(s.fileHash)
  ).length;

  const handleLoadStudioSamples = () => {
    const { added } = lusterClient.loadSamplePhotos('all-12', activeBook.photos);
    if (added.length > 0) {
      addPhotos(added);
    }
  };

  // Overscanned virtual window (2 columns per row, used in flat grid view)
  const totalRows = Math.ceil(filteredPhotos.length / 2);
  const startRow = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT_PX) - ROW_OVERSCAN);
  const visibleRowCount = Math.ceil(viewportHeight / ROW_HEIGHT_PX) + ROW_OVERSCAN * 2;
  const endRow = Math.min(totalRows, startRow + visibleRowCount);
  const visiblePhotos = filteredPhotos.slice(startRow * 2, endRow * 2);
  const topSpacerPx = startRow * ROW_HEIGHT_PX;
  const bottomSpacerPx = Math.max(0, (totalRows - endRow) * ROW_HEIGHT_PX);

  const progressPct =
    importProgress && importProgress.total > 0
      ? Math.min(100, Math.round((importProgress.processed / importProgress.total) * 100))
      : 0;

  const renderPhotoCard = (photo: PhotoAsset) => {
    const count = stats.countByPhotoId[photo.id] ?? 0;
    const isDup = stats.duplicatePhotoIds.has(photo.id);
    const isLowRes = stats.lowResPhotoIds.has(photo.id);
    const isBroken = Boolean(photo.broken);

    return (
      <div
        key={photo.id}
        draggable={!isBroken}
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
          {isBroken ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-red-50 text-red-700 p-1">
              <ImageOff className="w-5 h-5" />
            </div>
          ) : (
            <img
              src={photo.thumbnailSrc}
              alt={photo.filename}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          )}
          <span className="absolute inset-0 bg-stone-950/0 group-hover:bg-stone-950/20 transition-colors flex items-center justify-center">
            <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
          </span>
        </button>

        {/* Icon-Only Status / Warning Badges (Distinct Multi-Placed vs Library Duplicate) */}
        <div className="absolute top-1.5 right-1.5 flex items-center gap-1 pointer-events-none">
          {isBroken && (
            <span
              title="Broken image link — click to inspect & restore"
              className="w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow-xs"
            >
              <ImageOff className="w-3 h-3" />
            </span>
          )}
          {count === 1 && (
            <span
              title="Placed once in book"
              className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
          )}
          {count > 1 && (
            <span
              title={`Same photo placed ${count} times in book`}
              className="h-5 px-1.5 rounded-full bg-amber-500 text-stone-950 text-[10px] font-bold font-mono-tabular inline-flex items-center gap-0.5 shadow-xs"
            >
              <AlertTriangle className="w-2.5 h-2.5" />
              {count}×
            </span>
          )}
          {isDup && (
            <span
              title="Duplicate image file in photo library (imported more than once)"
              className="w-5 h-5 rounded-full bg-violet-600 text-white flex items-center justify-center shadow-xs"
            >
              <Copy className="w-3 h-3" />
            </span>
          )}
          {isLowRes && (
            <span
              title="Low resolution (< 200 DPI)"
              className="w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow-xs"
            >
              <AlertTriangle className="w-3 h-3" />
            </span>
          )}
        </div>

        {/* Subtle Filename Bar */}
        <div className="px-2 py-1 bg-white border-t border-stone-100">
          <p className="text-[11px] font-medium text-stone-800 truncate">{photo.filename}</p>
        </div>
      </div>
    );
  };

  return (
    <aside
      aria-label="Photo Tray"
      className="w-72 shrink-0 bg-white border-r border-stone-200 flex flex-col h-full select-none"
    >
      {/* Top Tray Header & Library Manager Card */}
      <div className="p-3.5 border-b border-stone-200 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-stone-900">Photos</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Flat photo grid"
              aria-label="Flat grid view"
              className={`p-1 rounded-md cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-amber-100 text-amber-900'
                  : 'text-stone-400 hover:text-stone-700 hover:bg-stone-100'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (viewMode === 'folders') {
                  // Clicking Folder Tree again toggles Collapse All / Expand All
                  const anyOpen = folderGroups.some(([name]) => !collapsedFolders[name]);
                  const next: Record<string, boolean> = {};
                  for (const [name] of folderGroups) next[name] = anyOpen;
                  setCollapsedFolders(next);
                } else {
                  setViewMode('folders');
                }
              }}
              title="Organize by folders (click again to collapse/expand all)"
              aria-label="Folder tree view"
              className={`p-1 rounded-md cursor-pointer ${
                viewMode === 'folders'
                  ? 'bg-amber-100 text-amber-900'
                  : 'text-stone-400 hover:text-stone-700 hover:bg-stone-100'
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (viewMode === 'tags') {
                  const anyOpen = tagGroups.some(([name]) => !collapsedTags[name]);
                  const next: Record<string, boolean> = {};
                  for (const [name] of tagGroups) next[name] = anyOpen;
                  setCollapsedTags(next);
                } else {
                  setViewMode('tags');
                }
              }}
              title="Organize by tags (click again to collapse/expand all)"
              aria-label="Organize by tags view"
              className={`p-1 rounded-md cursor-pointer ${
                viewMode === 'tags'
                  ? 'bg-amber-100 text-amber-900'
                  : 'text-stone-400 hover:text-stone-700 hover:bg-stone-100'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Dedicated Photo Library Management Card */}
        <button
          type="button"
          onClick={() => setLibraryModalOpen(true)}
          className="w-full text-left p-2.5 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 transition-colors cursor-pointer flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-amber-700 text-white flex items-center justify-center shrink-0">
              <FolderCog className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-amber-950 truncate">
                Manage Photo Library
              </div>
              <div className="text-[10px] text-amber-800/80 truncate">
                {activeBook.photos.length} photos · Folders, tags, add &amp; optimize
              </div>
            </div>
          </div>
          {brokenCount > 0 && (
            <span
              title={`${brokenCount} broken photo link(s)`}
              className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold shrink-0"
            >
              {brokenCount}!
            </span>
          )}
        </button>

        {/* Quick 1-click built-in high-res studio samples loader in browser preview */}
        {!lusterClient.isDesktop() && remainingStudioSamples > 0 && (
          <button
            type="button"
            onClick={handleLoadStudioSamples}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-amber-50 hover:border-amber-300 text-[11px] font-semibold text-stone-700 hover:text-amber-950 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            Load High-Res Samples (+{remainingStudioSamples})
          </button>
        )}

        {/* Live Worker-Thread Progress Bar (Import or Optimize Library) */}
        {importProgress && (
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-amber-950">
              <span className="truncate">
                {importProgress.phase === 'scanning'
                  ? 'Scanning folder…'
                  : importProgress.phase === 'optimizing'
                  ? `Optimizing ${importProgress.processed}/${importProgress.total}`
                  : importProgress.phase === 'complete'
                  ? `Done (${importProgress.succeeded} ready${importProgress.failed ? `, ${importProgress.failed} failed` : ''})`
                  : importProgress.phase === 'cancelled'
                  ? 'Cancelled'
                  : `Importing ${importProgress.processed}/${importProgress.total}`}
              </span>
              {(importProgress.phase === 'importing' ||
                importProgress.phase === 'optimizing' ||
                importProgress.phase === 'scanning') && (
                <button
                  type="button"
                  onClick={() => void cancelImport()}
                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-900 hover:text-red-700 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                  Cancel
                </button>
              )}
            </div>
            {importProgress.total > 0 && (
              <div className="w-full h-1.5 rounded-full bg-amber-200/80 overflow-hidden">
                <div
                  className="h-full bg-amber-700 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
          </div>
        )}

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
            <option value="manual">Manual Library Order</option>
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

      {/* Photo Grid or Folder Tree */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        className="flex-1 overflow-y-auto studio-scroll p-3"
      >
        {filteredPhotos.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2.5">
            <p className="text-xs text-stone-500">
              {activeBook.photos.length === 0
                ? 'No photos in this book yet.'
                : 'No photos match this filter.'}
            </p>
            {activeBook.photos.length === 0 && (
              <button
                type="button"
                onClick={handleLoadStudioSamples}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Load 12 High-Res Samples
              </button>
            )}
          </div>
        ) : viewMode === 'folders' ? (
          <div className="space-y-3">
            {folderGroups.map(([folderName, items]) => {
              const collapsed = Boolean(collapsedFolders[folderName]);
              return (
                <div key={folderName} className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedFolders((prev) => ({
                        ...prev,
                        [folderName]: !prev[folderName],
                      }))
                    }
                    className="w-full flex items-center justify-between px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200/70 text-xs font-semibold text-stone-700 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      {collapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <Folder className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span className="truncate">{folderName}</span>
                    </span>
                    <span className="text-[10px] font-mono-tabular text-stone-500">
                      {items.length}
                    </span>
                  </button>
                  {!collapsed && (
                    <div className="grid grid-cols-2 gap-2">
                      {items.map((photo) => renderPhotoCard(photo))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : viewMode === 'tags' ? (
          <div className="space-y-3">
            {tagGroups.map(([tagName, items]) => {
              const collapsed = Boolean(collapsedTags[tagName]);
              return (
                <div key={tagName} className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedTags((prev) => ({
                        ...prev,
                        [tagName]: !prev[tagName],
                      }))
                    }
                    className="w-full flex items-center justify-between px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200/70 text-xs font-semibold text-stone-700 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      {collapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <Tag className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span className="truncate">{tagName}</span>
                    </span>
                    <span className="text-[10px] font-mono-tabular text-stone-500">
                      {items.length}
                    </span>
                  </button>
                  {!collapsed && (
                    <div className="grid grid-cols-2 gap-2">
                      {items.map((photo) => renderPhotoCard(photo))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div>
            {topSpacerPx > 0 && <div style={{ height: topSpacerPx }} aria-hidden="true" />}
            <div className="grid grid-cols-2 gap-2.5">
              {visiblePhotos.map((photo) => renderPhotoCard(photo))}
            </div>
            {bottomSpacerPx > 0 && <div style={{ height: bottomSpacerPx }} aria-hidden="true" />}
          </div>
        )}
      </div>

      {onOpenAutoFill && (
        <div className="shrink-0 p-2.5 border-t border-stone-200 bg-stone-50/90">
          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Smart Auto-Fill is temporarily disabled while an intelligent layout engine is being built."
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 bg-stone-100/90 text-xs font-semibold text-stone-400 cursor-not-allowed whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5 text-stone-400" />
            <span>Smart Auto-Fill</span>
            <span className="ml-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-stone-200/80 text-stone-500">
              Soon
            </span>
          </button>
        </div>
      )}

      {libraryModalOpen && (
        <PhotoLibraryModal onClose={() => setLibraryModalOpen(false)} />
      )}
    </aside>
  );
};
