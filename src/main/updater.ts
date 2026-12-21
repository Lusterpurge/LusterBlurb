import { APP_VERSION } from '../shared/version';

export const GITHUB_REPO_OWNER = 'Lusterpurge';
export const GITHUB_REPO_NAME = 'LusterBlurb';
export const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`;
const GITHUB_LATEST_API_URL = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;

export type UpdateCheckStatus =
  | 'up-to-date'
  | 'update-available'
  | 'no-release-published'
  | 'offline-or-error';

export interface UpdateCheckResult {
  status: UpdateCheckStatus;
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  notes?: string;
  message: string;
  checkedAtIso: string;
}

interface ParsedVersion {
  major: number;
  minor: number;
  patch: number;
  hasSuffix: boolean;
}

function parseVersion(raw: string): ParsedVersion | null {
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)(?:\.(\d+))?(?:[-.]?([a-zA-Z]+))?/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: match[3] ? Number(match[3]) : 0,
    hasSuffix: Boolean(match[4]),
  };
}

/**
 * Returns > 0 if `remote` is newer than `local`, 0 if equal, < 0 if older.
 * Treats a public release (e.g. `0.2` / `0.2.0`) as newer than an internal build
 * of the same major.minor.patch (e.g. `0.2.0a`).
 */
export function compareVersions(localRaw: string, remoteRaw: string): number {
  const local = parseVersion(localRaw);
  const remote = parseVersion(remoteRaw);
  if (!local || !remote) {
    return remoteRaw.localeCompare(localRaw);
  }
  if (remote.major !== local.major) return remote.major - local.major;
  if (remote.minor !== local.minor) return remote.minor - local.minor;
  if (remote.patch !== local.patch) return remote.patch - local.patch;
  if (local.hasSuffix && !remote.hasSuffix) return 1;
  if (!local.hasSuffix && remote.hasSuffix) return -1;
  return 0;
}

export async function checkGitHubReleaseUpdate(
  currentVersion = APP_VERSION
): Promise<UpdateCheckResult> {
  const checkedAtIso = new Date().toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch(GITHUB_LATEST_API_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `BookSmith/${currentVersion}`,
      },
      signal: controller.signal,
    });

    if (response.status === 404) {
      return {
        status: 'no-release-published',
        hasUpdate: false,
        currentVersion,
        latestVersion: currentVersion,
        releaseUrl: GITHUB_RELEASES_URL,
        message:
          'No published GitHub release was found yet. Updates will appear here once a release is published.',
        checkedAtIso,
      };
    }

    if (!response.ok) {
      return {
        status: 'offline-or-error',
        hasUpdate: false,
        currentVersion,
        latestVersion: currentVersion,
        releaseUrl: GITHUB_RELEASES_URL,
        message: `GitHub returned HTTP ${response.status} while checking for updates.`,
        checkedAtIso,
      };
    }

    const payload = (await response.json()) as {
      tag_name?: string;
      name?: string;
      html_url?: string;
      body?: string;
    };

    const latestVersion = (payload.tag_name || payload.name || currentVersion).replace(/^v/i, '');
    const releaseUrl = payload.html_url || GITHUB_RELEASES_URL;
    const isNewer = compareVersions(currentVersion, latestVersion) > 0;

    return {
      status: isNewer ? 'update-available' : 'up-to-date',
      hasUpdate: isNewer,
      currentVersion,
      latestVersion,
      releaseUrl,
      notes: payload.body ? payload.body.slice(0, 600) : undefined,
      message: isNewer
        ? `BookSmith ${latestVersion} is available on GitHub.`
        : `You're running the latest available version (${currentVersion}).`,
      checkedAtIso,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      status: 'offline-or-error',
      hasUpdate: false,
      currentVersion,
      latestVersion: currentVersion,
      releaseUrl: GITHUB_RELEASES_URL,
      message: isAbort
        ? 'Update check timed out. Please check your internet connection.'
        : 'Could not reach GitHub Releases. You may be offline.',
      checkedAtIso,
    };
  } finally {
    clearTimeout(timer);
  }
}
