import type { BookPage, BookProject, PreflightIssue } from '../uiTypes';
import {
  computeEffectiveDpi,
  computePhotoUsageStats,
  findSpreadIndexForPage,
  runPreflightChecks,
  SECTION_LABELS,
} from './blurbSpecs';

export interface ProofreadEntry {
  id: string;
  kind: 'cover' | 'page-text';
  label: string;
  locationLabel: string;
  coverField?: 'spineText' | 'backBlurb' | 'frontFlapText' | 'backFlapText';
  pageId?: string;
  pageNumber?: number;
  spreadIndex: number;
  elementId?: string;
  role?: string;
  content: string;
  isPlaceholder: boolean;
}

export interface UnifiedFinalizingAlert {
  id: string;
  severity: 'error' | 'warning' | 'info';
  category:
    | PreflightIssue['category']
    | 'broken-photo'
    | 'duplicate-placement'
    | 'placeholder-text';
  title: string;
  detail: string;
  spreadIndex?: number;
  pageId?: string;
  elementId?: string;
}

export interface PageInspectionSummary {
  photoCount: number;
  filledPhotoCount: number;
  emptyPhotoCount: number;
  textCount: number;
  minDpi: number | null;
  brokenCount: number;
  issueCount: number;
}

const PLACEHOLDER_PATTERNS = [
  /^click to (write|edit)/i,
  /^add a caption/i,
  /^caption here/i,
  /^lorem ipsum/i,
];

export function isPlaceholderText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed));
}

/**
 * Collects every editable text field in the book (Cover + Interior pages) in reading order
 * for the textbox-by-textbox OS/Chromium spellcheck proofreader.
 */
export function collectProofreadEntries(book: BookProject): ProofreadEntry[] {
  const entries: ProofreadEntry[] = [];
  const hasFlaps = book.coverType === 'hardcover-dust-jacket';

  entries.push({
    id: 'cover:spineText',
    kind: 'cover',
    label: 'Cover Spine Text',
    locationLabel: 'Cover · Spine',
    coverField: 'spineText',
    spreadIndex: -1,
    content: book.cover.spineText,
    isPlaceholder: isPlaceholderText(book.cover.spineText),
  });

  if (book.cover.backBlurb.trim().length > 0 || true) {
    entries.push({
      id: 'cover:backBlurb',
      kind: 'cover',
      label: 'Back Cover Blurb',
      locationLabel: 'Cover · Back',
      coverField: 'backBlurb',
      spreadIndex: -1,
      content: book.cover.backBlurb,
      isPlaceholder: isPlaceholderText(book.cover.backBlurb),
    });
  }

  if (hasFlaps) {
    entries.push({
      id: 'cover:frontFlapText',
      kind: 'cover',
      label: 'Front Jacket Flap',
      locationLabel: 'Cover · Front Flap',
      coverField: 'frontFlapText',
      spreadIndex: -1,
      content: book.cover.frontFlapText,
      isPlaceholder: isPlaceholderText(book.cover.frontFlapText),
    });
    entries.push({
      id: 'cover:backFlapText',
      kind: 'cover',
      label: 'Back Jacket Flap',
      locationLabel: 'Cover · Back Flap',
      coverField: 'backFlapText',
      spreadIndex: -1,
      content: book.cover.backFlapText,
      isPlaceholder: isPlaceholderText(book.cover.backFlapText),
    });
  }

  book.pages.forEach((page, idx) => {
    const pageNum = idx + 1;
    const spreadIdx = findSpreadIndexForPage(book.pages, page.id);
    let boxIdx = 0;
    for (const el of page.elements) {
      if (el.type !== 'text') continue;
      boxIdx += 1;
      const roleLabel = el.role
        ? el.role.charAt(0).toUpperCase() + el.role.slice(1)
        : `Text Box ${boxIdx}`;
      entries.push({
        id: `${page.id}:${el.id}`,
        kind: 'page-text',
        label: `${roleLabel} (Page ${pageNum})`,
        locationLabel: `Page ${pageNum} · ${SECTION_LABELS[page.section]}`,
        pageId: page.id,
        pageNumber: pageNum,
        spreadIndex: spreadIdx,
        elementId: el.id,
        role: el.role,
        content: el.content,
        isPlaceholder: isPlaceholderText(el.content),
      });
    }
  });

  return entries;
}

