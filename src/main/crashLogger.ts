import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { APP_NAME, APP_VERSION } from '../shared/version';

export class CrashLogger {
  private readonly logsDir: string;

  constructor(userDataDir: string) {
    this.logsDir = path.join(userDataDir, 'logs');
  }

  writeLog(category: string, err: unknown, extra?: Record<string, unknown>): string | null {
    try {
      fs.mkdirSync(this.logsDir, { recursive: true });
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp =
        `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_` +
        `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;

      const logPath = path.join(this.logsDir, `${category}-${stamp}.log`);
      const mem = process.memoryUsage();
      const lines = [
        `${APP_NAME} v${APP_VERSION} — Diagnostic Report`,
        `Timestamp: ${now.toISOString()}`,
        `Category:  ${category}`,
        `Platform:  ${process.platform} ${process.arch} (${os.release()})`,
        `Memory:    RSS=${Math.round(mem.rss / 1048576)}MB HeapUsed=${Math.round(mem.heapUsed / 1048576)}MB`,
        extra ? `Context:   ${JSON.stringify(extra)}` : '',
        '--- Error ---',
        err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ''}` : String(err),
      ].filter(Boolean);

      fs.writeFileSync(logPath, lines.join('\n') + '\n', 'utf-8');
      this.pruneOldLogs();
      return logPath;
    } catch {
      return null;
    }
  }

  private pruneOldLogs(): void {
    try {
      const files = fs
        .readdirSync(this.logsDir)
        .filter((f) => f.endsWith('.log'))
        .sort()
        .reverse();
      for (const old of files.slice(25)) {
        fs.unlinkSync(path.join(this.logsDir, old));
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}
