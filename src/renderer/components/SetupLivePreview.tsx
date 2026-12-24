import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Columns2, Grid, Image as ImageIcon } from 'lucide-react';
import type {
  BlurbFormatId,
  CoverMode,
  CoverStudioConfig,
  CoverType,
  PaperType,
  PhotoAsset,
  ResolvedBookTheme,
  SectionType,
} from '../uiTypes';
import { BLURB_FORMATS } from '../lib/blurbSpecs';
import {
  BLURB_COVER_GUIDES,
  BLURB_PAPER_GUIDES,
  SETUP_SELECTABLE_SECTIONS,
  calculateBookEstimate,
  computeFixedScaleGridMetrics,
} from '../lib/setupSpecsEngine';
import { CoverStudioRenderer } from './CoverStudioRenderer';
import { getCoverArchetypeById, resolveCoverStudioPalette } from '../lib/coverStudioEngine';

export type SetupPreviewSubject = 'cover' | Exclude<SectionType, 'cover'>;

interface SetupLivePreviewProps {
  title: string;
  subtitle: string;
  author: string;
  formatId: BlurbFormatId;
  coverType: CoverType;
  paperType: PaperType;
  pageCount: number;
  theme: ResolvedBookTheme;
  photos: PhotoAsset[];
  featuredPhotoId: string | null;
  previewSubject: SetupPreviewSubject;
  onChangePreviewSubject: (subject: SetupPreviewSubject) => void;
  coverMode?: CoverMode;
  coverStudio?: CoverStudioConfig;
}

