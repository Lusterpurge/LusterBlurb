import React, { useRef, useState } from 'react';
import { Pipette } from 'lucide-react';

/**
 * Curated 48-color print-friendly palette (6 rows x 8 cols) designed for photo books:
 * clean paper tones, warm heirlooms, muted botanicals, coastal blues, and deep inks.
 */
export const CURATED_COLOR_GRID: string[] = [
  // Row 1: Whites, Papers & Neutrals
  '#FFFFFF', '#FDFCFA', '#F9F5EE', '#F5F5F4', '#E7E5E4', '#D6D3D1', '#A8A29E', '#78716C',
  // Row 2: Charcoals, Inks & Warm Blacks
  '#57534E', '#44403C', '#292524', '#1C1917', '#0F172A', '#1E293B', '#334155', '#000000',
  // Row 3: Warm Creams, Sand, Amber & Terracotta
  '#FEF3C7', '#FDE68A', '#F59E0B', '#D97706', '#B45309', '#92400E', '#C2410C', '#9A3412',
  // Row 4: Blush, Rose, Crimson & Wine
  '#FFE4E6', '#FECDD3', '#FDA4AF', '#E11D48', '#BE123C', '#9F1239', '#881337', '#4C0519',
  // Row 5: Sage, Olive, Botanical & Forest
  '#ECFDF5', '#D1FAE5', '#A7F3D0', '#6EE7B7', '#10B981', '#047857', '#065F46', '#14532D',
  // Row 6: Mist, Coastal Blue, Navy & Plum
  '#F0F9FF', '#BAE6FD', '#7DD3FC', '#0284C7', '#1D4ED8', '#1E3A8A', '#4C1D95', '#581C87',
];

interface ColorSwatchPickerProps {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel?: string;
  size?: 'sm' | 'md';
}

export const ColorSwatchPicker: React.FC<ColorSwatchPickerProps> = ({
  value,
  onChange,
  ariaLabel = 'Choose color',
  size = 'md',
}) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);

  const openPopover = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const popW = 224;
      const popH = 220;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < popH + 12
          ? Math.max(8, rect.top - popH - 6)
          : Math.min(window.innerHeight - popH - 8, rect.bottom + 6);
      const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.right - popW));
      setPos({ top, left });
    }
    setOpen((v) => !v);
  };

  const normalized = (value || '#FFFFFF').toUpperCase();
  const dimClass = size === 'sm' ? 'w-6 h-6' : 'w-7 h-7';

  return (
    <div className="relative inline-flex items-center">
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel}
        title={`Color: ${normalized}`}
        onClick={openPopover}
        style={{ backgroundColor: value }}
        className={`${dimClass} rounded-md border border-stone-300 shadow-xs cursor-pointer hover:ring-2 hover:ring-amber-500/50 transition-shadow shrink-0`}
      />

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            role="dialog"
            aria-label={ariaLabel}
            style={{ top: pos.top, left: pos.left, width: 224 }}
            className="fixed z-50 bg-white rounded-xl border border-stone-200 shadow-xl p-2.5 space-y-2"
          >
            <div className="grid grid-cols-8 gap-1">
              {CURATED_COLOR_GRID.map((hex) => {
                const selected = hex.toUpperCase() === normalized;
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select color ${hex}`}
                    title={hex}
                    onClick={() => {
                      onChange(hex);
                      setOpen(false);
                    }}
                    style={{ backgroundColor: hex }}
                    className={`w-5 h-5 rounded-sm border cursor-pointer transition-transform hover:scale-110 ${
                      selected
                        ? 'border-amber-600 ring-2 ring-amber-500/60 scale-105'
                        : 'border-stone-300/80'
                    }`}
                  />
                );
              })}
            </div>

            <div className="pt-1.5 border-t border-stone-100 flex items-center justify-between">
              <span className="text-[10px] font-mono text-stone-500">{normalized}</span>
              <label className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-800 hover:underline cursor-pointer">
                <Pipette className="w-3 h-3" />
                <span>Custom…</span>
                <input
                  type="color"
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
