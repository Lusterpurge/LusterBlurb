import { create } from 'zustand';
import type {
  BookPage,
  BookProject,
  BookSummary,
  CoverCalculatorOverride,
  CoverPanelContent,
  CustomLayoutPreset,
  PageBackground,
  PageElement,
  PageNumberSettings,
  PageStripSettings,
  PhotoAsset,
  PhotoBoxElement,
  RectInches,
  SectionType,
  SpannedPhotoElement,
  TextBoxElement,
  ThemeId,
} from '../shared/types';
import {
  BLURB_FORMATS,
  buildSpreads,
  findSpreadIndexForPage,
  syncAutoTocPages,
} from '../lib/blurbSpecs';
import {
  applyTemplatePreservingPhotos,
  AutoFillDensity,
  BOOK_THEMES,
  createElementId,
  generateAutoFillPages,
  PAGE_TEMPLATES,
} from '../lib/themesAndTemplates';
import { CreateBookInput, lusterClient } from '../client/lusterClient';

const MAX_HISTORY = 40;

interface BookStudioState {
  view: 'library' | 'editor';
  books: BookSummary[];
  loadingLibrary: boolean;
  activeBook: BookProject | null;

  // Undo / Redo snapshots of activeBook
  past: BookProject[];
  future: BookProject[];

  // Editor workspace view state
  activeSpreadIndex: number; // -1 = Cover, 0..N = interior spreads
  activePageId: string | null;
  selectedElementId: string | null;
  selectedSpannedId: string | null;
  zoomMode: 'fit' | 'manual';
  zoomPercent: number;
  showPrintGuides: boolean;
  inspectorTab: 'page' | 'element' | 'theme';
  lightboxPhotoId: string | null;

  // Lifecycle & Library actions
  loadLibrary: () => Promise<void>;
  openBook: (bookId: string, startOnSpread?: number) => Promise<void>;
  closeToLibrary: () => Promise<void>;
  createBook: (input: CreateBookInput) => Promise<void>;
  deleteBook: (bookId: string) => Promise<void>;
  importBookFile: (file: File) => Promise<boolean>;

  // Undo / Redo
  undo: () => void;
  redo: () => void;

  // Navigation & Selection
  setActiveSpread: (spreadIndex: number, focusPageId?: string) => void;
  setActivePage: (pageId: string) => void;
  selectElement: (pageId: string, elementId: string | null) => void;
  selectSpanned: (spannedId: string | null) => void;
  setInspectorTab: (tab: 'page' | 'element' | 'theme') => void;
  setZoomFit: () => void;
  stepZoom: (delta: number) => void;
  togglePrintGuides: () => void;
  setLightboxPhoto: (photoId: string | null) => void;

  // Book-level edits
  updateBookTitle: (title: string) => void;
  updateCover: (patch: Partial<CoverPanelContent>) => void;
  updateCoverOverride: (patch: Partial<CoverCalculatorOverride>) => void;
  switchTheme: (themeId: ThemeId) => void;
  addPhotos: (newPhotos: PhotoAsset[]) => void;
  addCustomFont: (fontName: string) => void;

  // Page & Section actions
  addPage: (section: Exclude<SectionType, 'cover'>, insertAfterPageId?: string) => void;
  deletePage: (pageId: string) => void;
  reorderPages: (fromIndex: number, toIndex: number) => void;
  updatePageSection: (pageId: string, section: Exclude<SectionType, 'cover'>) => void;
  updateSubsectionTitle: (pageId: string, title: string) => void;
  setTocAutoUpdate: (pageId: string, auto: boolean) => void;
  applyTemplateToPage: (pageId: string, templateId: string) => void;
  applyCustomLayoutToPage: (pageId: string, layoutId: string) => void;
  saveCurrentPageAsCustomLayout: (pageId: string, name: string) => void;
  updatePageBackground: (pageId: string, patch: Partial<PageBackground>) => void;
  updatePageNumberSettings: (pageId: string, patch: Partial<PageNumberSettings>) => void;
  updatePageStrips: (pageId: string, patch: Partial<PageStripSettings>) => void;

