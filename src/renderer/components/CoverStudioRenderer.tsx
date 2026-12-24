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
  getCoverArchetypeById,
  resolveCoverFontStack,
  resolveCoverStudioMetrics,
  resolveCoverStudioPalette,
} from '../lib/coverStudioEngine';

export interface CoverStudioRendererProps {
  config: CoverStudioConfig;
  formatId: BlurbFormatId;
  coverType: CoverType;
  bookMeta: { title: string; subtitle?: string; author?: string };
  bookTheme: Pick<
    BookTheme | ResolvedBookTheme,
    'coverBg' | 'coverText' | 'pageBg' | 'textPrimary' | 'textMuted' | 'accent' | 'headingFont' | 'bodyFont'
  >;
  photo: PhotoAsset | null;
  widthPx: number;
  heightPx: number;
  /** Show subtle hardcover hinge crease & dust-jacket edge cues */
  showBindingCues?: boolean;
  /** Show print bleed & safe-zone guide overlay */
  showSafeGuides?: boolean;
  /** Compact thumbnail mode reduces subtle overlays for crisp gallery cards */
  thumbnail?: boolean;
  /** Optional interactive drag-to-pan on the hero photograph */
  onPhotoPanChange?: (panX: number, panY: number) => void;
  /** When true, hides photos and text while preserving decorative bands, borders, and graphic styling as a fixed backdrop */
  backdropOnly?: boolean;
  /** When true, omits the front photo (used by full-wrap panoramic archetypes that render one continuous photo beneath all panels) */
  suppressPhoto?: boolean;
}

