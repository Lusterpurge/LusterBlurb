import { useSyncExternalStore } from 'react';

export type ReviewSubBarAlignMode = 'standard' | 'active-under-review';
export type TextBoxEditMode = 'single-click' | 'two-click';
export type CoverStudioEditMode = 'overlay' | 'convert';

export interface DevLayoutPrefs {
  reviewSubBarAlign: ReviewSubBarAlignMode;
  textBoxEditMode: TextBoxEditMode;
  coverStudioEditMode: CoverStudioEditMode;
}

const STORAGE_KEY = 'booksmith.devLayoutPrefs.v3';

const DEFAULT_PREFS: DevLayoutPrefs = {
  reviewSubBarAlign: 'standard',
  textBoxEditMode: 'single-click',
  coverStudioEditMode: 'overlay',
};

function readInitialPrefs(): DevLayoutPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<DevLayoutPrefs>;
    const reviewSubBarAlign: ReviewSubBarAlignMode =
      parsed.reviewSubBarAlign === 'standard' ||
      parsed.reviewSubBarAlign === 'active-under-review'
        ? parsed.reviewSubBarAlign
        : DEFAULT_PREFS.reviewSubBarAlign;
    const textBoxEditMode: TextBoxEditMode =
      parsed.textBoxEditMode === 'single-click' ||
      parsed.textBoxEditMode === 'two-click'
        ? parsed.textBoxEditMode
        : DEFAULT_PREFS.textBoxEditMode;
    const coverStudioEditMode: CoverStudioEditMode =
      parsed.coverStudioEditMode === 'overlay' ||
      parsed.coverStudioEditMode === 'convert'
        ? parsed.coverStudioEditMode
        : DEFAULT_PREFS.coverStudioEditMode;
    return {
      reviewSubBarAlign,
      textBoxEditMode,
      coverStudioEditMode,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

let currentPrefs: DevLayoutPrefs = readInitialPrefs();
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((l) => l());
}

export function getDevLayoutPrefs(): DevLayoutPrefs {
  return currentPrefs;
}

export function updateDevLayoutPrefs(patch: Partial<DevLayoutPrefs>): void {
  currentPrefs = { ...currentPrefs, ...patch };
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(currentPrefs));
  } catch {
    // ignore storage quota errors
  }
  emit();
}

export function resetDevLayoutPrefs(): void {
  updateDevLayoutPrefs(DEFAULT_PREFS);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useDevLayoutPrefs(): [DevLayoutPrefs, (patch: Partial<DevLayoutPrefs>) => void] {
  const prefs = useSyncExternalStore(subscribe, getDevLayoutPrefs, () => DEFAULT_PREFS);
  return [prefs, updateDevLayoutPrefs];
}
