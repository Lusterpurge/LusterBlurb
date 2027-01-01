import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, shell } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP_NAME, APP_VERSION, IPC_API_VERSION, formatDisplayVersion } from '../shared/version';
import type { BookProject, BookSettings, PreviewQuality } from '../shared/types';
import {
  PROJECT_FILENAME,
  createBookProject,
  importCustomFontFile,
  listBookProjects,
  openBookProject,
  saveBookProject,
} from './projectStore';
import type { PhotoBatchProgress } from './photoManager';
import { BookIndex, ensureBookDirectories, isPathInsideDir } from './bookIndex';
import { SaveQueue } from './saveQueue';
import { CrashLogger } from './crashLogger';
import {
  runStartupDiagnostics,
  type StartupDiagnosticsReport,
} from './startupDiagnostics';
import { appendStartupTrace, getStartupTracePath } from './startupTrace';
import {
  confirmRendererUpdateBoot,
  downloadAndInstallRendererUpdate,
  getRendererUpdateState,
  resolveStartupRendererEntry,
  rollbackRendererUpdate,
  type ResolvedRendererEntry,
} from './rendererUpdater';
import { checkGitHubReleaseUpdate, GITHUB_RELEASES_URL } from './updater';
import type { PdfExportProgress, PdfExportProject } from './pdfExporter';

// Record that JS execution started before Electron fires 'ready' or loads native image addons.
appendStartupTrace(
  'module-load',
  `platform=${process.platform} arch=${process.arch} exec=${process.execPath}`
);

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
let bookIndex: BookIndex;
let saveQueue: SaveQueue;
let crashLogger: CrashLogger;
let latestDiagnostics: StartupDiagnosticsReport | null = null;
let activeRendererEntry: ResolvedRendererEntry | null = null;
let bootRollbackTimer: NodeJS.Timeout | null = null;
let activeImportAbort: AbortController | null = null;
let isFlushingBeforeClose = false;
let windowDirtyState: { dirty: boolean; bookId: string | null; title?: string } = {
  dirty: false,
  bookId: null,
};

function getBuiltInDistDir(): string {
  return path.join(__dirname, '../../dist');
}

function getEffectiveAppVersion(): string {
  return activeRendererEntry?.activeVersion ?? APP_VERSION;
}

function clearBootRollbackTimer(): void {
  if (bootRollbackTimer) {
    clearTimeout(bootRollbackTimer);
    bootRollbackTimer = null;
  }
}

function armBootRollbackWatch(win: BrowserWindow, timeoutMs = 12_000): void {
  clearBootRollbackTimer();
  if (!activeRendererEntry?.isHotUpdated || !activeRendererEntry.bootPending) return;
  const attemptedVersion = activeRendererEntry.activeVersion;
  bootRollbackTimer = setTimeout(() => {
    bootRollbackTimer = null;
    if (!activeRendererEntry?.bootPending || activeRendererEntry.activeVersion !== attemptedVersion) {
      return;
    }
    appendStartupTrace('renderer-update-boot-timeout-rollback', `from=${attemptedVersion}`);
    void rollbackRendererUpdate(
      app.getPath('userData'),
      getBuiltInDistDir(),
      APP_VERSION,
      IPC_API_VERSION,
      false
    ).then((fallback) => {
      activeRendererEntry = fallback;
      if (!win.isDestroyed()) {
        win.setTitle(`${APP_NAME} ${formatDisplayVersion(getEffectiveAppVersion(), false)}`);
        void win.loadFile(fallback.entryHtmlPath);
      }
    });
  }, timeoutMs);
}

function getDefaultBooksDir(): string {
  return path.join(app.getPath('documents'), 'PhotoBooks');
}

