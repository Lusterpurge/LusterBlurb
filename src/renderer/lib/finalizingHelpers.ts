import type { BookPage, BookProject, PreflightIssue } from '../uiTypes';
import {
  BLURB_FORMATS,
  computeEffectiveDpi,
  computePhotoUsageStats,
  COVER_TYPE_LABELS,
  findSpreadIndexForPage,
  PAPER_TYPE_SPECS,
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
    | 'placeholder-text'
    | 'copyright-mismatch';
  title: string;
  detail: string;
  spreadIndex?: number;
  pageId?: string;
  secondaryPageId?: string;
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
      if (el.type !== 'text' || !el.content.trim()) continue;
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

const EDITION_WORD_MAP: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
};

function parseMentionedEdition(text: string): { edition: number; matched: string } | null {
  const wordMatch = /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+edition\b/i.exec(
    text
  );
  if (wordMatch) {
    return { edition: EDITION_WORD_MAP[wordMatch[1].toLowerCase()], matched: wordMatch[0] };
  }
  const ordinalMatch = /\b(\d+)(?:st|nd|rd|th)\s+edition\b/i.exec(text);
  if (ordinalMatch) {
    const n = Number(ordinalMatch[1]);
    if (n >= 1) return { edition: n, matched: ordinalMatch[0] };
  }
  const numMatch = /\b(?:edition|ed\.)\s*#?\s*(\d+)\b/i.exec(text);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= 1) return { edition: n, matched: numMatch[0] };
  }
  return null;
}

const PAPER_MATCHERS: Array<{ id: BookProject['paperType']; regex: RegExp; label: string }> = [
  { id: 'standard-matte', regex: /\bstandard\s+(?:matte|paper)\b/i, label: 'Standard Matte' },
  { id: 'proline-uncoated', regex: /\bproline\s+uncoated\b/i, label: 'ProLine Uncoated' },
  { id: 'proline-pearl', regex: /\bproline\s+pearl\b/i, label: 'ProLine Pearl' },
  { id: 'layflat-matte', regex: /\blayflat\s+(?:matte|paper)\b/i, label: 'Layflat Matte' },
];

const COVER_MATCHERS: Array<{ id: BookProject['coverType']; regex: RegExp; label: string }> = [
  { id: 'hardcover-dust-jacket', regex: /\bdust\s+jacket\b/i, label: 'Hardcover Dust Jacket' },
  { id: 'hardcover-imagewrap', regex: /\b(?:hardcover\s+)?image\s*wrap\b/i, label: 'Hardcover ImageWrap' },
  { id: 'layflat-imagewrap', regex: /\blayflat\s+image\s*wrap\b/i, label: 'Layflat ImageWrap' },
  { id: 'softcover', regex: /\bsoft\s*cover\b/i, label: 'Softcover' },
];

