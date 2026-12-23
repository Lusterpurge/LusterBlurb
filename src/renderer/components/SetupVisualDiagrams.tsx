import React from 'react';
import type {
  BlurbFormatId,
  CoverType,
  PaperType,
  ResolvedBookTheme,
  TemplateStyleId,
} from '../uiTypes';
import { BLURB_FORMATS } from '../lib/blurbSpecs';
import {
  BLURB_COVER_GUIDES,
  BLURB_FORMAT_GUIDES,
  BLURB_PAPER_GUIDES,
  SETUP_FORMAT_ORDER,
} from '../lib/setupSpecsEngine';

/**
 * True-to-scale silhouette diagram comparing all 6 Blurb trim sizes anchored
 * bottom-left on a subtle inch scale, highlighting the active format.
 */
export const BookSizeScaleDiagram: React.FC<{ formatId: BlurbFormatId }> = ({ formatId }) => {
  const activeSpec = BLURB_FORMATS[formatId];
  const guide = BLURB_FORMAT_GUIDES[formatId];
  // Scale: 1 inch = 8.4 SVG units inside 136×116 area (max 13" wide = 109.2, max 12" tall = 100.8)
  const scale = 8.2;
  const originX = 14;
  const originY = 112;

  const activeW = activeSpec.trimWidthIn * scale;
  const activeH = activeSpec.trimHeightIn * scale;

  return (
    <div className="flex items-center gap-3.5 p-3 rounded-xl bg-stone-50 border border-stone-200/90">
      <svg
        viewBox="0 0 144 124"
        className="w-[104px] h-[90px] shrink-0 overflow-visible"
        role="img"
        aria-label={`Scale comparison diagram showing ${activeSpec.label} relative to other Blurb sizes`}
      >
        {/* Subtle baseline ruler */}
        <line x1={originX} y1={originY} x2={originX + 13 * scale + 4} y2={originY} stroke="#D6D3D1" strokeWidth="1" />
        <line x1={originX} y1={originY} x2={originX} y2={originY - 12 * scale - 4} stroke="#D6D3D1" strokeWidth="1" />

        {/* Draw larger formats behind smaller ones for clear nesting */}
        {[...SETUP_FORMAT_ORDER]
          .sort(
            (a, b) =>
              BLURB_FORMATS[b].trimWidthIn * BLURB_FORMATS[b].trimHeightIn -
              BLURB_FORMATS[a].trimWidthIn * BLURB_FORMATS[a].trimHeightIn
          )
          .map((id) => {
            if (id === formatId) return null;
            const s = BLURB_FORMATS[id];
            const w = s.trimWidthIn * scale;
            const h = s.trimHeightIn * scale;
            return (
              <rect
                key={id}
                x={originX}
                y={originY - h}
                width={w}
                height={h}
                rx={1.5}
                fill="none"
                stroke="#D6D3D1"
                strokeWidth="1"
                strokeDasharray="2.5 2"
              />
            );
          })}

        {/* Active selected format */}
        <rect
          x={originX}
          y={originY - activeH}
          width={activeW}
          height={activeH}
          rx={2}
          fill="#FEF3C7"
          fillOpacity="0.85"
          stroke="#B45309"
          strokeWidth="1.75"
        />
        {/* Spine groove on left edge */}
        <line
          x1={originX + 4}
          y1={originY - activeH + 1}
          x2={originX + 4}
          y2={originY - 1}
          stroke="#B45309"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
        {/* Active dimension label inside rectangle */}
        <text
          x={originX + activeW / 2 + 1}
          y={originY - activeH / 2 + 3}
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill="#78350F"
          fontFamily="ui-monospace, SFMono-Regular, monospace"
        >
          {activeSpec.trimWidthIn}×{activeSpec.trimHeightIn}&quot;
        </text>
        {/* Width axis readout */}
        <text
          x={originX + activeW / 2}
          y={originY + 10}
          textAnchor="middle"
          fontSize="8"
          fill="#78716C"
          fontFamily="ui-monospace, SFMono-Regular, monospace"
        >
          {activeSpec.trimWidthIn} in
        </text>
        {/* Height axis readout */}
        <text
          x={originX - 4}
          y={originY - activeH / 2 + 2.5}
          textAnchor="end"
          fontSize="8"
          fill="#78716C"
          fontFamily="ui-monospace, SFMono-Regular, monospace"
        >
          {activeSpec.trimHeightIn}&quot;
        </text>
      </svg>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-1">
          <span className="text-xs font-semibold text-stone-900">{guide.tagline}</span>
          <span className="text-[10px] font-mono-tabular text-stone-500">
            {guide.dimensionsMetric} · {guide.minPages}–{guide.maxPages} pp
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-stone-600">{guide.blurbDescription}</p>
      </div>
    </div>
  );
};

