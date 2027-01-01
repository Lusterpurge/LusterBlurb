import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APP_NAME, APP_VERSION } from '../shared/version';

const MAX_TRACE_BYTES = 256 * 1024;

/**
 * Standard OS-level log path computed without Electron APIs so we can record
 * startup milestones before app.whenReady() or heavy native module imports.
 */
export function getStartupTracePath(): string {
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Logs', APP_NAME, 'startup-trace.log');
  }
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localAppData, APP_NAME, 'logs', 'startup-trace.log');
  }
  return path.join(os.homedir(), '.local', 'state', APP_NAME.toLowerCase(), 'startup-trace.log');
}

/**
 * Synchronously appends a lightweight startup breadcrumb.
 * Never throws so diagnostics can never block or crash app launch.
 */
export function appendStartupTrace(stage: string, detail?: string): void {
  try {
    const tracePath = getStartupTracePath();
    fs.mkdirSync(path.dirname(tracePath), { recursive: true });
    try {
      const stat = fs.statSync(tracePath);
      if (stat.size > MAX_TRACE_BYTES) {
        const tail = fs.readFileSync(tracePath, 'utf-8').slice(-MAX_TRACE_BYTES / 2);
        fs.writeFileSync(tracePath, tail, 'utf-8');
      }
    } catch {
      // File does not exist yet
    }
    const suffix = detail ? ` | ${detail}` : '';
    const line = `${new Date().toISOString()} [pid:${process.pid}] [v${APP_VERSION}] ${stage}${suffix}\n`;
    fs.appendFileSync(tracePath, line, 'utf-8');
  } catch {
    // Non-fatal
  }
}
