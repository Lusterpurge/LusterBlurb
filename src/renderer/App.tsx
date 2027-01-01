import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { useBookStore } from './store/bookStore';
import { LibraryHome } from './components/LibraryHome';
import { EditorWorkspace } from './components/EditorWorkspace';
import { SetupWorkspace } from './components/SetupWorkspace';
import { AboutModal } from './components/AboutModal';
import { lusterClient } from './client/lusterClient';
import { APP_VERSION } from '../shared/version';

interface UiUpdatedNotice {
  version: string;
  shellVersion: string | null;
}

// Guard against React StrictMode double-effects swallowing the one-shot
// bootPending flag returned by confirmRendererUpdateBoot().
let bootConfirmOncePromise: Promise<UiUpdatedNotice | null> | null = null;

function confirmHotUpdateBootOnce(): Promise<UiUpdatedNotice | null> {
  if (!bootConfirmOncePromise) {
    bootConfirmOncePromise = (async () => {
      try {
        const justUpdated = await lusterClient.confirmRendererUpdateBoot();
        if (!justUpdated) return null;
        const st = await lusterClient.getRendererUpdateState();
        return {
          version: st?.activeVersion ?? APP_VERSION,
          shellVersion: st?.shellVersion ?? null,
        };
      } catch {
        return null;
      }
    })();
  }
  return bootConfirmOncePromise;
}

export default function App() {
  const view = useBookStore((s) => s.view);
  const setupTab = useBookStore((s) => s.setupTab);
  const activeSetupDraft = useBookStore((s) => s.activeSetupDraft);
  const setSetupTab = useBookStore((s) => s.setSetupTab);
  const cancelNewBookSetup = useBookStore((s) => s.cancelNewBookSetup);
  const loadLibrary = useBookStore((s) => s.loadLibrary);
  const openBook = useBookStore((s) => s.openBook);
  const setImportProgress = useBookStore((s) => s.setImportProgress);
  const manualSave = useBookStore((s) => s.manualSave);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [uiUpdatedNotice, setUiUpdatedNotice] = useState<UiUpdatedNotice | null>(null);

  useEffect(() => {
    let active = true;
    void confirmHotUpdateBootOnce().then((notice) => {
      if (active && notice) {
        setUiUpdatedNotice(notice);
      }
    });
    const init = async () => {
      await loadLibrary();
      if (!active) return;
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        const firstBook = useBookStore.getState().books[0];
        if (firstBook) {
          await openBook(firstBook.id, 2);
        }
      }
    };
    void init();

    const unsubProgress = lusterClient.onPhotoBatchProgress((progress) => {
      if (!active) return;
      if (progress.phase === 'complete' || progress.phase === 'cancelled') {
        setImportProgress(progress);
        setTimeout(() => {
          if (active) setImportProgress(null);
        }, 1800);
      } else {
        setImportProgress(progress);
      }
    });

    const unsubCloseFlush = lusterClient.onRequestSaveForClose(async () => {
      await manualSave();
    });

    const unsubMenuSave = lusterClient.onMenuSaveBook(() => {
      void manualSave();
    });

    const unsubAbout = lusterClient.onOpenAboutModal(() => {
      if (active) setAboutOpen(true);
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void manualSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      active = false;
      unsubProgress();
      unsubCloseFlush();
      unsubMenuSave();
      unsubAbout();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [loadLibrary, openBook, setImportProgress, manualSave]);

  return (
    <>
      {view === 'editor' ? (
        <EditorWorkspace />
      ) : view === 'new-book-setup' ? (
        <SetupWorkspace
          mode="create"
          initialDraft={activeSetupDraft}
          activeTab={setupTab}
          onSelectTab={setSetupTab}
          onCancelCreate={cancelNewBookSetup}
        />
      ) : (
        <LibraryHome />
      )}
      {uiUpdatedNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] w-[min(460px,calc(100vw-2rem))] rounded-xl border border-emerald-200 bg-white/95 backdrop-blur-md shadow-2xl px-4 py-3 flex items-start gap-3 text-stone-800"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-stone-900 leading-snug">
              Your UI was updated to version {uiUpdatedNotice.version}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              In-app hot-update applied
              {uiUpdatedNotice.shellVersion ? ` (Shell v${uiUpdatedNotice.shellVersion})` : ''}.
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUiUpdatedNotice(null)}
                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium transition-colors"
              >
                OK
              </button>
              <button
                type="button"
                onClick={() => {
                  setUiUpdatedNotice(null);
                  setAboutOpen(true);
                }}
                className="px-2.5 py-1 rounded-md border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 text-[11px] font-medium transition-colors"
              >
                Version Details
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setUiUpdatedNotice(null)}
            aria-label="Dismiss update notification"
            className="p-1 rounded-md text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {aboutOpen && <AboutModal onClose={() => setAboutOpen(false)} />}
    </>
  );
}
