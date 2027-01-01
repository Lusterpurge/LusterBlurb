import React, { useEffect, useRef, useState } from 'react';
import type {
  BookPage,
  BookTheme,
  MarginPosition,
  PageMarginSlots,
  PhotoAsset,
  ResolvedBookTheme,
  SpannedPhotoElement,
} from '../uiTypes';
import { SECTION_LABELS } from '../lib/blurbSpecs';
import {
  FLOURISH_LIBRARY,
  computeVisiblePhotoGeometry,
  getMarginSlotRect,
  isMarginSlotCoveredByPhoto,
} from '../lib/editingHelpers';

const REF_HEIGHT_PX = 360;

export interface MiniPagePreviewProps {
  page: BookPage;
  side: 'left' | 'right';
  pageNumber: number | null;
  trimWidthIn: number;
  trimHeightIn: number;
  safeMarginIn: number;
  theme: BookTheme | ResolvedBookTheme;
  photoMap: Map<string, PhotoAsset>;
  defaultMarginSlots?: PageMarginSlots;
  bookTitle?: string;
  bookSubtitle?: string;
  bookAuthor?: string;
  sectionDisplayLabel?: string;
  widthPx?: number;
  heightPx?: number;
}

/**
 * High-fidelity miniature renderer for an interior BookPage.
 * Renders onto a normalized 360px-tall physical-inch coordinate canvas and scales down with CSS transform
 * so typography, borders, shadows, photo zoom/pan/rotation, backgrounds, strips, and margin elements
 * accurately mirror SpreadCanvas.
 */
