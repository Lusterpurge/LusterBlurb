import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ImagePlus,
  Type,
  Columns2,
  Link2,
  Move,
  AlertTriangle,
  GripHorizontal,
  Lock,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Sliders,
  Layers,
} from 'lucide-react';
import type {
  BookPage,
  BookProject,
  BookTheme,
  MarginPosition,
  PageElement,
  PhotoAsset,
  PhotoBoxElement,
  RectInches,
  SpreadSlot,
} from '../uiTypes';
import {
  BLURB_FORMATS,
  buildSpreads,
  computeCoverDimensions,
  computeEffectiveDpi,
  computePhotoUsageStats,
  COVER_TYPE_LABELS,
  SECTION_LABELS,
  snapValueIn,
} from '../lib/blurbSpecs';
import {
  clampPhotoPan,
  computeVisiblePhotoGeometry,
  FLOURISH_LIBRARY,
  getMarginSlotRect,
  hasSafeMarginViolation,
  isFrameMoveLocked,
  isMarginSlotCoveredByPhoto,
  isPhotoContentLocked,
  isTextContentLocked,
} from '../lib/editingHelpers';
import { getEffectiveBookTheme } from '../lib/themesAndTemplates';
import { classifySpreadPhotoRect } from '../lib/pageMirroring';
import { resolvePageSectionContextMap } from '../lib/chapterSections';
import {
  computeAutoSpineFontSizePx,
  getCoverArchetypeById,
  getEffectiveCoverMode,
  getEffectiveCoverStudioConfig,
  resolveCoverFontStack,
  resolveCoverStudioPalette,
  resolveReadableWrapInk,
} from '../lib/coverStudioEngine';
import { CoverStudioFullWrapRenderer } from './CoverStudioFullWrapRenderer';
import { CoverManualFrontPanel } from './CoverManualFrontPanel';
import { useDevLayoutPrefs } from '../lib/devLayoutPrefs';
import { useBookStore } from '../store/bookStore';

type CornerHandle = 'nw' | 'ne' | 'sw' | 'se';

interface DragInteraction {
  kind: 'move' | 'resize' | 'pan' | 'pan-spanned' | 'spread-move' | 'spread-resize';
  sourceKind?: 'page' | 'spanned';
  pageId: string;
  elementId: string;
  leftPageId?: string;
  rightPageId?: string;
  corner?: CornerHandle;
  startClientX: number;
  startClientY: number;
  startRect: RectInches;
  startPanX: number;
  startPanY: number;
}

