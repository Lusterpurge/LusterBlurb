import React from 'react';
import { Image as ImageIcon } from 'lucide-react';
import type {
  BlurbFormatId,
  BookTheme,
  CoverStudioConfig,
  CoverType,
  PhotoAsset,
  ResolvedBookTheme,
} from '../uiTypes';
import {
  computeAutoSpineFontSizePx,
  getCoverArchetypeById,
  resolveCoverFontStack,
  resolveCoverStudioMetrics,
  resolveCoverStudioPalette,
  resolveCoverWrapText,
} from '../lib/coverStudioEngine';
import { CoverStudioRenderer } from './CoverStudioRenderer';

export interface CoverStudioFullWrapRendererProps {
  config: CoverStudioConfig;
  formatId: BlurbFormatId;
  coverType: CoverType;
  bookMeta: { title: string; subtitle?: string; author?: string };
  bookCover: {
    spineText: string;
    spineAllCaps?: boolean;
    backBlurb: string;
    frontFlapText: string;
    backFlapText: string;
    backPhotoId: string | null;
  };
  bookTheme: Pick<
    BookTheme | ResolvedBookTheme,
    'coverBg' | 'coverText' | 'pageBg' | 'textPrimary' | 'textMuted' | 'accent' | 'headingFont' | 'bodyFont'
  >;
  frontPhoto: PhotoAsset | null;
  backPhoto: PhotoAsset | null;
  /** Exact pixel widths of each panel in the flat cover wrap */
  flapWidthPx: number;
  panelWidthPx: number;
  spineWidthPx: number;
  heightPx: number;
  hasFlaps: boolean;
  /** Optional inch labels shown subtly only when editing */
  panelLabels?: {
    flapWidthIn: number;
    backWidthIn: number;
  };
  /** Interactive editing callbacks (omitted in Studio modal & Review preview) */
  interactive?: boolean;
  showBindingCues?: boolean;
  showSafeGuides?: boolean;
  /** When true, hides photos and text so decorative bands/borders act as a fixed backdrop beneath movable elements */
  backdropOnly?: boolean;
  /** Show barcode zone hint on Editing canvas only */
  showBarcodeHint?: boolean;
  /** Drag-hover ring state from parent canvas */
  dragHoverTarget?: string | null;
  onDragHoverChange?: (target: string | null) => void;
  onEditSpine?: (value: string) => void;
  onEditBackBlurb?: (value: string) => void;
  onEditFrontFlap?: (value: string) => void;
  onEditBackFlap?: (value: string) => void;
  onDropFrontPhoto?: (photoId: string) => void;
  onDropBackPhoto?: (photoId: string) => void;
  onPhotoPanChange?: (panX: number, panY: number) => void;
  onDoubleClickFront?: () => void;
}