export const MiniPagePreview: React.FC<MiniPagePreviewProps> = React.memo(
  ({
    page,
    side,
    pageNumber,
    trimWidthIn,
    trimHeightIn,
    safeMarginIn,
    theme,
    photoMap,
    defaultMarginSlots,
    bookTitle = '',
    bookSubtitle = '',
    bookAuthor = '',
    sectionDisplayLabel,
    widthPx,
    heightPx,
  }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [measured, setMeasured] = useState<{ w: number; h: number }>({ w: 140, h: 140 });
    const needsMeasure = widthPx === undefined || heightPx === undefined;

    useEffect(() => {
      if (!needsMeasure) return;
      const el = containerRef.current;
      if (!el) return;
      const measure = () => {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setMeasured((prev) =>
            Math.abs(prev.w - rect.width) < 0.5 && Math.abs(prev.h - rect.height) < 0.5
              ? prev
              : { w: rect.width, h: rect.height }
          );
        }
      };
      measure();
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
      }
      return undefined;
    }, [needsMeasure]);

    const effectiveW = widthPx ?? measured.w;
    const effectiveH = heightPx ?? measured.h;
    const refH = REF_HEIGHT_PX;
    const refW = (trimWidthIn / trimHeightIn) * refH;
    const ppi = refH / trimHeightIn;
    const scaleX = effectiveW / refW;
    const scaleY = effectiveH / refH;

    const bgPhoto = page.background.photoId ? photoMap.get(page.background.photoId) : null;
    const slots = page.marginSlots ?? defaultMarginSlots;

    return (
      <div
        ref={containerRef}
        style={
          needsMeasure
            ? { width: '100%', height: '100%' }
            : { width: effectiveW, height: effectiveH }
        }
        className="relative overflow-hidden pointer-events-none select-none"
      >
        <div
          style={{
            width: refW,
            height: refH,
            transform: `scale(${scaleX}, ${scaleY})`,
            transformOrigin: 'top left',
          }}
          className="relative overflow-hidden"
        >
          {/* Page Background */}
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
              src={bgPhoto.thumbnailSrc || bgPhoto.previewSrc || bgPhoto.src}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover"
              style={{ opacity: page.background.photoOpacity ?? 0.25 }}
            />
          )}

          {/* Header Strip */}
          {page.strips.headerEnabled && (
            <div
              className="absolute top-0 inset-x-0 px-6 flex items-center justify-center z-25"
              style={{
                height: safeMarginIn * ppi,
                color: theme.textMuted,
                fontFamily: theme.bodyFont,
                fontSize: `${Math.max(8, ppi * 0.11)}px`,
              }}
            >
              <span className="tracking-widest opacity-80 truncate">
                {page.strips.headerText || bookTitle}
              </span>
            </div>
          )}

          {/* Footer Strip */}
          {page.strips.footerEnabled && (
            <div
              className="absolute bottom-0 inset-x-0 px-8 flex items-center justify-center z-25"
              style={{
                height: safeMarginIn * ppi,
                color: theme.textMuted,
                fontFamily: theme.bodyFont,
                fontSize: `${Math.max(8, ppi * 0.11)}px`,
              }}
            >
              <span className="opacity-80 truncate">
                {page.strips.footerText || bookSubtitle || bookAuthor}
              </span>
            </div>
          )}

          {/* Sider Strip */}
          {page.strips.siderEnabled && (
            <div
              className={`absolute inset-y-8 flex items-center justify-center z-25 ${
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
                {page.strips.siderText || sectionDisplayLabel || SECTION_LABELS[page.section]}
              </span>
            </div>
          )}

          {/* Elements */}
          {page.elements.map((el) => {
            const leftPx = el.rect.x * ppi;
            const topPx = el.rect.y * ppi;
            const elW = el.rect.width * ppi;
            const elH = el.rect.height * ppi;

            if (el.type === 'photo') {
              const photo = el.photoId ? photoMap.get(el.photoId) : null;
              const borderPx = el.borderWidthIn > 0 ? Math.max(1, el.borderWidthIn * ppi) : 0;
              const radiusPx = el.cornerRadiusIn ? el.cornerRadiusIn * ppi : 0;
              const innerRadiusPx = radiusPx > 0 ? Math.max(0, radiusPx - borderPx) : 0;
              const shadowCss =
                el.shadow === 'lifted'
                  ? '0 10px 22px -4px rgba(28, 25, 23, 0.35)'
                  : el.shadow === 'soft'
                  ? '0 4px 12px -2px rgba(28, 25, 23, 0.22)'
                  : undefined;

              const geom = photo
                ? computeVisiblePhotoGeometry(
                    elW,
                    elH,
                    photo.widthPx,
                    photo.heightPx,
                    el.zoom,
                    el.panX,
                    el.panY,
                    el.rotation
                  )
                : null;

              return (
                <div
                  key={el.id}
                  style={{
                    left: leftPx,
                    top: topPx,
                    width: elW,
                    height: elH,
                  }}
                  className="absolute z-10"
                >
                  {photo && geom && geom.hasVisibleArea ? (
                    <div
                      style={{
                        left: geom.visibleLeft,
                        top: geom.visibleTop,
                        width: geom.visibleWidth,
                        height: geom.visibleHeight,
                        border:
                          borderPx > 0
                            ? `${borderPx}px solid ${el.borderColor || theme.borderDefault}`
                            : undefined,
                        borderRadius: radiusPx > 0 ? `${radiusPx}px` : undefined,
                        boxShadow: shadowCss,
                        boxSizing: 'border-box',
                      }}
                      className="absolute overflow-hidden"
                    >
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          borderRadius: innerRadiusPx > 0 ? `${innerRadiusPx}px` : undefined,
                        }}
                        className="relative overflow-hidden"
                      >
                        <img
                          src={photo.thumbnailSrc || photo.previewSrc || photo.src}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          draggable={false}
                          style={{
                            position: 'absolute',
                            left: geom.imgLeft - borderPx,
                            top: geom.imgTop - borderPx,
                            width: geom.imgWidth,
                            height: geom.imgHeight,
                            maxWidth: 'none',
                            transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                            transformOrigin: 'center center',
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{
                        borderRadius: radiusPx > 0 ? `${radiusPx}px` : undefined,
                      }}
                      className="w-full h-full bg-stone-200/75 border border-dashed border-stone-400/60"
                    />
                  )}
                </div>
              );
            }

            // Text box
            const fontSizePx = Math.max(7, (el.fontSizePt / 72) * ppi);
            return (
              <div
                key={el.id}
                style={{
                  left: leftPx,
                  top: topPx,
                  width: elW,
                  height: elH,
                }}
                className="absolute z-15 overflow-hidden"
              >
                {el.backgroundColor && (el.backgroundOpacity ?? 0) > 0 && (
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundColor: el.backgroundColor,
                      opacity: el.backgroundOpacity,
                    }}
                  />
                )}
                {el.content.trim().length > 0 ? (
                  <div
                    style={{
                      fontFamily: el.fontFamily,
                      fontSize: `${fontSizePx}px`,
                      fontWeight: el.bold ? 700 : 400,
                      fontStyle: el.italic ? 'italic' : 'normal',
                      textDecoration: el.underline ? 'underline' : 'none',
                      textAlign: el.align,
                      color: el.color,
                      lineHeight: 1.35,
                    }}
                    className="relative w-full h-full px-1 py-0.5 whitespace-pre-wrap break-words overflow-hidden"
                  >
                    {el.content}
                  </div>
                ) : (
                  <div className="w-full h-full bg-stone-300/20 border border-dashed border-stone-300/60 rounded-[2px]" />
                )}
              </div>
            );
          })}

          {/* Legacy Page Number */}
          {page.pageNumber.visible && pageNumber !== null && (
            <div
              style={{
                bottom: safeMarginIn * 0.42 * ppi,
                left: side === 'left' ? safeMarginIn * 0.72 * ppi : undefined,
                right: side === 'right' ? safeMarginIn * 0.72 * ppi : undefined,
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
                isMarginSlotCoveredByPhoto(page, pos, trimWidthIn, trimHeightIn, side)
              ) {
                return null;
              }
              const rect = getMarginSlotRect(pos, trimWidthIn, trimHeightIn, side);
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
                    <span className="font-mono-tabular px-1 rounded bg-white/50">{pageNumber}</span>
                  )}
                  {cfg.kind === 'text' && (
                    <span className="truncate opacity-85 tracking-wide">
                      {cfg.text || bookTitle}
                    </span>
                  )}
                  {cfg.kind === 'flourish' && (() => {
                    const fl = FLOURISH_LIBRARY[cfg.flourishId ?? 'classic-rule'];
                    const wPx = isVerticalFlourish
                      ? Math.max(24, rect.height * ppi * 0.85)
                      : undefined;
                    const hPx = isVerticalFlourish
                      ? Math.max(10, rect.width * ppi * 0.85)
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
            })}

          {/* Subtle Center Spine Gutter Fold Shadow */}
          <div
            className={`absolute inset-y-0 w-9 z-20 ${
              side === 'left' ? 'right-0 book-gutter-left' : 'left-0 book-gutter-right'
            }`}
          />
        </div>
      </div>
    );
  }
);
MiniPagePreview.displayName = 'MiniPagePreview';

export interface MiniSpannedPhotosOverlayProps {
  spannedPhotos: SpannedPhotoElement[];
  trimWidthIn: number;
  trimHeightIn: number;
  spreadWidthPx: number;
  spreadHeightPx: number;
  theme: BookTheme | ResolvedBookTheme;
  photoMap: Map<string, PhotoAsset>;
}

/**
 * Renders spanned 2-page photos at their exact physical-inch position over a miniature 2-page spread.
 */
export const MiniSpannedPhotosOverlay: React.FC<MiniSpannedPhotosOverlayProps> = React.memo(
  ({
    spannedPhotos,
    trimWidthIn,
    trimHeightIn,
    spreadWidthPx,
    spreadHeightPx,
    theme,
    photoMap,
  }) => {
    if (spannedPhotos.length === 0) return null;
    const refH = REF_HEIGHT_PX;
    const refW = ((trimWidthIn * 2) / trimHeightIn) * refH;
    const ppi = refH / trimHeightIn;
    const scaleX = spreadWidthPx / refW;
    const scaleY = spreadHeightPx / refH;

    return (
      <div
        style={{ width: spreadWidthPx, height: spreadHeightPx }}
        className="absolute inset-0 overflow-hidden pointer-events-none z-20"
      >
        <div
          style={{
            width: refW,
            height: refH,
            transform: `scale(${scaleX}, ${scaleY})`,
            transformOrigin: 'top left',
          }}
          className="relative"
        >
          {spannedPhotos.map((sp) => {
            const photo = sp.photoId ? photoMap.get(sp.photoId) : null;
            const leftPx = sp.rect.x * ppi;
            const topPx = sp.rect.y * ppi;
            const elW = sp.rect.width * ppi;
            const elH = sp.rect.height * ppi;
            const borderPx = sp.borderWidthIn > 0 ? Math.max(1, sp.borderWidthIn * ppi) : 0;
            const radiusPx = sp.cornerRadiusIn ? sp.cornerRadiusIn * ppi : 0;
            const innerRadiusPx = radiusPx > 0 ? Math.max(0, radiusPx - borderPx) : 0;
            const shadowCss =
              sp.shadow === 'lifted'
                ? '0 10px 22px -4px rgba(28, 25, 23, 0.35)'
                : sp.shadow === 'soft'
                ? '0 4px 12px -2px rgba(28, 25, 23, 0.22)'
                : undefined;

            const geom = photo
              ? computeVisiblePhotoGeometry(
                  elW,
                  elH,
                  photo.widthPx,
                  photo.heightPx,
                  sp.zoom,
                  sp.panX,
                  sp.panY,
                  sp.rotation
                )
              : null;

            return (
              <div
                key={sp.id}
                style={{ left: leftPx, top: topPx, width: elW, height: elH }}
                className="absolute"
              >
                {photo && geom && geom.hasVisibleArea ? (
                  <div
                    style={{
                      left: geom.visibleLeft,
                      top: geom.visibleTop,
                      width: geom.visibleWidth,
                      height: geom.visibleHeight,
                      border:
                        borderPx > 0
                          ? `${borderPx}px solid ${sp.borderColor || theme.borderDefault}`
                          : undefined,
                      borderRadius: radiusPx > 0 ? `${radiusPx}px` : undefined,
                      boxShadow: shadowCss,
                      boxSizing: 'border-box',
                    }}
                    className="absolute overflow-hidden"
                  >
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: innerRadiusPx > 0 ? `${innerRadiusPx}px` : undefined,
                      }}
                      className="relative overflow-hidden"
                    >
                      <img
                        src={photo.thumbnailSrc || photo.previewSrc || photo.src}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        draggable={false}
                        style={{
                          position: 'absolute',
                          left: geom.imgLeft - borderPx,
                          top: geom.imgTop - borderPx,
                          width: geom.imgWidth,
                          height: geom.imgHeight,
                          maxWidth: 'none',
                          transform: sp.rotation ? `rotate(${sp.rotation}deg)` : undefined,
                          transformOrigin: 'center center',
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div
                    style={{ borderRadius: radiusPx > 0 ? `${radiusPx}px` : undefined }}
                    className="w-full h-full bg-stone-200/75 border border-dashed border-stone-400/60"
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }
);
MiniSpannedPhotosOverlay.displayName = 'MiniSpannedPhotosOverlay';
