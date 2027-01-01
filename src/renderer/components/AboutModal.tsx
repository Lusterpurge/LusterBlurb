import React, { useEffect, useState } from 'react';
import {
  X,
  BookOpen,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
  Sparkles,
  Info,
  ShieldCheck,
  FolderOpen,
  Download,
  RotateCcw,
} from 'lucide-react';
import {
  APP_CODENAME,
  APP_NAME,
  APP_VERSION,
  COMPANY_NAME,
  formatDisplayVersion,
} from '@shared/version';
import {
  lusterClient,
  type RendererUpdateState,
  type StartupDiagnosticsReport,
  type UpdateCheckResult,
} from '../client/lusterClient';
import { useDevMode } from '../lib/devMode';

interface AboutModalProps {
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ onClose }) => {
  const [checking, setChecking] = useState(false);
  const [installingUiUpdate, setInstallingUiUpdate] = useState(false);
  const [uiUpdateError, setUiUpdateError] = useState<string | null>(null);
  const [rollingBack, setRollingBack] = useState(false);
  const [updateState, setUpdateState] = useState<RendererUpdateState | null>(null);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [showMacGuide, setShowMacGuide] = useState(false);
  const [devMode, setDevMode] = useDevMode();
  const [versionTapCount, setVersionTapCount] = useState(0);
  const [diagnostics, setDiagnostics] = useState<StartupDiagnosticsReport | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);

  useEffect(() => {
    if (!lusterClient.isDesktop()) return;
    let mounted = true;
    setDiagLoading(true);
    void lusterClient
      .getStartupDiagnostics(false)
      .then((rep) => {
        if (mounted) setDiagnostics(rep);
      })
      .finally(() => {
        if (mounted) setDiagLoading(false);
      });
    void lusterClient.getRendererUpdateState().then((st) => {
      if (mounted && st) setUpdateState(st);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleRefreshDiagnostics = async () => {
    setDiagLoading(true);
    try {
      const rep = await lusterClient.getStartupDiagnostics(true);
      setDiagnostics(rep);
    } finally {
      setDiagLoading(false);
    }
  };

  const handleVersionTap = () => {
    const next = versionTapCount + 1;
    if (next >= 5) {
      setDevMode(!devMode);
      setVersionTapCount(0);
    } else {
      setVersionTapCount(next);
    }
  };

  const handleCheckUpdates = async () => {
    setChecking(true);
    setUiUpdateError(null);
    try {
      const res = await lusterClient.checkForUpdates();
      setResult(res);
    } finally {
      setChecking(false);
    }
  };

  const handleInstallUiUpdate = async () => {
    const ru = result?.rendererUpdate;
    if (!ru?.available || !ru.manifestUrl || !ru.bundleUrl) return;
    setInstallingUiUpdate(true);
    setUiUpdateError(null);
    try {
      const res = await lusterClient.installRendererUpdate(ru.manifestUrl, ru.bundleUrl, true);
      if (!res.ok) {
        setUiUpdateError(res.error ?? 'Failed to install UI update.');
      }
    } finally {
      setInstallingUiUpdate(false);
    }
  };

  const handleRollbackUiUpdate = async () => {
    setRollingBack(true);
    try {
      const st = await lusterClient.rollbackRendererUpdate(true);
      if (st) setUpdateState(st);
    } finally {
      setRollingBack(false);
    }
  };

  const handleOpenRelease = () => {
    if (!result?.releaseUrl) return;
    void lusterClient.openExternalUrl(result.releaseUrl);
  };

  const displayedVersion = updateState?.activeVersion ?? APP_VERSION;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-booksmith-title"
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 bg-stone-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-700 text-stone-50 flex items-center justify-center shadow-xs">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="about-booksmith-title"
                className="font-display text-lg font-semibold text-stone-900 leading-tight"
              >
                {APP_NAME}
              </h2>
              <p className="text-xs text-stone-500">
                by {COMPANY_NAME} · Codename: {APP_CODENAME}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close About dialog"
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200">
              <span className="text-xs font-medium text-stone-600">Installed Version</span>
              <button
                type="button"
                onClick={handleVersionTap}
                className="text-xs font-mono-tabular font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 cursor-default select-none"
              >
                v{formatDisplayVersion(displayedVersion, devMode)}
              </button>
            </div>
            {updateState?.isHotUpdated && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
                <span>
                  UI updated in-app (shell v{formatDisplayVersion(updateState.shellVersion, devMode)})
                </span>
                <button
                  type="button"
                  disabled={rollingBack}
                  onClick={() => void handleRollbackUiUpdate()}
                  className="inline-flex items-center gap-1 font-medium text-emerald-800 hover:underline disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  {rollingBack ? 'Reverting…' : 'Revert to Built-in'}
                </button>
              </div>
            )}
          </div>

          {devMode && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border-2 border-dotted border-orange-500 bg-orange-50/90 text-xs text-orange-950">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-orange-500 text-white font-bold tracking-wider shrink-0">
                  DEV
                </span>
                <span className="truncate">
                  Developer Mode active <span className="text-orange-700/80">(Alt+Shift+D)</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDevMode(false)}
                className="px-2 py-1 rounded-md bg-white border border-orange-300 text-[11px] font-medium text-orange-900 hover:bg-orange-100 transition-colors cursor-pointer shrink-0"
              >
                Hide DEV UI
              </button>
            </div>
          )}

          <p className="text-xs text-stone-600 leading-relaxed">
            A calm, cross-platform desktop photo book studio inspired by Blurb&apos;s classic
            BookSmart workflow — built for archival PDF-to-Book printing on macOS and Windows.
          </p>

          {/* GitHub Release Update Checker */}
          <div className="pt-2 border-t border-stone-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-800">
                Updates (GitHub Releases)
              </span>
              <button
                type="button"
                onClick={() => setShowMacGuide((v) => !v)}
                className="text-[11px] font-medium text-amber-800 hover:underline cursor-pointer"
              >
                {showMacGuide ? 'Hide macOS Install Guide' : 'macOS First-Launch Help'}
              </button>
            </div>

            {showMacGuide && (
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-[11px] text-stone-700 space-y-1.5 leading-relaxed">
                <p className="font-semibold text-stone-900">Opening BookSmith on macOS</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Open the downloaded <code>.dmg</code> and drag <strong>BookSmith</strong> into <strong>Applications</strong>.</li>
                  <li>
                    Double-click <strong>BookSmith</strong> in Applications once and click <strong>Done</strong> on the Gatekeeper dialog.
                  </li>
                  <li>
                    Open <strong>System Settings → Privacy &amp; Security</strong>, scroll down to <strong>Security</strong>, and click <strong>Open Anyway</strong> next to BookSmith.
                  </li>
                  <li>
                    <em>If the Dock icon bounces endlessly:</em> enable <strong>System Settings → Privacy &amp; Security → App Management → Terminal</strong>, then run:<br />
                    <code className="break-all">sudo xattr -cr /Applications/BookSmith.app &amp;&amp; sudo codesign --force --deep --sign - /Applications/BookSmith.app &amp;&amp; open /Applications/BookSmith.app</code>
                  </li>
                  <li>
                    <em>Logs:</em> <code>~/Library/Application Support/BookSmith/logs/</code> and <code>~/Library/Logs/BookSmith/startup-trace.log</code>.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              disabled={checking || installingUiUpdate}
              onClick={() => void handleCheckUpdates()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'Checking GitHub Releases…' : 'Check for Updates'}
            </button>

            {result && (
              <div
                className={`p-3 rounded-xl border text-xs space-y-2 ${
                  result.status === 'update-available'
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : result.status === 'up-to-date'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : result.status === 'no-release-published'
                    ? 'bg-stone-50 border-stone-200 text-stone-700'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                <div className="flex items-start gap-2">
                  {result.status === 'update-available' ? (
                    <Sparkles className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  ) : result.status === 'up-to-date' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : result.status === 'no-release-published' ? (
                    <Info className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1 min-w-0">
                    <p className="font-medium">{result.message}</p>
                    {result.notes && (
                      <p className="text-[11px] opacity-85 whitespace-pre-line line-clamp-4">
                        {result.notes}
                      </p>
                    )}
                    {result.status === 'update-available' && result.rendererUpdate?.available && (
                      <p className="text-[11px] text-emerald-900 font-medium">
                        In-app UI update ready
                        {result.rendererUpdate.sizeBytes
                          ? ` (${Math.max(1, Math.round(result.rendererUpdate.sizeBytes / 1024))} KB)`
                          : ''}
                        {' · '}
                        {result.rendererUpdate.signed ? 'Ed25519 + SHA-256 verified' : 'SHA-256 verified'}
                        {' · '}No .dmg download or Gatekeeper prompt needed.
                      </p>
                    )}
                    {result.status === 'update-available' && !result.rendererUpdate?.available && (
                      <p className="text-[11px] opacity-80">
                        {result.rendererUpdate?.reason ||
                          'Download the full installer from GitHub Releases to update.'}
                      </p>
                    )}
                  </div>
                </div>

                {result.status === 'update-available' && result.rendererUpdate?.available && (
                  <button
                    type="button"
                    disabled={installingUiUpdate}
                    onClick={() => void handleInstallUiUpdate()}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Download className={`w-3.5 h-3.5 ${installingUiUpdate ? 'animate-pulse' : ''}`} />
                    {installingUiUpdate
                      ? 'Downloading & Verifying UI Update…'
                      : `Install UI Update v${result.rendererUpdate.version} & Reload`}
                  </button>
                )}

                {uiUpdateError && (
                  <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                    {uiUpdateError}
                  </p>
                )}

                {result.releaseUrl &&
                  (result.status === 'update-available' && !result.rendererUpdate?.available ? (
                    <button
                      type="button"
                      onClick={handleOpenRelease}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Full Installer v{result.latestVersion} on GitHub
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleOpenRelease}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
                    >
                      Open Releases Page on GitHub
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  ))}
              </div>
            )}
          </div>

          {/* Security, Permissions & Troubleshooting Log (Desktop) */}
          {lusterClient.isDesktop() && (
            <div className="pt-2 border-t border-stone-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
                  Security &amp; Permissions Log
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={diagLoading}
                    onClick={() => void handleRefreshDiagnostics()}
                    className="text-[11px] font-medium text-stone-600 hover:text-stone-900 disabled:opacity-50 cursor-pointer"
                  >
                    {diagLoading ? 'Checking…' : 'Re-check'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void lusterClient.openLogsFolder()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 hover:underline cursor-pointer"
                  >
                    <FolderOpen className="w-3 h-3" />
                    Open Logs Folder
                  </button>
                </div>
              </div>

              {diagnostics && (
                <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5 max-h-36 overflow-y-auto studio-scroll">
                  {diagnostics.checks.map((chk) => (
                    <div key={chk.id} className="text-[11px] leading-snug">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            chk.status === 'ok'
                              ? 'bg-emerald-500'
                              : chk.status === 'warn'
                              ? 'bg-amber-500'
                              : 'bg-red-600'
                          }`}
                        />
                        <span className="font-medium text-stone-800">{chk.label}</span>
                        <span className="text-stone-500 truncate">— {chk.detail}</span>
                      </div>
                      {chk.remediation && (
                        <p className="pl-3.5 text-[10px] text-amber-900 mt-0.5">
                          Fix: {chk.remediation}
                        </p>
                      )}
                    </div>
                  ))}
                  {diagnostics.logFilePath && (
                    <p className="pt-1 border-t border-stone-200/80 text-[10px] font-mono text-stone-500 truncate">
                      Saved to: {diagnostics.logFilePath}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-stone-50 border-t border-stone-200 flex items-center justify-between text-[11px] text-stone-500">
          <span>github.com/Lusterpurge/LusterBlurb</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 font-medium cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
