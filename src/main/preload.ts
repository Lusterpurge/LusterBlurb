import { contextBridge, ipcRenderer } from 'electron';
import type { BookProject, BookSettings, LusterAPI } from '../shared/types';

export interface DesktopBridgeAPI extends LusterAPI {
  isElectron: true;
  getBooksRootDir(): Promise<string>;
  resolveBookFolder(bookId: string, titleHint?: string): Promise<string>;
  listRawBooks(): Promise<Array<{ folderPath: string; project: Record<string, unknown> }>>;
  loadRawBook(bookId: string): Promise<{ folderPath: string; project: Record<string, unknown> } | null>;
  saveRawBook(
    bookId: string,
    titleHint: string,
    project: Record<string, unknown>
  ): Promise<{ folderPath: string }>;
  deleteRawBook(bookId: string): Promise<void>;
}

const lusterAPI: DesktopBridgeAPI = {
  isElectron: true,
  getAppVersion: () => ipcRenderer.invoke('luster:getAppVersion'),
  getBooksRootDir: () => ipcRenderer.invoke('luster:getBooksRootDir'),
  resolveBookFolder: (bookId: string, titleHint?: string) =>
    ipcRenderer.invoke('luster:resolveBookFolder', bookId, titleHint),
  listRawBooks: () => ipcRenderer.invoke('luster:listRawBooks'),
  loadRawBook: (bookId: string) => ipcRenderer.invoke('luster:loadRawBook', bookId),
  saveRawBook: (bookId: string, titleHint: string, project: Record<string, unknown>) =>
    ipcRenderer.invoke('luster:saveRawBook', bookId, titleHint, project),
  deleteRawBook: (bookId: string) => ipcRenderer.invoke('luster:deleteRawBook', bookId),
  listBooks: () => ipcRenderer.invoke('luster:listBooks'),
  createBook: (settings: BookSettings) => ipcRenderer.invoke('luster:createBook', settings),
  openBook: (folderPath: string) => ipcRenderer.invoke('luster:openBook', folderPath),
  openBookDialog: () => ipcRenderer.invoke('luster:openBookDialog'),
  saveBook: (folderPath: string, project: BookProject) =>
    ipcRenderer.invoke('luster:saveBook', folderPath, project),
  importPhotosFromFolder: (folderPath: string) =>
    ipcRenderer.invoke('luster:importPhotosFromFolder', folderPath),
  importPhotosFromFiles: (folderPath: string) =>
    ipcRenderer.invoke('luster:importPhotosFromFiles', folderPath),
  importCustomFont: (folderPath: string) =>
    ipcRenderer.invoke('luster:importCustomFont', folderPath),
  exportBlurbPdfs: (folderPath: string, project: BookProject) =>
    ipcRenderer.invoke('luster:exportBlurbPdfs', folderPath, project),
  checkForUpdates: () => ipcRenderer.invoke('luster:checkForUpdates'),
};

contextBridge.exposeInMainWorld('lusterAPI', lusterAPI);
