import { app, BrowserWindow, dialog, ipcMain, net, protocol } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP_NAME, APP_VERSION } from '../shared/version';
import type { BookProject, BookSettings } from '../shared/types';
import {
  createBookProject,
  importCustomFontFile,
  listBookProjects,
  openBookProject,
  saveBookProject,
} from './projectStore';
import { importPhotoFiles, importPhotosFromDirectory } from './photoManager';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'luster-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;

function getDefaultBooksDir(): string {
  return path.join(app.getPath('documents'), 'PhotoBooks');
}

function registerMediaProtocol(): void {
  protocol.handle('luster-media', (request) => {
    try {
      const url = new URL(request.url);
      const bookPath = url.searchParams.get('book');
      const relFile = url.searchParams.get('file');
      if (!bookPath || !relFile) {
        return new Response('Missing book or file parameter', { status: 400 });
      }

      const resolvedBook = path.resolve(bookPath);
      const resolvedFile = path.resolve(resolvedBook, relFile);

      // Strict path-traversal guard: file must reside inside the book folder
      if (!resolvedFile.startsWith(resolvedBook + path.sep)) {
        return new Response('Forbidden path', { status: 403 });
      }

      return net.fetch(pathToFileURL(resolvedFile).toString());
    } catch {
      return new Response('Invalid media request', { status: 400 });
    }
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('luster:getAppVersion', () => APP_VERSION);

  ipcMain.handle('luster:listBooks', () => listBookProjects(getDefaultBooksDir()));

  ipcMain.handle('luster:createBook', (_event, settings: BookSettings) =>
    createBookProject(getDefaultBooksDir(), settings)
  );

  ipcMain.handle('luster:openBook', (_event, folderPath: string) =>
    openBookProject(folderPath)
  );

  ipcMain.handle('luster:openBookDialog', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Open LusterBlurb Book Folder',
      defaultPath: getDefaultBooksDir(),
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const folderPath = result.filePaths[0];
    const project = await openBookProject(folderPath);
    return { project, folderPath };
  });

  ipcMain.handle('luster:saveBook', async (_event, folderPath: string, project: BookProject) => {
    await saveBookProject(folderPath, project);
  });

  ipcMain.handle('luster:importPhotosFromFolder', async (_event, bookFolderPath: string) => {
    if (!mainWindow) return [];
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Folder of Photos to Import',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return [];
    return importPhotosFromDirectory(bookFolderPath, result.filePaths[0], false);
  });

  ipcMain.handle('luster:importPhotosFromFiles', async (_event, bookFolderPath: string) => {
    if (!mainWindow) return [];
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Photos to Import',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Images',
          extensions: ['jpg', 'jpeg', 'png', 'webp', 'tif', 'tiff', 'heic', 'heif'],
        },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return [];
    return importPhotoFiles(bookFolderPath, result.filePaths);
  });

  ipcMain.handle('luster:importCustomFont', async (_event, bookFolderPath: string) => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Custom Font (.ttf or .otf)',
      properties: ['openFile'],
      filters: [{ name: 'Fonts', extensions: ['ttf', 'otf'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return importCustomFontFile(bookFolderPath, result.filePaths[0]);
  });

  ipcMain.handle('luster:checkForUpdates', async () => ({
    hasUpdate: false,
    latestVersion: APP_VERSION,
    releaseUrl: '',
  }));
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    title: `${APP_NAME} ${APP_VERSION}`,
    backgroundColor: '#f5f5f4',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL || !app.isPackaged) {
    const url = process.env.VITE_DEV_SERVER_URL ?? 'http://localhost:5173';
    mainWindow.loadURL(url);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  registerMediaProtocol();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
