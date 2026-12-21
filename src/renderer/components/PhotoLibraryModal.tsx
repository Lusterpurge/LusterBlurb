import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  FolderPlus,
  ImagePlus,
  Folder,
  Tag,
  CheckCircle2,
  AlertTriangle,
  ImageOff,
  Trash2,
  RefreshCw,
  SlidersHorizontal,
  Search,
  ZoomIn,
  GripVertical,
  FolderInput,
  Link2,
  Copy,
  CheckSquare,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import type { PhotoAsset, PreviewQuality } from '../uiTypes';
import { useBookStore } from '../store/bookStore';
import { computePhotoUsageStats } from '../lib/blurbSpecs';
import { SAMPLE_PHOTO_PACKS, type SamplePackId } from '../lib/samplePhotoLibrary';
import { lusterClient } from '../client/lusterClient';
import { BrokenImagesWizardModal } from './BrokenImagesWizardModal';

interface PhotoLibraryModalProps {
  onClose: () => void;
}

type LibraryView = 'all' | 'broken' | 'unused' | 'multi-placed' | 'library-dups' | 'low-res';

export const PhotoLibraryModal: React.FC<PhotoLibraryModalProps> = ({ onClose }) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const addPhotos = useBookStore((s) => s.addPhotos);
  const deletePhotoFromLibrary = useBookStore((s) => s.deletePhotoFromLibrary);
  const replacePhotoAsset = useBookStore((s) => s.replacePhotoAsset);
  const reorderPhotosInLibrary = useBookStore((s) => s.reorderPhotosInLibrary);
  const createVirtualFolder = useBookStore((s) => s.createVirtualFolder);
  const deleteVirtualFolder = useBookStore((s) => s.deleteVirtualFolder);
  const assignPhotosToFolder = useBookStore((s) => s.assignPhotosToFolder);
  const updatePhotoTags = useBookStore((s) => s.updatePhotoTags);
  const setLightboxPhoto = useBookStore((s) => s.setLightboxPhoto);
  const setPreviewQuality = useBookStore((s) => s.setPreviewQuality);
  const rebuildPreviews = useBookStore((s) => s.rebuildPreviews);

  const [view, setView] = useState<LibraryView>('all');
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [selectMenuOpen, setSelectMenuOpen] = useState(false);
  const [selectMenuPos, setSelectMenuPos] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const [visibleLimit, setVisibleLimit] = useState(100);
  const [newFolderName, setNewFolderName] = useState('');
  const [newTagInput, setNewTagInput] = useState('');
  const [editingTagPhotoId, setEditingTagPhotoId] = useState<string | null>(null);
  const [dragPhotoId, setDragPhotoId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sampleMenuOpen, setSampleMenuOpen] = useState(false);
  const [sampleNotice, setSampleNotice] = useState<string | null>(null);

  const selectBtnRef = useRef<HTMLButtonElement>(null);
  const lastSelectedIdRef = useRef<string | null>(null);
  const restoreTargetIdRef = useRef<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const stats = useMemo(
    () => (activeBook ? computePhotoUsageStats(activeBook) : null),
    [activeBook]
  );

  // Collect all virtual folders + imported relativeFolders
  const allFolders = useMemo(() => {
    if (!activeBook) return [];
    const set = new Set<string>(activeBook.virtualFolders ?? []);
    for (const p of activeBook.photos) {
      const folder = p.virtualFolder ?? p.relativeFolder;
      if (folder) set.add(folder);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeBook]);

  // Collect all unique tags
  const allTags = useMemo(() => {
    if (!activeBook) return [];
    const set = new Set<string>();
    for (const p of activeBook.photos) {
      for (const t of p.tags ?? []) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeBook]);

  const brokenCount = useMemo(() => {
    if (!activeBook) return 0;
    return activeBook.photos.filter((p) => Boolean(p.broken)).length;
  }, [activeBook]);

  const filteredPhotos = useMemo(() => {
    if (!activeBook || !stats) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeBook.photos.filter((p) => {
      const count = stats.countByPhotoId[p.id] ?? 0;
      if (view === 'broken' && !p.broken) return false;
      if (view === 'unused' && count > 0) return false;
      if (view === 'multi-placed' && count <= 1) return false;
      if (view === 'library-dups' && !stats.duplicatePhotoIds.has(p.id)) return false;
      if (view === 'low-res' && !stats.lowResPhotoIds.has(p.id)) return false;

      if (selectedFolder !== null) {
        const folder = p.virtualFolder ?? p.relativeFolder ?? '';
        if (selectedFolder === '__unfiled__' ? folder !== '' : folder !== selectedFolder) {
          return false;
        }
      }
      if (selectedTag !== null && !(p.tags ?? []).includes(selectedTag)) return false;
      if (q) {
        const inName = p.filename.toLowerCase().includes(q);
        const inTags = (p.tags ?? []).some((t) => t.toLowerCase().includes(q));
        if (!inName && !inTags) return false;
      }
      return true;
    });
  }, [activeBook, stats, view, selectedFolder, selectedTag, searchQuery]);

  const duplicateGroups = useMemo(() => {
    if (view !== 'library-dups') return [];
    const map = new Map<string, PhotoAsset[]>();
    for (const p of filteredPhotos) {
      const key = p.fileHash || p.filename.toLowerCase();
      const arr = map.get(key);
      if (arr) arr.push(p);
      else map.set(key, [p]);
    }
    return Array.from(map.entries())
      .filter(([, group]) => group.length > 1)
      .sort(([, a], [, b]) => b.length - a.length || a[0].filename.localeCompare(b[0].filename));
  }, [view, filteredPhotos]);

  if (!activeBook || !stats) return null;

  const openSelectMenu = () => {
    if (!selectMenuOpen && selectBtnRef.current) {
      const rect = selectBtnRef.current.getBoundingClientRect();
      const menuW = 240;
      const maxH = Math.min(360, window.innerHeight - rect.bottom - 12);
      setSelectMenuPos({
        top: maxH < 180 ? Math.max(8, rect.top - 260) : rect.bottom + 4,
        left: Math.max(8, Math.min(window.innerWidth - menuW - 8, rect.left)),
      });
    }
    setSelectMenuOpen((v) => !v);
  };

  const selectMatching = (predicate: (p: PhotoAsset) => boolean) => {
    const ids = filteredPhotos.filter(predicate).map((p) => p.id);
    setSelectedIds(new Set(ids));
    setSelectMenuOpen(false);
  };

  const selectExtraDuplicateCopies = () => {
    const byHash = new Map<string, PhotoAsset[]>();
    for (const p of activeBook.photos) {
      if (!stats.duplicatePhotoIds.has(p.id)) continue;
      const key = p.fileHash || p.filename.toLowerCase();
      const arr = byHash.get(key);
      if (arr) arr.push(p);
      else byHash.set(key, [p]);
    }
    const extras: string[] = [];
    for (const group of byHash.values()) {
      // Keep the placed copy (or first copy) untouched; select only extra redundant copies
      const sorted = [...group].sort(
        (a, b) => (stats.countByPhotoId[b.id] ?? 0) - (stats.countByPhotoId[a.id] ?? 0)
      );
      for (let i = 1; i < sorted.length; i++) {
        extras.push(sorted[i].id);
      }
    }
    setSelectedIds(new Set(extras));
    setSelectMenuOpen(false);
  };

  const previewQuality: PreviewQuality = activeBook.previewQuality ?? 'balanced';

  const handleSelectPhoto = (id: string, e?: React.MouseEvent | React.ChangeEvent) => {
    const shiftKey = Boolean(e && 'shiftKey' in e && e.shiftKey);
    if (shiftKey && lastSelectedIdRef.current) {
      const idxA = filteredPhotos.findIndex((p) => p.id === lastSelectedIdRef.current);
      const idxB = filteredPhotos.findIndex((p) => p.id === id);
      if (idxA >= 0 && idxB >= 0) {
        const [start, end] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
        setSelectedIds((prev) => {
          const next = new Set(prev);
          for (let i = start; i <= end; i++) {
            next.add(filteredPhotos[i].id);
          }
          return next;
        });
        lastSelectedIdRef.current = id;
        return;
      }
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    lastSelectedIdRef.current = id;
  };

  const handleImport = async (mode: 'folder' | 'files') => {
    if (!lusterClient.isDesktop()) {
      if (mode === 'folder') folderInputRef.current?.click();
      else filesInputRef.current?.click();
      return;
    }
    setBusy(true);
    try {
      const imported = await lusterClient.importPhotosViaDialog(
        activeBook.id,
        activeBook.title,
        mode,
        previewQuality
      );
      if (imported.length > 0) addPhotos(imported);
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSamplePack = (packId: SamplePackId) => {
    setSampleMenuOpen(false);
    const { added, skippedCount } = lusterClient.loadSamplePhotos(packId, activeBook.photos);
    if (added.length > 0) {
      addPhotos(added);
      setView('all');
      setSelectedFolder(null);
      setSelectedTag(null);
      setSampleNotice(
        skippedCount > 0
          ? `Added ${added.length} high-res sample photo${added.length === 1 ? '' : 's'} (${skippedCount} already in library).`
          : `Added ${added.length} high-res sample photo${added.length === 1 ? '' : 's'} to this book's library.`
      );
    } else {
      setSampleNotice('All photos from this sample pack are already in your library.');
    }
  };

  const handleRestoreSinglePhoto = async (photoId: string) => {
    if (lusterClient.isDesktop()) {
      setBusy(true);
      try {
        const imported = await lusterClient.importPhotosViaDialog(
          activeBook.id,
          activeBook.title,
          'files',
          previewQuality
        );
        if (imported.length > 0) {
          replacePhotoAsset(photoId, imported[0]);
        }
      } finally {
        setBusy(false);
      }
      return;
    }
    restoreTargetIdRef.current = photoId;
    restoreInputRef.current?.click();
  };

  const handleRestoreFileChosen = async (files: FileList | null) => {
    const targetId = restoreTargetIdRef.current;
    restoreTargetIdRef.current = null;
    if (!targetId || !files || files.length === 0) return;
    const imported = await lusterClient.importLocalPhotos(files);
    if (imported.length > 0) {
      replacePhotoAsset(targetId, imported[0]);
    }
  };

  const handleOptimize = async () => {
    if (!lusterClient.isDesktop()) return;
    setBusy(true);
    try {
      await rebuildPreviews(previewQuality);
    } finally {
      setBusy(false);
    }
  };

  const handleBatchAddTag = () => {
    const tag = newTagInput.trim();
    if (!tag || selectedIds.size === 0) return;
    for (const id of selectedIds) {
      const photo = activeBook.photos.find((p) => p.id === id);
      if (photo) {
        updatePhotoTags(id, [...(photo.tags ?? []), tag]);
      }
    }
    setNewTagInput('');
  };

  const confirmAndDelete = () => {
    if (!pendingDeleteIds || pendingDeleteIds.length === 0) return;
    for (const id of pendingDeleteIds) {
      deletePhotoFromLibrary(id);
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of pendingDeleteIds) next.delete(id);
      return next;
    });
    setPendingDeleteIds(null);
  };

  const renderStatusIcons = (photo: PhotoAsset) => {
    const usageCount = stats.countByPhotoId[photo.id] ?? 0;
    const isLibraryDup = stats.duplicatePhotoIds.has(photo.id);
    const isLowRes = stats.lowResPhotoIds.has(photo.id);
    const isBroken = Boolean(photo.broken);

    return (
      <div className="flex items-center gap-1">
        {isBroken && (
          <span
            title="Broken photo link — click Restore to relink"
            className="w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow-xs"
          >
            <ImageOff className="w-3 h-3" />
          </span>
        )}
        {usageCount === 1 && (
          <span
            title="Placed once in book"
            className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
          </span>
        )}
        {usageCount > 1 && (
          <span
            title={`Same photo placed ${usageCount} times in book`}
            className="h-5 px-1.5 rounded-full bg-amber-500 text-stone-950 text-[10px] font-bold font-mono-tabular inline-flex items-center gap-0.5 shadow-xs"
          >
            <AlertTriangle className="w-2.5 h-2.5" />
            {usageCount}×
          </span>
        )}
        {isLibraryDup && (
          <span
            title="Duplicate file in library (imported more than once)"
            className="w-5 h-5 rounded-full bg-violet-600 text-white flex items-center justify-center shadow-xs"
          >
            <Copy className="w-3 h-3" />
          </span>
        )}
        {isLowRes && (
          <span
            title="Low resolution (< 200 DPI on placed page)"
            className="w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow-xs"
          >
            <AlertTriangle className="w-3 h-3" />
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo Library Manager"
      className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      {/* Hidden browser fallbacks */}
      <input
        ref={restoreInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleRestoreFileChosen(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={filesInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void lusterClient.importLocalPhotos(e.target.files).then((list) => {
              if (list.length > 0) addPhotos(list);
            });
          }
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
          if (e.target.files && e.target.files.length > 0) {
            void lusterClient.importLocalPhotos(e.target.files).then((list) => {
              if (list.length > 0) addPhotos(list);
            });
          }
          e.target.value = '';
        }}
      />

      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-6xl h-[86vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-stone-200 bg-stone-50 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-stone-900">Photo Library Manager</h2>
            <p className="text-xs text-stone-500 truncate">
              Organize into virtual folders, tag, rearrange order, restore broken links, or load built-in studio samples.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setSampleMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-950 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                Sample Photos
                <ChevronDown className="w-3 h-3 text-amber-700" />
              </button>
              {sampleMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setSampleMenuOpen(false)}
                  />
                  <div
                    role="menu"
                    className="absolute right-0 mt-1.5 w-80 rounded-xl border border-stone-200 bg-white shadow-xl p-1.5 z-30 space-y-1"
                  >
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                      Built-In High-Res Studio Library
                    </div>
                    {SAMPLE_PHOTO_PACKS.map((pack) => (
                      <button
                        key={pack.id}
                        type="button"
                        role="menuitem"
                        onClick={() => handleLoadSamplePack(pack.id)}
                        className="w-full text-left p-2 rounded-lg hover:bg-amber-50 transition-colors cursor-pointer flex items-start gap-2.5"
                      >
                        <div className="flex -space-x-2 shrink-0 pt-0.5">
                          {pack.previewSrcs.slice(0, 2).map((src, idx) => (
                            <img
                              key={idx}
                              src={src}
                              alt={`${pack.label} sample ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-md object-cover border border-white shadow-xs"
                            />
                          ))}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-stone-900 truncate">
                              {pack.label}
                            </span>
                            <span className="text-[10px] font-mono-tabular text-amber-800 shrink-0">
                              {pack.countLabel}
                            </span>
                          </div>
                          <p className="text-[10px] text-stone-500 mt-0.5 leading-snug">
                            {pack.description}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleImport('folder')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium text-stone-800 whitespace-nowrap cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5 text-amber-700" />
              Import Folder
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleImport('files')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              Add Photos
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Photo Library Manager"
              className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-200/80 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Split: Left Sidebar + Right Grid */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Sidebar */}
          <aside className="w-60 shrink-0 border-r border-stone-200 bg-stone-50/70 p-3.5 overflow-y-auto studio-scroll space-y-5">
            {/* Smart Views */}
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 px-2">
                Library Views
              </div>
              {(
                [
                  { id: 'all', label: 'All Photos', count: activeBook.photos.length },
                  { id: 'unused', label: 'Unused', count: activeBook.photos.filter((p) => (stats.countByPhotoId[p.id] ?? 0) === 0).length },
                  { id: 'multi-placed', label: 'Placed Multiple', count: activeBook.photos.filter((p) => (stats.countByPhotoId[p.id] ?? 0) > 1).length },
                  { id: 'library-dups', label: 'Library Duplicates', count: stats.duplicatePhotoIds.size },
                  { id: 'low-res', label: 'Low Resolution', count: stats.lowResPhotoIds.size },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setSelectedFolder(null);
                    setSelectedTag(null);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    view === item.id && selectedFolder === null && selectedTag === null
                      ? 'bg-amber-100 text-amber-950'
                      : 'text-stone-700 hover:bg-stone-200/60'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono-tabular text-[11px] px-1.5 rounded-full text-stone-500">
                    {item.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Virtual Folders */}
            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 px-2">
                Folders
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newFolderName.trim()) {
                      createVirtualFolder(newFolderName);
                      setNewFolderName('');
                    }
                  }}
                  placeholder="New folder…"
                  className="flex-1 min-w-0 px-2 py-1 text-xs rounded-md border border-stone-300 bg-white focus:outline-none focus:border-amber-600"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newFolderName.trim()) {
                      createVirtualFolder(newFolderName);
                      setNewFolderName('');
                    }
                  }}
                  className="px-2 py-1 rounded-md bg-stone-800 text-white text-xs font-medium hover:bg-stone-900 cursor-pointer"
                >
                  +
                </button>
              </div>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFolder('__unfiled__');
                    setView('all');
                  }}
                  className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs cursor-pointer ${
                    selectedFolder === '__unfiled__'
                      ? 'bg-amber-100 text-amber-950 font-medium'
                      : 'text-stone-600 hover:bg-stone-200/60'
                  }`}
                >
                  <Folder className="w-3.5 h-3.5 opacity-60" />
                  <span className="truncate">Unfiled</span>
                </button>
                {allFolders.map((folder) => (
                  <div key={folder} className="flex items-center group">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFolder(folder);
                        setView('all');
                      }}
                      className={`flex-1 min-w-0 flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs cursor-pointer ${
                        selectedFolder === folder
                          ? 'bg-amber-100 text-amber-950 font-medium'
                          : 'text-stone-700 hover:bg-stone-200/60'
                      }`}
                    >
                      <Folder className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span className="truncate">{folder}</span>
                    </button>
                    {(activeBook.virtualFolders ?? []).includes(folder) && (
                      <button
                        type="button"
                        title={`Delete folder "${folder}"`}
                        onClick={() => {
                          deleteVirtualFolder(folder);
                          if (selectedFolder === folder) setSelectedFolder(null);
                        }}
                        className="p-1 text-stone-400 hover:text-red-600 opacity-0 group-hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Tags */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 px-2">
                Tags
              </div>
              {allTags.length === 0 ? (
                <p className="text-[11px] text-stone-400 px-2">
                  Select photos and add tags to filter quickly.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1 px-1">
                  {allTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setSelectedTag((cur) => (cur === tag ? null : tag))
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                        selectedTag === tag
                          ? 'bg-amber-700 text-white'
                          : 'bg-stone-200/80 text-stone-700 hover:bg-stone-300/80'
                      }`}
                    >
                      <Tag className="w-2.5 h-2.5" />
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Optimization & Broken Images Wizard */}
            <div className="pt-3 border-t border-stone-200 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700">
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-700" />
                Library Health &amp; Optimization
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setWizardOpen(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-[11px] font-semibold cursor-pointer"
                title="Scan for broken links on demand and restore missing photos in-place"
              >
                <Link2 className="w-3.5 h-3.5 text-amber-700" />
                Broken Images Wizard…
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('broken');
                  setSelectedFolder(null);
                  setSelectedTag(null);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  view === 'broken' && selectedFolder === null && selectedTag === null
                    ? 'bg-red-100 text-red-900'
                    : 'text-stone-700 hover:bg-stone-200/60'
                }`}
                title="View photos flagged as broken by the last Broken Images Wizard scan"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ImageOff className="w-3.5 h-3.5 text-red-600" />
                  Broken Links
                </span>
                <span
                  className={`font-mono-tabular text-[11px] px-1.5 rounded-full ${
                    brokenCount > 0 ? 'bg-red-100 text-red-700 font-semibold' : 'text-stone-500'
                  }`}
                >
                  {brokenCount}
                </span>
              </button>
              <select
                aria-label="Preview quality preset"
                value={previewQuality}
                disabled={busy}
                onChange={(e) => setPreviewQuality(e.target.value as PreviewQuality)}
                className="w-full text-xs bg-white border border-stone-300 rounded-lg px-2 py-1.5 text-stone-800"
              >
                <option value="performance">Performance (1024px)</option>
                <option value="balanced">Balanced (1600px)</option>
                <option value="high">Best Quality (2400px)</option>
              </select>
              {lusterClient.isDesktop() && (
                <button
                  type="button"
                  disabled={busy || activeBook.photos.length === 0}
                  onClick={() => void handleOptimize()}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-stone-800 hover:bg-stone-900 disabled:opacity-50 text-white text-[11px] font-medium cursor-pointer"
                >
                  Optimize Previews Now
                </button>
              )}
            </div>
          </aside>

          {/* Right Photo Grid Area */}
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            {/* Search + Select... + Batch Action Bar */}
            <div className="px-4 py-2.5 border-b border-stone-200 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 flex-1 min-w-[260px]">
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search filename or tag…"
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-stone-300 bg-stone-50 focus:bg-white focus:outline-none focus:border-amber-600"
                  />
                </div>

                <div className="relative shrink-0">
                  <button
                    ref={selectBtnRef}
                    type="button"
                    onClick={openSelectMenu}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-stone-50 hover:bg-amber-50 hover:border-amber-300 text-xs font-medium text-stone-700 hover:text-amber-950 cursor-pointer"
                  >
                    <CheckSquare className="w-3.5 h-3.5 text-amber-700" />
                    <span>Select…</span>
                    <ChevronDown className="w-3 h-3 opacity-70" />
                  </button>

                  {selectMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setSelectMenuOpen(false)}
                      />
                      <div
                        role="menu"
                        style={{ top: selectMenuPos.top, left: selectMenuPos.left, width: 240 }}
                        className="fixed z-50 bg-white rounded-xl border border-stone-200 shadow-xl py-1.5 max-h-[340px] overflow-y-auto studio-scroll"
                      >
                        <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                          Quick Select
                        </div>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => selectMatching(() => true)}
                          className="w-full text-left px-3 py-1.5 text-xs text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
                        >
                          All Shown ({filteredPhotos.length})
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() =>
                            selectMatching((p) => (stats.countByPhotoId[p.id] ?? 0) > 0)
                          }
                          className="w-full text-left px-3 py-1.5 text-xs text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
                        >
                          Placed (Used)
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() =>
                            selectMatching((p) => (stats.countByPhotoId[p.id] ?? 0) === 0)
                          }
                          className="w-full text-left px-3 py-1.5 text-xs text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
                        >
                          Unplaced (Unused)
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() =>
                            selectMatching((p) => (stats.countByPhotoId[p.id] ?? 0) > 1)
                          }
                          className="w-full text-left px-3 py-1.5 text-xs text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
                        >
                          Placed Multiple
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => selectMatching((p) => stats.lowResPhotoIds.has(p.id))}
                          className="w-full text-left px-3 py-1.5 text-xs text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          Low Resolution (&lt; 200 DPI)
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() =>
                            selectMatching((p) => !(p.virtualFolder ?? p.relativeFolder))
                          }
                          className="w-full text-left px-3 py-1.5 text-xs text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
                        >
                          Unfiled (No Folder)
                        </button>
                        {stats.duplicatePhotoIds.size > 0 && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={selectExtraDuplicateCopies}
                            className="w-full text-left px-3 py-1.5 text-xs text-violet-800 hover:bg-violet-50 font-medium cursor-pointer"
                          >
                            Extra Duplicate Copies (keep 1)
                          </button>
                        )}
                        {brokenCount > 0 && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => selectMatching((p) => Boolean(p.broken))}
                            className="w-full text-left px-3 py-1.5 text-xs text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            Broken Links ({brokenCount})
                          </button>
                        )}

                        {allTags.length > 0 && (
                          <>
                            <div className="my-1 border-t border-stone-100" />
                            <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                              By Tag
                            </div>
                            {allTags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                role="menuitem"
                                onClick={() =>
                                  selectMatching((p) => (p.tags ?? []).includes(tag))
                                }
                                className="w-full text-left px-3 py-1.5 text-xs text-stone-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer flex items-center gap-1.5"
                              >
                                <Tag className="w-3 h-3 text-amber-700" />
                                <span className="truncate">{tag}</span>
                              </button>
                            ))}
                          </>
                        )}

                        <div className="my-1 border-t border-stone-100" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setSelectedIds(new Set());
                            setSelectMenuOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs text-stone-500 hover:bg-stone-100 cursor-pointer"
                        >
                          Clear Selection
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {selectedIds.size > 0 ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-amber-900">
                    {selectedIds.size} selected
                  </span>
                  <select
                    aria-label="Move selected photos to folder"
                    defaultValue=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      assignPhotosToFolder(
                        Array.from(selectedIds),
                        val === '__unfiled__' ? undefined : val
                      );
                      e.target.value = '';
                    }}
                    className="px-2 py-1 text-xs rounded-md border border-stone-300 bg-white"
                  >
                    <option value="">Move to Folder…</option>
                    <option value="__unfiled__">Unfiled</option>
                    {allFolders.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                  <div className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleBatchAddTag();
                      }}
                      placeholder="Add tag…"
                      className="w-24 px-2 py-1 text-xs rounded-md border border-stone-300"
                    />
                    <button
                      type="button"
                      onClick={handleBatchAddTag}
                      className="px-2 py-1 rounded-md bg-stone-800 text-white text-[11px] font-medium cursor-pointer"
                    >
                      Tag
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteIds(Array.from(selectedIds))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="text-stone-500 hover:text-stone-800 text-xs cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              ) : (
                <span className="text-[11px] text-stone-400">
                  Shift+Click to select a range · Drag cards to rearrange order
                </span>
              )}
            </div>

            {/* Grid or Grouped Duplicates View */}
            <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-3">
              {sampleNotice && (
                <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Sparkles className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    {sampleNotice}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSampleNotice(null)}
                    aria-label="Dismiss notice"
                    className="p-0.5 rounded text-amber-700 hover:bg-amber-200/60 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {filteredPhotos.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-stone-400 text-center space-y-2.5 py-12">
                  <FolderInput className="w-10 h-10 opacity-40" />
                  <p className="text-sm font-medium text-stone-600">
                    {view === 'broken'
                      ? 'No broken links flagged yet'
                      : 'No photos match this view'}
                  </p>
                  <p className="text-xs max-w-sm">
                    {view === 'broken'
                      ? 'Run the Broken Images Wizard in the sidebar to scan your library for missing files.'
                      : 'Try clearing filters, importing photos, or loading the built-in high-resolution studio sample pack.'}
                  </p>
                  {view !== 'broken' && (
                    <button
                      type="button"
                      onClick={() => handleLoadSamplePack('all-12')}
                      className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Load 12 High-Res Sample Photos
                    </button>
                  )}
                </div>
              ) : view === 'library-dups' ? (
                <div className="space-y-4">
                  <div className="p-3 rounded-xl bg-violet-50 border border-violet-200 text-xs text-violet-950 flex items-center justify-between gap-3">
                    <span>
                      <strong>All matching copies</strong> of each duplicate file are grouped
                      inside boxes below. Keep at least one copy before deleting — or use{' '}
                      <strong>Select… → Extra Duplicate Copies</strong>.
                    </span>
                    <button
                      type="button"
                      onClick={selectExtraDuplicateCopies}
                      className="px-2.5 py-1 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      Select Extras
                    </button>
                  </div>

                  {duplicateGroups.map(([hash, group]) => {
                    const label =
                      group.length === 2
                        ? 'Duplicate Pair (2 copies)'
                        : group.length === 3
                        ? 'Duplicate Triplet (3 copies)'
                        : `Duplicate Group (${group.length} copies)`;
                    return (
                      <div
                        key={hash}
                        className="p-3 rounded-2xl border-2 border-violet-300 bg-violet-50/35 space-y-2.5"
                      >
                        <div className="flex items-center justify-between px-1">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-900">
                            <Copy className="w-3.5 h-3.5 text-violet-700" />
                            {label}
                          </span>
                          <span className="text-[11px] font-mono text-violet-700/80 truncate max-w-xs">
                            {group[0].filename}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                          {group.map((photo) => {
                            const isSelected = selectedIds.has(photo.id);
                            const isBroken = Boolean(photo.broken);
                            const folderLabel = photo.virtualFolder ?? photo.relativeFolder;
                            return (
                              <div
                                key={photo.id}
                                onClick={(e) => {
                                  if (e.shiftKey || e.ctrlKey || e.metaKey) {
                                    e.preventDefault();
                                    handleSelectPhoto(photo.id, e);
                                  }
                                }}
                                className={`rounded-xl border overflow-hidden bg-white flex flex-col transition-all ${
                                  isSelected
                                    ? 'border-amber-600 ring-2 ring-amber-500/30'
                                    : 'border-violet-200 hover:border-violet-400'
                                }`}
                              >
                                <div className="aspect-[4/3] bg-stone-100 relative overflow-hidden group">
                                  {isBroken ? (
                                    <div className="w-full h-full flex flex-col items-center justify-center bg-red-50 text-red-700 p-2 text-center gap-1">
                                      <ImageOff className="w-6 h-6" />
                                      <span className="text-[10px] font-semibold">Broken Image</span>
                                    </div>
                                  ) : (
                                    <img
                                      src={photo.thumbnailSrc}
                                      alt={photo.filename}
                                      loading="lazy"
                                      decoding="async"
                                      className="w-full h-full object-cover"
                                    />
                                  )}
                                  <div className="absolute top-1.5 left-1.5">
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleSelectPhoto(photo.id, e);
                                      }}
                                      onChange={() => {}}
                                      aria-label={`Select ${photo.filename}`}
                                      className="w-4 h-4 accent-amber-700 cursor-pointer rounded"
                                    />
                                  </div>
                                  <div className="absolute top-1.5 right-1.5">
                                    {renderStatusIcons(photo)}
                                  </div>
                                  <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button
                                      type="button"
                                      title="Inspect full resolution"
                                      onClick={() => setLightboxPhoto(photo.id)}
                                      className="p-1 rounded-md bg-stone-900/75 hover:bg-stone-900 text-white cursor-pointer"
                                    >
                                      <ZoomIn className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      title="Delete photo from library"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setPendingDeleteIds([photo.id]);
                                      }}
                                      className="p-1 rounded-md bg-red-600/90 hover:bg-red-700 text-white cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                                <div className="p-2 space-y-0.5">
                                  <p className="text-[11px] font-medium text-stone-800 truncate">
                                    {photo.filename}
                                  </p>
                                  <p className="text-[10px] text-stone-500 truncate">
                                    {folderLabel || 'Unfiled'}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {filteredPhotos.slice(0, visibleLimit).map((photo) => {
                    const isSelected = selectedIds.has(photo.id);
                    const isBroken = Boolean(photo.broken);
                    const folderLabel = photo.virtualFolder ?? photo.relativeFolder;
                    return (
                      <div
                        key={photo.id}
                        draggable
                        onClick={(e) => {
                          if (e.shiftKey || e.ctrlKey || e.metaKey) {
                            e.preventDefault();
                            handleSelectPhoto(photo.id, e);
                          }
                        }}
                        onDragStart={() => setDragPhotoId(photo.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragPhotoId && dragPhotoId !== photo.id) {
                            reorderPhotosInLibrary(dragPhotoId, photo.id);
                          }
                          setDragPhotoId(null);
                        }}
                        className={`rounded-xl border overflow-hidden bg-white flex flex-col transition-all ${
                          isSelected
                            ? 'border-amber-600 ring-2 ring-amber-500/30'
                            : 'border-stone-200 hover:border-stone-300'
                        }`}
                      >
                        {/* Thumbnail */}
                        <div className="aspect-[4/3] bg-stone-100 relative overflow-hidden group">
                          {isBroken ? (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-red-50 text-red-700 p-2 text-center gap-1">
                              <ImageOff className="w-6 h-6" />
                              <span className="text-[10px] font-semibold">Broken Image</span>
                            </div>
                          ) : (
                            <img
                              src={photo.thumbnailSrc}
                              alt={photo.filename}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          )}

                          {/* Top-left Select checkbox + Drag grip */}
                          <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectPhoto(photo.id, e);
                              }}
                              onChange={() => {}}
                              aria-label={`Select ${photo.filename}`}
                              className="w-4 h-4 accent-amber-700 cursor-pointer rounded"
                            />
                            <span
                              title="Drag to reorder"
                              className="w-4 h-4 rounded bg-stone-900/50 text-white flex items-center justify-center cursor-grab opacity-0 group-hover:opacity-100"
                            >
                              <GripVertical className="w-3 h-3" />
                            </span>
                          </div>

                          {/* Top-right Icon-Only Status Badges */}
                          <div className="absolute top-1.5 right-1.5">
                            {renderStatusIcons(photo)}
                          </div>

                          {/* Bottom hover actions */}
                          <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              title="Inspect full resolution"
                              onClick={() => setLightboxPhoto(photo.id)}
                              className="p-1 rounded-md bg-stone-900/75 hover:bg-stone-900 text-white cursor-pointer"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Restore / Replace image file"
                              onClick={() => void handleRestoreSinglePhoto(photo.id)}
                              className="p-1 rounded-md bg-amber-700/90 hover:bg-amber-800 text-white cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete photo from library"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPendingDeleteIds([photo.id]);
                              }}
                              className="p-1 rounded-md bg-red-600/90 hover:bg-red-700 text-white cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Meta footer */}
                        <div className="p-2 space-y-1">
                          <p className="text-[11px] font-medium text-stone-800 truncate" title={photo.filename}>
                            {photo.filename}
                          </p>
                          <div className="flex items-center justify-between gap-1 text-[10px] text-stone-500">
                            <span className="truncate">{folderLabel || 'Unfiled'}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingTagPhotoId((cur) => (cur === photo.id ? null : photo.id))
                              }
                              className="text-amber-800 hover:underline shrink-0 cursor-pointer"
                            >
                              + Tag
                            </button>
                          </div>
                          {(photo.tags ?? []).length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {(photo.tags ?? []).map((t) => (
                                <span
                                  key={t}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-stone-100 text-stone-600 text-[9px]"
                                >
                                  {t}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updatePhotoTags(
                                        photo.id,
                                        (photo.tags ?? []).filter((x) => x !== t)
                                      )
                                    }
                                    className="hover:text-red-600 cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                          {editingTagPhotoId === photo.id && (
                            <input
                              type="text"
                              autoFocus
                              placeholder="Tag + Enter…"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  const val = e.currentTarget.value.trim();
                                  if (val) {
                                    updatePhotoTags(photo.id, [...(photo.tags ?? []), val]);
                                  }
                                  setEditingTagPhotoId(null);
                                } else if (e.key === 'Escape') {
                                  setEditingTagPhotoId(null);
                                }
                              }}
                              onBlur={() => setEditingTagPhotoId(null)}
                              className="w-full px-1.5 py-0.5 text-[10px] border border-amber-400 rounded bg-amber-50/40 focus:outline-none"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {view !== 'library-dups' && filteredPhotos.length > visibleLimit && (
                <div className="pt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 100)}
                    className="px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-700 cursor-pointer"
                  >
                    Load More ({filteredPhotos.length - visibleLimit} remaining)
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {wizardOpen && (
        <BrokenImagesWizardModal onClose={() => setWizardOpen(false)} />
      )}

      {/* Delete Confirmation Overlay */}
      {pendingDeleteIds && pendingDeleteIds.length > 0 && (() => {
        const placedCount = pendingDeleteIds.filter(
          (id) => (stats.countByPhotoId[id] ?? 0) > 0
        ).length;
        return (
          <div
            role="alertdialog"
            aria-modal="true"
            className="fixed inset-0 z-60 bg-stone-950/60 flex items-center justify-center p-4"
            onClick={() => setPendingDeleteIds(null)}
          >
            <div
              className="bg-white rounded-2xl border border-stone-200 shadow-2xl max-w-md w-full p-5 space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-full bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </span>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-stone-900">
                    Delete {pendingDeleteIds.length}{' '}
                    {pendingDeleteIds.length === 1 ? 'photo' : 'photos'} from library?
                  </h3>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {placedCount > 0 ? (
                      <>
                        <strong>
                          {placedCount} {placedCount === 1 ? 'photo is' : 'photos are'} currently
                          placed in your book
                        </strong>{' '}
                        and will be cleared from those frames. You can undo with Ctrl+Z.
                      </>
                    ) : (
                      'These photos will be removed from this book’s library. You can undo with Ctrl+Z.'
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteIds(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmAndDelete}
                  className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Delete {pendingDeleteIds.length === 1 ? 'Photo' : `${pendingDeleteIds.length} Photos`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
