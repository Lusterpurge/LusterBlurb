import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Search,
  ImageOff,
  CheckCircle2,
  FolderSearch,
  Link2,
  RefreshCw,
  AlertTriangle,
  Info,
} from 'lucide-react';
import type { PhotoAsset } from '../uiTypes';
import { useBookStore } from '../store/bookStore';
import { lusterClient } from '../client/lusterClient';

interface BrokenImagesWizardModalProps {
  onClose: () => void;
}

function probeImageUrl(url: string): Promise<boolean> {
  if (!url) return Promise.resolve(false);
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      resolve(false);
    }, 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img.naturalWidth > 0);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    img.src = url;
  });
}

export const BrokenImagesWizardModal: React.FC<BrokenImagesWizardModalProps> = ({
  onClose,
}) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const importProgress = useBookStore((s) => s.importProgress);
  const setBrokenPhotoScanResults = useBookStore((s) => s.setBrokenPhotoScanResults);
  const batchReplacePhotoAssets = useBookStore((s) => s.batchReplacePhotoAssets);
  const restoreAllBrokenPhotos = useBookStore((s) => s.restoreAllBrokenPhotos);

  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<{ checked: number; total: number } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{
    processed: number;
    total: number;
    currentFile: string;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const folderInputRef = useRef<HTMLInputElement>(null);

  const brokenPhotos = useMemo(
    () => (activeBook ? activeBook.photos.filter((p) => Boolean(p.broken)) : []),
    [activeBook]
  );

  if (!activeBook) return null;

  const isDesktop = lusterClient.isDesktop();
  const isBusy = scanning || restoring;
  const activeRestoreProgress = restoreProgress
    ? restoreProgress
    : restoring && importProgress && importProgress.total > 0
    ? {
        processed: importProgress.processed,
        total: importProgress.total,
        currentFile: importProgress.currentFile || '',
      }
    : null;

  const handleManualScan = async () => {
    const photos = activeBook.photos;
    setScanning(true);
    setStatusMessage(null);
    setScanProgress({ checked: 0, total: photos.length });

    const brokenIds: string[] = [];
    const batchSize = 20;

    for (let i = 0; i < photos.length; i += batchSize) {
      const slice = photos.slice(i, i + batchSize);
      const results = await Promise.all(
        slice.map(async (p) => {
          const ok = await probeImageUrl(p.thumbnailSrc || p.src);
          return { id: p.id, ok };
        })
      );
      for (const r of results) {
        if (!r.ok) brokenIds.push(r.id);
      }
      setScanProgress({ checked: Math.min(photos.length, i + slice.length), total: photos.length });
    }

    setBrokenPhotoScanResults(brokenIds);
    setScanning(false);
    setStatusMessage(
      brokenIds.length === 0
        ? `Scan complete: all ${photos.length} photos are healthy!`
        : `Scan complete: found ${brokenIds.length} broken photo link${brokenIds.length === 1 ? '' : 's'} out of ${photos.length} (saved to library).`
    );
  };

  /**
   * Matches broken photos by filename (case-insensitive) from a user-selected folder
   * and replaces them IN-PLACE — preserving all page placements and creating ZERO duplicates.
   */
  const handleRestoreFromOriginalFolderFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setRestoring(true);
    setStatusMessage(null);

    try {
      // Index broken photos by lowercase filename (supporting multiple broken entries with same name)
      const brokenByName = new Map<string, PhotoAsset[]>();
      for (const p of brokenPhotos) {
        const key = p.filename.toLowerCase();
        const arr = brokenByName.get(key);
        if (arr) arr.push(p);
        else brokenByName.set(key, [p]);
      }

      const matchedFiles: Array<{ file: File; targetIds: string[] }> = [];
      for (const file of Array.from(files)) {
        const key = file.name.toLowerCase();
        const targets = brokenByName.get(key);
        if (targets && targets.length > 0) {
          matchedFiles.push({ file, targetIds: targets.map((t) => t.id) });
          brokenByName.delete(key); // Match once per filename
        }
      }

      if (matchedFiles.length === 0) {
        setStatusMessage(
          'No filenames in that folder matched your broken photos. Try selecting the parent folder containing your original images.'
        );
        return;
      }

      setRestoreProgress({
        processed: 0,
        total: matchedFiles.length,
        currentFile: matchedFiles[0].file.name,
      });

      const imported = await lusterClient.importLocalPhotos(
        matchedFiles.map((m) => m.file),
        (processed, total, currentFile) => {
          setRestoreProgress({ processed, total, currentFile });
        }
      );

      const replacements: Record<string, PhotoAsset> = {};
      for (let i = 0; i < imported.length && i < matchedFiles.length; i++) {
        for (const targetId of matchedFiles[i].targetIds) {
          replacements[targetId] = imported[i];
        }
      }

      const restoredCount = batchReplacePhotoAssets(replacements);
      const remaining = Math.max(0, brokenPhotos.length - restoredCount);
      setStatusMessage(
        `Restored ${restoredCount} broken photo${restoredCount === 1 ? '' : 's'} in-place (0 duplicates added).` +
          (remaining > 0 ? ` ${remaining} still missing — you can select another folder.` : ' All broken photos are fixed!')
      );
    } finally {
      setRestoreProgress(null);
      setRestoring(false);
    }
  };

  const handleDesktopRestoreFromOriginals = async () => {
    if (!isDesktop) {
      folderInputRef.current?.click();
      return;
    }
    setRestoring(true);
    setStatusMessage(null);
    try {
      const imported = await lusterClient.importPhotosViaDialog(
        activeBook.id,
        activeBook.title,
        'folder',
        activeBook.previewQuality ?? 'balanced',
        true
      );
      if (imported.length === 0) return;

      const importedByName = new Map<string, PhotoAsset>();
      for (const imp of imported) {
        importedByName.set(imp.filename.toLowerCase(), imp);
      }

      const replacements: Record<string, PhotoAsset> = {};
      for (const broken of brokenPhotos) {
        const match = importedByName.get(broken.filename.toLowerCase());
        if (match) replacements[broken.id] = match;
      }

      const restoredCount = batchReplacePhotoAssets(replacements);
      const remaining = Math.max(0, brokenPhotos.length - restoredCount);
      setStatusMessage(
        restoredCount > 0
          ? `Matched & restored ${restoredCount} broken photo${restoredCount === 1 ? '' : 's'} in-place (0 duplicates added).` +
              (remaining > 0 ? ` ${remaining} still missing.` : '')
          : 'No filenames in that folder matched your broken photos.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const handleRelinkBookFolder = async () => {
    setRestoring(true);
    setStatusMessage(null);
    try {
      const ok = await restoreAllBrokenPhotos();
      if (ok) {
        setStatusMessage(
          'Re-linked book photo library folder and refreshed all thumbnails & previews.'
        );
      }
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Broken Images Wizard"
      className="fixed inset-0 z-60 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <input
        ref={folderInputRef}
        type="file"
        accept="image/*"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          void handleRestoreFromOriginalFolderFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div
        className="bg-white rounded-2xl border border-stone-200 shadow-2xl max-w-xl w-full overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 bg-stone-50 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-red-100 text-red-700 flex items-center justify-center">
              <ImageOff className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-stone-900">Broken Images Wizard</h2>
              <p className="text-[11px] text-stone-500">
                Scan on demand and restore missing photos without creating duplicates.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Close Broken Images Wizard"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/70 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto studio-scroll space-y-4">
          {/* Localhost vs Desktop info callout */}
          {!isDesktop && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1 leading-relaxed">
                <p className="font-semibold">Running in Browser Preview (localhost)</p>
                <p className="text-[11px] text-amber-900">
                  Browser mode uses temporary session links that expire when the tab refreshes.
                  For permanent photo quarantine on disk (stored in{' '}
                  <code className="bg-amber-100 px-1 rounded">Documents\PhotoBooks</code>), open the{' '}
                  <strong>BookSmith Desktop window</strong> launched by{' '}
                  <code className="bg-amber-100 px-1 rounded">npm run dev</code>. You can still use
                  Option 1 below right now to re-match broken photos without duplicates.
                </p>
              </div>
            </div>
          )}

          {/* Step 1: Manual Scan */}
          <div className="p-4 rounded-xl border border-stone-200 bg-stone-50/70 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-stone-900">
                  Step 1: Scan Library for Broken Links
                </h3>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Currently flagged:{' '}
                  <strong className={brokenPhotos.length > 0 ? 'text-red-700' : 'text-emerald-700'}>
                    {brokenPhotos.length} broken
                  </strong>{' '}
                  of {activeBook.photos.length} total photos.
                </p>
              </div>
              <button
                type="button"
                disabled={scanning || restoring}
                onClick={() => void handleManualScan()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-900 disabled:opacity-50 text-white text-xs font-medium cursor-pointer shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                {scanning ? 'Scanning…' : 'Scan Library Now'}
              </button>
            </div>

            {scanning && scanProgress && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-stone-600 font-mono-tabular">
                  <span>Checking thumbnails…</span>
                  <span>
                    {scanProgress.checked} / {scanProgress.total}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-stone-200 overflow-hidden">
                  <div
                    className="h-full bg-amber-700 transition-all duration-150"
                    style={{
                      width: `${
                        scanProgress.total > 0
                          ? Math.round((scanProgress.checked / scanProgress.total) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Restore Options */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-stone-900">
              Step 2: Restore Broken Photos (Preserves All Page Placements)
            </h3>

            {/* Option 1: Re-upload / Match from Original Photo Folder */}
            <div className="p-3.5 rounded-xl border border-stone-200 bg-white space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-stone-900">
                    Option A: Point to Original Photo Folder(s)
                  </p>
                  <p className="text-[11px] text-stone-500 mt-0.5 leading-relaxed">
                    Select the folder on your computer containing your original photos (subfolders
                    included). BookSmith matches broken images by filename and restores them{' '}
                    <strong>in-place</strong> with zero duplicates.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={scanning || restoring || brokenPhotos.length === 0}
                  onClick={() => void handleDesktopRestoreFromOriginals()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  <FolderSearch className="w-3.5 h-3.5" />
                  {restoring ? 'Restoring…' : 'Select Original Folder…'}
                </button>
              </div>
            </div>

            {/* Option 2: Point to Existing Book Library Folder (Desktop) */}
            <div className="p-3.5 rounded-xl border border-stone-200 bg-white space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-stone-900">
                    Option B: Point to BookSmith Library Folder
                  </p>
                  <p className="text-[11px] text-stone-500 mt-0.5 leading-relaxed">
                    If you moved your book folder (default location:{' '}
                    <code className="bg-stone-100 px-1 rounded">Documents\PhotoBooks</code>), point
                    BookSmith to that folder to relink and rebuild all thumbnails &amp; previews.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!isDesktop || scanning || restoring}
                  onClick={() => void handleRelinkBookFolder()}
                  title={
                    isDesktop
                      ? 'Locate your moved BookSmith book folder'
                      : 'Available in the BookSmith Desktop app'
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 disabled:opacity-45 text-stone-800 text-xs font-medium cursor-pointer shrink-0"
                >
                  <Link2 className="w-3.5 h-3.5 text-amber-700" />
                  Relink Library…
                </button>
              </div>
            </div>
          </div>

          {/* Restore Progress Meter */}
          {restoring && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-amber-950">
                <span>
                  {activeRestoreProgress
                    ? `Restoring ${activeRestoreProgress.processed} / ${activeRestoreProgress.total} photos…`
                    : 'Restoring & refreshing library previews…'}
                </span>
                {activeRestoreProgress && activeRestoreProgress.total > 0 && (
                  <span className="font-mono-tabular text-[11px] text-amber-800">
                    {Math.round(
                      (activeRestoreProgress.processed / activeRestoreProgress.total) * 100
                    )}
                    %
                  </span>
                )}
              </div>
              <div className="h-2 w-full rounded-full bg-amber-200/80 overflow-hidden">
                <div
                  className={`h-full bg-amber-700 transition-all duration-150 ${
                    activeRestoreProgress ? '' : 'w-1/2 animate-pulse'
                  }`}
                  style={
                    activeRestoreProgress && activeRestoreProgress.total > 0
                      ? {
                          width: `${Math.min(
                            100,
                            Math.round(
                              (activeRestoreProgress.processed / activeRestoreProgress.total) *
                                100
                            )
                          )}%`,
                        }
                      : undefined
                  }
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-amber-900/80">
                <span className="truncate max-w-[300px]">
                  {activeRestoreProgress?.currentFile || 'Matching and loading image files…'}
                </span>
                <span className="shrink-0 font-medium">Please wait until finished</span>
              </div>
            </div>
          )}

          {/* Live Status Feedback */}
          {statusMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
              {brokenPhotos.length === 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              )}
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Broken Filename Sample Preview */}
          {brokenPhotos.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-stone-500">
                <span className="font-semibold text-stone-700">
                  Flagged Broken Photos ({brokenPhotos.length})
                </span>
                <button
                  type="button"
                  onClick={() => setBrokenPhotoScanResults([])}
                  className="text-stone-500 hover:text-stone-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Clear Flags
                </button>
              </div>
              <div className="max-h-32 overflow-y-auto studio-scroll rounded-lg border border-stone-200 bg-stone-50 p-2 text-[11px] font-mono text-stone-600 space-y-0.5">
                {brokenPhotos.slice(0, 50).map((p) => (
                  <div key={p.id} className="truncate">
                    {p.virtualFolder ?? p.relativeFolder ? `${p.virtualFolder ?? p.relativeFolder}/` : ''}
                    {p.filename}
                  </div>
                ))}
                {brokenPhotos.length > 50 && (
                  <div className="text-stone-400 italic">
                    …and {brokenPhotos.length - 50} more
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-3">
          <span className="text-[11px] text-stone-500">
            {isBusy ? 'Processing — please wait before closing this window.' : ''}
          </span>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:bg-stone-300 disabled:text-stone-500 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
          >
            {restoring ? 'Restoring…' : scanning ? 'Scanning…' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
