import { useEffect, useState } from 'react';
import type { BlurbFormatId, BookSummary, CoverType, PaperType, ThemeId } from '../uiTypes';

/**
 * Temporary Developer Mode & UI Testing Utilities.
 * Remove or disable all DEV-flagged controls before public v1.0.0 release.
 *
 * Toggle Developer Mode via:
 *  - Keyboard shortcut: Alt + Shift + D (when not typing in a text field)
 *  - Clicking the version badge 5 times in About BookSmith
 *  - URL query parameter: ?dev=1
 */

const DEV_MODE_STORAGE_KEY = 'booksmith:devMode';

export const DEV_MOCK_BOOK_PREFIX = 'dev-mock-book-';

export const DEV_BOOK_COUNT_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7, 10, 15, 20] as const;

type Listener = () => void;
const listeners = new Set<Listener>();

function readInitialDevMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('dev') === '1') {
      window.localStorage.setItem(DEV_MODE_STORAGE_KEY, '1');
      return true;
    }
    if (params.get('dev') === '0') {
      window.localStorage.removeItem(DEV_MODE_STORAGE_KEY);
      return false;
    }
    return window.localStorage.getItem(DEV_MODE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

let devModeState: boolean = readInitialDevMode();
let shortcutAttached = false;

function notifyListeners(): void {
  listeners.forEach((fn) => fn());
}

export function getDevMode(): boolean {
  return devModeState;
}

export function setDevMode(enabled: boolean): void {
  if (devModeState === enabled) return;
  devModeState = enabled;
  try {
    if (typeof window !== 'undefined') {
      if (enabled) {
        window.localStorage.setItem(DEV_MODE_STORAGE_KEY, '1');
      } else {
        window.localStorage.removeItem(DEV_MODE_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
  notifyListeners();
}

export function toggleDevMode(): boolean {
  const next = !devModeState;
  setDevMode(next);
  return next;
}

function ensureGlobalShortcut(): void {
  if (shortcutAttached || typeof window === 'undefined') return;
  shortcutAttached = true;
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || e.code !== 'KeyD') return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    e.preventDefault();
    toggleDevMode();
  });
}

export function useDevMode(): [boolean, (enabled: boolean) => void, () => void] {
  const [enabled, setEnabled] = useState<boolean>(() => getDevMode());

  useEffect(() => {
    ensureGlobalShortcut();
    const sync = () => setEnabled(getDevMode());
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  return [enabled, setDevMode, toggleDevMode];
}

export function isDevMockBookId(id: string): boolean {
  return id.startsWith(DEV_MOCK_BOOK_PREFIX);
}

interface MockBookTemplate {
  title: string;
  subtitle: string;
  author: string;
  formatId: BlurbFormatId;
  coverType: CoverType;
  paperType: PaperType;
  themeId: ThemeId;
  pageCount: number;
  photoCount: number;
  latestEditionNumber?: number;
}

const MOCK_BOOK_TEMPLATES: MockBookTemplate[] = [
  {
    title: 'Kyoto in Rain',
    subtitle: 'Lanterns & Quiet Alleys',
    author: 'Test Author',
    formatId: '12x12',
    coverType: 'layflat-imagewrap',
    paperType: 'layflat-matte',
    themeId: 'midnight-studio',
    pageCount: 44,
    photoCount: 68,
    latestEditionNumber: 1,
  },
  {
    title: 'High Sierra Trail',
    subtitle: 'Seven Days Above Timberline',
    author: 'Test Author',
    formatId: '13x11',
    coverType: 'hardcover-dust-jacket',
    paperType: 'proline-pearl',
    themeId: 'travel-journal',
    pageCount: 62,
    photoCount: 94,
  },
  {
    title: 'Nordic Winter',
    subtitle: 'Light at Sixty Degrees North',
    author: 'Test Author',
    formatId: '7x7',
    coverType: 'hardcover-imagewrap',
    paperType: 'proline-uncoated',
    themeId: 'nordic-minimal',
    pageCount: 28,
    photoCount: 34,
  },
  {
    title: 'Sunday Market',
    subtitle: 'Seasonal Notes from Provence',
    author: 'Test Author',
    formatId: '8x10',
    coverType: 'softcover',
    paperType: 'standard-matte',
    themeId: 'warm-heirloom',
    pageCount: 36,
    photoCount: 51,
  },
  {
    title: 'Small Studies',
    subtitle: 'Pocket Film Photographs',
    author: 'Test Author',
    formatId: '5x5',
    coverType: 'softcover',
    paperType: 'standard-matte',
    themeId: 'modern-gallery',
    pageCount: 24,
    photoCount: 22,
  },
  {
    title: 'Amalfi Postcards',
    subtitle: 'Salt, Stone & Lemon Groves',
    author: 'Test Author',
    formatId: '10x8',
    coverType: 'hardcover-dust-jacket',
    paperType: 'proline-pearl',
    themeId: 'travel-journal',
    pageCount: 50,
    photoCount: 77,
    latestEditionNumber: 2,
  },
];

/**
 * Pure helper returning a simulated bookshelf list of `overrideCount` books
 * without mutating real persisted projects.
 */
export function buildDevBooksList(
  actualBooks: BookSummary[],
  overrideCount: number | null,
): BookSummary[] {
  if (overrideCount === null) return actualBooks;
  const target = Math.max(0, Math.floor(overrideCount));
  if (target === 0) return [];
  if (target <= actualBooks.length) {
    return actualBooks.slice(0, target);
  }

  const result: BookSummary[] = [...actualBooks];
  const baseTimestamp = Date.UTC(2026, 11, 1, 12, 0, 0);
  const realThumbnails = actualBooks
    .map((b) => b.coverThumbnailSrc)
    .filter((src): src is string => Boolean(src));

  let mockIndex = 0;
  while (result.length < target) {
    const tpl = MOCK_BOOK_TEMPLATES[mockIndex % MOCK_BOOK_TEMPLATES.length];
    const cycle = Math.floor(mockIndex / MOCK_BOOK_TEMPLATES.length);
    const suffix = cycle > 0 ? ` #${cycle + 1}` : '';
    const updatedAt = new Date(baseTimestamp - mockIndex * 86_400_000 * 5).toISOString();
    const coverThumbnailSrc =
      realThumbnails.length > 0 && mockIndex % 3 === 0
        ? realThumbnails[mockIndex % realThumbnails.length]
        : null;

    result.push({
      id: `${DEV_MOCK_BOOK_PREFIX}${mockIndex + 1}`,
      title: `${tpl.title}${suffix}`,
      subtitle: tpl.subtitle,
      author: tpl.author,
      formatId: tpl.formatId,
      coverType: tpl.coverType,
      paperType: tpl.paperType,
      themeId: tpl.themeId,
      pageCount: tpl.pageCount,
      photoCount: tpl.photoCount,
      latestEditionNumber: tpl.latestEditionNumber,
      updatedAt,
      coverThumbnailSrc,
    });
    mockIndex += 1;
  }

  return result;
}
