import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Ruler,
  FileOutput,
  CheckCircle2,
  Loader2,
  AlertCircle,
  X,
  History,
  Save,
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
import { SetupWorkspace } from './SetupWorkspace';
import { MarginElementsModal } from './MarginElementsModal';
import { FinalizingWorkspace } from './FinalizingWorkspace';
import { DevLayoutMenu } from './DevLayoutMenu';
import { CoverDesignerStudioModal } from './CoverDesignerStudioModal';

export const EditorWorkspace: React.FC = () => {
  const activeBook = useBookStore((s) => s.activeBook);
  const pastCount = useBookStore((s) => s.past.length);
  const futureCount = useBookStore((s) => s.future.length);
  const zoomMode = useBookStore((s) => s.zoomMode);
  const zoomPercent = useBookStore((s) => s.zoomPercent);
  const showPrintGuides = useBookStore((s) => s.showPrintGuides);
  const scrollWheelMode = useBookStore((s) => s.scrollWheelMode);
  const setScrollWheelMode = useBookStore((s) => s.setScrollWheelMode);
  const studioPhase = useBookStore((s) => s.studioPhase);
  const setupTab = useBookStore((s) => s.setupTab);
  const setStudioPhase = useBookStore((s) => s.setStudioPhase);
  const setSetupTab = useBookStore((s) => s.setSetupTab);
  const openCreationDialog = useBookStore((s) => s.openCreationDialog);
  const isDirty = useBookStore((s) => s.isDirty);
  const saveStatus = useBookStore((s) => s.saveStatus);
  const lastSaveKind = useBookStore((s) => s.lastSaveKind);
  const lastSavedAt = useBookStore((s) => s.lastSavedAt);
  const saveFlashVisible = useBookStore((s) => s.saveFlashVisible);
  const recoveredFromBackup = useBookStore((s) => s.recoveredFromBackup);
  const pendingAutosaveRecovery = useBookStore((s) => s.pendingAutosaveRecovery);
  const manualSave = useBookStore((s) => s.manualSave);
  const discardAndCloseToLibrary = useBookStore((s) => s.discardAndCloseToLibrary);
  const recoverFromAutosave = useBookStore((s) => s.recoverFromAutosave);
  const discardAutosaveRecovery = useBookStore((s) => s.discardAutosaveRecovery);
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
  const [marginModalPageId, setMarginModalPageId] = useState<string | null>(null);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState(activeBook?.title ?? '');
  const backToEditingRef = useRef<(() => void) | null>(null);
  const jumpToExportRef = useRef<(() => void) | null>(null);

  const handleEnterEditing = () => {
    if (studioPhase === 'finalizing' && backToEditingRef.current) {
      backToEditingRef.current();
    } else {
      setStudioPhase('editing');
    }
  };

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
      {/* Unified Studio Top Bar (matching My Bookshelf header structure) */}
      <header className="h-16 shrink-0 bg-stone-50/95 backdrop-blur border-b border-stone-200 px-4 lg:px-6 grid grid-cols-[1fr_auto_1fr] items-center gap-4 z-20">
        {/* Left: Back Navigation (< Back to Editing in Review, < My Bookshelf otherwise) + Active Book Title */}
        <div className="flex items-center gap-2 min-w-0 justify-self-start">
          {studioPhase === 'finalizing' ? (
            <button
              type="button"
              onClick={handleEnterEditing}
              title="Return to Editing studio"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-200/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Editing</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (isDirty) setConfirmExitOpen(true);
                else void closeToLibrary();
              }}
              title="Return to My Bookshelf"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-200/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">My Bookshelf</span>
            </button>
          )}

          <span aria-hidden="true" className="w-px h-5 bg-stone-200 shrink-0" />

          <input
            type="text"
            aria-label="Book Title"
            size={Math.max(8, Math.min(24, titleDraft.length + 1))}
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
            className="font-display text-lg xl:text-xl font-semibold tracking-tight text-stone-900 bg-transparent hover:bg-stone-200/50 focus:bg-white px-2 py-1 rounded-md border border-transparent focus:border-amber-600 outline-none truncate max-w-[180px] lg:max-w-[260px] xl:max-w-[320px]"
          />
        </div>

        {/* Center: 3 Studio Phases (Plan | Editing | Review) */}
        <nav aria-label="Studio phases" className="flex items-center h-full gap-6 text-sm justify-self-center">
          <button
            type="button"
            data-studio-phase-tab="setup"
            onClick={() => openCreationDialog(setupTab)}
            title="Open book plan (Specs, Sections, Theme, Import)"
            className={`h-full inline-flex items-center border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              studioPhase === 'creation'
                ? 'border-amber-700 text-stone-900 font-semibold'
                : 'border-transparent text-stone-500 hover:text-stone-900 font-medium'
            }`}
          >
            Plan
          </button>
          <button
            type="button"
            onClick={handleEnterEditing}
            className={`h-full inline-flex items-center border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              studioPhase === 'editing'
                ? 'border-amber-700 text-stone-900 font-semibold'
                : 'border-transparent text-stone-500 hover:text-stone-900 font-medium'
            }`}
          >
            Editing
          </button>
          <button
            type="button"
            data-studio-phase-tab="review"
            onClick={() => setStudioPhase('finalizing')}
            className={`h-full inline-flex items-center border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              studioPhase === 'finalizing'
                ? 'border-amber-700 text-stone-900 font-semibold'
                : 'border-transparent text-stone-500 hover:text-stone-900 font-medium'
            }`}
          >
            Review
          </button>
        </nav>

        {/* Right: Dev Controls (Dev Mode only) + Dynamic Phase Action Buttons */}
        <div className="flex items-center gap-2 shrink-0 justify-self-end">
          <DevLayoutMenu
            context={
              studioPhase === 'creation'
                ? 'setup'
                : studioPhase === 'finalizing'
                ? 'review'
                : 'editing'
            }
          />
          {studioPhase === 'creation' ? (
            <button
              type="button"
              onClick={handleEnterEditing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              Back to Editing
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : studioPhase === 'finalizing' ? (
            <button
              type="button"
              onClick={() => jumpToExportRef.current?.()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs sm:text-sm font-medium transition-colors shadow-xs cursor-pointer whitespace-nowrap"
            >
              <FileOutput className="w-4 h-4" />
              Finalize and Export
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStudioPhase('finalizing')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs sm:text-sm font-medium transition-colors shadow-xs cursor-pointer whitespace-nowrap"
            >
              <FileOutput className="w-4 h-4" />
              Preview Book &amp; Export
            </button>
          )}
        </div>
      </header>

      {/* Secondary Toolbar (Editing Phase Only): Save/Versions/Undo-Redo on Left, Wheel/Zoom/Print Guides Centered, Setup Shortcuts on Right */}
      {studioPhase === 'editing' && (
        <div
          aria-label="Editing toolbar"
          className="h-10 shrink-0 bg-white border-b border-stone-200 px-3 lg:px-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-xs z-10 overflow-x-auto"
        >
          {/* Left: Save, Versions, Undo/Redo */}
          <div className="flex items-center gap-1.5 shrink-0 justify-self-start">
            <button
              type="button"
              onClick={() => void manualSave()}
              disabled={saveStatus === 'saving'}
              title="Save your book manually (Ctrl/Cmd+S). Temporary autosaves do not overwrite your saved .booksmith file."
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                saveFlashVisible
                  ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                  : saveStatus === 'error'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : saveStatus === 'saving'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : isDirty
                  ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                  : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
              }`}
            >
              {saveStatus === 'saving' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : saveFlashVisible ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : saveStatus === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>
                {saveFlashVisible
                  ? 'Saved!'
                  : saveStatus === 'saving'
                  ? 'Saving…'
                  : saveStatus === 'error'
                  ? 'Save Failed — Retry'
                  : (() => {
                      const timeStr = lastSavedAt
                        ? new Intl.DateTimeFormat('en-US', {
                            hour: 'numeric',
                            minute: '2-digit',
                          }).format(new Date(lastSavedAt))
                        : '';
                      const kindLabel =
                        lastSaveKind === 'auto'
                          ? 'Auto'
                          : lastSaveKind === 'manual'
                          ? 'Manual'
                          : '';
                      if (isDirty) {
                        return `Save*${kindLabel && timeStr ? ` · ${kindLabel} ${timeStr}` : ''}`;
                      }
                      return `Saved${kindLabel && timeStr ? ` · ${kindLabel} ${timeStr}` : ''}`;
                    })()}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setVersionsOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-medium text-stone-700 transition-colors cursor-pointer whitespace-nowrap"
              title="Manage Editions, Alternate Versions, and Backups"
            >
              <History className="w-3.5 h-3.5 text-amber-700" />
              <span>
                {activeBook.latestEditionNumber && activeBook.latestEditionNumber > 0
                  ? `Ed. ${activeBook.latestEditionNumber + 1} (Draft)`
                  : 'Versions'}
              </span>
            </button>

            <div className="inline-flex items-center bg-stone-100 rounded-lg p-0.5">
              <button
                type="button"
                onClick={undo}
                disabled={pastCount === 0}
                aria-label="Undo"
                title="Undo (Ctrl+Z)"
                className="p-1 rounded-md text-stone-700 hover:bg-white disabled:opacity-35 transition-colors cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={futureCount === 0}
                aria-label="Redo"
                title="Redo (Ctrl+Shift+Z)"
                className="p-1 rounded-md text-stone-700 hover:bg-white disabled:opacity-35 transition-colors cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Center: Wheel Function, Zoom Controls, Print Guidelines */}
          <div className="flex items-center gap-1.5 shrink-0 justify-self-center">
            <select
              aria-label="Scroll wheel behavior"
              title="Scroll wheel action on canvas (hold Ctrl/Cmd for alternate)"
              value={scrollWheelMode}
              onChange={(e) =>
                setScrollWheelMode(e.target.value as 'zoom' | 'flip' | 'scroll')
              }
              className="hidden lg:block px-2 py-1 rounded-lg border border-stone-200 bg-white text-[11px] font-medium text-stone-700 cursor-pointer focus:outline-none focus:border-amber-600"
            >
              <option value="zoom">Wheel: Zoom (Ctrl: Flip)</option>
              <option value="flip">Wheel: Flip Pages (Ctrl: Zoom)</option>
              <option value="scroll">Wheel: Scroll (Ctrl: Zoom)</option>
            </select>

            <div className="inline-flex items-center bg-stone-100 rounded-lg p-0.5">
              <button
                type="button"
                onClick={setZoomFit}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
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
                className="p-1 rounded-md text-stone-700 hover:bg-white transition-colors cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-[11px] font-mono-tabular text-stone-700 min-w-[40px] text-center">
                {zoomPercent}%
              </span>
              <button
                type="button"
                onClick={() => stepZoom(15)}
                aria-label="Zoom in"
                className="p-1 rounded-md text-stone-700 hover:bg-white transition-colors cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              aria-pressed={showPrintGuides}
              onClick={togglePrintGuides}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                showPrintGuides
                  ? 'border-amber-600 bg-amber-50 text-amber-900'
                  : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
              }`}
            >
              <Ruler className="w-3.5 h-3.5 text-amber-700" />
              Print Guides
            </button>
          </div>

          {/* Right: Theme Studio | Import | Sections */}
          <div className="flex items-center gap-2 shrink-0 justify-self-end">
            <div className="hidden md:flex items-center gap-2 text-[11px] text-stone-500">
              <button
                type="button"
                onClick={() => openCreationDialog('theme')}
                className="hover:text-amber-800 cursor-pointer whitespace-nowrap"
              >
                Theme Studio
              </button>
              <span aria-hidden="true" className="text-stone-300">|</span>
              <button
                type="button"
                onClick={() => openCreationDialog('import')}
                className="hover:text-amber-800 cursor-pointer whitespace-nowrap"
              >
                Import
              </button>
              <span aria-hidden="true" className="text-stone-300">|</span>
              <button
                type="button"
                onClick={() => openCreationDialog('sections')}
                className="hover:text-amber-800 cursor-pointer whitespace-nowrap"
              >
                Sections
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingAutosaveRecovery && (
        <div className="bg-sky-50 border-b border-sky-200 px-4 py-2 flex items-center justify-between gap-3 text-xs text-sky-950 shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-sky-700 shrink-0" />
            <span>
              BookSmith found unsaved changes from a previous session (autosaved{' '}
              <strong>
                {new Intl.DateTimeFormat('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                }).format(new Date(pendingAutosaveRecovery.savedAtIso))}
              </strong>
              ). Your last manually saved file is untouched.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void discardAutosaveRecovery()}
              className="px-2.5 py-1 rounded-md border border-sky-300 bg-white hover:bg-sky-100 text-sky-900 font-medium cursor-pointer"
            >
              Discard Autosave
            </button>
            <button
              type="button"
              onClick={() => void recoverFromAutosave()}
              className="px-2.5 py-1 rounded-md bg-sky-700 hover:bg-sky-800 text-white font-medium cursor-pointer"
            >
              Recover Unsaved Changes
            </button>
          </div>
        </div>
      )}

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

      {/* Active Phase Workspace: Full-Window Setup, Editing 3-Panel + Filmstrip, or Review Studio */}
      {studioPhase === 'creation' ? (
        <SetupWorkspace
          mode="edit"
          activeTab={setupTab}
          onSelectTab={setSetupTab}
          onBackToEditing={handleEnterEditing}
        />
      ) : studioPhase === 'finalizing' ? (
        <FinalizingWorkspace
          onRegisterBackToEditing={(fn) => {
            backToEditingRef.current = fn;
          }}
          onRegisterJumpToExport={(fn) => {
            jumpToExportRef.current = fn;
          }}
        />
      ) : (
        <>
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <PhotoTray onOpenAutoFill={() => setAutoFillOpen(true)} />
            <SpreadCanvas />
            <InspectorPanel onOpenMarginElements={(pid) => setMarginModalPageId(pid)} />
          </div>
          <PageFilmstrip onOpenOrganizePages={() => setOrganizeOpen(true)} />
        </>
      )}

      {/* Studio Modals */}
      {autoFillOpen && <AutoFillModal onClose={() => setAutoFillOpen(false)} />}
      {organizeOpen && <OrganizePagesModal onClose={() => setOrganizeOpen(false)} />}
      {preflightOpen && <PreflightModal onClose={() => setPreflightOpen(false)} />}
      {marginModalPageId && (
        <MarginElementsModal
          pageId={marginModalPageId}
          onClose={() => setMarginModalPageId(null)}
        />
      )}
      {versionsOpen && (
        <VersionsModal
          bookId={activeBook.id}
          bookTitle={activeBook.title}
          isEditorContext={true}
          onClose={() => setVersionsOpen(false)}
        />
      )}
      {confirmExitOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-stone-900">
                Save changes before returning to My Books?
              </h2>
              <p className="text-xs text-stone-600 leading-relaxed">
                You have unsaved edits in <strong>{activeBook.title}</strong>. Temporary autosaves
                are only for crash recovery and will be discarded if you choose Don&apos;t Save.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExitOpen(false);
                  void discardAndCloseToLibrary();
                }}
                className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
              >
                Don&apos;t Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExitOpen(false);
                  void closeToLibrary();
                }}
                className="px-4 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
              >
                Save &amp; Return
              </button>
            </div>
          </div>
        </div>
      )}
      <LightboxModal />
      <CoverDesignerStudioModal />
    </div>
  );
};
