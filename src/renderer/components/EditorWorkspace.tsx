import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Ruler,
  Wand2,
  LayoutGrid,
  FileOutput,
  CheckCircle2,
  Loader2,
  AlertCircle,
  X,
  History,
} from 'lucide-react';
import { useBookStore } from '../store/bookStore';
import { PhotoTray } from './PhotoTray';
import { SpreadCanvas } from './SpreadCanvas';
import { InspectorPanel } from './InspectorPanel';
import { PageFilmstrip } from './PageFilmstrip';
import { AutoFillModal } from './AutoFillModal';
import { OrganizePagesModal } from './OrganizePagesModal';
import { PreflightModal } from './PreflightModal';
import { LightboxModal } from './LightboxModal';
import { VersionsModal } from './VersionsModal';

export const EditorWorkspace: React.FC = () => {
  const activeBook = useBookStore((s) => s.activeBook);
  const pastCount = useBookStore((s) => s.past.length);
  const futureCount = useBookStore((s) => s.future.length);
  const zoomMode = useBookStore((s) => s.zoomMode);
  const zoomPercent = useBookStore((s) => s.zoomPercent);
  const showPrintGuides = useBookStore((s) => s.showPrintGuides);
  const saveStatus = useBookStore((s) => s.saveStatus);
  const recoveredFromBackup = useBookStore((s) => s.recoveredFromBackup);
  const flushSave = useBookStore((s) => s.flushSave);
  const dismissRecoveryBanner = useBookStore((s) => s.dismissRecoveryBanner);
  const promoteRecoveryToMain = useBookStore((s) => s.promoteRecoveryToMain);

  const closeToLibrary = useBookStore((s) => s.closeToLibrary);
  const updateBookTitle = useBookStore((s) => s.updateBookTitle);
  const undo = useBookStore((s) => s.undo);
  const redo = useBookStore((s) => s.redo);
  const setZoomFit = useBookStore((s) => s.setZoomFit);
  const stepZoom = useBookStore((s) => s.stepZoom);
  const togglePrintGuides = useBookStore((s) => s.togglePrintGuides);

  const [autoFillOpen, setAutoFillOpen] = useState(false);
  const [organizeOpen, setOrganizeOpen] = useState(false);
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState(activeBook?.title ?? '');

  useEffect(() => {
    setTitleDraft(activeBook?.title ?? '');
  }, [activeBook?.title]);

  // Global keyboard shortcuts for Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  if (!activeBook) return null;

  return (
    <div className="h-screen w-screen overflow-hidden bg-stone-100 text-stone-900 flex flex-col">
      {/* Studio Top Toolbar */}
      <header className="h-14 shrink-0 bg-white border-b border-stone-200 px-3 lg:px-4 flex items-center justify-between gap-3 z-20">
        {/* Left: Back to My Books + Editable Book Title */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => void closeToLibrary()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            My Books
          </button>

          <span aria-hidden="true" className="w-px h-5 bg-stone-200 shrink-0" />

          <input
            type="text"
            aria-label="Book Title"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={() => {
              if (titleDraft.trim() && titleDraft.trim() !== activeBook.title) {
                updateBookTitle(titleDraft);
              } else {
                setTitleDraft(activeBook.title);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            className="font-display text-base font-semibold text-stone-900 bg-transparent hover:bg-stone-50 focus:bg-stone-50 px-2 py-1 rounded-md border border-transparent focus:border-amber-500 outline-none truncate max-w-[180px] xl:max-w-[260px]"
          />

          <button
            type="button"
            onClick={() => void flushSave(true)}
            title="Click or press Ctrl+S to save and snapshot a backup now"
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
              saveStatus === 'error'
                ? 'bg-red-50 text-red-700 border border-red-200'
                : saveStatus === 'saving'
                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                : saveStatus === 'dirty'
                ? 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                : 'text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            {saveStatus === 'saving' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : saveStatus === 'error' ? (
              <AlertCircle className="w-3 h-3" />
            ) : (
              <CheckCircle2 className="w-3 h-3" />
            )}
            <span>
              {saveStatus === 'saving'
                ? 'Saving…'
                : saveStatus === 'dirty'
                ? 'Autosave pending'
                : saveStatus === 'error'
                ? 'Save failed — retry'
                : 'Saved'}
            </span>
          </button>
        </div>

        {/* Center: Undo/Redo + Zoom Controls + Print Guides */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center bg-stone-100 rounded-lg p-0.5">
            <button
              type="button"
              onClick={undo}
              disabled={pastCount === 0}
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded-md text-stone-700 hover:bg-white disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={futureCount === 0}
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
              className="p-1.5 rounded-md text-stone-700 hover:bg-white disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex items-center bg-stone-100 rounded-lg p-0.5">
            <button
              type="button"
              onClick={setZoomFit}
              className={`px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                zoomMode === 'fit'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Fit
            </button>
            <button
              type="button"
              onClick={() => stepZoom(-15)}
              aria-label="Zoom out"
              className="p-1.5 rounded-md text-stone-700 hover:bg-white transition-colors cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-xs font-mono-tabular text-stone-700 min-w-[44px] text-center">
              {zoomPercent}%
            </span>
            <button
              type="button"
              onClick={() => stepZoom(15)}
              aria-label="Zoom in"
              className="p-1.5 rounded-md text-stone-700 hover:bg-white transition-colors cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            aria-pressed={showPrintGuides}
            onClick={togglePrintGuides}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              showPrintGuides
                ? 'border-amber-600 bg-amber-50 text-amber-900'
                : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
            }`}
          >
            <Ruler className="w-3.5 h-3.5 text-amber-700" />
            Print Guides
          </button>
        </div>

        {/* Right: Smart Auto-Fill, Organize Pages, Versions, Preflight & Export PDF */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setVersionsOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-xs font-medium text-stone-700 transition-colors cursor-pointer whitespace-nowrap"
            title="Manage Editions, Alternate Versions, and Backups"
          >
            <History className="w-3.5 h-3.5 text-amber-700" />
            <span>
              {activeBook.latestEditionNumber && activeBook.latestEditionNumber > 0
                ? `Ed. ${activeBook.latestEditionNumber}`
                : 'Versions'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAutoFillOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-xs font-medium text-stone-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5 text-amber-700" />
            Smart Auto-Fill
          </button>

          <button
            type="button"
            onClick={() => setOrganizeOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-xs font-medium text-stone-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-stone-600" />
            Organize Pages
          </button>

          <button
            type="button"
            onClick={() => setPreflightOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium transition-colors shadow-xs cursor-pointer whitespace-nowrap"
          >
            <FileOutput className="w-3.5 h-3.5" />
            Preflight &amp; Export PDF
          </button>
        </div>
      </header>

      {recoveredFromBackup && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center justify-between gap-3 text-xs text-amber-900 shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              BookSmith recovered this book from{' '}
              <strong className="font-mono">{recoveredFromBackup}</strong>. Compare versions or roll it into your main book.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setVersionsOpen(true)}
              className="px-2.5 py-1 rounded-md border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 font-medium cursor-pointer"
            >
              Compare Versions
            </button>
            <button
              type="button"
              onClick={() => void promoteRecoveryToMain()}
              className="px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-medium cursor-pointer"
            >
              Roll Into Main Version
            </button>
            <button
              type="button"
              onClick={dismissRecoveryBanner}
              aria-label="Dismiss backup notice"
              className="p-1 rounded hover:bg-amber-100 text-amber-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Center 3-Panel Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <PhotoTray />
        <SpreadCanvas />
        <InspectorPanel />
      </div>

      {/* Bottom Filmstrip */}
      <PageFilmstrip />

      {/* Studio Modals */}
      {autoFillOpen && <AutoFillModal onClose={() => setAutoFillOpen(false)} />}
      {organizeOpen && <OrganizePagesModal onClose={() => setOrganizeOpen(false)} />}
      {preflightOpen && <PreflightModal onClose={() => setPreflightOpen(false)} />}
      {versionsOpen && (
        <VersionsModal
          bookId={activeBook.id}
          bookTitle={activeBook.title}
          isEditorContext={true}
          onClose={() => setVersionsOpen(false)}
        />
      )}
      <LightboxModal />
    </div>
  );
};
