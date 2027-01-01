import React, { useMemo, useState } from 'react';
import {
  Check,
  Hash,
  Sparkles,
  Type,
  X,
  Ban,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react';
import { useBookStore } from '../store/bookStore';
import type {
  ApplyScope,
  FlourishId,
  MarginPosition,
  MarginSlotConfig,
  PageMarginSlots,
} from '../uiTypes';
import { FLOURISH_LIBRARY, MARGIN_POSITIONS } from '../lib/editingHelpers';
import { SECTION_LABELS } from '../lib/blurbSpecs';
import {
  getMatchingPageIdsForScope,
  resolvePageSectionContext,
} from '../lib/chapterSections';
import { getEffectiveBookTheme } from '../lib/themesAndTemplates';
import { ColorSwatchPicker } from './ColorSwatchPicker';

interface MarginElementsModalProps {
  pageId: string;
  onClose: () => void;
}

const DEFAULT_SLOT: MarginSlotConfig = {
  kind: 'none',
  visibilityMode: 'hide-if-photo-covers',
  fontSizePt: 9,
};

export const MarginElementsModal: React.FC<MarginElementsModalProps> = ({
  pageId,
  onClose,
}) => {
  const { activeBook, selectedSpreadIndices, applyMarginSlotsToScope } = useBookStore();
  const page = activeBook?.pages.find((p) => p.id === pageId) ?? null;
  const hasSelectedSpreads = selectedSpreadIndices.length > 1;

  const [slots, setSlots] = useState<PageMarginSlots>(() => {
    const initial = page?.marginSlots ?? activeBook?.defaultMarginSlots ?? {};
    return JSON.parse(JSON.stringify(initial));
  });
  const [selectedPos, setSelectedPos] = useState<MarginPosition>('bottom-center');
  const [scope, setScope] = useState<ApplyScope>(() =>
    hasSelectedSpreads ? 'selected-spreads' : 'page'
  );

  const theme = activeBook ? getEffectiveBookTheme(activeBook) : null;
  const activeSlot: MarginSlotConfig = slots[selectedPos] ?? DEFAULT_SLOT;

  const sectionCtx = useMemo(
    () => (activeBook && page ? resolvePageSectionContext(activeBook.pages, page.id) : null),
    [activeBook, page]
  );

  const affectedCount = useMemo(() => {
    if (!activeBook || !page) return 0;
    return getMatchingPageIdsForScope(activeBook.pages, page.id, scope, {
      selectedSpreadIndices,
    }).size;
  }, [activeBook, page, scope, selectedSpreadIndices]);

  if (!activeBook || !page) return null;

  const updateActiveSlot = (patch: Partial<MarginSlotConfig>) => {
    setSlots((prev) => {
      const current = prev[selectedPos] ?? { ...DEFAULT_SLOT };
      const next: MarginSlotConfig = { ...current, ...patch };
      if (next.kind === 'none') {
        const copy = { ...prev };
        delete copy[selectedPos];
        return copy;
      }
      if (next.kind === 'flourish' && !next.flourishId) {
        next.flourishId = 'classic-rule';
      }
      return { ...prev, [selectedPos]: next };
    });
  };

  const renderSlotBadge = (pos: MarginPosition) => {
    const cfg = slots[pos];
    const isSelected = selectedPos === pos;
    const hasContent = cfg && cfg.kind !== 'none';
    const label =
      !hasContent
        ? 'Empty'
        : cfg.kind === 'page-number'
        ? '# Page No.'
        : cfg.kind === 'flourish'
        ? FLOURISH_LIBRARY[cfg.flourishId ?? 'classic-rule'].name.split(' ')[0]
        : cfg.text?.trim() || 'Margin Text';

    return (
      <button
        key={pos}
        type="button"
        onClick={() => setSelectedPos(pos)}
        className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-all flex items-center justify-center gap-1 truncate ${
          isSelected
            ? 'border-amber-700 bg-amber-50 text-amber-900 ring-2 ring-amber-700/20 shadow-sm'
            : hasContent
            ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900 hover:border-emerald-400'
            : 'border-dashed border-stone-300 bg-white/80 text-stone-400 hover:border-stone-400 hover:text-stone-600'
        }`}
        title={MARGIN_POSITIONS.find((p) => p.id === pos)?.label}
      >
        {hasContent && cfg.kind === 'page-number' && <Hash className="w-3 h-3 shrink-0" />}
        {hasContent && cfg.kind === 'text' && <Type className="w-3 h-3 shrink-0" />}
        {hasContent && cfg.kind === 'flourish' && <Sparkles className="w-3 h-3 shrink-0" />}
        <span className="truncate">{label}</span>
      </button>
    );
  };

  const handleApply = () => {
    applyMarginSlotsToScope(page.id, slots, scope);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-stone-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-stone-200 bg-stone-50 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-700" />
              Page Margins, Numbers &amp; Flourishes
            </h2>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Place page numbers, running headers/footers, siders, or decorative flourishes in any of the 7 margin slots.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-200/70"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 overflow-y-auto">
          {/* Left: Interactive 7-Slot Page Map */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-700 uppercase tracking-wider">
                Select a Margin Position (7 Slots)
              </span>
              <button
                type="button"
                onClick={() => setSlots({})}
                className="text-[11px] text-stone-500 hover:text-rose-600 flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Clear All
              </button>
            </div>

            <div className="aspect-[4/4.6] rounded-xl border-2 border-stone-300 bg-stone-50 p-3 flex flex-col justify-between shadow-inner relative">
              {/* Top row: 3 slots */}
              <div className="grid grid-cols-3 gap-1.5">
                {renderSlotBadge('top-left')}
                {renderSlotBadge('top-center')}
                {renderSlotBadge('top-right')}
              </div>

              {/* Middle area: photo content + outer-side slot */}
              <div className="flex-1 my-2.5 flex items-center gap-2">
                <div className="flex-1 h-full rounded-lg border border-dashed border-stone-200 bg-white/70 flex flex-col items-center justify-center text-stone-400 p-3 text-center">
                  <span className="text-[11px] font-medium">Page Content Area</span>
                  <span className="text-[10px] mt-0.5">Photos &amp; Text Boxes</span>
                </div>
                <div className="w-20 h-28 flex items-center justify-center">
                  <div className="w-full">{renderSlotBadge('outer-side')}</div>
                </div>
              </div>

              {/* Bottom row: 3 slots */}
              <div className="grid grid-cols-3 gap-1.5">
                {renderSlotBadge('bottom-left')}
                {renderSlotBadge('bottom-center')}
                {renderSlotBadge('bottom-right')}
              </div>
            </div>

            <p className="text-[11px] text-stone-500">
              Note: <strong>Outer Side</strong> automatically mirrors to the left edge on left-hand pages and the right edge on right-hand pages.
            </p>
          </div>

          {/* Right: Slot Configuration */}
          <div className="flex flex-col gap-4">
            <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
              <div className="text-xs font-semibold text-stone-800 mb-2">
                {MARGIN_POSITIONS.find((p) => p.id === selectedPos)?.label}
              </div>

              {/* Kind buttons */}
              <div className="grid grid-cols-2 gap-1.5 mb-3">
                {(
                  [
                    { id: 'none', label: 'Empty', icon: Ban },
                    { id: 'page-number', label: 'Page Number', icon: Hash },
                    { id: 'text', label: 'Margin Text', icon: Type },
                    { id: 'flourish', label: 'Flourish', icon: Sparkles },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updateActiveSlot({ kind: id })}
                    className={`px-2.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                      activeSlot.kind === id
                        ? 'border-amber-700 bg-amber-50 text-amber-900'
                        : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              {/* Text content */}
              {activeSlot.kind === 'text' && (
                <div className="mb-3">
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Running Margin Text
                  </label>
                  <input
                    type="text"
                    value={activeSlot.text ?? ''}
                    onChange={(e) => updateActiveSlot({ text: e.target.value })}
                    placeholder="e.g. Italy 2026 • Family Memories"
                    spellCheck={true}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-amber-700"
                  />
                </div>
              )}

              {/* Flourish picker */}
              {activeSlot.kind === 'flourish' && (
                <div className="mb-3">
                  <label className="block text-[11px] font-medium text-stone-600 mb-1.5">
                    Flourish Graphic
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(FLOURISH_LIBRARY) as FlourishId[]).map((fid) => {
                      const item = FLOURISH_LIBRARY[fid];
                      const selected = (activeSlot.flourishId ?? 'classic-rule') === fid;
                      return (
                        <button
                          key={fid}
                          type="button"
                          onClick={() => updateActiveSlot({ flourishId: fid })}
                          className={`p-2 rounded-lg border flex flex-col items-center gap-1 transition-colors ${
                            selected
                              ? 'border-amber-700 bg-amber-50 text-amber-900'
                              : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300'
                          }`}
                        >
                          <svg
                            viewBox={item.viewBox}
                            className="h-4 w-16 stroke-current fill-none"
                            strokeWidth={1.6}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d={item.svgPath} />
                          </svg>
                          <span className="text-[10px] font-medium truncate max-w-full">
                            {item.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Styling & Overlap Visibility */}
              {activeSlot.kind !== 'none' && (
                <div className="space-y-3 pt-2 border-t border-stone-200">
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      When a Photo Overlaps This Slot
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveSlot({ visibilityMode: 'hide-if-photo-covers' })
                        }
                        className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 ${
                          activeSlot.visibilityMode === 'hide-if-photo-covers'
                            ? 'border-amber-700 bg-amber-50 text-amber-900'
                            : 'border-stone-200 bg-white text-stone-600'
                        }`}
                      >
                        <EyeOff className="w-3 h-3" /> Hide Under Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => updateActiveSlot({ visibilityMode: 'always' })}
                        className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 ${
                          activeSlot.visibilityMode === 'always'
                            ? 'border-amber-700 bg-amber-50 text-amber-900'
                            : 'border-stone-200 bg-white text-stone-600'
                        }`}
                      >
                        <Eye className="w-3 h-3" /> Always Show on Top
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-stone-600 mb-1">
                        Color
                      </label>
                      <div className="flex items-center gap-1.5">
                        <ColorSwatchPicker
                          ariaLabel="Margin slot color"
                          value={activeSlot.color ?? theme?.textMuted ?? '#6B7280'}
                          onChange={(hex) => updateActiveSlot({ color: hex })}
                        />
                        <span className="text-[11px] font-mono text-stone-500">
                          {activeSlot.color ?? theme?.textMuted ?? '#6B7280'}
                        </span>
                      </div>
                    </div>

                    {activeSlot.kind !== 'flourish' && (
                      <div>
                        <label className="block text-[11px] font-medium text-stone-600 mb-1">
                          Font Size ({activeSlot.fontSizePt ?? 9} pt)
                        </label>
                        <input
                          type="range"
                          min={7}
                          max={16}
                          step={1}
                          value={activeSlot.fontSizePt ?? 9}
                          onChange={(e) =>
                            updateActiveSlot({ fontSizePt: Number(e.target.value) })
                          }
                          className="w-full accent-amber-700"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Scope Selector */}
            <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200">
              <div className="text-[11px] font-semibold text-amber-900 uppercase tracking-wider mb-1.5">
                Apply Margin Setup To
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ...(hasSelectedSpreads
                      ? [
                          {
                            id: 'selected-spreads' as ApplyScope,
                            label: `Selected Spreads (${selectedSpreadIndices.length})`,
                          },
                        ]
                      : []),
                    { id: 'page' as ApplyScope, label: 'This Page' },
                    { id: 'spread' as ApplyScope, label: 'This Spread' },
                    ...(sectionCtx?.allowChapterTitlesApply
                      ? [{ id: 'chapter-titles' as ApplyScope, label: 'All Chapter Title Pages' }]
                      : []),
                    ...(sectionCtx?.allowSectionApply !== false
                      ? [
                          {
                            id: 'section' as ApplyScope,
                            label: sectionCtx?.sectionScopeLabel ?? SECTION_LABELS[page.section],
                          },
                        ]
                      : []),
                    { id: 'book' as ApplyScope, label: 'Entire Book' },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScope(opt.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors truncate ${
                      scope === opt.id
                        ? 'bg-amber-800 text-white border-amber-800'
                        : 'bg-white text-stone-700 border-stone-200 hover:border-amber-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-amber-800 mt-1.5">
                Will update <strong>{affectedCount}</strong>{' '}
                {affectedCount === 1 ? 'page' : 'pages'}.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-stone-200 bg-stone-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-200 rounded-lg"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-amber-800 hover:bg-amber-900 rounded-lg flex items-center gap-1.5 shadow-sm"
          >
            <Check className="w-3.5 h-3.5" />
            Apply to{' '}
            {scope === 'page'
              ? 'Page'
              : scope === 'spread'
              ? 'Spread'
              : scope === 'chapter-titles'
              ? 'Chapter Title Pages'
              : scope === 'section'
              ? sectionCtx?.sectionScopeLabel ?? SECTION_LABELS[page.section]
              : 'Book'}
          </button>
        </div>
      </div>
    </div>
  );
};
