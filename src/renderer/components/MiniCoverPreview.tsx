import React, { useEffect, useRef, useState } from 'react';
import type {
  BlurbFormatId,
  BookTheme,
  CoverPanelContent,
  CoverType,
  PhotoAsset,
  ResolvedBookTheme,
} from '../uiTypes';
import { BLURB_FORMATS, computeCoverDimensions } from '../lib/blurbSpecs';
import {
  getCoverArchetypeById,
  getEffectiveCoverMode,
  getEffectiveCoverStudioConfig,
  resolveCoverStudioPalette,
  resolveReadableWrapInk,
} from '../lib/coverStudioEngine';
import { CoverStudioRenderer } from './CoverStudioRenderer';
import { CoverManualFrontPanel } from './CoverManualFrontPanel';

const REF_COVER_HEIGHT_PX = 360;

export interface MiniCoverPreviewProps {
  title: string;
  subtitle?: string;
  author?: string;
  formatId: BlurbFormatId;
  coverType: CoverType;
  pageCount: number;
  cover: CoverPanelContent;
  theme: BookTheme | ResolvedBookTheme;
  photoMap: Map<string, PhotoAsset>;
  widthPx?: number;
  heightPx?: number;
  showBindingCues?: boolean;
}

/**
 * Accurate front-cover miniature renderer for both Studio covers (with optional overlay elements)
 * and Manual / Converted-wrap covers. Used in PageFilmstrip and LibraryHome Bookshelf cards.
 */
