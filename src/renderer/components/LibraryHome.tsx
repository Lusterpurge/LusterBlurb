import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Plus,
  Trash2,
  ArrowRight,
  Clock,
  Layers,
  Image as ImageIcon,
  History,
  FolderOpen,
  Lightbulb,
  X,
  RefreshCw,
  FileEdit,
  Sparkles,
} from 'lucide-react';
import { useBookStore } from '../store/bookStore';
import { lusterClient } from '../client/lusterClient';
import { BLURB_FORMATS, COVER_TYPE_LABELS } from '../lib/blurbSpecs';
import { getEffectiveBookTheme } from '../lib/themesAndTemplates';
import { pickRandomTipIndex, STUDIO_TIPS } from '../lib/studioTips';
import { SAMPLE_BOOK_IDS } from '../lib/showcaseSampleBooks';
import {
  readAllCoverSnapshots,
  saveCoverSnapshotForBook,
  type BookCoverSnapshot,
} from '../lib/coverSnapshotCache';
import {
  buildDevBooksList,
  DEV_BOOK_COUNT_OPTIONS,
  isDevMockBookId,
  useDevMode,
} from '../lib/devMode';
import type { CreationDialogTab } from '../uiTypes';
import { MiniCoverPreview } from './MiniCoverPreview';
import { VersionsModal } from './VersionsModal';
import { AboutModal } from './AboutModal';

const SETUP_STEP_LABELS: Record<CreationDialogTab, string> = {
  specs: 'Specs',
  sections: 'Sections',
  theme: 'Theme',
  import: 'Import Photos',
};

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return 'Recently';
  }
}