/**
 * Crisp architectural vector illustration for each Blurb Cover Type.
 */
export const CoverTypeVectorDiagram: React.FC<{ coverType: CoverType }> = ({ coverType }) => {
  const guide = BLURB_COVER_GUIDES[coverType];

  return (
    <div className="flex items-center gap-3.5 p-3 rounded-xl bg-stone-50 border border-stone-200/90">
      <svg
        viewBox="0 0 116 86"
        className="w-[96px] h-[72px] shrink-0"
        role="img"
        aria-label={`${guide.label} binding diagram`}
      >
        {coverType === 'hardcover-dust-jacket' && (
          <g>
            {/* Linen hardcover board peeking top & right */}
            <rect x="22" y="10" width="62" height="66" rx="2" fill="#78716C" />
            {/* Inner pages edge */}
            <rect x="82" y="13" width="5" height="60" fill="#F5F5F4" stroke="#A8A29E" strokeWidth="0.8" />
            {/* Folded dust jacket outer front */}
            <rect x="25" y="12" width="56" height="62" rx="1.5" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.5" />
            {/* Spine crease */}
            <line x1="31" y1="12" x2="31" y2="74" stroke="#B45309" strokeOpacity="0.4" strokeWidth="1" />
            {/* Front inner flap folded open on right */}
            <polygon
              points="81,12 97,17 97,69 81,74"
              fill="#FDE68A"
              stroke="#B45309"
              strokeWidth="1.2"
            />
            <line x1="86" y1="26" x2="93" y2="28" stroke="#92400E" strokeWidth="1" strokeOpacity="0.5" />
            <line x1="86" y1="32" x2="93" y2="34" stroke="#92400E" strokeWidth="1" strokeOpacity="0.5" />
            {/* Cover motif */}
            <rect x="38" y="24" width="34" height="22" rx="1.5" fill="#B45309" fillOpacity="0.22" />
            <line x1="38" y1="53" x2="66" y2="53" stroke="#78350F" strokeWidth="1.5" />
            <line x1="38" y1="59" x2="58" y2="59" stroke="#78350F" strokeWidth="1" strokeOpacity="0.55" />
            <text x="89" y="83" textAnchor="middle" fontSize="7.5" fill="#92400E" fontWeight="600">
              Flap
            </text>
          </g>
        )}

        {coverType === 'hardcover-imagewrap' && (
          <g>
            {/* Rigid hardcover spine & back thickness */}
            <rect x="18" y="12" width="10" height="62" rx="2" fill="#92400E" />
            {/* Front laminated image-wrapped board */}
            <rect x="26" y="10" width="64" height="66" rx="2" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.6" />
            {/* Page block showing rigid board overhang */}
            <rect x="90" y="13" width="5" height="60" fill="#F5F5F4" stroke="#A8A29E" strokeWidth="0.9" />
            {/* Continuous wraparound bleed artwork */}
            <rect x="27" y="11" width="62" height="38" fill="#D97706" fillOpacity="0.22" />
            <line x1="34" y1="10" x2="34" y2="76" stroke="#B45309" strokeOpacity="0.45" strokeWidth="1.1" />
            <line x1="40" y1="57" x2="78" y2="57" stroke="#78350F" strokeWidth="1.6" />
            <line x1="40" y1="63" x2="64" y2="63" stroke="#78350F" strokeWidth="1" strokeOpacity="0.55" />
            <text x="58" y="84" textAnchor="middle" fontSize="7.5" fill="#78716C" fontWeight="600">
              Rigid Wrap Board
            </text>
          </g>
        )}

        {coverType === 'softcover' && (
          <g>
            {/* Thin flexible paperback silhouette */}
            <path
              d="M24,14 L84,12 C88,12 90,15 90,18 L90,70 C90,73 87,74 84,74 L24,74 Z"
              fill="#FFFFFF"
              stroke="#B45309"
              strokeWidth="1.5"
            />
            {/* Flush page edge (no board overhang) */}
            <path d="M84,14 L88,16 L88,72 L84,74" fill="#F5F5F4" stroke="#A8A29E" strokeWidth="0.8" />
            {/* Subtle score hinge */}
            <line x1="30" y1="14" x2="30" y2="74" stroke="#B45309" strokeOpacity="0.4" strokeDasharray="2 2" strokeWidth="1" />
            <rect x="37" y="23" width="40" height="24" rx="1.5" fill="#FEF3C7" stroke="#D97706" strokeWidth="1" />
            <line x1="37" y1="55" x2="70" y2="55" stroke="#57534E" strokeWidth="1.5" />
            <line x1="37" y1="61" x2="58" y2="61" stroke="#A8A29E" strokeWidth="1" />
            <text x="57" y="84" textAnchor="middle" fontSize="7.5" fill="#78716C" fontWeight="600">
              Flush Flexible Spine
            </text>
          </g>
        )}

        {coverType === 'layflat-imagewrap' && (
          <g>
            {/* Open 180-degree completely flat thick book */}
            {/* Hard outer boards underneath */}
            <rect x="10" y="56" width="96" height="6" rx="1.5" fill="#78350F" />
            {/* Thick double-ply spread pages lying completely flat */}
            <rect x="13" y="20" width="90" height="36" rx="1.5" fill="#FFFBEB" stroke="#B45309" strokeWidth="1.5" />
            {/* Panoramic photo running seamlessly across the center crease */}
            <rect x="18" y="25" width="80" height="26" rx="1" fill="#D97706" fillOpacity="0.28" stroke="#B45309" strokeOpacity="0.45" strokeWidth="0.8" />
            {/* Hairline 180° crease */}
            <line x1="58" y1="20" x2="58" y2="56" stroke="#B45309" strokeDasharray="2 2" strokeWidth="1" />
            {/* Thick board layers */}
            <line x1="13" y1="53" x2="103" y2="53" stroke="#D6D3D1" strokeWidth="1.2" />
            <text x="58" y="75" textAnchor="middle" fontSize="8" fill="#92400E" fontWeight="700">
              180° Flat · Zero Gutter
            </text>
          </g>
        )}
      </svg>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="text-xs font-semibold text-stone-900">{guide.tagline}</div>
        <p className="text-[11px] leading-relaxed text-stone-600">{guide.blurbDescription}</p>
        <p className="text-[10px] font-mono-tabular text-stone-500">{guide.constructionNote}</p>
      </div>
    </div>
  );
};

