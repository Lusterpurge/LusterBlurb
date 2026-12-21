import type { LusterAPI } from '@shared/types';
import { APP_VERSION } from '@shared/version';

declare global {
  interface Window {
    lusterAPI?: LusterAPI;
  }
}

/**
 * Browser-safe mock fallback so the React UI can also run cleanly in
 * Google AI Studio or a plain browser tab without Electron.
 */
const mockAPI: LusterAPI = {
  getAppVersion: async () => APP_VERSION,
  listBooks: async () => [],
  createBook: async () => {
    throw new Error('createBook is available in the Electron desktop runtime (Phase 2).');
  },
  openBook: async () => {
    throw new Error('openBook is available in the Electron desktop runtime (Phase 2).');
  },
  openBookDialog: async () => null,
  saveBook: async () => {},
  importPhotosFromFolder: async () => [],
  importPhotosFromFiles: async () => [],
  importCustomFont: async () => null,
  exportBlurbPdfs: async () => {
    throw new Error('PDF export is available in the Electron desktop runtime (Phase 5).');
  },
  checkForUpdates: async () => ({
    hasUpdate: false,
    latestVersion: APP_VERSION,
    releaseUrl: '',
  }),
};

export function getLusterAPI(): LusterAPI {
  return window.lusterAPI ?? mockAPI;
}

/**
 * Builds a secure luster-media:// URL for displaying quarantined thumbnails
 * or full-resolution photos inside the Electron renderer.
 */
export function getBookMediaUrl(bookFolderPath: string, relativeFile: string): string {
  const params = new URLSearchParams({
    book: bookFolderPath,
    file: relativeFile,
  });
  return `luster-media://local?${params.toString()}`;
}