export const CoverStudioFullWrapRenderer: React.FC<CoverStudioFullWrapRendererProps> = ({
  config,
  formatId,
  coverType,
  bookMeta,
  bookCover,
  bookTheme,
  frontPhoto,
  backPhoto,
  flapWidthPx,
  panelWidthPx,
  spineWidthPx,
  heightPx,
  hasFlaps,
  panelLabels,
  interactive = false,
  showBindingCues = true,
  showSafeGuides = false,
  backdropOnly = false,
  showBarcodeHint = false,
  dragHoverTarget = null,
  onDragHoverChange,
  onEditSpine,
  onEditBackBlurb,
  onEditFrontFlap,
  onEditBackFlap,
  onDropFrontPhoto,
  onDropBackPhoto,
  onPhotoPanChange,
  onDoubleClickFront,
}) => {
  const archetype = getCoverArchetypeById(config.archetypeId);
  const palette = resolveCoverStudioPalette(archetype, config, bookTheme);
  const metrics = resolveCoverStudioMetrics(formatId, coverType, config, bookMeta);
  const wrapText = resolveCoverWrapText(config, bookCover, bookMeta.title);

  const totalWidthPx = (hasFlaps ? flapWidthPx * 2 : 0) + panelWidthPx * 2 + spineWidthPx;
  const unit = Math.max(0.22, Math.min(panelWidthPx, heightPx) / 360);
  const padPx = Math.max(6, Math.round((metrics.outerPadPct / 100) * Math.min(panelWidthPx, heightPx)));

  const titleFontCss = resolveCoverFontStack(
    config.headlineFontOverride || archetype.headlineFont,
    bookTheme.headingFont
  );
  const bodyFontCss = resolveCoverFontStack(archetype.secondaryFont, bookTheme.bodyFont);

  const isWrapSpanning = Boolean(archetype.wrapSpanning);
  const isLinen = archetype.id === 'gottingen-linen';
  const isObi = archetype.id === 'kyoto-obi';
  const isPoster = archetype.id === 'mid-century-poster';
  const isSilkRoad = archetype.id === 'silk-road-folio';
  const isMilanese = archetype.id === 'milanese-arch';
  const isZurich = archetype.id === 'zurich-grid';
  const isParis = archetype.id === 'paris-monograph';
  const isTokyo = archetype.id === 'tokyo-vertical';
  const isSeoul = archetype.id === 'seoul-overlook';
  const isPacific = archetype.id === 'pacific-highway';
  const isMagnum = archetype.id === 'magnum-reportage';
  const isPhaidon = archetype.id === 'phaidon-split';
  const isNordicFrieze = archetype.id === 'nordic-frieze';
  const isPatagonia = archetype.id === 'patagonia-panorama';

  const wrapInk = palette.wrapInkColor;
  const blurbFontPx = Math.max(7.5, Math.min(13.5, Math.round(11 * unit)));
  const flapFontPx = Math.max(7, Math.min(11.5, Math.round(9.5 * unit)));
  const spineAllCaps = Boolean(
    config.spineAllCaps !== undefined ? config.spineAllCaps : bookCover.spineAllCaps
  );
  const rawInteractiveSpine =
    (config.spineOverride ?? bookCover.spineText) || bookMeta.title || 'Book Title';
  const displayedSpineText = interactive
    ? spineAllCaps
      ? rawInteractiveSpine.toUpperCase()
      : rawInteractiveSpine
    : wrapText.spineText;
  const spineAvailableHeightPx = isObi ? heightPx * 0.54 : heightPx * 0.84;
  const spineFontPx = computeAutoSpineFontSizePx({
    text: displayedSpineText,
    availableHeightPx: spineAvailableHeightPx,
    spineWidthPx,
    unit,
    letterSpacingEm: 0.1,
  });

  const zoom = Math.max(1, Math.min(2.5, config.photoZoom || 1));
  const panX = Math.max(-50, Math.min(50, config.photoPanX || 0));
  const panY = Math.max(-50, Math.min(50, config.photoPanY || 0));

  const showSpanPhoto =
    isWrapSpanning && !backdropOnly && config.usePhoto && Boolean(frontPhoto);
  const spanPhotoSrc = frontPhoto ? frontPhoto.previewSrc || frontPhoto.src : '';
  const showBackVignette =
    !isWrapSpanning && !backdropOnly && Boolean(config.showBackPhoto) && Boolean(backPhoto);

  const handleSpanPanDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onPhotoPanChange || !showSpanPhoto) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origPanX = panX;
    const origPanY = panY;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = rect.width > 0 ? 100 / rect.width : 0.35;
    const scaleY = rect.height > 0 ? 100 / rect.height : 0.35;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) * scaleX;
      const dy = (ev.clientY - startY) * scaleY;
      onPhotoPanChange(
        Math.max(-50, Math.min(50, Math.round(origPanX - dx))),
        Math.max(-50, Math.min(50, Math.round(origPanY - dy)))
      );
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Back-panel decorative framing unique to each archetype (aligned identically with Front Cover geometry)
  const renderBackDecorativeFrame = () => {
    if (isZurich) {
      return (
        <div
          className="absolute flex items-center gap-1.5 pointer-events-none"
          style={{
            top: `${padPx + Math.round(28 * unit)}px`,
            left: `${padPx}px`,
            right: `${padPx}px`,
          }}
        >
          <span
            className="inline-block shrink-0"
            style={{
              width: `${Math.max(10, Math.round(28 * unit))}px`,
              height: `${Math.max(1.5, Math.round(3 * unit))}px`,
              backgroundColor: palette.accentColor,
            }}
          />
          <span
            className="flex-1"
            style={{
              height: '1px',
              backgroundColor: wrapInk,
              opacity: 0.25,
            }}
          />
        </div>
      );
    }
    if (isParis) {
      return (
        <div
          className="absolute pointer-events-none"
          style={{
            inset: `${Math.round(padPx * 1.0)}px`,
            border: `1px solid ${palette.accentColor}44`,
          }}
        />
      );
    }
    if (isMilanese) {
      const frameInset = Math.max(4, Math.round(10 * unit));
      return (
        <div
          className="absolute pointer-events-none"
          style={{
            inset: `${frameInset}px`,
            border: `1px solid ${palette.accentColor}66`,
          }}
        />
      );
    }
    if (isSilkRoad) {
      const outerInset = Math.round(padPx * 0.95);
      const innerGap = Math.max(4, Math.round(7 * unit));
      return (
        <>
          <div
            className="absolute pointer-events-none"
            style={{
              inset: `${outerInset}px`,
              border: `1.5px solid ${palette.accentColor}`,
            }}
          />
          <div
            className="absolute pointer-events-none"
            style={{
              inset: `${outerInset + innerGap}px`,
              border: `1px solid ${palette.accentColor}66`,
            }}
          />
        </>
      );
    }
    if (isObi) {
      // Authentic wraparound washi obi belly-band locked to exact 62%..89% matching Spine & Front Cover
      return (
        <div
          className="absolute inset-x-0 pointer-events-none"
          style={{
            top: '62%',
            height: '27%',
            backgroundColor: palette.bandColor,
            borderTop: `1px solid ${palette.accentColor}55`,
            borderBottom: `1px solid ${palette.accentColor}55`,
          }}
        />
      );
    }
    if (isTokyo) {
      // Complementary asymmetric outer vertical typography column on back cover
      return (
        <div
          className="absolute inset-y-0 left-0 pointer-events-none"
          style={{
            width: '14%',
            backgroundColor: palette.accentColor,
            opacity: 0.16,
            borderRight: `2px solid ${palette.accentColor}`,
          }}
        />
      );
    }
    if (isSeoul) {
      return (
        <div
          className="absolute pointer-events-none"
          style={{
            top: `${Math.round(padPx * 0.92)}px`,
            left: `${padPx}px`,
            right: `${padPx}px`,
            height: '1px',
            backgroundColor: `${palette.accentColor}88`,
          }}
        />
      );
    }
    if (isPacific) {
      return (
        <>
          <div
            className="absolute pointer-events-none"
            style={{
              top: `${padPx}px`,
              left: `${padPx}px`,
              right: `${padPx}px`,
              height: '2px',
              backgroundColor: palette.accentColor,
              opacity: 0.7,
            }}
          />
          <div
            className="absolute pointer-events-none"
            style={{
              bottom: `${padPx}px`,
              left: `${padPx}px`,
              right: `${padPx}px`,
              height: '1px',
              backgroundColor: wrapInk,
              opacity: 0.25,
            }}
          />
        </>
      );
    }
    if (isPoster) {
      // Crisp horizontal poster accent bar aligned with Front Cover's poster rule (no mismatched edge blocks)
      return (
        <>
          <div
            className="absolute pointer-events-none"
            style={{
              top: `${padPx + Math.round(24 * unit)}px`,
              left: `${padPx}px`,
              right: `${padPx}px`,
              height: `${Math.max(2, Math.round(3.5 * unit))}px`,
              backgroundColor: palette.accentColor,
            }}
          />
          <div
            className="absolute pointer-events-none"
            style={{
              bottom: `${padPx}px`,
              left: `${padPx}px`,
              right: `${padPx}px`,
              height: '1px',
              backgroundColor: palette.accentColor,
              opacity: 0.55,
            }}
          />
        </>
      );
    }
    if (isMagnum) {
      return (
        <div
          className="absolute pointer-events-none"
          style={{
            top: `${padPx}px`,
            left: `${padPx}px`,
            width: Math.max(24, Math.round(48 * unit)),
            height: `${Math.max(3, Math.round(4 * unit))}px`,
            backgroundColor: palette.accentColor,
          }}
        />
      );
    }
    if (isPhaidon) {
      // Signature geometric split horizon mirrored on the back cover
      const isVertical = metrics.splitAxis === 'vertical';
      return (
        <div
          className="absolute pointer-events-none"
          style={
            isVertical
              ? {
                  top: '44%',
                  left: 0,
                  right: 0,
                  height: '2px',
                  backgroundColor: palette.accentColor,
                  opacity: 0.75,
                }
              : {
                  top: 0,
                  bottom: 0,
                  right: '46%',
                  width: '2px',
                  backgroundColor: palette.accentColor,
                  opacity: 0.75,
                }
          }
        />
      );
    }
    if (isLinen) {
      // Blind-debossed rectangular recess on the back linen board
      return (
        <div
          className="absolute pointer-events-none rounded-[2px]"
          style={{
            top: '18%',
            bottom: '22%',
            left: '14%',
            right: '14%',
            boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.16), 0 1px 0 rgba(255,255,255,0.22)',
            border: `1px solid ${wrapInk}18`,
          }}
        />
      );
    }
    return null;
  };

  // Spine decorative accents echoing each archetype (pixel-aligned with Front & Back)
  const renderSpineDecorations = () => {
    if (isObi) {
      return (
        <div
          className="absolute inset-x-0 pointer-events-none"
          style={{
            top: '62%',
            height: '27%',
            backgroundColor: palette.bandColor,
            borderTop: `1px solid ${palette.accentColor}55`,
            borderBottom: `1px solid ${palette.accentColor}55`,
          }}
        />
      );
    }
    if (isSilkRoad) {
      // Classical raised-hub gilt spine bands
      return (
        <>
          {[14, 24, 76, 86].map((pct) => (
            <div
              key={pct}
              className="absolute inset-x-1 pointer-events-none"
              style={{
                top: `${pct}%`,
                height: '2px',
                backgroundColor: palette.accentColor,
                opacity: 0.85,
              }}
            />
          ))}
        </>
      );
    }
    if (isPoster) {
      return (
        <>
          <div
            className="absolute inset-x-1 pointer-events-none"
            style={{
              top: `${padPx + Math.round(24 * unit)}px`,
              height: `${Math.max(2, Math.round(3.5 * unit))}px`,
              backgroundColor: palette.accentColor,
            }}
          />
          <div
            className="absolute inset-x-1 pointer-events-none"
            style={{
              bottom: `${padPx}px`,
              height: '1px',
              backgroundColor: palette.accentColor,
              opacity: 0.6,
            }}
          />
        </>
      );
    }
    if (isPhaidon && metrics.splitAxis === 'vertical') {
      return (
        <div
          className="absolute inset-x-0 pointer-events-none"
          style={{
            top: '44%',
            height: '2px',
            backgroundColor: palette.accentColor,
            opacity: 0.75,
          }}
        />
      );
    }
    if (isZurich || isMilanese || isParis || isTokyo || isPhaidon || isMagnum) {
      return (
        <>
          <div
            className="absolute inset-x-1.5 pointer-events-none"
            style={{
              top: '7%',
              height: isZurich || isMagnum ? '4px' : '1.5px',
              backgroundColor: palette.accentColor,
              opacity: 0.9,
            }}
          />
          <div
            className="absolute inset-x-1.5 pointer-events-none"
            style={{
              bottom: '7%',
              height: '1.5px',
              backgroundColor: palette.accentColor,
              opacity: 0.75,
            }}
          />
        </>
      );
    }
    return null;
  };

  const renderFlapPanel = (side: 'back' | 'front') => {
    const textVal = side === 'back' ? wrapText.backFlapText : wrapText.frontFlapText;
    const rawEditable = side === 'back' ? bookCover.backFlapText : bookCover.frontFlapText;
    const onChange = side === 'back' ? onEditBackFlap : onEditFrontFlap;
    const labelText = side === 'back' ? 'BACK FLAP' : 'FRONT FLAP';

    return (
      <div
        data-testid={`cover-wrap-${side}-flap`}
        style={{
          width: flapWidthPx,
          height: heightPx,
          backgroundColor: palette.boardColor,
          color: wrapInk,
          padding: `${Math.max(8, Math.round(padPx * 0.85))}px`,
        }}
        className={`relative shrink-0 flex flex-col justify-between overflow-hidden ${
          isLinen ? 'paper-texture-linen' : ''
        } ${side === 'back' ? 'border-r border-dashed' : 'border-l border-dashed'}`}
      >
        {/* Subtle archetype motif accent inside flaps */}
        {(isMilanese || isSilkRoad) && (
          <div
            className="absolute inset-2 pointer-events-none"
            style={{ border: `1px solid ${palette.accentColor}45` }}
          />
        )}
        {isNordicFrieze && (
          <>
            <div
              className="absolute inset-x-0 pointer-events-none"
              style={{ top: '25%', height: '1px', backgroundColor: `${palette.accentColor}44` }}
            />
            <div
              className="absolute inset-x-0 pointer-events-none"
              style={{ top: '75%', height: '1px', backgroundColor: `${palette.accentColor}44` }}
            />
          </>
        )}
        {isPoster && (
          <div
            className="absolute bottom-0 inset-x-0 pointer-events-none"
            style={{
              height: `${Math.max(2, Math.round(3.5 * unit))}px`,
              backgroundColor: palette.accentColor,
              opacity: 0.85,
            }}
          />
        )}

        <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
          {interactive && !backdropOnly && (
            <span className="text-[8px] tracking-wider opacity-55 font-mono-tabular whitespace-nowrap">
              {labelText}
            </span>
          )}
          <span
            className="block h-[2px]"
            style={{ width: Math.max(12, Math.round(20 * unit)), backgroundColor: palette.accentColor }}
          />
        </div>

        {!backdropOnly && (config.showFlaps !== false) && (
          <div className="relative z-10 flex-1 min-h-0 mt-2.5 flex flex-col">
            {interactive && onChange ? (
              <textarea
                aria-label={side === 'back' ? 'Back flap text' : 'Front flap text'}
                value={config[side === 'back' ? 'backFlapOverride' : 'frontFlapOverride'] ?? rawEditable}
                onChange={(e) => onChange(e.target.value)}
                placeholder={side === 'back' ? 'Author bio & credits…' : 'Book synopsis & notes…'}
                className="w-full flex-1 bg-transparent resize-none outline-none leading-relaxed opacity-90 overflow-hidden placeholder:opacity-45"
                style={{
                  fontFamily: bodyFontCss,
                  color: wrapInk,
                  fontSize: `${flapFontPx}px`,
                }}
              />
            ) : (
              <p
                className="whitespace-pre-wrap leading-relaxed opacity-88 overflow-hidden"
                style={{
                  fontFamily: bodyFontCss,
                  color: wrapInk,
                  fontSize: `${flapFontPx}px`,
                }}
              >
                {textVal}
              </p>
            )}
          </div>
        )}

        {!backdropOnly && (
          <div
            className="relative z-10 pt-2 border-t text-[8px] opacity-60 truncate shrink-0"
            style={{
              borderColor: `${palette.accentColor}44`,
              fontFamily: bodyFontCss,
              color: wrapInk,
            }}
          >
            {side === 'back'
              ? metrics.displayAuthor || bookMeta.author || ''
              : metrics.displayTitle || bookMeta.title}
          </div>
        )}
      </div>
    );
  };

  // Spine text color: for Kyoto Obi, spine sits above the obi band on boardColor; for Patagonia, white over dark scrim
  const spineInkColor = isPatagonia ? '#F8FAFC' : wrapInk;

  return (
    <div
      data-testid="cover-studio-full-wrap"
      data-archetype={archetype.id}
      data-wrap-spanning={isWrapSpanning ? 'true' : 'false'}
      className="relative flex overflow-hidden select-none"
      style={{
        width: totalWidthPx,
        height: heightPx,
        backgroundColor: palette.boardColor,
        color: wrapInk,
      }}
    >
      {/* CONTINUOUS SINGLE-IMAGE SPAN LAYER (Back Cover → Spine → Front Cover) */}
      {isWrapSpanning && (
        <div
          data-testid="cover-wrap-continuous-photo"
          onPointerDown={handleSpanPanDown}
          style={{
            left: hasFlaps ? flapWidthPx : 0,
            width: panelWidthPx * 2 + spineWidthPx,
            top: isNordicFrieze ? '25%' : 0,
            height: isNordicFrieze ? '50%' : '100%',
            backgroundColor: isPatagonia ? palette.boardColor : `${palette.mutedColor}26`,
          }}
          className={`absolute overflow-hidden z-0 ${
            onPhotoPanChange && showSpanPhoto ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
        >
          {showSpanPhoto ? (
            <img
              src={spanPhotoSrc}
              alt={`${bookMeta.title || 'Book'} panoramic wrap cover`}
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full object-cover pointer-events-none select-none"
              style={{
                objectPosition: `${50 + panX}% ${50 + panY}%`,
                transform: zoom !== 1 ? `scale(${zoom})` : undefined,
                transformOrigin: `${50 + panX}% ${50 + panY}%`,
              }}
            />
          ) : !backdropOnly && config.usePhoto ? (
            <div
              className="w-full h-full flex flex-col items-center justify-center gap-1 opacity-45"
              style={{ color: wrapInk }}
            >
              <ImageIcon style={{ width: Math.max(12, 20 * unit), height: Math.max(12, 20 * unit) }} />
              <span style={{ fontSize: `${Math.max(8, Math.round(10 * unit))}px`, fontFamily: bodyFontCss }}>
                Panoramic photo spans Back · Spine · Front
              </span>
            </div>
          ) : null}
        </div>
      )}

      {/* 1. BACK FLAP (Dust Jacket Only) */}
      {hasFlaps && renderFlapPanel('back')}

      {/* 2. BACK COVER PANEL */}
      <div
        data-testid="cover-wrap-back-panel"
        style={{
          width: panelWidthPx,
          height: heightPx,
          backgroundColor: isWrapSpanning ? 'transparent' : palette.boardColor,
          color: isPatagonia ? '#F8FAFC' : isObi ? palette.inkColor : wrapInk,
          padding: `${padPx}px`,
        }}
        onDragOver={(e) => {
          if (!interactive || !onDropBackPhoto) return;
          e.preventDefault();
          onDragHoverChange?.('cover-back');
        }}
        onDragLeave={() => onDragHoverChange?.(null)}
        onDrop={(e) => {
          if (!interactive || !onDropBackPhoto) return;
          e.preventDefault();
          onDragHoverChange?.(null);
          const pid =
            e.dataTransfer.getData('application/x-luster-photo-id') ||
            e.dataTransfer.getData('text/plain');
          if (pid) onDropBackPhoto(pid);
        }}
        className={`relative z-10 shrink-0 flex flex-col justify-between overflow-hidden border-r border-black/15 ${
          isLinen ? 'paper-texture-linen' : ''
        } ${dragHoverTarget === 'cover-back' ? 'ring-3 ring-amber-400 ring-inset' : ''}`}
      >
        {/* Nordic Frieze paper margins over the continuous wrap photo */}
        {isNordicFrieze && (
          <>
            <div
              className="absolute top-0 inset-x-0 pointer-events-none"
              style={{
                height: '25%',
                backgroundColor: palette.boardColor,
                borderBottom: `1px solid ${palette.accentColor}44`,
              }}
            />
            <div
              className="absolute bottom-0 inset-x-0 pointer-events-none"
              style={{
                height: '25%',
                backgroundColor: palette.boardColor,
                borderTop: `1px solid ${palette.accentColor}44`,
              }}
            />
          </>
        )}

        {/* Patagonia Panorama subtle lower scrim for crisp back blurb legibility */}
        {isPatagonia && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(to bottom, rgba(10,14,19,0.22) 0%, rgba(10,14,19,0.12) 45%, rgba(10,14,19,0.72) 100%)',
            }}
          />
        )}

        {renderBackDecorativeFrame()}

        {/* Top Header Meta on Back Cover (never prints archetype country/origin fallback) */}
        <div className="relative z-10 flex items-center justify-between gap-2 shrink-0">
          {interactive && panelLabels && !backdropOnly ? (
            <span
              className="text-[8px] tracking-wider opacity-60 font-mono-tabular"
              style={{ color: isPatagonia ? '#E2E8F0' : wrapInk }}
            >
              BACK COVER ({panelLabels.backWidthIn}")
            </span>
          ) : !backdropOnly && metrics.displayEdition ? (
            <span
              className="text-[8px] uppercase tracking-[0.2em] opacity-65 truncate"
              style={{
                fontFamily: bodyFontCss,
                color: isPatagonia ? '#E2E8F0' : wrapInk,
              }}
            >
              {metrics.displayEdition}
            </span>
          ) : (
            <span />
          )}
          {!backdropOnly && (isZurich || isSeoul || isNordicFrieze) && (
            <span
              className="block h-[2px] shrink-0"
              style={{ width: Math.max(14, Math.round(22 * unit)), backgroundColor: palette.accentColor }}
            />
          )}
        </div>

        {/* Center Back Content (Vignette Photo + Blurb positioned to respect each archetype's motif) */}
        {!backdropOnly && isObi ? (
          <>
            {/* Kyoto Obi: optional back photo sits cleanly in dark upper zone above the obi band */}
            {showBackVignette && backPhoto && (
              <div
                className="absolute inset-x-0 z-10 flex items-center justify-center pointer-events-none"
                style={{ top: '14%', height: '42%', padding: `0 ${padPx}px` }}
              >
                <div
                  className="overflow-hidden shadow-sm h-full"
                  style={{
                    aspectRatio: '4 / 3',
                    maxWidth: '64%',
                    border: `1px solid ${palette.accentColor}66`,
                  }}
                >
                  <img
                    src={backPhoto.previewSrc || backPhoto.src}
                    alt="Back cover artwork"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            )}
            {/* Kyoto Obi: back blurb sits strictly inside the cream washi obi band (locked 62%..89%) */}
            {config.showBackBlurb !== false && (
              <div
                className="absolute inset-x-0 z-20 flex items-center justify-center overflow-hidden"
                style={{
                  top: '62%',
                  height: '27%',
                  padding: `${Math.max(4, Math.round(6 * unit))}px ${Math.max(10, Math.round(padPx * 1.15))}px`,
                }}
              >
                {interactive && onEditBackBlurb ? (
                  <textarea
                    aria-label="Back cover blurb"
                    value={config.backBlurbOverride ?? bookCover.backBlurb}
                    onChange={(e) => onEditBackBlurb(e.target.value)}
                    rows={3}
                    placeholder="Write a back cover synopsis or travel note…"
                    className="w-full bg-transparent resize-none outline-none leading-snug text-center overflow-hidden placeholder:opacity-45"
                    style={{
                      fontFamily: bodyFontCss,
                      color: palette.inkColor,
                      fontSize: `${Math.max(7.5, Math.min(12.5, Math.round(10 * unit)))}px`,
                    }}
                  />
                ) : (
                  <p
                    className="whitespace-pre-wrap leading-snug text-center line-clamp-4"
                    style={{
                      fontFamily: bodyFontCss,
                      color: palette.inkColor,
                      fontSize: `${Math.max(7.5, Math.min(12.5, Math.round(10 * unit)))}px`,
                    }}
                  >
                    {wrapText.backBlurb}
                  </p>
                )}
              </div>
            )}
          </>
        ) : !backdropOnly && isNordicFrieze ? (
          /* Nordic Frieze: back blurb strictly below the 25%-75% panoramic ribbon inside the lower chalk margin */
          config.showBackBlurb !== false ? (
            <div
              className="absolute inset-x-0 z-20 flex items-start"
              style={{
                top: '77%',
                bottom: showBarcodeHint ? '11%' : '4%',
                padding: `0 ${padPx}px`,
              }}
            >
              {interactive && onEditBackBlurb ? (
                <textarea
                  aria-label="Back cover blurb"
                  value={config.backBlurbOverride ?? bookCover.backBlurb}
                  onChange={(e) => onEditBackBlurb(e.target.value)}
                  rows={2}
                  placeholder="Write a back cover synopsis or travel note…"
                  className="w-full h-full bg-transparent resize-none outline-none leading-snug text-left overflow-hidden placeholder:opacity-45"
                  style={{
                    fontFamily: bodyFontCss,
                    color: wrapInk,
                    fontSize: `${Math.max(7, Math.min(11.5, Math.round(9.5 * unit)))}px`,
                  }}
                />
              ) : (
                <p
                  className="whitespace-pre-wrap leading-snug text-left opacity-90 line-clamp-3"
                  style={{
                    fontFamily: bodyFontCss,
                    color: wrapInk,
                    fontSize: `${Math.max(7, Math.min(11.5, Math.round(9.5 * unit)))}px`,
                  }}
                >
                  {wrapText.backBlurb}
                </p>
              )}
            </div>
          ) : null
        ) : !backdropOnly ? (
          <div
            className={`relative z-10 flex-1 min-h-0 flex flex-col ${
              isPatagonia ? 'justify-end pb-2' : 'justify-center'
            } gap-2`}
            style={{
              paddingLeft: isTokyo ? '16%' : isSilkRoad || isMilanese ? '8%' : undefined,
              paddingRight: isSilkRoad || isMilanese ? '8%' : undefined,
            }}
          >
            {showBackVignette && backPhoto && (
              <div
                className={`mx-auto overflow-hidden shadow-sm shrink-0 ${
                  isMilanese ? 'rounded-t-full' : 'rounded-[1px]'
                }`}
                style={{
                  width: isParis || isLinen ? '46%' : '56%',
                  aspectRatio: isMilanese ? '3 / 4' : '4 / 3',
                  maxHeight: '42%',
                  border: `1px solid ${palette.accentColor}66`,
                }}
              >
                <img
                  src={backPhoto.previewSrc || backPhoto.src}
                  alt="Back cover artwork"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {config.showBackBlurb !== false && (
              <div className="w-full">
                {interactive && onEditBackBlurb ? (
                  <textarea
                    aria-label="Back cover blurb"
                    value={config.backBlurbOverride ?? bookCover.backBlurb}
                    onChange={(e) => onEditBackBlurb(e.target.value)}
                    rows={4}
                    placeholder="Write a back cover synopsis or travel note…"
                    className={`w-full bg-transparent resize-none outline-none leading-relaxed overflow-hidden placeholder:opacity-45 ${
                      isZurich || isTokyo || isPacific || isMagnum || isPatagonia
                        ? 'text-left'
                        : 'text-center'
                    }`}
                    style={{
                      fontFamily: bodyFontCss,
                      color: isPatagonia ? '#F8FAFC' : wrapInk,
                      fontSize: `${blurbFontPx}px`,
                    }}
                  />
                ) : (
                  <p
                    className={`whitespace-pre-wrap leading-relaxed opacity-92 line-clamp-6 ${
                      isZurich || isTokyo || isPacific || isMagnum || isPatagonia
                        ? 'text-left'
                        : 'text-center'
                    }`}
                    style={{
                      fontFamily: bodyFontCss,
                      color: isPatagonia ? '#F8FAFC' : wrapInk,
                      fontSize: `${blurbFontPx}px`,
                    }}
                  >
                    {wrapText.backBlurb}
                  </p>
                )}
              </div>
            )}
          </div>
        ) : null}

        {/* Footer Barcode Zone (Editing Canvas Only) */}
        <div
          className={`relative z-10 flex items-center justify-between pt-1 shrink-0 ${
            isPoster ? 'pb-2' : ''
          }`}
        >
          {showBarcodeHint && !backdropOnly ? (
            <div className="mx-auto px-2 py-0.5 bg-white/90 text-stone-800 text-[8px] font-mono-tabular rounded-xs">
              ISBN / BLURB BARCODE ZONE
            </div>
          ) : (
            <span className="h-1" />
          )}
        </div>
      </div>

      {/* 3. SPINE PANEL */}
      <div
        data-testid="cover-spine-panel"
        style={{
          width: spineWidthPx,
          height: heightPx,
          backgroundColor: isWrapSpanning ? 'transparent' : palette.boardColor,
          color: spineInkColor,
        }}
        className={`relative z-10 shrink-0 flex items-center justify-center border-r border-black/15 overflow-hidden ${
          isLinen ? 'paper-texture-linen' : ''
        }`}
      >
        {/* Subtle spine shading & Nordic Frieze paper bands */}
        {!isWrapSpanning && (
          <div className="absolute inset-0 bg-black/8 pointer-events-none" />
        )}
        {isPatagonia && (
          <div className="absolute inset-0 bg-black/38 pointer-events-none" />
        )}
        {isNordicFrieze && (
          <>
            <div
              className="absolute top-0 inset-x-0 pointer-events-none"
              style={{
                height: '25%',
                backgroundColor: palette.boardColor,
                borderBottom: `1px solid ${palette.accentColor}44`,
              }}
            />
            <div
              className="absolute bottom-0 inset-x-0 pointer-events-none"
              style={{
                height: '25%',
                backgroundColor: palette.boardColor,
                borderTop: `1px solid ${palette.accentColor}44`,
              }}
            />
            {/* Translucent vertical spine label plate so the full spine title never truncates over the photo ribbon */}
            <div
              className="absolute inset-y-[6%] inset-x-[10%] pointer-events-none rounded-[1px]"
              style={{
                backgroundColor: palette.boardColor,
                opacity: 0.88,
                border: `1px solid ${palette.accentColor}30`,
              }}
            />
          </>
        )}

        {renderSpineDecorations()}

        {!backdropOnly && config.showSpine !== false && (
          <div
            className={`relative z-10 w-full flex items-center justify-center overflow-hidden ${
              isObi ? 'h-[54%] self-start mt-[4%]' : 'h-[84%]'
            }`}
          >
            {interactive && onEditSpine ? (
              <input
                type="text"
                aria-label="Spine text"
                value={config.spineOverride ?? bookCover.spineText}
                placeholder={bookMeta.title || 'Book Title'}
                onChange={(e) => onEditSpine(e.target.value)}
                style={{
                  writingMode: 'vertical-rl',
                  fontFamily: titleFontCss,
                  color: spineInkColor,
                  fontSize: `${spineFontPx}px`,
                  lineHeight: 1.35,
                  textTransform: spineAllCaps ? 'uppercase' : 'none',
                }}
                className="h-full w-full bg-transparent text-center font-medium tracking-widest outline-none placeholder:opacity-75"
              />
            ) : (
              <span
                data-testid="review-cover-spine-text"
                style={{
                  writingMode: 'vertical-rl',
                  fontFamily: titleFontCss,
                  color: spineInkColor,
                  fontSize: `${spineFontPx}px`,
                  lineHeight: 1.35,
                }}
                className="tracking-widest font-semibold opacity-95 whitespace-nowrap overflow-hidden max-h-full px-0.5"
              >
                {wrapText.spineText}
              </span>
            )}
          </div>
        )}
      </div>

      {/* 4. FRONT COVER PANEL */}
      <div
        data-testid="cover-wrap-front-panel"
        style={{ width: panelWidthPx, height: heightPx }}
        onDragOver={(e) => {
          if (!interactive || !onDropFrontPhoto) return;
          e.preventDefault();
          onDragHoverChange?.('cover-front');
        }}
        onDragLeave={() => onDragHoverChange?.(null)}
        onDrop={(e) => {
          if (!interactive || !onDropFrontPhoto) return;
          e.preventDefault();
          onDragHoverChange?.(null);
          const pid =
            e.dataTransfer.getData('application/x-luster-photo-id') ||
            e.dataTransfer.getData('text/plain');
          if (pid) onDropFrontPhoto(pid);
        }}
        onDoubleClick={interactive ? onDoubleClickFront : undefined}
        title={
          interactive
            ? 'Double-click to open Cover Designer Studio, or drop a photo to swap the cover image'
            : undefined
        }
        className={`relative z-10 shrink-0 overflow-hidden ${
          dragHoverTarget === 'cover-front' ? 'ring-3 ring-amber-400 ring-inset' : ''
        }`}
      >
        <CoverStudioRenderer
          config={config}
          formatId={formatId}
          coverType={coverType}
          bookMeta={bookMeta}
          bookTheme={bookTheme}
          photo={frontPhoto}
          widthPx={panelWidthPx}
          heightPx={heightPx}
          showBindingCues={showBindingCues}
          showSafeGuides={false}
          backdropOnly={backdropOnly}
          suppressPhoto={isWrapSpanning}
          onPhotoPanChange={isWrapSpanning ? undefined : onPhotoPanChange}
        />
      </div>

      {/* 5. FRONT FLAP (Dust Jacket Only) */}
      {hasFlaps && renderFlapPanel('front')}

      {/* Optional Full-Wrap Bleed & Safe-Zone Guides */}
      {showSafeGuides && (
        <div className="absolute inset-0 pointer-events-none z-30">
          <div className="absolute inset-0 border-2 border-dashed border-rose-500/80" />
          <div className="absolute inset-2 border border-dashed border-sky-400/85" />
        </div>
      )}
    </div>
  );
};
