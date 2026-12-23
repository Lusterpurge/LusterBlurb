import React, { useMemo } from 'react';
import { useBookStore } from '../store/bookStore';
import { computePhotoUsageStats } from '../lib/blurbSpecs';
import { PhotoLibraryManager } from './PhotoLibraryManager';

interface PhotoLibraryModalProps {
  onClose: () => void;
}

export const PhotoLibraryModal: React.FC<PhotoLibraryModalProps> = ({ onClose }) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const importProgress = useBookStore((s) => s.importProgress);
  const addPhotos = useBookStore((s) => s.addPhotos);
  const deletePhotoFromLibrary = useBookStore((s) => s.deletePhotoFromLibrary);
  const replacePhotoAsset = useBookStore((s) => s.replacePhotoAsset);
  const reorderPhotosInLibrary = useBookStore((s) => s.reorderPhotosInLibrary);
  const createVirtualFolder = useBookStore((s) => s.createVirtualFolder);
  const deleteVirtualFolder = useBookStore((s) => s.deleteVirtualFolder);
  const assignPhotosToFolder = useBookStore((s) => s.assignPhotosToFolder);
  const updatePhotoTags = useBookStore((s) => s.updatePhotoTags);
  const setLightboxPhoto = useBookStore((s) => s.setLightboxPhoto);
  const setPreviewQuality = useBookStore((s) => s.setPreviewQuality);
  const rebuildPreviews = useBookStore((s) => s.rebuildPreviews);

  const stats = useMemo(
    () => (activeBook ? computePhotoUsageStats(activeBook) : undefined),
    [activeBook]
  );

  if (!activeBook) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo Library Manager"
      className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <PhotoLibraryManager
        layout="modal"
        bookId={activeBook.id}
        bookTitle={activeBook.title}
        photos={activeBook.photos}
        virtualFolders={activeBook.virtualFolders ?? []}
        usageStats={stats}
        previewQuality={activeBook.previewQuality ?? 'balanced'}
        importProgress={importProgress}
        enableBrokenImagesWizard={true}
        onSetPreviewQuality={setPreviewQuality}
        onRebuildPreviews={rebuildPreviews}
        onAddPhotos={addPhotos}
        onDeletePhoto={deletePhotoFromLibrary}
        onReplacePhoto={replacePhotoAsset}
        onReorderPhotos={reorderPhotosInLibrary}
        onCreateFolder={createVirtualFolder}
        onDeleteFolder={deleteVirtualFolder}
        onAssignFolder={assignPhotosToFolder}
        onUpdateTags={updatePhotoTags}
        onInspectPhoto={setLightboxPhoto}
        onClose={onClose}
      />
    </div>
  );
};
