import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  BookMarked,
  GitBranch,
  History,
  RotateCcw,
  Copy,
  Trash2,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Loader2,
  ShieldAlert,
  Save,
} from 'lucide-react';
import type {
  BookDiskSizeEstimate,
  BookPage,
  BookProject,
  BookVersionMeta,
  PhotoAsset,
} from '../uiTypes';
import { diffBookVersions, BookDiffSummary } from '@shared/versionDiff';
import { BLURB_FORMATS } from '../lib/blurbSpecs';
import { getEffectiveBookTheme } from '../lib/themesAndTemplates';
import { lusterClient } from '../client/lusterClient';
import { useBookStore } from '../store/bookStore';

interface VersionsModalProps {
  bookId: string;
  bookTitle: string;
  isEditorContext?: boolean;
  onClose: () => void;
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDelta(n: number, noun: string): string {
  if (n === 0) return `Same ${noun}`;
  return `${n > 0 ? '+' : ''}${n} ${noun}`;
}

const MiniPageCompareCard: React.FC<{
  label: string;
  page: BookPage | null;
  book: BookProject;
}> = ({ label, page, book }) => {
  const format = BLURB_FORMATS[book.formatId];
  const theme = getEffectiveBookTheme(book);
  const photoMap = useMemo(
    () => new Map<string, PhotoAsset>(book.photos.map((p) => [p.id, p])),
    [book.photos]
  );

  const previewH = 128;
  const previewW = Math.round((format.trimWidthIn / format.trimHeightIn) * previewH);

  return (
    <div className="flex flex-col items-center gap-1.5">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
        {label}
      </span>
      {!page ? (
        <div
          style={{ width: previewW, height: previewH }}
          className="rounded border border-dashed border-stone-300 bg-stone-100 flex items-center justify-center text-[11px] text-stone-400"
        >
          Not present
        </div>
      ) : (
        <div
          style={{
            width: previewW,
            height: previewH,
            backgroundColor:
              page.background.mode === 'solid' || page.background.mode === 'texture'
                ? page.background.color || theme.pageBg
                : theme.pageBg,
          }}
          className="relative rounded border border-stone-300 overflow-hidden shadow-xs"
        >
          {page.background.mode === 'photo' && page.background.photoId && (
            <img
              src={photoMap.get(page.background.photoId)?.thumbnailSrc}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
              style={{ opacity: page.background.photoOpacity ?? 0.25 }}
            />
          )}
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
                <div
                  key={el.id}
                  style={{
                    ...style,
                    borderWidth: el.borderWidthIn > 0 ? '1px' : undefined,
                    borderColor: el.borderWidthIn > 0 ? el.borderColor : undefined,
                    borderStyle: el.borderWidthIn > 0 ? 'solid' : undefined,
                  }}
                  className="absolute overflow-hidden bg-stone-200"
                >
                  {asset && (
                    <img
                      src={asset.thumbnailSrc}
                      alt=""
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
                className="absolute bg-stone-500/20 rounded-[1px] overflow-hidden px-0.5 text-[6px] leading-tight text-stone-700"
              >
                {el.content}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const VersionsModal: React.FC<VersionsModalProps> = ({
  bookId,
  bookTitle,
  isEditorContext = false,
  onClose,
}) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const publishEditionAction = useBookStore((s) => s.publishEdition);
  const saveAlternateAction = useBookStore((s) => s.saveAlternateVersion);
  const restoreBookVersion = useBookStore((s) => s.restoreBookVersion);
  const promoteRecoveryToMain = useBookStore((s) => s.promoteRecoveryToMain);
  const forkVersionToNewBook = useBookStore((s) => s.forkVersionToNewBook);
  const manualSave = useBookStore((s) => s.manualSave);

  const [currentBook, setCurrentBook] = useState<BookProject | null>(
    activeBook?.id === bookId ? activeBook : null
  );
  const [versions, setVersions] = useState<BookVersionMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFilename, setSelectedFilename] = useState<string | null>(null);
  const [inspectedBook, setInspectedBook] = useState<BookProject | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [selectedDiffPageId, setSelectedDiffPageId] = useState<string | null>(null);
  const [showAllBackups, setShowAllBackups] = useState(false);

  // Action forms
  const [showPublishForm, setShowPublishForm] = useState(false);
  const [editionNotes, setEditionNotes] = useState('');
  const [showAltForm, setShowAltForm] = useState(false);
  const [altLabel, setAltLabel] = useState('');
  const [altDescription, setAltDescription] = useState('');

  // Rename / Delete / Fork confirmation state
  const [renaming, setRenaming] = useState(false);
  const [renameLabel, setRenameLabel] = useState('');
  const [renameDesc, setRenameDesc] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [forkOpen, setForkOpen] = useState(false);
  const [forkTitle, setForkTitle] = useState('');
  const [diskEstimate, setDiskEstimate] = useState<BookDiskSizeEstimate | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const refreshData = async () => {
    setLoading(true);
    try {
      const [loadedBook, list] = await Promise.all([
        activeBook?.id === bookId
          ? Promise.resolve(activeBook)
          : lusterClient.loadBook(bookId),
        lusterClient.listVersions(bookId),
      ]);
      setCurrentBook(loadedBook);
      setVersions(list);
      if (list.length > 0 && (!selectedFilename || !list.some((v) => v.filename === selectedFilename))) {
        setSelectedFilename(list[0].filename);
      } else if (list.length === 0) {
        setSelectedFilename(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  // Sync if activeBook updates while modal is open
  useEffect(() => {
    if (activeBook?.id === bookId) {
      setCurrentBook(activeBook);
    }
  }, [activeBook, bookId]);

  // Load selected version read-only for comparison
  useEffect(() => {
    if (!selectedFilename) {
      setInspectedBook(null);
      return;
    }
    let alive = true;
    setInspectLoading(true);
    setRenaming(false);
    setConfirmDelete(false);
    setForkOpen(false);
    setSelectedDiffPageId(null);

    void lusterClient
      .inspectVersion(bookId, selectedFilename)
      .then((res) => {
        if (!alive) return;
        setInspectedBook(res?.book ?? null);
      })
      .finally(() => {
        if (alive) setInspectLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [bookId, selectedFilename]);

  const selectedMeta = useMemo(
    () => versions.find((v) => v.filename === selectedFilename) ?? null,
    [versions, selectedFilename]
  );

  const editions = useMemo(
    () =>
      versions
        .filter((v) => v.kind === 'edition')
        .sort((a, b) => (b.editionNumber ?? 0) - (a.editionNumber ?? 0)),
    [versions]
  );

  const alternates = useMemo(
    () => versions.filter((v) => v.kind === 'alternate'),
    [versions]
  );

  const recoveryAndSafety = useMemo(
    () => versions.filter((v) => v.kind === 'recovery' || v.kind === 'pre-restore'),
    [versions]
  );

  const manualSaves = useMemo(
    () =>
      versions.filter(
        (v) => v.kind === 'manual' || v.kind === 'auto' || v.kind === 'open'
      ),
    [versions]
  );

  const visibleAutoBackups = showAllBackups ? manualSaves : manualSaves.slice(0, 3);

  const diff: BookDiffSummary | null = useMemo(() => {
    if (!currentBook || !inspectedBook) return null;
    return diffBookVersions(currentBook, inspectedBook);
  }, [currentBook, inspectedBook]);

  const nextEditionNum = useMemo(() => {
    const maxFromList = editions.reduce((m, e) => Math.max(m, e.editionNumber ?? 0), 0);
    return Math.max(maxFromList, currentBook?.latestEditionNumber ?? 0) + 1;
  }, [editions, currentBook?.latestEditionNumber]);

  const handleManualSaveNow = async () => {
    setBusyAction('manual-save');
    try {
      await manualSave();
      setStatusMessage('Book saved manually (.booksmith updated & temporary autosave cleared).');
      await refreshData();
    } finally {
      setBusyAction(null);
    }
  };

  const handlePublishEdition = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('publish');
    try {
      const edNum = await publishEditionAction(editionNotes);
      setEditionNotes('');
      setShowPublishForm(false);
      setStatusMessage(`Published Edition ${edNum} permanently.`);
      await refreshData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveAlternate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!altLabel.trim()) return;
    setBusyAction('alternate');
    try {
      await saveAlternateAction(altLabel, altDescription);
      setAltLabel('');
      setAltDescription('');
      setShowAltForm(false);
      setStatusMessage(`Saved alternate version "${altLabel.trim()}".`);
      await refreshData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestore = async () => {
    if (!selectedMeta) return;
    setBusyAction('restore');
    try {
      const ok = await restoreBookVersion(bookId, selectedMeta.filename);
      if (ok) {
        setStatusMessage(
          `Restored "${selectedMeta.label}". A "Before Restore" safety snapshot was automatically saved.`
        );
        await refreshData();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenForkDialog = async () => {
    if (!selectedMeta) return;
    setForkTitle(`${currentBook?.title ?? bookTitle} — ${selectedMeta.label}`);
    setForkOpen(true);
    const est = await lusterClient.estimateBookDiskSize(bookId);
    setDiskEstimate(est);
  };

  const handleConfirmFork = async () => {
    if (!selectedMeta) return;
    setBusyAction('fork');
    try {
      const ok = await forkVersionToNewBook(bookId, selectedMeta.filename, forkTitle, false);
      if (ok) {
        setForkOpen(false);
        setStatusMessage(`Created independent book "${forkTitle.trim()}" on your My Books shelf.`);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMeta) return;
    await lusterClient.renameVersion(bookId, selectedMeta.filename, renameLabel, renameDesc);
    setRenaming(false);
    await refreshData();
  };

  const handleDeleteVersion = async () => {
    if (!selectedMeta) return;
    await lusterClient.deleteVersion(bookId, selectedMeta.filename);
    setConfirmDelete(false);
    setSelectedFilename(null);
    await refreshData();
  };

  const handlePromoteRecovery = async () => {
    setBusyAction('promote');
    try {
      await promoteRecoveryToMain();
      setStatusMessage('Recovered book has been officially rolled into the main version.');
      await refreshData();
    } finally {
      setBusyAction(null);
    }
  };

  const selectedDiffItem = diff?.changedPages.find((p) => p.pageId === selectedDiffPageId) ?? null;
  const compareCurrentPage =
    selectedDiffItem && currentBook
      ? currentBook.pages.find((p) => p.id === selectedDiffItem.pageId) ?? null
      : null;
  const compareTargetPage =
    selectedDiffItem && inspectedBook
      ? inspectedBook.pages.find((p) => p.id === selectedDiffItem.pageId) ?? null
      : null;

  const renderVersionButton = (item: BookVersionMeta) => {
    const active = item.filename === selectedFilename;
    return (
      <button
        key={item.filename}
        type="button"
        onClick={() => setSelectedFilename(item.filename)}
        className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
          active
            ? 'border-amber-600 bg-amber-50/80 ring-1 ring-amber-500/40'
            : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-stone-900 truncate">{item.label}</span>
          <span className="text-[10px] font-mono-tabular text-stone-400 shrink-0">
            {formatBytes(item.sizeBytes)}
          </span>
        </div>
        {item.description && (
          <p className="text-[11px] text-stone-600 mt-0.5 line-clamp-2">{item.description}</p>
        )}
        <div className="flex items-center justify-between mt-1 text-[10px] text-stone-500 font-mono-tabular">
          <span>{formatDateTime(item.createdAtIso)}</span>
          <span>
            {item.pageCount}pp · {item.placedPhotoCount} placed
          </span>
        </div>
      </button>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="versions-modal-title"
      className="fixed inset-0 z-50 bg-stone-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 bg-stone-50 flex items-center justify-between gap-4">
          <div>
            <h2
              id="versions-modal-title"
              className="font-display text-xl font-semibold text-stone-900 flex items-center gap-2"
            >
              <span>{editions.length > 0 ? 'Editions & Versions' : 'Versions & Saved History'}</span>
              {currentBook?.latestEditionNumber && currentBook.latestEditionNumber > 0 ? (
                <span className="text-xs font-sans font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                  Ed. {currentBook.latestEditionNumber} · Ed. {currentBook.latestEditionNumber + 1} Draft
                </span>
              ) : null}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              {currentBook?.title ?? bookTitle} — retains your 3 most recent manual saves per version, permanent alternate layouts, and published editions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isEditorContext && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleManualSaveNow()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {busyAction === 'manual-save' ? 'Saving…' : 'Save Book Now'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Editions and Versions"
              className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status / Pending Recovery Banner */}
        {currentBook?.pendingRecovery && (
          <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-3 text-xs text-amber-950">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                This book is currently running from a <strong>Recovered Backup</strong> ({currentBook.pendingRecovery.sourceLabel}). Compare it below or roll it into your main book.
              </span>
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handlePromoteRecovery()}
              className="px-3 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-medium cursor-pointer shrink-0"
            >
              Roll Into Main Version
            </button>
          </div>
        )}

        {statusMessage && (
          <div className="px-6 py-2 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between text-xs text-emerald-900">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              {statusMessage}
            </span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body: 2-Column Selector + Side-by-Side Diff */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left Column: 3-Tier Version Timeline */}
          <div className="w-full md:w-80 shrink-0 border-b md:border-b-0 md:border-r border-stone-200 bg-stone-50/70 overflow-y-auto studio-scroll p-4 space-y-5">
            {isEditorContext && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowPublishForm((v) => !v);
                    setShowAltForm(false);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium cursor-pointer"
                >
                  <BookMarked className="w-3.5 h-3.5" />
                  Publish Ed. {nextEditionNum}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAltForm((v) => !v);
                    setShowPublishForm(false);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-medium cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5 text-amber-700" />
                  Save Alternate
                </button>
              </div>
            )}

            {/* Inline Publish Edition Form */}
            {showPublishForm && (
              <form
                onSubmit={handlePublishEdition}
                className="p-3 rounded-xl bg-white border border-amber-300 space-y-2 shadow-xs"
              >
                <div className="text-xs font-semibold text-stone-900">
                  Publish Edition {nextEditionNum}
                  {nextEditionNum > 1 && (
                    <span className="font-normal text-stone-500">
                      {' '}
                      (builds on Ed. {nextEditionNum - 1})
                    </span>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={editionNotes}
                  onChange={(e) => setEditionNotes(e.target.value)}
                  placeholder="Optional notes (e.g. Final Christmas print proof)…"
                  className="w-full text-xs border border-stone-200 rounded-lg p-2 outline-none focus:ring-1 focus:ring-amber-600"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowPublishForm(false)}
                    className="px-2.5 py-1 text-xs text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="px-3 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium cursor-pointer"
                  >
                    Save Permanent Edition
                  </button>
                </div>
              </form>
            )}

            {/* Inline Save Alternate Version Form */}
            {showAltForm && (
              <form
                onSubmit={handleSaveAlternate}
                className="p-3 rounded-xl bg-white border border-stone-300 space-y-2 shadow-xs"
              >
                <div className="text-xs font-semibold text-stone-900">
                  Save Alternate Version
                </div>
                <input
                  type="text"
                  required
                  value={altLabel}
                  onChange={(e) => setAltLabel(e.target.value)}
                  placeholder="Version name (e.g. Minimalist Layout Test)"
                  className="w-full text-xs border border-stone-200 rounded-lg px-2 py-1.5 outline-none focus:ring-1 focus:ring-amber-600"
                />
                <textarea
                  rows={2}
                  value={altDescription}
                  onChange={(e) => setAltDescription(e.target.value)}
                  placeholder="Describe what makes this alternate different…"
                  className="w-full text-xs border border-stone-200 rounded-lg p-2 outline-none focus:ring-1 focus:ring-amber-600"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAltForm(false)}
                    className="px-2.5 py-1 text-xs text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction !== null || !altLabel.trim()}
                    className="px-3 py-1 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium cursor-pointer"
                  >
                    Save Alternate
                  </button>
                </div>
              </form>
            )}

            {loading ? (
              <div className="py-10 flex items-center justify-center text-xs text-stone-500 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading versions…
              </div>
            ) : (
              <>
                {/* Tier 1: Published Editions (hidden until Edition 1 is published) */}
                {editions.length > 0 && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                        <BookMarked className="w-3.5 h-3.5" />
                        Editions ({editions.length})
                      </h3>
                      <span className="text-[10px] text-stone-400">Permanent</span>
                    </div>
                    <div className="p-2.5 rounded-xl border border-amber-300 bg-amber-50/70">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-amber-950">
                          Edition {nextEditionNum} (Current Draft)
                        </span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950">
                          Editing
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-900/80 mt-0.5">
                        Builds linearly upon Edition {nextEditionNum - 1}.
                      </p>
                    </div>
                    <div className="space-y-2">{editions.map(renderVersionButton)}</div>
                  </section>
                )}

                {/* Tier 2: Alternate Versions */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-amber-700" />
                      Alternate Versions ({alternates.length})
                    </h3>
                    <span className="text-[10px] text-stone-400">Saved</span>
                  </div>
                  {alternates.length === 0 ? (
                    <p className="text-[11px] text-stone-500 bg-white border border-dashed border-stone-200 rounded-lg p-2.5">
                      Save alternate layout ideas here without duplicating photos or cluttering your shelf.
                    </p>
                  ) : (
                    <div className="space-y-2">{alternates.map(renderVersionButton)}</div>
                  )}
                </section>

                {/* Tier 3: Recent Manual Saves (3 most recent per version) & Recovery */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      Manual Saves &amp; Recovery
                    </h3>
                    <span className="text-[10px] text-stone-400">3 per version</span>
                  </div>

                  {recoveryAndSafety.length > 0 && (
                    <div className="space-y-2">{recoveryAndSafety.map(renderVersionButton)}</div>
                  )}

                  {visibleAutoBackups.length === 0 && recoveryAndSafety.length === 0 ? (
                    <p className="text-[11px] text-stone-500 bg-white border border-dashed border-stone-200 rounded-lg p-2.5">
                      Click &ldquo;Save Book Now&rdquo; or press Ctrl+S to record a manual save.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {visibleAutoBackups.map(renderVersionButton)}
                      {manualSaves.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setShowAllBackups((v) => !v)}
                          className="w-full py-1.5 px-2.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-[11px] font-medium text-stone-700 inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          {showAllBackups ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              Show Only Latest 3 Saves
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              Show All Saved History ({manualSaves.length})
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>

          {/* Right Column: Compare, Side-by-Side Preview & Actions */}
          <div className="flex-1 overflow-y-auto studio-scroll p-6 flex flex-col gap-5">
            {!selectedMeta ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-stone-500 py-16">
                <History className="w-8 h-8 text-stone-300 mb-2" />
                <p className="text-sm font-medium text-stone-700">
                  Select any Edition, Alternate Version, or Backup on the left
                </p>
                <p className="text-xs text-stone-500 mt-1 max-w-sm">
                  You can compare page-by-page changes side by side before restoring or creating a separate copy on your shelf.
                </p>
              </div>
            ) : (
              <>
                {/* Selected Version Header & Inline Rename/Delete */}
                <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display text-lg font-semibold text-stone-900">
                        {selectedMeta.label}
                      </h3>
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                          selectedMeta.kind === 'edition'
                            ? 'bg-amber-100 text-amber-900'
                            : selectedMeta.kind === 'alternate'
                            ? 'bg-sky-100 text-sky-900'
                            : selectedMeta.kind === 'recovery'
                            ? 'bg-orange-100 text-orange-900'
                            : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {selectedMeta.kind === 'edition' && selectedMeta.parentEditionNumber
                          ? `Edition · From Ed. ${selectedMeta.parentEditionNumber}`
                          : selectedMeta.kind}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 font-mono-tabular">
                      Saved {formatDateTime(selectedMeta.createdAtIso)} · {formatBytes(selectedMeta.sizeBytes)}
                    </p>
                    {selectedMeta.description && (
                      <p className="text-xs text-stone-700 pt-1">{selectedMeta.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setRenameLabel(selectedMeta.label);
                        setRenameDesc(selectedMeta.description ?? '');
                        setRenaming((v) => !v);
                      }}
                      className="p-1.5 rounded-lg border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
                      title="Rename or edit description"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete((v) => !v)}
                      className="p-1.5 rounded-lg border border-stone-200 text-stone-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                      title="Delete this version"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {renaming && (
                  <form
                    onSubmit={handleRenameSubmit}
                    className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2"
                  >
                    <input
                      type="text"
                      value={renameLabel}
                      onChange={(e) => setRenameLabel(e.target.value)}
                      className="w-full text-xs bg-white border border-stone-300 rounded-lg px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={renameDesc}
                      onChange={(e) => setRenameDesc(e.target.value)}
                      placeholder="Description / notes"
                      className="w-full text-xs bg-white border border-stone-300 rounded-lg px-2.5 py-1.5"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setRenaming(false)}
                        className="text-xs text-stone-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-3 py-1 rounded-lg bg-amber-700 text-white text-xs font-medium cursor-pointer"
                      >
                        Save Details
                      </button>
                    </div>
                  </form>
                )}

                {confirmDelete && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs text-red-900">
                    <span>
                      Permanently delete <strong>{selectedMeta.label}</strong>?
                      {selectedMeta.kind === 'edition' && ' Published editions cannot be recovered once deleted.'}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2.5 py-1 rounded text-stone-700 hover:bg-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteVersion()}
                        className="px-3 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-medium cursor-pointer"
                      >
                        Delete Permanently
                      </button>
                    </div>
                  </div>
                )}

                {/* Comparison Diff Section */}
                {inspectLoading ? (
                  <div className="py-10 flex items-center justify-center text-xs text-stone-500 gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Comparing against current working book…
                  </div>
                ) : diff ? (
                  <div className="space-y-4">
                    {/* Book-Level Stat Deltas */}
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                        <div className="text-[10px] uppercase tracking-wide text-stone-500 font-semibold">
                          Pages
                        </div>
                        <div className="text-sm font-semibold text-stone-900 font-mono-tabular mt-0.5">
                          {diff.targetPageCount}pp{' '}
                          <span className="text-xs font-normal text-stone-500">
                            ({formatDelta(diff.pageCountDelta, 'vs current')})
                          </span>
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                        <div className="text-[10px] uppercase tracking-wide text-stone-500 font-semibold">
                          Placed Photos
                        </div>
                        <div className="text-sm font-semibold text-stone-900 font-mono-tabular mt-0.5">
                          {diff.targetPlacedPhotoCount}{' '}
                          <span className="text-xs font-normal text-stone-500">
                            ({formatDelta(diff.placedPhotoDelta, 'vs current')})
                          </span>
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                        <div className="text-[10px] uppercase tracking-wide text-stone-500 font-semibold">
                          Changed Pages
                        </div>
                        <div className="text-sm font-semibold text-stone-900 font-mono-tabular mt-0.5">
                          {diff.changedPages.length}{' '}
                          <span className="text-xs font-normal text-stone-500">
                            ({diff.unchangedPageCount} identical)
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Global Property Changes */}
                    {(diff.titleChanged || diff.coverChanged || diff.themeChanged || diff.formatChanged) && (
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {diff.titleChanged && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-medium">
                            Title / Metadata changed
                          </span>
                        )}
                        {diff.coverChanged && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-medium">
                            Cover design changed
                          </span>
                        )}
                        {diff.themeChanged && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-medium">
                            Theme changed
                          </span>
                        )}
                        {diff.formatChanged && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-medium">
                            Format / Paper changed
                          </span>
                        )}
                      </div>
                    )}

                    {/* Changed Pages List */}
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-stone-800">
                        Page-by-Page Differences (click any row for side-by-side preview)
                      </h4>
                      {diff.changedPages.length === 0 ? (
                        <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                          All {diff.unchangedPageCount} interior pages match your current working book.
                        </p>
                      ) : (
                        <div className="max-h-48 overflow-y-auto studio-scroll divide-y divide-stone-100 border border-stone-200 rounded-xl">
                          {diff.changedPages.map((item) => {
                            const isPicked = item.pageId === selectedDiffPageId;
                            return (
                              <button
                                key={item.pageId}
                                type="button"
                                onClick={() => setSelectedDiffPageId(item.pageId)}
                                className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                                  isPicked ? 'bg-amber-50' : 'bg-white hover:bg-stone-50'
                                }`}
                              >
                                <span className="font-mono-tabular font-semibold text-stone-800 shrink-0">
                                  {item.targetPageNumber
                                    ? `Page ${item.targetPageNumber}`
                                    : `Removed (was Page ${item.currentPageNumber})`}
                                  {item.currentPageNumber &&
                                    item.targetPageNumber &&
                                    item.currentPageNumber !== item.targetPageNumber && (
                                      <span className="text-stone-400 font-normal">
                                        {' '}
                                        (now p.{item.currentPageNumber})
                                      </span>
                                    )}
                                </span>
                                <div className="flex flex-wrap justify-end gap-1">
                                  {item.tags.map((tag) => (
                                    <span
                                      key={tag}
                                      className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] font-medium"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Side-by-Side Visual Mini Preview */}
                    {selectedDiffItem && currentBook && inspectedBook && (
                      <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-around gap-4">
                        <MiniPageCompareCard
                          label={`${selectedMeta.label} (${selectedDiffItem.targetPageNumber ? `p.${selectedDiffItem.targetPageNumber}` : '—'})`}
                          page={compareTargetPage}
                          book={inspectedBook}
                        />
                        <MiniPageCompareCard
                          label={`Current Working Book (${selectedDiffItem.currentPageNumber ? `p.${selectedDiffItem.currentPageNumber}` : '—'})`}
                          page={compareCurrentPage}
                          book={currentBook}
                        />
                      </div>
                    )}
                  </div>
                ) : null}

                {/* Separate Book Copy Warning Dialog */}
                {forkOpen && (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div className="text-xs text-amber-950 space-y-1">
                        <p className="font-semibold">
                          Create a Separate Independent Book Copy?
                        </p>
                        <p>
                          For safety, this creates a full standalone book folder on your My Books shelf with its own copy of all{' '}
                          <strong>{diskEstimate?.photoCount ?? currentBook?.photos.length ?? 0} photos</strong>
                          {diskEstimate && diskEstimate.totalBytes > 0
                            ? ` (~${formatBytes(diskEstimate.totalBytes)})`
                            : ''}
                          .
                          {diskEstimate?.usesCopyOnWriteHint
                            ? ' On macOS APFS drives, BookSmith uses Copy-on-Write cloning to keep disk usage minimal.'
                            : ' On Windows drives, this uses additional hard drive space equal to the photo library size.'}
                        </p>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={forkTitle}
                      onChange={(e) => setForkTitle(e.target.value)}
                      className="w-full text-xs bg-white border border-amber-300 rounded-lg px-2.5 py-1.5"
                      placeholder="New book title…"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setForkOpen(false)}
                        className="px-3 py-1.5 text-xs text-stone-700 hover:bg-amber-100 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null || !forkTitle.trim()}
                        onClick={() => void handleConfirmFork()}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium cursor-pointer"
                      >
                        {busyAction === 'fork' ? 'Copying Book…' : 'Create Separate Book'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Bottom Actions */}
                <div className="mt-auto pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleOpenForkDialog()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-amber-700" />
                    Copy as Separate Book…
                  </button>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-stone-500 hidden sm:inline">
                      Auto-saves a &ldquo;Before Restore&rdquo; snapshot first
                    </span>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleRestore()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold shadow-xs cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {busyAction === 'restore' ? 'Restoring…' : 'Restore This Version'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
