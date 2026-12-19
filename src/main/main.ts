import { app, BrowserWindow, dialog, ipcMain, net, protocol } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { APP_NAME, APP_VERSION } from '../shared/version';
import type { BookProject, BookSettings } from '../shared/types';
import {
  EXPORTS_DIR,
  FONTS_DIR,
  PHOTOS_DIR,
  PROJECT_FILENAME,
  THUMBNAILS_DIR,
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

function sanitizeSlug(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 64);
  return cleaned || 'Untitled-Book';
}

async function ensureBookSubdirs(folderPath: string): Promise<void> {
  await Promise.all([
    fs.mkdir(path.join(folderPath, PHOTOS_DIR), { recursive: true }),
    fs.mkdir(path.join(folderPath, THUMBNAILS_DIR), { recursive: true }),
    fs.mkdir(path.join(folderPath, FONTS_DIR), { recursive: true }),
    fs.mkdir(path.join(folderPath, EXPORTS_DIR), { recursive: true }),
  ]);
}

async function findFolderByBookId(bookId: string): Promise<string | null> {
  const rootDir = getDefaultBooksDir();
  try {
    await fs.mkdir(rootDir, { recursive: true });
    const entries = await fs.readdir(rootDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const folderPath = path.join(rootDir, entry.name);
      const projectPath = path.join(folderPath, PROJECT_FILENAME);
      try {
        const raw = await fs.readFile(projectPath, 'utf-8');
        const parsed = JSON.parse(raw) as { id?: string };
        if (parsed?.id === bookId) return folderPath;
      } catch {
        // Ignore invalid folders
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function resolveOrCreateBookFolder(bookId: string, titleHint?: string): Promise<string> {
  const existing = await findFolderByBookId(bookId);
  if (existing) return existing;

  const rootDir = getDefaultBooksDir();
  await fs.mkdir(rootDir, { recursive: true });
  const baseName = sanitizeSlug(titleHint || bookId);
  let candidate = path.join(rootDir, baseName);
  let suffix = 2;
  while (true) {
    try {
      await fs.access(candidate);
      candidate = path.join(rootDir, `${baseName}-${suffix}`);
      suffix += 1;
    } catch {
      break;
    }
  }
  await ensureBookSubdirs(candidate);
  return candidate;
}

async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  const tempPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tempPath, filePath);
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
  ipcMain.handle('luster:getBooksRootDir', () => getDefaultBooksDir());
  ipcMain.handle('luster:resolveBookFolder', (_event, bookId: string, titleHint?: string) =>
    resolveOrCreateBookFolder(bookId, titleHint)
  );

  ipcMain.handle('luster:listRawBooks', async () => {
    const rootDir = getDefaultBooksDir();
    await fs.mkdir(rootDir, { recursive: true });
    const entries = await fs.readdir(rootDir, { withFileTypes: true });
    const results: Array<{ folderPath: string; project: Record<string, unknown> }> = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const folderPath = path.join(rootDir, entry.name);
      const projectPath = path.join(folderPath, PROJECT_FILENAME);
      try {
        const raw = await fs.readFile(projectPath, 'utf-8');
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (parsed && typeof parsed.id === 'string' && Array.isArray(parsed.pages)) {
          results.push({ folderPath, project: parsed });
        }
      } catch {
        // Skip non-project directories
      }
    }
    return results;
  });

  ipcMain.handle('luster:loadRawBook', async (_event, bookId: string) => {
    const folderPath = await findFolderByBookId(bookId);
    if (!folderPath) return null;
    try {
      const raw = await fs.readFile(path.join(folderPath, PROJECT_FILENAME), 'utf-8');
      return { folderPath, project: JSON.parse(raw) as Record<string, unknown> };
    } catch {
      return null;
    }
  });

  ipcMain.handle(
    'luster:saveRawBook',
    async (_event, bookId: string, titleHint: string, project: Record<string, unknown>) => {
      const folderPath = await resolveOrCreateBookFolder(bookId, titleHint);
      await ensureBookSubdirs(folderPath);
      await writeJsonAtomic(path.join(folderPath, PROJECT_FILENAME), project);
      return { folderPath };
    }
  );

  ipcMain.handle('luster:deleteRawBook', async (_event, bookId: string) => {
    const folderPath = await findFolderByBookId(bookId);
    if (!folderPath) return;
    // Safety guard: only delete folders strictly inside getDefaultBooksDir()
    const rootDir = path.resolve(getDefaultBooksDir());
    const resolvedTarget = path.resolve(folderPath);
    if (resolvedTarget.startsWith(rootDir + path.sep)) {
      await fs.rm(resolvedTarget, { recursive: true, force: true });
    }
  });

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
    await ensureBookSubdirs(bookFolderPath);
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
    await ensureBookSubdirs(bookFolderPath);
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
