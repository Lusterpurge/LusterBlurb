import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  ClipboardCheck,
  BookOpen,
  SpellCheck,
  FileOutput,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ExternalLink,
  Maximize2,
  Minimize2,
  Settings2,
  Check,
  Award,
  Sparkles,
  LayoutGrid,
  GalleryHorizontal,
  X,
} from 'lucide-react';
import type { BookPage, MarginPosition, PhotoAsset } from '../uiTypes';
import {
  BLURB_FORMATS,
  buildSpreads,
  computeCoverDimensions,
  COVER_TYPE_LABELS,
  findSpreadIndexForPage,
  PAPER_TYPE_SPECS,
  SECTION_LABELS,
} from '../lib/blurbSpecs';
import { getEffectiveBookTheme } from '../lib/themesAndTemplates';
import {
  computeVisiblePhotoGeometry,
  FLOURISH_LIBRARY,
  getMarginSlotRect,
  isMarginSlotCoveredByPhoto,
} from '../lib/editingHelpers';
import {
  collectProofreadEntries,
  collectUnifiedAlerts,
  summarizePageInspection,
} from '../lib/finalizingHelpers';
import { ExportResult, lusterClient, type PdfExportProgress } from '../client/lusterClient';
import { useBookStore } from '../store/bookStore';
import { useDevMode } from '../lib/devMode';
import { useDevLayoutPrefs } from '../lib/devLayoutPrefs';
import {
  computeAutoSpineFontSizePx,
  createDefaultCoverStudioConfig,
  getCoverArchetypeById,
  getEffectiveCoverStudioConfig,
  instantiateCoverManualTemplate,
  resolveCoverFontStack,
  resolveCoverStudioPalette,
  resolveReadableWrapInk,
} from '../lib/coverStudioEngine';
import { CoverStudioFullWrapRenderer } from './CoverStudioFullWrapRenderer';
import { CoverManualFrontPanel } from './CoverManualFrontPanel';

type FinalizingTab = 'preview' | 'specs' | 'pages' | 'proofread' | 'export';
type PreviewFlipAnim = 'none' | 'crossfade' | 'slide' | 'hinge' | 'paper-curl';

interface FinalizingWorkspaceProps {
  onRegisterBackToEditing?: (handler: (() => void) | null) => void;
  onRegisterJumpToExport?: (handler: (() => void) | null) => void;
}

