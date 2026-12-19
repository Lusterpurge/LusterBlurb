import React, { useState } from 'react';
import { X, ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';
import type { BlurbFormatId, CoverType, PaperType, ThemeId } from '../shared/types';
import {
  BLURB_FORMATS,
  COVER_TYPE_LABELS,
  PAPER_TYPE_SPECS,
} from '../lib/blurbSpecs';
import { BOOK_THEMES } from '../lib/themesAndTemplates';
import { useBookStore } from '../store/bookStore';

interface NewBookWizardProps {
  onClose: () => void;
}

const FORMAT_LIST: BlurbFormatId[] = ['5x5', '7x7', '8x10', '10x8', '12x12', '13x11'];
const COVER_LIST: CoverType[] = [
  'hardcover-dust-jacket',
  'hardcover-imagewrap',
  'softcover',
  'layflat-imagewrap',
];
const PAPER_LIST: PaperType[] = [
  'proline-uncoated',
  'standard-matte',
  'proline-pearl',
  'layflat-matte',
];
const THEME_LIST: ThemeId[] = [
  'modern-gallery',
  'warm-heirloom',
  'nordic-minimal',
  'travel-journal',
  'midnight-studio',
];

export const NewBookWizard: React.FC<NewBookWizardProps> = ({ onClose }) => {
  const createBook = useBookStore((s) => s.createBook);

  const [step, setStep] = useState<1 | 2>(1);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [author, setAuthor] = useState('');
  const [formatId, setFormatId] = useState<BlurbFormatId>('10x8');
  const [coverType, setCoverType] = useState<CoverType>('hardcover-dust-jacket');
  const [paperType, setPaperType] = useState<PaperType>('proline-uncoated');
  const [themeId, setThemeId] = useState<ThemeId>('modern-gallery');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleNext = () => {
    if (!title.trim()) {
      setError('Please enter a book title before choosing a theme.');
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleCreate = async () => {
    if (!title.trim()) {
      setStep(1);
      setError('Please enter a book title.');
      return;
    }
    setSubmitting(true);
    await createBook({
      title: title.trim(),
      subtitle: subtitle.trim(),
      author: author.trim(),
      formatId,
      coverType,
      paperType,
      themeId,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-book-wizard-title"
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
          <div>
            <p className="text-xs font-medium text-amber-800">
              Step {step} of 2 · {step === 1 ? 'Book Specifications' : 'Modern Editorial Theme'}
            </p>
            <h2
              id="new-book-wizard-title"
              className="font-display text-xl font-semibold text-stone-900 mt-0.5"
            >
              {step === 1 ? 'Create a New Photo Book' : 'Choose Your Book Theme'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close new book wizard"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-6 space-y-6">
          {step === 1 ? (
            <>
              {/* Title / Subtitle / Author */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label
                    htmlFor="wizard-book-title"
                    className="block text-xs font-semibold text-stone-700 mb-1.5"
                  >
                    Book Title <span className="text-amber-700">*</span>
                  </label>
                  <input
                    id="wizard-book-title"
                    type="text"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="e.g. Autumn in Kyoto"
                    autoFocus
                    className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 bg-white text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-600/40 focus:border-amber-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="wizard-book-author"
                    className="block text-xs font-semibold text-stone-700 mb-1.5"
                  >
                    Author
                  </label>
                  <input
                    id="wizard-book-author"
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="e.g. Clara Lindqvist"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 bg-white text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-600/40 focus:border-amber-600"
                  />
                </div>
                <div className="md:col-span-3">
                  <label
                    htmlFor="wizard-book-subtitle"
                    className="block text-xs font-semibold text-stone-700 mb-1.5"
                  >
                    Subtitle (optional)
                  </label>
                  <input
                    id="wizard-book-subtitle"
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="e.g. Ten days of cedar bridges, morning mist, and quiet meals"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 bg-white text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-600/40 focus:border-amber-600"
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2">
                  {error}
                </p>
              )}

              {/* Blurb Format Aspect-Ratio Cards */}
              <div>
                <p className="text-xs font-semibold text-stone-700 mb-2.5">
                  Blurb Print Format (Trim Dimensions)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {FORMAT_LIST.map((id) => {
                    const spec = BLURB_FORMATS[id];
                    const selected = formatId === id;
                    const scale = 3.8;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setFormatId(id)}
                        className={`p-3 rounded-xl border text-left flex flex-col items-center justify-between gap-2.5 transition-all cursor-pointer ${
                          selected
                            ? 'border-amber-600 bg-amber-50/70 ring-1 ring-amber-600'
                            : 'border-stone-200 bg-stone-50/50 hover:border-stone-300 hover:bg-white'
                        }`}
                      >
                        <div className="h-14 flex items-center justify-center w-full">
                          <div
                            className={`rounded-[2px] border shadow-xs transition-colors ${
                              selected
                                ? 'bg-white border-amber-600'
                                : 'bg-white border-stone-300'
                            }`}
                            style={{
                              width: `${Math.round(spec.trimWidthIn * scale)}px`,
                              height: `${Math.round(spec.trimHeightIn * scale)}px`,
                            }}
                          />
                        </div>
                        <div className="text-center">
                          <div className="text-xs font-semibold text-stone-900 font-mono-tabular">
                            {spec.trimWidthIn}×{spec.trimHeightIn} in
                          </div>
                          <div className="text-[11px] text-stone-500">{spec.orientation}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cover Type & Paper Type */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <p className="text-xs font-semibold text-stone-700 mb-2.5">Cover Binding</p>
                  <div className="space-y-2">
                    {COVER_LIST.map((ct) => {
                      const info = COVER_TYPE_LABELS[ct];
                      const active = coverType === ct;
                      return (
                        <button
                          key={ct}
                          type="button"
                          onClick={() => setCoverType(ct)}
                          className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'border-amber-600 bg-amber-50/70'
                              : 'border-stone-200 hover:border-stone-300 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-stone-900">{info.label}</span>
                            {active && <Check className="w-4 h-4 text-amber-700" />}
                          </div>
                          <p className="text-xs text-stone-500 mt-0.5">{info.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-stone-700 mb-2.5">Paper Stock</p>
                  <div className="space-y-2">
                    {PAPER_LIST.map((pt) => {
                      const info = PAPER_TYPE_SPECS[pt];
                      const active = paperType === pt;
                      return (
                        <button
                          key={pt}
                          type="button"
                          onClick={() => setPaperType(pt)}
                          className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'border-amber-600 bg-amber-50/70'
                              : 'border-stone-200 hover:border-stone-300 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-stone-900">{info.label}</span>
                            {active && <Check className="w-4 h-4 text-amber-700" />}
                          </div>
                          <p className="text-xs text-stone-500 mt-0.5">{info.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Step 2: Modern Theme Picker with live typography & palette preview */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {THEME_LIST.map((id) => {
                const t = BOOK_THEMES[id];
                const selected = themeId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setThemeId(id)}
                    className={`text-left rounded-xl border overflow-hidden transition-all cursor-pointer flex flex-col ${
                      selected
                        ? 'border-amber-600 ring-2 ring-amber-600/30 shadow-sm'
                        : 'border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    {/* Live Mini Spread Preview */}
                    <div
                      className="p-5 border-b border-stone-200/70 space-y-2 min-h-[132px] flex flex-col justify-between"
                      style={{ backgroundColor: t.pageBg, color: t.textPrimary }}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="text-lg font-semibold leading-tight"
                          style={{ fontFamily: t.headingFont }}
                        >
                          {title.trim() || 'Pacific Light'}
                        </span>
                        {selected && (
                          <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <p
                        className="text-xs leading-relaxed"
                        style={{ fontFamily: t.bodyFont, color: t.textMuted }}
                      >
                        Quiet light across open pages with balanced margins and warm archival paper.
                      </p>
                      <p
                        className="text-xs italic"
                        style={{ fontFamily: t.captionFont, color: t.accent }}
                      >
                        Caption · {t.headingFont} + {t.bodyFont}
                      </p>
                    </div>

                    {/* Swatches & Description */}
                    <div className="p-4 bg-white flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-stone-900">{t.name}</div>
                        <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                          {t.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5" aria-label={`${t.name} color palette`}>
                        {[t.coverBg, t.pageBg, t.textPrimary, t.accent].map((hex, i) => (
                          <span
                            key={i}
                            className="w-5 h-5 rounded-full border border-stone-300/80"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-4">
          {step === 1 ? (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-200/70 transition-colors cursor-pointer"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-stone-700 hover:bg-stone-200/70 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Specs
            </button>
          )}

          {step === 1 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Next: Pick Theme
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleCreate}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {submitting ? 'Creating Book…' : 'Create Book'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