/**
 * Aggregates all preflight errors & warnings (DPI, margins, page count, empty frames,
 * broken photo links, duplicate placements, and placeholder text).
 */
export function collectUnifiedAlerts(book: BookProject): UnifiedFinalizingAlert[] {
  const alerts: UnifiedFinalizingAlert[] = runPreflightChecks(book).map((issue) => ({
    id: issue.id,
    severity: issue.severity,
    category: issue.category,
    title: issue.title,
    detail: issue.detail,
    spreadIndex: issue.spreadIndex,
    pageId: issue.pageId,
    elementId: issue.elementId,
  }));

  const photoMap = new Map(book.photos.map((p) => [p.id, p]));
  const stats = computePhotoUsageStats(book);

  // Flag broken photos placed on pages
  book.pages.forEach((page, idx) => {
    const pageNum = idx + 1;
    const spreadIdx = findSpreadIndexForPage(book.pages, page.id);
    for (const el of page.elements) {
      if (el.type === 'photo' && el.photoId) {
        const asset = photoMap.get(el.photoId);
        if (asset?.broken) {
          alerts.push({
            id: `broken:${page.id}:${el.id}`,
            severity: 'error',
            category: 'broken-photo',
            title: `Broken photo on Page ${pageNum}`,
            detail: `"${asset.filename}" is flagged as broken. Restore it in the Photo Library Manager before exporting.`,
            spreadIndex: spreadIdx,
            pageId: page.id,
            elementId: el.id,
          });
        }
        const count = stats.countByPhotoId[el.photoId] ?? 0;
        if (count > 1) {
          alerts.push({
            id: `dup-place:${page.id}:${el.id}`,
            severity: 'warning',
            category: 'duplicate-placement',
            title: `Photo placed ${count}× (Page ${pageNum})`,
            detail: `"${asset?.filename ?? 'Photo'}" appears ${count} times in this book.`,
            spreadIndex: spreadIdx,
            pageId: page.id,
            elementId: el.id,
          });
        }
      } else if (el.type === 'text' && isPlaceholderText(el.content)) {
        alerts.push({
          id: `placeholder:${page.id}:${el.id}`,
          severity: 'warning',
          category: 'placeholder-text',
          title: `Unedited placeholder text on Page ${pageNum}`,
          detail: `"${el.content.slice(0, 60)}" — review in the Spellcheck Proofreader or edit on the page.`,
          spreadIndex: spreadIdx,
          pageId: page.id,
          elementId: el.id,
        });
      }
    }
  });

  const severityOrder = { error: 0, warning: 1, info: 2 };
  return alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

export function summarizePageInspection(
  book: BookProject,
  page: BookPage,
  alerts: UnifiedFinalizingAlert[]
): PageInspectionSummary {
  const photoMap = new Map(book.photos.map((p) => [p.id, p]));
  let photoCount = 0;
  let filledPhotoCount = 0;
  let textCount = 0;
  let minDpi: number | null = null;
  let brokenCount = 0;

  for (const el of page.elements) {
    if (el.type === 'photo') {
      photoCount += 1;
      if (el.photoId) {
        filledPhotoCount += 1;
        const asset = photoMap.get(el.photoId);
        if (asset?.broken) brokenCount += 1;
        const dpi = computeEffectiveDpi(asset, el.rect, el.zoom, el.rotation);
        if (dpi.dpi > 0 && (minDpi === null || dpi.dpi < minDpi)) {
          minDpi = dpi.dpi;
        }
      }
    } else if (el.type === 'text') {
      textCount += 1;
    }
  }

  return {
    photoCount,
    filledPhotoCount,
    emptyPhotoCount: photoCount - filledPhotoCount,
    textCount,
    minDpi,
    brokenCount,
    issueCount: alerts.filter((a) => a.pageId === page.id).length,
  };
}