/**
 * Tactile paper finish & sheet caliper vector swatch diagram.
 */
export const PaperStockSwatchDiagram: React.FC<{ paperType: PaperType }> = ({ paperType }) => {
  const guide = BLURB_PAPER_GUIDES[paperType];
  const isLayflat = paperType === 'layflat-matte';
  const gradId = `paper-grad-${paperType}`;

  return (
    <div className="flex items-center gap-3.5 p-3 rounded-xl bg-stone-50 border border-stone-200/90">
      <svg
        viewBox="0 0 116 82"
        className="w-[96px] h-[68px] shrink-0"
        role="img"
        aria-label={`${guide.label} finish and thickness swatch`}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={guide.swatchTop} />
            <stop offset="100%" stopColor={guide.swatchBottom} />
          </linearGradient>
        </defs>

        {/* Bottom stacked sheets */}
        <rect x="22" y="20" width="74" height="48" rx="3" fill="#E7E5E4" stroke="#A8A29E" strokeWidth="0.9" />
        <rect x="18" y="16" width="74" height="48" rx="3" fill="#F5F5F4" stroke="#A8A29E" strokeWidth="0.9" />
        {/* Top active paper sheet */}
        <rect
          x="14"
          y="10"
          width="74"
          height="48"
          rx="3"
          fill={`url(#${gradId})`}
          stroke="#B45309"
          strokeWidth={isLayflat ? '2.1' : '1.4'}
        />
        {/* Diagonal pearl/satin sheen reflection */}
        {guide.sheenOpacity > 0.05 && (
          <polygon
            points="16,11 46,11 26,57 16,57"
            fill="#FFFFFF"
            fillOpacity={guide.sheenOpacity}
          />
        )}
        {/* Eggshell fine-art tooth dots for uncoated paper */}
        {paperType === 'proline-uncoated' && (
          <g fill="#A8A29E" fillOpacity="0.32">
            <circle cx="28" cy="22" r="0.8" />
            <circle cx="42" cy="19" r="0.8" />
            <circle cx="58" cy="25" r="0.8" />
            <circle cx="72" cy="21" r="0.8" />
            <circle cx="34" cy="36" r="0.8" />
            <circle cx="52" cy="40" r="0.8" />
            <circle cx="68" cy="37" r="0.8" />
          </g>
        )}
        {/* Weight badge inside swatch */}
        <text
          x="51"
          y="33"
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill="#292524"
          fontFamily="ui-monospace, SFMono-Regular, monospace"
        >
          {guide.gsmLabel}
        </text>
        <text x="51" y="45" textAnchor="middle" fontSize="7.5" fill="#78716C" fontWeight="600">
          {guide.finishLabel}
        </text>
        <text x="56" y="77" textAnchor="middle" fontSize="7.5" fill="#78716C" fontFamily="ui-monospace, SFMono-Regular, monospace">
          Up to {guide.maxPages} pages
        </text>
      </svg>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-1">
          <span className="text-xs font-semibold text-stone-900">{guide.finishLabel}</span>
          <span className="text-[10px] font-mono-tabular text-stone-500">{guide.gsmLabel}</span>
        </div>
        <p className="text-[11px] leading-relaxed text-stone-600">{guide.blurbDescription}</p>
      </div>
    </div>
  );
};

