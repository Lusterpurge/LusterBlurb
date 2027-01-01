import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { compareVersions } from './updater';

export const RENDERER_MANIFEST_ASSET = 'renderer-update.json';
export const RENDERER_BUNDLE_ASSET = 'renderer-bundle.json.gz';

/**
 * Optional Ed25519 SPKI public key (PEM format) for authenticating renderer-update manifests.
 * - When non-empty: manifests MUST carry a valid Ed25519 signature matching this key.
 * - When empty: updates still require HTTPS from GitHub release hosts, exact SHA-256 verification,
 *   safe relative paths, gzip size caps, and IPC/shell compatibility checks.
 * Generate a pair anytime with: `node scripts/generate-update-keypair.mjs`
 */
export const RENDERER_UPDATE_PUBLIC_KEY_PEM = '';

const MAX_MANIFEST_BYTES = 64 * 1024;
const MAX_BUNDLE_BYTES = 16 * 1024 * 1024;
const MAX_GUNZIP_BYTES = 24 * 1024 * 1024;
const MAX_EXTRACTED_FILE_BYTES = 12 * 1024 * 1024;
const MAX_BUNDLE_FILES = 150;
const DOWNLOAD_TIMEOUT_MS = 25_000;
const MAX_REDIRECTS = 5;
const MAX_BOOT_ATTEMPTS = 2;

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);

const ALLOWED_FILE_EXTENSIONS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.svg',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.ico',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.json',
]);

export interface ReusedAssetEntry {
  path: string;
  sha256: string;
  sizeBytes: number;
}

export interface RendererUpdateManifest {
  format: 1;
  appName: string;
  version: string;
  shellVersion: string;
  minShellVersion: string;
  ipcApiVersion: number;
  bundleFile: string;
  bundleSha256: string;
  bundleSizeBytes: number;
  reuseAssets: ReusedAssetEntry[];
  createdAtIso: string;
  signature?: string;
}

export interface RendererBundlePayload {
  format: 1;
  files: Record<string, string>;
}

export interface ActiveRendererUpdateRecord {
  version: string;
  previousVersion: string | null;
  ipcApiVersion: number;
  minShellVersion: string;
  installedAtIso: string;
  bundleSha256: string;
  signed: boolean;
  bootPending: boolean;
  bootAttempts: number;
}

export interface ResolvedRendererEntry {
  entryHtmlPath: string;
  activeVersion: string;
  shellVersion: string;
  isHotUpdated: boolean;
  bootPending: boolean;
  signed: boolean;
  rolledBackFrom?: string;
  clearedReason?: string;
}

export interface RendererUpdateState {
  shellVersion: string;
  activeVersion: string;
  isHotUpdated: boolean;
  signed: boolean;
  ipcApiVersion: number;
  signatureVerificationEnabled: boolean;
  installedAtIso: string | null;
}

export interface RendererUpdateCompatibility {
  compatible: boolean;
  reason?: string;
}

export interface InstallRendererUpdateResult {
  ok: boolean;
  version?: string;
  signed?: boolean;
  error?: string;
  requiresFullInstaller?: boolean;
}

export function getUpdatesRootDir(userDataDir: string): string {
  return path.join(userDataDir, 'updates');
}

export function getActiveStatePath(userDataDir: string): string {
  return path.join(getUpdatesRootDir(userDataDir), 'active-update.json');
}

export function getVersionDir(userDataDir: string, version: string): string {
  const safe = version.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!safe || safe === '.' || safe === '..') {
    throw new Error(`Invalid update version name: ${version}`);
  }
  return path.join(getUpdatesRootDir(userDataDir), 'versions', safe);
}

