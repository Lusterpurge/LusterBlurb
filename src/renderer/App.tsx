import { useEffect, useState } from 'react';
import { useBookStore } from './store/bookStore';
import { LibraryHome } from './components/LibraryHome';
import { EditorWorkspace } from './components/EditorWorkspace';
import { SetupWorkspace } from './components/SetupWorkspace';
import { AboutModal } from './components/AboutModal';
import { lusterClient } from './client/lusterClient';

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

  useEffect(() => {
    let active = true;
    void lusterClient.confirmRendererUpdateBoot();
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
      {aboutOpen && <AboutModal onClose={() => setAboutOpen(false)} />}
    </>
  );
}