  // Element & Spanned Photo actions
  addPhotoBoxToPage: (pageId: string) => void;
  addTextBoxToPage: (pageId: string) => void;
  addSpannedPhotoToCurrentSpread: () => void;
  assignPhotoToBox: (pageId: string, elementId: string, photoId: string | null) => void;
  assignPhotoToSpanned: (spannedId: string, photoId: string | null) => void;
  updateElement: (pageId: string, elementId: string, updater: (el: PageElement) => PageElement, skipHistory?: boolean) => void;
  updateElementRect: (pageId: string, elementId: string, rect: RectInches, commitHistory?: boolean) => void;
  updateSpanned: (spannedId: string, patch: Partial<SpannedPhotoElement>, skipHistory?: boolean) => void;
  unlinkCaptionFromPhoto: (pageId: string, photoBoxId: string) => void;
  deleteElement: (pageId: string, elementId: string, includeLinkedCaption?: boolean) => void;
  deleteSpanned: (spannedId: string) => void;
  runSmartAutoFill: (opts: {
    source: 'unused' | 'all';
    density: AutoFillDensity;
    includeCaptions: boolean;
  }) => number;
}

function commitBookMutation(
  state: BookStudioState,
  mutate: (book: BookProject) => BookProject,
  skipHistory = false
): Partial<BookStudioState> {
  if (!state.activeBook) return {};
  const previous = state.activeBook;
  const nextRaw = mutate(previous);
  const next: BookProject = {
    ...nextRaw,
    pages: syncAutoTocPages(nextRaw.pages),
    updatedAt: new Date().toISOString(),
  };

  // Persist asynchronously without blocking UI responsiveness
  void lusterClient.saveBook(next);

  const past = skipHistory
    ? state.past
    : [...state.past.slice(-(MAX_HISTORY - 1)), previous];

  return {
    activeBook: next,
    past,
    future: skipHistory ? state.future : [],
  };
}

