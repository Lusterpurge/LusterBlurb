import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { BookProject, BookSettings, LusterAPI, PhotoAsset, PreviewQuality } from '../shared/types';
import type { FastBookSummary } from './bookIndex';
import type { BackupEntry, BookDiskSizeEstimate, LoadBookResult } from './saveQueue';
import type { PhotoBatchProgress } from './photoManager';
import type { AutosaveRecoveryMeta, BookVersionMeta } from '../shared/versionDiff';
import type { UpdateCheckResult } from './updater';
import type { InstallRendererUpdateResult, RendererUpdateState } from './rendererUpdater';
import type { PdfExportProgress } from './pdfExporter';

export interface DesktopBridgeAPI extends LusterAPI {
  isElectron: true;
  getPathForFile(file: File): string;
  getBooksRootDir(): Promise<string>;
  resolveBookFolder(bookId: string, titleHint?: string): Promise<string>;
  listBookSummaries(): Promise<FastBookSummary[]>;
  listRawBooks(): Promise<Array<{ folderPath: string; project: Record<string, unknown> }>>;
  loadRawBook(bookId: string): Promise<LoadBookResult | null>;
  saveRawBook(
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>,
    forceBackup?: boolean
  ): Promise<{ folderPath: string; saveFilePath: string; bytesWritten: number; backupCreated: boolean; savedAtIso: string }>;
  manualSaveBook(
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>
  ): Promise<{ folderPath: string; saveFilePath: string; bytesWritten: number; backupCreated: boolean; savedAtIso: string }>;
  writeTempAutosave(
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>
  ): Promise<AutosaveRecoveryMeta>;
  clearTempAutosave(bookId: string): Promise<void>;
  recoverAutosave(bookId: string): Promise<LoadBookResult | null>;
  relinkPhotoLibraryDialog(bookId: string): Promise<Record<string, unknown> | null>;
  deleteRawBook(bookId: string): Promise<void>;
  importPhotosFromFolder(
    folderPath: string,
    previewQuality?: PreviewQuality,
    recursive?: boolean
  ): Promise<PhotoAsset[]>;
  importPhotosFromFiles(
    folderPath: string,
    previewQuality?: PreviewQuality
  ): Promise<PhotoAsset[]>;
  importPhotoPaths(
    folderPath: string,
    droppedPaths: string[],
    previewQuality?: PreviewQuality,
    recursive?: boolean
  ): Promise<PhotoAsset[]>;
  cancelPhotoBatch(): Promise<void>;
  rebuildBookPreviews(
    bookId: string,
    photos: Array<{ id: string; quarantinedFile: string }>,
    previewQuality: PreviewQuality
  ): Promise<{ folderPath: string; rebuilt: Record<string, string>; failed: number; cancelled: boolean }>;
  listBackups(bookId: string): Promise<BackupEntry[]>;
  restoreBackup(bookId: string, backupFilename: string): Promise<LoadBookResult | null>;
  listVersions(bookId: string): Promise<BookVersionMeta[]>;
  publishEdition(
    bookId: string,
    notes: string,
    project: Record<string, unknown>
  ): Promise<{ meta: BookVersionMeta; latestEditionNumber: number; project: Record<string, unknown> }>;
  createAlternateVersion(
    bookId: string,
    label: string,
    description: string,
    project: Record<string, unknown>
  ): Promise<BookVersionMeta>;
  renameVersion(
    bookId: string,
    filename: string,
    label: string,
    description?: string
  ): Promise<BookVersionMeta | null>;
  deleteVersion(bookId: string, filename: string): Promise<void>;
  inspectVersion(
    bookId: string,
    filename: string
  ): Promise<{ meta: BookVersionMeta | null; project: Record<string, unknown> } | null>;
  restoreVersion(bookId: string, filename: string): Promise<LoadBookResult | null>;
  promoteRecoveryToMain(bookId: string): Promise<Record<string, unknown> | null>;
  estimateBookDiskSize(bookId: string): Promise<BookDiskSizeEstimate>;
  forkVersionToNewBook(
    bookId: string,
    filename: string,
    newTitle: string
  ): Promise<{ newBookId: string; folderPath: string; project: Record<string, unknown> }>;
  checkForUpdates(): Promise<UpdateCheckResult>;
  getRendererUpdateState(): Promise<RendererUpdateState>;
  installRendererUpdate(
    manifestUrl: string,
    bundleUrl: string,
    reloadAfter?: boolean
  ): Promise<InstallRendererUpdateResult>;
  confirmRendererUpdateBoot(): Promise<boolean>;
  rollbackRendererUpdate(forceBuiltIn?: boolean): Promise<RendererUpdateState>;
  openExternalUrl(url: string): Promise<boolean>;
  revealInFolder(targetPath: string): Promise<boolean>;
  onOpenAboutModal(callback: () => void): () => void;
  onMenuSaveBook(callback: () => void): () => void;
  setWindowDirtyState(dirty: boolean, bookId: string | null, title?: string): void;
  onRequestSaveForClose(callback: () => Promise<void> | void): () => void;
  logRendererError(message: string, stack?: string): Promise<void>;
  getStartupDiagnostics(refresh?: boolean): Promise<Record<string, unknown>>;
  openLogsFolder(): Promise<string>;
  onPhotoBatchProgress(callback: (progress: PhotoBatchProgress) => void): () => void;
  onPdfExportProgress(callback: (progress: PdfExportProgress) => void): () => void;
  onRequestFlushBeforeClose(callback: () => Promise<void> | void): () => void;
}

