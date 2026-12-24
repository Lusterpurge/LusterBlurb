export const APP_NAME = 'BookSmith';
export const APP_CODENAME = 'LusterBlurb';
export const COMPANY_NAME = 'LusterSoft';
export const APP_VERSION = '0.4.8u';
export const SCHEMA_VERSION = 1;

/**
 * Formats an application version string for user-facing display.
 * - Normal mode (`devMode === false`): hides any trailing letter suffix (e.g. `0.4.0a` -> `0.4.0`).
 * - Developer mode (`devMode === true`): shows the full version including the letter suffix (`0.4.0a`).
 */
export function formatDisplayVersion(version: string, devMode: boolean): string {
  const cleaned = version.trim().replace(/^v/i, '');
  if (devMode) return cleaned;
  return cleaned.replace(/[a-zA-Z]+$/, '');
}