export const useBookStore = create<BookStudioState>((set, get) => ({
  view: 'library',
  books: [],
  loadingLibrary: true,
  activeBook: null,
  past: [],
  future: [],
  activeSpreadIndex: 1,
  activePageId: null,
  selectedElementId: null,
  selectedSpannedId: null,
  zoomMode: 'fit',
  zoomPercent: 100,
  showPrintGuides: false,
  inspectorTab: 'page',
  lightboxPhotoId: null,

  loadLibrary: async () => {
    set({ loadingLibrary: true });
    const books = await lusterClient.listBooks();
    set({ books, loadingLibrary: false });
  },

  openBook: async (bookId, startOnSpread) => {
    const book = await lusterClient.loadBook(bookId);
    if (!book) return;
    const spreads = buildSpreads(book.pages);
    const defaultSpreadIdx =
      typeof startOnSpread === 'number'
        ? startOnSpread
        : spreads.length > 2
        ? 2 // Start on an engaging 2-page spread with imagery if available
        : 0;
    const targetSpread =
      spreads.find((s) => s.index === defaultSpreadIdx) ?? spreads[0];
    const focusPage = targetSpread.leftPage ?? targetSpread.rightPage ?? book.pages[0] ?? null;

    set({
      view: 'editor',
      activeBook: book,
      past: [],
      future: [],
      activeSpreadIndex: targetSpread.index,
      activePageId: focusPage?.id ?? null,
      selectedElementId: null,
      selectedSpannedId: null,
      inspectorTab: 'page',
      zoomMode: 'fit',
      zoomPercent: 100,
    });
  },

  closeToLibrary: async () => {
    const current = get().activeBook;
    if (current) {
      await lusterClient.saveBook(current);
    }
    const books = await lusterClient.listBooks();
    set({
      view: 'library',
      books,
      activeBook: null,
      selectedElementId: null,
      selectedSpannedId: null,
      lightboxPhotoId: null,
    });
  },

  createBook: async (input) => {
    const book = await lusterClient.createBook(input);
    const books = await lusterClient.listBooks();
    set({
      books,
      view: 'editor',
      activeBook: book,
      past: [],
      future: [],
      activeSpreadIndex: -1, // Open freshly created book on Cover view
      activePageId: book.pages[0]?.id ?? null,
      selectedElementId: null,
      selectedSpannedId: null,
      inspectorTab: 'page',
      zoomMode: 'fit',
      zoomPercent: 100,
    });
  },

  deleteBook: async (bookId) => {
    await lusterClient.deleteBook(bookId);
    const books = await lusterClient.listBooks();
    set({ books });
  },

  importBookFile: async (file) => {
    const imported = await lusterClient.importBookProjectFile(file);
    if (!imported) return false;
    const books = await lusterClient.listBooks();
    set({ books });
    await get().openBook(imported.id, 0);
    return true;
  },

  undo: () => {
    const { past, future, activeBook } = get();
    if (!activeBook || past.length === 0) return;
    const previous = past[past.length - 1];
    const nextPast = past.slice(0, -1);
    void lusterClient.saveBook(previous);
    set({
      activeBook: previous,
      past: nextPast,
      future: [activeBook, ...future.slice(0, MAX_HISTORY - 1)],
      selectedElementId: null,
      selectedSpannedId: null,
    });
  },

  redo: () => {
    const { past, future, activeBook } = get();
    if (!activeBook || future.length === 0) return;
    const next = future[0];
    const nextFuture = future.slice(1);
    void lusterClient.saveBook(next);
    set({
      activeBook: next,
      past: [...past, activeBook],
      future: nextFuture,
      selectedElementId: null,
      selectedSpannedId: null,
    });
  },

  setActiveSpread: (spreadIndex, focusPageId) => {
    const book = get().activeBook;
    if (!book) return;
    const spreads = buildSpreads(book.pages);
    const target = spreads.find((s) => s.index === spreadIndex) ?? spreads[0];
    const nextPageId =
      focusPageId ??
      target.leftPage?.id ??
      target.rightPage?.id ??
      get().activePageId;
    set({
      activeSpreadIndex: target.index,
      activePageId: nextPageId,
      selectedElementId: null,
      selectedSpannedId: null,
      inspectorTab: 'page',
    });
  },

  setActivePage: (pageId) => {
    const book = get().activeBook;
    if (!book) return;
    const spreadIndex = findSpreadIndexForPage(book.pages, pageId);
    set({
      activeSpreadIndex: spreadIndex,
      activePageId: pageId,
      selectedElementId: null,
      selectedSpannedId: null,
    });
  },

  selectElement: (pageId, elementId) => {
    set({
      activePageId: pageId,
      selectedElementId: elementId,
      selectedSpannedId: null,
      inspectorTab: elementId ? 'element' : 'page',
    });
  },

  selectSpanned: (spannedId) => {
    set({
      selectedElementId: null,
      selectedSpannedId: spannedId,
      inspectorTab: spannedId ? 'element' : 'page',
    });
  },

  setInspectorTab: (tab) => set({ inspectorTab: tab }),

  setZoomFit: () => set({ zoomMode: 'fit', zoomPercent: 100 }),

  stepZoom: (delta) =>
    set((s) => ({
      zoomMode: 'manual',
      zoomPercent: Math.max(50, Math.min(200, s.zoomPercent + delta)),
    })),

  togglePrintGuides: () => set((s) => ({ showPrintGuides: !s.showPrintGuides })),

  setLightboxPhoto: (photoId) => set({ lightboxPhotoId: photoId }),

  updateBookTitle: (title) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        title: title.trim() || book.title,
      }))
    ),

  updateCover: (patch) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        cover: { ...book.cover, ...patch },
      }))
    ),

  updateCoverOverride: (patch) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        coverOverride: { ...book.coverOverride, ...patch },
      }))
    ),

  switchTheme: (themeId) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const nextTheme = BOOK_THEMES[themeId];
        return {
          ...book,
          themeId,
          pages: book.pages.map((page) => ({
            ...page,
            elements: page.elements.map((el) => {
              if (el.type === 'text') {
                const fontFamily =
                  el.role === 'title'
                    ? nextTheme.headingFont
                    : el.role === 'caption' || el.role === 'subtitle'
                    ? nextTheme.captionFont
                    : nextTheme.bodyFont;
                const color =
                  el.role === 'caption' || el.role === 'subtitle' || el.role === 'copyright'
                    ? nextTheme.textMuted
                    : nextTheme.textPrimary;
                return { ...el, fontFamily, color };
              }
              return el;
            }),
          })),
        };
      })
    ),

  addPhotos: (newPhotos) => {
    if (newPhotos.length === 0) return;
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        photos: [...book.photos, ...newPhotos],
      }))
    );
  },

  addCustomFont: (fontName) => {
    const clean = fontName.trim();
    if (!clean) return;
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        customFonts: book.customFonts.includes(clean)
          ? book.customFonts
          : [...book.customFonts, clean],
      }))
    );
  },

  addPage: (section, insertAfterPageId) => {
    const state = get();
    const book = state.activeBook;
    if (!book) return;
    const format = BLURB_FORMATS[book.formatId];
    const theme = BOOK_THEMES[book.themeId];

    const defaultTemplateMap: Record<Exclude<SectionType, 'cover'>, string> = {
      copyright: 'copyright-classic',
      'about-author': 'about-author-portrait',
      toc: 'toc-editorial',
      subsection: 'subsection-centered',
      body: 'body-2-side-by-side',
      misc: 'blank-canvas',
    };

    const template =
      PAGE_TEMPLATES.find((t) => t.id === defaultTemplateMap[section]) ??
      PAGE_TEMPLATES[0];

    const newPage: BookPage = {
      id: createElementId('pg'),
      section,
      templateId: template.id,
      subsectionTitle: section === 'subsection' ? 'New Chapter' : undefined,
      tocAutoUpdate: section === 'toc' ? true : undefined,
      background: { mode: 'theme-default' },
      pageNumber: {
        visible: section === 'body' || section === 'subsection',
        pinOnTop: false,
      },
      strips: {
        headerEnabled: false,
        headerText: '',
        footerEnabled: false,
        footerText: '',
        siderEnabled: false,
        siderText: '',
      },
      elements: template.buildElements(format.trimWidthIn, format.trimHeightIn, theme).map((el) =>
        section === 'subsection' && el.type === 'text' && el.role === 'title'
          ? { ...el, content: 'New Chapter' }
          : el
      ),
    };

    set((s) => {
      const patch = commitBookMutation(s, (b) => {
        const idx = insertAfterPageId
          ? b.pages.findIndex((p) => p.id === insertAfterPageId)
          : b.pages.length - 1;
        const nextPages = [...b.pages];
        nextPages.splice(idx >= 0 ? idx + 1 : nextPages.length, 0, newPage);
        return { ...b, pages: nextPages };
      });
      const updatedPages = patch.activeBook?.pages ?? book.pages;
      return {
        ...patch,
        activeSpreadIndex: findSpreadIndexForPage(updatedPages, newPage.id),
        activePageId: newPage.id,
        selectedElementId: null,
        selectedSpannedId: null,
      };
    });
  },

  deletePage: (pageId) => {
    const state = get();
    if (!state.activeBook || state.activeBook.pages.length <= 2) return;
    set((s) => {
      const patch = commitBookMutation(s, (b) => ({
        ...b,
        pages: b.pages.filter((p) => p.id !== pageId),
        spannedPhotos: b.spannedPhotos.filter(
          (sp) => sp.leftPageId !== pageId && sp.rightPageId !== pageId
        ),
      }));
      const remaining = patch.activeBook?.pages ?? [];
      const fallback = remaining[0] ?? null;
      return {
        ...patch,
        activePageId: fallback?.id ?? null,
        activeSpreadIndex: fallback ? findSpreadIndexForPage(remaining, fallback.id) : -1,
        selectedElementId: null,
        selectedSpannedId: null,
      };
    });
  },

  reorderPages: (fromIndex, toIndex) => {
    set((s) =>
      commitBookMutation(s, (b) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= b.pages.length ||
          toIndex >= b.pages.length ||
          fromIndex === toIndex
        ) {
          return b;
        }
        const nextPages = [...b.pages];
        const [moved] = nextPages.splice(fromIndex, 1);
        nextPages.splice(toIndex, 0, moved);
        return { ...b, pages: nextPages };
      })
    );
  },

  updatePageSection: (pageId, section) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const format = BLURB_FORMATS[book.formatId];
        const theme = BOOK_THEMES[book.themeId];
        return {
          ...book,
          pages: book.pages.map((page) => {
            if (page.id !== pageId) return page;
            let updated: BookPage = {
              ...page,
              section,
              subsectionTitle:
                section === 'subsection'
                  ? page.subsectionTitle || 'Untitled Section'
                  : page.subsectionTitle,
              tocAutoUpdate:
                section === 'toc' ? page.tocAutoUpdate ?? true : page.tocAutoUpdate,
            };
            // Ensure TOC page has a toc-entry element so auto-sync renders cleanly
            if (
              section === 'toc' &&
              !updated.elements.some((el) => el.type === 'text' && el.role === 'toc-entry')
            ) {
              const tocTpl = PAGE_TEMPLATES.find((t) => t.id === 'toc-editorial')!;
              updated = applyTemplatePreservingPhotos(
                updated,
                tocTpl,
                format.trimWidthIn,
                format.trimHeightIn,
                theme
              );
            }
            return updated;
          }),
        };
      })
    ),

  updateSubsectionTitle: (pageId, title) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((page) => {
          if (page.id !== pageId) return page;
          return {
            ...page,
            subsectionTitle: title,
            elements: page.elements.map((el) =>
              el.type === 'text' && el.role === 'title'
                ? { ...el, content: title }
                : el
            ),
          };
        }),
      }))
    ),

  setTocAutoUpdate: (pageId, auto) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((p) =>
          p.id === pageId ? { ...p, tocAutoUpdate: auto } : p
        ),
      }))
    ),

  applyTemplateToPage: (pageId, templateId) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const template = PAGE_TEMPLATES.find((t) => t.id === templateId);
        if (!template) return book;
        const format = BLURB_FORMATS[book.formatId];
        const theme = BOOK_THEMES[book.themeId];
        return {
          ...book,
          pages: book.pages.map((page) =>
            page.id === pageId
              ? applyTemplatePreservingPhotos(
                  page,
                  template,
                  format.trimWidthIn,
                  format.trimHeightIn,
                  theme
                )
              : page
          ),
        };
      })
    ),

  applyCustomLayoutToPage: (pageId, layoutId) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const layout = book.customLayouts.find((l) => l.id === layoutId);
        if (!layout) return book;
        const theme = BOOK_THEMES[book.themeId];
        const syntheticTemplate = {
          id: layout.id,
          name: layout.name,
          sections: [layout.section],
          photoCount: layout.photoCount,
          hasCaptions: layout.hasCaptions,
          buildElements: (): PageElement[] =>
            layout.elements.map((item) =>
              item.type === 'photo'
                ? {
                    id: createElementId('ph'),
                    type: 'photo' as const,
                    rect: { ...item.rect },
                    photoId: null,
                    zoom: 1,
                    panX: 0,
                    panY: 0,
                    rotation: 0 as const,
                    borderWidthIn: 0,
                    borderColor: theme.borderDefault,
                  }
                : {
                    id: createElementId('tx'),
                    type: 'text' as const,
                    rect: { ...item.rect },
                    content: item.placeholder,
                    fontFamily: item.role === 'title' ? theme.headingFont : theme.bodyFont,
                    fontSizePt: item.fontSizePt,
                    bold: item.role === 'title',
                    italic: item.role === 'caption',
                    underline: false,
                    align: item.align,
                    color: item.role === 'caption' ? theme.textMuted : theme.textPrimary,
                    role: item.role,
                  }
            ),
        };
        const format = BLURB_FORMATS[book.formatId];
        return {
          ...book,
          pages: book.pages.map((page) =>
            page.id === pageId
              ? applyTemplatePreservingPhotos(
                  page,
                  syntheticTemplate,
                  format.trimWidthIn,
                  format.trimHeightIn,
                  theme
                )
              : page
          ),
        };
      })
    ),

  saveCurrentPageAsCustomLayout: (pageId, name) =>
    set((s) =>
      commitBookMutation(s, (book) => {
        const page = book.pages.find((p) => p.id === pageId);
        if (!page) return book;
        const photoCount = page.elements.filter((e) => e.type === 'photo').length;
        const hasCaptions = page.elements.some(
          (e) => e.type === 'text' && (e.role === 'caption' || Boolean(e.linkedPhotoBoxId))
        );
        const preset: CustomLayoutPreset = {
          id: createElementId('mylayout'),
          name: name.trim() || `My Layout (${photoCount} photo${photoCount === 1 ? '' : 's'})`,
          section: page.section,
          photoCount,
          hasCaptions,
          elements: page.elements.map((el) =>
            el.type === 'photo'
              ? { type: 'photo', rect: { ...el.rect }, hasLinkedCaption: Boolean(el.linkedCaptionId) }
              : {
                  type: 'text',
                  rect: { ...el.rect },
                  role: el.role,
                  fontSizePt: el.fontSizePt,
                  align: el.align,
                  placeholder: el.content.slice(0, 60) || 'Text box…',
                }
          ),
        };
        return {
          ...book,
          customLayouts: [preset, ...book.customLayouts],
        };
      })
    ),

  updatePageBackground: (pageId, patch) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((p) =>
          p.id === pageId ? { ...p, background: { ...p.background, ...patch } } : p
        ),
      }))
    ),

  updatePageNumberSettings: (pageId, patch) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((p) =>
          p.id === pageId ? { ...p, pageNumber: { ...p.pageNumber, ...patch } } : p
        ),
      }))
    ),

  updatePageStrips: (pageId, patch) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((p) =>
          p.id === pageId ? { ...p, strips: { ...p.strips, ...patch } } : p
        ),
      }))
    ),

  addPhotoBoxToPage: (pageId) => {
    const book = get().activeBook;
    if (!book) return;
    const format = BLURB_FORMATS[book.formatId];
    const theme = BOOK_THEMES[book.themeId];
    const newBox: PhotoBoxElement = {
      id: createElementId('ph'),
      type: 'photo',
      rect: {
        x: Number((format.trimWidthIn * 0.22).toFixed(3)),
        y: Number((format.trimHeightIn * 0.2).toFixed(3)),
        width: Number((format.trimWidthIn * 0.56).toFixed(3)),
        height: Number((format.trimHeightIn * 0.55).toFixed(3)),
      },
      photoId: null,
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 0,
      borderWidthIn: 0,
      borderColor: theme.borderDefault,
    };
    set((s) => ({
      ...commitBookMutation(s, (b) => ({
        ...b,
        pages: b.pages.map((p) =>
          p.id === pageId ? { ...p, elements: [...p.elements, newBox] } : p
        ),
      })),
      activePageId: pageId,
      selectedElementId: newBox.id,
      selectedSpannedId: null,
      inspectorTab: 'element',
    }));
  },

  addTextBoxToPage: (pageId) => {
    const book = get().activeBook;
    if (!book) return;
    const format = BLURB_FORMATS[book.formatId];
    const theme = BOOK_THEMES[book.themeId];
    const newText: TextBoxElement = {
      id: createElementId('tx'),
      type: 'text',
      rect: {
        x: Number((format.trimWidthIn * 0.15).toFixed(3)),
        y: Number((format.trimHeightIn * 0.72).toFixed(3)),
        width: Number((format.trimWidthIn * 0.7).toFixed(3)),
        height: 0.75,
      },
      content: 'Click to write your story or caption…',
      fontFamily: theme.bodyFont,
      fontSizePt: 11,
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      color: theme.textPrimary,
      role: 'body',
    };
    set((s) => ({
      ...commitBookMutation(s, (b) => ({
        ...b,
        pages: b.pages.map((p) =>
          p.id === pageId ? { ...p, elements: [...p.elements, newText] } : p
        ),
      })),
      activePageId: pageId,
      selectedElementId: newText.id,
      selectedSpannedId: null,
      inspectorTab: 'element',
    }));
  },

  addSpannedPhotoToCurrentSpread: () => {
    const state = get();
    const book = state.activeBook;
    if (!book) return;
    const spreads = buildSpreads(book.pages);
    const current = spreads.find((sp) => sp.index === state.activeSpreadIndex);
    if (!current || current.kind !== 'spread' || !current.leftPage || !current.rightPage) {
      return;
    }
    const format = BLURB_FORMATS[book.formatId];
    const theme = BOOK_THEMES[book.themeId];
    const newSpan: SpannedPhotoElement = {
      id: createElementId('span'),
      type: 'spanned-photo',
      leftPageId: current.leftPage.id,
      rightPageId: current.rightPage.id,
      rect: {
        x: 0.5,
        y: 0.75,
        width: Number((format.trimWidthIn * 2 - 1.0).toFixed(3)),
        height: Number((format.trimHeightIn - 1.5).toFixed(3)),
      },
      photoId: null,
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 0,
      borderWidthIn: 0,
      borderColor: theme.borderDefault,
    };

    set((s) => ({
      ...commitBookMutation(s, (b) => ({
        ...b,
        spannedPhotos: [...b.spannedPhotos, newSpan],
      })),
      selectedElementId: null,
      selectedSpannedId: newSpan.id,
      inspectorTab: 'element',
    }));
  },

  assignPhotoToBox: (pageId, elementId, photoId) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((p) =>
          p.id === pageId
            ? {
                ...p,
                elements: p.elements.map((el) =>
                  el.id === elementId && el.type === 'photo'
                    ? { ...el, photoId, zoom: 1, panX: 0, panY: 0 }
                    : el
                ),
              }
            : p
        ),
      }))
    ),

  assignPhotoToSpanned: (spannedId, photoId) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        spannedPhotos: book.spannedPhotos.map((sp) =>
          sp.id === spannedId ? { ...sp, photoId, zoom: 1, panX: 0, panY: 0 } : sp
        ),
      }))
    ),

  updateElement: (pageId, elementId, updater, skipHistory = false) =>
    set((s) =>
      commitBookMutation(
        s,
        (book) => ({
          ...book,
          pages: book.pages.map((p) => {
            if (p.id !== pageId) return p;
            let nextSubsectionTitle = p.subsectionTitle;
            const nextElements = p.elements.map((el) => {
              if (el.id !== elementId) return el;
              const updated = updater(el);
              if (
                p.section === 'subsection' &&
                updated.type === 'text' &&
                updated.role === 'title'
              ) {
                nextSubsectionTitle = updated.content;
              }
              return updated;
            });
            return {
              ...p,
              subsectionTitle: nextSubsectionTitle,
              elements: nextElements,
            };
          }),
        }),
        skipHistory
      )
    ),

  updateElementRect: (pageId, elementId, rect, commitHistory = false) =>
    set((s) =>
      commitBookMutation(
        s,
        (book) => ({
          ...book,
          pages: book.pages.map((p) =>
            p.id === pageId
              ? {
                  ...p,
                  elements: p.elements.map((el) =>
                    el.id === elementId ? { ...el, rect } : el
                  ),
                }
              : p
          ),
        }),
        !commitHistory
      )
    ),

  updateSpanned: (spannedId, patch, skipHistory = false) =>
    set((s) =>
      commitBookMutation(
        s,
        (book) => ({
          ...book,
          spannedPhotos: book.spannedPhotos.map((sp) =>
            sp.id === spannedId ? { ...sp, ...patch } : sp
          ),
        }),
        skipHistory
      )
    ),

  unlinkCaptionFromPhoto: (pageId, photoBoxId) =>
    set((s) =>
      commitBookMutation(s, (book) => ({
        ...book,
        pages: book.pages.map((p) => {
          if (p.id !== pageId) return p;
          return {
            ...p,
            elements: p.elements.map((el) => {
              if (el.id === photoBoxId && el.type === 'photo') {
                return { ...el, linkedCaptionId: undefined };
              }
              if (el.type === 'text' && el.linkedPhotoBoxId === photoBoxId) {
                return { ...el, linkedPhotoBoxId: undefined };
              }
              return el;
            }),
          };
        }),
      }))
    ),

  deleteElement: (pageId, elementId, includeLinkedCaption = false) =>
    set((s) => {
      const book = s.activeBook;
      if (!book) return {};
      const page = book.pages.find((p) => p.id === pageId);
      const target = page?.elements.find((e) => e.id === elementId);
      const linkedCaptionId =
        includeLinkedCaption && target?.type === 'photo'
          ? target.linkedCaptionId
          : undefined;

      const patch = commitBookMutation(s, (b) => ({
        ...b,
        pages: b.pages.map((p) =>
          p.id === pageId
            ? {
                ...p,
                elements: p.elements
                  .filter((el) => el.id !== elementId && el.id !== linkedCaptionId)
                  .map((el) => {
                    if (el.type === 'photo' && el.linkedCaptionId === elementId) {
                      return { ...el, linkedCaptionId: undefined };
                    }
                    if (el.type === 'text' && el.linkedPhotoBoxId === elementId) {
                      return { ...el, linkedPhotoBoxId: undefined };
                    }
                    return el;
                  }),
              }
            : p
        ),
      }));

      return {
        ...patch,
        selectedElementId: null,
        inspectorTab: 'page',
      };
    }),

  deleteSpanned: (spannedId) =>
    set((s) => ({
      ...commitBookMutation(s, (b) => ({
        ...b,
        spannedPhotos: b.spannedPhotos.filter((sp) => sp.id !== spannedId),
      })),
      selectedSpannedId: null,
      inspectorTab: 'page',
    })),

  runSmartAutoFill: ({ source, density, includeCaptions }) => {
    const book = get().activeBook;
    if (!book) return 0;

    const usedIds = new Set<string>();
    if (book.cover.frontPhotoId) usedIds.add(book.cover.frontPhotoId);
    if (book.cover.backPhotoId) usedIds.add(book.cover.backPhotoId);
    book.pages.forEach((p) =>
      p.elements.forEach((e) => {
        if (e.type === 'photo' && e.photoId) usedIds.add(e.photoId);
      })
    );
    book.spannedPhotos.forEach((sp) => {
      if (sp.photoId) usedIds.add(sp.photoId);
    });

    const chosen =
      source === 'unused'
        ? book.photos.filter((p) => !usedIds.has(p.id))
        : book.photos;

    if (chosen.length === 0) return 0;

    const generated = generateAutoFillPages(
      chosen,
      book.formatId,
      book.themeId,
      density,
      includeCaptions
    );

    set((s) => {
      const patch = commitBookMutation(s, (b) => {
        // Insert before final misc/colophon page if present, else append
        const lastIsMisc = b.pages.length > 1 && b.pages[b.pages.length - 1].section === 'misc';
        const nextPages = [...b.pages];
        if (lastIsMisc) {
          nextPages.splice(nextPages.length - 1, 0, ...generated);
        } else {
          nextPages.push(...generated);
        }
        return { ...b, pages: nextPages };
      });
      const firstNew = generated[0];
      const nextPages = patch.activeBook?.pages ?? book.pages;
      return {
        ...patch,
        activeSpreadIndex: findSpreadIndexForPage(nextPages, firstNew.id),
        activePageId: firstNew.id,
        selectedElementId: null,
        selectedSpannedId: null,
      };
    });

    return generated.length;
  },
}));
