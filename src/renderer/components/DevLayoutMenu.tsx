import React, { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, RotateCcw } from 'lucide-react';
import { useDevMode } from '../lib/devMode';
import {
  resetDevLayoutPrefs,
  useDevLayoutPrefs,
  type CoverStudioEditMode,
  type ReviewSubBarAlignMode,
  type TextBoxEditMode,
} from '../lib/devLayoutPrefs';

interface DevLayoutMenuProps {
  context?: 'setup' | 'editing' | 'review';
}

export const DevLayoutMenu: React.FC<DevLayoutMenuProps> = ({ context = 'editing' }) => {
  const [devMode] = useDevMode();
  const [prefs, updatePrefs] = useDevLayoutPrefs();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!devMode) setOpen(false);
  }, [devMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  if (!devMode) return null;

  const textBoxEditOptions: Array<{
    id: TextBoxEditMode;
    label: string;
    hint: string;
  }> = [
    {
      id: 'single-click',
      label: 'Single-Click to Type (Default)',
      hint: 'Click once to type immediately without accidental drag; click Move / Resize icon to reposition or resize',
    },
    {
      id: 'two-click',
      label: 'Two-Click to Type',
      hint: '1st click selects for border drag & corner resize; 2nd click enters typing mode',
    },
  ];

  const coverStudioEditOptions: Array<{
    id: CoverStudioEditMode;
    label: string;
    hint: string;
  }> = [
    {
      id: 'overlay',
      label: 'Overlay Elements on Studio Cover (Default)',
      hint: 'Keep the Designer Studio cover underneath and add movable photo or text boxes on top across the full wrap',
    },
    {
      id: 'convert',
      label: 'Convert Studio Cover to Editable Elements',
      hint: 'Show a Convert button to turn the Studio cover into movable photo & text boxes over its graphic backdrop',
    },
  ];

  const reviewAlignOptions: Array<{
    id: ReviewSubBarAlignMode;
    label: string;
    hint: string;
  }> = [
    {
      id: 'standard',
      label: 'Standard (Left-Aligned)',
      hint: 'Default Review step tabs starting from the left',
    },
    {
      id: 'active-under-review',
      label: 'Active Step Under "Review"',
      hint: 'Slides dynamically so the active Review tab sits directly below "Review"',
    },
  ];

  const contextLabel =
    context === 'setup' ? 'Plan' : context === 'review' ? 'Review' : 'Editing';

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Developer toggles"
        title="Developer tools & layout experiments (visible only in Developer Mode)"
        data-testid="dev-layout-menu-trigger"
        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border-2 border-dotted text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
          open
            ? 'border-orange-600 bg-orange-100 text-orange-950 shadow-xs'
            : 'border-orange-500 bg-orange-50/85 hover:bg-orange-100/90 text-orange-950'
        }`}
      >
        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-orange-500 text-white font-bold tracking-wider leading-none">
          DEV
        </span>
        <SlidersHorizontal className="w-3 h-3 text-orange-700" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Developer layout experiments"
          className="absolute right-0 top-full mt-2 w-84 rounded-xl border-2 border-dotted border-orange-400 bg-white shadow-xl p-3.5 z-50 space-y-3.5 text-left max-h-[82vh] overflow-y-auto"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-orange-100">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-orange-500 text-white font-bold tracking-wider leading-none">
                  DEV
                </span>
                <h3 className="text-xs font-semibold text-stone-900">Developer Controls</h3>
              </div>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Live experiments ({contextLabel} active).
              </p>
            </div>
            <button
              type="button"
              onClick={resetDevLayoutPrefs}
              title="Reset developer toggles to defaults"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-stone-700">
              Text Box Editing
            </div>
            <div className="space-y-1">
              {textBoxEditOptions.map((opt) => {
                const active = prefs.textBoxEditMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`dev-textbox-mode-${opt.id}`}
                    onClick={() => updatePrefs({ textBoxEditMode: opt.id })}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-orange-500 bg-orange-50/90 text-orange-950'
                        : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    <div className="text-xs font-medium leading-tight">{opt.label}</div>
                    <div className="text-[10px] text-stone-500 mt-0.5 leading-snug">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 pt-1 border-t border-stone-100">
            <div className="text-[11px] font-semibold text-stone-700">
              Studio Cover Canvas Editing
            </div>
            <div className="space-y-1">
              {coverStudioEditOptions.map((opt) => {
                const active = prefs.coverStudioEditMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`dev-cover-edit-mode-${opt.id}`}
                    onClick={() => updatePrefs({ coverStudioEditMode: opt.id })}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-orange-500 bg-orange-50/90 text-orange-950'
                        : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    <div className="text-xs font-medium leading-tight">{opt.label}</div>
                    <div className="text-[10px] text-stone-500 mt-0.5 leading-snug">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 pt-1 border-t border-stone-100">
            <div className="text-[11px] font-semibold text-stone-700">
              Review Sub-Bar Alignment
            </div>
            <div className="space-y-1">
              {reviewAlignOptions.map((opt) => {
                const active = prefs.reviewSubBarAlign === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updatePrefs({ reviewSubBarAlign: opt.id })}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-orange-500 bg-orange-50/90 text-orange-950'
                        : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    <div className="text-xs font-medium leading-tight">{opt.label}</div>
                    <div className="text-[10px] text-stone-500 mt-0.5 leading-snug">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 pt-1 border-t border-stone-100">
            <div className="text-[11px] font-semibold text-stone-700">
              Left Photo Tray Sizing
            </div>
            <div className="space-y-1">
              {(
                [
                  {
                    id: 'draggable',
                    label: 'Draggable Pane Divider (Default)',
                    hint: 'Drag the right border of the Photo Tray to dynamically scale the 2-column thumbnails up or down',
                  },
                  {
                    id: 'presets',
                    label: 'Preset Thumbnail Sizes (S / M / L)',
                    hint: 'Lightweight fallback: switch between Small, Medium, and Large thumbnail presets in the tray header',
                  },
                ] as const
              ).map((opt) => {
                const active = prefs.photoTraySizingMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`dev-tray-sizing-${opt.id}`}
                    onClick={() => updatePrefs({ photoTraySizingMode: opt.id })}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-orange-500 bg-orange-50/90 text-orange-950'
                        : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    <div className="text-xs font-medium leading-tight">{opt.label}</div>
                    <div className="text-[10px] text-stone-500 mt-0.5 leading-snug">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 pt-1 border-t border-stone-100">
            <div className="text-[11px] font-semibold text-stone-700">
              Bottom Filmstrip Scaling
            </div>
            <button
              type="button"
              data-testid="dev-filmstrip-scale-toggle"
              onClick={() =>
                updatePrefs({ filmstripScaleControls: !prefs.filmstripScaleControls })
              }
              className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                prefs.filmstripScaleControls
                  ? 'border-orange-500 bg-orange-50/90 text-orange-950'
                  : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium leading-tight">
                  Show Filmstrip Size Presets (S / M / L)
                </span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-semibold ${
                    prefs.filmstripScaleControls
                      ? 'bg-orange-500 text-white'
                      : 'bg-stone-200 text-stone-600'
                  }`}
                >
                  {prefs.filmstripScaleControls ? 'ON' : 'OFF'}
                </span>
              </div>
              <div className="text-[10px] text-stone-500 mt-0.5 leading-snug">
                Adds Compact / Medium / Large scale buttons to the bottom filmstrip bar
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
