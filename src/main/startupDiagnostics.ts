import fs from 'node:fs/promises';
import { constants as fsConstants, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { APP_NAME, APP_VERSION } from '../shared/version';

const execFileAsync = promisify(execFile);

export type DiagnosticCheckStatus = 'ok' | 'warn' | 'error';

export interface DiagnosticCheckItem {
  id: string;
  label: string;
  status: DiagnosticCheckStatus;
  detail: string;
  remediation?: string;
}

export interface StartupDiagnosticsReport {
  timestampIso: string;
  appVersion: string;
  platform: string;
  arch: string;
  osRelease: string;
  electronVersion: string;
  nodeVersion: string;
  isPackaged: boolean;
  appPath: string;
  booksDir: string;
  userDataDir: string;
  logsDir: string;
  logFilePath: string | null;
  overallStatus: DiagnosticCheckStatus;
  checks: DiagnosticCheckItem[];
}

export interface StartupDiagnosticsInput {
  isPackaged: boolean;
  appPath: string;
  execPath: string;
  booksDir: string;
  userDataDir: string;
  traceLogPath?: string;
}

function getMacAppBundlePath(execPath: string): string | null {
  const marker = '.app/';
  const idx = execPath.indexOf(marker);
  if (idx < 0) return null;
  return execPath.slice(0, idx + 4);
}

async function runCommandQuiet(
  cmd: string,
  args: string[],
  timeoutMs = 3000
): Promise<{ ok: boolean; stdout: string; stderr: string; code?: number | string }> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, { timeout: timeoutMs });
    return { ok: true, stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; code?: number | string; message?: string };
    return {
      ok: false,
      stdout: (e.stdout ?? '').toString().trim(),
      stderr: (e.stderr ?? e.message ?? '').toString().trim(),
      code: e.code,
    };
  }
}