export const FinalizingWorkspace: React.FC<FinalizingWorkspaceProps> = ({
  onRegisterBackToEditing,
  onRegisterJumpToExport,
}) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const setStudioPhase = useBookStore((s) => s.setStudioPhase);
  const finalizingPreviewSpreadIndex = useBookStore((s) => s.finalizingPreviewSpreadIndex);
  const setFinalizingPreviewSpreadIndex = useBookStore((s) => s.setFinalizingPreviewSpreadIndex);
  const openCreationDialog = useBookStore((s) => s.openCreationDialog);
  const setActiveSpread = useBookStore((s) => s.setActiveSpread);
  const selectElement = useBookStore((s) => s.selectElement);
  const updateElement = useBookStore((s) => s.updateElement);
  const updateCover = useBookStore((s) => s.updateCover);
  const updateCoverOverride = useBookStore((s) => s.updateCoverOverride);
  const publishEdition = useBookStore((s) => s.publishEdition);

  const [activeTab, setActiveTab] = useState<FinalizingTab>('preview');
  const [previewSpreadIdx, setPreviewSpreadIdxState] = useState<number>(
    finalizingPreviewSpreadIndex ?? -1
  );
  const [flipState, setFlipState] = useState<{ dir: 'next' | 'prev' | null; seq: number }>({
    dir: null,
    seq: 0,
  });
  const [flipAnim, setFlipAnim] = useState<PreviewFlipAnim>('paper-curl');
  const [devMode] = useDevMode();
  const [devPrefs] = useDevLayoutPrefs();
  const reviewSubBarRef = useRef<HTMLDivElement | null>(null);
  const reviewTabsListRef = useRef<HTMLDivElement | null>(null);
  const reviewTabBtnRefs = useRef<Partial<Record<FinalizingTab, HTMLButtonElement | null>>>({});
  const [reviewTabsOffsetX, setReviewTabsOffsetX] = useState<number | null>(null);
  const [reviewAnimReady, setReviewAnimReady] = useState(false);
  const [spreadPickerOpen, setSpreadPickerOpen] = useState<boolean>(false);
  const [spreadPickerView, setSpreadPickerView] = useState<'strip' | 'grid'>('strip');
  const activeStripItemRef = useRef<HTMLButtonElement | null>(null);
  const [previewZoom, setPreviewZoom] = useState<'fit' | 'actual'>('fit');
  const [inspectPageIndex, setInspectPageIndex] = useState<number>(0);
  const [reviewedPageIds, setReviewedPageIds] = useState<Record<string, boolean>>({});
  const [proofreadIndex, setProofreadIndex] = useState<number>(0);
  const [proofreadDoneIds, setProofreadDoneIds] = useState<Record<string, boolean>>({});
  const [markAsEdition, setMarkAsEdition] = useState<boolean>(true); // Checked by default
  const [editionNotes, setEditionNotes] = useState<string>('');
  const [overrideOpen, setOverrideOpen] = useState<boolean>(
    Boolean(activeBook?.coverOverride.enabled)
  );
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<PdfExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [publishedEditionNum, setPublishedEditionNum] = useState<number | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const [previewViewport, setPreviewViewport] = useState<{ width: number; height: number }>({
    width: 1100,
    height: 680,
  });

  useEffect(() => {
    return lusterClient.onPdfExportProgress((progress) => {
      setExportProgress(progress);
    });
  }, []);

  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setPreviewViewport({ width: rect.width, height: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeTab]);

  // Dynamic Review sub-bar centering under top-bar "Review" tab when enabled via Dev toggle
  useLayoutEffect(() => {
    if (devPrefs.reviewSubBarAlign !== 'active-under-review') {
      setReviewTabsOffsetX(null);
      setReviewAnimReady(false);
      return;
    }

    const computeAlignment = () => {
      const barEl = reviewSubBarRef.current;
      const listEl = reviewTabsListRef.current;
      if (!barEl || !listEl) return;

      const barRect = barEl.getBoundingClientRect();
      const listW = listEl.offsetWidth;
      if (barRect.width <= 0 || listW <= 0) return;

      const reviewTabEl = document.querySelector<HTMLElement>('[data-studio-phase-tab="review"]');
      const reviewCenterX = reviewTabEl
        ? reviewTabEl.getBoundingClientRect().left +
          reviewTabEl.getBoundingClientRect().width / 2 -
          barRect.left
        : barRect.width / 2;

      const activeBtn = reviewTabBtnRefs.current[activeTab];
      const activeMid = activeBtn
        ? activeBtn.offsetLeft + activeBtn.offsetWidth / 2
        : listW / 2;
      const targetLeft = reviewCenterX - activeMid;

      const padX = 16;
      const minLeft = padX;
      const maxLeft = Math.max(minLeft, barRect.width - padX - listW);
      const clamped = Math.round(Math.max(minLeft, Math.min(maxLeft, targetLeft)));
      setReviewTabsOffsetX(clamped);
    };

    computeAlignment();
    const raf = window.requestAnimationFrame(() => {
      computeAlignment();
      setReviewAnimReady(true);
    });
    window.addEventListener('resize', computeAlignment);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && reviewSubBarRef.current) {
      ro = new ResizeObserver(computeAlignment);
      ro.observe(reviewSubBarRef.current);
      if (reviewTabsListRef.current) ro.observe(reviewTabsListRef.current);
    }
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', computeAlignment);
      ro?.disconnect();
    };
  }, [devPrefs.reviewSubBarAlign, activeTab, activeBook?.pages.length]);

  const photoMap = useMemo(
    () => new Map<string, PhotoAsset>((activeBook?.photos ?? []).map((p) => [p.id, p])),
    [activeBook]
  );

  const spreads = useMemo(
    () => (activeBook ? buildSpreads(activeBook.pages) : []),
    [activeBook]
  );

  const nextEditionTarget = activeBook
    ? markAsEdition
      ? (activeBook.latestEditionNumber ?? 0) + 1
      : activeBook.latestEditionNumber || 1
    : 1;

  const alerts = useMemo(
    () =>
      activeBook
        ? collectUnifiedAlerts(activeBook, { targetEditionNumber: nextEditionTarget })
        : [],
    [activeBook, nextEditionTarget]
  );

  const proofreadEntries = useMemo(
    () => (activeBook ? collectProofreadEntries(activeBook) : []),
    [activeBook]
  );

  if (!activeBook) return null;

  const format = BLURB_FORMATS[activeBook.formatId];
  const theme = getEffectiveBookTheme(activeBook);
  const coverDims = computeCoverDimensions(activeBook);
  const nextEditionNumber = (activeBook.latestEditionNumber ?? 0) + 1;

  const errorCount = alerts.filter((a) => a.severity === 'error').length;
  const warningCount = alerts.filter((a) => a.severity === 'warning').length;
  const reviewedCount = activeBook.pages.filter((p) => reviewedPageIds[p.id]).length;
  const proofreadDoneCount = proofreadEntries.filter((e) => proofreadDoneIds[e.id]).length;

  const jumpToEditor = (spreadIndex?: number, pageId?: string, elementId?: string) => {
    if (typeof spreadIndex === 'number') {
      setActiveSpread(spreadIndex, pageId);
      if (pageId && elementId) {
        selectElement(pageId, elementId);
      }
    }
    setStudioPhase('editing');
  };

  /**
   * Chrome-free, full-resolution (`photo.src`) page renderer for true print inspection.
   * No dashed empty placeholders, no selection rings, no lock/DPI/margin badges.
   */
  const renderCleanFullResPage = (
    page: BookPage | null,
    side: 'left' | 'right',
    pageNumber: number | null,
    ppi: number,
    includeSpannedSlice = false
  ) => {
    const pageW = format.trimWidthIn * ppi;
    const pageH = format.trimHeightIn * ppi;

    if (!page) {
      return (
        <div
          style={{ width: pageW, height: pageH }}
          className="relative bg-stone-200/80 paper-texture-linen flex items-center justify-center"
        >
          <span className="text-[11px] text-stone-400">
            {side === 'left' ? 'Inside Front Cover' : 'Inside Back Cover'}
          </span>
        </div>
      );
    }

    const bgPhoto = page.background.photoId ? photoMap.get(page.background.photoId) : null;
    const slots = page.marginSlots ?? activeBook.defaultMarginSlots;

    return (
      <div
        style={{ width: pageW, height: pageH }}
        className="relative overflow-hidden bg-white select-none"
      >
        {/* Background */}
        <div
          className={`absolute inset-0 ${
            page.background.mode === 'texture'
              ? page.background.texture === 'cotton'
                ? 'paper-texture-cotton'
                : 'paper-texture-linen'
              : ''
          }`}
          style={{
            backgroundColor:
              page.background.mode === 'solid' || page.background.mode === 'texture'
                ? page.background.color || theme.pageBg
                : theme.pageBg,
          }}
        />
        {page.background.mode === 'photo' && bgPhoto && (
          <img
            src={bgPhoto.src}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
            style={{ opacity: page.background.photoOpacity ?? 0.25 }}
          />
        )}

        {/* Legacy Header / Footer / Sider Strips */}
        {page.strips.headerEnabled && (
          <div
            className="absolute top-0 inset-x-0 px-6 flex items-center justify-center z-20"
            style={{
              height: format.safeMarginIn * ppi,
              color: theme.textMuted,
              fontFamily: theme.bodyFont,
              fontSize: `${Math.max(8, ppi * 0.11)}px`,
            }}
          >
            <span className="tracking-widest opacity-80 truncate">
              {page.strips.headerText || activeBook.title}
            </span>
          </div>
        )}
        {page.strips.footerEnabled && (
          <div
            className="absolute bottom-0 inset-x-0 px-8 flex items-center justify-center z-20"
            style={{
              height: format.safeMarginIn * ppi,
              color: theme.textMuted,
              fontFamily: theme.bodyFont,
              fontSize: `${Math.max(8, ppi * 0.11)}px`,
            }}
          >
            <span className="opacity-80 truncate">
              {page.strips.footerText || activeBook.subtitle || activeBook.author}
            </span>
          </div>
        )}
        {page.strips.siderEnabled && (
          <div
            className={`absolute inset-y-8 flex items-center justify-center z-20 ${
              side === 'left' ? 'left-1.5' : 'right-1.5'
            }`}
            style={{
              color: theme.textMuted,
              fontFamily: theme.bodyFont,
              fontSize: `${Math.max(8, ppi * 0.105)}px`,
              writingMode: 'vertical-rl',
              transform: side === 'left' ? 'rotate(180deg)' : undefined,
            }}
          >
            <span className="tracking-wider opacity-75">
              {page.strips.siderText || SECTION_LABELS[page.section]}
            </span>
          </div>
        )}

        {/* Elements (Chrome-Free, Full-Resolution photo.src) */}
        {page.elements.map((el) => {
          const leftPx = el.rect.x * ppi;
          const topPx = el.rect.y * ppi;
          const widthPx = el.rect.width * ppi;
          const heightPx = el.rect.height * ppi;

          if (el.type === 'photo') {
            const photo = el.photoId ? photoMap.get(el.photoId) : null;
            if (!photo) return null; // Chrome-free: empty frames are invisible in print!
            const borderPxNum = el.borderWidthIn > 0 ? Math.max(1, el.borderWidthIn * ppi) : 0;
            const radiusPxNum = el.cornerRadiusIn ? el.cornerRadiusIn * ppi : 0;
            const outerRadiusPx = radiusPxNum > 0 ? `${radiusPxNum}px` : undefined;
            const innerRadiusPx =
              radiusPxNum > 0 ? `${Math.max(0, radiusPxNum - borderPxNum)}px` : undefined;
            const shadowCss =
              el.shadow === 'lifted'
                ? '0 10px 22px -4px rgba(28, 25, 23, 0.35)'
                : el.shadow === 'soft'
                ? '0 4px 12px -2px rgba(28, 25, 23, 0.22)'
                : undefined;

            const geom = computeVisiblePhotoGeometry(
              widthPx,
              heightPx,
              photo.widthPx,
              photo.heightPx,
              el.zoom,
              el.panX,
              el.panY,
              el.rotation
            );
            if (!geom.hasVisibleArea) return null;

            return (
              <div
                key={el.id}
                style={{ left: leftPx, top: topPx, width: widthPx, height: heightPx }}
                className="absolute z-10"
              >
                <div
                  style={{
                    left: geom.visibleLeft,
                    top: geom.visibleTop,
                    width: geom.visibleWidth,
                    height: geom.visibleHeight,
                    borderRadius: outerRadiusPx,
                    borderWidth: borderPxNum > 0 ? `${borderPxNum}px` : undefined,
                    borderColor: borderPxNum > 0 ? el.borderColor : undefined,
                    borderStyle: borderPxNum > 0 ? 'solid' : undefined,
                    backgroundColor: borderPxNum > 0 ? el.borderColor : undefined,
                    boxShadow: shadowCss,
                  }}
                  className="absolute box-border"
                >
                  <div
                    className="w-full h-full overflow-hidden relative"
                    style={{ borderRadius: innerRadiusPx }}
                  >
                    <img
                      src={photo.src}
                      alt={photo.filename}
                      className="absolute max-w-none"
                      style={{
                        left: geom.imgLeft - borderPxNum,
                        top: geom.imgTop - borderPxNum,
                        width:
                          Math.abs(el.rotation % 180) === 90 ? geom.imgHeight : geom.imgWidth,
                        height:
                          Math.abs(el.rotation % 180) === 90 ? geom.imgWidth : geom.imgHeight,
                        transform:
                          el.rotation !== 0
                            ? `translate(${
                                Math.abs(el.rotation % 180) === 90
                                  ? (geom.imgWidth - geom.imgHeight) / 2
                                  : 0
                              }px, ${
                                Math.abs(el.rotation % 180) === 90
                                  ? (geom.imgHeight - geom.imgWidth) / 2
                                  : 0
                              }px) rotate(${el.rotation}deg)`
                            : undefined,
                        transformOrigin: 'center center',
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          }

          // Text box (chrome-free — no hover rings or empty placeholder hints)
          if (!el.content.trim()) return null;
          const fontSizePx = Math.max(7, (el.fontSizePt / 72) * ppi);
          const textPaddingPx = (el.paddingIn ?? 0.04) * ppi;
          const textBorderPx =
            el.borderWidthIn && el.borderWidthIn > 0
              ? Math.max(1, el.borderWidthIn * ppi)
              : 0;

          return (
            <div
              key={el.id}
              style={{
                left: leftPx,
                top: topPx,
                width: widthPx,
                height: heightPx,
                borderWidth: textBorderPx > 0 ? `${textBorderPx}px` : undefined,
                borderColor: textBorderPx > 0 ? el.borderColor || theme.borderDefault : undefined,
                borderStyle: textBorderPx > 0 ? 'solid' : undefined,
              }}
              className="absolute z-15"
            >
              {el.backgroundColor && (el.backgroundOpacity ?? 0) > 0 && (
                <div
                  className="absolute inset-0"
                  style={{ backgroundColor: el.backgroundColor, opacity: el.backgroundOpacity }}
                />
              )}
              <div
                style={{
                  fontFamily: el.fontFamily,
                  fontSize: `${fontSizePx}px`,
                  fontWeight: el.bold ? 700 : 400,
                  fontStyle: el.italic ? 'italic' : 'normal',
                  textDecoration: el.underline ? 'underline' : 'none',
                  textAlign: el.align,
                  color: el.color,
                  lineHeight: 1.45,
                  padding: `${Math.max(2, textPaddingPx)}px`,
                }}
                className="relative z-10 w-full h-full whitespace-pre-wrap break-words overflow-hidden"
              >
                {el.content}
              </div>
            </div>
          );
        })}

        {/* Optional single-page slice of 2-page spanned photos (used in Page-by-Page inspection) */}
        {includeSpannedSlice &&
          (activeBook.spannedPhotos ?? [])
            .filter((sp) => sp.leftPageId === page.id || sp.rightPageId === page.id)
            .map((span) => {
              const photo = span.photoId ? photoMap.get(span.photoId) : null;
              if (!photo) return null;
              const isRightHalf = span.rightPageId === page.id;
              const widthPx = span.rect.width * ppi;
              const heightPx = span.rect.height * ppi;
              const leftPx = (span.rect.x - (isRightHalf ? format.trimWidthIn : 0)) * ppi;
              const topPx = span.rect.y * ppi;
              const borderPxNum = span.borderWidthIn > 0 ? Math.max(1, span.borderWidthIn * ppi) : 0;
              const radiusPxNum = span.cornerRadiusIn ? span.cornerRadiusIn * ppi : 0;
              const outerRadiusPx = radiusPxNum > 0 ? `${radiusPxNum}px` : undefined;
              const innerRadiusPx =
                radiusPxNum > 0 ? `${Math.max(0, radiusPxNum - borderPxNum)}px` : undefined;
              const shadowCss =
                span.shadow === 'lifted'
                  ? '0 10px 22px -4px rgba(28, 25, 23, 0.35)'
                  : span.shadow === 'soft'
                  ? '0 4px 12px -2px rgba(28, 25, 23, 0.22)'
                  : undefined;

              const geom = computeVisiblePhotoGeometry(
                widthPx,
                heightPx,
                photo.widthPx,
                photo.heightPx,
                span.zoom,
                span.panX,
                span.panY,
                span.rotation
              );
              if (!geom.hasVisibleArea) return null;

              return (
                <div
                  key={`span-slice-${span.id}`}
                  style={{ left: leftPx, top: topPx, width: widthPx, height: heightPx }}
                  className="absolute z-15 pointer-events-none"
                >
                  <div
                    style={{
                      left: geom.visibleLeft,
                      top: geom.visibleTop,
                      width: geom.visibleWidth,
                      height: geom.visibleHeight,
                      borderRadius: outerRadiusPx,
                      borderWidth: borderPxNum > 0 ? `${borderPxNum}px` : undefined,
                      borderColor: borderPxNum > 0 ? span.borderColor : undefined,
                      borderStyle: borderPxNum > 0 ? 'solid' : undefined,
                      backgroundColor: borderPxNum > 0 ? span.borderColor : undefined,
                      boxShadow: shadowCss,
                    }}
                    className="absolute box-border"
                  >
                    <div
                      className="w-full h-full overflow-hidden relative"
                      style={{ borderRadius: innerRadiusPx }}
                    >
                      <img
                        src={photo.src}
                        alt={photo.filename}
                        className="absolute max-w-none"
                        style={{
                          left: geom.imgLeft - borderPxNum,
                          top: geom.imgTop - borderPxNum,
                          width:
                            Math.abs(span.rotation % 180) === 90 ? geom.imgHeight : geom.imgWidth,
                          height:
                            Math.abs(span.rotation % 180) === 90 ? geom.imgWidth : geom.imgHeight,
                          transform:
                            span.rotation !== 0
                              ? `translate(${
                                  Math.abs(span.rotation % 180) === 90
                                    ? (geom.imgWidth - geom.imgHeight) / 2
                                    : 0
                                }px, ${
                                  Math.abs(span.rotation % 180) === 90
                                    ? (geom.imgHeight - geom.imgWidth) / 2
                                    : 0
                                }px) rotate(${span.rotation}deg)`
                              : undefined,
                          transformOrigin: 'center center',
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}

        {/* Page Number */}
        {page.pageNumber.visible && pageNumber !== null && (
          <div
            style={{
              bottom: format.safeMarginIn * 0.42 * ppi,
              left: side === 'left' ? format.safeMarginIn * 0.72 * ppi : undefined,
              right: side === 'right' ? format.safeMarginIn * 0.72 * ppi : undefined,
              color: theme.textMuted,
              fontFamily: theme.bodyFont,
              fontSize: `${Math.max(9, ppi * 0.135)}px`,
            }}
            className={`absolute font-mono-tabular ${
              page.pageNumber.pinOnTop ? 'z-30 px-1.5 py-0.5 rounded bg-white/75 text-stone-900' : 'z-5'
            }`}
          >
            {pageNumber}
          </div>
        )}

        {/* 7-Position Margin Slots */}
        {slots &&
          (Object.keys(slots) as MarginPosition[]).map((pos) => {
            const cfg = slots[pos];
            if (!cfg || cfg.kind === 'none') return null;
            if (
              cfg.visibilityMode === 'hide-if-photo-covers' &&
              isMarginSlotCoveredByPhoto(page, pos, format.trimWidthIn, format.trimHeightIn, side)
            ) {
              return null;
            }
            const rect = getMarginSlotRect(pos, format.trimWidthIn, format.trimHeightIn, side);
            const fontSizePx = Math.max(8, ((cfg.fontSizePt ?? 9) / 72) * ppi);
            const isVertical = pos === 'outer-side';
            const isVerticalFlourish = isVertical && cfg.kind === 'flourish';
            const justify = pos.endsWith('left')
              ? 'justify-start'
              : pos.endsWith('right')
              ? 'justify-end'
              : 'justify-center';

            return (
              <div
                key={pos}
                style={{
                  left: rect.x * ppi,
                  top: rect.y * ppi,
                  width: rect.width * ppi,
                  height: rect.height * ppi,
                  color: cfg.color ?? theme.textMuted,
                  fontFamily: theme.bodyFont,
                  fontSize: `${fontSizePx}px`,
                  writingMode: isVertical && !isVerticalFlourish ? 'vertical-rl' : undefined,
                  transform:
                    isVertical && !isVerticalFlourish && side === 'left'
                      ? 'rotate(180deg)'
                      : undefined,
                }}
                className={`absolute flex items-center ${justify} ${
                  cfg.visibilityMode === 'always' ? 'z-30' : 'z-15'
                }`}
              >
                {cfg.kind === 'page-number' && pageNumber !== null && (
                  <span className="font-mono-tabular">{pageNumber}</span>
                )}
                {cfg.kind === 'text' && (
                  <span className="truncate opacity-85 tracking-wide">
                    {cfg.text || activeBook.title}
                  </span>
                )}
                {cfg.kind === 'flourish' && (() => {
                  const fl = FLOURISH_LIBRARY[cfg.flourishId ?? 'classic-rule'];
                  return (
                    <svg
                      viewBox={fl.viewBox}
                      style={
                        isVerticalFlourish
                          ? {
                              width: `${Math.max(24, rect.height * ppi * 0.85)}px`,
                              height: `${Math.max(10, rect.width * ppi * 0.85)}px`,
                              transform: side === 'left' ? 'rotate(-90deg)' : 'rotate(90deg)',
                              flexShrink: 0,
                            }
                          : undefined
                      }
                      className={
                        isVerticalFlourish
                          ? 'stroke-current fill-none opacity-85'
                          : 'max-w-full max-h-full stroke-current fill-none opacity-85'
                      }
                      strokeWidth={1.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d={fl.svgPath} />
                    </svg>
                  );
                })()}
              </div>
            );
          })}

        {/* Subtle Center Spine Gutter Shadow */}
        <div
          className={`absolute inset-y-0 w-8 pointer-events-none z-20 ${
            side === 'left' ? 'right-0 book-gutter-left' : 'left-0 book-gutter-right'
          }`}
        />
      </div>
    );
  };

  const renderCleanCover = (ppi: number) => {
    const flapW = coverDims.hasFlaps ? coverDims.flapWidthIn * ppi : 0;
    const panelW = coverDims.frontWidthIn * ppi;
    const spineW = Math.max(22, coverDims.spineWidthIn * ppi);
    const totalWrapW = (coverDims.hasFlaps ? flapW * 2 : 0) + panelW * 2 + spineW;
    const hPx = coverDims.heightIn * ppi;

    const frontPhoto = activeBook.cover.frontPhotoId
      ? photoMap.get(activeBook.cover.frontPhotoId) ?? null
      : null;
    const isStudioCover = (activeBook.cover.coverMode ?? 'studio') === 'studio';
    const studioCfg = getEffectiveCoverStudioConfig(activeBook);
    const studioArchetype = getCoverArchetypeById(studioCfg.archetypeId);
    const studioPalette = resolveCoverStudioPalette(studioArchetype, studioCfg, theme);
    const studioFrontPhoto =
      (studioCfg.photoId ? photoMap.get(studioCfg.photoId) ?? null : null) ?? frontPhoto;
    const effectiveBackPhotoId =
      studioCfg.backPhotoId !== undefined ? studioCfg.backPhotoId : activeBook.cover.backPhotoId;
    const backPhoto = effectiveBackPhotoId ? photoMap.get(effectiveBackPhotoId) ?? null : null;

    if (isStudioCover) {
      return (
        <div
          className="relative flex book-spread-shadow rounded-[3px] overflow-hidden select-none"
          style={{ width: totalWrapW, height: hPx, backgroundColor: studioPalette.boardColor }}
        >
          <CoverStudioFullWrapRenderer
            config={studioCfg}
            formatId={activeBook.formatId}
            coverType={activeBook.coverType}
            bookMeta={{
              title: activeBook.title,
              subtitle: activeBook.subtitle,
              author: activeBook.author,
            }}
            bookCover={{
              spineText: activeBook.cover.spineText,
              spineAllCaps: activeBook.cover.spineAllCaps,
              backBlurb: activeBook.cover.backBlurb,
              frontFlapText: activeBook.cover.frontFlapText,
              backFlapText: activeBook.cover.backFlapText,
              backPhotoId: activeBook.cover.backPhotoId,
            }}
            bookTheme={theme}
            frontPhoto={studioFrontPhoto}
            backPhoto={backPhoto}
            flapWidthPx={flapW}
            panelWidthPx={panelW}
            spineWidthPx={spineW}
            heightPx={hPx}
            hasFlaps={coverDims.hasFlaps}
            showBindingCues
          />
          {(studioCfg.overlayElements?.length ?? 0) > 0 && (
            <CoverManualFrontPanel
              elements={studioCfg.overlayElements ?? []}
              photoMap={photoMap}
              trimWidthIn={coverDims.totalWidthIn}
              trimHeightIn={coverDims.heightIn}
              widthPx={totalWrapW}
              heightPx={hPx}
              backgroundColor="transparent"
              textColor={studioPalette.wrapInkColor}
              interactive={false}
              overlayMode
            />
          )}
        </div>
      );
    }

    // Manual cover mode — converted full-wrap with optional preserved Studio backdrop
    if (activeBook.cover.manual?.wrapElements) {
      const manualBackdrop = activeBook.cover.manual.backdropStudio ?? null;
      const manualBg = activeBook.cover.manual.backgroundColor || activeBook.cover.backgroundColor || theme.coverBg;
      const manualInk = activeBook.cover.manual.textColor || activeBook.cover.textColor || theme.coverText;
      return (
        <div
          className="relative flex book-spread-shadow rounded-[3px] overflow-hidden select-none"
          style={{ width: totalWrapW, height: hPx, backgroundColor: manualBg, color: manualInk }}
        >
          {manualBackdrop && (
            <CoverStudioFullWrapRenderer
              config={manualBackdrop}
              formatId={activeBook.formatId}
              coverType={activeBook.coverType}
              bookMeta={{
                title: activeBook.title,
                subtitle: activeBook.subtitle,
                author: activeBook.author,
              }}
              bookCover={{
                spineText: activeBook.cover.spineText,
                spineAllCaps: activeBook.cover.spineAllCaps,
                backBlurb: activeBook.cover.backBlurb,
                frontFlapText: activeBook.cover.frontFlapText,
                backFlapText: activeBook.cover.backFlapText,
                backPhotoId: activeBook.cover.backPhotoId,
              }}
              bookTheme={theme}
              frontPhoto={null}
              backPhoto={null}
              flapWidthPx={flapW}
              panelWidthPx={panelW}
              spineWidthPx={spineW}
              heightPx={hPx}
              hasFlaps={coverDims.hasFlaps}
              showBindingCues
              backdropOnly
            />
          )}
          <CoverManualFrontPanel
            elements={activeBook.cover.manual.wrapElements}
            photoMap={photoMap}
            trimWidthIn={coverDims.totalWidthIn}
            trimHeightIn={coverDims.heightIn}
            widthPx={totalWrapW}
            heightPx={hPx}
            backgroundColor={manualBackdrop ? 'transparent' : manualBg}
            textColor={manualInk}
            interactive={false}
            overlayMode={Boolean(manualBackdrop)}
          />
        </div>
      );
    }

    // Classic manual cover mode (front panel templates + standard wrap)
    const coverBg = activeBook.cover.backgroundColor || theme.coverBg;
    const coverText = activeBook.cover.textColor
      ? activeBook.cover.textColor
      : resolveReadableWrapInk(coverBg, theme.coverText);
    const spineFontCss = theme.headingFont;

    return (
      <div
        className="flex book-spread-shadow rounded-[3px] overflow-hidden select-none"
        style={{ height: hPx, backgroundColor: coverBg, color: coverText }}
      >
        {coverDims.hasFlaps && (
          <div
            style={{ width: flapW }}
            className="p-5 flex flex-col justify-between border-r border-current/15 text-[10px]"
          >
            <div className="whitespace-pre-wrap opacity-85 leading-relaxed">
              {activeBook.cover.backFlapText}
            </div>
            <span className="text-[9px] uppercase tracking-widest opacity-50">Back Flap</span>
          </div>
        )}

        {/* Back Cover */}
        <div
          style={{ width: panelW }}
          className="relative flex flex-col items-center justify-center p-8 text-center border-r border-current/15 overflow-hidden"
        >
          {backPhoto && (
            <img
              src={backPhoto.src}
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-35"
            />
          )}
          <div className="relative z-10 max-w-xs space-y-2">
            <p className="text-xs leading-relaxed whitespace-pre-wrap opacity-90">
              {activeBook.cover.backBlurb}
            </p>
          </div>
        </div>

        {/* Spine */}
        <div
          data-testid="review-cover-spine"
          style={{ width: spineW, color: coverText }}
          className="flex items-center justify-center border-r border-current/20 bg-black/10 overflow-hidden"
        >
          {(() => {
            const rawManualSpine = activeBook.cover.spineText || activeBook.title || 'Untitled Book';
            const displayManualSpine = activeBook.cover.spineAllCaps
              ? rawManualSpine.toUpperCase()
              : rawManualSpine;
            return (
              <span
                data-testid="review-cover-spine-text"
                style={{
                  writingMode: 'vertical-rl',
                  fontFamily: spineFontCss,
                  color: coverText,
                  lineHeight: 1.35,
                  fontSize: `${computeAutoSpineFontSizePx({
                    text: displayManualSpine,
                    availableHeightPx: hPx * 0.85,
                    spineWidthPx: spineW,
                    unit: Math.max(0.25, Math.min(panelW, hPx) / 360),
                    letterSpacingEm: 0.08,
                  })}px`,
                }}
                className="tracking-wider font-semibold opacity-95 whitespace-nowrap overflow-hidden max-h-[85%] px-0.5"
              >
                {displayManualSpine}
              </span>
            );
          })()}
        </div>

        {/* Front Cover */}
        <div
          style={{ width: panelW, height: hPx }}
          className="relative overflow-hidden shrink-0"
        >
          <CoverManualFrontPanel
            elements={
              activeBook.cover.manual?.frontElements ??
              instantiateCoverManualTemplate(
                'cover-basic-full-bleed',
                coverDims.frontWidthIn,
                coverDims.heightIn,
                theme,
                {
                  title: activeBook.title,
                  subtitle: activeBook.subtitle,
                  author: activeBook.author,
                  photoId: activeBook.cover.frontPhotoId,
                }
              )
            }
            photoMap={photoMap}
            trimWidthIn={coverDims.frontWidthIn}
            trimHeightIn={coverDims.heightIn}
            widthPx={panelW}
            heightPx={hPx}
            backgroundColor={coverBg}
            textColor={coverText}
            interactive={false}
          />
        </div>

        {coverDims.hasFlaps && (
          <div
            style={{ width: flapW }}
            className="p-5 flex flex-col justify-between border-l border-white/15 text-[10px]"
          >
            <div className="whitespace-pre-wrap opacity-85 leading-relaxed">
              {activeBook.cover.frontFlapText}
            </div>
            <span className="text-[9px] uppercase tracking-widest opacity-50">Front Flap</span>
          </div>
        )}
      </div>
    );
  };

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    setExportResult(null);
    setExportProgress({
      stage: 'preparing',
      current: 0,
      total: activeBook.pages.length,
      message: `Preparing "${activeBook.title}"…`,
    });
    setPublishedEditionNum(null);
    try {
      if (markAsEdition) {
        const edNum = await publishEdition(
          editionNotes.trim() || `Exported Edition ${nextEditionNumber} for Blurb`
        );
        setPublishedEditionNum(edNum);
      }
      const res = await lusterClient.exportBlurbPackage(activeBook);
      setExportResult(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setExportError(msg || 'An unexpected error occurred while exporting PDFs.');
      void lusterClient.logError(`PDF Export failed: ${msg}`, err instanceof Error ? err.stack : undefined);
    } finally {
      setExporting(false);
    }
  };

  const currentPreviewSpread =
    spreads.find((s) => s.index === previewSpreadIdx) ?? spreads[0];
  const currentPreviewPos = spreads.findIndex((s) => s.index === currentPreviewSpread?.index);

  const inspectedPage = activeBook.pages[inspectPageIndex] ?? activeBook.pages[0];
  const inspectedPageSummary = inspectedPage
    ? summarizePageInspection(activeBook, inspectedPage, alerts)
    : null;
  const inspectedPageAlerts = inspectedPage
    ? alerts.filter((a) => a.pageId === inspectedPage.id || a.secondaryPageId === inspectedPage.id)
    : [];

  const activeProofEntry = proofreadEntries[proofreadIndex] ?? null;

  const navigatePreviewSpread = (targetIndex: number) => {
    const curPos = spreads.findIndex((s) => s.index === previewSpreadIdx);
    const nextPos = spreads.findIndex((s) => s.index === targetIndex);
    const dir: 'next' | 'prev' | null =
      curPos >= 0 && nextPos >= 0 && nextPos !== curPos
        ? nextPos > curPos
          ? 'next'
          : 'prev'
        : null;
    setPreviewSpreadIdxState(targetIndex);
    setFinalizingPreviewSpreadIndex(targetIndex);
    if (dir) {
      setFlipState((prev) => ({ dir, seq: prev.seq + 1 }));
    }
  };

  useEffect(() => {
    if (activeTab !== 'preview') {
      setSpreadPickerOpen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape' && spreadPickerOpen) {
        setSpreadPickerOpen(false);
        return;
      }
      const pos = spreads.findIndex((s) => s.index === previewSpreadIdx);
      if (e.key === 'ArrowRight' && pos >= 0 && pos < spreads.length - 1) {
        e.preventDefault();
        navigatePreviewSpread(spreads[pos + 1].index);
      } else if (e.key === 'ArrowLeft' && pos > 0) {
        e.preventDefault();
        navigatePreviewSpread(spreads[pos - 1].index);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, previewSpreadIdx, spreads, spreadPickerOpen]);

  // Center the active spread inside the horizontal jump-to-page strip when opened
  useEffect(() => {
    if (spreadPickerOpen && spreadPickerView === 'strip' && activeStripItemRef.current) {
      activeStripItemRef.current.scrollIntoView({
        inline: 'center',
        block: 'nearest',
        behavior: 'auto',
      });
    }
  }, [spreadPickerOpen, spreadPickerView, previewSpreadIdx]);

  const handleBackToEditing = () => {
    const targetSpreadIndex =
      activeTab === 'pages' && inspectedPage
        ? findSpreadIndexForPage(activeBook.pages, inspectedPage.id)
        : currentPreviewSpread?.index ?? -1;
    setFinalizingPreviewSpreadIndex(currentPreviewSpread?.index ?? previewSpreadIdx);
    setActiveSpread(
      targetSpreadIndex,
      activeTab === 'pages' && inspectedPage ? inspectedPage.id : undefined
    );
    setStudioPhase('editing');
  };

  useEffect(() => {
    if (!onRegisterBackToEditing) return;
    onRegisterBackToEditing(handleBackToEditing);
    return () => onRegisterBackToEditing(null);
  });

  useEffect(() => {
    if (!onRegisterJumpToExport) return;
    onRegisterJumpToExport(() => setActiveTab('export'));
    return () => onRegisterJumpToExport(null);
  }, [onRegisterJumpToExport]);

  const renderSpreadMiniThumb = (sp: (typeof spreads)[number], compact = false) => {
    const thumbH = compact ? 52 : 68;
    const aspect = format.trimWidthIn / format.trimHeightIn;
    const singleW = Math.round(thumbH * aspect);
    const thumbW = sp.kind === 'cover' ? Math.round(singleW * 2) : singleW * 2;
    const frontPhoto = activeBook.cover.frontPhotoId
      ? photoMap.get(activeBook.cover.frontPhotoId)
      : null;

    if (sp.kind === 'cover') {
      const studioCfg =
        activeBook.cover.studio ?? createDefaultCoverStudioConfig(activeBook);
      const studioPal = resolveCoverStudioPalette(
        getCoverArchetypeById(studioCfg.archetypeId),
        studioCfg,
        theme
      );
      const coverThumbPhoto =
        (activeBook.cover.coverMode ?? 'studio') === 'studio'
          ? (studioCfg.photoId ? photoMap.get(studioCfg.photoId) : null) ?? frontPhoto
          : frontPhoto;
      return (
        <div
          style={{
            width: thumbW,
            height: thumbH,
            backgroundColor: activeBook.cover.backgroundColor || theme.coverBg,
          }}
          className="relative rounded-[2px] overflow-hidden border border-stone-300/80 flex shrink-0"
        >
          <div className="w-1/2 h-full border-r border-white/20 flex items-center justify-center">
            <span className="text-[7px] uppercase tracking-wider text-white/60">Back</span>
          </div>
          <div
            style={{
              backgroundColor:
                (activeBook.cover.coverMode ?? 'studio') === 'studio'
                  ? studioPal.boardColor
                  : activeBook.cover.backgroundColor || theme.coverBg,
            }}
            className="w-1/2 h-full relative overflow-hidden flex items-end justify-center p-1"
          >
            {coverThumbPhoto && (
              <img
                src={coverThumbPhoto.thumbnailSrc || coverThumbPhoto.src}
                alt=""
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <span className="relative z-10 text-[7px] font-semibold text-white bg-black/50 px-1 rounded truncate max-w-full">
              {activeBook.title}
            </span>
          </div>
        </div>
      );
    }

    const renderMiniPage = (pg: BookPage | null) => {
      if (!pg) {
        return <div style={{ width: singleW, height: thumbH }} className="bg-stone-200/80" />;
      }
      const bgColor =
        pg.background.mode === 'solid' || pg.background.mode === 'texture'
          ? pg.background.color || theme.pageBg
          : theme.pageBg;
      return (
        <div
          style={{ width: singleW, height: thumbH, backgroundColor: bgColor }}
          className="relative overflow-hidden"
        >
          {pg.elements.map((el) => {
            if (el.type === 'photo' && el.photoId) {
              const ph = photoMap.get(el.photoId);
              if (!ph) return null;
              return (
                <img
                  key={el.id}
                  src={ph.thumbnailSrc || ph.src}
                  alt=""
                  style={{
                    left: `${(el.rect.x / format.trimWidthIn) * 100}%`,
                    top: `${(el.rect.y / format.trimHeightIn) * 100}%`,
                    width: `${(el.rect.width / format.trimWidthIn) * 100}%`,
                    height: `${(el.rect.height / format.trimHeightIn) * 100}%`,
                  }}
                  className="absolute object-cover"
                />
              );
            }
            if (el.type === 'text' && el.content.trim()) {
              return (
                <div
                  key={el.id}
                  style={{
                    left: `${(el.rect.x / format.trimWidthIn) * 100}%`,
                    top: `${(el.rect.y / format.trimHeightIn) * 100}%`,
                    width: `${(el.rect.width / format.trimWidthIn) * 100}%`,
                    height: `${Math.max(4, (el.rect.height / format.trimHeightIn) * 100)}%`,
                  }}
                  className="absolute bg-stone-400/35 rounded-[1px]"
                />
              );
            }
            return null;
          })}
        </div>
      );
    };

    const spanOverlays =
      sp.leftPage && sp.rightPage
        ? (activeBook.spannedPhotos ?? []).filter(
            (s) => s.leftPageId === sp.leftPage?.id && s.rightPageId === sp.rightPage?.id
          )
        : [];

    return (
      <div
        style={{ width: thumbW, height: thumbH }}
        className="relative flex rounded-[2px] overflow-hidden border border-stone-300/80 bg-white shrink-0"
      >
        {renderMiniPage(sp.leftPage)}
        <div className="w-px h-full bg-stone-300/70 shrink-0" />
        {renderMiniPage(sp.rightPage)}
        {spanOverlays.map((span) => {
          const ph = span.photoId ? photoMap.get(span.photoId) : null;
          if (!ph) return null;
          return (
            <img
              key={span.id}
              src={ph.thumbnailSrc || ph.src}
              alt=""
              style={{
                left: `${(span.rect.x / (format.trimWidthIn * 2)) * 100}%`,
                top: `${(span.rect.y / format.trimHeightIn) * 100}%`,
                width: `${(span.rect.width / (format.trimWidthIn * 2)) * 100}%`,
                height: `${(span.rect.height / format.trimHeightIn) * 100}%`,
              }}
              className="absolute object-cover"
            />
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-stone-100 overflow-hidden">
      {/* Review Studio Sub-Navigation */}
      <div
        ref={reviewSubBarRef}
        data-review-align={devPrefs.reviewSubBarAlign}
        className={`bg-white border-b border-stone-200 shrink-0 ${
          devPrefs.reviewSubBarAlign === 'active-under-review'
            ? 'relative h-12 px-4 lg:px-6 flex items-center overflow-hidden'
            : 'px-5 py-2.5 flex items-center justify-between gap-4'
        }`}
      >
        <div
          ref={reviewTabsListRef}
          style={
            devPrefs.reviewSubBarAlign === 'active-under-review'
              ? reviewTabsOffsetX !== null
                ? { transform: `translateX(${reviewTabsOffsetX}px)` }
                : { visibility: 'hidden' }
              : undefined
          }
          className={
            devPrefs.reviewSubBarAlign === 'active-under-review'
              ? `absolute left-0 top-1/2 -translate-y-1/2 flex items-center gap-1.5 shrink-0 ${
                  reviewAnimReady ? 'transition-transform duration-200 ease-out' : ''
                }`
              : 'flex items-center gap-1.5 overflow-x-auto'
          }
        >
          {(
            [
              { id: 'preview', label: '1. Full-Res Preview', icon: Eye },
              { id: 'specs', label: '2. Specs Review', icon: ClipboardCheck },
              {
                id: 'pages',
                label: `3. Page Check (${reviewedCount}/${activeBook.pages.length})`,
                icon: BookOpen,
              },
              {
                id: 'proofread',
                label: `4. Spellcheck (${proofreadDoneCount}/${proofreadEntries.length})`,
                icon: SpellCheck,
              },
              {
                id: 'export',
                label: `5. Alerts & Export${errorCount + warningCount > 0 ? ` (${errorCount + warningCount})` : ''}`,
                icon: FileOutput,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  reviewTabBtnRefs.current[t.id] = el;
                }}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-amber-700 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* === TAB 1: FULL-RES CHROME-FREE PREVIEW === */}
      {activeTab === 'preview' && currentPreviewSpread && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="px-5 py-2 bg-stone-50 border-b border-stone-200 flex items-center justify-between text-xs shrink-0">
            <span className="text-stone-600">
              <strong>True Full-Resolution Print Preview</strong> — rendering original full-res
              photos with all editing guides and UI chrome hidden.
            </span>
            <div className="flex items-center gap-3">
              {/* Temporary Dev Dropdown for comparing page-turn animation styles (shown only in Developer Mode) */}
              {devMode && (
                <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border-2 border-dotted border-orange-500 bg-orange-50/85 text-[11px] text-orange-950">
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-orange-500 text-white font-bold tracking-wider">
                    DEV
                  </span>
                  <span className="font-medium">Turn:</span>
                  <select
                    value={flipAnim}
                    onChange={(e) => setFlipAnim(e.target.value as PreviewFlipAnim)}
                    className="px-2 py-0.5 rounded border border-orange-300 bg-white text-[11px] text-stone-800 focus:outline-none focus:border-orange-600 cursor-pointer"
                  >
                    <option value="none">None (Instant)</option>
                    <option value="crossfade">Crossfade (Very Low)</option>
                    <option value="slide">Book Slide (Low)</option>
                    <option value="hinge">Spine Hinge (Low-Med)</option>
                    <option value="paper-curl">3D Paper Flip (Medium)</option>
                  </select>
                </label>
              )}

              <div className="inline-flex items-center gap-1 bg-stone-200/70 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewZoom('fit')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                    previewZoom === 'fit' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                  }`}
                >
                  <Minimize2 className="w-3 h-3" /> Fit Spread
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewZoom('actual')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                    previewZoom === 'actual' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                  }`}
                >
                  <Maximize2 className="w-3 h-3" /> Close-Up (150%)
                </button>
              </div>
            </div>
          </div>

          <div className="relative flex-1 min-h-0 flex flex-col bg-stone-200/60 overflow-hidden">
            <div
              ref={previewContainerRef}
              className="flex-1 overflow-auto studio-scroll flex p-8 pb-20"
            >
              {(() => {
                const targetWIn =
                  currentPreviewSpread.kind === 'cover'
                    ? coverDims.totalWidthIn
                    : format.trimWidthIn * 2;
                const targetHIn =
                  currentPreviewSpread.kind === 'cover'
                    ? coverDims.heightIn
                    : format.trimHeightIn;
                const availW = Math.max(320, previewViewport.width - 72);
                const availH = Math.max(240, previewViewport.height - 112);
                const fitPpi = Math.max(
                  24,
                  Math.min(180, Math.min(availW / targetWIn, availH / targetHIn))
                );
                const ppi = previewZoom === 'actual' ? Math.round(fitPpi * 1.5) : fitPpi;

                const flipClass =
                  !flipState.dir || flipAnim === 'none' || flipAnim === 'paper-curl'
                    ? flipState.dir && flipAnim === 'paper-curl'
                      ? 'preview-anim-crossfade-next'
                      : ''
                    : `preview-anim-${flipAnim}-${flipState.dir}`;

                const renderPaperLeafOverlay = () => {
                  if (flipAnim !== 'paper-curl' || !flipState.dir) return null;
                  const isNext = flipState.dir === 'next';
                  return (
                    <div
                      key={`leaf-${flipState.seq}`}
                      className={`pointer-events-none absolute top-0 bottom-0 w-1/2 z-30 ${
                        isNext
                          ? 'left-1/2 preview-leaf-overlay-next'
                          : 'left-0 preview-leaf-overlay-prev'
                      }`}
                      style={{
                        background: isNext
                          ? 'linear-gradient(to right, rgba(235,230,222,0.95) 0%, rgba(253,252,250,0.98) 18%, rgba(245,241,234,0.94) 100%)'
                          : 'linear-gradient(to left, rgba(235,230,222,0.95) 0%, rgba(253,252,250,0.98) 18%, rgba(245,241,234,0.94) 100%)',
                        backfaceVisibility: 'visible',
                      }}
                    />
                  );
                };

                if (currentPreviewSpread.kind === 'cover') {
                  return (
                    <div key={`flip-${flipState.seq}`} className={`relative m-auto shrink-0 ${flipClass}`}>
                      {renderCleanCover(ppi)}
                      {renderPaperLeafOverlay()}
                    </div>
                  );
                }

                const spreadSpannedPhotos =
                  currentPreviewSpread.leftPage && currentPreviewSpread.rightPage
                    ? (activeBook.spannedPhotos ?? []).filter(
                        (sp) =>
                          sp.leftPageId === currentPreviewSpread.leftPage?.id &&
                          sp.rightPageId === currentPreviewSpread.rightPage?.id
                      )
                    : [];

                return (
                  <div
                    key={`flip-${flipState.seq}`}
                    className={`relative flex m-auto book-spread-shadow rounded-[2px] bg-white overflow-hidden shrink-0 ${flipClass}`}
                  >
                    {renderPaperLeafOverlay()}
                    {renderCleanFullResPage(
                      currentPreviewSpread.leftPage,
                      'left',
                      currentPreviewSpread.leftPageNumber,
                      ppi
                    )}
                    {renderCleanFullResPage(
                      currentPreviewSpread.rightPage,
                      'right',
                      currentPreviewSpread.rightPageNumber,
                      ppi
                    )}

                    {/* Chrome-Free Full-Res 2-Page Spanned Photos Overlay */}
                    {spreadSpannedPhotos.map((span) => {
                      const photo = span.photoId ? photoMap.get(span.photoId) : null;
                      if (!photo) return null;
                      const leftPx = span.rect.x * ppi;
                      const topPx = span.rect.y * ppi;
                      const widthPx = span.rect.width * ppi;
                      const heightPx = span.rect.height * ppi;
                      const borderPxNum =
                        span.borderWidthIn > 0 ? Math.max(1, span.borderWidthIn * ppi) : 0;
                      const radiusPxNum = span.cornerRadiusIn ? span.cornerRadiusIn * ppi : 0;
                      const outerRadiusPx = radiusPxNum > 0 ? `${radiusPxNum}px` : undefined;
                      const innerRadiusPx =
                        radiusPxNum > 0 ? `${Math.max(0, radiusPxNum - borderPxNum)}px` : undefined;
                      const shadowCss =
                        span.shadow === 'lifted'
                          ? '0 10px 22px -4px rgba(28, 25, 23, 0.35)'
                          : span.shadow === 'soft'
                          ? '0 4px 12px -2px rgba(28, 25, 23, 0.22)'
                          : undefined;

                      const geom = computeVisiblePhotoGeometry(
                        widthPx,
                        heightPx,
                        photo.widthPx,
                        photo.heightPx,
                        span.zoom,
                        span.panX,
                        span.panY,
                        span.rotation
                      );
                      if (!geom.hasVisibleArea) return null;

                      return (
                        <div
                          key={span.id}
                          style={{ left: leftPx, top: topPx, width: widthPx, height: heightPx }}
                          className="absolute z-15 pointer-events-none"
                        >
                          <div
                            style={{
                              left: geom.visibleLeft,
                              top: geom.visibleTop,
                              width: geom.visibleWidth,
                              height: geom.visibleHeight,
                              borderRadius: outerRadiusPx,
                              borderWidth: borderPxNum > 0 ? `${borderPxNum}px` : undefined,
                              borderColor: borderPxNum > 0 ? span.borderColor : undefined,
                              borderStyle: borderPxNum > 0 ? 'solid' : undefined,
                              backgroundColor: borderPxNum > 0 ? span.borderColor : undefined,
                              boxShadow: shadowCss,
                            }}
                            className="absolute box-border"
                          >
                            <div
                              className="w-full h-full overflow-hidden relative"
                              style={{ borderRadius: innerRadiusPx }}
                            >
                              <img
                                src={photo.src}
                                alt={photo.filename}
                                className="absolute max-w-none"
                                style={{
                                  left: geom.imgLeft - borderPxNum,
                                  top: geom.imgTop - borderPxNum,
                                  width:
                                    Math.abs(span.rotation % 180) === 90
                                      ? geom.imgHeight
                                      : geom.imgWidth,
                                  height:
                                    Math.abs(span.rotation % 180) === 90
                                      ? geom.imgWidth
                                      : geom.imgHeight,
                                  transform:
                                    span.rotation !== 0
                                      ? `translate(${
                                          Math.abs(span.rotation % 180) === 90
                                            ? (geom.imgWidth - geom.imgHeight) / 2
                                            : 0
                                        }px, ${
                                          Math.abs(span.rotation % 180) === 90
                                            ? (geom.imgHeight - geom.imgWidth) / 2
                                            : 0
                                        }px) rotate(${span.rotation}deg)`
                                      : undefined,
                                  transformOrigin: 'center center',
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* Centered Prev / Next Spread Navigation inside the Preview Area */}
            <div className="pointer-events-none absolute inset-x-0 bottom-3.5 flex justify-center z-30">
              <div className="pointer-events-auto inline-flex items-center gap-1.5 px-2 py-1.5 rounded-full bg-white/95 backdrop-blur-xs border border-stone-300 shadow-md">
                <button
                  type="button"
                  disabled={currentPreviewPos <= 0}
                  onClick={() => navigatePreviewSpread(spreads[currentPreviewPos - 1].index)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full hover:bg-stone-100 disabled:opacity-35 text-xs font-medium text-stone-800 cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev Spread
                </button>
                <div className="w-px h-4 bg-stone-200" />
                <button
                  type="button"
                  disabled={currentPreviewPos >= spreads.length - 1}
                  onClick={() => navigatePreviewSpread(spreads[currentPreviewPos + 1].index)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full hover:bg-stone-100 disabled:opacity-35 text-xs font-medium text-stone-800 cursor-pointer transition-colors"
                >
                  Next Spread <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Spread Jump Popup with Strip / Grid Toggle */}
            {spreadPickerOpen && (
              <>
                <div
                  className="fixed inset-0 z-35"
                  onClick={() => setSpreadPickerOpen(false)}
                />
                <div
                  className={`absolute left-1/2 -translate-x-1/2 bottom-16 z-40 bg-white/98 backdrop-blur-sm border border-stone-300 rounded-2xl shadow-2xl flex flex-col overflow-hidden ${
                    spreadPickerView === 'strip'
                      ? 'w-[min(92vw,980px)] max-h-44'
                      : 'w-[min(92vw,980px)] max-h-[65vh]'
                  }`}
                >
                  <div className="px-3.5 py-2 border-b border-stone-200 bg-stone-50 flex items-center justify-between gap-2 shrink-0">
                    <span className="text-[11px] font-semibold text-stone-700">
                      Jump to Page / Spread ({spreads.length} views)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSpreadPickerView('strip')}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                          spreadPickerView === 'strip'
                            ? 'bg-amber-700 text-white'
                            : 'text-stone-600 hover:bg-stone-200/70'
                        }`}
                      >
                        <GalleryHorizontal className="w-3 h-3" /> Strip
                      </button>
                      <button
                        type="button"
                        onClick={() => setSpreadPickerView('grid')}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                          spreadPickerView === 'grid'
                            ? 'bg-amber-700 text-white'
                            : 'text-stone-600 hover:bg-stone-200/70'
                        }`}
                      >
                        <LayoutGrid className="w-3 h-3" /> Grid
                      </button>
                      <button
                        type="button"
                        onClick={() => setSpreadPickerOpen(false)}
                        className="p-1 rounded hover:bg-stone-200/70 text-stone-500 cursor-pointer ml-1"
                        title="Close"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {spreadPickerView === 'strip' ? (
                    <div className="flex items-center gap-2.5 p-3 overflow-x-auto studio-scroll">
                      {spreads.map((sp) => {
                        const isActive = sp.index === currentPreviewSpread.index;
                        const label =
                          sp.kind === 'cover'
                            ? 'Cover'
                            : sp.kind === 'single-right'
                            ? 'Pg 1'
                            : sp.kind === 'single-left'
                            ? `Pg ${sp.leftPageNumber}`
                            : `${sp.leftPageNumber}–${sp.rightPageNumber}`;
                        return (
                          <button
                            key={sp.index}
                            ref={isActive ? activeStripItemRef : undefined}
                            type="button"
                            onClick={() => {
                              navigatePreviewSpread(sp.index);
                              setSpreadPickerOpen(false);
                            }}
                            className={`flex flex-col items-center gap-1 p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                              isActive
                                ? 'border-amber-600 bg-amber-50 ring-1 ring-amber-500/40'
                                : 'border-stone-200 hover:border-amber-400 hover:bg-stone-50'
                            }`}
                          >
                            {renderSpreadMiniThumb(sp, true)}
                            <span
                              className={`text-[10px] font-mono-tabular ${
                                isActive ? 'font-bold text-amber-900' : 'text-stone-600'
                              }`}
                            >
                              {label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3.5 overflow-y-auto studio-scroll grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                      {spreads.map((sp) => {
                        const isActive = sp.index === currentPreviewSpread.index;
                        const label =
                          sp.kind === 'cover'
                            ? 'Wraparound Cover'
                            : sp.kind === 'single-right'
                            ? 'Page 1'
                            : sp.kind === 'single-left'
                            ? `Page ${sp.leftPageNumber}`
                            : `Pages ${sp.leftPageNumber}–${sp.rightPageNumber}`;
                        return (
                          <button
                            key={sp.index}
                            type="button"
                            onClick={() => {
                              navigatePreviewSpread(sp.index);
                              setSpreadPickerOpen(false);
                            }}
                            className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-colors cursor-pointer ${
                              isActive
                                ? 'border-amber-600 bg-amber-50 ring-1 ring-amber-500/40'
                                : 'border-stone-200 hover:border-amber-400 hover:bg-stone-50'
                            }`}
                          >
                            {renderSpreadMiniThumb(sp, false)}
                            <span
                              className={`text-[11px] font-mono-tabular ${
                                isActive ? 'font-bold text-amber-900' : 'text-stone-700'
                              }`}
                            >
                              {label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Bottom Preview Status & Action Bar */}
          <div className="px-5 py-3 bg-white border-t border-stone-200 grid grid-cols-3 items-center gap-4 shrink-0">
            <div className="text-[11px] text-stone-400">
              Includes {format.bleedIn}" Blurb trim bleed on exported full-bleed photos
            </div>

            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={() => setSpreadPickerOpen((open) => !open)}
                title="Click to jump to any page or spread"
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg text-xs font-mono-tabular transition-colors cursor-pointer ${
                  spreadPickerOpen
                    ? 'bg-amber-100 text-amber-950 ring-1 ring-amber-400'
                    : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                <span className="font-medium">
                  {currentPreviewSpread.kind === 'cover'
                    ? 'Wraparound Cover'
                    : currentPreviewSpread.kind === 'single-right'
                    ? 'Page 1'
                    : currentPreviewSpread.kind === 'single-left'
                    ? `Page ${currentPreviewSpread.leftPageNumber}`
                    : `Pages ${currentPreviewSpread.leftPageNumber}–${currentPreviewSpread.rightPageNumber}`}
                </span>
                <span className="text-stone-400">
                  ({currentPreviewPos + 1} / {spreads.length})
                </span>
              </button>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setActiveTab('specs')}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
              >
                Review Specs <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === TAB 2: SPECS REVIEW SCREEN === */}
      {activeTab === 'specs' && (
        <div className="flex-1 overflow-y-auto studio-scroll p-6">
          <div className="max-w-4xl mx-auto space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-stone-900">
                  Book Specifications Review
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Verify every physical print dimension, cover wrap measurement, and paper choice
                  before generating your Blurb PDFs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCreationDialog('specs')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer shrink-0"
              >
                <Settings2 className="w-3.5 h-3.5 text-amber-700" />
                Edit Specs…
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Book Identity */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                  Book Identity &amp; Edition
                </h3>
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Title</dt>
                    <dd className="font-semibold text-stone-900 text-right">{activeBook.title}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Subtitle</dt>
                    <dd className="text-stone-800 text-right">{activeBook.subtitle || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Author</dt>
                    <dd className="text-stone-800 text-right">{activeBook.author || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Target Edition</dt>
                    <dd className="font-semibold text-amber-900 text-right">
                      Edition {nextEditionNumber}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Theme</dt>
                    <dd className="text-stone-800 text-right">{theme.name}</dd>
                  </div>
                </dl>
              </div>

              {/* Trim & Interior Specs */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                  Trim Size &amp; Interior Pages
                </h3>
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Blurb Format</dt>
                    <dd className="font-semibold text-stone-900 text-right">{format.label}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Trim Dimensions</dt>
                    <dd className="font-mono-tabular text-stone-800">
                      {format.trimWidthIn}" × {format.trimHeightIn}"
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Bleed / Safe Margin / Gutter</dt>
                    <dd className="font-mono-tabular text-stone-800">
                      {format.bleedIn}" / {format.safeMarginIn}" / {format.gutterSafeIn}"
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Total Interior Pages</dt>
                    <dd
                      className={`font-mono-tabular font-semibold ${
                        activeBook.pages.length % 2 === 0 && activeBook.pages.length >= 20
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      }`}
                    >
                      {activeBook.pages.length} pages (
                      {activeBook.pages.length % 2 === 0 ? 'Even ✓' : 'Odd — Blurb requires even'})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Export Resolution &amp; Color</dt>
                    <dd className="font-mono-tabular text-stone-800">300 DPI · sRGB</dd>
                  </div>
                </dl>
              </div>

              {/* Cover & Spine Wrap */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                    Cover &amp; Spine Measurements
                  </h3>
                  <button
                    type="button"
                    onClick={() => setOverrideOpen((v) => !v)}
                    className="text-[11px] font-medium text-amber-800 hover:underline cursor-pointer"
                  >
                    {overrideOpen ? 'Hide Override' : 'Blurb Calculator Override'}
                  </button>
                </div>
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Cover Type</dt>
                    <dd className="font-semibold text-stone-900">
                      {COVER_TYPE_LABELS[activeBook.coverType].label}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Paper Stock</dt>
                    <dd className="text-stone-800">
                      {PAPER_TYPE_SPECS[activeBook.paperType].label}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Calculated Spine Width</dt>
                    <dd className="font-mono-tabular font-semibold text-stone-900">
                      {coverDims.spineWidthIn.toFixed(3)}"
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Total Cover Wrap</dt>
                    <dd className="font-mono-tabular text-stone-800">
                      {coverDims.totalWidthIn.toFixed(3)}" × {coverDims.heightIn.toFixed(3)}"
                    </dd>
                  </div>
                  {coverDims.hasFlaps && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-stone-500">Dust Jacket Flaps</dt>
                      <dd className="font-mono-tabular text-stone-800">
                        {coverDims.flapWidthIn.toFixed(2)}" each
                      </dd>
                    </div>
                  )}
                </dl>

                {overrideOpen && (
                  <div className="pt-3 border-t border-stone-200 space-y-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeBook.coverOverride.enabled}
                        onChange={(e) => updateCoverOverride({ enabled: e.target.checked })}
                        className="accent-amber-700"
                      />
                      Use custom Blurb Cover Calculator dimensions
                    </label>
                    {activeBook.coverOverride.enabled && (
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <label className="space-y-0.5">
                          <span className="text-stone-500">Spine Width (in)</span>
                          <input
                            type="number"
                            step="0.001"
                            value={activeBook.coverOverride.spineWidthIn ?? coverDims.spineWidthIn}
                            onChange={(e) =>
                              updateCoverOverride({ spineWidthIn: Number(e.target.value) })
                            }
                            className="w-full px-2 py-1 rounded border border-stone-300 font-mono"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-stone-500">Total Cover Width (in)</span>
                          <input
                            type="number"
                            step="0.001"
                            value={
                              activeBook.coverOverride.totalCoverWidthIn ?? coverDims.totalWidthIn
                            }
                            onChange={(e) =>
                              updateCoverOverride({ totalCoverWidthIn: Number(e.target.value) })
                            }
                            className="w-full px-2 py-1 rounded border border-stone-300 font-mono"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Content Summary */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                  Content &amp; Readiness Summary
                </h3>
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Photos in Library</dt>
                    <dd className="font-mono-tabular text-stone-800">{activeBook.photos.length}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Text Boxes to Proofread</dt>
                    <dd className="font-mono-tabular text-stone-800">{proofreadEntries.length}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Preflight Errors</dt>
                    <dd
                      className={`font-mono-tabular font-semibold ${
                        errorCount > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {errorCount}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Preflight Warnings</dt>
                    <dd
                      className={`font-mono-tabular font-semibold ${
                        warningCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {warningCount}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActiveTab('pages')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer shadow-xs"
              >
                Continue to Page-by-Page Check
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === TAB 3: PAGE-BY-PAGE STEP-THROUGH INSPECTOR === */}
      {activeTab === 'pages' && inspectedPage && inspectedPageSummary && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Page List */}
          <aside className="w-56 shrink-0 bg-white border-r border-stone-200 overflow-y-auto studio-scroll p-3 space-y-1">
            <div className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
              Pages ({reviewedCount}/{activeBook.pages.length} Reviewed)
            </div>
            {activeBook.pages.map((p, idx) => {
              const isSelected = idx === inspectPageIndex;
              const reviewed = Boolean(reviewedPageIds[p.id]);
              const pageAlertCount = alerts.filter((a) => a.pageId === p.id).length;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setInspectPageIndex(idx)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-amber-100 text-amber-950 font-semibold'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <span className="truncate">
                    Page {idx + 1} · {SECTION_LABELS[p.section]}
                  </span>
                  <span className="inline-flex items-center gap-1 shrink-0">
                    {pageAlertCount > 0 && (
                      <span className="px-1.5 rounded-full bg-amber-200 text-amber-900 text-[10px] font-bold">
                        {pageAlertCount}
                      </span>
                    )}
                    {reviewed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                  </span>
                </button>
              );
            })}
          </aside>

          {/* Center Clean Single-Page Full-Res Preview */}
          <div className="flex-1 flex flex-col items-center justify-center p-6 bg-stone-200/60 overflow-auto">
            <div className="book-spread-shadow rounded-[2px] overflow-hidden bg-white">
              {renderCleanFullResPage(
                inspectedPage,
                (inspectPageIndex + 1) % 2 === 0 ? 'left' : 'right',
                inspectPageIndex + 1,
                56,
                true
              )}
            </div>
          </div>

          {/* Right Page Checklist Card */}
          <aside className="w-80 shrink-0 bg-white border-l border-stone-200 p-5 flex flex-col justify-between overflow-y-auto studio-scroll">
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-stone-900">
                  Page {inspectPageIndex + 1} of {activeBook.pages.length}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  {SECTION_LABELS[inspectedPage.section]} ·{' '}
                  {(inspectPageIndex + 1) % 2 === 0 ? 'Left Page' : 'Right Page'}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-stone-500">Placed Photos</span>
                  <span className="font-mono-tabular font-semibold text-stone-900">
                    {inspectedPageSummary.filledPhotoCount} / {inspectedPageSummary.photoCount}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Lowest DPI on Page</span>
                  <span
                    className={`font-mono-tabular font-semibold ${
                      inspectedPageSummary.minDpi === null
                        ? 'text-stone-400'
                        : inspectedPageSummary.minDpi >= 200
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }`}
                  >
                    {inspectedPageSummary.minDpi ? `${inspectedPageSummary.minDpi} DPI` : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Text Boxes</span>
                  <span className="font-mono-tabular text-stone-800">
                    {inspectedPageSummary.textCount}
                  </span>
                </div>
              </div>

              {inspectedPageAlerts.length > 0 ? (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-stone-800">
                    Alerts on This Page ({inspectedPageAlerts.length})
                  </h4>
                  {inspectedPageAlerts.map((al) => (
                    <div
                      key={al.id}
                      className={`p-2.5 rounded-lg border text-xs space-y-1 ${
                        al.severity === 'error'
                          ? 'bg-red-50 border-red-200 text-red-900'
                          : 'bg-amber-50 border-amber-200 text-amber-950'
                      }`}
                    >
                      <p className="font-semibold">{al.title}</p>
                      <p className="text-[11px] opacity-85">{al.detail}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  No alerts detected on Page {inspectPageIndex + 1}.
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  jumpToEditor(
                    findSpreadIndexForPage(activeBook.pages, inspectedPage.id),
                    inspectedPage.id
                  )
                }
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-amber-700" />
                Edit Page {inspectPageIndex + 1} in Studio
              </button>
            </div>

            <div className="pt-4 border-t border-stone-200 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setReviewedPageIds((prev) => ({
                    ...prev,
                    [inspectedPage.id]: !prev[inspectedPage.id],
                  }));
                  if (
                    !reviewedPageIds[inspectedPage.id] &&
                    inspectPageIndex < activeBook.pages.length - 1
                  ) {
                    setInspectPageIndex((i) => i + 1);
                  }
                }}
                className={`w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                  reviewedPageIds[inspectedPage.id]
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    : 'bg-amber-700 hover:bg-amber-800 text-white'
                }`}
              >
                <Check className="w-4 h-4" />
                {reviewedPageIds[inspectedPage.id]
                  ? 'Reviewed ✓ (Click to Unmark)'
                  : inspectPageIndex < activeBook.pages.length - 1
                  ? 'Mark Reviewed & Next Page'
                  : 'Mark Final Page Reviewed'}
              </button>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={inspectPageIndex <= 0}
                  onClick={() => setInspectPageIndex((i) => Math.max(0, i - 1))}
                  className="flex-1 py-1.5 rounded-lg border border-stone-200 text-xs text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
                >
                  ◀ Prev
                </button>
                <button
                  type="button"
                  disabled={inspectPageIndex >= activeBook.pages.length - 1}
                  onClick={() =>
                    setInspectPageIndex((i) => Math.min(activeBook.pages.length - 1, i + 1))
                  }
                  className="flex-1 py-1.5 rounded-lg border border-stone-200 text-xs text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
                >
                  Next ▶
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* === TAB 4: TEXTBOX-BY-TEXTBOX OS SPELLCHECK PROOFREADER === */}
      {activeTab === 'proofread' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <aside className="w-72 shrink-0 bg-white border-r border-stone-200 overflow-y-auto studio-scroll p-3 space-y-1">
            <div className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
              All Text Boxes ({proofreadDoneCount}/{proofreadEntries.length} Proofread)
            </div>
            {proofreadEntries.map((entry, idx) => {
              const active = idx === proofreadIndex;
              const done = Boolean(proofreadDoneIds[entry.id]);
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setProofreadIndex(idx)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors space-y-0.5 ${
                    active
                      ? 'bg-amber-100 text-amber-950'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold truncate">{entry.label}</span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {entry.isPlaceholder && (
                        <AlertTriangle className="w-3 h-3 text-amber-600" />
                      )}
                      {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 truncate">
                    {entry.content.trim() || '(Empty)'}
                  </p>
                </button>
              );
            })}
          </aside>

          <div className="flex-1 overflow-y-auto studio-scroll p-6">
            {activeProofEntry ? (
              <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-stone-200 shadow-xs p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                      {activeProofEntry.locationLabel} · Box {proofreadIndex + 1} of{' '}
                      {proofreadEntries.length}
                    </span>
                    <h3 className="text-base font-semibold text-stone-900 mt-0.5">
                      {activeProofEntry.label}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      jumpToEditor(
                        activeProofEntry.spreadIndex,
                        activeProofEntry.pageId,
                        activeProofEntry.elementId
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-700 cursor-pointer shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-amber-700" />
                    View on Page
                  </button>
                </div>

                {activeProofEntry.isPlaceholder && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    This text box still contains default placeholder text.
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="proofread-textarea"
                    className="block text-xs font-medium text-stone-600"
                  >
                    OS Spellcheck &amp; Grammar Active — right-click any underlined word for
                    suggestions:
                  </label>
                  <textarea
                    id="proofread-textarea"
                    rows={8}
                    spellCheck={true}
                    value={activeProofEntry.content}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (activeProofEntry.kind === 'cover' && activeProofEntry.coverField) {
                        updateCover({ [activeProofEntry.coverField]: val });
                      } else if (activeProofEntry.pageId && activeProofEntry.elementId) {
                        updateElement(
                          activeProofEntry.pageId,
                          activeProofEntry.elementId,
                          (el) => (el.type === 'text' ? { ...el, content: val } : el),
                          false
                        );
                      }
                    }}
                    placeholder="Empty text box…"
                    className="w-full p-3.5 text-sm leading-relaxed rounded-xl border border-stone-300 bg-stone-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-600/30 resize-y"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={proofreadIndex <= 0}
                      onClick={() => setProofreadIndex((i) => Math.max(0, i - 1))}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
                    >
                      ◀ Previous Box
                    </button>
                    <button
                      type="button"
                      disabled={proofreadIndex >= proofreadEntries.length - 1}
                      onClick={() =>
                        setProofreadIndex((i) => Math.min(proofreadEntries.length - 1, i + 1))
                      }
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
                    >
                      Next Box ▶
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setProofreadDoneIds((prev) => ({
                        ...prev,
                        [activeProofEntry.id]: true,
                      }));
                      if (proofreadIndex < proofreadEntries.length - 1) {
                        setProofreadIndex((i) => i + 1);
                      } else {
                        setActiveTab('export');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    {proofreadIndex < proofreadEntries.length - 1
                      ? 'Mark Proofread & Next'
                      : 'Finish Proofreading → Export'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-center text-xs text-stone-500 py-12">
                No text boxes found in this book.
              </p>
            )}
          </div>
        </div>
      )}

      {/* === TAB 5: UNIFIED ALERTS & EXPORT SETTINGS === */}
      {activeTab === 'export' && (
        <div className="flex-1 overflow-y-auto studio-scroll p-6">
          <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-5 gap-5">
            {/* Left 3 cols: Unified Alerts */}
            <div className="lg:col-span-3 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-stone-900">
                  Preflight Alerts ({alerts.length})
                </h2>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-red-700 font-semibold">{errorCount} errors</span>
                  <span className="text-stone-300">·</span>
                  <span className="text-amber-700 font-semibold">{warningCount} warnings</span>
                </div>
              </div>

              {alerts.length === 0 ? (
                <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-1.5">
                  <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
                  <p className="text-sm font-semibold text-emerald-950">
                    All Preflight Checks Passed!
                  </p>
                  <p className="text-xs text-emerald-800">
                    No low-DPI images, broken links, margin issues, or placeholder text found.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[62vh] overflow-y-auto studio-scroll pr-1">
                  {alerts.map((al) => (
                    <div
                      key={al.id}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                        al.severity === 'error'
                          ? 'bg-red-50/80 border-red-200'
                          : 'bg-amber-50/80 border-amber-200'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {al.severity === 'error' ? (
                          <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-stone-900">{al.title}</p>
                          <p className="text-[11px] text-stone-600 mt-0.5 leading-snug">
                            {al.detail}
                          </p>
                        </div>
                      </div>
                      {typeof al.spreadIndex === 'number' && (
                        <button
                          type="button"
                          onClick={() => jumpToEditor(al.spreadIndex, al.pageId, al.elementId)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-stone-300 hover:border-amber-500 text-[11px] font-medium text-stone-800 cursor-pointer shrink-0"
                        >
                          Fix →
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right 2 cols: Export Settings & Edition Toggle */}
            <div className="lg:col-span-2 space-y-4">
              <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-xs">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-700" />
                  <h3 className="text-sm font-semibold text-stone-900">Blurb Export Settings</h3>
                </div>

                <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-stone-500">Output Target</span>
                    <span className="font-semibold text-stone-800">Blurb PDF-to-Book</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Resolution &amp; Color</span>
                    <span className="font-mono-tabular text-stone-800">300 DPI · sRGB</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Files Generated</span>
                    <span className="text-stone-800">Interior + Wrap Cover</span>
                  </div>
                  <p className="text-[11px] text-stone-500 pt-1 border-t border-stone-200 leading-snug">
                    Full-bleed photos &amp; 2-page spans automatically extend into Blurb&apos;s{' '}
                    {format.bleedIn}&quot; trim bleed. Prior exports are archived in{' '}
                    <span className="font-mono">exports/previous-exports/</span>.
                  </p>
                </div>

                {/* Mark as Nth Edition (Checked by default!) */}
                <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markAsEdition}
                      onChange={(e) => setMarkAsEdition(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-amber-700 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-amber-700" />
                        Mark this export as Edition {nextEditionNumber}
                      </span>
                      <span className="text-[11px] text-amber-900/80 block mt-0.5">
                        Saves a permanent Edition {nextEditionNumber} snapshot in Versions and
                        advances your working draft to Edition {nextEditionNumber + 1}.
                      </span>
                    </div>
                  </label>

                  {markAsEdition && (
                    <input
                      type="text"
                      value={editionNotes}
                      onChange={(e) => setEditionNotes(e.target.value)}
                      placeholder={`Edition ${nextEditionNumber} notes (e.g. Christmas 2026 print)…`}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 bg-white focus:outline-none focus:border-amber-600"
                    />
                  )}
                </div>

                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExport()}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-semibold shadow-sm cursor-pointer transition-colors"
                >
                  <FileOutput className="w-4 h-4" />
                  {exporting
                    ? exportProgress?.stage === 'interior'
                      ? `Exporting Page ${exportProgress.current}/${exportProgress.total}…`
                      : exportProgress?.message || 'Preparing Export…'
                    : markAsEdition
                    ? `Publish Edition ${nextEditionNumber} & Export`
                    : 'Export Blurb Print Package'}
                </button>

                {exporting && exportProgress && (
                  <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-amber-950 font-medium">
                      <span className="truncate">{exportProgress.message}</span>
                      <span className="font-mono-tabular shrink-0 ml-2">
                        {exportProgress.total > 0
                          ? `${Math.min(100, Math.round((exportProgress.current / exportProgress.total) * 100))}%`
                          : '…'}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-amber-200/80 overflow-hidden">
                      <div
                        className="h-full bg-amber-700 transition-all duration-150"
                        style={{
                          width: `${
                            exportProgress.total > 0
                              ? Math.max(4, Math.min(100, Math.round((exportProgress.current / exportProgress.total) * 100)))
                              : 10
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {exportError && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-red-800">
                      <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                      Export Failed
                    </div>
                    <p className="text-[11px] text-red-800/90 break-words">{exportError}</p>
                  </div>
                )}

                {exportResult && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-2">
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      {publishedEditionNum
                        ? `Edition ${publishedEditionNum} Published & Exported!`
                        : 'Blurb PDFs Exported!'}
                    </div>
                    <p className="text-[11px] font-mono text-emerald-800 break-all">
                      Interior: {exportResult.interiorFilename}
                      {exportResult.interiorBytes
                        ? ` (${(exportResult.interiorBytes / (1024 * 1024)).toFixed(1)} MB)`
                        : ''}
                    </p>
                    <p className="text-[11px] font-mono text-emerald-800 break-all">
                      Cover: {exportResult.coverFilename}
                      {exportResult.coverBytes
                        ? ` (${(exportResult.coverBytes / (1024 * 1024)).toFixed(1)} MB)`
                        : ''}
                    </p>
                    {exportResult.interiorPdfPath && (
                      <button
                        type="button"
                        onClick={() => lusterClient.revealInFolder(exportResult.interiorPdfPath!)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Show PDFs in Folder
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
