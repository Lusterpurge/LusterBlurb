import { APP_VERSION, IPC_API_VERSION } from '../shared/version';

export const GITHUB_REPO_OWNER = 'Lusterpurge';
export const GITHUB_REPO_NAME = 'LusterBlurb';
export const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`;
const GITHUB_LATEST_API_URL = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;

export type UpdateCheckStatus =
  | 'up-to-date'
  | 'update-available'
  | 'no-release-published'
  | 'offline-or-error';

export interface RendererUpdateAvailability {
  available: boolean;
  version: string;
  sizeBytes?: number;
  signed: boolean;
  manifestUrl?: string;
  bundleUrl?: string;
  reason?: string;
}

export interface UpdateCheckResult {
  status: UpdateCheckStatus;
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  notes?: string;
  message: string;
  checkedAtIso: string;
  rendererUpdate?: RendererUpdateAvailability;
}

interface ParsedVersion {
  major: number;
  minor: number;
  patch: number;
  suffix: string;
}

function parseVersion(raw: string): ParsedVersion | null {
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)(?:\.(\d+))?(?:[-.]?([a-zA-Z]+))?/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: match[3] ? Number(match[3]) : 0,
    suffix: (match[4] ?? '').toLowerCase(),
  };
}

/**
 * Returns > 0 if `remote` is newer than `local`, 0 if equal, < 0 if older.
 * Treats a public release (e.g. `0.5.5`) as newer than a suffixed build (`0.5.5a`),
 * and orders suffixed builds alphabetically (`0.5.5b` > `0.5.5a`).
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
  if (local.suffix && !remote.suffix) return 1;
  if (!local.suffix && remote.suffix) return -1;
  if (local.suffix !== remote.suffix) {
    return remote.suffix > local.suffix ? 1 : -1;
  }
  return 0;
}

export async function checkGitHubReleaseUpdate(
  currentVersion = APP_VERSION,
  options?: {
    shellVersion?: string;
    ipcApiVersion?: number;
    builtInDistDir?: string;
  }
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
      assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
    };

    const latestVersion = (payload.tag_name || payload.name || currentVersion).replace(/^v/i, '');
    const releaseUrl = payload.html_url || GITHUB_RELEASES_URL;
    const isNewer = compareVersions(currentVersion, latestVersion) > 0;

    let rendererUpdate: RendererUpdateAvailability | undefined;
    if (isNewer) {
      const assets = payload.assets ?? [];
      const manifestAsset = assets.find((a) => a.name === 'renderer-update.json');
      const bundleAsset = assets.find((a) => a.name === 'renderer-bundle.json.gz');

      if (!manifestAsset?.browser_download_url || !bundleAsset?.browser_download_url) {
        rendererUpdate = {
          available: false,
          version: latestVersion,
          signed: false,
          reason:
            'This release does not include an in-app UI update bundle. Please download the full installer.',
        };
      } else {
        try {
          const {
            fetchRendererUpdateManifest,
            checkRendererUpdateCompatibility,
            verifyManifestSignature,
          } = await import('./rendererUpdater');
          const manifest = await fetchRendererUpdateManifest(manifestAsset.browser_download_url);
          const sigCheck = verifyManifestSignature(manifest);
          if (!sigCheck.ok) {
            rendererUpdate = {
              available: false,
              version: latestVersion,
              signed: false,
              reason: sigCheck.error,
            };
          } else {
            const compat = await checkRendererUpdateCompatibility(
              manifest,
              options?.shellVersion ?? APP_VERSION,
              options?.ipcApiVersion ?? IPC_API_VERSION,
              options?.builtInDistDir
            );
            rendererUpdate = compat.compatible
              ? {
                  available: true,
                  version: manifest.version,
                  sizeBytes: manifest.bundleSizeBytes,
                  signed: sigCheck.signed,
                  manifestUrl: manifestAsset.browser_download_url,
                  bundleUrl: bundleAsset.browser_download_url,
                }
              : {
                  available: false,
                  version: latestVersion,
                  signed: sigCheck.signed,
                  reason: compat.reason,
                };
          }
        } catch (err) {
          rendererUpdate = {
            available: false,
            version: latestVersion,
            signed: false,
            reason:
              err instanceof Error
                ? `Could not verify in-app update bundle: ${err.message}`
                : 'Could not verify in-app update bundle.',
          };
        }
      }
    }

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
      ...(rendererUpdate ? { rendererUpdate } : {}),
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