function getContentTypeForExt(filePath: string): string {
  switch (path.extname(filePath).toLowerCase()) {
    case '.webp':
      return 'image/webp';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.gif':
      return 'image/gif';
    case '.avif':
      return 'image/avif';
    case '.svg':
      return 'image/svg+xml';
    case '.tif':
    case '.tiff':
      return 'image/tiff';
    case '.ttf':
      return 'font/ttf';
    case '.otf':
      return 'font/otf';
    case '.woff':
      return 'font/woff';
    case '.woff2':
      return 'font/woff2';
    default:
      return 'application/octet-stream';
  }
}

function registerMediaProtocol(): void {
  protocol.handle('luster-media', async (request) => {
    try {
      const url = new URL(request.url);
      const bookPath = url.searchParams.get('book');
      const relFile = url.searchParams.get('file');
      if (!bookPath || !relFile) {
        return new Response('Missing book or file parameter', { status: 400 });
      }

      const resolvedBook = path.resolve(bookPath);
      const resolvedFile = path.resolve(resolvedBook, relFile);

      // Cross-platform path-traversal guard (handles Windows drive-letter casing cleanly)
      if (!isPathInsideDir(resolvedBook, resolvedFile)) {
        return new Response('Forbidden path', { status: 403 });
      }

      try {
        await fs.access(resolvedFile);
      } catch {
        return new Response('Media file not found', { status: 404 });
      }

      const upstream = await net.fetch(pathToFileURL(resolvedFile).toString());
      const headers = new Headers(upstream.headers);
      headers.set('Content-Type', getContentTypeForExt(resolvedFile));
      // Quarantined files use unique IDs; immutable caching avoids redundant disk I/O across 200+ pages
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');

      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers,
      });
    } catch {
      return new Response('Invalid media request', { status: 400 });
    }
  });
}

