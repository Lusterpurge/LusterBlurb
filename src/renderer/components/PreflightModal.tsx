import React, { useMemo, useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronDown,
  ChevronRight,
  FileOutput,
  ExternalLink,
} from 'lucide-react';
import {
  BLURB_FORMATS,
  computeCoverDimensions,
  COVER_TYPE_LABELS,
  PAPER_TYPE_SPECS,
  runPreflightChecks,
} from '../lib/blurbSpecs';
import { ExportResult, lusterClient } from '../client/lusterClient';
import { useBookStore } from '../store/bookStore';

interface PreflightModalProps {
  onClose: () => void;
}

export const PreflightModal: React.FC<PreflightModalProps> = ({ onClose }) => {
  const activeBook = useBookStore((s) => s.activeBook);
  const setActiveSpread = useBookStore((s) => s.setActiveSpread);
  const selectElement = useBookStore((s) => s.selectElement);
  const updateCoverOverride = useBookStore((s) => s.updateCoverOverride);

  const [overrideOpen, setOverrideOpen] = useState(
    Boolean(activeBook?.coverOverride.enabled)
  );
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);

  const issues = useMemo(
    () => (activeBook ? runPreflightChecks(activeBook) : []),
    [activeBook]
  );

  if (!activeBook) return null;

  const format = BLURB_FORMATS[activeBook.formatId];
  const coverDims = computeCoverDimensions(activeBook);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  const evenPageOk = !issues.some((i) => i.category === 'page-count');
  const dpiOk = !issues.some((i) => i.category === 'low-dpi');
  const emptyBoxOk = !issues.some((i) => i.category === 'empty-box');
  const safeMarginOk = !issues.some((i) => i.category === 'safe-margin');

  const handleJump = (spreadIndex?: number, pageId?: string, elementId?: string) => {
    if (typeof spreadIndex === 'number') {
      setActiveSpread(spreadIndex, pageId);
      if (pageId && elementId) {
        selectElement(pageId, elementId);
      }
      onClose();
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await lusterClient.exportBlurbPackage(activeBook);
      setExportResult(res);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="preflight-modal-title"
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 bg-stone-50 flex items-center justify-between">
          <div>
            <h2
              id="preflight-modal-title"
              className="font-display text-xl font-semibold text-stone-900"
            >
              Preflight &amp; Export Blurb PDFs
            </h2>
            <p className="text-xs text-stone-500 mt-0.5 font-mono-tabular">
              {format.label} · {COVER_TYPE_LABELS[activeBook.coverType].label} ·{' '}
              {PAPER_TYPE_SPECS[activeBook.paperType].label}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Preflight and Export"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-6 space-y-5">
          {/* 4-Item Summary Checklist */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              [
                { label: 'Even Pages', ok: evenPageOk, sub: `${activeBook.pages.length} pp` },
                { label: 'Print DPI', ok: dpiOk, sub: dpiOk ? 'All ≥200' : 'Low DPI found' },
                { label: 'Photo Boxes', ok: emptyBoxOk, sub: emptyBoxOk ? 'All filled' : 'Empty slots' },
                { label: 'Safe Margins', ok: safeMarginOk, sub: safeMarginOk ? 'All clear' : 'Near trim' },
              ] as const
            ).map((check) => (
              <div
                key={check.label}
                className={`p-3 rounded-xl border ${
                  check.ok
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-amber-50/70 border-amber-200'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-900">
                  {check.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  )}
                  <span>{check.label}</span>
                </div>
                <p className="text-[11px] text-stone-600 font-mono-tabular mt-1">{check.sub}</p>
              </div>
            ))}
          </div>

          {/* Detailed Issues List */}
          {issues.length === 0 ? (
            <div className="p-5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-emerald-950">
                  Everything looks print-ready!
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  No low-resolution photos, empty boxes, safe-margin conflicts, or page count errors were detected.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-stone-600">
                <span className="font-semibold text-stone-800">Preflight Findings</span>
                <span className="font-mono-tabular">
                  {errorCount} blocking · {warningCount} advisory
                </span>
              </div>
              <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
                {issues.map((issue) => (
                  <div
                    key={issue.id}
                    className="p-3.5 bg-white flex items-start justify-between gap-4"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {issue.severity === 'error' ? (
                        <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-stone-900">{issue.title}</p>
                        <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                          {issue.detail}
                        </p>
                      </div>
                    </div>

                    {typeof issue.spreadIndex === 'number' && (
                      <button
                        type="button"
                        onClick={() =>
                          handleJump(issue.spreadIndex, issue.pageId, issue.elementId)
                        }
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-amber-50 hover:border-amber-300 text-xs font-medium text-amber-900 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Jump to Page {issue.pageNumber}
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Optional Blurb Cover Calculator Override Accordion */}
          <div className="border border-stone-200 rounded-xl overflow-hidden">
            <button
              type="button"
              aria-expanded={overrideOpen}
              onClick={() => setOverrideOpen((v) => !v)}
              className="w-full px-4 py-3 bg-stone-50 hover:bg-stone-100/80 flex items-center justify-between text-left transition-colors cursor-pointer"
            >
              <div>
                <span className="text-xs font-semibold text-stone-900 block">
                  Blurb Cover Calculator Override (Optional)
                </span>
                <span className="text-[11px] text-stone-500 font-mono-tabular">
                  Current cover: {coverDims.totalWidthIn.toFixed(3)}" × {coverDims.heightIn.toFixed(3)}" · Spine {coverDims.spineWidthIn.toFixed(3)}"
                </span>
              </div>
              {overrideOpen ? (
                <ChevronDown className="w-4 h-4 text-stone-500" />
              ) : (
                <ChevronRight className="w-4 h-4 text-stone-500" />
              )}
            </button>

            {overrideOpen && (
              <div className="p-4 bg-white border-t border-stone-200 space-y-4">
                <label className="flex items-center justify-between text-xs text-stone-800 cursor-pointer">
                  <span className="font-medium">
                    Use custom dimensions from Blurb&apos;s online Cover Calculator
                  </span>
                  <input
                    type="checkbox"
                    checked={activeBook.coverOverride.enabled}
                    onChange={(e) =>
                      updateCoverOverride({
                        enabled: e.target.checked,
                        spineWidthIn: activeBook.coverOverride.spineWidthIn ?? coverDims.spineWidthIn,
                        totalCoverWidthIn: activeBook.coverOverride.totalCoverWidthIn ?? coverDims.totalWidthIn,
                        totalCoverHeightIn: activeBook.coverOverride.totalCoverHeightIn ?? coverDims.heightIn,
                        flapWidthIn: activeBook.coverOverride.flapWidthIn ?? coverDims.flapWidthIn,
                      })
                    }
                    className="w-4 h-4 accent-amber-700 cursor-pointer"
                  />
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="override-spine" className="block text-[11px] font-medium text-stone-600 mb-1">
                      Spine (in)
                    </label>
                    <input
                      id="override-spine"
                      type="number"
                      step="0.005"
                      disabled={!activeBook.coverOverride.enabled}
                      value={activeBook.coverOverride.spineWidthIn ?? coverDims.spineWidthIn}
                      onChange={(e) =>
                        updateCoverOverride({ spineWidthIn: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-stone-300 disabled:bg-stone-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="override-width" className="block text-[11px] font-medium text-stone-600 mb-1">
                      Total Width (in)
                    </label>
                    <input
                      id="override-width"
                      type="number"
                      step="0.01"
                      disabled={!activeBook.coverOverride.enabled}
                      value={activeBook.coverOverride.totalCoverWidthIn ?? coverDims.totalWidthIn}
                      onChange={(e) =>
                        updateCoverOverride({ totalCoverWidthIn: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-stone-300 disabled:bg-stone-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="override-height" className="block text-[11px] font-medium text-stone-600 mb-1">
                      Total Height (in)
                    </label>
                    <input
                      id="override-height"
                      type="number"
                      step="0.01"
                      disabled={!activeBook.coverOverride.enabled}
                      value={activeBook.coverOverride.totalCoverHeightIn ?? coverDims.heightIn}
                      onChange={(e) =>
                        updateCoverOverride({ totalCoverHeightIn: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-stone-300 disabled:bg-stone-100"
                    />
                  </div>
                  {coverDims.hasFlaps && (
                    <div>
                      <label htmlFor="override-flap" className="block text-[11px] font-medium text-stone-600 mb-1">
                        Flap Width (in)
                      </label>
                      <input
                        id="override-flap"
                        type="number"
                        step="0.05"
                        disabled={!activeBook.coverOverride.enabled}
                        value={activeBook.coverOverride.flapWidthIn ?? coverDims.flapWidthIn}
                        onChange={(e) =>
                          updateCoverOverride({ flapWidthIn: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-stone-300 disabled:bg-stone-100"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Export Confirmation Banner */}
          {exportResult && (
            <div
              role="status"
              className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                Blurb PDF Export Package Prepared
              </div>
              <p className="text-xs text-emerald-900 font-mono-tabular">
                Interior: {exportResult.interiorFilename} ({exportResult.interiorSpec})
              </p>
              <p className="text-xs text-emerald-900 font-mono-tabular">
                Cover: {exportResult.coverFilename} ({exportResult.coverSpec})
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-stone-600 hover:bg-stone-200/70 cursor-pointer"
          >
            Back to Studio
          </button>

          <button
            type="button"
            disabled={exporting || errorCount > 0}
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-45 text-white text-sm font-medium transition-colors shadow-xs cursor-pointer"
          >
            <FileOutput className="w-4 h-4" />
            {exporting ? 'Preparing PDFs…' : 'Export Interior & Cover PDFs'}
          </button>
        </div>
      </div>
    </div>
  );
};
