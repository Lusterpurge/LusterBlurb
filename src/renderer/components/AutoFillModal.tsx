import React, { useMemo, useState } from 'react';
import { X, Wand2, Check } from 'lucide-react';
import type { AutoFillDensity } from '../lib/themesAndTemplates';
import { computePhotoUsageStats } from '../lib/blurbSpecs';
import { useBookStore } from '../store/bookStore';

interface AutoFillModalProps {
  onClose: () => void;
}

const DENSITY_OPTIONS: Array<{ id: AutoFillDensity; label: string; desc: string }> = [
  { id: 'auto-mix', label: 'Auto Mix', desc: 'Smart mix by photo orientation' },
  { id: '1', label: '1 / page', desc: 'Gallery full-focus single frames' },
  { id: '2', label: '2 / page', desc: 'Balanced editorial pairs' },
  { id: '3', label: '3 / page', desc: 'Feature + companion story grid' },
  { id: '4', label: '4 / page', desc: 'Compact contact-sheet grid' },
];

export const AutoFillModal: React.FC<AutoFillModalProps> = ({ onClose }) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const runSmartAutoFill = useBookStore((s) => s.runSmartAutoFill);

  const [source, setSource] = useState<'unused' | 'all'>('unused');
  const [density, setDensity] = useState<AutoFillDensity>('auto-mix');
  const [includeCaptions, setIncludeCaptions] = useState(true);

  const stats = useMemo(
    () => (activeBook ? computePhotoUsageStats(activeBook) : null),
    [activeBook]
  );

  if (!activeBook || !stats) return null;

  const unusedCount = activeBook.photos.filter(
    (p) => (stats.countByPhotoId[p.id] ?? 0) === 0
  ).length;
  const targetPhotoCount = source === 'unused' ? unusedCount : activeBook.photos.length;

  const handleGenerate = () => {
    if (targetPhotoCount === 0) return;
    runSmartAutoFill({ source, density, includeCaptions });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="autofill-modal-title"
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 bg-stone-50 flex items-center justify-between">
          <div>
            <h2
              id="autofill-modal-title"
              className="font-display text-xl font-semibold text-stone-900"
            >
              Smart Auto-Fill
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Automatically build balanced Main Body pages from your Photo Tray.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Smart Auto-Fill"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Photo Source */}
          <div>
            <p className="text-xs font-semibold text-stone-700 mb-2">Photo Source</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSource('unused')}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  source === 'unused'
                    ? 'border-amber-600 bg-amber-50/70 ring-1 ring-amber-600'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-stone-900">All Unused Photos</span>
                  {source === 'unused' && <Check className="w-4 h-4 text-amber-700" />}
                </div>
                <p className="text-xs text-stone-500 font-mono-tabular mt-1">
                  {unusedCount} unplaced {unusedCount === 1 ? 'photo' : 'photos'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSource('all')}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  source === 'all'
                    ? 'border-amber-600 bg-amber-50/70 ring-1 ring-amber-600'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-stone-900">All Photos</span>
                  {source === 'all' && <Check className="w-4 h-4 text-amber-700" />}
                </div>
                <p className="text-xs text-stone-500 font-mono-tabular mt-1">
                  {activeBook.photos.length} photos in tray
                </p>
              </button>
            </div>
          </div>

          {/* Layout Density */}
          <div>
            <p className="text-xs font-semibold text-stone-700 mb-2">Layout Density</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DENSITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDensity(opt.id)}
                  className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    density === opt.id
                      ? 'border-amber-600 bg-amber-50/70'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <div className="text-xs font-semibold text-stone-900">{opt.label}</div>
                  <div className="text-[11px] text-stone-500 mt-0.5 leading-snug">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Linked Captions Toggle */}
          <label className="flex items-center justify-between p-3.5 rounded-xl bg-stone-50 border border-stone-200 cursor-pointer">
            <div>
              <span className="text-xs font-semibold text-stone-900 block">
                Include Linked Captions
              </span>
              <span className="text-[11px] text-stone-500">
                Adds an editable linked caption box below placed photographs
              </span>
            </div>
            <input
              type="checkbox"
              checked={includeCaptions}
              onChange={(e) => setIncludeCaptions(e.target.checked)}
              className="w-4 h-4 accent-amber-700 cursor-pointer"
            />
          </label>
        </div>

        <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-stone-600 hover:bg-stone-200/70 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={targetPhotoCount === 0}
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-45 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <Wand2 className="w-4 h-4" />
            Generate Pages ({targetPhotoCount} photos)
          </button>
        </div>
      </div>
    </div>
  );
};
