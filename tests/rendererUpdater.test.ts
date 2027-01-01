import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { compareVersions } from '../src/main/updater';
import {
  RENDERER_BUNDLE_ASSET,
  canonicalizeManifestPayload,
  confirmRendererUpdateBoot,
  getRendererUpdateState,
  installRendererUpdateFromBuffers,
  isAllowedDownloadUrl,
  resolveStartupRendererEntry,
  rollbackRendererUpdate,
  sha256Hex,
  validateSafeRelativePath,
  verifyManifestSignature,
  type RendererUpdateManifest,
} from '../src/main/rendererUpdater';

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function buildTestBundle(files: Record<string, string>): Buffer {
  const encoded: Record<string, string> = {};
  for (const [k, v] of Object.entries(files)) {
    encoded[k] = Buffer.from(v, 'utf-8').toString('base64');
  }
  return zlib.gzipSync(Buffer.from(JSON.stringify({ format: 1, files: encoded }), 'utf-8'));
}

function buildManifest(
  overrides: Partial<RendererUpdateManifest> & { bundleBuffer: Buffer }
): RendererUpdateManifest {
  const { bundleBuffer, ...rest } = overrides;
  return {
    format: 1,
    appName: 'BookSmith',
    version: '0.5.7a',
    shellVersion: '0.5.7a',
    minShellVersion: '0.5.6a',
    ipcApiVersion: 1,
    bundleFile: RENDERER_BUNDLE_ASSET,
    bundleSha256: sha256Hex(bundleBuffer),
    bundleSizeBytes: bundleBuffer.byteLength,
    reuseAssets: [],
    createdAtIso: '2027-01-01T00:00:00.000Z',
    ...rest,
  };
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })));
});