export const MiniCoverPreview: React.FC<MiniCoverPreviewProps> = React.memo(
  ({
    title,
    subtitle = '',
    author = '',
    formatId,
    coverType,
    pageCount,
    cover,
    theme,
    photoMap,
    widthPx,
    heightPx,
    showBindingCues = true,
  }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [measured, setMeasured] = useState<{ w: number; h: number }>({ w: 180, h: 180 });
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

    const format = BLURB_FORMATS[formatId];
    const effectiveW = widthPx ?? measured.w;
    const effectiveH = heightPx ?? measured.h;
    const refH = REF_COVER_HEIGHT_PX;
    const refW = (format.trimWidthIn / format.trimHeightIn) * refH;
    const scaleX = effectiveW / refW;
    const scaleY = effectiveH / refH;

    const syntheticBook = {
      title,
      subtitle,
      author,
      formatId,
      coverType,
      cover,
      photos: Array.from(photoMap.values()),
    };

    const coverMode = getEffectiveCoverMode(syntheticBook as Parameters<typeof getEffectiveCoverMode>[0]);
    const studioConfig = getEffectiveCoverStudioConfig(
      syntheticBook as Parameters<typeof getEffectiveCoverStudioConfig>[0]
    );
    const archetype = getCoverArchetypeById(studioConfig.archetypeId);
    const studioPalette = resolveCoverStudioPalette(archetype, studioConfig, theme);
    const studioPhoto = studioConfig.photoId ? photoMap.get(studioConfig.photoId) ?? null : null;

    const coverBg =
      cover.backgroundColor ||
      (coverMode === 'studio' ? studioPalette.boardColor : theme.coverBg);
    const preferredInk =
      cover.textColor ||
      (coverMode === 'studio' ? studioPalette.wrapInkColor : theme.coverText);
    const coverText = cover.textColor
      ? cover.textColor
      : resolveReadableWrapInk(
          coverBg,
          preferredInk,
          coverMode === 'studio' ? studioPalette.bandColor : undefined
        );

    const coverDims = computeCoverDimensions({
      formatId,
      coverType,
      paperType: 'proline-uncoated',
      pages: Array.from({ length: Math.max(20, pageCount) }) as never[],
      coverOverride: { enabled: false },
    });
    const frontOffsetIn =
      (coverDims.hasFlaps ? coverDims.flapWidthIn : 0) +
      coverDims.frontWidthIn +
      coverDims.spineWidthIn;
    const frontOffsetPx = (frontOffsetIn / coverDims.heightIn) * refH;
    const totalWrapRefW = (coverDims.totalWidthIn / coverDims.heightIn) * refH;

    const isConvertedWrapManual =
      coverMode === 'manual' && Boolean(cover.manual?.wrapElements);
    const hasManualElements =
      coverMode === 'manual' &&
      !isConvertedWrapManual &&
      Array.isArray(cover.manual?.frontElements) &&
      cover.manual!.frontElements.length > 0;
    const legacyFrontPhoto = cover.frontPhotoId ? photoMap.get(cover.frontPhotoId) ?? null : null;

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
            backgroundColor: coverBg,
            color: coverText,
          }}
          className="relative overflow-hidden"
        >
          {coverMode === 'studio' ? (
            <>
              <CoverStudioRenderer
                config={studioConfig}
                formatId={formatId}
                coverType={coverType}
                bookMeta={{ title, subtitle, author }}
                bookTheme={theme}
                photo={studioPhoto}
                widthPx={refW}
                heightPx={refH}
                showBindingCues={showBindingCues}
                thumbnail
              />
              {studioConfig.overlayElements && studioConfig.overlayElements.length > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: -frontOffsetPx,
                    width: totalWrapRefW,
                    height: refH,
                  }}
                >
                  <CoverManualFrontPanel
                    elements={studioConfig.overlayElements}
                    trimWidthIn={coverDims.totalWidthIn}
                    trimHeightIn={coverDims.heightIn}
                    widthPx={totalWrapRefW}
                    heightPx={refH}
                    backgroundColor="transparent"
                    textColor={coverText}
                    photoMap={photoMap}
                    interactive={false}
                    overlayMode
                  />
                </div>
              )}
            </>
          ) : isConvertedWrapManual ? (
            <>
              {cover.manual?.backdropStudio && (
                <CoverStudioRenderer
                  config={cover.manual.backdropStudio}
                  formatId={formatId}
                  coverType={coverType}
                  bookMeta={{ title, subtitle, author }}
                  bookTheme={theme}
                  photo={null}
                  widthPx={refW}
                  heightPx={refH}
                  showBindingCues={showBindingCues}
                  thumbnail
                  backdropOnly
                />
              )}
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: -frontOffsetPx,
                  width: totalWrapRefW,
                  height: refH,
                }}
              >
                <CoverManualFrontPanel
                  elements={cover.manual?.wrapElements ?? []}
                  trimWidthIn={coverDims.totalWidthIn}
                  trimHeightIn={coverDims.heightIn}
                  widthPx={totalWrapRefW}
                  heightPx={refH}
                  backgroundColor={
                    cover.manual?.backdropStudio
                      ? 'transparent'
                      : cover.manual?.backgroundColor || coverBg
                  }
                  textColor={cover.manual?.textColor || coverText}
                  photoMap={photoMap}
                  interactive={false}
                  overlayMode={Boolean(cover.manual?.backdropStudio)}
                />
              </div>
            </>
          ) : hasManualElements ? (
            <CoverManualFrontPanel
              elements={cover.manual!.frontElements}
              trimWidthIn={format.trimWidthIn}
              trimHeightIn={format.trimHeightIn}
              widthPx={refW}
              heightPx={refH}
              backgroundColor={cover.manual?.backgroundColor || coverBg}
              textColor={cover.manual?.textColor || coverText}
              photoMap={photoMap}
              interactive={false}
            />
          ) : (
            <div className="relative w-full h-full flex flex-col justify-between p-6">
              {legacyFrontPhoto && (
                <img
                  src={legacyFrontPhoto.thumbnailSrc || legacyFrontPhoto.previewSrc || legacyFrontPhoto.src}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/10" />
              <div className="relative z-10 mt-auto">
                <p
                  className="text-2xl font-semibold leading-tight text-white drop-shadow-xs truncate"
                  style={{ fontFamily: theme.headingFont }}
                >
                  {title}
                </p>
                {subtitle && (
                  <p className="text-sm text-stone-200/90 mt-1 truncate">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Subtle spine crease */}
          {showBindingCues && (
            <div
              className="absolute inset-y-0 left-0 w-4 pointer-events-none z-30"
              style={{
                background:
                  'linear-gradient(to right, rgba(0,0,0,0.26), rgba(255,255,255,0.16) 38%, rgba(0,0,0,0.06) 65%, transparent)',
              }}
            />
          )}
        </div>
      </div>
    );
  }
);
MiniCoverPreview.displayName = 'MiniCoverPreview';