/**
 * Crisp vector wireframe preview for registered Template Styles (Basic, Modern, or future packs).
 */
export const TemplateStyleDiagram: React.FC<{
  styleId: TemplateStyleId;
  active: boolean;
}> = ({ styleId, active }) => {
  const isModern = styleId === 'modern';
  const stroke = active ? '#B45309' : '#78716C';
  const frameStroke = isModern ? (active ? '#1C1917' : '#44403C') : '#D6D3D1';
  const frameWidth = isModern ? 2.6 : 0.8;

  return (
    <svg
      viewBox="0 0 120 68"
      className="w-full h-[58px] rounded-md bg-stone-50 border border-stone-200/80"
      role="img"
      aria-label={`${styleId} template style wireframe`}
    >
      {/* Left page */}
      <rect x="8" y="6" width="51" height="56" fill="#FFFFFF" stroke="#E7E5E4" strokeWidth="1" />
      {/* Right page */}
      <rect x="61" y="6" width="51" height="56" fill="#FFFFFF" stroke="#E7E5E4" strokeWidth="1" />
      {/* Center gutter */}
      <line x1="60" y1="6" x2="60" y2="62" stroke="#D6D3D1" strokeWidth="1" />

      {isModern ? (
        <>
          {/* Bold framed editorial hero on left */}
          <rect x="14" y="12" width="39" height="34" fill="#E7E5E4" stroke={frameStroke} strokeWidth={frameWidth} />
          <line x1="14" y1="52" x2="38" y2="52" stroke={stroke} strokeWidth="1.6" />
          <line x1="14" y1="56" x2="31" y2="56" stroke="#A8A29E" strokeWidth="1" />
          {/* Asymmetric framed pair on right */}
          <rect x="67" y="12" width="39" height="22" fill="#E7E5E4" stroke={frameStroke} strokeWidth={frameWidth} />
          <rect x="67" y="39" width="24" height="17" fill="#D6D3D1" stroke={frameStroke} strokeWidth={frameWidth} />
          <line x1="95" y1="42" x2="106" y2="42" stroke={stroke} strokeWidth="1.4" />
          <line x1="95" y1="47" x2="104" y2="47" stroke="#A8A29E" strokeWidth="1" />
          <line x1="95" y1="51" x2="105" y2="51" stroke="#A8A29E" strokeWidth="1" />
        </>
      ) : (
        <>
          {/* Clean borderless classic hero on left */}
          <rect x="14" y="13" width="39" height="34" fill="#E7E5E4" stroke={frameStroke} strokeWidth={frameWidth} />
          <line x1="20" y1="53" x2="47" y2="53" stroke="#A8A29E" strokeWidth="1.1" />
          {/* Balanced clean 2-up on right */}
          <rect x="67" y="13" width="18" height="34" fill="#E7E5E4" stroke={frameStroke} strokeWidth={frameWidth} />
          <rect x="88" y="13" width="18" height="34" fill="#D6D3D1" stroke={frameStroke} strokeWidth={frameWidth} />
          <line x1="72" y1="53" x2="101" y2="53" stroke="#A8A29E" strokeWidth="1.1" />
        </>
      )}
    </svg>
  );
};

/**
 * Annotated Color Palette Role Diagram showing exactly what each color controls.
 */