describe('rendererUpdater & version comparison', () => {
  it('orders suffixed and release versions correctly', () => {
    expect(compareVersions('0.5.5a', '0.5.5b')).toBeGreaterThan(0);
    expect(compareVersions('0.5.5b', '0.5.5a')).toBeLessThan(0);
    expect(compareVersions('0.5.5a', '0.5.5')).toBeGreaterThan(0);
    expect(compareVersions('0.5.5', '0.5.5a')).toBeLessThan(0);
    expect(compareVersions('0.5.5a', '0.5.6a')).toBeGreaterThan(0);
    expect(compareVersions('0.5.6a', '0.5.6a')).toBe(0);
  });

  it('validates download URLs and rejects unsafe bundle paths', () => {
    expect(isAllowedDownloadUrl('https://github.com/Lusterpurge/LusterBlurb/releases/download/v1/renderer-update.json')).toBe(true);
    expect(isAllowedDownloadUrl('https://objects.githubusercontent.com/some/asset')).toBe(true);
    expect(isAllowedDownloadUrl('http://github.com/insecure')).toBe(false);
    expect(isAllowedDownloadUrl('https://evil.example.com/payload.json')).toBe(false);

    expect(validateSafeRelativePath('assets/index-abc.js')).toBe('assets/index-abc.js');
    expect(() => validateSafeRelativePath('../escape.js')).toThrow();
    expect(() => validateSafeRelativePath('/abs/path.js')).toThrow();
    expect(() => validateSafeRelativePath('assets\\win.js')).toThrow();
    expect(() => validateSafeRelativePath('assets/malware.exe')).toThrow();
  });

  it('verifies Ed25519 manifest signatures when a public key is configured', () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

    const bundle = buildTestBundle({ 'index.html': '<html>ok</html>' });
    const manifest = buildManifest({ bundleBuffer: bundle });

    // Missing signature rejected when key is enforced
    expect(verifyManifestSignature(manifest, pubPem).ok).toBe(false);

    const payload = Buffer.from(canonicalizeManifestPayload(manifest), 'utf-8');
    const signed: RendererUpdateManifest = {
      ...manifest,
      signature: crypto.sign(null, payload, privPem).toString('base64'),
    };
    expect(verifyManifestSignature(signed, pubPem)).toEqual({ ok: true, signed: true });

    // Tampering with version breaks verification
    expect(verifyManifestSignature({ ...signed, version: '9.9.9' }, pubPem).ok).toBe(false);
  });

  it('installs, reuses verified bundled assets, confirms boot, and prefers newer full shells', async () => {
    const userDataDir = await makeTempDir('bs-ud-');
    const builtInDist = await makeTempDir('bs-dist-');
    await fs.mkdir(path.join(builtInDist, 'assets'), { recursive: true });
    await fs.writeFile(path.join(builtInDist, 'index.html'), '<html>builtin</html>');
    const sampleImg = Buffer.from('fake-jpg-bytes-12345');
    await fs.writeFile(path.join(builtInDist, 'assets', 'sample.jpg'), sampleImg);

    const bundle = buildTestBundle({
      'index.html': '<html>hot-v057</html>',
      'assets/app.js': 'console.log("updated");',
    });
    const manifest = buildManifest({
      version: '0.5.7a',
      minShellVersion: '0.5.6a',
      ipcApiVersion: 1,
      bundleBuffer: bundle,
      reuseAssets: [
        {
          path: 'assets/sample.jpg',
          sha256: sha256Hex(sampleImg),
          sizeBytes: sampleImg.byteLength,
        },
      ],
    });

    const installRes = await installRendererUpdateFromBuffers({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.5.6a',
      ipcApiVersion: 1,
      manifest,
      bundleBuffer: bundle,
    });
    expect(installRes.ok).toBe(true);
    expect(installRes.version).toBe('0.5.7a');

    // First startup sees bootPending=true and points to hot-updated index.html
    const entry1 = await resolveStartupRendererEntry({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.5.6a',
      ipcApiVersion: 1,
    });
    expect(entry1.isHotUpdated).toBe(true);
    expect(entry1.bootPending).toBe(true);
    expect(entry1.activeVersion).toBe('0.5.7a');
    expect(await fs.readFile(entry1.entryHtmlPath, 'utf-8')).toBe('<html>hot-v057</html>');
    expect(
      await fs.readFile(path.join(path.dirname(entry1.entryHtmlPath), 'assets', 'sample.jpg'))
    ).toEqual(sampleImg);

    // Renderer confirms clean boot
    expect(await confirmRendererUpdateBoot(userDataDir)).toBe(true);
    const state = await getRendererUpdateState(userDataDir, '0.5.6a', 1);
    expect(state.isHotUpdated).toBe(true);
    expect(state.activeVersion).toBe('0.5.7a');

    // Installing a newer full .dmg shell overrides the older hot-update automatically
    const entryNewShell = await resolveStartupRendererEntry({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.5.8a',
      ipcApiVersion: 1,
    });
    expect(entryNewShell.isHotUpdated).toBe(false);
    expect(entryNewShell.activeVersion).toBe('0.5.8a');
    expect(entryNewShell.clearedReason).toBe('superseded-by-shell');
  });

  it('rejects incompatible IPC versions, SHA-256 mismatches, and missing reused assets', async () => {
    const userDataDir = await makeTempDir('bs-rej-ud-');
    const builtInDist = await makeTempDir('bs-rej-dist-');
    await fs.writeFile(path.join(builtInDist, 'index.html'), '<html>builtin</html>');

    const bundle = buildTestBundle({ 'index.html': '<html>bad</html>' });

    const ipcMismatch = await installRendererUpdateFromBuffers({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.5.6a',
      ipcApiVersion: 1,
      manifest: buildManifest({ bundleBuffer: bundle, ipcApiVersion: 2 }),
      bundleBuffer: bundle,
    });
    expect(ipcMismatch.ok).toBe(false);
    expect(ipcMismatch.requiresFullInstaller).toBe(true);

    const shaMismatch = await installRendererUpdateFromBuffers({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.5.6a',
      ipcApiVersion: 1,
      manifest: buildManifest({ bundleBuffer: bundle, bundleSha256: '0'.repeat(64) }),
      bundleBuffer: bundle,
    });
    expect(shaMismatch.ok).toBe(false);
    expect(shaMismatch.error).toMatch(/SHA-256/i);

    const missingReuse = await installRendererUpdateFromBuffers({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.5.6a',
      ipcApiVersion: 1,
      manifest: buildManifest({
        bundleBuffer: bundle,
        reuseAssets: [{ path: 'assets/new.jpg', sha256: 'a'.repeat(64), sizeBytes: 10 }],
      }),
      bundleBuffer: bundle,
    });
    expect(missingReuse.ok).toBe(false);
    expect(missingReuse.requiresFullInstaller).toBe(true);
  });

  it('auto-rolls back to built-in UI after repeated unconfirmed boots or manual rollback', async () => {
    const userDataDir = await makeTempDir('bs-rb-ud-');
    const builtInDist = await makeTempDir('bs-rb-dist-');
    await fs.writeFile(path.join(builtInDist, 'index.html'), '<html>builtin</html>');

    const bundle = buildTestBundle({ 'index.html': '<html>broken-ui</html>' });
    await installRendererUpdateFromBuffers({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.5.6a',
      ipcApiVersion: 1,
      manifest: buildManifest({ version: '0.5.7a', bundleBuffer: bundle }),
      bundleBuffer: bundle,
    });

    // Two unconfirmed boot attempts
    await resolveStartupRendererEntry({ userDataDir, builtInDistDir: builtInDist, shellVersion: '0.5.6a', ipcApiVersion: 1 });
    await resolveStartupRendererEntry({ userDataDir, builtInDistDir: builtInDist, shellVersion: '0.5.6a', ipcApiVersion: 1 });

    // Third startup automatically rolls back to built-in UI
    const recovered = await resolveStartupRendererEntry({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.5.6a',
      ipcApiVersion: 1,
    });
    expect(recovered.isHotUpdated).toBe(false);
    expect(recovered.rolledBackFrom).toBe('0.5.7a');

    // Manual rollback also resets cleanly
    await installRendererUpdateFromBuffers({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.5.6a',
      ipcApiVersion: 1,
      manifest: buildManifest({ version: '0.5.7b', bundleBuffer: bundle }),
      bundleBuffer: bundle,
    });
    const manual = await rollbackRendererUpdate(userDataDir, builtInDist, '0.5.6a', 1, true);
    expect(manual.isHotUpdated).toBe(false);
    expect(manual.activeVersion).toBe('0.5.6a');
  });

  it('requires full installer when minShellVersion is bumped (0.6.2a -> 0.6.3t) and cleans old hot-updates after .dmg install', async () => {
    const userDataDir = await makeTempDir('bs-shell-ud-');
    const builtInDist = await makeTempDir('bs-shell-dist-');
    await fs.writeFile(path.join(builtInDist, 'index.html'), '<html>shell-v063t</html>');

    // User previously installed hot-update 0.6.2a on top of shell 0.6.0a
    const bundle062 = buildTestBundle({ 'index.html': '<html>hot-v062a</html>' });
    const res062 = await installRendererUpdateFromBuffers({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.6.0a',
      ipcApiVersion: 1,
      manifest: buildManifest({
        version: '0.6.2a',
        shellVersion: '0.6.2a',
        minShellVersion: '0.6.0a',
        bundleBuffer: bundle062,
      }),
      bundleBuffer: bundle062,
    });
    expect(res062.ok).toBe(true);

    // Full-shell release 0.6.3t sets minShellVersion="0.6.3t", so shell 0.6.0a requires full installer
    const bundle063t = buildTestBundle({ 'index.html': '<html>v063t</html>' });
    const res063tOnOldShell = await installRendererUpdateFromBuffers({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.6.0a',
      ipcApiVersion: 1,
      manifest: buildManifest({
        version: '0.6.3t',
        shellVersion: '0.6.3t',
        minShellVersion: '0.6.3t',
        bundleBuffer: bundle063t,
      }),
      bundleBuffer: bundle063t,
    });
    expect(res063tOnOldShell.ok).toBe(false);
    expect(res063tOnOldShell.requiresFullInstaller).toBe(true);

    // Once the user installs the new BookSmith 0.6.3t .dmg, it supersedes 0.6.2a and removes updates/versions
    const bootEntry = await resolveStartupRendererEntry({
      userDataDir,
      builtInDistDir: builtInDist,
      shellVersion: '0.6.3t',
      ipcApiVersion: 1,
    });
    expect(bootEntry.isHotUpdated).toBe(false);
    expect(bootEntry.activeVersion).toBe('0.6.3t');
    expect(bootEntry.clearedReason).toBe('superseded-by-shell');
    await expect(fs.access(path.join(userDataDir, 'updates', 'versions'))).rejects.toThrow();
  });

  it('hardens cross-platform folder slugs, filenames, and Windows backslash media paths', async () => {
    const {
      isPathInsideDir,
      normalizeRelativeMediaPath,
      sanitizeFolderSlug,
    } = await import('../src/main/bookIndex');
    const { getBooksmithFilename } = await import('../src/main/projectStore');

    // Strips trailing dots/spaces (invalid on Windows NTFS) and guards Windows reserved device names
    expect(sanitizeFolderSlug('Summer Trip 2026...')).toBe('Summer-Trip-2026');
    expect(sanitizeFolderSlug('CON')).toBe('CON-Book');
    expect(sanitizeFolderSlug('com1.')).toBe('com1-Book');
    expect(getBooksmithFilename('Our Wedding...')).toBe('Our-Wedding.booksmith');

    // Normalizes Windows backslashes in portable relative media paths
    expect(normalizeRelativeMediaPath('photos\\photo_123.jpg')).toBe('photos/photo_123.jpg');
    expect(normalizeRelativeMediaPath('thumbnails/photo_123.webp')).toBe('thumbnails/photo_123.webp');
    expect(normalizeRelativeMediaPath('../outside.jpg')).toBeNull();

    // Path containment checks
    const root = await makeTempDir('bs-path-');
    expect(isPathInsideDir(root, path.join(root, 'photos', 'a.jpg'))).toBe(true);
    expect(isPathInsideDir(root, root)).toBe(false);
    expect(isPathInsideDir(root, path.join(root, '..', 'escape.jpg'))).toBe(false);
  });
});