export const SetupLivePreview: React.FC<SetupLivePreviewProps> = ({
  title,
  subtitle,
  author,
  formatId,
  coverType,
  paperType,
  pageCount,
  theme,
  photos,
  featuredPhotoId,
  previewSubject,
  onChangePreviewSubject,
  coverMode,
  coverStudio,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 700,
    height: 500,
  });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const format = BLURB_FORMATS[formatId];
  const coverGuide = BLURB_COVER_GUIDES[coverType];
  const paperGuide = BLURB_PAPER_GUIDES[paperType];
  const estimate = calculateBookEstimate(formatId, coverType, paperType, pageCount);

  const isCover = previewSubject === 'cover';
  const activeSectionMeta = SETUP_SELECTABLE_SECTIONS.find((s) => s.id === previewSubject);

  // Unified fixed-scale 1/2" x 1/2" drafting mat geometry using Cover scale for both Cover & Spread
  const metrics = useMemo(
    () =>
      computeFixedScaleGridMetrics(
        stageSize.width,
        stageSize.height,
        isCover ? 'cover' : 'spread',
        formatId
      ),
    [stageSize.width, stageSize.height, isCover, formatId]
  );

  // Center the scrollable drafting mat horizontally whenever trim size or Cover/Spread changes
  useEffect(() => {
    const vp = scrollViewportRef.current;
    if (!vp) return;
    const raf = window.requestAnimationFrame(() => {
      const maxLeft = vp.scrollWidth - vp.clientWidth;
      if (maxLeft > 0) {
        vp.scrollLeft = Math.round(maxLeft / 2);
      } else {
        vp.scrollLeft = 0;
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [formatId, isCover, metrics.bookWidthPx, stageSize.width]);

  // Proportional scale factor for internal cover/spread typography & spacing across 5x5 -> 13x11
  const heightRatio = metrics.bookHeightPx / 340;
  const isCompact = metrics.sizeTier === 'compact' || metrics.bookHeightPx < 205;
  const isVeryCompact = formatId === '5x5' || metrics.bookHeightPx < 155;
  const padPx = Math.max(8, Math.round((isCover ? 22 : 18) * Math.min(1.2, Math.max(0.45, heightRatio))));
  const titleFontPx = Math.max(
    11,
    Math.round((isCover ? 24 : 18) * Math.min(1.18, Math.max(0.52, heightRatio)))
  );
  const subFontPx = Math.max(
    8,
    Math.round((isCover ? 11 : 10) * Math.min(1.15, Math.max(0.62, heightRatio)))
  );
  const bodyFontPx = Math.max(
    7.5,
    Math.round(9.5 * Math.min(1.12, Math.max(0.65, heightRatio)))
  );
  const microFontPx = Math.max(
    7,
    Math.round(8.5 * Math.min(1.1, Math.max(0.7, heightRatio)))
  );

  const displayTitle = title.trim() || 'Untitled Book';
  const displaySubtitle = subtitle.trim();
  const displayAuthor = author.trim() || 'Author Name';

  const isModernStyle = theme.templateFamilyId === 'modern';
  const isLayflat = coverType === 'layflat-imagewrap';
  const isDustJacket = coverType === 'hardcover-dust-jacket';
  const isSoftcover = coverType === 'softcover';

  const featuredPhoto =
    photos.find((p) => p.id === featuredPhotoId) ?? photos[0] ?? null;
  const secondPhoto =
    photos.find((p) => p.id !== featuredPhoto?.id) ?? photos[1] ?? featuredPhoto;
  const thirdPhoto =
    photos.find((p) => p.id !== featuredPhoto?.id && p.id !== secondPhoto?.id) ??
    photos[2] ??
    secondPhoto;

  const photoFrameStyle: React.CSSProperties = isModernStyle
    ? {
        border: `${isVeryCompact ? 1.5 : 2.5}px solid ${theme.textPrimary}`,
        borderRadius: '0px',
      }
    : {
        border: `1px solid ${theme.borderDefault}`,
        borderRadius: '0px',
      };

  const renderPhotoSlot = (
    photo: PhotoAsset | null,
    label: string,
    extraClass = ''
  ) => (
    <div
      className={`relative overflow-hidden flex items-center justify-center ${extraClass}`}
      style={{
        ...photoFrameStyle,
        backgroundColor: photo ? undefined : 'rgba(120, 113, 108, 0.14)',
      }}
    >
      {photo ? (
        <img
          src={photo.previewSrc || photo.thumbnailSrc}
          alt={photo.filename}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-0.5 opacity-45 select-none p-1 text-center">
          <ImageIcon
            className={isVeryCompact ? 'w-3 h-3' : 'w-4 h-4'}
            style={{ color: theme.textMuted }}
          />
          {!isVeryCompact && (
            <span
              className="font-sans leading-tight truncate max-w-full"
              style={{ color: theme.textMuted, fontSize: `${microFontPx}px` }}
            >
              {label}
            </span>
          )}
        </div>
      )}
    </div>
  );

  // Calibrated 1/2" minor dots + 1" major intersection dots centered on the drafting mat
  const halfPx = Number(metrics.halfInchPx.toFixed(2));
  const onePx = Number(metrics.oneInchPx.toFixed(2));
  const draftingGridStyle: React.CSSProperties = {
    backgroundColor: '#F5F3EE',
    backgroundImage: [
      `radial-gradient(circle, rgba(120, 113, 108, 0.44) 1.25px, transparent 1.35px)`,
      `radial-gradient(circle, rgba(120, 113, 108, 0.24) 0.9px, transparent 1px)`,
    ].join(', '),
    backgroundSize: `${onePx}px ${onePx}px, ${halfPx}px ${halfPx}px`,
    backgroundPosition: 'center center, center center',
  };

  const spineEdgeWidthPx = isSoftcover
    ? 0
    : Math.max(5, Math.min(11, Math.round(metrics.ppi * 0.26)));

  return (
    <section
      aria-label="Live Book Preview"
      className="flex-1 min-w-0 h-full bg-[#F5F3EE] flex flex-col overflow-hidden"
    >
      {/* Preview Mode & Section Switcher Bar */}
      <div className="px-5 py-2.5 border-b border-stone-200/90 bg-stone-50/90 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="inline-flex items-center gap-1 bg-stone-200/75 p-0.5 rounded-lg">
          <button
            type="button"
            onClick={() => onChangePreviewSubject('cover')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              isCover
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-700" />
            Book Cover
          </button>
          <button
            type="button"
            onClick={() => onChangePreviewSubject(isCover ? 'body' : previewSubject)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              !isCover
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5 text-amber-700" />
            Sample Spread
          </button>
        </div>

        {/* Section example quick selector when viewing spread */}
        <div className="flex items-center gap-1.5 min-w-0">
          {!isCover ? (
            <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Sample section preview">
              {SETUP_SELECTABLE_SECTIONS.map((sec) => {
                const selected = previewSubject === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => onChangePreviewSubject(sec.id)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-amber-700 text-white'
                        : 'text-stone-600 hover:bg-stone-200/70 hover:text-stone-900'
                    }`}
                  >
                    {sec.shortLabel}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-[11px] font-mono-tabular text-stone-500">
              {format.label} · {coverGuide.label}
            </span>
          )}
        </div>
      </div>

      {/* Main Centered Fixed-Scale 1/2" x 1/2" Dotted Drafting Mat Stage (Scrollable when Spread > Stage Width) */}
      <div
        ref={stageRef}
        data-testid="setup-drafting-mat"
        data-format-id={formatId}
        data-half-inch-px={halfPx}
        data-book-width-px={metrics.bookWidthPx}
        data-book-height-px={metrics.bookHeightPx}
        data-overflows-width={metrics.overflowsStageWidth ? 'true' : 'false'}
        className="relative flex-1 min-h-0 overflow-hidden select-none bg-[#F5F3EE]"
      >
        {/* Subtle Top-Left Calibrated Scale Indicator (pinned over scroll viewport) */}
        <div className="absolute top-3 left-4 z-10 inline-flex items-center gap-1.5 text-[10px] font-mono-tabular text-stone-500 bg-[#F5F3EE]/92 backdrop-blur-[2px] px-2 py-0.5 rounded border border-stone-300/60 pointer-events-none">
          <Grid className="w-3 h-3 text-amber-700/80" />
          <span>Grid: ½&quot; × ½&quot;</span>
          <span aria-hidden="true" className="text-stone-300">·</span>
          <span>
            {isCover
              ? `${metrics.physicalWidthIn}" × ${metrics.physicalHeightIn}" trim`
              : `${metrics.physicalWidthIn}" × ${metrics.physicalHeightIn}" open spread`}
          </span>
          {metrics.overflowsStageWidth && (
            <>
              <span aria-hidden="true" className="text-stone-300">·</span>
              <span className="font-sans text-amber-800 font-medium">Scroll to pan</span>
            </>
          )}
        </div>

        {/* Scrollable Drafting Mat Surface — preserves exact Cover PPI on wide spreads */}
        <div
          ref={scrollViewportRef}
          className="w-full h-full overflow-auto studio-scroll"
        >
          <div
            style={{
              ...draftingGridStyle,
              minWidth: Math.max(stageSize.width, metrics.bookWidthPx + 96),
              minHeight: Math.max(stageSize.height, metrics.bookHeightPx + 96),
            }}
            className="w-full h-full flex flex-col items-center justify-center p-10"
          >
            {/* Fixed-Scale Book Object */}
        <div className="relative flex flex-col items-center justify-center">
          {isCover ? (
            /* LIVE BOOK COVER AT EXACT FIXED-SCALE INCH DIMENSIONS */
            <div
              data-testid="setup-live-cover"
              data-format-id={formatId}
              className="relative flex items-stretch transition-[width,height] duration-200 ease-out"
              style={{
                width: `${metrics.bookWidthPx}px`,
                height: `${metrics.bookHeightPx}px`,
              }}
            >
              {/* Hardcover board & spine thickness edge */}
              {!isSoftcover && (
                <div
                  aria-hidden="true"
                  className="shrink-0 rounded-l-[3px] shadow-inner"
                  style={{
                    width: `${spineEdgeWidthPx}px`,
                    backgroundColor:
                      coverMode === 'studio' && coverStudio
                        ? resolveCoverStudioPalette(
                            getCoverArchetypeById(coverStudio.archetypeId),
                            coverStudio,
                            theme
                          ).boardColor
                        : theme.coverBg,
                    filter: 'brightness(0.84)',
                  }}
                />
              )}

              {/* Primary Front Cover Panel */}
              <div
                className={`relative flex-1 overflow-hidden book-spread-shadow flex flex-col justify-between transition-colors duration-200 ${
                  isSoftcover ? 'rounded-r-[3px] rounded-l-[1px]' : 'rounded-r-md'
                }`}
                style={{
                  backgroundColor: theme.coverBg,
                  color: theme.coverText,
                }}
              >
                {/* Cover Background Texture or Full-Bleed Photo */}
                {featuredPhoto && isModernStyle ? (
                  <>
                    <img
                      src={featuredPhoto.previewSrc || featuredPhoto.thumbnailSrc}
                      alt={featuredPhoto.filename}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-85"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/15" />
                  </>
                ) : (
                  <div className="absolute inset-0 opacity-15 paper-texture-linen pointer-events-none" />
                )}

                {/* Binding hinge crease */}
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-3.5 pointer-events-none"
                  style={{
                    background: isSoftcover
                      ? 'linear-gradient(to right, rgba(0,0,0,0.18), transparent 45%)'
                      : 'linear-gradient(to right, rgba(0,0,0,0.34), rgba(255,255,255,0.22) 34%, rgba(0,0,0,0.14) 58%, transparent)',
                  }}
                />

                {/* Dust jacket folded fore-edge hint */}
                {isDustJacket && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 right-0 w-1.5 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(to left, rgba(255,255,255,0.24), rgba(0,0,0,0.12))',
                    }}
                  />
                )}

                {/* Cover Content Composition — scales smoothly from 5x5 to 13x11 */}
                {coverMode === 'studio' && coverStudio ? (
                  <CoverStudioRenderer
                    config={coverStudio}
                    bookMeta={{
                      title: displayTitle,
                      subtitle: displaySubtitle,
                      author: displayAuthor,
                    }}
                    formatId={formatId}
                    coverType={coverType}
                    bookTheme={theme}
                    photo={
                      (coverStudio.photoId
                        ? photos.find((p) => p.id === coverStudio.photoId)
                        : null) ?? featuredPhoto
                    }
                    widthPx={metrics.bookWidthPx}
                    heightPx={metrics.bookHeightPx}
                    showBindingCues={false}
                  />
                ) : isModernStyle ? (
                  <div
                    className="relative z-10 h-full flex flex-col justify-between"
                    style={{ padding: `${padPx}px` }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="h-0.5 rounded-full"
                        style={{
                          width: `${Math.max(18, Math.round(padPx * 1.4))}px`,
                          backgroundColor: theme.accent,
                        }}
                      />
                      <span
                        className="uppercase tracking-[0.18em] opacity-80 font-sans truncate"
                        style={{ fontSize: `${microFontPx}px` }}
                      >
                        {format.shortLabel}
                      </span>
                    </div>

                    <div className="space-y-1 mt-auto min-w-0">
                      <h2
                        className="font-semibold leading-tight tracking-tight drop-shadow-xs line-clamp-2 break-words"
                        style={{
                          fontFamily: theme.headingFont,
                          fontSize: `${titleFontPx}px`,
                        }}
                      >
                        {displayTitle}
                      </h2>
                      {displaySubtitle && (
                        <p
                          className="opacity-90 leading-snug line-clamp-2"
                          style={{
                            fontFamily: theme.bodyFont,
                            fontSize: `${subFontPx}px`,
                          }}
                        >
                          {displaySubtitle}
                        </p>
                      )}
                      <p
                        className="uppercase tracking-[0.14em] opacity-80 pt-1 truncate"
                        style={{
                          fontFamily: theme.captionFont,
                          fontSize: `${microFontPx}px`,
                        }}
                      >
                        {displayAuthor}
                      </p>
                    </div>
                  </div>
                ) : (
                  /* Classic Basic Framed Cover */
                  <div
                    className="relative z-10 h-full flex flex-col items-center justify-between text-center"
                    style={{ padding: `${padPx}px` }}
                  >
                    <div className="space-y-0.5 max-w-[92%] min-w-0">
                      <h2
                        className="font-semibold leading-tight tracking-tight line-clamp-2 break-words"
                        style={{
                          fontFamily: theme.headingFont,
                          fontSize: `${Math.round(titleFontPx * 0.92)}px`,
                        }}
                      >
                        {displayTitle}
                      </h2>
                      {displaySubtitle && !isVeryCompact && (
                        <p
                          className="opacity-85 line-clamp-1"
                          style={{
                            fontFamily: theme.bodyFont,
                            fontSize: `${subFontPx}px`,
                          }}
                        >
                          {displaySubtitle}
                        </p>
                      )}
                    </div>

                    <div
                      className="w-[72%] flex-1 min-h-0 my-2 overflow-hidden shadow-md flex items-center justify-center"
                      style={{
                        maxHeight: '56%',
                        backgroundColor: 'rgba(255,255,255,0.1)',
                        border: `1px solid ${theme.borderDefault}`,
                      }}
                    >
                      {featuredPhoto ? (
                        <img
                          src={featuredPhoto.previewSrc || featuredPhoto.thumbnailSrc}
                          alt={featuredPhoto.filename}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-0.5 opacity-60 p-1">
                          <ImageIcon className={isVeryCompact ? 'w-3.5 h-3.5' : 'w-5 h-5'} />
                          {!isVeryCompact && (
                            <span style={{ fontSize: `${microFontPx}px` }}>Cover Photo</span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1 max-w-full">
                      <div
                        className="w-6 h-0.5 mx-auto rounded-full opacity-80"
                        style={{ backgroundColor: theme.accent }}
                      />
                      <p
                        className="tracking-widest uppercase opacity-80 truncate"
                        style={{
                          fontFamily: theme.captionFont,
                          fontSize: `${microFontPx}px`,
                        }}
                      >
                        {displayAuthor}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Right-side page block thickness */}
              <div
                aria-hidden="true"
                className="w-1.5 my-[2px] shrink-0 rounded-r-[2px] border-y border-r border-stone-300"
                style={{
                  background:
                    'repeating-linear-gradient(to right, #FAFAF9 0px, #E7E5E4 1px, #FAFAF9 2px)',
                }}
              />
            </div>
          ) : (
            /* LIVE 2-PAGE SAMPLE SPREAD AT EXACT FIXED-SCALE INCH DIMENSIONS */
            <div
              data-testid="setup-live-spread"
              data-format-id={formatId}
              className="relative grid grid-cols-2 rounded-[3px] overflow-hidden book-spread-shadow border border-stone-300/80 transition-[width,height,background-color] duration-200 ease-out"
              style={{
                width: `${metrics.bookWidthPx}px`,
                height: `${metrics.bookHeightPx}px`,
                backgroundColor: theme.pageBg,
                color: theme.textPrimary,
              }}
            >
              {/* Center Gutter Crease (flattens seamlessly on Layflat) */}
              <div
                aria-hidden="true"
                className="absolute inset-y-0 left-1/2 -translate-x-1/2 pointer-events-none z-20"
                style={{
                  width: isLayflat ? '2px' : `${Math.max(10, Math.round(metrics.ppi * 0.55))}px`,
                  background: isLayflat
                    ? 'rgba(0,0,0,0.08)'
                    : 'linear-gradient(to right, transparent, rgba(0,0,0,0.14) 48%, rgba(0,0,0,0.22) 50%, rgba(0,0,0,0.10) 54%, transparent)',
                }}
              />

              {/* SECTION 1: MAIN BODY */}
              {previewSubject === 'body' && (
                <>
                  <div
                    className="flex flex-col justify-between min-h-0 overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    <div className="flex-1 min-h-0">
                      {renderPhotoSlot(featuredPhoto, 'Hero Photograph', 'w-full h-full')}
                    </div>
                    <div className="pt-1.5 flex items-center justify-between gap-2 shrink-0">
                      <span
                        className="italic truncate"
                        style={{
                          fontFamily: theme.captionFont,
                          color: theme.textMuted,
                          fontSize: `${microFontPx}px`,
                        }}
                      >
                        {featuredPhoto?.filename
                          ? featuredPhoto.filename.replace(/\.[^.]+$/, '')
                          : 'Plate 01 · Morning light'}
                      </span>
                      <span
                        className="font-mono-tabular opacity-60 shrink-0"
                        style={{ fontSize: `${microFontPx}px` }}
                      >
                        14
                      </span>
                    </div>
                  </div>
                  <div
                    className="flex flex-col justify-between min-h-0 overflow-hidden"
                    style={{ padding: `${padPx}px`, gap: `${Math.max(5, Math.round(padPx * 0.45))}px` }}
                  >
                    <div
                      className={`grid flex-1 min-h-0 ${
                        metrics.sizeTier === 'portrait' ? 'grid-cols-1 grid-rows-2' : 'grid-cols-2'
                      }`}
                      style={{ gap: `${Math.max(4, Math.round(padPx * 0.4))}px` }}
                    >
                      {renderPhotoSlot(secondPhoto, 'Detail Frame', 'w-full h-full')}
                      {renderPhotoSlot(thirdPhoto, 'Companion', 'w-full h-full')}
                    </div>
                    <div className="space-y-0.5 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-4 h-0.5 rounded-full shrink-0"
                          style={{ backgroundColor: theme.accent }}
                        />
                        <span
                          className="font-semibold truncate"
                          style={{
                            fontFamily: theme.headingFont,
                            fontSize: `${subFontPx}px`,
                          }}
                        >
                          Field Notes
                        </span>
                      </div>
                      {!isVeryCompact && (
                        <p
                          className="leading-snug line-clamp-2"
                          style={{
                            fontFamily: theme.bodyFont,
                            color: theme.textMuted,
                            fontSize: `${bodyFontPx}px`,
                          }}
                        >
                          {isModernStyle
                            ? `Crisp Modern borders paired with ${theme.headingFont} titles.`
                            : `Timeless gallery margins with ${theme.headingFont} typography.`}
                        </p>
                      )}
                    </div>
                    <div className="flex justify-end shrink-0">
                      <span
                        className="font-mono-tabular opacity-60"
                        style={{ fontSize: `${microFontPx}px` }}
                      >
                        15
                      </span>
                    </div>
                  </div>
                </>
              )}

              {/* SECTION 2: COPYRIGHT / EDITION */}
              {previewSubject === 'copyright' && (
                <>
                  <div
                    className="flex items-end justify-start overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    <span
                      className="italic opacity-55 truncate"
                      style={{
                        fontFamily: theme.captionFont,
                        color: theme.textMuted,
                        fontSize: `${microFontPx}px`,
                      }}
                    >
                      Inside front leaf
                    </span>
                  </div>
                  <div
                    className="flex flex-col justify-between overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    <div className="space-y-1 min-w-0">
                      <div
                        className="w-5 h-0.5 rounded-full"
                        style={{ backgroundColor: theme.accent }}
                      />
                      <h3
                        className="font-semibold leading-tight truncate"
                        style={{
                          fontFamily: theme.headingFont,
                          fontSize: `${Math.round(titleFontPx * 0.82)}px`,
                        }}
                      >
                        {displayTitle}
                      </h3>
                      {displaySubtitle && !isVeryCompact && (
                        <p
                          className="truncate"
                          style={{
                            fontFamily: theme.bodyFont,
                            color: theme.textMuted,
                            fontSize: `${bodyFontPx}px`,
                          }}
                        >
                          {displaySubtitle}
                        </p>
                      )}
                    </div>
                    <div
                      className="space-y-0.5 leading-snug"
                      style={{
                        fontFamily: theme.bodyFont,
                        color: theme.textMuted,
                        fontSize: `${bodyFontPx}px`,
                      }}
                    >
                      <p className="truncate">First Edition · {new Date().getFullYear()}</p>
                      <p className="line-clamp-2">
                        Copyright © {new Date().getFullYear()} {displayAuthor}.
                      </p>
                      {!isVeryCompact && (
                        <p className="truncate">
                          {paperGuide.shortLabel} · {format.shortLabel}
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* SECTION 3: ABOUT THE AUTHOR */}
              {previewSubject === 'about-author' && (
                <>
                  <div
                    className="flex items-center justify-center min-h-0 overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    {renderPhotoSlot(featuredPhoto, 'Author Portrait', 'w-[74%] h-[78%]')}
                  </div>
                  <div
                    className="flex flex-col justify-center space-y-1.5 overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    <span
                      className="uppercase tracking-[0.16em] font-semibold truncate"
                      style={{ color: theme.accent, fontSize: `${microFontPx}px` }}
                    >
                      About the Author
                    </span>
                    <h3
                      className="font-semibold leading-tight truncate"
                      style={{
                        fontFamily: theme.headingFont,
                        fontSize: `${Math.round(titleFontPx * 0.85)}px`,
                      }}
                    >
                      {displayAuthor}
                    </h3>
                    <div
                      className="w-6 h-0.5 rounded-full"
                      style={{ backgroundColor: theme.accent }}
                    />
                    <p
                      className={`leading-snug ${isCompact ? 'line-clamp-3' : 'line-clamp-4'}`}
                      style={{
                        fontFamily: theme.bodyFont,
                        color: theme.textMuted,
                        fontSize: `${bodyFontPx}px`,
                      }}
                    >
                      Photographer and storyteller documenting quiet landscapes, travel notebooks,
                      and family milestones in print.
                    </p>
                  </div>
                </>
              )}

              {/* SECTION 4: TABLE OF CONTENTS */}
              {previewSubject === 'toc' && (
                <>
                  <div
                    className="flex flex-col justify-center min-h-0 overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    {renderPhotoSlot(featuredPhoto, 'Frontispiece', 'w-full h-[76%]')}
                  </div>
                  <div
                    className="flex flex-col justify-center overflow-hidden"
                    style={{
                      padding: `${padPx}px`,
                      gap: `${Math.max(6, Math.round(padPx * 0.55))}px`,
                    }}
                  >
                    <div className="min-w-0">
                      <span
                        className="uppercase tracking-[0.16em] font-semibold block truncate"
                        style={{ color: theme.accent, fontSize: `${microFontPx}px` }}
                      >
                        {displayTitle}
                      </span>
                      <h3
                        className="font-semibold leading-tight"
                        style={{
                          fontFamily: theme.headingFont,
                          fontSize: `${Math.round(titleFontPx * 0.85)}px`,
                        }}
                      >
                        Contents
                      </h3>
                    </div>
                    <div
                      className="space-y-1"
                      style={{ fontFamily: theme.bodyFont, fontSize: `${bodyFontPx}px` }}
                    >
                      {(isVeryCompact
                        ? [
                            { name: 'I. Early Light', pg: '06' },
                            { name: 'II. Coastline', pg: '14' },
                            { name: 'III. Epilogue', pg: '24' },
                          ]
                        : [
                            { name: 'I. Departure & Light', pg: '06' },
                            { name: 'II. Along the Coast', pg: '14' },
                            { name: 'III. Afternoon Studies', pg: '24' },
                            { name: 'IV. Evening & Epilogue', pg: '34' },
                          ]
                      ).map((row) => (
                        <div key={row.name} className="flex items-baseline gap-1.5">
                          <span className="truncate">{row.name}</span>
                          <span
                            className="flex-1 border-b border-dotted opacity-45 min-w-[8px]"
                            style={{ borderColor: theme.textMuted }}
                          />
                          <span
                            className="font-mono-tabular shrink-0"
                            style={{ color: theme.textMuted, fontSize: `${microFontPx}px` }}
                          >
                            {row.pg}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* SECTION 5: CHAPTER TITLES */}
              {previewSubject === 'subsection' && (
                <>
                  <div
                    className="flex items-center justify-center min-h-0 overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    {renderPhotoSlot(featuredPhoto, 'Chapter Plate', 'w-[80%] h-[74%]')}
                  </div>
                  <div
                    className="flex flex-col items-center justify-center text-center overflow-hidden"
                    style={{
                      padding: `${padPx}px`,
                      gap: `${Math.max(4, Math.round(padPx * 0.35))}px`,
                    }}
                  >
                    <span
                      className="uppercase tracking-[0.2em] font-semibold"
                      style={{ color: theme.accent, fontSize: `${microFontPx}px` }}
                    >
                      Photos
                    </span>
                    <h3
                      className="font-semibold leading-tight line-clamp-2"
                      style={{
                        fontFamily: theme.headingFont,
                        fontSize: `${Math.round(titleFontPx * 0.9)}px`,
                      }}
                    >
                      Golden Hour &amp; Quiet Roads
                    </h3>
                    <div
                      className="w-6 h-0.5 rounded-full"
                      style={{ backgroundColor: theme.accent }}
                    />
                    {!isVeryCompact && (
                      <p
                        className="italic max-w-[90%] line-clamp-2"
                        style={{
                          fontFamily: theme.captionFont,
                          color: theme.textMuted,
                          fontSize: `${bodyFontPx}px`,
                        }}
                      >
                        Separates chapters and updates your Table of Contents automatically.
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* SECTION 6: INDEX */}
              {previewSubject === 'index' && (
                <>
                  <div
                    className="flex flex-col justify-between overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    <div>
                      <span
                        className="uppercase tracking-[0.16em] font-semibold block"
                        style={{ color: theme.accent, fontSize: `${microFontPx}px` }}
                      >
                        Reference
                      </span>
                      <h3
                        className="font-semibold leading-tight"
                        style={{
                          fontFamily: theme.headingFont,
                          fontSize: `${Math.round(titleFontPx * 0.8)}px`,
                        }}
                      >
                        Index of Plates
                      </h3>
                    </div>
                    <div
                      className="grid grid-cols-2 gap-x-2 gap-y-1"
                      style={{
                        fontFamily: theme.bodyFont,
                        color: theme.textMuted,
                        fontSize: `${bodyFontPx}px`,
                      }}
                    >
                      <div className="font-semibold" style={{ color: theme.accent }}>
                        A – G
                      </div>
                      <div className="font-semibold" style={{ color: theme.accent }}>
                        H – M
                      </div>
                      <div className="truncate">Alpine Pass · 12</div>
                      <div className="truncate">Harbor Dawn · 08</div>
                      <div className="truncate">Botanical · 19</div>
                      <div className="truncate">Lighthouse · 26</div>
                      {!isVeryCompact && (
                        <>
                          <div className="truncate">Cedar Ridge · 22</div>
                          <div className="truncate">Market Sq · 31</div>
                        </>
                      )}
                    </div>
                    <span
                      className="font-mono-tabular opacity-60"
                      style={{ fontSize: `${microFontPx}px` }}
                    >
                      {pageCount - 1}
                    </span>
                  </div>
                  <div
                    className="flex flex-col justify-between overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    <div
                      className="grid grid-cols-2 gap-x-2 gap-y-1 mt-auto mb-auto"
                      style={{
                        fontFamily: theme.bodyFont,
                        color: theme.textMuted,
                        fontSize: `${bodyFontPx}px`,
                      }}
                    >
                      <div className="font-semibold" style={{ color: theme.accent }}>
                        N – S
                      </div>
                      <div className="font-semibold" style={{ color: theme.accent }}>
                        T – Z
                      </div>
                      <div className="truncate">North Ridge · 16</div>
                      <div className="truncate">Tide Pools · 28</div>
                      <div className="truncate">Stone Bridge · 20</div>
                      <div className="truncate">Valley Fog · 34</div>
                      {!isVeryCompact && (
                        <>
                          <div className="truncate">Sunset Pier · 36</div>
                          <div className="truncate">Westward · 38</div>
                        </>
                      )}
                    </div>
                    <div className="flex justify-end">
                      <span
                        className="font-mono-tabular opacity-60"
                        style={{ fontSize: `${microFontPx}px` }}
                      >
                        {pageCount}
                      </span>
                    </div>
                  </div>
                </>
              )}
              {/* SECTION 7: TITLE PAGE / HALF-TITLE */}
              {previewSubject === 'title-page' && (
                <>
                  <div
                    className="flex items-center justify-center overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    <span
                      className="uppercase tracking-[0.22em] opacity-45 truncate"
                      style={{
                        fontFamily: theme.captionFont,
                        color: theme.textMuted,
                        fontSize: `${microFontPx}px`,
                      }}
                    >
                      {displayTitle}
                    </span>
                  </div>
                  <div
                    className="flex flex-col items-center justify-center text-center overflow-hidden"
                    style={{
                      padding: `${padPx}px`,
                      gap: `${Math.max(5, Math.round(padPx * 0.4))}px`,
                    }}
                  >
                    <span
                      className="w-6 h-0.5 rounded-full"
                      style={{ backgroundColor: theme.accent }}
                    />
                    <h3
                      className="font-semibold leading-tight line-clamp-2"
                      style={{
                        fontFamily: theme.headingFont,
                        fontSize: `${Math.round(titleFontPx * 0.96)}px`,
                      }}
                    >
                      {displayTitle}
                    </h3>
                    {displaySubtitle && (
                      <p
                        className="italic line-clamp-2"
                        style={{
                          fontFamily: theme.bodyFont,
                          color: theme.textMuted,
                          fontSize: `${subFontPx}px`,
                        }}
                      >
                        {displaySubtitle}
                      </p>
                    )}
                    <p
                      className="uppercase tracking-[0.18em] opacity-75 pt-2 truncate"
                      style={{
                        fontFamily: theme.captionFont,
                        color: theme.textMuted,
                        fontSize: `${microFontPx}px`,
                      }}
                    >
                      {displayAuthor}
                    </p>
                  </div>
                </>
              )}

              {/* SECTION 8: DEDICATION / EPIGRAPH */}
              {previewSubject === 'dedication' && (
                <>
                  <div
                    className="flex items-end justify-start overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  />
                  <div
                    className="flex flex-col items-center justify-center text-center overflow-hidden"
                    style={{
                      padding: `${padPx}px`,
                      gap: `${Math.max(4, Math.round(padPx * 0.35))}px`,
                    }}
                  >
                    <p
                      className="italic leading-relaxed max-w-[85%] line-clamp-3"
                      style={{
                        fontFamily: theme.headingFont,
                        fontSize: `${subFontPx}px`,
                      }}
                    >
                      &ldquo;For the quiet mornings, open roads, and everyone who walked beside us.&rdquo;
                    </p>
                    <span
                      className="w-5 h-px opacity-50"
                      style={{ backgroundColor: theme.accent }}
                    />
                    <span
                      className="uppercase tracking-[0.16em] opacity-65"
                      style={{
                        fontFamily: theme.captionFont,
                        color: theme.textMuted,
                        fontSize: `${microFontPx}px`,
                      }}
                    >
                      Dedication
                    </span>
                  </div>
                </>
              )}

              {/* SECTION 9: FOREWORD / INTRODUCTION */}
              {previewSubject === 'foreword' && (
                <>
                  <div
                    className="flex items-center justify-center min-h-0 overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    {renderPhotoSlot(featuredPhoto, 'Opening Plate', 'w-[82%] h-[76%]')}
                  </div>
                  <div
                    className="flex flex-col justify-center overflow-hidden"
                    style={{
                      padding: `${padPx}px`,
                      gap: `${Math.max(4, Math.round(padPx * 0.35))}px`,
                    }}
                  >
                    <span
                      className="uppercase tracking-[0.18em] font-semibold"
                      style={{ color: theme.accent, fontSize: `${microFontPx}px` }}
                    >
                      Foreword
                    </span>
                    <h3
                      className="font-semibold leading-tight"
                      style={{
                        fontFamily: theme.headingFont,
                        fontSize: `${Math.round(titleFontPx * 0.82)}px`,
                      }}
                    >
                      Notes on the Journey
                    </h3>
                    <p
                      className={`leading-relaxed ${isCompact ? 'line-clamp-4' : 'line-clamp-6'}`}
                      style={{
                        fontFamily: theme.bodyFont,
                        color: theme.textMuted,
                        fontSize: `${bodyFontPx}px`,
                      }}
                    >
                      Photographed over three seasons of early trains, coastal walks, and unhurried
                      evenings. These plates gather the light and quiet details that stayed long
                      after the trip ended.
                    </p>
                  </div>
                </>
              )}

              {/* SECTION 10: COLOPHON / GEAR & NOTES */}
              {previewSubject === 'colophon' && (
                <>
                  <div
                    className="flex items-center justify-center min-h-0 overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    {renderPhotoSlot(secondPhoto ?? featuredPhoto, 'Closing Detail', 'w-[70%] h-[62%]')}
                  </div>
                  <div
                    className="flex flex-col justify-between overflow-hidden"
                    style={{ padding: `${padPx}px` }}
                  >
                    <div className="space-y-1">
                      <span
                        className="uppercase tracking-[0.18em] font-semibold block"
                        style={{ color: theme.accent, fontSize: `${microFontPx}px` }}
                      >
                        Colophon
                      </span>
                      <h3
                        className="font-semibold leading-tight"
                        style={{
                          fontFamily: theme.headingFont,
                          fontSize: `${Math.round(titleFontPx * 0.78)}px`,
                        }}
                      >
                        Camera &amp; Edition Notes
                      </h3>
                    </div>
                    <div
                      className="space-y-1 leading-snug"
                      style={{
                        fontFamily: theme.bodyFont,
                        color: theme.textMuted,
                        fontSize: `${bodyFontPx}px`,
                      }}
                    >
                      <p className="truncate">Camera: 35mm &amp; 50mm Prime</p>
                      <p className="truncate">Paper: {paperGuide.shortLabel}</p>
                      <p className="truncate">Type: {theme.headingFont} &amp; {theme.bodyFont}</p>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Subtle Physical Dimension Callout Directly Below Book */}
          <div className="mt-3 text-[11px] font-mono-tabular text-stone-500 bg-[#F5F3EE]/90 px-2.5 py-0.5 rounded">
            {isCover
              ? `${format.trimWidthIn}" W × ${format.trimHeightIn}" H (${format.orientation})`
              : `${format.trimWidthIn * 2}" W × ${format.trimHeightIn}" H open (${format.trimWidthIn}" × ${format.trimHeightIn}" per page)`}
          </div>
        </div>
        </div>
        </div>
      </div>

      {/* Quiet Bottom Stage Caption */}
      <div className="px-5 py-2.5 border-t border-stone-200/90 bg-stone-50/85 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 shrink-0">
        <span className="truncate">
          {isCover
            ? `${coverGuide.label} · ${paperGuide.shortLabel}`
            : `Example: ${activeSectionMeta?.label ?? 'Photo Pages'} — ${activeSectionMeta?.sampleCaption ?? ''}`}
        </span>
        <span className="font-mono-tabular shrink-0">
          Spine ~{estimate.spineWidthIn}&quot; ({estimate.spineWidthMm} mm) · {estimate.formattedRange}
        </span>
      </div>
    </section>
  );
};