export const ColorPaletteRoleDiagram: React.FC<{ theme: ResolvedBookTheme }> = ({ theme }) => {
  const roles = [
    { label: 'Page Background', color: theme.pageBg, note: 'Interior paper canvas' },
    { label: 'Cover Cloth / Wrap', color: theme.coverBg, note: 'Book cover surface' },
    { label: 'Borders & Frames', color: theme.borderDefault, note: 'Photo borders & rules' },
    { label: 'Primary Text', color: theme.textPrimary, note: 'Titles & body copy' },
    { label: 'Muted Captions', color: theme.textMuted, note: 'Subtitles & photo notes' },
    { label: 'Accent & Flourish', color: theme.accent, note: 'Chapter labels & rules' },
  ];

  return (
    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/90 space-y-2.5">
      {/* Annotated miniature page anatomy */}
      <div className="flex items-stretch gap-2.5">
        {/* Mini Cover swatch */}
        <div
          className="w-16 shrink-0 rounded-r-md rounded-l-[2px] p-2 flex flex-col justify-between shadow-xs border border-stone-300/70"
          style={{ backgroundColor: theme.coverBg, color: theme.coverText }}
        >
          <span className="text-[7px] uppercase tracking-wider opacity-75">Cover</span>
          <div>
            <div className="h-1 w-6 rounded-full mb-1" style={{ backgroundColor: theme.accent }} />
            <div className="text-[8px] font-semibold leading-tight truncate" style={{ fontFamily: theme.headingFont }}>
              Title
            </div>
          </div>
        </div>

        {/* Mini Interior Page anatomy */}
        <div
          className="flex-1 rounded-md p-2.5 border shadow-xs flex items-center gap-2.5"
          style={{
            backgroundColor: theme.pageBg,
            borderColor: theme.borderDefault,
          }}
        >
          <div
            className="w-12 h-11 shrink-0 rounded-[2px] bg-stone-400/35"
            style={{
              border: `2px solid ${theme.borderDefault}`,
            }}
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 rounded-full" style={{ backgroundColor: theme.accent }} />
              <span className="text-[8px] uppercase tracking-wider font-semibold" style={{ color: theme.accent }}>
                Accent
              </span>
            </div>
            <div
              className="text-[11px] font-semibold leading-tight truncate"
              style={{ color: theme.textPrimary, fontFamily: theme.headingFont }}
            >
              Primary Heading
            </div>
            <div
              className="text-[9px] truncate"
              style={{ color: theme.textMuted, fontFamily: theme.captionFont }}
            >
              Muted caption &amp; page metadata
            </div>
          </div>
        </div>
      </div>

      {/* Explicit Role Legend */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-1 border-t border-stone-200/80">
        {roles.map((r) => (
          <div key={r.label} className="flex items-center gap-2 min-w-0">
            <span
              className="w-3.5 h-3.5 rounded border border-stone-300 shrink-0 shadow-2xs"
              style={{ backgroundColor: r.color }}
            />
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-stone-800 truncate leading-tight">
                {r.label}
              </div>
              <div className="text-[9px] text-stone-500 truncate leading-tight">{r.note}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Annotated Typography Specimen Diagram clearly mapping Display, Body, and Caption roles.
 */
export const FontPackSpecimenDiagram: React.FC<{ theme: ResolvedBookTheme }> = ({ theme }) => {
  return (
    <div
      className="p-3 rounded-xl border border-stone-200/90 space-y-2.5"
      style={{ backgroundColor: theme.pageBg }}
    >
      <div className="flex items-baseline justify-between gap-2 border-b pb-2" style={{ borderColor: theme.borderDefault }}>
        <div className="min-w-0">
          <div className="text-[9px] uppercase tracking-wider font-sans font-semibold" style={{ color: theme.accent }}>
            Display &amp; Chapter Titles
          </div>
          <div
            className="text-lg font-semibold leading-snug truncate"
            style={{ fontFamily: theme.headingFont, color: theme.textPrimary }}
          >
            Morning Over the Valley
          </div>
        </div>
        <span className="text-[10px] font-mono-tabular shrink-0" style={{ color: theme.textMuted }}>
          {theme.headingFont}
        </span>
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[9px] uppercase tracking-wider font-sans font-semibold" style={{ color: theme.accent }}>
            Body Copy &amp; Stories
          </div>
          <p
            className="text-xs leading-relaxed"
            style={{ fontFamily: theme.bodyFont, color: theme.textPrimary }}
          >
            We left the harbor before sunrise as mist lifted from the water.
          </p>
        </div>
        <span className="text-[10px] font-mono-tabular shrink-0" style={{ color: theme.textMuted }}>
          {theme.bodyFont}
        </span>
      </div>

      <div className="flex items-baseline justify-between gap-2 pt-1.5 border-t" style={{ borderColor: theme.borderDefault }}>
        <div className="min-w-0">
          <div className="text-[9px] uppercase tracking-wider font-sans font-semibold" style={{ color: theme.accent }}>
            Photo Captions &amp; Notes
          </div>
          <p
            className="text-[11px] italic"
            style={{ fontFamily: theme.captionFont, color: theme.textMuted }}
          >
            Plate 04 · First light across the ridge, 6:14 AM
          </p>
        </div>
        <span className="text-[10px] font-mono-tabular shrink-0" style={{ color: theme.textMuted }}>
          {theme.captionFont}
        </span>
      </div>
    </div>
  );
};
