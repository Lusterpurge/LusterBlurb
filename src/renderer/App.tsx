import { useEffect } from 'react';
import { useBookStore } from './store/bookStore';
import { LibraryHome } from './components/LibraryHome';
import { EditorWorkspace } from './components/EditorWorkspace';

export default function App() {
  const view = useBookStore((s) => s.view);
  const loadLibrary = useBookStore((s) => s.loadLibrary);
  const openBook = useBookStore((s) => s.openBook);

  useEffect(() => {
    let active = true;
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
    return () => {
      active = false;
    };
  }, [loadLibrary, openBook]);

  return view === 'editor' ? <EditorWorkspace /> : <LibraryHome />;
}