const lusterAPI: DesktopBridgeAPI = {
  isElectron: true,
  getPathForFile: (file: File) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  getAppVersion: () => ipcRenderer.invoke('luster:getAppVersion'),
  getBooksRootDir: () => ipcRenderer.invoke('luster:getBooksRootDir'),
  resolveBookFolder: (bookId: string, titleHint?: string) =>
    ipcRenderer.invoke('luster:resolveBookFolder', bookId, titleHint),
  listBookSummaries: () => ipcRenderer.invoke('luster:listBookSummaries'),
  listRawBooks: () => ipcRenderer.invoke('luster:listRawBooks'),
  loadRawBook: (bookId: string) => ipcRenderer.invoke('luster:loadRawBook', bookId),
  saveRawBook: (
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>,
    forceBackup = true
  ) => ipcRenderer.invoke('luster:saveRawBook', bookId, titleHint, project, forceBackup),
  manualSaveBook: (bookId: string, titleHint: string, project: Record<string, unknown>) =>
    ipcRenderer.invoke('luster:manualSaveBook', bookId, titleHint, project),
  writeTempAutosave: (bookId: string, titleHint: string, project: Record<string, unknown>) =>
    ipcRenderer.invoke('luster:writeTempAutosave', bookId, titleHint, project),
  clearTempAutosave: (bookId: string) => ipcRenderer.invoke('luster:clearTempAutosave', bookId),
  recoverAutosave: (bookId: string) => ipcRenderer.invoke('luster:recoverAutosave', bookId),
  relinkPhotoLibraryDialog: (bookId: string) =>
    ipcRenderer.invoke('luster:relinkPhotoLibraryDialog', bookId),
  deleteRawBook: (bookId: string) => ipcRenderer.invoke('luster:deleteRawBook', bookId),
  listBooks: () => ipcRenderer.invoke('luster:listBooks'),
  createBook: (settings: BookSettings) => ipcRenderer.invoke('luster:createBook', settings),
  openBook: (folderPath: string) => ipcRenderer.invoke('luster:openBook', folderPath),
  openBookDialog: () => ipcRenderer.invoke('luster:openBookDialog'),
  saveBook: (folderPath: string, project: BookProject) =>
    ipcRenderer.invoke('luster:saveBook', folderPath, project),
  importPhotosFromFolder: (
    folderPath: string,
    previewQuality?: PreviewQuality,
    recursive = false
  ) => ipcRenderer.invoke('luster:importPhotosFromFolder', folderPath, previewQuality, recursive),
  importPhotosFromFiles: (folderPath: string, previewQuality?: PreviewQuality) =>
    ipcRenderer.invoke('luster:importPhotosFromFiles', folderPath, previewQuality),
  importPhotoPaths: (
    folderPath: string,
    droppedPaths: string[],
    previewQuality?: PreviewQuality,
    recursive = true
  ) =>
    ipcRenderer.invoke(
      'luster:importPhotoPaths',
      folderPath,
      droppedPaths,
      previewQuality,
      recursive
    ),
  cancelPhotoBatch: () => ipcRenderer.invoke('luster:cancelPhotoBatch'),
  rebuildBookPreviews: (
    bookId: string,
    photos: Array<{ id: string; quarantinedFile: string }>,
    previewQuality: PreviewQuality
  ) => ipcRenderer.invoke('luster:rebuildBookPreviews', bookId, photos, previewQuality),
  listBackups: (bookId: string) => ipcRenderer.invoke('luster:listBackups', bookId),
  restoreBackup: (bookId: string, backupFilename: string) =>
    ipcRenderer.invoke('luster:restoreBackup', bookId, backupFilename),
  listVersions: (bookId: string) => ipcRenderer.invoke('luster:listVersions', bookId),
  publishEdition: (bookId: string, notes: string, project: Record<string, unknown>) =>
    ipcRenderer.invoke('luster:publishEdition', bookId, notes, project),
  createAlternateVersion: (
    bookId: string,
    label: string,
    description: string,
    project: Record<string, unknown>
  ) => ipcRenderer.invoke('luster:createAlternateVersion', bookId, label, description, project),
  renameVersion: (bookId: string, filename: string, label: string, description?: string) =>
    ipcRenderer.invoke('luster:renameVersion', bookId, filename, label, description),
  deleteVersion: (bookId: string, filename: string) =>
    ipcRenderer.invoke('luster:deleteVersion', bookId, filename),
  inspectVersion: (bookId: string, filename: string) =>
    ipcRenderer.invoke('luster:inspectVersion', bookId, filename),
  restoreVersion: (bookId: string, filename: string) =>
    ipcRenderer.invoke('luster:restoreVersion', bookId, filename),
  promoteRecoveryToMain: (bookId: string) =>
    ipcRenderer.invoke('luster:promoteRecoveryToMain', bookId),
  estimateBookDiskSize: (bookId: string) =>
    ipcRenderer.invoke('luster:estimateBookDiskSize', bookId),
  forkVersionToNewBook: (bookId: string, filename: string, newTitle: string) =>
    ipcRenderer.invoke('luster:forkVersionToNewBook', bookId, filename, newTitle),
  importCustomFont: (folderPath: string) =>
    ipcRenderer.invoke('luster:importCustomFont', folderPath),
  exportBlurbPdfs: (folderPath: string, project: BookProject) =>
    ipcRenderer.invoke('luster:exportBlurbPdfs', folderPath, project),
  revealInFolder: (targetPath: string) =>
    ipcRenderer.invoke('luster:revealInFolder', targetPath),
  checkForUpdates: () => ipcRenderer.invoke('luster:checkForUpdates'),
  getRendererUpdateState: () => ipcRenderer.invoke('luster:getRendererUpdateState'),
  installRendererUpdate: (manifestUrl: string, bundleUrl: string, reloadAfter = true) =>
    ipcRenderer.invoke('luster:installRendererUpdate', manifestUrl, bundleUrl, reloadAfter),
  confirmRendererUpdateBoot: () => ipcRenderer.invoke('luster:confirmRendererUpdateBoot'),
  rollbackRendererUpdate: (forceBuiltIn = true) =>
    ipcRenderer.invoke('luster:rollbackRendererUpdate', forceBuiltIn),
  openExternalUrl: (url: string) => ipcRenderer.invoke('luster:openExternalUrl', url),
  onOpenAboutModal: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on('luster:openAboutModal', handler);
    return () => ipcRenderer.removeListener('luster:openAboutModal', handler);
  },
  onMenuSaveBook: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on('luster:menuSaveBook', handler);
    return () => ipcRenderer.removeListener('luster:menuSaveBook', handler);
  },
  setWindowDirtyState: (dirty: boolean, bookId: string | null, title?: string) => {
    ipcRenderer.send('luster:setWindowDirtyState', { dirty, bookId, title });
  },
  onRequestSaveForClose: (callback: () => Promise<void> | void) => {
    const handler = async () => {
      try {
        await callback();
      } finally {
        ipcRenderer.send('luster:saveForCloseComplete');
      }
    };
    ipcRenderer.on('luster:requestSaveForClose', handler);
    return () => ipcRenderer.removeListener('luster:requestSaveForClose', handler);
  },
  logRendererError: (message: string, stack?: string) =>
    ipcRenderer.invoke('luster:logRendererError', message, stack),
  getStartupDiagnostics: (refresh = false) =>
    ipcRenderer.invoke('luster:getStartupDiagnostics', refresh),
  openLogsFolder: () => ipcRenderer.invoke('luster:openLogsFolder'),
  onPhotoBatchProgress: (callback: (progress: PhotoBatchProgress) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: PhotoBatchProgress) => {
      callback(progress);
    };
    ipcRenderer.on('luster:photoBatchProgress', handler);
    return () => ipcRenderer.removeListener('luster:photoBatchProgress', handler);
  },
  onPdfExportProgress: (callback: (progress: PdfExportProgress) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: PdfExportProgress) => {
      callback(progress);
    };
    ipcRenderer.on('luster:pdfExportProgress', handler);
    return () => ipcRenderer.removeListener('luster:pdfExportProgress', handler);
  },
  onRequestFlushBeforeClose: (callback: () => Promise<void> | void) => {
    const handler = async () => {
      try {
        await callback();
      } finally {
        ipcRenderer.send('luster:flushComplete');
      }
    };
    ipcRenderer.on('luster:requestFlushBeforeClose', handler);
    return () => ipcRenderer.removeListener('luster:requestFlushBeforeClose', handler);
  },
};

contextBridge.exposeInMainWorld('lusterAPI', lusterAPI);
