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
  Save,
  Lock,
  Unlock,
  Sparkles,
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
import { CreationWizard } from './CreationWizard';
import { MarginElementsModal } from './MarginElementsModal';

export const EditorWorkspace: React.FC = () => {
  const activeBook = useBookStore((s) => s.activeBook);
  const pastCount = useBookStore((s) => s.past.length);
  const futureCount = useBookStore((s) => s.future.length);
  const zoomMode = useBookStore((s) => s.zoomMode);
  const zoomPercent = useBookStore((s) => s.zoomPercent);
  const showPrintGuides = useBookStore((s) => s.showPrintGuides);
  const studioPhase = useBookStore((s) => s.studioPhase);
  const creationDialogTab = useBookStore((s) => s.creationDialogTab);
  const setStudioPhase = useBookStore((s) => s.setStudioPhase);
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
  const activePageId = useBookStore((s) => s.activePageId);
  const updateBookLocks = useBookStore((s) => s.updateBookLocks);
  const togglePrintGuides = useBookStore((s) => s.togglePrintGuides);

  const [autoFillOpen, setAutoFillOpen] = useState(false);
  const [organizeOpen, setOrganizeOpen] = useState(false);
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [marginModalPageId, setMarginModalPageId] = useState<string | null>(null);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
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
            onClick={() => {
              if (isDirty) setConfirmExitOpen(true);
              else void closeToLibrary();
            }}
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
                : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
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
                ? `Ed. ${activeBook.latestEditionNumber + 1} (Draft)`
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

      {/* 3-Phase Studio Navigation Bar (Creation -> Editing -> Finalizing) */}
      <div className="h-9 shrink-0 bg-stone-50 border-b border-stone-200 px-4 flex items-center justify-between text-xs z-10">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openCreationDialog('specs')}
            className="px-2.5 py-1 rounded-md text-stone-600 hover:text-stone-900 hover:bg-stone-200/70 font-medium transition-colors cursor-pointer"
            title="Re-open Creation settings (Specs, Theme Studio, Import, Sections)"
          >
            1. Creation Setup…
          </button>
          <span className="text-stone-300">▸</span>
          <button
            type="button"
            onClick={() => setStudioPhase('editing')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
              studioPhase === 'editing'
                ? 'bg-amber-100 text-amber-950'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/70'
            }`}
          >
            2. Editing
          </button>
          <span className="text-stone-300">▸</span>
          <button
            type="button"
            onClick={() => setPreflightOpen(true)}
            className="px-2.5 py-1 rounded-md text-stone-600 hover:text-stone-900 hover:bg-stone-200/70 font-medium transition-colors cursor-pointer"
          >
            3. Finalizing &amp; Export
          </button>
        </div>

        <div className="hidden md:flex items-center gap-2 text-[11px] text-stone-500">
          {/* Granular Type Locks */}
          <div className="inline-flex items-center gap-1 pr-2 border-r border-stone-200">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 mr-0.5">
              Locks:
            </span>
            {(
              [
                {
                  key: 'lockAllFrames',
                  label: 'Frames',
                  active: Boolean(activeBook.locks?.lockAllFrames),
                  title: 'Lock all box positions & sizes (allows swapping photos and editing text)',
                },
                {
                  key: 'lockAllPhotos',
                  label: 'Photos',
                  active: Boolean(activeBook.locks?.lockAllPhotos),
                  title: 'Lock all photo boxes and placed images',
                },
                {
                  key: 'lockAllText',
                  label: 'Text',
                  active: Boolean(activeBook.locks?.lockAllText),
                  title: 'Lock all text boxes from editing or moving',
                },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                title={item.title}
                onClick={() => updateBookLocks({ [item.key]: !item.active })}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium transition-colors cursor-pointer ${
                  item.active
                    ? 'bg-amber-100 border-amber-400 text-amber-900'
                    : 'bg-white border-stone-200 text-stone-600 hover:border-stone-300'
                }`}
              >
                {item.active ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              const pid = activePageId ?? activeBook.pages[0]?.id;
              if (pid) setMarginModalPageId(pid);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-stone-200 bg-white hover:border-amber-400 hover:text-amber-900 text-stone-700 font-medium cursor-pointer"
            title="Configure 7-position page numbers, headers/footers/siders & flourishes"
          >
            <Sparkles className="w-3 h-3 text-amber-700" />
            Margins &amp; Flourishes
          </button>

          <span>·</span>
          <button
            type="button"
            onClick={() => openCreationDialog('theme')}
            className="hover:text-amber-800 cursor-pointer"
          >
            Theme Studio
          </button>
          <span>·</span>
          <button
            type="button"
            onClick={() => openCreationDialog('import')}
            className="hover:text-amber-800 cursor-pointer"
          >
            Import Folder
          </button>
        </div>
      </div>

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

      {/* Center 3-Panel Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <PhotoTray />
        <SpreadCanvas />
        <InspectorPanel onOpenMarginElements={(pid) => setMarginModalPageId(pid)} />
      </div>

      {/* Bottom Filmstrip */}
      <PageFilmstrip />

      {/* Studio Modals */}
      {autoFillOpen && <AutoFillModal onClose={() => setAutoFillOpen(false)} />}
      {organizeOpen && <OrganizePagesModal onClose={() => setOrganizeOpen(false)} />}
      {preflightOpen && <PreflightModal onClose={() => setPreflightOpen(false)} />}
      {creationDialogTab && (
        <CreationWizard
          mode="edit-dialog"
          initialTab={creationDialogTab}
          onClose={() => openCreationDialog(null)}
        />
      )}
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
    </div>
  );
};
