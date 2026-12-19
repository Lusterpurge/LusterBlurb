import { contextBridge, ipcRenderer } from 'electron';
import type { BookProject, BookSettings, LusterAPI } from '../shared/types';

const lusterAPI: LusterAPI = {
  getAppVersion: () => ipcRenderer.invoke('luster:getAppVersion'),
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
