import React, { useRef, useState } from 'react';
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
} from 'lucide-react';
import { useBookStore } from '../store/bookStore';
import { BLURB_FORMATS, COVER_TYPE_LABELS } from '../lib/blurbSpecs';
import { BOOK_THEMES } from '../lib/themesAndTemplates';
import { pickRandomTipIndex, STUDIO_TIPS } from '../lib/studioTips';
import { CreationWizard } from './CreationWizard';
import { VersionsModal } from './VersionsModal';
import { AboutModal } from './AboutModal';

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
  const deleteBook = useBookStore((s) => s.deleteBook);
  const importBookFile = useBookStore((s) => s.importBookFile);

  const [wizardOpen, setWizardOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [versionsTarget, setVersionsTarget] = useState<{ id: string; title: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [folderMessage, setFolderMessage] = useState<string | null>(null);
  const [tipDismissed, setTipDismissed] = useState(false);
  const [tipIndex, setTipIndex] = useState<number>(() => pickRandomTipIndex());
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        <div className="max-w-7xl mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            title="About BookSmith & Check for Updates"
            className="flex items-center gap-3 shrink-0 rounded-lg px-1.5 py-1 -ml-1.5 hover:bg-stone-200/60 transition-colors cursor-pointer text-left"
          >
            <div className="w-8 h-8 rounded-lg bg-amber-700 text-stone-50 flex items-center justify-center shadow-xs">
              <BookOpen className="w-4 h-4" />
            </div>
            <span className="font-display text-xl font-semibold tracking-tight text-stone-900 whitespace-nowrap inline-flex items-baseline gap-0.5">
              BookSmith
              <sub className="text-[11px] font-sans font-semibold text-amber-700 tracking-normal -bottom-0.5">
                (beta)
              </sub>
            </span>
          </button>

          <nav aria-label="Library sections" className="hidden md:flex items-center gap-6 text-sm text-stone-600">
            <span className="text-stone-900 font-medium border-b-2 border-amber-700 py-5 whitespace-nowrap">
              My Books
            </span>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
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
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-stone-200">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-amber-800 tracking-wide">
              LusterSoft Print Studio · Blurb PDF-to-Book Ready
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-stone-900 [text-wrap:balance]">
              My Books
            </h1>
            <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
              Craft archival photo books with physical inch precision, live print resolution checks, and calm, clutter-free spreads.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-xs text-stone-500 font-mono-tabular">
            <span>{books.length} {books.length === 1 ? 'book' : 'books'} on shelf</span>
          </div>
        </div>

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
        ) : books.length === 0 ? (
          <div className="mt-12 bg-white rounded-xl border border-stone-200 p-12 text-center max-w-xl mx-auto">
            <BookOpen className="w-10 h-10 text-stone-400 mx-auto mb-4" />
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Your bookshelf is ready
            </h2>
            <p className="text-sm text-stone-600 mt-2 mb-6">
              Start a new Blurb photo book or open an existing project folder to begin designing spreads.
            </p>
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create New Book
            </button>
          </div>
        ) : (
          <section aria-label="Saved photo books" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mt-8">
            {books.map((book) => {
              const format = BLURB_FORMATS[book.formatId];
              const coverInfo = COVER_TYPE_LABELS[book.coverType];
              const theme = BOOK_THEMES[book.themeId];
              const isConfirmingDelete = confirmDeleteId === book.id;

              return (
                <article
                  key={book.id}
                  className="group bg-white rounded-xl border border-stone-200 overflow-hidden flex flex-col transition-shadow hover:shadow-md"
                >
                  {/* Realistic Book Cover Preview Stage */}
                  <button
                    type="button"
                    onClick={() => openBook(book.id)}
                    aria-label={`Open ${book.title}`}
                    className="relative w-full bg-stone-200/70 p-6 flex items-center justify-center aspect-[4/3] overflow-hidden text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-inset"
                  >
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
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/15" />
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
                  </button>

                  {/* Card Details — Clean unboxed editorial metadata */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-display text-lg font-semibold text-stone-900 leading-snug flex flex-wrap items-baseline gap-1.5">
                          <span>{book.title}</span>
                          {book.latestEditionNumber && book.latestEditionNumber > 0 ? (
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
                        {coverInfo.label} · {theme.name}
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
                          <span className="text-xs text-red-700 font-medium">Remove book?</span>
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
                                void deleteBook(book.id);
                              }}
                              className="px-2.5 py-1 text-xs font-medium bg-red-600 text-white rounded hover:bg-red-700 cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(book.id)}
                              aria-label={`Delete ${book.title}`}
                              className="p-2 rounded-lg text-stone-400 hover:text-red-600 hover:bg-stone-100 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setVersionsTarget({ id: book.id, title: book.title })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
                              title="Browse Editions, Alternate Versions, and Backups"
                            >
                              <History className="w-3.5 h-3.5 text-amber-700" />
                              Versions
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => openBook(book.id)}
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
            className="mt-10 rounded-xl border border-stone-200 bg-white/80 px-4 py-3 flex items-start justify-between gap-4 shadow-2xs"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                <Lightbulb className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 text-xs leading-relaxed text-stone-600">
                <span className="font-semibold text-stone-800 mr-1.5">
                  Tip · {STUDIO_TIPS[tipIndex].category}:
                </span>
                <span>{STUDIO_TIPS[tipIndex].text}</span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setTipIndex((i) => pickRandomTipIndex(i))}
                title="Show another tip"
                className="p-1.5 rounded-md text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTipDismissed(true)}
                title="Dismiss tip"
                aria-label="Dismiss tip"
                className="p-1.5 rounded-md text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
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

      {wizardOpen && <CreationWizard mode="create" onClose={() => setWizardOpen(false)} />}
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