export const LibraryHome: React.FC = () => {
  const books = useBookStore((s) => s.books);
  const loadingLibrary = useBookStore((s) => s.loadingLibrary);
  const openBook = useBookStore((s) => s.openBook);
  const resumeSetupDraft = useBookStore((s) => s.resumeSetupDraft);
  const discardSetupDraft = useBookStore((s) => s.discardSetupDraft);
  const deleteBook = useBookStore((s) => s.deleteBook);
  const importBookFile = useBookStore((s) => s.importBookFile);
  const startNewBookSetup = useBookStore((s) => s.startNewBookSetup);
  const loadSampleBooks = useBookStore((s) => s.loadSampleBooks);

  const [aboutOpen, setAboutOpen] = useState(false);
  const [versionsTarget, setVersionsTarget] = useState<{ id: string; title: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [folderMessage, setFolderMessage] = useState<string | null>(null);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [tipDismissed, setTipDismissed] = useState(false);
  const [tipIndex, setTipIndex] = useState<number>(() => pickRandomTipIndex());
  const [devMode] = useDevMode();
  const [devBookCount, setDevBookCount] = useState<number | null>(null);
  const [coverSnapshots, setCoverSnapshots] = useState<Record<string, BookCoverSnapshot>>(
    readAllCoverSnapshots
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lazily hydrate true cover previews for any book whose snapshot is missing or stale
  useEffect(() => {
    let cancelled = false;
    const cached = readAllCoverSnapshots();
    setCoverSnapshots(cached);
    const stale = books.filter((b) => {
      if (isDevMockBookId(b.id)) return false;
      const snap = cached[b.id];
      return !snap || snap.updatedAt !== b.updatedAt;
    });
    if (stale.length === 0) return;

    void (async () => {
      for (const summary of stale) {
        if (cancelled) return;
        try {
          const loaded = await lusterClient.loadBook(summary.id);
          if (cancelled || !loaded) continue;
          const snap = saveCoverSnapshotForBook(loaded);
          if (!cancelled) {
            setCoverSnapshots((prev) => ({ ...prev, [summary.id]: snap }));
          }
        } catch {
          // Non-fatal: fallback card cover stays displayed
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [books]);

  const activeDevBookCount = devMode ? devBookCount : null;
  const displayedBooks = buildDevBooksList(books, activeDevBookCount);

  const handleOpenBook = (bookId: string, isDraft?: boolean) => {
    if (isDevMockBookId(bookId)) {
      setFolderMessage('Mock DEV book — switch DEV Books back to Actual to open saved projects.');
      return;
    }
    if (isDraft) {
      void resumeSetupDraft(bookId);
      return;
    }
    void openBook(bookId);
  };

  const handleOpenFolderClick = () => {
    setFolderMessage(null);
    fileInputRef.current?.click();
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ok = await importBookFile(file);
    if (!ok) {
      setFolderMessage('Please select a valid BookSmith project file (.json).');
    }
  };

  const hasAllSampleBooks =
    books.some((b) => b.id === SAMPLE_BOOK_IDS.horizontal) &&
    books.some((b) => b.id === SAMPLE_BOOK_IDS.vertical);

  const handleLoadSampleBooks = async () => {
    setLoadingSamples(true);
    setFolderMessage(null);
    try {
      const added = await loadSampleBooks();
      if (added > 0) {
        setFolderMessage(
          `Loaded ${added} sample ${added === 1 ? 'book' : 'books'} (Horizontal 10×8 & Vertical 8×10) with built-in photography.`
        );
      } else {
        setFolderMessage('Both sample books are already on your bookshelf.');
      }
    } finally {
      setLoadingSamples(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 flex flex-col">
      {/* Hidden file picker for Open Book Folder */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleFileSelected}
        aria-label="Import BookSmith project JSON file"
      />

      {/* Clean Editorial Header */}
      <header className="bg-stone-50/95 backdrop-blur border-b border-stone-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 h-16 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            title="About BookSmith & Check for Updates"
            className="flex items-center gap-3 shrink-0 justify-self-start rounded-lg px-1.5 py-1 -ml-1.5 hover:bg-stone-200/60 transition-colors cursor-pointer text-left"
          >
            <div className="w-9 h-9 rounded-lg bg-amber-700 text-stone-50 flex items-center justify-center shadow-xs shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-display text-xl font-semibold tracking-tight text-stone-900 whitespace-nowrap inline-flex items-baseline gap-0.5 leading-tight">
                BookSmith
                <sub className="text-[11px] font-sans font-semibold text-amber-700 tracking-normal -bottom-0.5">
                  (beta)
                </sub>
              </span>
              <span className="text-[10px] font-sans font-medium text-stone-500 tracking-wide mt-0.5">
                by LusterSoft
              </span>
            </div>
          </button>

          <nav aria-label="Library sections" className="hidden md:flex items-center h-full gap-6 text-sm text-stone-600 justify-self-center">
            <span className="h-full inline-flex items-center text-stone-900 font-medium border-b-2 border-amber-700 whitespace-nowrap">
              My Bookshelf
            </span>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0 justify-self-end col-start-3">
            <button
              type="button"
              onClick={startNewBookSetup}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-sm font-medium transition-colors shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Create New Book
            </button>
            <button
              type="button"
              onClick={handleOpenFolderClick}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-transparent hover:bg-stone-100 text-stone-700 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5 text-stone-500" />
              Open Book Folder…
            </button>
          </div>
        </div>
      </header>

      {/* Main Shelf Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 lg:px-10 py-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-3 border-b border-stone-200">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-stone-900 [text-wrap:balance]">
            My Books
          </h1>

          <div className="flex items-center gap-3 shrink-0 text-xs text-stone-500 font-mono-tabular">
            {devMode && (
              <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border-2 border-dotted border-orange-500 bg-orange-50/85 text-[11px] font-sans text-orange-950">
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-orange-500 text-white font-bold tracking-wider">
                  DEV
                </span>
                <span className="font-medium">Books:</span>
                <select
                  aria-label="DEV simulated bookshelf book count"
                  value={devBookCount === null ? 'actual' : String(devBookCount)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDevBookCount(val === 'actual' ? null : Number(val));
                  }}
                  className="px-1.5 py-0.5 rounded border border-orange-300 bg-white text-[11px] font-mono-tabular text-stone-800 focus:outline-none focus:border-orange-600 cursor-pointer"
                >
                  <option value="actual">Actual ({books.length})</option>
                  {DEV_BOOK_COUNT_OPTIONS.map((count) => (
                    <option key={count} value={String(count)}>
                      {count}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!hasAllSampleBooks && books.length > 0 && (
              <button
                type="button"
                disabled={loadingSamples}
                onClick={() => void handleLoadSampleBooks()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-[11px] font-sans font-medium disabled:opacity-50 transition-colors cursor-pointer"
                title="Load 2 example books (Horizontal 10×8 and Vertical 8×10)"
              >
                <Sparkles className="w-3 h-3 text-amber-700" />
                {loadingSamples ? 'Loading…' : 'Load Sample Books'}
              </button>
            )}
            <span>{displayedBooks.length} {displayedBooks.length === 1 ? 'book' : 'books'} on shelf</span>
          </div>
        </div>

        <p className="mt-1.5 text-xs font-medium text-stone-500 tracking-wide">
          PDF-to-Book creator for{' '}
          <a
            href="https://www.blurb.com"
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (lusterClient.isDesktop()) {
                e.preventDefault();
                void lusterClient.openExternalUrl('https://www.blurb.com');
              }
            }}
            className="text-[#0076B6] hover:text-[#005A8D] underline decoration-[#0076B6]/45 hover:decoration-[#005A8D] underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0076B6] rounded-xs"
          >
            blurb.com
          </a>
        </p>

        {folderMessage && (
          <div
            role="status"
            className="mt-6 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-center justify-between"
          >
            <span>{folderMessage}</span>
            <button
              type="button"
              onClick={() => setFolderMessage(null)}
              className="text-xs font-medium text-amber-800 underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Books Grid */}
        {loadingLibrary ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mt-8">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="bg-white rounded-xl border border-stone-200 p-5 animate-pulse space-y-4"
              >
                <div className="aspect-[10/8] bg-stone-200 rounded-lg" />
                <div className="h-5 w-2/3 bg-stone-200 rounded" />
                <div className="h-4 w-1/2 bg-stone-100 rounded" />
              </div>
            ))}
          </div>
        ) : displayedBooks.length === 0 ? (
          <div className="mt-12 bg-white rounded-xl border border-stone-200 p-12 text-center max-w-xl mx-auto">
            <BookOpen className="w-10 h-10 text-stone-400 mx-auto mb-4" />
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Your bookshelf is ready
            </h2>
            <p className="text-sm text-stone-600 mt-2 mb-6 leading-relaxed">
              Start a new Blurb photo book, open an existing project folder, or load 2 sample books (one horizontal 10×8 and one vertical 8×10) to explore what BookSmith can build.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={startNewBookSetup}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create New Book
              </button>
              <button
                type="button"
                disabled={loadingSamples}
                onClick={() => void handleLoadSampleBooks()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 disabled:opacity-50 text-stone-800 text-sm font-medium transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-700" />
                {loadingSamples ? 'Loading Samples…' : 'Load Sample Books (2)'}
              </button>
            </div>
          </div>
        ) : (
          <section
            aria-label="Saved photo books"
            className={
              displayedBooks.length < 3
                ? 'flex flex-wrap justify-center gap-8 mt-8'
                : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mt-8'
            }
          >
            {displayedBooks.map((book) => {
              const format = BLURB_FORMATS[book.formatId];
              const coverInfo = COVER_TYPE_LABELS[book.coverType];
              const theme = getEffectiveBookTheme(book);
              const isSetupDraft = Boolean(book.isSetupDraft);
              const isConfirmingDelete = confirmDeleteId === book.id;
              const draftStepLabel = book.setupDraftTab
                ? SETUP_STEP_LABELS[book.setupDraftTab]
                : 'Specs';

              return (
                <article
                  key={book.id}
                  data-testid={isSetupDraft ? 'setup-draft-card' : 'book-shelf-card'}
                  className={`group bg-white rounded-xl border overflow-hidden flex flex-col transition-shadow hover:shadow-md ${
                    isSetupDraft
                      ? 'border-amber-300/90 ring-1 ring-amber-200/70'
                      : 'border-stone-200'
                  } ${
                    displayedBooks.length < 3
                      ? 'w-full md:w-[calc((100%-2rem)/2)] lg:w-[calc((100%-4rem)/3)]'
                      : ''
                  }`}
                >
                  {/* Realistic Book Cover Preview Stage */}
                  <button
                    type="button"
                    onClick={() => handleOpenBook(book.id, isSetupDraft)}
                    aria-label={isSetupDraft ? `Resume setup for ${book.title}` : `Open ${book.title}`}
                    className={`relative w-full p-6 flex items-center justify-center aspect-[4/3] overflow-hidden text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-inset ${
                      isSetupDraft ? 'bg-[#F5F3EE]' : 'bg-stone-200/70'
                    }`}
                    style={
                      isSetupDraft
                        ? {
                            backgroundImage:
                              'radial-gradient(circle, rgba(120, 113, 108, 0.28) 1px, transparent 1px)',
                            backgroundSize: '14px 14px',
                          }
                        : undefined
                    }
                  >
                    {isSetupDraft && (
                      <span className="absolute top-2.5 left-3 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-semibold text-amber-900">
                        <FileEdit className="w-3 h-3 text-amber-700" />
                        Plan Draft
                      </span>
                    )}

                    {(() => {
                      const snap = coverSnapshots[book.id];
                      if (snap) {
                        const snapPhotoMap = new Map(snap.coverPhotos.map((p) => [p.id, p]));
                        return (
                          <div
                            className="relative h-full max-w-full rounded-r-md rounded-l-[2px] overflow-hidden book-spread-shadow transition-transform duration-200 group-hover:-translate-y-0.5"
                            style={{
                              aspectRatio: `${format.trimWidthIn} / ${format.trimHeightIn}`,
                              backgroundColor: theme.coverBg,
                            }}
                          >
                            <MiniCoverPreview
                              title={snap.title}
                              subtitle={snap.subtitle}
                              author={snap.author}
                              formatId={snap.formatId}
                              coverType={snap.coverType}
                              pageCount={snap.pageCount}
                              cover={snap.cover}
                              theme={theme}
                              photoMap={snapPhotoMap}
                              showBindingCues
                            />
                          </div>
                        );
                      }

                      return (
                        <div
                          className="relative h-full max-w-full rounded-r-md rounded-l-[2px] overflow-hidden book-spread-shadow transition-transform duration-200 group-hover:-translate-y-0.5 flex flex-col justify-between"
                          style={{
                            aspectRatio: `${format.trimWidthIn} / ${format.trimHeightIn}`,
                            backgroundColor: theme.coverBg,
                            color: theme.coverText,
                          }}
                        >
                          {book.coverThumbnailSrc ? (
                            <img
                              src={book.coverThumbnailSrc}
                              alt={`${book.title} cover artwork`}
                              referrerPolicy="no-referrer"
                              className="absolute inset-0 w-full h-full object-cover"
                            />
                          ) : (
                            <div className="absolute inset-0 opacity-20 paper-texture-linen" />
                          )}
                          {/* Spine crease highlight */}
                          <div
                            className="absolute inset-y-0 left-0 w-3 pointer-events-none"
                            style={{
                              background:
                                'linear-gradient(to right, rgba(0,0,0,0.28), rgba(255,255,255,0.18) 38%, rgba(0,0,0,0.08) 65%, transparent)',
                            }}
                          />
                          {/* Measured dark scrim for crisp cover title legibility */}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/10" />
                          <div className="relative z-10 p-4 mt-auto">
                            <p
                              className="text-base font-semibold leading-tight text-white drop-shadow-xs truncate"
                              style={{ fontFamily: theme.headingFont }}
                            >
                              {book.title}
                            </p>
                            {book.subtitle && (
                              <p className="text-[11px] text-stone-200/90 mt-0.5 truncate">
                                {book.subtitle}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </button>

                  {/* Card Details — Clean unboxed editorial metadata */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-display text-lg font-semibold text-stone-900 leading-snug flex flex-wrap items-baseline gap-1.5">
                          <span>{book.title}</span>
                          {isSetupDraft ? (
                            <span className="text-[11px] font-sans font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 align-middle">
                              Plan Draft
                            </span>
                          ) : book.latestEditionNumber && book.latestEditionNumber > 0 ? (
                            <span className="text-[11px] font-sans font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 align-middle">
                              Ed. {book.latestEditionNumber} · Ed. {book.latestEditionNumber + 1} Draft
                            </span>
                          ) : null}
                        </h2>
                        <span className="text-xs font-medium text-amber-800 whitespace-nowrap shrink-0 mt-0.5">
                          {format.shortLabel}
                        </span>
                      </div>

                      <p className="text-xs text-stone-500">
                        {isSetupDraft
                          ? `Paused on ${draftStepLabel} · ${coverInfo.label} · ${theme.name}`
                          : `${coverInfo.label} · ${theme.name}`}
                      </p>

                      <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 font-mono-tabular">
                        <span className="inline-flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5 text-stone-400" />
                          {book.pageCount} pages
                        </span>
                        <span aria-hidden="true" className="text-stone-300">·</span>
                        <span className="inline-flex items-center gap-1">
                          <ImageIcon className="w-3.5 h-3.5 text-stone-400" />
                          {book.photoCount} photos
                        </span>
                        <span aria-hidden="true" className="text-stone-300">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-stone-400" />
                          {formatShortDate(book.updatedAt)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-2 w-full justify-between">
                          <span className="text-xs text-red-700 font-medium">
                            {isSetupDraft ? 'Discard incomplete plan?' : 'Remove book?'}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 text-xs text-stone-600 hover:text-stone-900 rounded cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                if (isSetupDraft) {
                                  void discardSetupDraft(book.id);
                                } else {
                                  void deleteBook(book.id);
                                }
                              }}
                              className="px-2.5 py-1 text-xs font-medium bg-red-600 text-white rounded hover:bg-red-700 cursor-pointer"
                            >
                              {isSetupDraft ? 'Discard' : 'Delete'}
                            </button>
                          </div>
                        </div>
                      ) : isSetupDraft ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(book.id)}
                            aria-label={`Discard plan draft ${book.title}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Discard
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenBook(book.id, true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium text-amber-800 hover:bg-amber-50 transition-colors cursor-pointer"
                          >
                            Resume Plan
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (isDevMockBookId(book.id)) {
                                  setFolderMessage('Mock DEV book — switch DEV Books back to Actual to manage saved projects.');
                                  return;
                                }
                                setConfirmDeleteId(book.id);
                              }}
                              aria-label={`Delete ${book.title}`}
                              className="p-2 rounded-lg text-stone-400 hover:text-red-600 hover:bg-stone-100 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (isDevMockBookId(book.id)) {
                                  setFolderMessage('Mock DEV book — switch DEV Books back to Actual to inspect versions.');
                                  return;
                                }
                                setVersionsTarget({ id: book.id, title: book.title });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
                              title="Browse Editions, Alternate Versions, and Backups"
                            >
                              <History className="w-3.5 h-3.5 text-amber-700" />
                              Versions
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenBook(book.id, false)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium text-amber-800 hover:bg-amber-50 transition-colors cursor-pointer"
                          >
                            Open Studio
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Dismissible Random Studio Tip Box */}
        {!tipDismissed && STUDIO_TIPS[tipIndex] && (
          <aside
            aria-label="Studio Tip"
            className="mt-10 w-full md:w-[60%] mx-auto rounded-xl border border-stone-200 bg-white shadow-xs overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-2 bg-stone-50 border-b border-stone-200/80">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-md bg-amber-100/90 border border-amber-200/80 text-amber-700 flex items-center justify-center shrink-0">
                  <Lightbulb className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-semibold tracking-wide text-stone-800">
                  Tip
                </span>
                <span aria-hidden="true" className="text-xs text-stone-400">·</span>
                <span className="text-xs font-medium text-amber-800/85 truncate">
                  {STUDIO_TIPS[tipIndex].category}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setTipIndex((i) => pickRandomTipIndex(i))}
                  title="Show another tip"
                  aria-label="Show another tip"
                  className="p-1.5 rounded-md text-stone-500 hover:text-stone-800 hover:bg-stone-200/70 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTipDismissed(true)}
                  title="Dismiss tip"
                  aria-label="Dismiss tip"
                  className="p-1.5 rounded-md text-stone-500 hover:text-stone-800 hover:bg-stone-200/70 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="px-5 py-4 bg-white">
              <p className="text-sm leading-relaxed text-stone-700">
                {STUDIO_TIPS[tipIndex].text}
              </p>
            </div>
          </aside>
        )}
      </main>

      {/* Quiet Studio Footer */}
      <footer className="border-t border-stone-200 bg-stone-50/80 py-4 px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
          <span>BookSmith by LusterSoft · Physical inch layout engine for Blurb PDF-to-Book</span>
          <span>All projects save automatically in your browser studio</span>
        </div>
      </footer>

      {aboutOpen && <AboutModal onClose={() => setAboutOpen(false)} />}
      {versionsTarget && (
        <VersionsModal
          bookId={versionsTarget.id}
          bookTitle={versionsTarget.title}
          isEditorContext={false}
          onClose={() => setVersionsTarget(null)}
        />
      )}
    </div>
  );
};