const FORMAT_MATCHERS: Array<{ id: BookProject['formatId']; regex: RegExp; label: string }> = [
  { id: '5x5', regex: /\b5\s*[x×]\s*5(?:\s*(?:"|in\b|inch))?/i, label: '5×5"' },
  { id: '7x7', regex: /\b7\s*[x×]\s*7(?:\s*(?:"|in\b|inch))?/i, label: '7×7"' },
  { id: '8x10', regex: /\b8\s*[x×]\s*10(?:\s*(?:"|in\b|inch))?/i, label: '8×10"' },
  { id: '10x8', regex: /\b10\s*[x×]\s*8(?:\s*(?:"|in\b|inch))?/i, label: '10×8"' },
  { id: '12x12', regex: /\b12\s*[x×]\s*12(?:\s*(?:"|in\b|inch))?/i, label: '12×12"' },
  { id: '13x11', regex: /\b13\s*[x×]\s*11(?:\s*(?:"|in\b|inch))?/i, label: '13×11"' },
];

export interface UnifiedAlertsOptions {
  /** Target edition number being exported (defaults to `latestEditionNumber + 1`) */
  targetEditionNumber?: number;
}

/**
 * Aggregates all preflight errors & warnings (DPI, margins, page count, empty frames,
 * broken photo links, duplicate placements, placeholder text, and copyright spec mismatches).
 */
export function collectUnifiedAlerts(
  book: BookProject,
  options: UnifiedAlertsOptions = {}
): UnifiedFinalizingAlert[] {
  const spanById = new Map((book.spannedPhotos ?? []).map((s) => [s.id, s]));
  const alerts: UnifiedFinalizingAlert[] = runPreflightChecks(book).map((issue) => {
    const linkedSpan = issue.elementId ? spanById.get(issue.elementId) : undefined;
    return {
      id: issue.id,
      severity: issue.severity,
      category: issue.category,
      title: issue.title,
      detail: issue.detail,
      spreadIndex: issue.spreadIndex,
      pageId: issue.pageId,
      secondaryPageId: linkedSpan?.rightPageId,
      elementId: issue.elementId,
    };
  });

  const targetEdition = options.targetEditionNumber ?? (book.latestEditionNumber ?? 0) + 1;
  const photoMap = new Map(book.photos.map((p) => [p.id, p]));
  const stats = computePhotoUsageStats(book);

  // Flag broken photos, duplicates, placeholder text, and copyright spec mismatches
  book.pages.forEach((page, idx) => {
    const pageNum = idx + 1;
    const spreadIdx = findSpreadIndexForPage(book.pages, page.id);
    const isCopyrightPage = page.section === 'copyright';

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
      } else if (el.type === 'text') {
        if (isPlaceholderText(el.content)) {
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

        // Check copyright page text against current book edition & print specifications
        if ((isCopyrightPage || el.role === 'copyright') && el.content.trim().length > 0) {
          const text = el.content;

          const mentionedEdition = parseMentionedEdition(text);
          if (mentionedEdition && mentionedEdition.edition !== targetEdition) {
            alerts.push({
              id: `copyright-edition:${page.id}:${el.id}`,
              severity: 'warning',
              category: 'copyright-mismatch',
              title: `Copyright page lists "${mentionedEdition.matched}" (Page ${pageNum})`,
              detail: `This export is targeting Edition ${targetEdition}, but the copyright text still says "${mentionedEdition.matched}". Update the copyright page before exporting.`,
              spreadIndex: spreadIdx,
              pageId: page.id,
              elementId: el.id,
            });
          }

          for (const pm of PAPER_MATCHERS) {
            if (pm.regex.test(text) && pm.id !== book.paperType) {
              const actualPaper = PAPER_TYPE_SPECS[book.paperType]?.label ?? book.paperType;
              alerts.push({
                id: `copyright-paper:${page.id}:${el.id}:${pm.id}`,
                severity: 'warning',
                category: 'copyright-mismatch',
                title: `Copyright page paper stock mismatch (Page ${pageNum})`,
                detail: `Copyright text mentions "${pm.label}", but the book is configured for "${actualPaper}".`,
                spreadIndex: spreadIdx,
                pageId: page.id,
                elementId: el.id,
              });
            }
          }

          for (const cm of COVER_MATCHERS) {
            if (cm.regex.test(text) && cm.id !== book.coverType) {
              const actualCover = COVER_TYPE_LABELS[book.coverType]?.label ?? book.coverType;
              alerts.push({
                id: `copyright-cover:${page.id}:${el.id}:${cm.id}`,
                severity: 'warning',
                category: 'copyright-mismatch',
                title: `Copyright page cover type mismatch (Page ${pageNum})`,
                detail: `Copyright text mentions "${cm.label}", but the book is set to "${actualCover}".`,
                spreadIndex: spreadIdx,
                pageId: page.id,
                elementId: el.id,
              });
            }
          }

          for (const fm of FORMAT_MATCHERS) {
            if (fm.regex.test(text) && fm.id !== book.formatId) {
              const actualFormat = BLURB_FORMATS[book.formatId]?.label ?? book.formatId;
              alerts.push({
                id: `copyright-format:${page.id}:${el.id}:${fm.id}`,
                severity: 'warning',
                category: 'copyright-mismatch',
                title: `Copyright page book size mismatch (Page ${pageNum})`,
                detail: `Copyright text mentions ${fm.label}, but the book format is "${actualFormat}".`,
                spreadIndex: spreadIdx,
                pageId: page.id,
                elementId: el.id,
              });
            }
          }
        }
      }
    }
  });

  // Flag broken or duplicate-placed spanned photos
  for (const span of book.spannedPhotos ?? []) {
    if (!span.photoId) continue;
    const leftIdx = book.pages.findIndex((p) => p.id === span.leftPageId);
    const pageNum = leftIdx >= 0 ? leftIdx + 1 : 2;
    const spreadIdx = leftIdx >= 0 ? findSpreadIndexForPage(book.pages, span.leftPageId) : 1;
    const asset = photoMap.get(span.photoId);

    if (asset?.broken) {
      alerts.push({
        id: `broken-span:${span.id}`,
        severity: 'error',
        category: 'broken-photo',
        title: `Broken spanned photo on Pages ${pageNum}–${pageNum + 1}`,
        detail: `"${asset.filename}" is flagged as broken. Restore it in the Photo Library Manager before exporting.`,
        spreadIndex: spreadIdx,
        pageId: span.leftPageId,
        secondaryPageId: span.rightPageId,
        elementId: span.id,
      });
    }
    const count = stats.countByPhotoId[span.photoId] ?? 0;
    if (count > 1) {
      alerts.push({
        id: `dup-span:${span.id}`,
        severity: 'warning',
        category: 'duplicate-placement',
        title: `Spanned photo placed ${count}× (Pages ${pageNum}–${pageNum + 1})`,
        detail: `"${asset?.filename ?? 'Photo'}" appears ${count} times in this book.`,
        spreadIndex: spreadIdx,
        pageId: span.leftPageId,
        secondaryPageId: span.rightPageId,
        elementId: span.id,
      });
    }
  }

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

  // Include 2-page spanned photos that cover this page
  for (const span of book.spannedPhotos ?? []) {
    if (span.leftPageId !== page.id && span.rightPageId !== page.id) continue;
    photoCount += 1;
    if (span.photoId) {
      filledPhotoCount += 1;
      const asset = photoMap.get(span.photoId);
      if (asset?.broken) brokenCount += 1;
      const dpi = computeEffectiveDpi(asset, span.rect, span.zoom, span.rotation);
      if (dpi.dpi > 0 && (minDpi === null || dpi.dpi < minDpi)) {
        minDpi = dpi.dpi;
      }
    }
  }

  return {
    photoCount,
    filledPhotoCount,
    emptyPhotoCount: photoCount - filledPhotoCount,
    textCount,
    minDpi,
    brokenCount,
    issueCount: alerts.filter((a) => a.pageId === page.id || a.secondaryPageId === page.id).length,
  };
}