function emitBatchProgress(progress: PhotoBatchProgress): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('luster:photoBatchProgress', progress);
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('luster:getAppVersion', () => getEffectiveAppVersion());
  ipcMain.handle('luster:getBooksRootDir', () => getDefaultBooksDir());
  ipcMain.handle('luster:resolveBookFolder', (_event, bookId: string, titleHint?: string) =>
    bookIndex.resolveOrCreateFolder(bookId, titleHint)
  );

  // Fast O(1)-per-book summary listing reading only tiny ~500B summary.json files
  ipcMain.handle('luster:listBookSummaries', () => bookIndex.listSummaries());

  ipcMain.handle('luster:listRawBooks', async () => {
    const summaries = await bookIndex.listSummaries();
    const results: Array<{ folderPath: string; project: Record<string, unknown> }> = [];
    for (const summary of summaries) {
      try {
        const raw = await fs.readFile(path.join(summary.folderPath, PROJECT_FILENAME), 'utf-8');
        results.push({
          folderPath: summary.folderPath,
          project: JSON.parse(raw) as Record<string, unknown>,
        });
      } catch {
        // Skip broken directory; loadBookSafe recovers on explicit open
      }
    }
    return results;
  });

  ipcMain.handle('luster:loadRawBook', (_event, bookId: string) =>
    saveQueue.loadBookSafe(bookId)
  );

  ipcMain.handle(
    'luster:saveRawBook',
    (
      _event,
      bookId: string,
      titleHint: string,
      project: Record<string, unknown>,
      forceBackup = true
    ) => saveQueue.enqueueSave(bookId, titleHint, project, forceBackup)
  );

  ipcMain.handle(
    'luster:manualSaveBook',
    (_event, bookId: string, titleHint: string, project: Record<string, unknown>) =>
      saveQueue.manualSave(bookId, titleHint, project)
  );

  ipcMain.handle(
    'luster:writeTempAutosave',
    (_event, bookId: string, titleHint: string, project: Record<string, unknown>) =>
      saveQueue.writeTempAutosave(bookId, titleHint, project)
  );

  ipcMain.handle('luster:clearTempAutosave', (_event, bookId: string) =>
    saveQueue.clearTempAutosave(bookId)
  );

  ipcMain.handle('luster:recoverAutosave', (_event, bookId: string) =>
    saveQueue.recoverAutosave(bookId)
  );

  ipcMain.handle('luster:relinkPhotoLibraryDialog', async (_event, bookId: string) => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Locate Photo Library Folder for This Book',
      defaultPath: getDefaultBooksDir(),
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return saveQueue.relinkPhotoLibrary(bookId, result.filePaths[0]);
  });

  ipcMain.on(
    'luster:setWindowDirtyState',
    (_event, payload: { dirty: boolean; bookId: string | null; title?: string }) => {
      windowDirtyState = payload;
      if (mainWindow && !mainWindow.isDestroyed()) {
        const titleSuffix = payload.title ? ` — ${payload.title}` : '';
        mainWindow.setTitle(
          `${APP_NAME} ${formatDisplayVersion(getEffectiveAppVersion(), false)}${titleSuffix}${payload.dirty ? ' *' : ''}`
        );
      }
    }
  );

  ipcMain.handle('luster:deleteRawBook', async (_event, bookId: string) => {
    await saveQueue.flushAll();
    const folderPath = await bookIndex.getFolderForBook(bookId);
    if (!folderPath) return;
    // Safety guard: only delete folders strictly inside getDefaultBooksDir()
    const rootDir = path.resolve(getDefaultBooksDir());
    const resolvedTarget = path.resolve(folderPath);
    if (isPathInsideDir(rootDir, resolvedTarget)) {
      await fs.rm(resolvedTarget, { recursive: true, force: true });
      bookIndex.unregisterBook(bookId);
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
      title: 'Open BookSmith Book Folder',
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

  ipcMain.handle(
    'luster:importPhotosFromFolder',
    async (
      _event,
      bookFolderPath: string,
      previewQuality: PreviewQuality = 'balanced',
      recursive = false
    ) => {
      if (!mainWindow) return [];
      const result = await dialog.showOpenDialog(mainWindow, {
        title: recursive
          ? 'Select Folder of Photos (Including Subfolders)'
          : 'Select Folder of Photos to Import',
        properties: ['openDirectory'],
      });
      if (result.canceled || result.filePaths.length === 0) return [];
      await ensureBookDirectories(bookFolderPath);

      activeImportAbort?.abort();
      activeImportAbort = new AbortController();
      try {
        const { importPhotosFromDirectory } = await import('./photoManager');
        return await importPhotosFromDirectory(bookFolderPath, result.filePaths[0], recursive, {
          previewQuality,
          signal: activeImportAbort.signal,
          onProgress: emitBatchProgress,
        });
      } finally {
        activeImportAbort = null;
      }
    }
  );

  ipcMain.handle(
    'luster:importPhotoPaths',
    async (
      _event,
      bookFolderPath: string,
      droppedPaths: string[],
      previewQuality: PreviewQuality = 'balanced',
      recursive = true
    ) => {
      await ensureBookDirectories(bookFolderPath);
      activeImportAbort?.abort();
      activeImportAbort = new AbortController();
      try {
        const { importMixedPhotoPaths } = await import('./photoManager');
        return await importMixedPhotoPaths(bookFolderPath, droppedPaths, recursive, {
          previewQuality,
          signal: activeImportAbort.signal,
          onProgress: emitBatchProgress,
        });
      } finally {
        activeImportAbort = null;
      }
    }
  );

  ipcMain.handle(
    'luster:importPhotosFromFiles',
    async (_event, bookFolderPath: string, previewQuality: PreviewQuality = 'balanced') => {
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
      await ensureBookDirectories(bookFolderPath);

      activeImportAbort?.abort();
      activeImportAbort = new AbortController();
      try {
        const { importPhotoFiles } = await import('./photoManager');
        return await importPhotoFiles(bookFolderPath, result.filePaths, {
          previewQuality,
          signal: activeImportAbort.signal,
          onProgress: emitBatchProgress,
        });
      } finally {
        activeImportAbort = null;
      }
    }
  );

  ipcMain.handle('luster:cancelPhotoBatch', () => {
    activeImportAbort?.abort();
  });

  ipcMain.handle(
    'luster:rebuildBookPreviews',
    async (
      _event,
      bookId: string,
      photos: Array<{ id: string; quarantinedFile: string }>,
      previewQuality: PreviewQuality
    ) => {
      const folderPath = await bookIndex.getFolderForBook(bookId);
      if (!folderPath) {
        return { folderPath: '', rebuilt: {}, failed: 0, cancelled: false };
      }

      activeImportAbort?.abort();
      activeImportAbort = new AbortController();
      try {
        const { rebuildBookPreviews } = await import('./photoManager');
        const result = await rebuildBookPreviews(folderPath, photos, {
          previewQuality,
          signal: activeImportAbort.signal,
          onProgress: emitBatchProgress,
        });
        return {
          folderPath,
          rebuilt: Object.fromEntries(result.rebuilt.entries()),
          failed: result.failed,
          cancelled: result.cancelled,
        };
      } finally {
        activeImportAbort = null;
      }
    }
  );

  ipcMain.handle('luster:listBackups', (_event, bookId: string) =>
    saveQueue.listBackups(bookId)
  );

  ipcMain.handle('luster:restoreBackup', (_event, bookId: string, backupFilename: string) =>
    saveQueue.restoreBackup(bookId, backupFilename)
  );

  ipcMain.handle('luster:listVersions', (_event, bookId: string) =>
    saveQueue.listVersions(bookId)
  );

  ipcMain.handle(
    'luster:publishEdition',
    (_event, bookId: string, notes: string, project: Record<string, unknown>) =>
      saveQueue.publishEdition(bookId, notes, project)
  );

  ipcMain.handle(
    'luster:createAlternateVersion',
    (
      _event,
      bookId: string,
      label: string,
      description: string,
      project: Record<string, unknown>
    ) => saveQueue.createAlternateVersion(bookId, label, description, project)
  );

  ipcMain.handle(
    'luster:renameVersion',
    (_event, bookId: string, filename: string, label: string, description?: string) =>
      saveQueue.renameVersion(bookId, filename, label, description)
  );

  ipcMain.handle('luster:deleteVersion', (_event, bookId: string, filename: string) =>
    saveQueue.deleteVersion(bookId, filename)
  );

  ipcMain.handle('luster:inspectVersion', (_event, bookId: string, filename: string) =>
    saveQueue.inspectVersion(bookId, filename)
  );

  ipcMain.handle('luster:restoreVersion', (_event, bookId: string, filename: string) =>
    saveQueue.restoreVersion(bookId, filename, true)
  );

  ipcMain.handle('luster:promoteRecoveryToMain', (_event, bookId: string) =>
    saveQueue.promoteRecoveryToMain(bookId)
  );

  ipcMain.handle('luster:estimateBookDiskSize', (_event, bookId: string) =>
    saveQueue.estimateBookDiskSize(bookId)
  );

  ipcMain.handle(
    'luster:forkVersionToNewBook',
    (_event, bookId: string, filename: string, newTitle: string) =>
      saveQueue.forkVersionToNewBook(bookId, filename, newTitle)
  );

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

  ipcMain.handle(
    'luster:exportBlurbPdfs',
    async (_event, bookIdOrFolder: string, project: PdfExportProject) => {
      const folderPath = path.isAbsolute(bookIdOrFolder)
        ? bookIdOrFolder
        : await bookIndex.getFolderForBook(project.id);
      if (!folderPath) {
        throw new Error(`Could not locate book folder on disk for "${project.title}". Please save the book first.`);
      }
      const onProgress = (progress: PdfExportProgress) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('luster:pdfExportProgress', progress);
        }
      };
      const { exportBlurbPdfs } = await import('./pdfExporter');
      return exportBlurbPdfs(folderPath, project, { onProgress });
    }
  );

  ipcMain.handle('luster:revealInFolder', (_event, targetPath: string) => {
    if (targetPath && path.isAbsolute(targetPath)) {
      shell.showItemInFolder(targetPath);
      return true;
    }
    return false;
  });

  ipcMain.handle('luster:checkForUpdates', () =>
    checkGitHubReleaseUpdate(getEffectiveAppVersion(), {
      shellVersion: APP_VERSION,
      ipcApiVersion: IPC_API_VERSION,
      builtInDistDir: getBuiltInDistDir(),
    })
  );

  ipcMain.handle('luster:getRendererUpdateState', () =>
    getRendererUpdateState(app.getPath('userData'), APP_VERSION, IPC_API_VERSION)
  );

  ipcMain.handle(
    'luster:installRendererUpdate',
    async (_event, manifestUrl: string, bundleUrl: string, reloadAfter = true) => {
      const result = await downloadAndInstallRendererUpdate({
        userDataDir: app.getPath('userData'),
        builtInDistDir: getBuiltInDistDir(),
        shellVersion: APP_VERSION,
        ipcApiVersion: IPC_API_VERSION,
        manifestUrl,
        bundleUrl,
      });
      if (result.ok) {
        activeRendererEntry = await resolveStartupRendererEntry({
          userDataDir: app.getPath('userData'),
          builtInDistDir: getBuiltInDistDir(),
          shellVersion: APP_VERSION,
          ipcApiVersion: IPC_API_VERSION,
        });
        appendStartupTrace('renderer-update-installed', `version=${result.version ?? 'unknown'}`);
        if (reloadAfter && mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setTitle(
            `${APP_NAME} ${formatDisplayVersion(getEffectiveAppVersion(), false)}`
          );
          armBootRollbackWatch(mainWindow);
          await mainWindow.loadFile(activeRendererEntry.entryHtmlPath);
        }
      }
      return result;
    }
  );

  ipcMain.handle('luster:confirmRendererUpdateBoot', async () => {
    clearBootRollbackTimer();
    const cleared = await confirmRendererUpdateBoot(app.getPath('userData'));
    if (cleared && activeRendererEntry) {
      activeRendererEntry = { ...activeRendererEntry, bootPending: false };
      appendStartupTrace('renderer-update-boot-confirmed', `version=${activeRendererEntry.activeVersion}`);
    }
    return cleared;
  });

  ipcMain.handle('luster:rollbackRendererUpdate', async (_event, forceBuiltIn = true) => {
    clearBootRollbackTimer();
    activeRendererEntry = await rollbackRendererUpdate(
      app.getPath('userData'),
      getBuiltInDistDir(),
      APP_VERSION,
      IPC_API_VERSION,
      forceBuiltIn
    );
    appendStartupTrace('renderer-update-rollback', `active=${activeRendererEntry.activeVersion}`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitle(
        `${APP_NAME} ${formatDisplayVersion(getEffectiveAppVersion(), false)}`
      );
      await mainWindow.loadFile(activeRendererEntry.entryHtmlPath);
    }
    return getRendererUpdateState(app.getPath('userData'), APP_VERSION, IPC_API_VERSION);
  });

  ipcMain.handle('luster:openExternalUrl', async (_event, rawUrl: string) => {
    try {
      const parsed = new URL(rawUrl);
      if (
        parsed.protocol === 'https:' &&
        (parsed.hostname === 'github.com' ||
          parsed.hostname === 'www.blurb.com' ||
          parsed.hostname === 'blurb.com')
      ) {
        await shell.openExternal(parsed.toString());
        return true;
      }
    } catch {
      // Fall through
    }
    return false;
  });

  ipcMain.handle('luster:logRendererError', (_event, message: string, stack?: string) => {
    crashLogger.writeLog('renderer-error', new Error(stack ? `${message}\n${stack}` : message));
  });

  ipcMain.handle('luster:getStartupDiagnostics', async (_event, refresh = false) => {
    if (!refresh && latestDiagnostics) return latestDiagnostics;
    latestDiagnostics = await runStartupDiagnostics({
      isPackaged: app.isPackaged,
      appPath: app.getAppPath(),
      execPath: process.execPath,
      booksDir: getDefaultBooksDir(),
      userDataDir: app.getPath('userData'),
      traceLogPath: getStartupTracePath(),
    });
    return latestDiagnostics;
  });

  ipcMain.handle('luster:openLogsFolder', async () => {
    const logsDir = path.join(app.getPath('userData'), 'logs');
    await fs.mkdir(logsDir, { recursive: true });
    await shell.openPath(logsDir);
    return logsDir;
  });
}