export const SpreadCanvas: React.FC = () => {
  const activeBook = useBookStore((s) => s.activeBook);
  const activeSpreadIndex = useBookStore((s) => s.activeSpreadIndex);
  const activePageId = useBookStore((s) => s.activePageId);
  const selectedElementId = useBookStore((s) => s.selectedElementId);
  const selectedSpannedId = useBookStore((s) => s.selectedSpannedId);
  const zoomMode = useBookStore((s) => s.zoomMode);
  const zoomPercent = useBookStore((s) => s.zoomPercent);
  const showPrintGuides = useBookStore((s) => s.showPrintGuides);
  const scrollWheelMode = useBookStore((s) => s.scrollWheelMode);

  const setActiveSpread = useBookStore((s) => s.setActiveSpread);
  const setActivePage = useBookStore((s) => s.setActivePage);
  const selectElement = useBookStore((s) => s.selectElement);
  const selectSpanned = useBookStore((s) => s.selectSpanned);
  const clearSelection = useBookStore((s) => s.clearSelection);
  const setZoomFit = useBookStore((s) => s.setZoomFit);
  const stepZoom = useBookStore((s) => s.stepZoom);
  const addPhotoBoxToPage = useBookStore((s) => s.addPhotoBoxToPage);
  const addTextBoxToPage = useBookStore((s) => s.addTextBoxToPage);
  const addSpannedPhotoToCurrentSpread = useBookStore((s) => s.addSpannedPhotoToCurrentSpread);
  const assignPhotoToBox = useBookStore((s) => s.assignPhotoToBox);
  const assignPhotoToSpanned = useBookStore((s) => s.assignPhotoToSpanned);
  const swapPhotosBetweenTargets = useBookStore((s) => s.swapPhotosBetweenTargets);
  const updateElement = useBookStore((s) => s.updateElement);
  const updateElementRect = useBookStore((s) => s.updateElementRect);
  const commitPhotoBoxSpreadRect = useBookStore((s) => s.commitPhotoBoxSpreadRect);
  const updateSpanned = useBookStore((s) => s.updateSpanned);
  const updateCover = useBookStore((s) => s.updateCover);
  const selectedCoverElementId = useBookStore((s) => s.selectedCoverElementId);
  const setCoverMode = useBookStore((s) => s.setCoverMode);
  const setCoverStudioOpen = useBookStore((s) => s.setCoverStudioOpen);
  const applyCoverStudio = useBookStore((s) => s.applyCoverStudio);
  const addCoverStudioOverlayPhotoBox = useBookStore((s) => s.addCoverStudioOverlayPhotoBox);
  const addCoverStudioOverlayTextBox = useBookStore((s) => s.addCoverStudioOverlayTextBox);
  const updateCoverStudioOverlayElement = useBookStore((s) => s.updateCoverStudioOverlayElement);
  const placePhotoInCoverStudioOverlayBox = useBookStore((s) => s.placePhotoInCoverStudioOverlayBox);
  const convertCoverStudioToEditable = useBookStore((s) => s.convertCoverStudioToEditable);
  const clearCoverManualBackdrop = useBookStore((s) => s.clearCoverManualBackdrop);
  const selectCoverElement = useBookStore((s) => s.selectCoverElement);
  const addCoverManualPhotoBox = useBookStore((s) => s.addCoverManualPhotoBox);
  const addCoverManualTextBox = useBookStore((s) => s.addCoverManualTextBox);
  const updateCoverManualElement = useBookStore((s) => s.updateCoverManualElement);
  const placePhotoInCoverManualBox = useBookStore((s) => s.placePhotoInCoverManualBox);

  const stageWrapperRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const lastWheelFlipMsRef = useRef<number>(0);
  const [stageSize, setStageSize] = useState({ width: 880, height: 580 });
  const [zoomPillVisible, setZoomPillVisible] = useState(false);
  const zoomPillTimerRef = useRef<number | null>(null);
  const zoomInitRef = useRef(true);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [devLayoutPrefs] = useDevLayoutPrefs();
  const wasTextSelectedBeforeDownRef = useRef<string | null>(null);
  const dragMovedRef = useRef(false);
  const [dragHoverTarget, setDragHoverTarget] = useState<string | null>(null);

  useEffect(() => {
    if (editingTextId && selectedElementId !== editingTextId) {
      setEditingTextId(null);
    }
  }, [selectedElementId, editingTextId]);
  const swapDragRef = useRef<{
    source:
      | { kind: 'page'; pageId: string; elementId: string }
      | { kind: 'spanned'; spannedId: string };
    photo: PhotoAsset;
    startClientX: number;
    startClientY: number;
    active: boolean;
    hoverTarget:
      | { kind: 'page'; pageId: string; elementId: string; hasPhoto: boolean }
      | { kind: 'spanned'; spannedId: string; hasPhoto: boolean }
      | null;
  } | null>(null);
  const [swapGhost, setSwapGhost] = useState<{
    x: number;
    y: number;
    photo: PhotoAsset;
    targetHasPhoto: boolean | null;
  } | null>(null);
  const [snapGuide, setSnapGuide] = useState<{
    pageId: string;
    xIn?: number | null;
    yIn?: number | null;
    xIsSibling?: boolean;
    yIsSibling?: boolean;
  } | null>(null);
  const [spreadSnapGuide, setSpreadSnapGuide] = useState<{
    xIn?: number | null;
    yIn?: number | null;
    xIsSibling?: boolean;
    yIsSibling?: boolean;
  } | null>(null);
  const [livePan, setLivePan] = useState<{
    pageId: string;
    elementId: string;
    panX: number;
    panY: number;
  } | null>(null);
  const [liveSpannedPan, setLiveSpannedPan] = useState<{
    spannedId: string;
    panX: number;
    panY: number;
  } | null>(null);
  const [liveRect, setLiveRect] = useState<{
    pageId: string;
    elementId: string;
    rect: RectInches;
  } | null>(null);
  const [liveSpreadRect, setLiveSpreadRect] = useState<{
    sourceKind: 'page' | 'spanned';
    pageId: string;
    elementId: string;
    leftPageId: string;
    rightPageId: string;
    rect: RectInches;
  } | null>(null);
  const livePanRef = useRef(livePan);
  const liveSpannedPanRef = useRef(liveSpannedPan);
  const liveRectRef = useRef(liveRect);
  const liveSpreadRectRef = useRef(liveSpreadRect);
  const interactionRef = useRef<DragInteraction | null>(null);

  // Measure the outer non-scrolling wrapper so scrollbar appearance never triggers a ResizeObserver shutter loop
  useEffect(() => {
    const el = stageWrapperRef.current;
    if (!el) return;
    const measure = () => {
      const nextW = Math.max(360, el.clientWidth - 64);
      const nextH = Math.max(320, el.clientHeight - 108);
      setStageSize((prev) =>
        Math.abs(prev.width - nextW) <= 1 && Math.abs(prev.height - nextH) <= 1
          ? prev
          : { width: nextW, height: nextH }
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Show the top canvas zoom % pill for 4 seconds whenever zoom changes
  useEffect(() => {
    if (zoomInitRef.current) {
      zoomInitRef.current = false;
      return;
    }
    setZoomPillVisible(true);
    if (zoomPillTimerRef.current !== null) {
      window.clearTimeout(zoomPillTimerRef.current);
    }
    zoomPillTimerRef.current = window.setTimeout(() => {
      setZoomPillVisible(false);
      zoomPillTimerRef.current = null;
    }, 4000);
    return () => {
      if (zoomPillTimerRef.current !== null) {
        window.clearTimeout(zoomPillTimerRef.current);
      }
    };
  }, [zoomPercent, zoomMode]);

  const spreads = useMemo(
    () => (activeBook ? buildSpreads(activeBook.pages) : []),
    [activeBook]
  );

  const currentSpread: SpreadSlot | undefined = useMemo(
    () => spreads.find((sp) => sp.index === activeSpreadIndex) ?? spreads[0],
    [spreads, activeSpreadIndex]
  );

  const photoMap = useMemo(
    () =>
      new Map<string, PhotoAsset>(
        (activeBook?.photos ?? []).map((p) => [p.id, p])
      ),
    [activeBook]
  );

  const usageStats = useMemo(
    () => (activeBook ? computePhotoUsageStats(activeBook) : null),
    [activeBook]
  );

  const pageSectionContexts = useMemo(
    () => (activeBook ? resolvePageSectionContextMap(activeBook.pages) : new Map()),
    [activeBook]
  );

  // Compute physical-to-screen pixelsPerInch * zoom
  const format = activeBook ? BLURB_FORMATS[activeBook.formatId] : BLURB_FORMATS['10x8'];
  const coverDims = activeBook ? computeCoverDimensions(activeBook) : null;

  const isCoverView = currentSpread?.kind === 'cover';
  const totalWidthIn = isCoverView
    ? coverDims?.totalWidthIn ?? format.trimWidthIn * 2 + 0.5
    : format.trimWidthIn * 2;
  const totalHeightIn = isCoverView
    ? coverDims?.heightIn ?? format.trimHeightIn + 0.25
    : format.trimHeightIn;

  const fitPpi = Math.min(
    stageSize.width / totalWidthIn,
    stageSize.height / totalHeightIn
  );
  const effectivePpi =
    zoomMode === 'fit' ? Math.max(24, fitPpi) : Math.max(24, fitPpi * (zoomPercent / 100));

  // Global pointer tracking for smooth drag-move, corner resize, crop pan, and unselected photo swap
  useEffect(() => {
    const isSameSwapTarget = (
      a:
        | { kind: 'page'; pageId: string; elementId: string }
        | { kind: 'spanned'; spannedId: string },
      b:
        | { kind: 'page'; pageId: string; elementId: string }
        | { kind: 'spanned'; spannedId: string }
    ) =>
      a.kind === b.kind &&
      ((a.kind === 'page' && b.kind === 'page' && a.pageId === b.pageId && a.elementId === b.elementId) ||
        (a.kind === 'spanned' && b.kind === 'spanned' && a.spannedId === b.spannedId));

    const hitTestPhotoDropTarget = (
      clientX: number,
      clientY: number,
      source:
        | { kind: 'page'; pageId: string; elementId: string }
        | { kind: 'spanned'; spannedId: string }
    ):
      | { kind: 'page'; pageId: string; elementId: string; hasPhoto: boolean }
      | { kind: 'spanned'; spannedId: string; hasPhoto: boolean }
      | null => {
      const els = document.elementsFromPoint(clientX, clientY);
      for (const node of els) {
        if (!(node instanceof HTMLElement)) continue;
        const dropEl = node.closest<HTMLElement>('[data-photo-drop-kind]');
        if (!dropEl) continue;
        if (dropEl.dataset.photoDropLocked === 'true') continue;
        const kind = dropEl.dataset.photoDropKind;
        const hasPhoto = dropEl.dataset.photoDropHasPhoto === 'true';
        if (kind === 'page' && dropEl.dataset.photoDropPageId && dropEl.dataset.photoDropElId) {
          const candidate = {
            kind: 'page' as const,
            pageId: dropEl.dataset.photoDropPageId,
            elementId: dropEl.dataset.photoDropElId,
            hasPhoto,
          };
          if (!isSameSwapTarget(source, candidate)) return candidate;
        } else if (kind === 'spanned' && dropEl.dataset.photoDropSpannedId) {
          const candidate = {
            kind: 'spanned' as const,
            spannedId: dropEl.dataset.photoDropSpannedId,
            hasPhoto,
          };
          if (!isSameSwapTarget(source, candidate)) return candidate;
        }
      }
      return null;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const swap = swapDragRef.current;
      if (swap) {
        const dist = Math.hypot(e.clientX - swap.startClientX, e.clientY - swap.startClientY);
        if (!swap.active && dist >= 6) {
          swap.active = true;
        }
        if (swap.active) {
          const hit = hitTestPhotoDropTarget(e.clientX, e.clientY, swap.source);
          swap.hoverTarget = hit;
          setDragHoverTarget(
            hit
              ? hit.kind === 'page'
                ? `${hit.pageId}:${hit.elementId}`
                : `span:${hit.spannedId}`
              : null
          );
          setSwapGhost({
            x: e.clientX,
            y: e.clientY,
            photo: swap.photo,
            targetHasPhoto: hit ? hit.hasPhoto : null,
          });
        }
        return;
      }

      const drag = interactionRef.current;
      if (!drag || !activeBook) return;
      const dxPx = e.clientX - drag.startClientX;
      const dyPx = e.clientY - drag.startClientY;
      if (Math.hypot(dxPx, dyPx) > 4) {
        dragMovedRef.current = true;
      }

      if (drag.kind === 'pan') {
        const boxWPx = Math.max(20, drag.startRect.width * effectivePpi);
        const boxHPx = Math.max(20, drag.startRect.height * effectivePpi);
        const rawPanX = drag.startPanX + (dxPx / boxWPx) * 100;
        const rawPanY = drag.startPanY + (dyPx / boxHPx) * 100;
        const pg = activeBook.pages.find((p) => p.id === drag.pageId);
        const el = pg?.elements.find((x) => x.id === drag.elementId && x.type === 'photo');
        const asset = el && el.type === 'photo' && el.photoId ? photoMap.get(el.photoId) : null;
        const clamped =
          el && el.type === 'photo' && asset
            ? clampPhotoPan(
                boxWPx,
                boxHPx,
                asset.widthPx,
                asset.heightPx,
                el.zoom,
                rawPanX,
                rawPanY,
                el.rotation
              )
            : {
                panX: Math.max(-100, Math.min(100, rawPanX)),
                panY: Math.max(-100, Math.min(100, rawPanY)),
              };
        const nextLive = {
          pageId: drag.pageId,
          elementId: drag.elementId,
          panX: Math.round(clamped.panX * 10) / 10,
          panY: Math.round(clamped.panY * 10) / 10,
        };
        livePanRef.current = nextLive;
        setLivePan(nextLive);
        return;
      }

      if (drag.kind === 'pan-spanned') {
        const boxWPx = Math.max(20, drag.startRect.width * effectivePpi);
        const boxHPx = Math.max(20, drag.startRect.height * effectivePpi);
        const rawPanX = drag.startPanX + (dxPx / boxWPx) * 100;
        const rawPanY = drag.startPanY + (dyPx / boxHPx) * 100;
        const sp = activeBook.spannedPhotos.find((x) => x.id === drag.elementId);
        const asset = sp?.photoId ? photoMap.get(sp.photoId) : null;
        const clamped =
          sp && asset
            ? clampPhotoPan(
                boxWPx,
                boxHPx,
                asset.widthPx,
                asset.heightPx,
                sp.zoom,
                rawPanX,
                rawPanY,
                sp.rotation
              )
            : {
                panX: Math.max(-100, Math.min(100, rawPanX)),
                panY: Math.max(-100, Math.min(100, rawPanY)),
              };
        const nextLive = {
          spannedId: drag.elementId,
          panX: Math.round(clamped.panX * 10) / 10,
          panY: Math.round(clamped.panY * 10) / 10,
        };
        liveSpannedPanRef.current = nextLive;
        setLiveSpannedPan(nextLive);
        return;
      }

      const dxIn = dxPx / effectivePpi;
      const dyIn = dyPx / effectivePpi;
      const wIn = format.trimWidthIn;
      const hIn = format.trimHeightIn;

      // Full 2-Page Spread Move / Resize for any photo box (Left, Right, or Spanned)
      if (
        (drag.kind === 'spread-move' || drag.kind === 'spread-resize') &&
        drag.leftPageId &&
        drag.rightPageId &&
        drag.sourceKind
      ) {
        const spreadW = wIn * 2;
        const pageSnapX = [
          0,
          format.safeMarginIn,
          wIn / 2,
          wIn - format.gutterSafeIn,
          wIn, // Center spine fold
          wIn + format.gutterSafeIn,
          wIn * 1.5,
          spreadW - format.safeMarginIn,
          spreadW,
        ];
        const pageSnapY = [0, format.safeMarginIn, hIn / 2, hIn - format.safeMarginIn, hIn];

        const leftPg = activeBook.pages.find((p) => p.id === drag.leftPageId);
        const rightPg = activeBook.pages.find((p) => p.id === drag.rightPageId);
        const siblingSnapX: number[] = [];
        const siblingSnapY: number[] = [];

        if (leftPg) {
          for (const other of leftPg.elements) {
            if (drag.sourceKind === 'page' && drag.pageId === leftPg.id && other.id === drag.elementId) {
              continue;
            }
            siblingSnapX.push(other.rect.x, other.rect.x + other.rect.width / 2, other.rect.x + other.rect.width);
            siblingSnapY.push(other.rect.y, other.rect.y + other.rect.height / 2, other.rect.y + other.rect.height);
          }
        }
        if (rightPg) {
          for (const other of rightPg.elements) {
            if (drag.sourceKind === 'page' && drag.pageId === rightPg.id && other.id === drag.elementId) {
              continue;
            }
            const sx = other.rect.x + wIn;
            siblingSnapX.push(sx, sx + other.rect.width / 2, sx + other.rect.width);
            siblingSnapY.push(other.rect.y, other.rect.y + other.rect.height / 2, other.rect.y + other.rect.height);
          }
        }
        for (const sp of activeBook.spannedPhotos) {
          if (sp.leftPageId !== drag.leftPageId || sp.rightPageId !== drag.rightPageId) continue;
          if (drag.sourceKind === 'spanned' && sp.id === drag.elementId) continue;
          siblingSnapX.push(sp.rect.x, sp.rect.x + sp.rect.width / 2, sp.rect.x + sp.rect.width);
          siblingSnapY.push(sp.rect.y, sp.rect.y + sp.rect.height / 2, sp.rect.y + sp.rect.height);
        }

        const snapTargetsX = [...siblingSnapX, ...pageSnapX];
        const snapTargetsY = [...siblingSnapY, ...pageSnapY];

        if (drag.kind === 'spread-move') {
          const rawX = Math.max(
            -format.bleedIn,
            Math.min(spreadW - drag.startRect.width + format.bleedIn, drag.startRect.x + dxIn)
          );
          const rawY = Math.max(
            -format.bleedIn,
            Math.min(hIn - drag.startRect.height + format.bleedIn, drag.startRect.y + dyIn)
          );

          const snappedLeft = snapValueIn(rawX, snapTargetsX);
          const snappedCenterX = snapValueIn(rawX + drag.startRect.width / 2, snapTargetsX);
          const snappedRight = snapValueIn(rawX + drag.startRect.width, snapTargetsX);
          let finalX = rawX;
          let guideX: number | null = null;
          if (snappedLeft.snappedTo !== null) {
            finalX = snappedLeft.value;
            guideX = snappedLeft.snappedTo;
          } else if (snappedCenterX.snappedTo !== null) {
            finalX = snappedCenterX.value - drag.startRect.width / 2;
            guideX = snappedCenterX.snappedTo;
          } else if (snappedRight.snappedTo !== null) {
            finalX = snappedRight.value - drag.startRect.width;
            guideX = snappedRight.snappedTo;
          }

          const snappedTop = snapValueIn(rawY, snapTargetsY);
          const snappedCenterY = snapValueIn(rawY + drag.startRect.height / 2, snapTargetsY);
          const snappedBottom = snapValueIn(rawY + drag.startRect.height, snapTargetsY);
          let finalY = rawY;
          let guideY: number | null = null;
          if (snappedTop.snappedTo !== null) {
            finalY = snappedTop.value;
            guideY = snappedTop.snappedTo;
          } else if (snappedCenterY.snappedTo !== null) {
            finalY = snappedCenterY.value - drag.startRect.height / 2;
            guideY = snappedCenterY.snappedTo;
          } else if (snappedBottom.snappedTo !== null) {
            finalY = snappedBottom.value - drag.startRect.height;
            guideY = snappedBottom.snappedTo;
          }

          const xIsSibling = guideX !== null && siblingSnapX.some((v) => Math.abs(v - guideX!) < 0.002);
          const yIsSibling = guideY !== null && siblingSnapY.some((v) => Math.abs(v - guideY!) < 0.002);
          setSpreadSnapGuide({ xIn: guideX, yIn: guideY, xIsSibling, yIsSibling });

          const nextSpread = {
            sourceKind: drag.sourceKind,
            pageId: drag.pageId,
            elementId: drag.elementId,
            leftPageId: drag.leftPageId,
            rightPageId: drag.rightPageId,
            rect: {
              ...drag.startRect,
              x: Number(finalX.toFixed(3)),
              y: Number(finalY.toFixed(3)),
            },
          };
          liveSpreadRectRef.current = nextSpread;
          setLiveSpreadRect(nextSpread);
          return;
        }

        // spread-resize
        if (drag.corner) {
          const minSize = 0.6;
          let { x, y, width, height } = drag.startRect;
          let guideX: number | null = null;
          let guideY: number | null = null;

          if (drag.corner.includes('e')) {
            const clampedRight = Math.min(spreadW + format.bleedIn, x + Math.max(minSize, width + dxIn));
            const rightSnap = snapValueIn(clampedRight, snapTargetsX);
            width = Math.max(minSize, rightSnap.value - x);
            if (rightSnap.snappedTo !== null) guideX = rightSnap.snappedTo;
          }
          if (drag.corner.includes('w')) {
            const newX = Math.max(-format.bleedIn, Math.min(x + width - minSize, x + dxIn));
            const leftSnap = snapValueIn(newX, snapTargetsX);
            width = width + (x - leftSnap.value);
            x = leftSnap.value;
            if (leftSnap.snappedTo !== null) guideX = leftSnap.snappedTo;
          }
          if (drag.corner.includes('s')) {
            const clampedBottom = Math.min(hIn + format.bleedIn, y + Math.max(minSize, height + dyIn));
            const bottomSnap = snapValueIn(clampedBottom, snapTargetsY);
            height = Math.max(minSize, bottomSnap.value - y);
            if (bottomSnap.snappedTo !== null) guideY = bottomSnap.snappedTo;
          }
          if (drag.corner.includes('n')) {
            const newY = Math.max(-format.bleedIn, Math.min(y + height - minSize, y + dyIn));
            const topSnap = snapValueIn(newY, snapTargetsY);
            height = height + (y - topSnap.value);
            y = topSnap.value;
            if (topSnap.snappedTo !== null) guideY = topSnap.snappedTo;
          }

          const xIsSibling = guideX !== null && siblingSnapX.some((v) => Math.abs(v - guideX!) < 0.002);
          const yIsSibling = guideY !== null && siblingSnapY.some((v) => Math.abs(v - guideY!) < 0.002);
          setSpreadSnapGuide({ xIn: guideX, yIn: guideY, xIsSibling, yIsSibling });

          const nextSpread = {
            sourceKind: drag.sourceKind,
            pageId: drag.pageId,
            elementId: drag.elementId,
            leftPageId: drag.leftPageId,
            rightPageId: drag.rightPageId,
            rect: {
              x: Number(x.toFixed(3)),
              y: Number(y.toFixed(3)),
              width: Number(Math.max(minSize, width).toFixed(3)),
              height: Number(Math.max(minSize, height).toFixed(3)),
            },
          };
          liveSpreadRectRef.current = nextSpread;
          setLiveSpreadRect(nextSpread);
          return;
        }
      }

      const pageSnapX = [0, format.safeMarginIn, format.gutterSafeIn, wIn / 2, wIn - format.safeMarginIn, wIn - format.gutterSafeIn, wIn];
      const pageSnapY = [0, format.safeMarginIn, hIn / 2, hIn - format.safeMarginIn, hIn];

      // Gather sibling element edges & centers for magnetic smart alignment guides
      const currentPage = activeBook.pages.find((p) => p.id === drag.pageId);
      const siblingSnapX: number[] = [];
      const siblingSnapY: number[] = [];
      if (currentPage) {
        for (const other of currentPage.elements) {
          if (other.id === drag.elementId) continue;
          siblingSnapX.push(
            other.rect.x,
            other.rect.x + other.rect.width / 2,
            other.rect.x + other.rect.width
          );
          siblingSnapY.push(
            other.rect.y,
            other.rect.y + other.rect.height / 2,
            other.rect.y + other.rect.height
          );
        }
      }
      const snapTargetsX = [...siblingSnapX, ...pageSnapX];
      const snapTargetsY = [...siblingSnapY, ...pageSnapY];

      if (drag.kind === 'move') {
        const rawX = Math.max(-format.bleedIn, Math.min(wIn - drag.startRect.width + format.bleedIn, drag.startRect.x + dxIn));
        const rawY = Math.max(-format.bleedIn, Math.min(hIn - drag.startRect.height + format.bleedIn, drag.startRect.y + dyIn));

        const snappedLeft = snapValueIn(rawX, snapTargetsX);
        const snappedCenterX = snapValueIn(rawX + drag.startRect.width / 2, snapTargetsX);
        const snappedRight = snapValueIn(rawX + drag.startRect.width, snapTargetsX);
        let finalX = rawX;
        let guideX: number | null = null;
        if (snappedLeft.snappedTo !== null) {
          finalX = snappedLeft.value;
          guideX = snappedLeft.snappedTo;
        } else if (snappedCenterX.snappedTo !== null) {
          finalX = snappedCenterX.value - drag.startRect.width / 2;
          guideX = snappedCenterX.snappedTo;
        } else if (snappedRight.snappedTo !== null) {
          finalX = snappedRight.value - drag.startRect.width;
          guideX = snappedRight.snappedTo;
        }

        const snappedTop = snapValueIn(rawY, snapTargetsY);
        const snappedCenterY = snapValueIn(rawY + drag.startRect.height / 2, snapTargetsY);
        const snappedBottom = snapValueIn(rawY + drag.startRect.height, snapTargetsY);
        let finalY = rawY;
        let guideY: number | null = null;
        if (snappedTop.snappedTo !== null) {
          finalY = snappedTop.value;
          guideY = snappedTop.snappedTo;
        } else if (snappedCenterY.snappedTo !== null) {
          finalY = snappedCenterY.value - drag.startRect.height / 2;
          guideY = snappedCenterY.snappedTo;
        } else if (snappedBottom.snappedTo !== null) {
          finalY = snappedBottom.value - drag.startRect.height;
          guideY = snappedBottom.snappedTo;
        }

        const xIsSibling = guideX !== null && siblingSnapX.some((v) => Math.abs(v - guideX!) < 0.002);
        const yIsSibling = guideY !== null && siblingSnapY.some((v) => Math.abs(v - guideY!) < 0.002);
        setSnapGuide({ pageId: drag.pageId, xIn: guideX, yIn: guideY, xIsSibling, yIsSibling });

        const nextLiveRect = {
          pageId: drag.pageId,
          elementId: drag.elementId,
          rect: {
            ...drag.startRect,
            x: Number(finalX.toFixed(3)),
            y: Number(finalY.toFixed(3)),
          },
        };
        liveRectRef.current = nextLiveRect;
        setLiveRect(nextLiveRect);
      } else if (drag.kind === 'resize' && drag.corner) {
        const draggedEl = activeBook.pages
          .find((p) => p.id === drag.pageId)
          ?.elements.find((item) => item.id === drag.elementId);
        const minWidth = 0.6;
        const minHeight = draggedEl?.type === 'text' ? 0.32 : 0.6;
        let { x, y, width, height } = drag.startRect;
        let guideX: number | null = null;
        let guideY: number | null = null;

        if (drag.corner.includes('e')) {
          const rightSnap = snapValueIn(x + Math.max(minWidth, width + dxIn), snapTargetsX);
          width = Math.max(minWidth, rightSnap.value - x);
          if (rightSnap.snappedTo !== null) guideX = rightSnap.snappedTo;
        }
        if (drag.corner.includes('w')) {
          const newX = Math.min(x + width - minWidth, x + dxIn);
          const leftSnap = snapValueIn(newX, snapTargetsX);
          width = width + (x - leftSnap.value);
          x = leftSnap.value;
          if (leftSnap.snappedTo !== null) guideX = leftSnap.snappedTo;
        }
        if (drag.corner.includes('s')) {
          const bottomSnap = snapValueIn(y + Math.max(minHeight, height + dyIn), snapTargetsY);
          height = Math.max(minHeight, bottomSnap.value - y);
          if (bottomSnap.snappedTo !== null) guideY = bottomSnap.snappedTo;
        }
        if (drag.corner.includes('n')) {
          const newY = Math.min(y + height - minHeight, y + dyIn);
          const topSnap = snapValueIn(newY, snapTargetsY);
          height = height + (y - topSnap.value);
          y = topSnap.value;
          if (topSnap.snappedTo !== null) guideY = topSnap.snappedTo;
        }

        const xIsSibling = guideX !== null && siblingSnapX.some((v) => Math.abs(v - guideX!) < 0.002);
        const yIsSibling = guideY !== null && siblingSnapY.some((v) => Math.abs(v - guideY!) < 0.002);
        setSnapGuide({ pageId: drag.pageId, xIn: guideX, yIn: guideY, xIsSibling, yIsSibling });

        const nextLiveRect = {
          pageId: drag.pageId,
          elementId: drag.elementId,
          rect: {
            x: Number(x.toFixed(3)),
            y: Number(y.toFixed(3)),
            width: Number(Math.max(minWidth, width).toFixed(3)),
            height: Number(Math.max(minHeight, height).toFixed(3)),
          },
        };
        liveRectRef.current = nextLiveRect;
        setLiveRect(nextLiveRect);
      }
    };

    const handlePointerUp = () => {
      const swap = swapDragRef.current;
      if (swap) {
        swapDragRef.current = null;
        setSwapGhost(null);
        setDragHoverTarget(null);
        if (swap.active && swap.hoverTarget) {
          swapPhotosBetweenTargets(swap.source, swap.hoverTarget);
        }
        return;
      }

      if (livePanRef.current) {
        const committed = livePanRef.current;
        livePanRef.current = null;
        setLivePan(null);
        updateElement(
          committed.pageId,
          committed.elementId,
          (el) =>
            el.type === 'photo'
              ? { ...el, panX: committed.panX, panY: committed.panY }
              : el,
          false
        );
      }
      if (liveSpannedPanRef.current) {
        const committed = liveSpannedPanRef.current;
        liveSpannedPanRef.current = null;
        setLiveSpannedPan(null);
        updateSpanned(
          committed.spannedId,
          { panX: committed.panX, panY: committed.panY },
          false
        );
      }
      if (liveSpreadRectRef.current) {
        const committed = liveSpreadRectRef.current;
        liveSpreadRectRef.current = null;
        setLiveSpreadRect(null);
        commitPhotoBoxSpreadRect(
          committed.sourceKind === 'spanned'
            ? { kind: 'spanned', spannedId: committed.elementId }
            : { kind: 'page', pageId: committed.pageId, elementId: committed.elementId },
          committed.rect,
          committed.leftPageId,
          committed.rightPageId
        );
      }
      if (liveRectRef.current) {
        const committed = liveRectRef.current;
        liveRectRef.current = null;
        setLiveRect(null);
        updateElementRect(committed.pageId, committed.elementId, committed.rect, true);
      }
      if (interactionRef.current) {
        interactionRef.current = null;
        setSnapGuide(null);
        setSpreadSnapGuide(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [
    activeBook,
    commitPhotoBoxSpreadRect,
    effectivePpi,
    format,
    swapPhotosBetweenTargets,
    updateElement,
    updateElementRect,
    updateSpanned,
  ]);

  if (!activeBook || !currentSpread) return null;
  const theme = getEffectiveBookTheme(activeBook);

  const targetPageForAdd =
    (currentSpread.leftPage?.id === activePageId
      ? currentSpread.leftPage
      : currentSpread.rightPage?.id === activePageId
      ? currentSpread.rightPage
      : currentSpread.leftPage ?? currentSpread.rightPage) ?? null;

  const spreadSpannedPhotos =
    currentSpread.kind === 'spread' && currentSpread.leftPage && currentSpread.rightPage
      ? activeBook.spannedPhotos.filter(
          (sp) =>
            sp.leftPageId === currentSpread.leftPage!.id &&
            sp.rightPageId === currentSpread.rightPage!.id
        )
      : [];

  // Linked highlight helper
  const activePageObj = activeBook.pages.find((p) => p.id === activePageId);
  const selectedElObj = activePageObj?.elements.find((e) => e.id === selectedElementId);
  const linkedPartnerId =
    selectedElObj?.type === 'photo'
      ? selectedElObj.linkedCaptionId
      : selectedElObj?.type === 'text'
      ? selectedElObj.linkedPhotoBoxId
      : undefined;

  const renderPageBackground = (page: BookPage) => {
    const bgPhoto = page.background.photoId
      ? photoMap.get(page.background.photoId)
      : null;

    return (
      <>
        <div
          className={`absolute inset-0 pointer-events-none ${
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
            src={bgPhoto.previewSrc || bgPhoto.src}
            alt="Full-bleed page background"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            style={{ opacity: page.background.photoOpacity ?? 0.25 }}
          />
        )}
      </>
    );
  };

  const renderPrintGuides = (side: 'left' | 'right') => {
    if (!showPrintGuides) return null;
    const bleedPx = format.bleedIn * effectivePpi;
    const outerSafePx = format.safeMarginIn * effectivePpi;
    const gutterSafePx = format.gutterSafeIn * effectivePpi;
    const leftSafe = side === 'left' ? outerSafePx : gutterSafePx;
    const rightSafe = side === 'left' ? gutterSafePx : outerSafePx;

    return (
      <div className="absolute inset-0 pointer-events-none z-30">
        {/* Red Bleed Line (outside trim by 0.125") */}
        <div
          className="absolute border border-dashed border-red-500/80"
          style={{
            top: -bleedPx,
            bottom: -bleedPx,
            left: side === 'left' ? -bleedPx : 0,
            right: side === 'right' ? -bleedPx : 0,
          }}
        />
        {/* Dark Trim Line */}
        <div className="absolute inset-0 border border-stone-900/55" />
        {/* Blue Safe Margin & Gutter Zone */}
        <div
          className="absolute border border-dashed border-sky-500/75"
          style={{
            top: outerSafePx,
            bottom: outerSafePx,
            left: leftSafe,
            right: rightSafe,
          }}
        />
        {/* Shaded Gutter Zone */}
        <div
          className="absolute top-0 bottom-0 bg-sky-500/8"
          style={
            side === 'left'
              ? { right: 0, width: gutterSafePx }
              : { left: 0, width: gutterSafePx }
          }
        />
      </div>
    );
  };

  const renderElement = (page: BookPage, el: PageElement, side: 'left' | 'right') => {
    const isSelected = selectedElementId === el.id && activePageId === page.id;
    const isLinkedPartner = linkedPartnerId === el.id && activePageId === page.id;
    const frameLocked = isFrameMoveLocked(activeBook.locks, page, el);
    const photoLocked = isPhotoContentLocked(activeBook.locks, page, el);
    const textLocked = isTextContentLocked(activeBook.locks, page, el);
    const activeRect =
      liveRect && liveRect.pageId === page.id && liveRect.elementId === el.id
        ? liveRect.rect
        : el.rect;
    const leftPx = activeRect.x * effectivePpi;
    const topPx = activeRect.y * effectivePpi;
    const widthPx = activeRect.width * effectivePpi;
    const heightPx = activeRect.height * effectivePpi;

    const canDragAcrossSpread =
      el.type === 'photo' &&
      currentSpread.kind === 'spread' &&
      Boolean(currentSpread.leftPage && currentSpread.rightPage);

    const isBeingSpreadDragged =
      liveSpreadRect !== null &&
      liveSpreadRect.sourceKind === 'page' &&
      liveSpreadRect.pageId === page.id &&
      liveSpreadRect.elementId === el.id;

    const startBoxDrag = (
      e: React.PointerEvent,
      kind: 'move' | 'resize' | 'pan',
      corner?: CornerHandle
    ) => {
      e.stopPropagation();
      selectElement(page.id, el.id);
      if ((kind === 'move' || kind === 'resize') && frameLocked) return;
      if (kind === 'pan' && photoLocked) return;

      if (canDragAcrossSpread && (kind === 'move' || kind === 'resize')) {
        const spreadStartRect: RectInches = {
          ...el.rect,
          x: side === 'right' ? el.rect.x + format.trimWidthIn : el.rect.x,
        };
        interactionRef.current = {
          kind: kind === 'move' ? 'spread-move' : 'spread-resize',
          sourceKind: 'page',
          pageId: page.id,
          elementId: el.id,
          leftPageId: currentSpread.leftPage!.id,
          rightPageId: currentSpread.rightPage!.id,
          corner,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startRect: spreadStartRect,
          startPanX: el.type === 'photo' ? el.panX : 0,
          startPanY: el.type === 'photo' ? el.panY : 0,
        };
        return;
      }

      interactionRef.current = {
        kind,
        pageId: page.id,
        elementId: el.id,
        corner,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startRect: { ...el.rect },
        startPanX: el.type === 'photo' ? el.panX : 0,
        startPanY: el.type === 'photo' ? el.panY : 0,
      };
    };

    if (el.type === 'photo') {
      const photo = el.photoId ? photoMap.get(el.photoId) : null;
      const isPanningThis =
        livePan !== null && livePan.pageId === page.id && livePan.elementId === el.id;
      const activePanX = isPanningThis ? livePan!.panX : el.panX;
      const activePanY = isPanningThis ? livePan!.panY : el.panY;
      const dpi = computeEffectiveDpi(photo, activeRect, el.zoom, el.rotation);
      const photoUsageCount = photo && usageStats ? usageStats.countByPhotoId[photo.id] ?? 0 : 0;
      const isDuplicateOnCanvas = photoUsageCount > 1;
      const isDropHover = dragHoverTarget === `${page.id}:${el.id}`;
      const borderPxNum = el.borderWidthIn > 0 ? Math.max(1, el.borderWidthIn * effectivePpi) : 0;
      const radiusPxNum = el.cornerRadiusIn ? el.cornerRadiusIn * effectivePpi : 0;
      const outerRadiusPx = radiusPxNum > 0 ? `${radiusPxNum}px` : undefined;
      const innerRadiusPx =
        radiusPxNum > 0 ? `${Math.max(0, radiusPxNum - borderPxNum)}px` : undefined;
      // Defer heavy shadow rendering during active pointer pan for 60-120fps responsiveness
      const shadowCss = isPanningThis
        ? undefined
        : el.shadow === 'lifted'
        ? '0 10px 22px -4px rgba(28, 25, 23, 0.35)'
        : el.shadow === 'soft'
        ? '0 4px 12px -2px rgba(28, 25, 23, 0.22)'
        : undefined;

      const geom = photo
        ? computeVisiblePhotoGeometry(
            widthPx,
            heightPx,
            photo.widthPx,
            photo.heightPx,
            el.zoom,
            activePanX,
            activePanY,
            el.rotation
          )
        : null;

      return (
        <div
          key={el.id}
          data-testid={`photo-box-${el.id}`}
          data-photo-drop-kind="page"
          data-photo-drop-page-id={page.id}
          data-photo-drop-el-id={el.id}
          data-photo-drop-locked={photoLocked ? 'true' : 'false'}
          data-photo-drop-has-photo={photo ? 'true' : 'false'}
          style={{
            left: leftPx,
            top: topPx,
            width: widthPx,
            height: heightPx,
            opacity: isBeingSpreadDragged ? 0 : 1,
            pointerEvents: isBeingSpreadDragged ? 'none' : undefined,
          }}
          onPointerDown={(e) => {
            if (photo && !isSelected) {
              // Unselected photo box: click selects it; dragging swaps/moves photo onto another box
              e.stopPropagation();
              if (!photoLocked) {
                swapDragRef.current = {
                  source: { kind: 'page', pageId: page.id, elementId: el.id },
                  photo,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  active: false,
                  hoverTarget: null,
                };
              }
              return;
            }
            startBoxDrag(e, photo ? 'pan' : 'move');
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (!photo || photoLocked) return;
            // Double-click recenters photo inside the box (fitting box edges cleanly when zoom >= 1)
            updateElement(
              page.id,
              el.id,
              (item) => (item.type === 'photo' ? { ...item, panX: 0, panY: 0 } : item),
              false
            );
          }}
          onClick={(e) => {
            e.stopPropagation();
            selectElement(page.id, el.id);
          }}
          onDragOver={(e) => {
            if (photoLocked) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            setDragHoverTarget(`${page.id}:${el.id}`);
          }}
          onDragLeave={() => setDragHoverTarget(null)}
          onDrop={(e) => {
            e.preventDefault();
            setDragHoverTarget(null);
            if (photoLocked) return;
            const photoId =
              e.dataTransfer.getData('application/x-luster-photo-id') ||
              e.dataTransfer.getData('text/plain');
            if (photoId && photoMap.has(photoId)) {
              assignPhotoToBox(page.id, el.id, photoId);
              selectElement(page.id, el.id);
            }
          }}
          className={`absolute group transition-shadow ${
            frameLocked && photoLocked
              ? 'cursor-default'
              : photo
              ? isSelected
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-pointer'
              : 'cursor-move'
          } ${
            isDropHover
              ? 'ring-3 ring-amber-500 ring-offset-1 z-20'
              : isSelected
              ? 'ring-2 ring-amber-600 z-20'
              : isLinkedPartner
              ? 'ring-2 ring-amber-400/80 ring-dashed z-10'
              : 'hover:ring-1 hover:ring-amber-500/60 z-10'
          }`}
        >
          {photo && geom && geom.hasVisibleArea ? (
            /* Smart Visible-Portion Wrapper: border, corner radius & shadow hug strictly the visible photo */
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
                  src={photo.previewSrc || photo.src}
                  alt={photo.filename}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="absolute select-none pointer-events-none max-w-none"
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
          ) : (
            <div
              style={{
                borderRadius: outerRadiusPx,
                borderWidth: borderPxNum > 0 ? `${borderPxNum}px` : undefined,
                borderColor: borderPxNum > 0 ? el.borderColor : undefined,
                borderStyle: borderPxNum > 0 ? 'solid' : undefined,
              }}
              className="w-full h-full flex flex-col items-center justify-center p-2 text-center border border-dashed border-stone-400/80 bg-stone-100/90 text-stone-500 overflow-hidden"
            >
              <ImagePlus className="w-5 h-5 mb-1 text-stone-400" />
              <span className="text-[11px] font-medium leading-tight">
                {photo ? 'Photo panned outside box' : 'Drop photo here'}
              </span>
            </div>
          )}

          {/* On-Canvas Alert Badges (Low DPI & Duplicate) */}
          <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 pointer-events-none z-20">
            {isDuplicateOnCanvas && (
              <div
                title={`Duplicate photo: placed ${photoUsageCount} times in this book`}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/95 text-stone-950 text-[10px] font-bold font-mono-tabular shadow-xs"
              >
                <AlertTriangle className="w-2.5 h-2.5" />
                {photoUsageCount}×
              </div>
            )}
            {photo && dpi.rating === 'low' && (
              <div
                title={`Low Print Quality: ${dpi.dpi} DPI`}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-600/90 text-white text-[10px] font-semibold font-mono-tabular shadow-xs"
              >
                <AlertTriangle className="w-2.5 h-2.5" />
                {dpi.dpi} DPI
              </div>
            )}
          </div>

          {/* Linked caption indicator */}
          {el.linkedCaptionId && (isSelected || isLinkedPartner) && (
            <div className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-700/90 text-white text-[10px] font-medium pointer-events-none z-20">
              <Link2 className="w-2.5 h-2.5" />
              Linked Caption
            </div>
          )}

          {/* Lock badge */}
          {(el.locked || (isSelected && frameLocked)) && (
            <div
              title="Locked"
              className="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-900/80 text-white pointer-events-none shadow-xs z-20"
            >
              <Lock className="w-2.5 h-2.5" />
            </div>
          )}

          {/* Selection Move Handle & Corner Resize Handles */}
          {isSelected && !frameLocked && (
            <>
              <button
                type="button"
                aria-label="Drag to move photo box"
                onPointerDown={(e) => startBoxDrag(e, 'move')}
                className="absolute -top-6 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-700 text-white text-[10px] font-medium shadow-sm cursor-move whitespace-nowrap"
              >
                <Move className="w-2.5 h-2.5" />
                Move · {el.rect.width.toFixed(1)}"×{el.rect.height.toFixed(1)}"
              </button>

              {(['nw', 'ne', 'sw', 'se'] as CornerHandle[]).map((corner) => (
                <button
                  key={corner}
                  type="button"
                  aria-label={`Resize photo box ${corner}`}
                  onPointerDown={(e) => startBoxDrag(e, 'resize', corner)}
                  className={`absolute w-3 h-3 rounded-full bg-white border-2 border-amber-700 shadow-xs ${
                    corner === 'nw'
                      ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                      : corner === 'ne'
                      ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                      : corner === 'sw'
                      ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                      : '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                  }`}
                />
              ))}
            </>
          )}
        </div>
      );
    }

    // Text Box Element
    const isEditing = editingTextId === el.id && !textLocked;
    const fontSizePx = Math.max(8, (el.fontSizePt / 72) * effectivePpi);
    const textPaddingPx = (el.paddingIn ?? 0.04) * effectivePpi;
    const textBorderPx =
      el.borderWidthIn && el.borderWidthIn > 0
        ? Math.max(1, el.borderWidthIn * effectivePpi)
        : 0;
    const marginViolation = hasSafeMarginViolation(
      el,
      format.trimWidthIn,
      format.trimHeightIn,
      format.safeMarginIn,
      format.gutterSafeIn,
      side
    );

    const isAutoToc =
      page.section === 'toc' && page.tocAutoUpdate !== false && el.role === 'toc-entry';
    const canType = !textLocked && !isAutoToc;
    const isSingleClickMode = devLayoutPrefs.textBoxEditMode === 'single-click';

    return (
      <div
        key={el.id}
        data-testid={`text-box-${el.id}`}
        data-editing={isEditing ? 'true' : 'false'}
        style={{
          left: leftPx,
          top: topPx,
          width: widthPx,
          height: heightPx,
          borderWidth: textBorderPx > 0 ? `${textBorderPx}px` : undefined,
          borderColor: textBorderPx > 0 ? el.borderColor || theme.borderDefault : undefined,
          borderStyle: textBorderPx > 0 ? 'solid' : undefined,
        }}
        onPointerDown={(e) => {
          if (isEditing) {
            e.stopPropagation();
            return;
          }
          wasTextSelectedBeforeDownRef.current = isSelected ? el.id : null;
          dragMovedRef.current = false;
          // In single-click-to-type mode, never initiate drag on an unselected click to prevent accidental movement
          if (isSingleClickMode && !isSelected) {
            e.stopPropagation();
            return;
          }
          startBoxDrag(e, 'move');
        }}
        onClick={(e) => {
          e.stopPropagation();
          const wasMoved = dragMovedRef.current;
          dragMovedRef.current = false;
          const wasAlreadySelected = wasTextSelectedBeforeDownRef.current === el.id;
          wasTextSelectedBeforeDownRef.current = null;
          selectElement(page.id, el.id);
          if (wasMoved || !canType) return;
          if (isSingleClickMode || wasAlreadySelected) {
            setEditingTextId(el.id);
          }
        }}
        className={`absolute transition-shadow ${
          isEditing
            ? 'cursor-text'
            : frameLocked
            ? canType
              ? 'cursor-text'
              : 'cursor-default'
            : isSelected
            ? 'cursor-move'
            : isSingleClickMode && canType
            ? 'cursor-text'
            : 'cursor-pointer'
        } ${
          isSelected
            ? 'ring-2 ring-amber-600 bg-amber-50/15 z-20'
            : isLinkedPartner
            ? 'ring-2 ring-amber-400/80 ring-dashed z-15'
            : 'hover:ring-1 hover:ring-amber-500/50 z-15'
        }`}
      >
        {/* Optional Text Box Background Fill */}
        {el.backgroundColor && (el.backgroundOpacity ?? 0) > 0 && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundColor: el.backgroundColor,
              opacity: el.backgroundOpacity,
            }}
          />
        )}

        {marginViolation && (
          <div
            title="Text extends outside the safe print/gutter margin"
            className="absolute -top-2 -left-2 z-30 inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-amber-500 text-stone-950 text-[9px] font-bold pointer-events-none shadow-xs"
          >
            <AlertTriangle className="w-2.5 h-2.5" />
            Margin
          </div>
        )}

        {(el.locked || (isSelected && textLocked)) && (
          <div
            title="Text Box Locked"
            className="absolute -top-2 -right-2 z-30 inline-flex items-center justify-center w-4 h-4 rounded-full bg-amber-900/85 text-white pointer-events-none shadow-xs"
          >
            <Lock className="w-2.5 h-2.5" />
          </div>
        )}

        {el.linkedPhotoBoxId && (isSelected || isLinkedPartner) && (
          <div className="absolute -top-5 left-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-medium pointer-events-none whitespace-nowrap">
            <Link2 className="w-2.5 h-2.5" />
            Linked to Photo
          </div>
        )}

        {(() => {
          const ghostPlaceholder =
            el.placeholder ||
            (page.section === 'subsection' && el.role === 'subtitle'
              ? 'Optional subtitle…'
              : el.role === 'caption'
              ? 'Write a caption for this photograph…'
              : 'Write text…');

          return isEditing ? (
            <textarea
              aria-label="Edit text box content"
              autoFocus
              spellCheck={true}
              value={el.content}
              placeholder={ghostPlaceholder}
              onBlur={() => setEditingTextId(null)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setEditingTextId(null);
                }
              }}
              onChange={(e) =>
                updateElement(
                  page.id,
                  el.id,
                  (item) => (item.type === 'text' ? { ...item, content: e.target.value } : item),
                  false
                )
              }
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
              className="relative z-10 w-full h-full bg-white/85 resize-none outline-none rounded-[2px] placeholder:italic placeholder:opacity-45"
            />
          ) : (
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
              {el.content ? (
                el.content
              ) : (
                <span className="opacity-45 italic select-none pointer-events-none">
                  {ghostPlaceholder}
                </span>
              )}
            </div>
          );
        })()}

        {/* Non-printing tip inside the text box guiding typing entry */}
        {isSelected && !isEditing && canType && (
          <div
            data-testid="textbox-click-to-type-tip"
            className="absolute bottom-1 right-1 z-20 max-w-[calc(100%-8px)] truncate px-1.5 py-0.5 rounded bg-amber-900/80 text-amber-50 text-[9px] font-medium tracking-wide pointer-events-none select-none shadow-xs"
          >
            {isSingleClickMode ? 'Click to type' : 'Click again to type'}
          </div>
        )}

        {/* Dev single-click mode: quick icon button to switch from typing to move/resize controls */}
        {isSelected && isEditing && isSingleClickMode && !frameLocked && (
          <button
            type="button"
            data-testid="textbox-switch-move-resize"
            aria-label="Switch to move and resize controls"
            title="Switch to move & resize controls (or press Esc)"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setEditingTextId(null);
            }}
            onClick={(e) => {
              e.stopPropagation();
              setEditingTextId(null);
            }}
            className="absolute -top-6 right-0 z-40 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-700 hover:bg-amber-800 text-white text-[10px] font-medium shadow-sm cursor-pointer"
          >
            <Move className="w-3 h-3" />
            Move / Resize
          </button>
        )}

        {isSelected && !isEditing && !frameLocked && (
          <>
            {/* 4 draggable border hit strips for effortless border-dragging */}
            <div
              aria-hidden="true"
              onPointerDown={(e) => {
                wasTextSelectedBeforeDownRef.current = null;
                dragMovedRef.current = false;
                startBoxDrag(e, 'move');
              }}
              onClick={(e) => e.stopPropagation()}
              className="absolute -top-1 left-2 right-2 h-2 z-25 cursor-move"
            />
            <div
              aria-hidden="true"
              onPointerDown={(e) => {
                wasTextSelectedBeforeDownRef.current = null;
                dragMovedRef.current = false;
                startBoxDrag(e, 'move');
              }}
              onClick={(e) => e.stopPropagation()}
              className="absolute -bottom-1 left-2 right-2 h-2 z-25 cursor-move"
            />
            <div
              aria-hidden="true"
              onPointerDown={(e) => {
                wasTextSelectedBeforeDownRef.current = null;
                dragMovedRef.current = false;
                startBoxDrag(e, 'move');
              }}
              onClick={(e) => e.stopPropagation()}
              className="absolute top-2 bottom-2 -left-1 w-2 z-25 cursor-move"
            />
            <div
              aria-hidden="true"
              onPointerDown={(e) => {
                wasTextSelectedBeforeDownRef.current = null;
                dragMovedRef.current = false;
                startBoxDrag(e, 'move');
              }}
              onClick={(e) => e.stopPropagation()}
              className="absolute top-2 bottom-2 -right-1 w-2 z-25 cursor-move"
            />

            <button
              type="button"
              aria-label="Drag to move text box"
              onPointerDown={(e) => {
                wasTextSelectedBeforeDownRef.current = null;
                dragMovedRef.current = false;
                startBoxDrag(e, 'move');
              }}
              onClick={(e) => e.stopPropagation()}
              className="absolute -top-6 right-0 z-30 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-700 text-white text-[10px] font-medium shadow-sm cursor-move"
            >
              <GripHorizontal className="w-3 h-3" />
              Move
            </button>
            {(['nw', 'ne', 'sw', 'se'] as CornerHandle[]).map((corner) => (
              <button
                key={corner}
                type="button"
                aria-label={`Resize text box ${corner}`}
                onPointerDown={(e) => {
                  wasTextSelectedBeforeDownRef.current = null;
                  dragMovedRef.current = false;
                  startBoxDrag(e, 'resize', corner);
                }}
                onClick={(e) => e.stopPropagation()}
                className={`absolute w-3 h-3 rounded-full bg-white border-2 border-amber-700 z-30 shadow-xs hover:scale-125 transition-transform ${
                  corner === 'nw'
                    ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                    : corner === 'ne'
                    ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                    : corner === 'sw'
                    ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                    : '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                }`}
              />
            ))}
          </>
        )}
      </div>
    );
  };

  const renderPageSurface = (
    page: BookPage | null,
    side: 'left' | 'right',
    pageNumber: number | null
  ) => {
    const pageW = format.trimWidthIn * effectivePpi;
    const pageH = format.trimHeightIn * effectivePpi;

    if (!page) {
      // Inside front cover or inside back cover endpaper
      return (
        <div
          style={{ width: pageW, height: pageH }}
          className="relative bg-stone-200/80 paper-texture-linen flex items-center justify-center border-r border-stone-300/70"
        >
          <span className="text-[11px] text-stone-500 font-medium tracking-wide">
            {side === 'left' ? 'Inside Front Cover (Endsheet)' : 'Inside Back Cover (Endsheet)'}
          </span>
        </div>
      );
    }

    const isFocusedPage = activePageId === page.id;

    return (
      <div
        data-testid={`book-page-${page.id}`}
        style={{ width: pageW, height: pageH }}
        onClick={(e) => {
          e.stopPropagation();
          setEditingTextId(null);
          setActivePage(page.id, 'layout');
        }}
        className={`relative overflow-hidden transition-shadow ${
          isFocusedPage ? 'ring-2 ring-amber-600/70 ring-inset' : ''
        }`}
      >
        {renderPageBackground(page)}

        {/* Header Strip */}
        {page.strips.headerEnabled && (
          <div
            className="absolute top-0 inset-x-0 px-6 flex items-center justify-center pointer-events-none z-25"
            style={{
              height: format.safeMarginIn * effectivePpi,
              color: theme.textMuted,
              fontFamily: theme.bodyFont,
              fontSize: `${Math.max(8, effectivePpi * 0.11)}px`,
            }}
          >
            <span className="tracking-widest opacity-80 truncate">
              {page.strips.headerText || activeBook.title}
            </span>
          </div>
        )}

        {/* Footer Strip */}
        {page.strips.footerEnabled && (
          <div
            className="absolute bottom-0 inset-x-0 px-8 flex items-center justify-center pointer-events-none z-25"
            style={{
              height: format.safeMarginIn * effectivePpi,
              color: theme.textMuted,
              fontFamily: theme.bodyFont,
              fontSize: `${Math.max(8, effectivePpi * 0.11)}px`,
            }}
          >
            <span className="opacity-80 truncate">
              {page.strips.footerText || activeBook.subtitle || activeBook.author}
            </span>
          </div>
        )}

        {/* Sider Strip (outer vertical margin) */}
        {page.strips.siderEnabled && (
          <div
            className={`absolute inset-y-8 flex items-center justify-center pointer-events-none z-25 ${
              side === 'left' ? 'left-1.5' : 'right-1.5'
            }`}
            style={{
              color: theme.textMuted,
              fontFamily: theme.bodyFont,
              fontSize: `${Math.max(8, effectivePpi * 0.105)}px`,
              writingMode: 'vertical-rl',
              transform: side === 'left' ? 'rotate(180deg)' : undefined,
            }}
          >
            <span className="tracking-wider opacity-75">
              {page.strips.siderText ||
                pageSectionContexts.get(page.id)?.displayLabel ||
                SECTION_LABELS[page.section]}
            </span>
          </div>
        )}

        {/* Page Elements */}
        {page.elements.map((el) => renderElement(page, el, side))}

        {/* Automatic Bottom-Outer Page Number */}
        {page.pageNumber.visible && pageNumber !== null && (
          <div
            style={{
              bottom: format.safeMarginIn * 0.42 * effectivePpi,
              left: side === 'left' ? format.safeMarginIn * 0.72 * effectivePpi : undefined,
              right: side === 'right' ? format.safeMarginIn * 0.72 * effectivePpi : undefined,
              color: theme.textMuted,
              fontFamily: theme.bodyFont,
              fontSize: `${Math.max(9, effectivePpi * 0.135)}px`,
            }}
            className={`absolute font-mono-tabular pointer-events-none select-none ${
              page.pageNumber.pinOnTop ? 'z-30 px-1.5 py-0.5 rounded bg-white/75 text-stone-900' : 'z-5'
            }`}
          >
            {pageNumber}
          </div>
        )}

        {/* 7-Position Margin Slots (Page Numbers, Margin Text, Flourishes) */}
        {(() => {
          const slots = page.marginSlots ?? activeBook.defaultMarginSlots;
          if (!slots) return null;
          return (Object.keys(slots) as MarginPosition[]).map((pos) => {
            const cfg = slots[pos];
            if (!cfg || cfg.kind === 'none') return null;
            if (
              cfg.visibilityMode === 'hide-if-photo-covers' &&
              isMarginSlotCoveredByPhoto(
                page,
                pos,
                format.trimWidthIn,
                format.trimHeightIn,
                side
              )
            ) {
              return null;
            }
            const rect = getMarginSlotRect(
              pos,
              format.trimWidthIn,
              format.trimHeightIn,
              side
            );
            const fontSizePx = Math.max(8, ((cfg.fontSizePt ?? 9) / 72) * effectivePpi);
            const isVertical = pos === 'outer-side';
            const isVerticalFlourish = isVertical && cfg.kind === 'flourish';
            const justify =
              pos.endsWith('left')
                ? 'justify-start'
                : pos.endsWith('right')
                ? 'justify-end'
                : 'justify-center';

            return (
              <div
                key={pos}
                style={{
                  left: rect.x * effectivePpi,
                  top: rect.y * effectivePpi,
                  width: rect.width * effectivePpi,
                  height: rect.height * effectivePpi,
                  color: cfg.color ?? theme.textMuted,
                  fontFamily: theme.bodyFont,
                  fontSize: `${fontSizePx}px`,
                  writingMode: isVertical && !isVerticalFlourish ? 'vertical-rl' : undefined,
                  transform:
                    isVertical && !isVerticalFlourish && side === 'left'
                      ? 'rotate(180deg)'
                      : undefined,
                }}
                className={`absolute flex items-center ${justify} pointer-events-none select-none ${
                  cfg.visibilityMode === 'always' ? 'z-30' : 'z-15'
                }`}
              >
                {cfg.kind === 'page-number' && pageNumber !== null && (
                  <span className="font-mono-tabular px-1 rounded bg-white/50">
                    {pageNumber}
                  </span>
                )}
                {cfg.kind === 'text' && (
                  <span className="truncate opacity-85 tracking-wide">
                    {cfg.text || activeBook.title}
                  </span>
                )}
                {cfg.kind === 'flourish' && (() => {
                  const fl = FLOURISH_LIBRARY[cfg.flourishId ?? 'classic-rule'];
                  const wPx = isVerticalFlourish
                    ? Math.max(24, rect.height * effectivePpi * 0.85)
                    : undefined;
                  const hPx = isVerticalFlourish
                    ? Math.max(10, rect.width * effectivePpi * 0.85)
                    : undefined;
                  return (
                    <svg
                      viewBox={fl.viewBox}
                      style={
                        isVerticalFlourish
                          ? {
                              width: `${wPx}px`,
                              height: `${hPx}px`,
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
          });
        })()}

        {/* Locked Page / Frames Indicator */}
        {(page.locked || page.framesLocked) && (
          <div className="absolute top-1.5 right-1.5 z-30 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-900/80 text-white text-[9px] font-medium pointer-events-none">
            <Lock className="w-2.5 h-2.5" />
            {page.locked ? 'Page Locked' : 'Frames Locked'}
          </div>
        )}

        {/* Snap-to-Margin & Sibling Smart Alignment Guide Lines */}
        {snapGuide && snapGuide.pageId === page.id && (
          <div className="absolute inset-0 pointer-events-none z-35">
            {snapGuide.xIn !== null && snapGuide.xIn !== undefined && (
              <div
                className={`absolute top-0 bottom-0 w-px ${
                  snapGuide.xIsSibling ? 'bg-rose-500' : 'bg-amber-500'
                }`}
                style={{ left: snapGuide.xIn * effectivePpi }}
              />
            )}
            {snapGuide.yIn !== null && snapGuide.yIn !== undefined && (
              <div
                className={`absolute left-0 right-0 h-px ${
                  snapGuide.yIsSibling ? 'bg-rose-500' : 'bg-amber-500'
                }`}
                style={{ top: snapGuide.yIn * effectivePpi }}
              />
            )}
          </div>
        )}

        {/* Subtle Center Spine Gutter Fold Shadow */}
        <div
          className={`absolute inset-y-0 w-9 pointer-events-none z-20 ${
            side === 'left' ? 'right-0 book-gutter-left' : 'left-0 book-gutter-right'
          }`}
        />

        {renderPrintGuides(side)}
      </div>
    );
  };

  const renderCoverView = (book: BookProject, activeTheme: BookTheme) => {
    if (!coverDims) return null;
    const flapW = coverDims.hasFlaps ? coverDims.flapWidthIn * effectivePpi : 0;
    const panelW = coverDims.frontWidthIn * effectivePpi;
    const spineW = Math.max(24, coverDims.spineWidthIn * effectivePpi);
    const totalWrapW = (coverDims.hasFlaps ? flapW * 2 : 0) + panelW * 2 + spineW;
    const hPx = coverDims.heightIn * effectivePpi;

    const coverMode = getEffectiveCoverMode(book);
    const studioConfig = getEffectiveCoverStudioConfig(book);
    const activeArchetype = getCoverArchetypeById(studioConfig.archetypeId);
    const studioPalette = resolveCoverStudioPalette(activeArchetype, studioConfig, activeTheme);
    const studioPhoto = studioConfig.photoId ? photoMap.get(studioConfig.photoId) ?? null : null;
    const effectiveBackPhotoId =
      studioConfig.backPhotoId !== undefined ? studioConfig.backPhotoId : book.cover.backPhotoId;
    const backPhoto = effectiveBackPhotoId ? photoMap.get(effectiveBackPhotoId) ?? null : null;

    const isConvertedWrapManual =
      coverMode === 'manual' && Boolean(book.cover.manual?.wrapElements);
    const manualBackdropStudio = book.cover.manual?.backdropStudio ?? null;

    const coverBg =
      book.cover.backgroundColor ||
      (coverMode === 'studio' ? studioPalette.boardColor : activeTheme.coverBg);
    const preferredWrapInk =
      book.cover.textColor ||
      (coverMode === 'studio' ? studioPalette.wrapInkColor : activeTheme.coverText);
    const coverText = book.cover.textColor
      ? book.cover.textColor
      : resolveReadableWrapInk(
          coverBg,
          preferredWrapInk,
          coverMode === 'studio' ? studioPalette.bandColor : undefined
        );
    const spineFontCss =
      coverMode === 'studio'
        ? resolveCoverFontStack(
            studioConfig.headlineFontOverride || activeArchetype.headlineFont,
            activeTheme.headingFont
          )
        : activeTheme.headingFont;

    const flapFontPx = Math.max(7.5, Math.min(10.5, effectivePpi * 0.25));
    const backFontPx = Math.max(8.5, Math.min(11.5, effectivePpi * 0.29));

    return (
      <div className="flex flex-col items-center gap-3">
        {coverMode === 'studio' ? (
          <div
            data-testid="cover-spread-surface"
            className="relative flex book-spread-shadow rounded-[3px] overflow-hidden"
            style={{ width: totalWrapW, height: hPx, backgroundColor: coverBg, color: coverText }}
          >
            <CoverStudioFullWrapRenderer
              config={studioConfig}
              formatId={book.formatId}
              coverType={book.coverType}
              bookMeta={{
                title: book.title,
                subtitle: book.subtitle,
                author: book.author,
              }}
              bookCover={{
                spineText: book.cover.spineText,
                spineAllCaps: book.cover.spineAllCaps,
                backBlurb: book.cover.backBlurb,
                frontFlapText: book.cover.frontFlapText,
                backFlapText: book.cover.backFlapText,
                backPhotoId: book.cover.backPhotoId,
              }}
              bookTheme={activeTheme}
              frontPhoto={studioPhoto}
              backPhoto={backPhoto}
              flapWidthPx={flapW}
              panelWidthPx={panelW}
              spineWidthPx={spineW}
              heightPx={hPx}
              hasFlaps={coverDims.hasFlaps}
              panelLabels={{
                flapWidthIn: coverDims.flapWidthIn,
                backWidthIn: coverDims.backWidthIn,
              }}
              interactive
              showBindingCues
              showSafeGuides={showPrintGuides}
              showBarcodeHint
              dragHoverTarget={dragHoverTarget}
              onDragHoverChange={setDragHoverTarget}
              onEditSpine={(val) => {
                updateCover({
                  spineText: val,
                  studio: { ...studioConfig, spineOverride: val },
                });
              }}
              onEditBackBlurb={(val) => {
                updateCover({
                  backBlurb: val,
                  studio: { ...studioConfig, backBlurbOverride: val },
                });
              }}
              onEditFrontFlap={(val) => {
                updateCover({
                  frontFlapText: val,
                  studio: { ...studioConfig, frontFlapOverride: val },
                });
              }}
              onEditBackFlap={(val) => {
                updateCover({
                  backFlapText: val,
                  studio: { ...studioConfig, backFlapOverride: val },
                });
              }}
              onDropFrontPhoto={(pid) => {
                if (photoMap.has(pid)) {
                  applyCoverStudio({
                    ...studioConfig,
                    photoId: pid,
                    usePhoto: true,
                    photoZoom: 1,
                    photoPanX: 0,
                    photoPanY: 0,
                  });
                }
              }}
              onDropBackPhoto={(pid) => {
                if (photoMap.has(pid)) {
                  if (activeArchetype.wrapSpanning) {
                    applyCoverStudio({
                      ...studioConfig,
                      photoId: pid,
                      usePhoto: true,
                      photoZoom: 1,
                      photoPanX: 0,
                      photoPanY: 0,
                    });
                  } else {
                    updateCover({
                      backPhotoId: pid,
                      studio: { ...studioConfig, backPhotoId: pid, showBackPhoto: true },
                    });
                  }
                }
              }}
              onDoubleClickFront={() => setCoverStudioOpen(true)}
            />

            {/* Full-Wrap Interactive Overlay Elements Layer (Front, Back & Flaps) */}
            {(studioConfig.overlayElements?.length ?? 0) > 0 && (
              <CoverManualFrontPanel
                elements={studioConfig.overlayElements ?? []}
                trimWidthIn={coverDims.totalWidthIn}
                trimHeightIn={coverDims.heightIn}
                widthPx={totalWrapW}
                heightPx={hPx}
                backgroundColor="transparent"
                textColor={coverText}
                photoMap={photoMap}
                interactive
                overlayMode
                testId="cover-wrap-overlay-layer"
                selectedElementId={selectedCoverElementId}
                onSelectElement={selectCoverElement}
                onUpdateElement={updateCoverStudioOverlayElement}
                onDropPhoto={placePhotoInCoverStudioOverlayBox}
              />
            )}
          </div>
        ) : isConvertedWrapManual ? (
          <div
            data-testid="cover-spread-surface"
            className="relative flex book-spread-shadow rounded-[3px] overflow-hidden"
            style={{
              width: totalWrapW,
              height: hPx,
              backgroundColor: book.cover.manual?.backgroundColor || coverBg,
              color: book.cover.manual?.textColor || coverText,
            }}
          >
            {/* Fixed decorative graphic backdrop preserved from converted Studio archetype */}
            {manualBackdropStudio && (
              <CoverStudioFullWrapRenderer
                config={manualBackdropStudio}
                formatId={book.formatId}
                coverType={book.coverType}
                bookMeta={{
                  title: book.title,
                  subtitle: book.subtitle,
                  author: book.author,
                }}
                bookCover={{
                  spineText: book.cover.spineText,
                  spineAllCaps: book.cover.spineAllCaps,
                  backBlurb: book.cover.backBlurb,
                  frontFlapText: book.cover.frontFlapText,
                  backFlapText: book.cover.backFlapText,
                  backPhotoId: book.cover.backPhotoId,
                }}
                bookTheme={activeTheme}
                frontPhoto={null}
                backPhoto={null}
                flapWidthPx={flapW}
                panelWidthPx={panelW}
                spineWidthPx={spineW}
                heightPx={hPx}
                hasFlaps={coverDims.hasFlaps}
                showBindingCues
                showSafeGuides={showPrintGuides}
                backdropOnly
              />
            )}

            {/* Movable & Resizable Full-Wrap Elements Layer */}
            <CoverManualFrontPanel
              elements={book.cover.manual?.wrapElements ?? []}
              trimWidthIn={coverDims.totalWidthIn}
              trimHeightIn={coverDims.heightIn}
              widthPx={totalWrapW}
              heightPx={hPx}
              backgroundColor={
                manualBackdropStudio
                  ? 'transparent'
                  : book.cover.manual?.backgroundColor || coverBg
              }
              textColor={book.cover.manual?.textColor || coverText}
              photoMap={photoMap}
              interactive
              overlayMode={Boolean(manualBackdropStudio)}
              testId="cover-converted-wrap-layer"
              selectedElementId={selectedCoverElementId}
              onSelectElement={selectCoverElement}
              onUpdateElement={updateCoverManualElement}
              onDropPhoto={placePhotoInCoverManualBox}
            />

            {showPrintGuides && !manualBackdropStudio && (
              <div className="absolute inset-0 pointer-events-none border-2 border-dashed border-red-500/80 z-30">
                <div className="absolute inset-2 border border-dashed border-sky-400/80" />
              </div>
            )}
          </div>
        ) : (
          <div
            data-testid="cover-spread-surface"
            className="relative flex book-spread-shadow rounded-[3px] overflow-hidden"
            style={{ height: hPx, backgroundColor: coverBg, color: coverText }}
          >
            {/* Back Flap (Dust Jacket Only) */}
            {coverDims.hasFlaps && (
              <div
                style={{ width: flapW, height: hPx }}
                className="relative p-2.5 border-r border-dashed border-white/25 flex flex-col justify-between bg-black/10"
              >
                <span className="text-[8px] tracking-wider opacity-60 font-mono-tabular whitespace-nowrap">
                  BACK FLAP ({coverDims.flapWidthIn}")
                </span>
                <textarea
                  aria-label="Back flap text"
                  value={book.cover.backFlapText}
                  onChange={(e) => updateCover({ backFlapText: e.target.value })}
                  className="w-full flex-1 mt-2 bg-transparent resize-none outline-none leading-snug opacity-90 overflow-hidden"
                  style={{ fontFamily: activeTheme.bodyFont, color: coverText, fontSize: `${flapFontPx}px` }}
                />
              </div>
            )}

            {/* Back Cover */}
            <div
              style={{ width: panelW, height: hPx }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragHoverTarget('cover-back');
              }}
              onDragLeave={() => setDragHoverTarget(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragHoverTarget(null);
                const pid = e.dataTransfer.getData('application/x-luster-photo-id') || e.dataTransfer.getData('text/plain');
                if (pid && photoMap.has(pid)) updateCover({ backPhotoId: pid });
              }}
              className={`relative p-4 flex flex-col justify-between border-r border-black/15 ${
                dragHoverTarget === 'cover-back' ? 'ring-3 ring-amber-400 ring-inset' : ''
              }`}
            >
              <span className="text-[9px] tracking-wider opacity-60 font-mono-tabular">
                BACK COVER ({coverDims.backWidthIn}")
              </span>

              {backPhoto && (
                <div className="my-1.5 w-3/5 aspect-[4/3] mx-auto rounded-xs overflow-hidden shadow-md border border-white/15 shrink-0">
                  <img
                    src={backPhoto.previewSrc || backPhoto.src}
                    alt="Back cover artwork"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <textarea
                aria-label="Back cover blurb"
                value={book.cover.backBlurb}
                onChange={(e) => updateCover({ backBlurb: e.target.value })}
                rows={4}
                className="w-full flex-1 min-h-0 bg-transparent resize-none outline-none leading-snug opacity-90 text-center overflow-hidden"
                style={{ fontFamily: activeTheme.bodyFont, color: coverText, fontSize: `${backFontPx}px` }}
              />

              <div className="flex justify-center pt-1 shrink-0">
                <div className="px-2.5 py-0.5 bg-white/90 text-stone-800 text-[8px] font-mono-tabular rounded-xs">
                  ISBN / BLURB BARCODE ZONE
                </div>
              </div>
            </div>

            {/* Spine */}
            <div
              data-testid="cover-spine-panel"
              style={{ width: spineW, height: hPx, color: coverText }}
              className="relative flex items-center justify-center bg-black/10 border-r border-current/20 px-1 overflow-hidden"
            >
              <input
                type="text"
                aria-label="Spine text"
                value={book.cover.spineText}
                placeholder={book.title || 'Book Title'}
                onChange={(e) => updateCover({ spineText: e.target.value })}
                style={{
                  writingMode: 'vertical-rl',
                  fontFamily: spineFontCss,
                  color: coverText,
                  lineHeight: 1.35,
                  textTransform: book.cover.spineAllCaps ? 'uppercase' : 'none',
                  fontSize: `${computeAutoSpineFontSizePx({
                    text: book.cover.spineAllCaps
                      ? (book.cover.spineText || book.title || 'Book Title').toUpperCase()
                      : book.cover.spineText || book.title || 'Book Title',
                    availableHeightPx: hPx * 0.84,
                    spineWidthPx: spineW,
                    unit: Math.max(0.25, Math.min(panelW, hPx) / 360),
                    letterSpacingEm: 0.1,
                  })}px`,
                }}
                className="h-[84%] w-full bg-transparent text-center font-medium tracking-widest outline-none placeholder:opacity-75"
              />
            </div>

            {/* Classic Manual Front Cover */}
            <CoverManualFrontPanel
              elements={book.cover.manual?.frontElements ?? []}
              trimWidthIn={coverDims.frontWidthIn}
              trimHeightIn={coverDims.heightIn}
              widthPx={panelW}
              heightPx={hPx}
              backgroundColor={book.cover.manual?.backgroundColor || coverBg}
              textColor={book.cover.manual?.textColor || coverText}
              photoMap={photoMap}
              interactive
              selectedElementId={selectedCoverElementId}
              onSelectElement={selectCoverElement}
              onUpdateElement={updateCoverManualElement}
              onDropPhoto={placePhotoInCoverManualBox}
            />

            {/* Front Flap (Dust Jacket Only) */}
            {coverDims.hasFlaps && (
              <div
                style={{ width: flapW, height: hPx }}
                className="relative p-2.5 border-l border-dashed border-white/25 flex flex-col justify-between bg-black/10"
              >
                <span className="text-[8px] tracking-wider opacity-60 font-mono-tabular whitespace-nowrap">
                  FRONT FLAP ({coverDims.flapWidthIn}")
                </span>
                <textarea
                  aria-label="Front flap text"
                  value={book.cover.frontFlapText}
                  onChange={(e) => updateCover({ frontFlapText: e.target.value })}
                  className="w-full flex-1 mt-2 bg-transparent resize-none outline-none leading-snug opacity-90 overflow-hidden"
                  style={{ fontFamily: activeTheme.bodyFont, color: coverText, fontSize: `${flapFontPx}px` }}
                />
              </div>
            )}

            {/* Cover Print Guides */}
            {showPrintGuides && (
              <div className="absolute inset-0 pointer-events-none border-2 border-dashed border-red-500/80 z-30">
                <div className="absolute inset-2 border border-dashed border-sky-400/80" />
              </div>
            )}
          </div>
        )}

        <p className="text-xs text-stone-500 font-mono-tabular">
          {COVER_TYPE_LABELS[book.coverType].label} · Full Flat Cover {coverDims.totalWidthIn.toFixed(3)}" × {coverDims.heightIn.toFixed(3)}" · Spine {coverDims.spineWidthIn.toFixed(3)}"
        </p>
      </div>
    );
  };

  return (
    <section
      aria-label="Spread Canvas"
      className="flex-1 bg-stone-100 flex flex-col min-w-0 h-full overflow-hidden relative"
    >
      {/* Floating Quick-Action Bar Above Canvas (fixed 3-column grid keeps center pill stationary) */}
      <div className="pt-3 px-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4 shrink-0">
        <div className="text-xs text-stone-500 font-medium truncate justify-self-start min-w-0 max-w-full">
          {isCoverView
            ? `Cover Spread · ${COVER_TYPE_LABELS[activeBook.coverType].label}`
            : currentSpread.kind === 'single-right'
            ? `Page 1 · ${
                pageSectionContexts.get(currentSpread.rightPage!.id)?.displayLabel ??
                SECTION_LABELS[currentSpread.rightPage!.section]
              }`
            : currentSpread.kind === 'single-left'
            ? `Page ${currentSpread.leftPageNumber} · ${
                pageSectionContexts.get(currentSpread.leftPage!.id)?.displayLabel ??
                SECTION_LABELS[currentSpread.leftPage!.section]
              }`
            : `Pages ${currentSpread.leftPageNumber}–${currentSpread.rightPageNumber} · ${format.shortLabel}`}
        </div>

        <div className="justify-self-center">
          {isCoverView ? (
            (() => {
              const coverMode = getEffectiveCoverMode(activeBook);
              const coverEditPref = devLayoutPrefs.coverStudioEditMode;
              return (
                <div
                  data-testid="cover-canvas-top-pill"
                  className="inline-flex items-center gap-1.5 bg-white border border-stone-200 rounded-lg px-2 py-1 shadow-xs"
                >
                  <div
                    role="group"
                    aria-label="Cover editing mode"
                    className="inline-flex items-center p-0.5 rounded-md bg-stone-100 border border-stone-200/80"
                  >
                    <button
                      type="button"
                      data-testid="cover-mode-studio-btn"
                      onClick={() => setCoverMode('studio')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        coverMode === 'studio'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Sparkles className="w-3 h-3 text-amber-700" />
                      Cover Studio
                    </button>
                    <button
                      type="button"
                      data-testid="cover-mode-manual-btn"
                      onClick={() => setCoverMode('manual')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        coverMode === 'manual'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Sliders className="w-3 h-3 text-amber-700" />
                      Manual Canvas
                    </button>
                  </div>

                  <span aria-hidden="true" className="w-px h-4 bg-stone-200" />

                  {coverMode === 'studio' ? (
                    <>
                      <button
                        type="button"
                        data-testid="top-pill-open-cover-studio"
                        onClick={() => setCoverStudioOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Open Cover Designer Studio
                      </button>

                      {coverEditPref === 'overlay' ? (
                        <>
                          <span aria-hidden="true" className="w-px h-4 bg-stone-200" />
                          <button
                            type="button"
                            data-testid="cover-overlay-add-photo"
                            onClick={addCoverStudioOverlayPhotoBox}
                            title="Add a movable photo overlay box anywhere on the cover wrap"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <ImagePlus className="w-3.5 h-3.5 text-amber-700" />
                            + Photo Box
                          </button>
                          <button
                            type="button"
                            data-testid="cover-overlay-add-text"
                            onClick={addCoverStudioOverlayTextBox}
                            title="Add a movable text overlay box anywhere on the cover wrap"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Type className="w-3.5 h-3.5 text-amber-700" />
                            + Text Box
                          </button>
                        </>
                      ) : (
                        <>
                          <span aria-hidden="true" className="w-px h-4 bg-stone-200" />
                          <button
                            type="button"
                            data-testid="cover-convert-to-editable"
                            onClick={convertCoverStudioToEditable}
                            title="Convert this Designer Studio cover into movable photo and text boxes while keeping its decorative bands as a backdrop"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Layers className="w-3.5 h-3.5 text-amber-700" />
                            Convert to Editable
                          </button>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={addCoverManualPhotoBox}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-amber-700" />
                        + Photo Box
                      </button>
                      <span aria-hidden="true" className="w-px h-4 bg-stone-200" />
                      <button
                        type="button"
                        onClick={addCoverManualTextBox}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Type className="w-3.5 h-3.5 text-amber-700" />
                        + Text Box
                      </button>
                      {activeBook.cover.manual?.backdropStudio && (
                        <>
                          <span aria-hidden="true" className="w-px h-4 bg-stone-200" />
                          <button
                            type="button"
                            data-testid="cover-clear-backdrop-btn"
                            onClick={clearCoverManualBackdrop}
                            title="Remove the preserved Studio decorative backdrop"
                            className="px-2 py-1 rounded-md text-xs font-medium text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Clear Backdrop
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              );
            })()
          ) : (
            targetPageForAdd && (
              <div
                data-testid="canvas-quick-add-pill"
                className="inline-flex items-center gap-1.5 bg-white border border-stone-200 rounded-lg px-2 py-1 shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => addPhotoBoxToPage(targetPageForAdd.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-amber-700" />
                  + Photo Box
                </button>
                <span aria-hidden="true" className="w-px h-4 bg-stone-200" />
                <button
                  type="button"
                  onClick={() => addTextBoxToPage(targetPageForAdd.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Type className="w-3.5 h-3.5 text-amber-700" />
                  + Text Box
                </button>
                {currentSpread.kind === 'spread' && (
                  <>
                    <span aria-hidden="true" className="w-px h-4 bg-stone-200" />
                    <button
                      type="button"
                      onClick={addSpannedPhotoToCurrentSpread}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Columns2 className="w-3.5 h-3.5 text-amber-700" />
                      + Spanned Photo Box
                    </button>
                  </>
                )}
              </div>
            )
          )}
        </div>

        <div className="text-[11px] text-stone-500 font-mono-tabular hidden xl:block whitespace-nowrap justify-self-end">
          {showPrintGuides ? (
            <span>
              <span className="text-red-600">Bleed</span> · <span className="text-stone-800">Trim</span> ·{' '}
              <span className="text-sky-600">Safe Margin</span>
            </span>
          ) : (
            <span>{format.trimWidthIn}" × {format.trimHeightIn}" trim</span>
          )}
        </div>
      </div>

      {/* Main Scrollable Center Stage + Fixed Bottom Navigation Overlay */}
      <div
        ref={stageWrapperRef}
        className="relative flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        {/* Top-Center Auto-Hiding Zoom % Pill (4s) + Compression Warning */}
        {zoomPillVisible && (
          <div className="pointer-events-none absolute inset-x-0 top-3.5 flex flex-col items-center gap-1.5 z-30 px-4">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomFit();
              }}
              title="Click to reset zoom to 100%"
              className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-stone-900/90 hover:bg-stone-900 text-white text-xs font-mono-tabular font-semibold shadow-md backdrop-blur-xs cursor-pointer transition-colors"
            >
              <span>{zoomPercent}%</span>
              {zoomPercent > 125 && (
                <span className="font-sans font-normal text-[11px] text-amber-200 border-l border-white/20 pl-2">
                  Preview proxies active — inspect in Full-Res Preview for true print sharpness
                </span>
              )}
            </button>
          </div>
        )}
        <div
          ref={stageRef}
          onWheel={(e) => {
            const isCtrl = e.ctrlKey || e.metaKey;
            const action: 'zoom' | 'flip' | 'scroll' =
              scrollWheelMode === 'zoom'
                ? isCtrl
                  ? 'flip'
                  : 'zoom'
                : scrollWheelMode === 'flip'
                ? isCtrl
                  ? 'zoom'
                  : 'flip'
                : isCtrl
                ? 'zoom'
                : 'scroll';

            if (action === 'zoom') {
              e.preventDefault();
              stepZoom(e.deltaY < 0 ? 10 : -10);
            } else if (action === 'flip') {
              e.preventDefault();
              const now = Date.now();
              if (now - lastWheelFlipMsRef.current < 180) return;
              lastWheelFlipMsRef.current = now;
              const curPos = spreads.findIndex((s) => s.index === activeSpreadIndex);
              if (curPos >= 0) {
                const nextPos =
                  e.deltaY > 0
                    ? Math.min(spreads.length - 1, curPos + 1)
                    : Math.max(0, curPos - 1);
                if (nextPos !== curPos) setActiveSpread(spreads[nextPos].index);
              }
            }
          }}
          onClick={() => {
            setEditingTextId(null);
            clearSelection(!isCoverView ? 'layout' : undefined);
          }}
          className="flex-1 overflow-auto studio-scroll flex p-8 pb-24"
        >
          {isCoverView ? (
            <div className="m-auto shrink-0">{renderCoverView(activeBook, theme)}</div>
          ) : (
            <div className="m-auto flex flex-col items-center gap-3 shrink-0">
              <div
                data-testid="interior-spread-surface"
                className="relative flex book-spread-shadow rounded-[2px] bg-white"
              >
              {renderPageSurface(currentSpread.leftPage, 'left', currentSpread.leftPageNumber)}
              {renderPageSurface(currentSpread.rightPage, 'right', currentSpread.rightPageNumber)}

              {/* Spanned 2-Page Photos Overlay (Full Parity with Regular Photo Boxes) */}
              {spreadSpannedPhotos.map((span) => {
                const photo = span.photoId ? photoMap.get(span.photoId) : null;
                const isSelected = selectedSpannedId === span.id;
                const isBeingSpreadDragged =
                  liveSpreadRect !== null &&
                  liveSpreadRect.sourceKind === 'spanned' &&
                  liveSpreadRect.elementId === span.id;
                const isPanningThis =
                  liveSpannedPan !== null && liveSpannedPan.spannedId === span.id;
                const activePanX = isPanningThis ? liveSpannedPan!.panX : span.panX;
                const activePanY = isPanningThis ? liveSpannedPan!.panY : span.panY;

                const spanLocked = Boolean(
                  span.locked ||
                    activeBook.locks?.lockAllPhotos ||
                    currentSpread.leftPage?.locked ||
                    currentSpread.rightPage?.locked
                );
                const spanFrameLocked = Boolean(
                  spanLocked ||
                    activeBook.locks?.lockAllFrames ||
                    currentSpread.leftPage?.framesLocked ||
                    currentSpread.rightPage?.framesLocked
                );

                const widthPx = span.rect.width * effectivePpi;
                const heightPx = span.rect.height * effectivePpi;
                const dpi = computeEffectiveDpi(photo, span.rect, span.zoom, span.rotation);
                const photoUsageCount =
                  photo && usageStats ? usageStats.countByPhotoId[photo.id] ?? 0 : 0;
                const isDuplicateOnCanvas = photoUsageCount > 1;
                const isHover = dragHoverTarget === `span:${span.id}`;

                const borderPxNum =
                  span.borderWidthIn > 0 ? Math.max(1, span.borderWidthIn * effectivePpi) : 0;
                const radiusPxNum = span.cornerRadiusIn ? span.cornerRadiusIn * effectivePpi : 0;
                const outerRadiusPx = radiusPxNum > 0 ? `${radiusPxNum}px` : undefined;
                const innerRadiusPx =
                  radiusPxNum > 0 ? `${Math.max(0, radiusPxNum - borderPxNum)}px` : undefined;
                const shadowCss = isPanningThis
                  ? undefined
                  : span.shadow === 'lifted'
                  ? '0 10px 22px -4px rgba(28, 25, 23, 0.35)'
                  : span.shadow === 'soft'
                  ? '0 4px 12px -2px rgba(28, 25, 23, 0.22)'
                  : undefined;

                const geom = photo
                  ? computeVisiblePhotoGeometry(
                      widthPx,
                      heightPx,
                      photo.widthPx,
                      photo.heightPx,
                      span.zoom,
                      activePanX,
                      activePanY,
                      span.rotation
                    )
                  : null;

                const foldOffsetPx = (format.trimWidthIn - span.rect.x) * effectivePpi;
                const crossesFold = foldOffsetPx > 0 && foldOffsetPx < widthPx;

                const startSpannedDrag = (
                  e: React.PointerEvent,
                  kind: 'pan-spanned' | 'spread-move' | 'spread-resize',
                  corner?: CornerHandle
                ) => {
                  e.stopPropagation();
                  selectSpanned(span.id);
                  if (kind === 'pan-spanned' && spanLocked) return;
                  if ((kind === 'spread-move' || kind === 'spread-resize') && spanFrameLocked) return;
                  interactionRef.current = {
                    kind,
                    sourceKind: 'spanned',
                    pageId: span.leftPageId,
                    elementId: span.id,
                    leftPageId: span.leftPageId,
                    rightPageId: span.rightPageId,
                    corner,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    startRect: { ...span.rect },
                    startPanX: span.panX,
                    startPanY: span.panY,
                  };
                };

                return (
                  <div
                    key={span.id}
                    data-testid={`spanned-photo-${span.id}`}
                    data-photo-drop-kind="spanned"
                    data-photo-drop-spanned-id={span.id}
                    data-photo-drop-locked={spanLocked ? 'true' : 'false'}
                    data-photo-drop-has-photo={photo ? 'true' : 'false'}
                    style={{
                      left: span.rect.x * effectivePpi,
                      top: span.rect.y * effectivePpi,
                      width: widthPx,
                      height: heightPx,
                      opacity: isBeingSpreadDragged ? 0 : 1,
                      pointerEvents: isBeingSpreadDragged ? 'none' : undefined,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectSpanned(span.id);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (!photo || spanLocked) return;
                      updateSpanned(span.id, { panX: 0, panY: 0 }, false);
                    }}
                    onPointerDown={(e) => {
                      if (photo && !isSelected) {
                        e.stopPropagation();
                        if (!spanLocked) {
                          swapDragRef.current = {
                            source: { kind: 'spanned', spannedId: span.id },
                            photo,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            active: false,
                            hoverTarget: null,
                          };
                        }
                        return;
                      }
                      startSpannedDrag(e, photo ? 'pan-spanned' : 'spread-move');
                    }}
                    onDragOver={(e) => {
                      if (spanLocked) return;
                      e.preventDefault();
                      setDragHoverTarget(`span:${span.id}`);
                    }}
                    onDragLeave={() => setDragHoverTarget(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragHoverTarget(null);
                      if (spanLocked) return;
                      const pid =
                        e.dataTransfer.getData('application/x-luster-photo-id') ||
                        e.dataTransfer.getData('text/plain');
                      if (pid && photoMap.has(pid)) {
                        assignPhotoToSpanned(span.id, pid);
                        selectSpanned(span.id);
                      }
                    }}
                    className={`absolute group transition-shadow ${
                      spanFrameLocked && spanLocked
                        ? 'cursor-default'
                        : photo
                        ? isSelected
                          ? 'cursor-grab active:cursor-grabbing'
                          : 'cursor-pointer'
                        : 'cursor-move'
                    } ${
                      isHover
                        ? 'ring-3 ring-amber-500 ring-offset-1 z-25'
                        : isSelected
                        ? 'ring-2 ring-amber-600 z-25'
                        : 'hover:ring-1 hover:ring-amber-500/70 z-15'
                    }`}
                  >
                    {photo && geom && geom.hasVisibleArea ? (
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
                            src={photo.previewSrc || photo.src}
                            alt={photo.filename}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            draggable={false}
                            className="absolute select-none pointer-events-none max-w-none"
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
                    ) : (
                      <div
                        style={{
                          borderRadius: outerRadiusPx,
                          borderWidth: borderPxNum > 0 ? `${borderPxNum}px` : undefined,
                          borderColor: borderPxNum > 0 ? span.borderColor : undefined,
                          borderStyle: borderPxNum > 0 ? 'solid' : undefined,
                        }}
                        className="w-full h-full bg-stone-200/85 border-2 border-dashed border-stone-400 flex flex-col items-center justify-center p-2 text-center text-stone-600 overflow-hidden"
                      >
                        <Columns2 className="w-6 h-6 mb-1.5 text-stone-400" />
                        <span className="text-xs font-medium">
                          {photo ? 'Photo panned outside box' : 'Drop panoramic photo across 2-page spread'}
                        </span>
                      </div>
                    )}

                    {/* Center fold shadow aligned precisely to spine gutter */}
                    {crossesFold && (
                      <div
                        style={{ left: foldOffsetPx }}
                        className="absolute inset-y-0 -translate-x-1/2 w-12 pointer-events-none flex z-15"
                      >
                        <div className="w-1/2 h-full book-gutter-left" />
                        <div className="w-1/2 h-full book-gutter-right" />
                      </div>
                    )}

                    {/* Alert Badges (Duplicate & Low DPI) */}
                    <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 pointer-events-none z-20">
                      {isDuplicateOnCanvas && (
                        <div
                          title={`Duplicate photo: placed ${photoUsageCount} times in this book`}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/95 text-stone-950 text-[10px] font-bold font-mono-tabular shadow-xs"
                        >
                          <AlertTriangle className="w-2.5 h-2.5" />
                          {photoUsageCount}×
                        </div>
                      )}
                      {photo && dpi.rating === 'low' && (
                        <div
                          title={`Low Print Quality: ${dpi.dpi} DPI`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-600/90 text-white text-[10px] font-semibold font-mono-tabular shadow-xs"
                        >
                          <AlertTriangle className="w-2.5 h-2.5" />
                          {dpi.dpi} DPI
                        </div>
                      )}
                    </div>

                    {/* Lock Badge */}
                    {(span.locked || (isSelected && spanFrameLocked)) && (
                      <div
                        title="Locked"
                        className="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-900/80 text-white pointer-events-none shadow-xs z-20"
                      >
                        <Lock className="w-2.5 h-2.5" />
                      </div>
                    )}

                    {/* Move & 4 Corner Resize Handles */}
                    {isSelected && !spanFrameLocked && (
                      <>
                        <button
                          type="button"
                          aria-label="Drag to move spanned photo"
                          onPointerDown={(e) => startSpannedDrag(e, 'spread-move')}
                          className="absolute -top-6 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-700 text-white text-[10px] font-medium shadow-sm cursor-move whitespace-nowrap z-30"
                        >
                          <Move className="w-2.5 h-2.5" />
                          Move · {span.rect.width.toFixed(1)}"×{span.rect.height.toFixed(1)}"
                        </button>
                        {(['nw', 'ne', 'sw', 'se'] as CornerHandle[]).map((corner) => (
                          <button
                            key={corner}
                            type="button"
                            aria-label={`Resize spanned photo ${corner}`}
                            onPointerDown={(e) => startSpannedDrag(e, 'spread-resize', corner)}
                            className={`absolute w-3 h-3 rounded-full bg-white border-2 border-amber-700 shadow-xs z-30 ${
                              corner === 'nw'
                                ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                                : corner === 'ne'
                                ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                                : corner === 'sw'
                                ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                                : '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                            }`}
                          />
                        ))}
                      </>
                    )}
                  </div>
                );
              })}

              {/* Unclipped Floating Cross-Spread Drag / Resize Preview */}
              {liveSpreadRect && (() => {
                const draggedItem =
                  liveSpreadRect.sourceKind === 'spanned'
                    ? activeBook.spannedPhotos.find((sp) => sp.id === liveSpreadRect.elementId)
                    : activeBook.pages
                        .find((p) => p.id === liveSpreadRect.pageId)
                        ?.elements.find(
                          (e): e is PhotoBoxElement =>
                            e.id === liveSpreadRect.elementId && e.type === 'photo'
                        );
                if (!draggedItem) return null;
                const photo = draggedItem.photoId ? photoMap.get(draggedItem.photoId) : null;
                const wPx = liveSpreadRect.rect.width * effectivePpi;
                const hPx = liveSpreadRect.rect.height * effectivePpi;
                const borderPxNum =
                  draggedItem.borderWidthIn > 0
                    ? Math.max(1, draggedItem.borderWidthIn * effectivePpi)
                    : 0;
                const radiusPxNum = draggedItem.cornerRadiusIn
                  ? draggedItem.cornerRadiusIn * effectivePpi
                  : 0;
                const targetOwner = classifySpreadPhotoRect(
                  liveSpreadRect.rect,
                  format.trimWidthIn
                );
                const geom = photo
                  ? computeVisiblePhotoGeometry(
                      wPx,
                      hPx,
                      photo.widthPx,
                      photo.heightPx,
                      draggedItem.zoom,
                      draggedItem.panX,
                      draggedItem.panY,
                      draggedItem.rotation
                    )
                  : null;

                return (
                  <div
                    data-testid="live-spread-drag-preview"
                    style={{
                      left: liveSpreadRect.rect.x * effectivePpi,
                      top: liveSpreadRect.rect.y * effectivePpi,
                      width: wPx,
                      height: hPx,
                    }}
                    className={`absolute pointer-events-none z-40 ring-2 ${
                      targetOwner === 'spanned'
                        ? 'ring-amber-500 shadow-lg'
                        : 'ring-amber-600 shadow-md'
                    }`}
                  >
                    {photo && geom && geom.hasVisibleArea ? (
                      <div
                        style={{
                          left: geom.visibleLeft,
                          top: geom.visibleTop,
                          width: geom.visibleWidth,
                          height: geom.visibleHeight,
                          borderRadius: radiusPxNum > 0 ? `${radiusPxNum}px` : undefined,
                          borderWidth: borderPxNum > 0 ? `${borderPxNum}px` : undefined,
                          borderColor: borderPxNum > 0 ? draggedItem.borderColor : undefined,
                          borderStyle: borderPxNum > 0 ? 'solid' : undefined,
                          backgroundColor: borderPxNum > 0 ? draggedItem.borderColor : undefined,
                        }}
                        className="absolute box-border opacity-90"
                      >
                        <div
                          className="w-full h-full overflow-hidden relative"
                          style={{
                            borderRadius:
                              radiusPxNum > 0
                                ? `${Math.max(0, radiusPxNum - borderPxNum)}px`
                                : undefined,
                          }}
                        >
                          <img
                            src={photo.previewSrc || photo.src}
                            alt={photo.filename}
                            draggable={false}
                            className="absolute select-none max-w-none"
                            style={{
                              left: geom.imgLeft - borderPxNum,
                              top: geom.imgTop - borderPxNum,
                              width:
                                Math.abs(draggedItem.rotation % 180) === 90
                                  ? geom.imgHeight
                                  : geom.imgWidth,
                              height:
                                Math.abs(draggedItem.rotation % 180) === 90
                                  ? geom.imgWidth
                                  : geom.imgHeight,
                              transform:
                                draggedItem.rotation !== 0
                                  ? `translate(${
                                      Math.abs(draggedItem.rotation % 180) === 90
                                        ? (geom.imgWidth - geom.imgHeight) / 2
                                        : 0
                                    }px, ${
                                      Math.abs(draggedItem.rotation % 180) === 90
                                        ? (geom.imgHeight - geom.imgWidth) / 2
                                        : 0
                                    }px) rotate(${draggedItem.rotation}deg)`
                                  : undefined,
                              transformOrigin: 'center center',
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="w-full h-full border-2 border-dashed border-amber-600/80 bg-amber-50/60" />
                    )}

                    <div className="absolute -top-6 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-stone-900 text-white text-[10px] font-medium font-mono-tabular whitespace-nowrap shadow-sm">
                      {targetOwner === 'spanned'
                        ? 'Spans 2 Pages'
                        : targetOwner === 'left'
                        ? 'Left Page'
                        : 'Right Page'}{' '}
                      · {liveSpreadRect.rect.width.toFixed(1)}"×
                      {liveSpreadRect.rect.height.toFixed(1)}"
                    </div>
                  </div>
                );
              })()}

              {/* Full-Spread Magnetic Snap Guide Lines */}
              {spreadSnapGuide && (
                <div className="absolute inset-0 pointer-events-none z-45">
                  {spreadSnapGuide.xIn !== null && spreadSnapGuide.xIn !== undefined && (
                    <div
                      className={`absolute top-0 bottom-0 w-px ${
                        spreadSnapGuide.xIsSibling ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                      style={{ left: spreadSnapGuide.xIn * effectivePpi }}
                    />
                  )}
                  {spreadSnapGuide.yIn !== null && spreadSnapGuide.yIn !== undefined && (
                    <div
                      className={`absolute left-0 right-0 h-px ${
                        spreadSnapGuide.yIsSibling ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                      style={{ top: spreadSnapGuide.yIn * effectivePpi }}
                    />
                  )}
                </div>
              )}
              </div>
            </div>
          )}
        </div>

        {/* Fixed Bottom-Center Navigation Bar (unaffected by canvas zoom or pan) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3.5 flex justify-center z-30 px-4">
          {(() => {
            const curPos = spreads.findIndex((s) => s.index === activeSpreadIndex);
            const prevSpread = curPos > 0 ? spreads[curPos - 1] : null;
            const nextSpread =
              curPos >= 0 && curPos < spreads.length - 1 ? spreads[curPos + 1] : null;
            return (
              <div className="pointer-events-auto inline-flex items-center gap-2.5">
                {/* Left Page Indicator (outside left of Prev/Next) */}
                {!isCoverView && (
                  currentSpread.leftPage ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActivePage(currentSpread.leftPage!.id);
                      }}
                      className={`px-2.5 py-1 rounded-full border text-[11px] backdrop-blur-xs shadow-xs transition-colors cursor-pointer whitespace-nowrap ${
                        activePageId === currentSpread.leftPage.id
                          ? 'bg-amber-50/95 border-amber-300 text-amber-900 font-semibold'
                          : 'bg-white/90 border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-white'
                      }`}
                    >
                      Left · Page {currentSpread.leftPageNumber} (
                      {pageSectionContexts.get(currentSpread.leftPage.id)?.displayLabel ??
                        SECTION_LABELS[currentSpread.leftPage.section]}
                      )
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full border border-stone-200/80 bg-white/80 text-[11px] text-stone-400 whitespace-nowrap">
                      Inside Front Cover
                    </span>
                  )
                )}

                {/* Centered Prev / Next Pill (matching Full-Res Preview style) */}
                <div className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-full bg-white/95 backdrop-blur-xs border border-stone-300 shadow-md">
                  <button
                    type="button"
                    disabled={!prevSpread}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (prevSpread) setActiveSpread(prevSpread.index);
                    }}
                    aria-label="Previous spread"
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full hover:bg-stone-100 disabled:opacity-35 disabled:cursor-not-allowed text-xs font-medium text-stone-800 cursor-pointer transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Prev
                  </button>
                  <div className="w-px h-4 bg-stone-200" />
                  <button
                    type="button"
                    disabled={!nextSpread}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (nextSpread) setActiveSpread(nextSpread.index);
                    }}
                    aria-label="Next spread"
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full hover:bg-stone-100 disabled:opacity-35 disabled:cursor-not-allowed text-xs font-medium text-stone-800 cursor-pointer transition-colors"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Right Page Indicator (outside right of Prev/Next) */}
                {!isCoverView && (
                  currentSpread.rightPage ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActivePage(currentSpread.rightPage!.id);
                      }}
                      className={`px-2.5 py-1 rounded-full border text-[11px] backdrop-blur-xs shadow-xs transition-colors cursor-pointer whitespace-nowrap ${
                        activePageId === currentSpread.rightPage.id
                          ? 'bg-amber-50/95 border-amber-300 text-amber-900 font-semibold'
                          : 'bg-white/90 border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-white'
                      }`}
                    >
                      Right · Page {currentSpread.rightPageNumber} (
                      {pageSectionContexts.get(currentSpread.rightPage.id)?.displayLabel ??
                        SECTION_LABELS[currentSpread.rightPage.section]}
                      )
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full border border-stone-200/80 bg-white/80 text-[11px] text-stone-400 whitespace-nowrap">
                      Inside Back Cover
                    </span>
                  )
                )}
              </div>
            );
          })()}
        </div>

        {/* Floating Thumbnail Ghost while dragging an unselected photo to swap/move */}
        {swapGhost && (
          <div
            style={{
              left: swapGhost.x + 14,
              top: swapGhost.y + 14,
            }}
            className="fixed z-50 pointer-events-none flex items-center gap-2 p-1.5 pr-2.5 rounded-xl bg-white/95 border border-amber-500 shadow-xl"
          >
            <img
              src={swapGhost.photo.thumbnailSrc || swapGhost.photo.src}
              alt=""
              className="w-10 h-10 rounded-lg object-cover border border-stone-200"
            />
            <span className="text-[11px] font-semibold text-amber-900 whitespace-nowrap">
              {swapGhost.targetHasPhoto === true
                ? 'Drop to swap photos'
                : swapGhost.targetHasPhoto === false
                ? 'Drop to move photo'
                : 'Drag onto a photo box'}
            </span>
          </div>
        )}
      </div>
    </section>
  );
};