export async function runStartupDiagnostics(
  input: StartupDiagnosticsInput
): Promise<StartupDiagnosticsReport> {
  const logsDir = path.join(input.userDataDir, 'logs');
  const checks: DiagnosticCheckItem[] = [];

  // 1. User Data & Logs Directory read/write check
  try {
    await fs.mkdir(logsDir, { recursive: true });
    await fs.access(logsDir, fsConstants.R_OK | fsConstants.W_OK);
    checks.push({
      id: 'userdata-access',
      label: 'App Data & Logs Folder',
      status: 'ok',
      detail: `Read/write OK (${logsDir})`,
    });
  } catch (err) {
    checks.push({
      id: 'userdata-access',
      label: 'App Data & Logs Folder',
      status: 'error',
      detail: `Cannot write to ${logsDir}: ${err instanceof Error ? err.message : String(err)}`,
    });
  }

  // 2. Documents / PhotoBooks Folder access check (catches macOS TCC Documents permission blocks)
  try {
    await fs.mkdir(input.booksDir, { recursive: true });
    await fs.access(input.booksDir, fsConstants.R_OK | fsConstants.W_OK);
    const entries = await fs.readdir(input.booksDir);
    checks.push({
      id: 'documents-access',
      label: 'PhotoBooks Folder Permission',
      status: 'ok',
      detail: `Read/write OK (${entries.length} item${entries.length === 1 ? '' : 's'} in ${input.booksDir})`,
    });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    checks.push({
      id: 'documents-access',
      label: 'PhotoBooks Folder Permission',
      status: 'error',
      detail: `Access denied or failed (${code ?? 'ERR'}): ${err instanceof Error ? err.message : String(err)}`,
      remediation:
        process.platform === 'darwin'
          ? 'Open System Settings → Privacy & Security → Files & Folders → enable Documents Folder for BookSmith.'
          : 'Ensure your user account has read/write permission to Documents\\PhotoBooks.',
    });
  }

  // 3. Packaged photo worker availability check
  const workerCandidate = path.join(__dirname, 'photoWorker.js');
  const unpackedWorker = workerCandidate.includes('app.asar')
    ? workerCandidate.replace('app.asar', 'app.asar.unpacked')
    : workerCandidate;
  if (existsSync(unpackedWorker) || existsSync(workerCandidate)) {
    checks.push({
      id: 'photo-worker',
      label: 'Photo Import Worker',
      status: 'ok',
      detail: `Available (${existsSync(unpackedWorker) ? unpackedWorker : workerCandidate})`,
    });
  } else {
    checks.push({
      id: 'photo-worker',
      label: 'Photo Import Worker',
      status: 'warn',
      detail: `Compiled worker not found at ${unpackedWorker} (will use in-process fallback)`,
    });
  }

  // 4. macOS Security Checks (Quarantine, Provenance, Signature & Gatekeeper)
  if (process.platform === 'darwin' && input.isPackaged) {
    const appBundle = getMacAppBundlePath(input.execPath);
    if (appBundle) {
      const qRes = await runCommandQuiet('xattr', ['-p', 'com.apple.quarantine', appBundle]);
      if (qRes.ok && qRes.stdout.length > 0) {
        const hexFlags = qRes.stdout.split(';')[0] ?? '';
        const flagVal = Number.parseInt(hexFlags, 16);
        // Bit 0x0040 indicates the user previously approved launching this quarantined app
        const userApproved = Number.isFinite(flagVal) && (flagVal & 0x0040) !== 0;
        checks.push({
          id: 'mac-quarantine',
          label: 'macOS Quarantine Flag',
          status: 'warn',
          detail: `com.apple.quarantine is set (${qRes.stdout}; ${userApproved ? 'user-approved bit 0x0040 set' : 'not yet approved — Gatekeeper may block or hang launch'})`,
          remediation:
            `Enable System Settings → Privacy & Security → App Management → Terminal, then run:\n` +
            `       sudo xattr -cr "${appBundle}" && sudo codesign --force --deep --sign - "${appBundle}"`,
        });
      } else {
        checks.push({
          id: 'mac-quarantine',
          label: 'macOS Quarantine Flag',
          status: 'ok',
          detail: 'No com.apple.quarantine flag present',
        });
      }

      const provRes = await runCommandQuiet('xattr', ['-p', 'com.apple.provenance', appBundle]);
      if (provRes.ok && provRes.stdout.length > 0) {
        checks.push({
          id: 'mac-provenance',
          label: 'macOS Provenance Metadata',
          status: 'ok',
          detail: `com.apple.provenance is present (informational — normal for browser downloads)`,
        });
      }

      const csInfo = await runCommandQuiet('codesign', ['-dv', '--verbose=2', appBundle], 5000);
      const csInfoText = [csInfo.stdout, csInfo.stderr].filter(Boolean).join('\n');
      const cdHashMatch = csInfoText.match(/CDHash=([^\s]+)/);
      const sigFlagsMatch = csInfoText.match(/CodeDirectory[^\n]*flags=([^\s]+)/);
      const teamMatch = csInfoText.match(/TeamIdentifier=([^\n]+)/);
      const sigMeta = [
        cdHashMatch ? `CDHash=${cdHashMatch[1]}` : null,
        sigFlagsMatch ? `flags=${sigFlagsMatch[1]}` : null,
        teamMatch ? `TeamID=${teamMatch[1].trim()}` : null,
      ]
        .filter(Boolean)
        .join(', ');

      // --deep verification inspects all nested frameworks/helpers and can exceed 3s on cold disks
      const csRes = await runCommandQuiet(
        'codesign',
        ['--verify', '--deep', '--strict', appBundle],
        8000
      );
      if (csRes.ok) {
        checks.push({
          id: 'mac-codesign',
          label: 'macOS Code Signature',
          status: 'ok',
          detail: `Valid on disk${sigMeta ? ` (${sigMeta})` : ''}`,
        });
      } else {
        checks.push({
          id: 'mac-codesign',
          label: 'macOS Code Signature',
          status: 'warn',
          detail: `Signature verification warning: ${csRes.stderr || 'failed'}${sigMeta ? ` (${sigMeta})` : ''}`,
          remediation: `Run in Terminal: sudo codesign --force --deep --sign - "${appBundle}"`,
        });
      }

      const spctlRes = await runCommandQuiet(
        'spctl',
        ['--assess', '-vv', '-t', 'exec', appBundle],
        5000
      );
      const spctlText = [spctlRes.stdout, spctlRes.stderr].filter(Boolean).join(' ').trim();
      checks.push({
        id: 'mac-gatekeeper',
        label: 'macOS Gatekeeper Assessment',
        status: spctlRes.ok ? 'ok' : 'warn',
        detail: spctlText || (spctlRes.ok ? 'accepted' : 'rejected (expected for ad-hoc builds)'),
        ...(spctlRes.ok
          ? {}
          : {
              remediation:
                'Ad-hoc builds are not notarized. If the Dock icon bounces endlessly, run scripts/mac-install.sh or copy to a fresh path, clear xattr, and ad-hoc re-sign.',
            }),
      });
    }
  }

  const overallStatus: DiagnosticCheckStatus = checks.some((c) => c.status === 'error')
    ? 'error'
    : checks.some((c) => c.status === 'warn')
      ? 'warn'
      : 'ok';

  const timestampIso = new Date().toISOString();
  const report: StartupDiagnosticsReport = {
    timestampIso,
    appVersion: APP_VERSION,
    platform: process.platform,
    arch: process.arch,
    osRelease: os.release(),
    electronVersion: process.versions.electron ?? 'n/a',
    nodeVersion: process.versions.node,
    isPackaged: input.isPackaged,
    appPath: input.appPath,
    booksDir: input.booksDir,
    userDataDir: input.userDataDir,
    logsDir,
    logFilePath: null,
    overallStatus,
    checks,
  };

  // Persist a human-readable startup diagnostics log for troubleshooting
  try {
    await fs.mkdir(logsDir, { recursive: true });
    const logPath = path.join(logsDir, 'startup-diagnostics.log');
    const tracePath = input.traceLogPath ?? null;
    const lines = [
      `============================================================`,
      `${APP_NAME} v${APP_VERSION} — Startup Security & Permissions Log`,
      `Timestamp: ${timestampIso}`,
      `Platform:  ${report.platform} ${report.arch} (OS ${report.osRelease})`,
      `Runtime:   Electron ${report.electronVersion} / Node ${report.nodeVersion} (${report.isPackaged ? 'packaged' : 'dev'})`,
      `AppPath:   ${report.appPath}`,
      `BooksDir:  ${report.booksDir}`,
      ...(tracePath ? [`TraceLog:  ${tracePath}`] : []),
      `Status:    ${overallStatus.toUpperCase()}`,
      `------------------------------------------------------------`,
      ...checks.map(
        (c) =>
          `[${c.status.toUpperCase()}] ${c.label}: ${c.detail}${c.remediation ? `\n       Fix: ${c.remediation}` : ''}`
      ),
      ``,
    ];
    await fs.writeFile(logPath, lines.join('\n'), 'utf-8');
    report.logFilePath = logPath;
  } catch {
    // Non-fatal if logs folder itself cannot be written
  }

  return report;
}
