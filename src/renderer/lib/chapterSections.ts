import type { ApplyScope, BookPage } from '../uiTypes';
import { buildSpreads, SECTION_LABELS } from './blurbSpecs';

export const SINGLE_PAGE_SECTIONS = new Set<BookPage['section']>([
  'title-page',
  'copyright',
  'dedication',
  'foreword',
  'about-author',
  'toc',
  'colophon',
]);

export function isSinglePageSection(section: BookPage['section']): boolean {
  return SINGLE_PAGE_SECTIONS.has(section);
}

export interface ResolvedPageSectionContext {
  pageId: string;
  pageIndex: number;
  section: BookPage['section'];
  /** ID of the Chapter Title page establishing this page's named chapter (or null if none) */
  chapterOpenerPageId: string | null;
  /** Trimmed Chapter Title name when belonging to a named chapter (e.g. "Kyoto"), else null */
  chapterTitle: string | null;
  /** True if this page is itself a Chapter Title opener */
  isChapterOpener: boolean;
  /** True for single-page front-matter sections (Copyright, About Author, Table of Contents) */
  isSinglePageFrontmatter: boolean;
  /** True when the section-wide "Apply to all ... in X" option should appear */
  allowSectionApply: boolean;
  /** True when "Apply to all Chapter Title pages" should appear (on Chapter Title pages) */
  allowChapterTitlesApply: boolean;
  /** Human-readable section name for Organize Pages & badges (e.g., "Kyoto" or "Photo Pages") */
  displayLabel: string;
  /** Label used inside "Apply to all {plural} in {sectionScopeLabel}" (with quotes around chapter titles) */
  sectionScopeLabel: string;
}

/**
 * Resolves cascading chapter section ownership across all pages in book order:
 * - A Chapter Title (`subsection`) page opens a named chapter section that applies to
 *   itself and every subsequent `Photo Pages` (`body`) page until another Chapter Title
 *   or a different section (such as Index or Miscellaneous) is reached.
 * - Pages before the first Chapter Title (or when chapters are unnamed) resolve to "Photo Pages".
 * - Single-page front-matter sections (Copyright, About Author, Table of Contents) suppress
 *   redundant section-wide "Apply to all..." scopes.
 */
export function resolvePageSectionContexts(pages: BookPage[]): ResolvedPageSectionContext[] {
  let activeChapter: { openerId: string; title: string } | null = null;

  return pages.map((page, pageIndex) => {
    const isSinglePageFrontmatter = isSinglePageSection(page.section);

    if (page.section === 'subsection') {
      const trimmed = page.subsectionTitle?.trim() || '';
      activeChapter = { openerId: page.id, title: trimmed };
      const hasName = trimmed.length > 0;
      return {
        pageId: page.id,
        pageIndex,
        section: page.section,
        chapterOpenerPageId: page.id,
        chapterTitle: hasName ? trimmed : null,
        isChapterOpener: true,
        isSinglePageFrontmatter: false,
        allowSectionApply: hasName,
        allowChapterTitlesApply: true,
        displayLabel: hasName ? `Chapter: ${trimmed}` : 'Chapter Title',
        sectionScopeLabel: hasName ? `"${trimmed}"` : 'Chapter Titles',
      };
    }

    if (page.section === 'body') {
      if (activeChapter && activeChapter.title.length > 0) {
        return {
          pageId: page.id,
          pageIndex,
          section: page.section,
          chapterOpenerPageId: activeChapter.openerId,
          chapterTitle: activeChapter.title,
          isChapterOpener: false,
          isSinglePageFrontmatter: false,
          allowSectionApply: true,
          allowChapterTitlesApply: false,
          displayLabel: activeChapter.title,
          sectionScopeLabel: `"${activeChapter.title}"`,
        };
      }
      return {
        pageId: page.id,
        pageIndex,
        section: page.section,
        chapterOpenerPageId: activeChapter ? activeChapter.openerId : null,
        chapterTitle: null,
        isChapterOpener: false,
        isSinglePageFrontmatter: false,
        allowSectionApply: true,
        allowChapterTitlesApply: false,
        displayLabel: SECTION_LABELS.body,
        sectionScopeLabel: SECTION_LABELS.body,
      };
    }

    // Any other distinct section (copyright, about-author, toc, index, misc) ends the active chapter
    activeChapter = null;
    const baseLabel = SECTION_LABELS[page.section] ?? page.section;
    return {
      pageId: page.id,
      pageIndex,
      section: page.section,
      chapterOpenerPageId: null,
      chapterTitle: null,
      isChapterOpener: false,
      isSinglePageFrontmatter,
      allowSectionApply: !isSinglePageFrontmatter,
      allowChapterTitlesApply: false,
      displayLabel: baseLabel,
      sectionScopeLabel: baseLabel,
    };
  });
}

export function resolvePageSectionContextMap(
  pages: BookPage[]
): Map<string, ResolvedPageSectionContext> {
  return new Map(resolvePageSectionContexts(pages).map((ctx) => [ctx.pageId, ctx]));
}

export function resolvePageSectionContext(
  pages: BookPage[],
  pageId: string | null | undefined
): ResolvedPageSectionContext | null {
  if (!pageId) return null;
  const contexts = resolvePageSectionContexts(pages);
  return contexts.find((ctx) => ctx.pageId === pageId) ?? null;
}