export const CoverStudioRenderer: React.FC<CoverStudioRendererProps> = ({
  config,
  formatId,
  coverType,
  bookMeta,
  bookTheme,
  photo,
  widthPx,
  heightPx,
  showBindingCues = false,
  showSafeGuides = false,
  thumbnail = false,
  onPhotoPanChange,
  backdropOnly = false,
  suppressPhoto = false,
}) => {
  const archetype = getCoverArchetypeById(config.archetypeId);
  const palette = resolveCoverStudioPalette(archetype, config, bookTheme);
  const rawMetrics = resolveCoverStudioMetrics(formatId, coverType, config, bookMeta);
  const metrics = backdropOnly
    ? {
        ...rawMetrics,
        displayTitle: '',
        displaySubtitle: '',
        displayAuthor: '',
        displayEdition: '',
      }
    : rawMetrics;

  // Proportional baseline relative to a 360px-tall front cover
  const unit = Math.max(0.24, Math.min(widthPx, heightPx) / 360);
  const titleFontCss = resolveCoverFontStack(
    config.headlineFontOverride || archetype.headlineFont,
    'Georgia, serif'
  );
  const bodyFontCss = resolveCoverFontStack(archetype.secondaryFont, 'sans-serif');

  const baseTitlePx = Math.max(8, Math.round(30 * unit * metrics.titleScaleFactor));
  const subPx = Math.max(5.5, Math.round(11 * unit));
  const metaPx = Math.max(5, Math.round(9.5 * unit));
  const padPx = Math.max(5, Math.round((metrics.outerPadPct / 100) * Math.min(widthPx, heightPx)));
  const hingeOffsetPx =
    metrics.hasHinge && !thumbnail ? Math.round((metrics.hingeInsetPct / 100) * widthPx * 0.4) : 0;

  const showImg = !backdropOnly && !suppressPhoto && config.usePhoto && Boolean(photo);
  const imgSrc = photo ? (thumbnail ? photo.thumbnailSrc || photo.previewSrc || photo.src : photo.previewSrc || photo.src) : '';
  const zoom = Math.max(1, Math.min(2.5, config.photoZoom || 1));
  const panX = Math.max(-50, Math.min(50, config.photoPanX || 0));
  const panY = Math.max(-50, Math.min(50, config.photoPanY || 0));

  const handlePointerDownPhoto = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onPhotoPanChange || !showImg) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origPanX = panX;
    const origPanY = panY;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = rect.width > 0 ? 100 / rect.width : 0.4;
    const scaleY = rect.height > 0 ? 100 / rect.height : 0.4;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) * scaleX;
      const dy = (ev.clientY - startY) * scaleY;
      const nextX = Math.max(-50, Math.min(50, Math.round(origPanX - dx)));
      const nextY = Math.max(-50, Math.min(50, Math.round(origPanY - dy)));
      onPhotoPanChange(nextX, nextY);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const renderPhotoBox = (
    extraClass = '',
    extraStyle: React.CSSProperties = {},
    placeholderBg = 'rgba(120,113,108,0.16)'
  ) => {
    if (backdropOnly || suppressPhoto) {
      return (
        <div
          className={`relative overflow-hidden select-none pointer-events-none ${extraClass}`}
          style={{
            backgroundColor: suppressPhoto ? 'transparent' : 'rgba(120,113,108,0.06)',
            ...extraStyle,
          }}
        />
      );
    }
    return (
      <div
        onPointerDown={handlePointerDownPhoto}
        className={`relative overflow-hidden select-none ${
          onPhotoPanChange && showImg ? 'cursor-grab active:cursor-grabbing' : ''
        } ${extraClass}`}
        style={{
          backgroundColor: showImg ? '#1c1917' : placeholderBg,
          ...extraStyle,
        }}
      >
        {showImg ? (
          <img
            src={imgSrc}
            alt={metrics.displayTitle || 'Cover photograph'}
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-cover pointer-events-none select-none"
            style={{
              objectPosition: `${50 + panX}% ${50 + panY}%`,
              transform: zoom !== 1 ? `scale(${zoom})` : undefined,
              transformOrigin: `${50 + panX}% ${50 + panY}%`,
            }}
          />
        ) : (
          <div
            className="w-full h-full flex flex-col items-center justify-center gap-1"
            style={{ color: palette.inkColor, opacity: 0.45 }}
          >
            <ImageIcon style={{ width: Math.max(10, 18 * unit), height: Math.max(10, 18 * unit) }} />
            {!thumbnail && (
              <span style={{ fontSize: `${Math.max(7, metaPx)}px`, fontFamily: bodyFontCss }}>
                {config.usePhoto ? 'Select cover photo' : 'Typographic mode'}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  const titleStyle: React.CSSProperties = {
    fontFamily: titleFontCss,
    fontWeight: archetype.headlineWeight,
    letterSpacing: archetype.headlineLetterSpacing,
    textTransform: archetype.headlineUppercase ? 'uppercase' : 'none',
    color: palette.inkColor,
    lineHeight: 1.05,
    textWrap: 'balance',
  };

  const renderArchetypeBody = () => {
    switch (archetype.id) {
      // ── 1. ZURICH GRID (Switzerland — International Typographic Style) ──
      case 'zurich-grid': {
        return (
          <div
            className="w-full h-full flex flex-col justify-between"
            style={{
              backgroundColor: palette.boardColor,
              padding: `${padPx}px ${padPx}px ${padPx}px ${padPx + hingeOffsetPx}px`,
            }}
          >
            <div className="shrink-0 space-y-1">
              <div className="flex items-start justify-between gap-2">
                {metrics.displayTitle && (
                  <h1
                    style={{
                      ...titleStyle,
                      fontSize: `${Math.round(baseTitlePx * 0.98)}px`,
                      lineHeight: 0.98,
                    }}
                    className="min-w-0 break-words"
                  >
                    {metrics.displayTitle}
                  </h1>
                )}
                {(metrics.displayEdition || metrics.displayAuthor) && (
                  <div
                    className="text-right shrink-0"
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.88)}px`,
                      color: palette.mutedColor,
                      lineHeight: 1.25,
                    }}
                  >
                    {metrics.displayEdition && <div className="font-mono-tabular font-semibold">{metrics.displayEdition}</div>}
                    {metrics.displayAuthor && <div>{metrics.displayAuthor}</div>}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5 pt-1">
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
                    backgroundColor: palette.inkColor,
                    opacity: 0.25,
                  }}
                />
              </div>
              {metrics.displaySubtitle && (
                <p
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(subPx * 0.92)}px`,
                    color: palette.mutedColor,
                    paddingTop: `${Math.max(2, Math.round(3 * unit))}px`,
                  }}
                  className="truncate"
                >
                  {metrics.displaySubtitle}
                </p>
              )}
            </div>

            {config.usePhoto && (
              <div
                className="flex-1 min-h-0"
                style={{ marginTop: `${Math.max(6, Math.round(14 * unit))}px` }}
              >
                {renderPhotoBox('w-full h-full')}
              </div>
            )}
          </div>
        );
      }

      // ── 2. PARIS MONOGRAPH (France — Éditions Xavier Barral) ──
      case 'paris-monograph': {
        return (
          <div
            className="w-full h-full flex flex-col items-center justify-between text-center"
            style={{
              backgroundColor: palette.boardColor,
              padding: `${Math.round(padPx * 1.25)}px ${Math.round(padPx * 1.25)}px ${Math.round(padPx * 1.25)}px ${Math.round(padPx * 1.25) + hingeOffsetPx}px`,
            }}
          >
            <div className="shrink-0 w-full space-y-1">
              {metrics.displayEdition && (
                <div
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(metaPx * 0.8)}px`,
                    letterSpacing: '0.24em',
                    color: palette.accentColor,
                  }}
                  className="uppercase"
                >
                  {metrics.displayEdition}
                </div>
              )}
              {metrics.displayTitle && (
                <h1
                  style={{
                    ...titleStyle,
                    fontSize: `${Math.round(baseTitlePx * 0.92)}px`,
                  }}
                >
                  {metrics.displayTitle}
                </h1>
              )}
            </div>

            {config.usePhoto && (
              <div
                className="w-[74%] flex-1 min-h-0 flex items-center justify-center"
                style={{
                  marginTop: `${Math.max(6, Math.round(12 * unit))}px`,
                  marginBottom: `${Math.max(6, Math.round(12 * unit))}px`,
                }}
              >
                {renderPhotoBox('w-full h-full', {
                  border: `1px solid ${palette.accentColor}44`,
                  boxShadow: `0 ${Math.max(2, Math.round(4 * unit))}px ${Math.max(6, Math.round(14 * unit))}px rgba(0,0,0,0.08)`,
                })}
              </div>
            )}

            <div className="shrink-0 space-y-0.5">
              {metrics.displaySubtitle && (
                <p
                  style={{
                    fontFamily: bodyFontCss,
                    fontStyle: 'italic',
                    fontSize: `${Math.round(subPx * 0.95)}px`,
                    color: palette.mutedColor,
                  }}
                >
                  {metrics.displaySubtitle}
                </p>
              )}
              {metrics.displayAuthor && (
                <p
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(metaPx * 0.86)}px`,
                    letterSpacing: '0.2em',
                    color: palette.inkColor,
                    opacity: 0.78,
                  }}
                  className="uppercase"
                >
                  {metrics.displayAuthor}
                </p>
              )}
            </div>
          </div>
        );
      }

      // ── 3. MILANESE ARCH (Italy — Italian Rationalism & Grand Tour) ──
      case 'milanese-arch': {
        const frameInset = Math.max(4, Math.round(10 * unit));
        return (
          <div
            className="w-full h-full relative flex flex-col items-center justify-between text-center"
            style={{
              backgroundColor: palette.boardColor,
              padding: `${Math.round(padPx * 1.15)}px ${Math.round(padPx * 1.15)}px ${Math.round(padPx * 1.15)}px ${Math.round(padPx * 1.15) + hingeOffsetPx}px`,
            }}
          >
            {/* Double hairline Italian editorial frame */}
            <div
              className="absolute pointer-events-none"
              style={{
                inset: `${frameInset}px`,
                left: `${frameInset + hingeOffsetPx * 0.5}px`,
                border: `1px solid ${palette.accentColor}66`,
              }}
            />

            <div className="relative z-10 shrink-0 space-y-0.5 pt-1">
              {metrics.displayEdition && (
                <div
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(metaPx * 0.78)}px`,
                    letterSpacing: '0.22em',
                    color: palette.accentColor,
                  }}
                  className="uppercase"
                >
                  {metrics.displayEdition}
                </div>
              )}
              {metrics.displayTitle && (
                <h1
                  style={{
                    ...titleStyle,
                    fontSize: `${Math.round(baseTitlePx * 0.92)}px`,
                  }}
                >
                  {metrics.displayTitle}
                </h1>
              )}
            </div>

            {config.usePhoto && (
              <div
                className="relative z-10 flex-1 min-h-0 flex items-center justify-center w-full"
                style={{
                  marginTop: `${Math.max(5, Math.round(10 * unit))}px`,
                  marginBottom: `${Math.max(5, Math.round(10 * unit))}px`,
                }}
              >
                {renderPhotoBox('h-full', {
                  width: metrics.aspectKind === 'landscape' ? '58%' : '68%',
                  borderTopLeftRadius: '9999px',
                  borderTopRightRadius: '9999px',
                  border: `1.5px solid ${palette.accentColor}88`,
                })}
              </div>
            )}

            <div className="relative z-10 shrink-0 pb-0.5 space-y-0.5">
              {metrics.displaySubtitle && (
                <p
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(subPx * 0.88)}px`,
                    color: palette.mutedColor,
                  }}
                >
                  {metrics.displaySubtitle}
                </p>
              )}
              {metrics.displayAuthor && (
                <p
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(metaPx * 0.82)}px`,
                    letterSpacing: '0.18em',
                    color: palette.inkColor,
                  }}
                  className="uppercase"
                >
                  {metrics.displayAuthor}
                </p>
              )}
            </div>
          </div>
        );
      }

      // ── 4. GÖTTINGEN LINEN (Germany / UK — Steidl & MACK) ──
      case 'gottingen-linen': {
        return (
          <div
            className="w-full h-full relative flex flex-col justify-between overflow-hidden"
            style={{
              backgroundColor: palette.boardColor,
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(0,0,0,0.018) 0px, rgba(0,0,0,0.018) 1px, transparent 1px, transparent 3px), repeating-linear-gradient(90deg, rgba(0,0,0,0.014) 0px, rgba(0,0,0,0.014) 1px, transparent 1px, transparent 3px)',
            }}
          >
            {/* Top-left quiet Steidl/MACK typographic block */}
            <div
              className="relative z-10 shrink-0"
              style={{
                paddingTop: `${padPx}px`,
                paddingLeft: `${padPx + hingeOffsetPx}px`,
                paddingRight: `${padPx}px`,
              }}
            >
              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  {metrics.displayTitle && (
                    <h1
                      style={{
                        ...titleStyle,
                        fontSize: `${Math.round(baseTitlePx * 0.86)}px`,
                      }}
                    >
                      {metrics.displayTitle}
                    </h1>
                  )}
                  {metrics.displaySubtitle && (
                    <p
                      style={{
                        fontFamily: bodyFontCss,
                        fontSize: `${Math.round(subPx * 0.9)}px`,
                        color: palette.mutedColor,
                        marginTop: `${Math.max(2, Math.round(3 * unit))}px`,
                      }}
                    >
                      {metrics.displaySubtitle}
                    </p>
                  )}
                </div>
                {metrics.displayEdition && (
                  <span
                    className="shrink-0 font-mono-tabular"
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.84)}px`,
                      color: palette.accentColor,
                    }}
                  >
                    {metrics.displayEdition}
                  </span>
                )}
              </div>
            </div>

            {/* Asymmetric edge-bleeding lower-right photo + quiet left author footer */}
            <div
              className="flex-1 min-h-0 flex items-end"
              style={{ marginTop: `${Math.max(6, Math.round(14 * unit))}px` }}
            >
              <div
                className="shrink-0 flex flex-col justify-end h-full"
                style={{
                  width: '24%',
                  paddingLeft: `${padPx + hingeOffsetPx}px`,
                  paddingBottom: `${padPx}px`,
                  paddingRight: `${Math.max(4, Math.round(8 * unit))}px`,
                }}
              >
                <div
                  style={{
                    width: `${Math.max(10, Math.round(22 * unit))}px`,
                    height: `${Math.max(1.5, Math.round(2.5 * unit))}px`,
                    backgroundColor: palette.accentColor,
                    marginBottom: `${Math.max(4, Math.round(8 * unit))}px`,
                  }}
                />
                {metrics.displayAuthor && (
                  <p
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.86)}px`,
                      color: palette.inkColor,
                      lineHeight: 1.3,
                    }}
                  >
                    {metrics.displayAuthor}
                  </p>
                )}
              </div>

              {config.usePhoto && (
                <div className="flex-1 h-full min-w-0">
                  {renderPhotoBox('w-full h-full')}
                </div>
              )}
            </div>
          </div>
        );
      }

      // ── 5. KYOTO OBI (Japan — Japanese Photobook & Obi Belly-Band) ──
      case 'kyoto-obi': {
        return (
          <div
            className="w-full h-full relative overflow-hidden"
            style={{ backgroundColor: palette.boardColor }}
          >
            {config.usePhoto && (
              <div className="absolute inset-0">{renderPhotoBox('w-full h-full')}</div>
            )}

            {/* Tactile Japanese Obi belly-band crossing lower third (locked to exact 62%..89% for full-wrap alignment) */}
            <div
              className="absolute left-0 right-0 flex items-center justify-between gap-2 overflow-hidden"
              style={{
                top: '62%',
                height: '27%',
                backgroundColor: palette.bandColor,
                padding: `${Math.max(4, Math.round(8 * unit))}px ${padPx}px ${Math.max(4, Math.round(8 * unit))}px ${padPx + hingeOffsetPx}px`,
                boxShadow: '0 4px 18px rgba(0,0,0,0.22)',
                borderTop: `1px solid ${palette.accentColor}55`,
                borderBottom: `1px solid ${palette.accentColor}55`,
              }}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                {metrics.displayEdition && (
                  <div
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.78)}px`,
                      letterSpacing: '0.18em',
                      color: palette.accentColor,
                    }}
                    className="uppercase"
                  >
                    {metrics.displayEdition}
                  </div>
                )}
                {metrics.displayTitle && (
                  <h1
                    style={{
                      ...titleStyle,
                      fontSize: `${Math.round(baseTitlePx * 0.92)}px`,
                    }}
                    className="break-words"
                  >
                    {metrics.displayTitle}
                  </h1>
                )}
                {(metrics.displaySubtitle || metrics.displayAuthor) && (
                  <p
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(subPx * 0.88)}px`,
                      color: palette.mutedColor,
                    }}
                    className="truncate"
                  >
                    {[metrics.displaySubtitle, metrics.displayAuthor].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>

              {/* Minimalist Hanko-inspired square seal mark */}
              <div
                className="shrink-0 flex items-center justify-center"
                style={{
                  width: `${Math.max(11, Math.round(24 * unit))}px`,
                  height: `${Math.max(11, Math.round(24 * unit))}px`,
                  border: `${Math.max(1, Math.round(1.8 * unit))}px solid ${palette.accentColor}`,
                  color: palette.accentColor,
                  fontFamily: titleFontCss,
                  fontSize: `${Math.max(6, Math.round(11 * unit))}px`,
                  fontWeight: 700,
                }}
                aria-hidden="true"
              >
                {(metrics.displayTitle || 'B').slice(0, 1).toUpperCase()}
              </div>
            </div>
          </div>
        );
      }

      // ── 6. TOKYO VERTICAL (Japan — Postwar Avant-Garde / Kohei Sugiura) ──
      case 'tokyo-vertical': {
        return (
          <div
            className="w-full h-full flex overflow-hidden"
            style={{ backgroundColor: palette.boardColor }}
          >
            {/* Architectural negative-space side column with vertical title */}
            <div
              className="shrink-0 h-full flex flex-col items-center justify-between"
              style={{
                width: '28%',
                paddingTop: `${padPx}px`,
                paddingBottom: `${padPx}px`,
                paddingLeft: `${Math.round(hingeOffsetPx * 0.7)}px`,
              }}
            >
              <div
                style={{
                  width: `${Math.max(2, Math.round(3 * unit))}px`,
                  height: `${Math.max(12, Math.round(26 * unit))}px`,
                  backgroundColor: palette.accentColor,
                }}
              />

              {metrics.displayTitle && (
                <h1
                  style={{
                    ...titleStyle,
                    writingMode: 'vertical-rl',
                    transform: 'rotate(180deg)',
                    fontSize: `${Math.round(baseTitlePx * 0.98)}px`,
                    maxHeight: '64%',
                    overflow: 'hidden',
                  }}
                >
                  {metrics.displayTitle}
                </h1>
              )}

              <div className="text-center px-1 space-y-0.5">
                {metrics.displayAuthor && (
                  <div
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.8)}px`,
                      color: palette.mutedColor,
                      lineHeight: 1.2,
                    }}
                  >
                    {metrics.displayAuthor}
                  </div>
                )}
                {metrics.displayEdition && (
                  <div
                    className="font-mono-tabular"
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.76)}px`,
                      color: palette.accentColor,
                    }}
                  >
                    {metrics.displayEdition}
                  </div>
                )}
              </div>
            </div>

            {/* Tall bold cropped photograph */}
            {config.usePhoto ? (
              <div className="flex-1 h-full relative">
                {renderPhotoBox('w-full h-full')}
                {metrics.displaySubtitle && (
                  <div
                    className="absolute bottom-0 left-0 right-0"
                    style={{
                      padding: `${Math.max(4, Math.round(10 * unit))}px ${Math.max(6, Math.round(12 * unit))}px`,
                      background: 'linear-gradient(to top, rgba(0,0,0,0.62), transparent)',
                      color: '#FFFFFF',
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(subPx * 0.88)}px`,
                    }}
                  >
                    {metrics.displaySubtitle}
                  </div>
                )}
              </div>
            ) : (
              <div
                className="flex-1 h-full flex items-end"
                style={{
                  borderLeft: `1px solid ${palette.inkColor}22`,
                  padding: `${padPx}px`,
                }}
              >
                {metrics.displaySubtitle && (
                  <p
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(subPx * 1.05)}px`,
                      color: palette.mutedColor,
                    }}
                  >
                    {metrics.displaySubtitle}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      }

      // ── 7. SEOUL OVERLOOK (Korea — Full-Bleed Atmospheric Top-Title Monograph) ──
      case 'seoul-overlook': {
        return (
          <div
            className="w-full h-full relative overflow-hidden flex flex-col justify-between"
            style={{ backgroundColor: palette.boardColor }}
          >
            {config.usePhoto && (
              <div className="absolute inset-0">{renderPhotoBox('w-full h-full')}</div>
            )}

            {/* Calibrated top atmospheric scrim keeping lower 65%+ of the photo completely luminous */}
            <div
              className="absolute inset-x-0 top-0 pointer-events-none"
              style={{
                height: config.usePhoto ? '58%' : '100%',
                background: config.usePhoto
                  ? `linear-gradient(to bottom, ${palette.boardColor}EB 0%, ${palette.boardColor}AD 26%, ${palette.boardColor}45 52%, transparent 100%)`
                  : 'none',
              }}
            />

            {/* Subtle editorial border when photo is toggled off */}
            {!config.usePhoto && (
              <div
                className="absolute pointer-events-none"
                style={{
                  inset: `${Math.max(5, Math.round(12 * unit))}px`,
                  border: `1px solid ${palette.accentColor}44`,
                }}
              />
            )}

            {/* Elevated top typographic masthead */}
            <div
              className="relative z-10 w-full"
              style={{
                paddingTop: `${Math.round(padPx * 0.92)}px`,
                paddingRight: `${Math.round(padPx * 1.05)}px`,
                paddingLeft: `${Math.round(padPx * 1.05) + hingeOffsetPx}px`,
              }}
            >
              {(metrics.displayEdition || metrics.displayAuthor) && (
                <div
                  className="flex items-center justify-between gap-2 uppercase"
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(metaPx * 0.8)}px`,
                    letterSpacing: '0.2em',
                    color: palette.inkColor,
                    opacity: 0.88,
                    paddingBottom: `${Math.max(3, Math.round(6 * unit))}px`,
                    borderBottom: `1px solid ${palette.inkColor}33`,
                  }}
                >
                  <span className="truncate">{metrics.displayAuthor || '\u00A0'}</span>
                  {metrics.displayEdition && (
                    <span
                      className="shrink-0 font-mono-tabular font-semibold"
                      style={{ color: palette.accentColor }}
                    >
                      {metrics.displayEdition}
                    </span>
                  )}
                </div>
              )}

              <div
                className="text-center"
                style={{
                  marginTop: `${Math.max(5, Math.round(11 * unit))}px`,
                }}
              >
                {metrics.displayTitle && (
                  <h1
                    style={{
                      ...titleStyle,
                      fontSize: `${Math.round(baseTitlePx * 1.08)}px`,
                      lineHeight: 1.02,
                      textShadow: config.usePhoto ? '0 2px 14px rgba(0,0,0,0.34)' : 'none',
                    }}
                    className="break-words"
                  >
                    {metrics.displayTitle}
                  </h1>
                )}

                {metrics.displaySubtitle && (
                  <p
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(subPx * 0.92)}px`,
                      color: palette.mutedColor,
                      letterSpacing: '0.06em',
                      marginTop: `${Math.max(3, Math.round(6 * unit))}px`,
                      textShadow: config.usePhoto ? '0 1px 8px rgba(0,0,0,0.35)' : 'none',
                    }}
                    className="truncate"
                  >
                    {metrics.displaySubtitle}
                  </p>
                )}

                {/* Minimal lantern-gold accent bar centered below top title */}
                <div
                  className="mx-auto"
                  style={{
                    marginTop: `${Math.max(4, Math.round(8 * unit))}px`,
                    width: `${Math.max(12, Math.round(28 * unit))}px`,
                    height: `${Math.max(1.5, Math.round(2 * unit))}px`,
                    backgroundColor: palette.accentColor,
                  }}
                />
              </div>
            </div>
          </div>
        );
      }

      // ── 8. SILK ROAD FOLIO (East & South Asia — Expedition Folio & Cartouche) ──
      case 'silk-road-folio': {
        return (
          <div
            className="w-full h-full relative flex flex-col items-center justify-between"
            style={{
              backgroundColor: palette.boardColor,
              padding: `${Math.round(padPx * 0.95)}px ${Math.round(padPx * 0.95)}px ${Math.round(padPx * 0.95)}px ${Math.round(padPx * 0.95) + hingeOffsetPx}px`,
            }}
          >
            {/* Outer inner-keyline frame containing photo + collector cartouche */}
            <div
              className="w-full h-full relative flex flex-col justify-between overflow-hidden"
              style={{
                border: `1.5px solid ${palette.accentColor}`,
                padding: `${Math.max(4, Math.round(7 * unit))}px`,
              }}
            >
              {config.usePhoto && (
                <div className="flex-1 min-h-0 relative">
                  {renderPhotoBox('w-full h-full')}
                </div>
              )}

              {/* Collector's Title Cartouche Plate */}
              <div
                className="shrink-0 text-center"
                style={{
                  marginTop: config.usePhoto ? `${Math.max(4, Math.round(7 * unit))}px` : 0,
                  backgroundColor: palette.bandColor,
                  border: `1px solid ${palette.accentColor}99`,
                  padding: `${Math.max(5, Math.round(10 * unit))}px ${Math.max(6, Math.round(12 * unit))}px`,
                }}
              >
                {metrics.displayEdition && (
                  <div
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.76)}px`,
                      letterSpacing: '0.2em',
                      color: palette.accentColor,
                    }}
                    className="uppercase"
                  >
                    {metrics.displayEdition}
                  </div>
                )}
                {metrics.displayTitle && (
                  <h1
                    style={{
                      ...titleStyle,
                      fontSize: `${Math.round(baseTitlePx * 0.86)}px`,
                    }}
                  >
                    {metrics.displayTitle}
                  </h1>
                )}
                {(metrics.displaySubtitle || metrics.displayAuthor) && (
                  <p
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(subPx * 0.86)}px`,
                      color: palette.mutedColor,
                      marginTop: `${Math.max(1, Math.round(2 * unit))}px`,
                    }}
                    className="truncate"
                  >
                    {[metrics.displaySubtitle, metrics.displayAuthor].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      }

      // ── 9. PACIFIC HIGHWAY (USA — Walker Evans & Aperture Documentary) ──
      case 'pacific-highway': {
        return (
          <div
            className="w-full h-full flex flex-col justify-between"
            style={{
              backgroundColor: palette.boardColor,
              padding: `${padPx}px ${padPx}px ${padPx}px ${padPx + hingeOffsetPx}px`,
            }}
          >
            {config.usePhoto && (
              <div className="w-full" style={{ height: '62%' }}>
                {renderPhotoBox('w-full h-full')}
              </div>
            )}

            <div className="flex-1 flex flex-col justify-end space-y-1 pt-2">
              <div
                style={{
                  width: `${Math.max(14, Math.round(32 * unit))}px`,
                  height: `${Math.max(1.5, Math.round(2 * unit))}px`,
                  backgroundColor: palette.accentColor,
                }}
              />
              {metrics.displayTitle && (
                <h1
                  style={{
                    ...titleStyle,
                    fontSize: `${Math.round(baseTitlePx * 0.88)}px`,
                  }}
                >
                  {metrics.displayTitle}
                </h1>
              )}
              {metrics.displaySubtitle && (
                <p
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(subPx * 0.92)}px`,
                    color: palette.mutedColor,
                  }}
                >
                  {metrics.displaySubtitle}
                </p>
              )}
              {(metrics.displayAuthor || metrics.displayEdition) && (
                <div
                  className="flex items-center justify-between pt-1"
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(metaPx * 0.84)}px`,
                    color: palette.inkColor,
                    opacity: 0.78,
                  }}
                >
                  <span>{metrics.displayAuthor}</span>
                  <span className="font-mono-tabular">{metrics.displayEdition}</span>
                </div>
              )}
            </div>
          </div>
        );
      }

      // ── 10. MID-CENTURY POSTER (USA — Saul Bass / WPA Travel Modernism) ──
      case 'mid-century-poster': {
        return (
          <div
            className="w-full h-full flex flex-col justify-between"
            style={{
              backgroundColor: palette.boardColor,
              padding: `${padPx}px ${padPx}px ${padPx}px ${padPx + hingeOffsetPx}px`,
            }}
          >
            <div className="shrink-0 text-center">
              {metrics.displayTitle && (
                <h1
                  style={{
                    ...titleStyle,
                    fontSize: `${Math.round(baseTitlePx * 1.38)}px`,
                    lineHeight: 0.92,
                  }}
                >
                  {metrics.displayTitle}
                </h1>
              )}
              <div
                className="w-full my-1.5"
                style={{
                  height: `${Math.max(2, Math.round(3.5 * unit))}px`,
                  backgroundColor: palette.accentColor,
                }}
              />
            </div>

            {config.usePhoto && (
              <div className="flex-1 min-h-0 my-1">{renderPhotoBox('w-full h-full')}</div>
            )}

            <div
              className="shrink-0 flex items-center justify-between pt-1 uppercase"
              style={{
                fontFamily: bodyFontCss,
                fontSize: `${Math.round(metaPx * 0.86)}px`,
                letterSpacing: '0.16em',
                color: palette.mutedColor,
              }}
            >
              <span className="truncate">{metrics.displaySubtitle || metrics.displayAuthor}</span>
              <span className="shrink-0 font-semibold" style={{ color: palette.inkColor }}>
                {metrics.displaySubtitle ? metrics.displayAuthor : metrics.displayEdition}
              </span>
            </div>
          </div>
        );
      }

      // ── 11. MAGNUM REPORTAGE (USA / Global — Magnum Photos Full-Bleed) ──
      case 'magnum-reportage': {
        return (
          <div
            className="w-full h-full relative overflow-hidden flex flex-col justify-end"
            style={{ backgroundColor: palette.boardColor }}
          >
            {config.usePhoto && (
              <div className="absolute inset-0">{renderPhotoBox('w-full h-full')}</div>
            )}

            {/* Calibrated optical readability scrim */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: config.usePhoto
                  ? `linear-gradient(to top, ${palette.boardColor}E6 0%, ${palette.boardColor}70 38%, transparent 72%)`
                  : undefined,
              }}
            />

            <div
              className="relative z-10 space-y-1"
              style={{
                padding: `${Math.round(padPx * 1.15)}px ${Math.round(padPx * 1.15)}px ${Math.round(padPx * 1.15)}px ${Math.round(padPx * 1.15) + hingeOffsetPx}px`,
              }}
            >
              <div
                style={{
                  width: `${Math.max(14, Math.round(30 * unit))}px`,
                  height: `${Math.max(2, Math.round(3 * unit))}px`,
                  backgroundColor: palette.accentColor,
                  marginBottom: `${Math.max(3, Math.round(6 * unit))}px`,
                }}
              />
              {metrics.displayTitle && (
                <h1
                  style={{
                    ...titleStyle,
                    fontSize: `${Math.round(baseTitlePx * 1.06)}px`,
                  }}
                >
                  {metrics.displayTitle}
                </h1>
              )}
              {metrics.displaySubtitle && (
                <p
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(subPx * 0.96)}px`,
                    color: palette.mutedColor,
                  }}
                >
                  {metrics.displaySubtitle}
                </p>
              )}
              {(metrics.displayAuthor || metrics.displayEdition) && (
                <div
                  className="flex items-center gap-2 pt-0.5"
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(metaPx * 0.88)}px`,
                    color: palette.mutedColor,
                  }}
                >
                  {metrics.displayAuthor && <span>{metrics.displayAuthor}</span>}
                  {metrics.displayAuthor && metrics.displayEdition && <span aria-hidden="true">·</span>}
                  {metrics.displayEdition && <span className="font-mono-tabular">{metrics.displayEdition}</span>}
                </div>
              )}
            </div>
          </div>
        );
      }

      // ── 12. PHAIDON SPLIT (Transatlantic — Phaidon Atlas Color-Block) ──
      case 'phaidon-split':
      default: {
        const isVertical = metrics.splitAxis === 'vertical';
        return (
          <div
            className={`w-full h-full flex overflow-hidden ${isVertical ? 'flex-col' : 'flex-row'}`}
            style={{ backgroundColor: palette.boardColor }}
          >
            {/* Solid saturated pigment typography block */}
            <div
              className="flex flex-col justify-between shrink-0"
              style={{
                width: isVertical ? '100%' : config.usePhoto ? '46%' : '100%',
                height: isVertical ? (config.usePhoto ? '44%' : '100%') : '100%',
                backgroundColor: palette.boardColor,
                padding: `${padPx}px ${padPx}px ${padPx}px ${padPx + hingeOffsetPx}px`,
              }}
            >
              <div className="space-y-1">
                {metrics.displayEdition && (
                  <div
                    className="font-mono-tabular uppercase"
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.8)}px`,
                      letterSpacing: '0.18em',
                      color: palette.accentColor,
                    }}
                  >
                    {metrics.displayEdition}
                  </div>
                )}
                {metrics.displayTitle && (
                  <h1
                    style={{
                      ...titleStyle,
                      fontSize: `${Math.round(baseTitlePx * (isVertical ? 1.02 : 0.92))}px`,
                    }}
                  >
                    {metrics.displayTitle}
                  </h1>
                )}
              </div>

              <div className="space-y-0.5">
                {metrics.displaySubtitle && (
                  <p
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(subPx * 0.88)}px`,
                      color: palette.mutedColor,
                    }}
                  >
                    {metrics.displaySubtitle}
                  </p>
                )}
                {metrics.displayAuthor && (
                  <p
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.86)}px`,
                      color: palette.inkColor,
                      opacity: 0.85,
                    }}
                  >
                    {metrics.displayAuthor}
                  </p>
                )}
              </div>
            </div>

            {config.usePhoto && (
              <div className="flex-1 min-w-0 min-h-0">{renderPhotoBox('w-full h-full')}</div>
            )}
          </div>
        );
      }

      // ── 13. PATAGONIA PANORAMA (Full-Bleed Continuous Back→Spine→Front Wrap) ──
      case 'patagonia-panorama': {
        return (
          <div
            className="w-full h-full relative overflow-hidden"
            style={{ backgroundColor: suppressPhoto ? 'transparent' : palette.boardColor }}
          >
            {config.usePhoto && !suppressPhoto && !backdropOnly && (
              <div className="absolute inset-0">
                {renderPhotoBox('w-full h-full', {}, palette.boardColor)}
              </div>
            )}
            {/* Calibrated atmospheric top & lower-right editorial scrims keeping panorama open */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(to bottom, rgba(10,14,19,0.52) 0%, rgba(10,14,19,0.06) 34%, rgba(10,14,19,0.12) 60%, rgba(10,14,19,0.74) 100%)',
              }}
            />

            <div
              className="relative z-10 w-full h-full flex flex-col justify-between pointer-events-none"
              style={{
                padding: `${padPx}px ${padPx}px ${padPx}px ${padPx + hingeOffsetPx}px`,
              }}
            >
              {/* Top subtle panoramic edition / horizon rule */}
              <div className="flex items-center justify-between gap-2">
                <span
                  className="block h-[2px]"
                  style={{ width: Math.max(18, 34 * unit), backgroundColor: palette.accentColor }}
                />
                {metrics.displayEdition && (
                  <span
                    className="font-mono-tabular uppercase"
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.86)}px`,
                      letterSpacing: '0.2em',
                      color: palette.mutedColor,
                    }}
                  >
                    {metrics.displayEdition}
                  </span>
                )}
              </div>

              {/* Lower-left / clean bottom editorial title lockup */}
              <div className="space-y-1.5">
                {metrics.displayTitle && (
                  <h1
                    style={{
                      ...titleStyle,
                      fontSize: `${Math.round(baseTitlePx * 1.02)}px`,
                      textShadow: '0 2px 14px rgba(0,0,0,0.42)',
                    }}
                  >
                    {metrics.displayTitle}
                  </h1>
                )}
                {(metrics.displaySubtitle || metrics.displayAuthor) && (
                  <div
                    className="flex items-center justify-between gap-2 pt-1 border-t"
                    style={{
                      borderColor: `${palette.accentColor}88`,
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.94)}px`,
                      color: palette.mutedColor,
                    }}
                  >
                    <span className="truncate">{metrics.displaySubtitle || ''}</span>
                    {metrics.displayAuthor && (
                      <span
                        className="shrink-0 font-medium"
                        style={{ color: palette.inkColor }}
                      >
                        {metrics.displayAuthor}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      }

      // ── 14. NORDIC FRIEZE (Framed Non-Full-Bleed Horizontal Ribbon Back→Spine→Front) ──
      case 'nordic-frieze': {
        return (
          <div
            className="w-full h-full relative flex flex-col justify-between overflow-hidden"
            style={{ backgroundColor: suppressPhoto ? 'transparent' : palette.boardColor }}
          >
            {/* Top architectural paper margin with crisp title & subtitle */}
            <div
              className="shrink-0 flex flex-col justify-end relative z-10 pointer-events-none"
              style={{
                height: '25%',
                backgroundColor: palette.boardColor,
                padding: `${Math.max(4, Math.round(padPx * 0.65))}px ${padPx}px ${Math.max(4, Math.round(padPx * 0.65))}px ${padPx + hingeOffsetPx}px`,
                borderBottom: `1px solid ${palette.accentColor}44`,
              }}
            >
              <div className="flex items-baseline justify-between gap-2">
                {metrics.displayTitle && (
                  <h1
                    style={{
                      ...titleStyle,
                      fontSize: `${Math.round(baseTitlePx * 0.9)}px`,
                      lineHeight: 1.04,
                    }}
                    className="truncate"
                  >
                    {metrics.displayTitle}
                  </h1>
                )}
                {metrics.displayEdition && (
                  <span
                    className="font-mono-tabular shrink-0"
                    style={{
                      fontFamily: bodyFontCss,
                      fontSize: `${Math.round(metaPx * 0.82)}px`,
                      color: palette.accentColor,
                      letterSpacing: '0.14em',
                    }}
                  >
                    {metrics.displayEdition}
                  </span>
                )}
              </div>
              {metrics.displaySubtitle && (
                <p
                  className="truncate mt-0.5"
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(subPx * 0.86)}px`,
                    color: palette.mutedColor,
                  }}
                >
                  {metrics.displaySubtitle}
                </p>
              )}
            </div>

            {/* Middle 50% continuous panoramic frieze window */}
            <div className="relative flex-1 min-h-0">
              {config.usePhoto && !suppressPhoto && !backdropOnly ? (
                renderPhotoBox('w-full h-full', {}, palette.mutedColor)
              ) : (
                <div className="w-full h-full" />
              )}
            </div>

            {/* Bottom architectural paper margin with accent rule & author */}
            <div
              className="shrink-0 flex items-center justify-between relative z-10 pointer-events-none"
              style={{
                height: '25%',
                backgroundColor: palette.boardColor,
                padding: `${Math.max(4, Math.round(padPx * 0.65))}px ${padPx}px ${Math.max(4, Math.round(padPx * 0.65))}px ${padPx + hingeOffsetPx}px`,
                borderTop: `1px solid ${palette.accentColor}44`,
              }}
            >
              <span
                className="block h-[2px]"
                style={{ width: Math.max(16, 28 * unit), backgroundColor: palette.accentColor }}
              />
              {metrics.displayAuthor && (
                <span
                  style={{
                    fontFamily: bodyFontCss,
                    fontSize: `${Math.round(metaPx * 0.92)}px`,
                    color: palette.mutedColor,
                    letterSpacing: '0.08em',
                  }}
                >
                  {metrics.displayAuthor}
                </span>
              )}
            </div>
          </div>
        );
      }
    }
  };

  return (
    <div
      data-testid={thumbnail ? `cover-studio-thumb-${archetype.id}` : 'cover-studio-preview'}
      data-archetype={archetype.id}
      className="relative overflow-hidden select-none"
      style={{ width: widthPx, height: heightPx }}
    >
      {renderArchetypeBody()}

      {/* Realistic physical binding cues (hardcover hinge groove / dust jacket edge sheen) */}
      {showBindingCues && metrics.hasHinge && (
        <div
          className="absolute top-0 bottom-0 pointer-events-none z-20"
          style={{
            left: `${Math.max(4, Math.round((metrics.hingeInsetPct / 100) * widthPx * 0.55))}px`,
            width: '3px',
            background:
              'linear-gradient(to right, rgba(0,0,0,0.22), rgba(255,255,255,0.16), rgba(0,0,0,0.08))',
          }}
        />
      )}

      {showBindingCues && coverType === 'hardcover-dust-jacket' && (
        <div
          className="absolute top-0 bottom-0 right-0 pointer-events-none z-20"
          style={{
            width: '4px',
            background: 'linear-gradient(to left, rgba(0,0,0,0.14), transparent)',
          }}
        />
      )}

      {/* Optional print safe-zone & hinge guide overlay */}
      {showSafeGuides && (
        <div className="absolute inset-0 pointer-events-none z-30">
          <div className="absolute inset-0 border border-dashed border-rose-500/80" />
          <div
            className="absolute border border-dashed border-sky-400/85"
            style={{
              top: '5%',
              bottom: '5%',
              right: '5%',
              left: `${metrics.hingeInsetPct}%`,
            }}
          />
        </div>
      )}
    </div>
  );
};