export function sha256Hex(input: Buffer | string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function canonicalizeManifestPayload(manifest: RendererUpdateManifest): string {
  const { signature: _ignored, ...unsigned } = manifest;
  const sortedReuse = [...(unsigned.reuseAssets ?? [])]
    .map((a) => ({ path: a.path, sha256: a.sha256, sizeBytes: a.sizeBytes }))
    .sort((a, b) => a.path.localeCompare(b.path));
  return JSON.stringify({
    format: unsigned.format,
    appName: unsigned.appName,
    version: unsigned.version,
    shellVersion: unsigned.shellVersion,
    minShellVersion: unsigned.minShellVersion,
    ipcApiVersion: unsigned.ipcApiVersion,
    bundleFile: unsigned.bundleFile,
    bundleSha256: unsigned.bundleSha256,
    bundleSizeBytes: unsigned.bundleSizeBytes,
    reuseAssets: sortedReuse,
    createdAtIso: unsigned.createdAtIso,
  });
}

export function verifyManifestSignature(
  manifest: RendererUpdateManifest,
  publicKeyPem: string = RENDERER_UPDATE_PUBLIC_KEY_PEM
): { ok: boolean; signed: boolean; error?: string } {
  const key = publicKeyPem.trim();
  if (!key) {
    return { ok: true, signed: false };
  }
  if (!manifest.signature || typeof manifest.signature !== 'string') {
    return { ok: false, signed: false, error: 'Update manifest is missing required Ed25519 signature.' };
  }
  try {
    const payload = Buffer.from(canonicalizeManifestPayload(manifest), 'utf-8');
    const sig = Buffer.from(manifest.signature, 'base64');
    const verified = crypto.verify(null, payload, key, sig);
    if (!verified) {
      return { ok: false, signed: false, error: 'Update manifest signature verification failed.' };
    }
    return { ok: true, signed: true };
  } catch (err) {
    return {
      ok: false,
      signed: false,
      error: `Invalid manifest signature: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export function isAllowedDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && ALLOWED_DOWNLOAD_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function validateSafeRelativePath(relPath: string): string {
  if (!relPath || typeof relPath !== 'string') {
    throw new Error('Empty path in update bundle');
  }
  if (/[\x00-\x1F\x7F]/.test(relPath) || relPath.includes('\\') || relPath.startsWith('/')) {
    throw new Error(`Unsafe path in update bundle: ${relPath}`);
  }
  if (/^[a-zA-Z]:/.test(relPath)) {
    throw new Error(`Drive-prefixed path rejected: ${relPath}`);
  }
  const segments = relPath.split('/');
  if (segments.some((s) => !s || s === '.' || s === '..')) {
    throw new Error(`Path traversal segment rejected: ${relPath}`);
  }
  const ext = path.posix.extname(relPath).toLowerCase();
  if (!ALLOWED_FILE_EXTENSIONS.has(ext)) {
    throw new Error(`Disallowed file extension in update bundle: ${relPath}`);
  }
  return segments.join('/');
}

export function validateManifestShape(raw: unknown): RendererUpdateManifest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Update manifest is not a JSON object.');
  }
  const m = raw as Partial<RendererUpdateManifest>;
  if (m.format !== 1) {
    throw new Error(`Unsupported renderer update manifest format: ${String(m.format)}`);
  }
  if (typeof m.appName !== 'string' || m.appName !== 'BookSmith') {
    throw new Error(`Unexpected appName in manifest: ${String(m.appName)}`);
  }
  if (typeof m.version !== 'string' || !m.version.trim()) {
    throw new Error('Missing version in update manifest.');
  }
  if (typeof m.minShellVersion !== 'string' || !m.minShellVersion.trim()) {
    throw new Error('Missing minShellVersion in update manifest.');
  }
  if (typeof m.ipcApiVersion !== 'number' || !Number.isInteger(m.ipcApiVersion)) {
    throw new Error('Invalid ipcApiVersion in update manifest.');
  }
  if (m.bundleFile !== RENDERER_BUNDLE_ASSET) {
    throw new Error(`Unexpected bundleFile in manifest: ${String(m.bundleFile)}`);
  }
  if (typeof m.bundleSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(m.bundleSha256)) {
    throw new Error('Invalid bundleSha256 in update manifest.');
  }
  if (
    typeof m.bundleSizeBytes !== 'number' ||
    !Number.isFinite(m.bundleSizeBytes) ||
    m.bundleSizeBytes <= 0 ||
    m.bundleSizeBytes > MAX_BUNDLE_BYTES
  ) {
    throw new Error(`Bundle size out of bounds: ${String(m.bundleSizeBytes)}`);
  }
  const reuseAssets = Array.isArray(m.reuseAssets) ? m.reuseAssets : [];
  for (const entry of reuseAssets) {
    if (!entry || typeof entry !== 'object') {
      throw new Error('Invalid reuseAssets entry.');
    }
    validateSafeRelativePath(entry.path);
    if (typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(entry.sha256)) {
      throw new Error(`Invalid sha256 for reused asset: ${entry.path}`);
    }
    if (typeof entry.sizeBytes !== 'number' || entry.sizeBytes < 0) {
      throw new Error(`Invalid sizeBytes for reused asset: ${entry.path}`);
    }
  }
  return {
    format: 1,
    appName: m.appName,
    version: m.version.trim(),
    shellVersion: typeof m.shellVersion === 'string' ? m.shellVersion.trim() : m.version.trim(),
    minShellVersion: m.minShellVersion.trim(),
    ipcApiVersion: m.ipcApiVersion,
    bundleFile: m.bundleFile,
    bundleSha256: m.bundleSha256.toLowerCase(),
    bundleSizeBytes: m.bundleSizeBytes,
    reuseAssets,
    createdAtIso: typeof m.createdAtIso === 'string' ? m.createdAtIso : new Date().toISOString(),
    ...(typeof m.signature === 'string' ? { signature: m.signature } : {}),
  };
}

function getUnpackedDistFallback(builtInDistDir: string): string | null {
  if (builtInDistDir.includes('app.asar') && !builtInDistDir.includes('app.asar.unpacked')) {
    return builtInDistDir.replace('app.asar', 'app.asar.unpacked');
  }
  return null;
}

async function readBundledAssetBuffer(
  builtInDistDir: string,
  safeRelPath: string
): Promise<Buffer | null> {
  const candidates = [path.join(builtInDistDir, ...safeRelPath.split('/'))];
  const unpacked = getUnpackedDistFallback(builtInDistDir);
  if (unpacked) {
    candidates.push(path.join(unpacked, ...safeRelPath.split('/')));
  }
  for (const candidate of candidates) {
    try {
      return await fs.readFile(candidate);
    } catch {
      // Try next candidate
    }
  }
  return null;
}

export async function checkRendererUpdateCompatibility(
  manifest: RendererUpdateManifest,
  shellVersion: string,
  ipcApiVersion: number,
  builtInDistDir?: string
): Promise<RendererUpdateCompatibility> {
  if (manifest.ipcApiVersion !== ipcApiVersion) {
    return {
      compatible: false,
      reason: `This update includes desktop backend changes (IPC v${manifest.ipcApiVersion} vs installed v${ipcApiVersion}) and requires the full installer.`,
    };
  }
  // compareVersions(local, remote) > 0 means remote (minShellVersion) is newer than local (shellVersion)
  if (compareVersions(shellVersion, manifest.minShellVersion) > 0) {
    return {
      compatible: false,
      reason: `This update requires BookSmith v${manifest.minShellVersion} or newer installed first.`,
    };
  }
  if (builtInDistDir) {
    for (const asset of manifest.reuseAssets) {
      const safeRel = validateSafeRelativePath(asset.path);
      const buf = await readBundledAssetBuffer(builtInDistDir, safeRel);
      if (!buf) {
        return {
          compatible: false,
          reason: `This update requires bundled media asset "${safeRel}" that is missing from your installed version. Please download the full installer.`,
        };
      }
      if (sha256Hex(buf) !== asset.sha256.toLowerCase()) {
        return {
          compatible: false,
          reason: `Bundled media asset "${safeRel}" changed in this release. Please download the full installer.`,
        };
      }
    }
  }
  return { compatible: true };
}

export async function readActiveUpdateState(
  userDataDir: string
): Promise<ActiveRendererUpdateRecord | null> {
  try {
    const raw = await fs.readFile(getActiveStatePath(userDataDir), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ActiveRendererUpdateRecord>;
    if (!parsed || typeof parsed.version !== 'string' || typeof parsed.ipcApiVersion !== 'number') {
      return null;
    }
    return {
      version: parsed.version,
      previousVersion: typeof parsed.previousVersion === 'string' ? parsed.previousVersion : null,
      ipcApiVersion: parsed.ipcApiVersion,
      minShellVersion:
        typeof parsed.minShellVersion === 'string' ? parsed.minShellVersion : parsed.version,
      installedAtIso:
        typeof parsed.installedAtIso === 'string' ? parsed.installedAtIso : new Date().toISOString(),
      bundleSha256: typeof parsed.bundleSha256 === 'string' ? parsed.bundleSha256 : '',
      signed: Boolean(parsed.signed),
      bootPending: Boolean(parsed.bootPending),
      bootAttempts: typeof parsed.bootAttempts === 'number' ? parsed.bootAttempts : 0,
    };
  } catch {
    return null;
  }
}

async function writeActiveUpdateState(
  userDataDir: string,
  record: ActiveRendererUpdateRecord | null
): Promise<void> {
  const root = getUpdatesRootDir(userDataDir);
  const statePath = getActiveStatePath(userDataDir);
  if (!record) {
    try {
      await fs.unlink(statePath);
    } catch {
      // Ignore if absent
    }
    return;
  }
  await fs.mkdir(root, { recursive: true });
  const tmpPath = `${statePath}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmpPath, JSON.stringify(record, null, 2) + '\n', 'utf-8');
  await fs.rename(tmpPath, statePath);
}

export async function getRendererUpdateState(
  userDataDir: string,
  shellVersion: string,
  ipcApiVersion: number
): Promise<RendererUpdateState> {
  const active = await readActiveUpdateState(userDataDir);
  const useActive =
    active !== null &&
    active.ipcApiVersion === ipcApiVersion &&
    compareVersions(shellVersion, active.version) > 0 &&
    existsSync(path.join(getVersionDir(userDataDir, active.version), 'index.html'));

  return {
    shellVersion,
    activeVersion: useActive ? active!.version : shellVersion,
    isHotUpdated: useActive,
    signed: useActive ? active!.signed : false,
    ipcApiVersion,
    signatureVerificationEnabled: RENDERER_UPDATE_PUBLIC_KEY_PEM.trim().length > 0,
    installedAtIso: useActive ? active!.installedAtIso : null,
  };
}

export async function resolveStartupRendererEntry(input: {
  userDataDir: string;
  builtInDistDir: string;
  shellVersion: string;
  ipcApiVersion: number;
}): Promise<ResolvedRendererEntry> {
  const builtInIndex = path.join(input.builtInDistDir, 'index.html');
  const active = await readActiveUpdateState(input.userDataDir);

  if (!active) {
    return {
      entryHtmlPath: builtInIndex,
      activeVersion: input.shellVersion,
      shellVersion: input.shellVersion,
      isHotUpdated: false,
      bootPending: false,
      signed: false,
    };
  }

  // If the user installed a newer or equal full .dmg/.exe shell, always prefer the built-in UI
  // and remove superseded hot-update files so disk space stays clean.
  if (compareVersions(input.shellVersion, active.version) <= 0) {
    await writeActiveUpdateState(input.userDataDir, null);
    await fs
      .rm(path.join(getUpdatesRootDir(input.userDataDir), 'versions'), {
        recursive: true,
        force: true,
      })
      .catch(() => {});
    return {
      entryHtmlPath: builtInIndex,
      activeVersion: input.shellVersion,
      shellVersion: input.shellVersion,
      isHotUpdated: false,
      bootPending: false,
      signed: false,
      clearedReason: 'superseded-by-shell',
    };
  }

  if (
    active.ipcApiVersion !== input.ipcApiVersion ||
    compareVersions(input.shellVersion, active.minShellVersion) > 0
  ) {
    await writeActiveUpdateState(input.userDataDir, null);
    return {
      entryHtmlPath: builtInIndex,
      activeVersion: input.shellVersion,
      shellVersion: input.shellVersion,
      isHotUpdated: false,
      bootPending: false,
      signed: false,
      clearedReason: 'incompatible-shell',
    };
  }

  // Automatic rollback if a newly applied update failed to confirm boot previously
  if (active.bootPending && active.bootAttempts >= MAX_BOOT_ATTEMPTS) {
    const rolledBack = await rollbackRendererUpdate(
      input.userDataDir,
      input.builtInDistDir,
      input.shellVersion,
      input.ipcApiVersion
    );
    return { ...rolledBack, rolledBackFrom: active.version };
  }

  const versionIndex = path.join(getVersionDir(input.userDataDir, active.version), 'index.html');
  if (!existsSync(versionIndex)) {
    await writeActiveUpdateState(input.userDataDir, null);
    return {
      entryHtmlPath: builtInIndex,
      activeVersion: input.shellVersion,
      shellVersion: input.shellVersion,
      isHotUpdated: false,
      bootPending: false,
      signed: false,
      clearedReason: 'missing-files',
    };
  }

  if (active.bootPending) {
    await writeActiveUpdateState(input.userDataDir, {
      ...active,
      bootAttempts: active.bootAttempts + 1,
    });
  }

  return {
    entryHtmlPath: versionIndex,
    activeVersion: active.version,
    shellVersion: input.shellVersion,
    isHotUpdated: true,
    bootPending: active.bootPending,
    signed: active.signed,
  };
}

export async function confirmRendererUpdateBoot(userDataDir: string): Promise<boolean> {
  const active = await readActiveUpdateState(userDataDir);
  if (!active || !active.bootPending) return false;
  await writeActiveUpdateState(userDataDir, {
    ...active,
    bootPending: false,
    bootAttempts: 0,
  });
  return true;
}

export async function rollbackRendererUpdate(
  userDataDir: string,
  builtInDistDir: string,
  shellVersion: string,
  ipcApiVersion: number,
  forceBuiltIn = false
): Promise<ResolvedRendererEntry> {
  const builtInIndex = path.join(builtInDistDir, 'index.html');
  const active = await readActiveUpdateState(userDataDir);

  if (
    !forceBuiltIn &&
    active?.previousVersion &&
    active.ipcApiVersion === ipcApiVersion &&
    compareVersions(shellVersion, active.previousVersion) > 0
  ) {
    const prevIndex = path.join(getVersionDir(userDataDir, active.previousVersion), 'index.html');
    if (existsSync(prevIndex)) {
      await writeActiveUpdateState(userDataDir, {
        ...active,
        version: active.previousVersion,
        previousVersion: null,
        bootPending: false,
        bootAttempts: 0,
      });
      return {
        entryHtmlPath: prevIndex,
        activeVersion: active.previousVersion,
        shellVersion,
        isHotUpdated: true,
        bootPending: false,
        signed: active.signed,
      };
    }
  }

  await writeActiveUpdateState(userDataDir, null);
  return {
    entryHtmlPath: builtInIndex,
    activeVersion: shellVersion,
    shellVersion,
    isHotUpdated: false,
    bootPending: false,
    signed: false,
  };
}

export async function installRendererUpdateFromBuffers(input: {
  userDataDir: string;
  builtInDistDir: string;
  shellVersion: string;
  ipcApiVersion: number;
  manifest: RendererUpdateManifest;
  bundleBuffer: Buffer;
  publicKeyPem?: string;
}): Promise<InstallRendererUpdateResult> {
  const manifest = validateManifestShape(input.manifest);

  // 1. Optional/required Ed25519 signature check
  const sigCheck = verifyManifestSignature(manifest, input.publicKeyPem);
  if (!sigCheck.ok) {
    return { ok: false, error: sigCheck.error };
  }

  // 2. Compatibility check against installed Electron shell
  const compat = await checkRendererUpdateCompatibility(
    manifest,
    input.shellVersion,
    input.ipcApiVersion,
    input.builtInDistDir
  );
  if (!compat.compatible) {
    return { ok: false, error: compat.reason, requiresFullInstaller: true };
  }

  // 3. Exact bundle byte-size & SHA-256 verification
  if (input.bundleBuffer.byteLength !== manifest.bundleSizeBytes) {
    return {
      ok: false,
      error: `Downloaded bundle size mismatch (expected ${manifest.bundleSizeBytes}, got ${input.bundleBuffer.byteLength}).`,
    };
  }
  const actualSha = sha256Hex(input.bundleBuffer);
  if (actualSha !== manifest.bundleSha256) {
    return {
      ok: false,
      error: 'Downloaded update failed SHA-256 integrity verification.',
    };
  }

  // 4. Gunzip with strict maxOutputLength to guard against gzip bombs
  let payload: RendererBundlePayload;
  try {
    const rawJson = zlib.gunzipSync(input.bundleBuffer, { maxOutputLength: MAX_GUNZIP_BYTES });
    const parsed = JSON.parse(rawJson.toString('utf-8')) as Partial<RendererBundlePayload>;
    if (parsed.format !== 1 || !parsed.files || typeof parsed.files !== 'object') {
      throw new Error('Invalid renderer bundle format.');
    }
    payload = { format: 1, files: parsed.files as Record<string, string> };
  } catch (err) {
    return {
      ok: false,
      error: `Failed to unpack update bundle: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const fileEntries = Object.entries(payload.files);
  if (fileEntries.length === 0 || fileEntries.length > MAX_BUNDLE_FILES) {
    return { ok: false, error: `Unexpected file count in update bundle (${fileEntries.length}).` };
  }
  if (!payload.files['index.html']) {
    return { ok: false, error: 'Update bundle is missing index.html.' };
  }

  // 5. Stage files into a fresh temp directory
  const updatesRoot = getUpdatesRootDir(input.userDataDir);
  const versionsDir = path.join(updatesRoot, 'versions');
  const stageDir = path.join(updatesRoot, `staging-${Date.now()}-${process.pid}`);
  const targetDir = getVersionDir(input.userDataDir, manifest.version);

  await fs.mkdir(versionsDir, { recursive: true });
  await fs.mkdir(stageDir, { recursive: true });

  try {
    for (const [relPath, base64Content] of fileEntries) {
      const safeRel = validateSafeRelativePath(relPath);
      if (typeof base64Content !== 'string') {
        throw new Error(`Invalid file payload for ${safeRel}`);
      }
      const data = Buffer.from(base64Content, 'base64');
      if (data.byteLength > MAX_EXTRACTED_FILE_BYTES) {
        throw new Error(`Extracted file too large: ${safeRel}`);
      }
      const destPath = path.join(stageDir, ...safeRel.split('/'));
      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.writeFile(destPath, data);
    }

    // Copy verified unchanged bundled assets (e.g. demo sample JPEGs) from installed shell
    for (const asset of manifest.reuseAssets) {
      const safeRel = validateSafeRelativePath(asset.path);
      const buf = await readBundledAssetBuffer(input.builtInDistDir, safeRel);
      if (!buf || sha256Hex(buf) !== asset.sha256.toLowerCase()) {
        throw new Error(`Bundled asset missing or changed: ${safeRel}`);
      }
      const destPath = path.join(stageDir, ...safeRel.split('/'));
      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.writeFile(destPath, buf);
    }

    // 6. Atomically promote staged directory into versions/<version>
    await fs.rm(targetDir, { recursive: true, force: true });
    await fs.rename(stageDir, targetDir);

    const prev = await readActiveUpdateState(input.userDataDir);
    const previousVersion =
      prev && prev.version !== manifest.version && prev.ipcApiVersion === input.ipcApiVersion
        ? prev.version
        : null;

    await writeActiveUpdateState(input.userDataDir, {
      version: manifest.version,
      previousVersion,
      ipcApiVersion: manifest.ipcApiVersion,
      minShellVersion: manifest.minShellVersion,
      installedAtIso: new Date().toISOString(),
      bundleSha256: actualSha,
      signed: sigCheck.signed,
      bootPending: true,
      bootAttempts: 0,
    });

    // Keep only current and previous hot-update directories to avoid disk bloat
    try {
      const keep = new Set([
        path.basename(targetDir),
        ...(previousVersion ? [path.basename(getVersionDir(input.userDataDir, previousVersion))] : []),
      ]);
      const dirs = await fs.readdir(versionsDir);
      for (const name of dirs) {
        if (!keep.has(name)) {
          await fs.rm(path.join(versionsDir, name), { recursive: true, force: true });
        }
      }
    } catch {
      // Non-fatal cleanup
    }

    return { ok: true, version: manifest.version, signed: sigCheck.signed };
  } catch (err) {
    await fs.rm(stageDir, { recursive: true, force: true }).catch(() => {});
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function fetchBufferWithAllowlist(
  rawUrl: string,
  maxBytes: number,
  redirectsLeft = MAX_REDIRECTS
): Promise<Buffer> {
  if (!isAllowedDownloadUrl(rawUrl)) {
    throw new Error(`Blocked update download from untrusted URL: ${rawUrl}`);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  try {
    const res = await fetch(rawUrl, {
      redirect: 'manual',
      headers: {
        'User-Agent': 'BookSmith-Updater',
      },
      signal: controller.signal,
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc || redirectsLeft <= 0) {
        throw new Error('Too many redirects while downloading update.');
      }
      const nextUrl = new URL(loc, rawUrl).toString();
      return fetchBufferWithAllowlist(nextUrl, maxBytes, redirectsLeft - 1);
    }

    if (!res.ok) {
      throw new Error(`Update download failed with HTTP ${res.status}.`);
    }

    const lenHeader = res.headers.get('content-length');
    if (lenHeader && Number(lenHeader) > maxBytes) {
      throw new Error(`Update file exceeds size limit (${lenHeader} bytes).`);
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new Error(`Update file exceeds size limit (${buf.byteLength} bytes).`);
    }
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchRendererUpdateManifest(
  manifestUrl: string
): Promise<RendererUpdateManifest> {
  const buf = await fetchBufferWithAllowlist(manifestUrl, MAX_MANIFEST_BYTES);
  return validateManifestShape(JSON.parse(buf.toString('utf-8')));
}

export async function downloadAndInstallRendererUpdate(input: {
  userDataDir: string;
  builtInDistDir: string;
  shellVersion: string;
  ipcApiVersion: number;
  manifestUrl: string;
  bundleUrl: string;
  publicKeyPem?: string;
}): Promise<InstallRendererUpdateResult> {
  try {
    const manifest = await fetchRendererUpdateManifest(input.manifestUrl);
    const sigCheck = verifyManifestSignature(manifest, input.publicKeyPem);
    if (!sigCheck.ok) {
      return { ok: false, error: sigCheck.error };
    }
    const compat = await checkRendererUpdateCompatibility(
      manifest,
      input.shellVersion,
      input.ipcApiVersion,
      input.builtInDistDir
    );
    if (!compat.compatible) {
      return { ok: false, error: compat.reason, requiresFullInstaller: true };
    }
    const bundleBuffer = await fetchBufferWithAllowlist(input.bundleUrl, MAX_BUNDLE_BYTES);
    return await installRendererUpdateFromBuffers({
      ...input,
      manifest,
      bundleBuffer,
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