function requestRendererFlush(win: BrowserWindow, timeoutMs = 2500): Promise<void> {
  return new Promise((resolve) => {
    if (win.isDestroyed()) {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      ipcMain.removeListener('luster:flushComplete', finish);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    ipcMain.once('luster:flushComplete', finish);
    win.webContents.send('luster:requestFlushBeforeClose');
  });
}

function buildAppMenu(): void {
  const sendOpenAbout = () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('luster:openAboutModal');
    }
  };
  const sendSaveBook = () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('luster:menuSaveBook');
    }
  };

  const isMac = process.platform === 'darwin';
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: APP_NAME,
            submenu: [
              { label: `About ${APP_NAME}…`, click: sendOpenAbout },
              { label: 'Check for Updates…', click: sendOpenAbout },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Save Book',
          accelerator: 'CmdOrCtrl+S',
          click: sendSaveBook,
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [
        { label: `About ${APP_NAME} & Version Info…`, click: sendOpenAbout },
        { label: 'Check for Updates…', click: sendOpenAbout },
        { type: 'separator' },
        {
          label: 'GitHub Releases',
          click: () => void shell.openExternal(GITHUB_RELEASES_URL),
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function requestRendererSaveForClose(win: BrowserWindow, timeoutMs = 4000): Promise<void> {
  return new Promise((resolve) => {
    if (win.isDestroyed()) {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      ipcMain.removeListener('luster:saveForCloseComplete', finish);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    ipcMain.once('luster:saveForCloseComplete', finish);
    win.webContents.send('luster:requestSaveForClose');
  });
}

function getAppIconPath(): string {
  const candidate = path.join(__dirname, '../../assets/icon.png');
  if (candidate.includes('app.asar') && !candidate.includes('app.asar.unpacked')) {
    return candidate.replace('app.asar', 'app.asar.unpacked');
  }
  return candidate;
}

function createWindow(): void {
  const iconPath = getAppIconPath();
  if (process.platform === 'darwin' && !app.isPackaged) {
    try {
      app.dock?.setIcon(iconPath);
    } catch {
      // Ignore dev dock icon errors
    }
  }
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    ...(process.platform !== 'darwin' ? { icon: iconPath } : {}),
    title: `${APP_NAME} ${formatDisplayVersion(getEffectiveAppVersion(), false)}`,
    backgroundColor: '#f5f5f4',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  // Native OS / Chromium spellcheck right-click context menu
  mainWindow.webContents.on('context-menu', (_event, params) => {
    if (!params.misspelledWord && !params.isEditable) return;
    const items: Electron.MenuItemConstructorOptions[] = [];
    if (params.misspelledWord) {
      if (params.dictionarySuggestions.length > 0) {
        for (const suggestion of params.dictionarySuggestions.slice(0, 6)) {
          items.push({
            label: suggestion,
            click: () => mainWindow?.webContents.replaceMisspelling(suggestion),
          });
        }
      } else {
        items.push({ label: 'No spelling suggestions', enabled: false });
      }
      items.push({ type: 'separator' });
      items.push({
        label: `Add "${params.misspelledWord}" to Dictionary`,
        click: () =>
          mainWindow?.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
      });
      items.push({ type: 'separator' });
    }
    if (params.isEditable) {
      items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' });
    }
    if (items.length > 0) {
      Menu.buildFromTemplate(items).popup();
    }
  });

  mainWindow.webContents.once('did-finish-load', () => {
    appendStartupTrace('window-did-finish-load');
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    appendStartupTrace('window-did-fail-load', `code=${errorCode} desc=${errorDescription}`);
    if (activeRendererEntry?.isHotUpdated && activeRendererEntry.bootPending && mainWindow && !mainWindow.isDestroyed()) {
      const win = mainWindow;
      const failedVer = activeRendererEntry.activeVersion;
      clearBootRollbackTimer();
      appendStartupTrace('renderer-update-fail-load-rollback', `from=${failedVer}`);
      void rollbackRendererUpdate(
        app.getPath('userData'),
        getBuiltInDistDir(),
        APP_VERSION,
        IPC_API_VERSION,
        false
      ).then((fallback) => {
        activeRendererEntry = fallback;
        if (!win.isDestroyed()) {
          win.setTitle(`${APP_NAME} ${formatDisplayVersion(getEffectiveAppVersion(), false)}`);
          void win.loadFile(fallback.entryHtmlPath);
        }
      });
    }
  });

  if (process.env.VITE_DEV_SERVER_URL || !app.isPackaged) {
    const url = process.env.VITE_DEV_SERVER_URL ?? 'http://localhost:5173';
    mainWindow.loadURL(url);
  } else {
    armBootRollbackWatch(mainWindow);
    const entryPath = activeRendererEntry?.entryHtmlPath ?? path.join(getBuiltInDistDir(), 'index.html');
    mainWindow.loadFile(entryPath);
  }

  // Warn on unsaved changes before closing window; Don't Save clears temp autosave cleanly
  mainWindow.on('close', (e) => {
    if (isFlushingBeforeClose || !mainWindow) return;
    if (!windowDirtyState.dirty) {
      activeImportAbort?.abort();
      return;
    }

    e.preventDefault();
    const win = mainWindow;
    const bookLabel = windowDirtyState.title ? `"${windowDirtyState.title}"` : 'your book';

    void (async () => {
      const choice = await dialog.showMessageBox(win, {
        type: 'warning',
        title: `Unsaved Changes — ${APP_NAME}`,
        message: `Do you want to save your changes to ${bookLabel} before closing?`,
        detail: 'Temporary autosaves are only for crash recovery and will be discarded if you choose Don\u2019t Save.',
        buttons: ['Save', "Don't Save", 'Cancel'],
        defaultId: 0,
        cancelId: 2,
      });

      if (choice.response === 2) {
        return; // Cancel close
      }

      isFlushingBeforeClose = true;
      try {
        activeImportAbort?.abort();
        if (choice.response === 0) {
          await requestRendererSaveForClose(win);
          await saveQueue.flushAll();
        } else if (windowDirtyState.bookId) {
          // Don't Save -> cleanly remove temp autosave so next launch opens last manual save
          await saveQueue.clearTempAutosave(windowDirtyState.bookId);
        }
      } catch (err) {
        crashLogger.writeLog('close-flush-error', err);
      } finally {
        if (!win.isDestroyed()) {
          win.destroy();
        }
        isFlushingBeforeClose = false;
      }
    })();
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    const logPath = crashLogger.writeLog('render-process-gone', details.reason, {
      exitCode: details.exitCode,
    });
    if (details.reason === 'clean-exit') return;
    void dialog
      .showMessageBox({
        type: 'error',
        title: `${APP_NAME} — Workspace Interrupted`,
        message: 'The editor process stopped unexpectedly. Your recent edits and rolling backups are safely preserved on disk.',
        detail: logPath ? `Diagnostic log saved to:\n${logPath}` : undefined,
        buttons: ['Reload Workspace', 'Quit'],
        defaultId: 0,
      })
      .then(({ response }) => {
        if (response === 0 && mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.reload();
        } else {
          app.quit();
        }
      });
  });

  mainWindow.on('unresponsive', () => {
    crashLogger.writeLog('window-unresponsive', 'Renderer window became unresponsive');
  });

  mainWindow.on('closed', () => {
    clearBootRollbackTimer();
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.lustersoft.lusterblurb');
  }
  appendStartupTrace('app-ready', `userData=${app.getPath('userData')} packaged=${app.isPackaged}`);
  crashLogger = new CrashLogger(app.getPath('userData'));
  bookIndex = new BookIndex(getDefaultBooksDir());
  saveQueue = new SaveQueue(bookIndex, {
    backupIntervalMs: 5 * 60 * 1000,
    maxBackups: 10,
  });

  process.on('uncaughtException', (err) => {
    appendStartupTrace('uncaught-exception', err instanceof Error ? err.message : String(err));
    crashLogger.writeLog('uncaught-exception', err);
    console.error('[BookSmith] Uncaught exception:', err);
  });

  process.on('unhandledRejection', (reason) => {
    appendStartupTrace('unhandled-rejection', reason instanceof Error ? reason.message : String(reason));
    crashLogger.writeLog('unhandled-rejection', reason);
    console.error('[BookSmith] Unhandled rejection:', reason);
  });

  if (app.isPackaged) {
    try {
      activeRendererEntry = await resolveStartupRendererEntry({
        userDataDir: app.getPath('userData'),
        builtInDistDir: getBuiltInDistDir(),
        shellVersion: APP_VERSION,
        ipcApiVersion: IPC_API_VERSION,
      });
      if (activeRendererEntry.rolledBackFrom) {
        appendStartupTrace(
          'renderer-update-startup-rollback',
          `from=${activeRendererEntry.rolledBackFrom} to=${activeRendererEntry.activeVersion}`
        );
      } else if (activeRendererEntry.isHotUpdated) {
        appendStartupTrace(
          'renderer-update-active',
          `version=${activeRendererEntry.activeVersion} bootPending=${activeRendererEntry.bootPending}`
        );
      } else if (activeRendererEntry.clearedReason) {
        appendStartupTrace('renderer-update-cleared', `reason=${activeRendererEntry.clearedReason}`);
      }
    } catch (err) {
      appendStartupTrace('renderer-update-resolve-error', err instanceof Error ? err.message : String(err));
      activeRendererEntry = null;
    }
  }

  registerMediaProtocol();
  registerIpcHandlers();
  buildAppMenu();
  createWindow();
  appendStartupTrace('window-created');

  void bookIndex.hydrate().catch((err) => {
    crashLogger.writeLog('book-index-hydrate', err);
    console.error('[BookSmith] BookIndex hydrate failed:', err);
  });

  void runStartupDiagnostics({
    isPackaged: app.isPackaged,
    appPath: app.getAppPath(),
    execPath: process.execPath,
    booksDir: getDefaultBooksDir(),
    userDataDir: app.getPath('userData'),
    traceLogPath: getStartupTracePath(),
  })
    .then((report) => {
      latestDiagnostics = report;
      appendStartupTrace('diagnostics-complete', `status=${report.overallStatus} log=${report.logFilePath ?? 'none'}`);
      if (report.overallStatus !== 'ok') {
        console.warn('[BookSmith] Startup diagnostics warnings/errors:', report.logFilePath);
      }
    })
    .catch((err) => {
      appendStartupTrace('diagnostics-error', err instanceof Error ? err.message : String(err));
      crashLogger.writeLog('startup-diagnostics', err);
    });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', (e) => {
  if (isFlushingBeforeClose) return;
  activeImportAbort?.abort();
  e.preventDefault();
  isFlushingBeforeClose = true;
  void saveQueue
    .flushAll()
    .catch((err) => crashLogger.writeLog('before-quit-flush', err))
    .finally(() => {
      app.exit(0);
    });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