export function getSpreadPageIds(pages: BookPage[], pageId: string): Set<string> {
  const spreads = buildSpreads(pages);
  const found = spreads.find(
    (s) => s.leftPage?.id === pageId || s.rightPage?.id === pageId
  );
  const ids = new Set<string>();
  if (found?.leftPage) ids.add(found.leftPage.id);
  if (found?.rightPage) ids.add(found.rightPage.id);
  if (ids.size === 0) ids.add(pageId);
  return ids;
}

/**
 * Resolves all page IDs belonging to the given interior spread indices (`index >= 0`).
 */
export function getPageIdsForSelectedSpreads(
  pages: BookPage[],
  spreadIndices: readonly number[]
): Set<string> {
  const indexSet = new Set(spreadIndices.filter((idx) => Number.isInteger(idx) && idx >= 0));
  if (indexSet.size === 0) return new Set();
  const ids = new Set<string>();
  for (const spread of buildSpreads(pages)) {
    if (spread.kind === 'cover' || !indexSet.has(spread.index)) continue;
    if (spread.leftPage) ids.add(spread.leftPage.id);
    if (spread.rightPage) ids.add(spread.rightPage.id);
  }
  return ids;
}

/**
 * Resolves all 2-page interior spread pairs (`leftPageId`, `rightPageId`) covered by an ApplyScope.
 */
export function getTwoPageSpreadPairsForScope(
  pages: BookPage[],
  leftPageId: string,
  rightPageId: string,
  scope: ApplyScope,
  options?: { selectedSpreadIndices?: readonly number[] }
): Array<{ leftPageId: string; rightPageId: string }> {
  if (scope === 'page' || scope === 'spread') {
    return [{ leftPageId, rightPageId }];
  }
  const matchedIds = getMatchingPageIdsForScope(pages, leftPageId, scope, {
    bookOnlyBodyAndTarget: scope === 'book',
    selectedSpreadIndices: options?.selectedSpreadIndices,
  });
  const pairs: Array<{ leftPageId: string; rightPageId: string }> = [];
  for (const spread of buildSpreads(pages)) {
    if (spread.kind !== 'spread' || !spread.leftPage || !spread.rightPage) continue;
    if (matchedIds.has(spread.leftPage.id) || matchedIds.has(spread.rightPage.id)) {
      pairs.push({ leftPageId: spread.leftPage.id, rightPageId: spread.rightPage.id });
    }
  }
  return pairs.length > 0 ? pairs : [{ leftPageId, rightPageId }];
}

/**
 * Returns the exact set of page IDs targeted by an ApplyScope operation originating from `targetPageId`.
 * - `'selected-spreads'`: all pages belonging to the user's multi-selected spreads (falls back to current spread).
 * - `'page'`: only `targetPageId`.
 * - `'spread'`: all pages on `targetPageId`'s spread.
 * - `'chapter-titles'`: every Chapter Title opener (`subsection`) across the book.
 * - `'section'`:
 *     - If `targetPageId` is inside or opens a named chapter (e.g. "Kyoto"), selects that opener
 *       AND every subsequent Photo Pages page inheriting from that chapter.
 *     - If `targetPageId` is an unchaptered Photo Pages page, selects all unchaptered Photo Pages.
 *     - Otherwise selects all pages with the same `section` type.
 * - `'book'`: all pages (or body + targetPageId when `bookOnlyBodyAndTarget` is true, e.g. templates).
 */
export function getMatchingPageIdsForScope(
  pages: BookPage[],
  targetPageId: string,
  scope: ApplyScope,
  options?: {
    bookOnlyBodyAndTarget?: boolean;
    selectedSpreadIndices?: readonly number[];
  }
): Set<string> {
  if (scope === 'selected-spreads') {
    const selectedIds = getPageIdsForSelectedSpreads(pages, options?.selectedSpreadIndices ?? []);
    return selectedIds.size > 0 ? selectedIds : getSpreadPageIds(pages, targetPageId);
  }
  if (scope === 'page') {
    return new Set([targetPageId]);
  }
  if (scope === 'spread') {
    return getSpreadPageIds(pages, targetPageId);
  }
  if (scope === 'chapter-titles') {
    return new Set(pages.filter((p) => p.section === 'subsection').map((p) => p.id));
  }
  if (scope === 'book') {
    if (options?.bookOnlyBodyAndTarget) {
      return new Set(
        pages.filter((p) => p.section === 'body' || p.id === targetPageId).map((p) => p.id)
      );
    }
    return new Set(pages.map((p) => p.id));
  }

  // scope === 'section'
  const contexts = resolvePageSectionContexts(pages);
  const targetCtx = contexts.find((c) => c.pageId === targetPageId);
  if (!targetCtx) return new Set([targetPageId]);

  if (targetCtx.chapterTitle && targetCtx.chapterOpenerPageId) {
    return new Set(
      contexts
        .filter((c) => c.chapterOpenerPageId === targetCtx.chapterOpenerPageId)
        .map((c) => c.pageId)
    );
  }

  if (targetCtx.section === 'body') {
    return new Set(
      contexts
        .filter((c) => c.section === 'body' && !c.chapterTitle)
        .map((c) => c.pageId)
    );
  }

  return new Set(
    contexts.filter((c) => c.section === targetCtx.section).map((c) => c.pageId)
  );
}
