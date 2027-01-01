#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(REPO_ROOT, 'dist');
const OUT_DIR = path.join(REPO_ROOT, 'release', 'renderer-update');
const MANIFEST_FILE = 'renderer-update.json';
const BUNDLE_FILE = 'renderer-bundle.json.gz';

// Large static demo photos are reused from the installed shell (verified via SHA-256)
// so UI hot-updates stay ~300 KB instead of ~12+ MB.
const REUSABLE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function canonicalizeManifestPayload(manifest) {
  const sortedReuse = [...(manifest.reuseAssets ?? [])]
    .map((a) => ({ path: a.path, sha256: a.sha256, sizeBytes: a.sizeBytes }))
    .sort((a, b) => a.path.localeCompare(b.path));
  return JSON.stringify({
    format: manifest.format,
    appName: manifest.appName,
    version: manifest.version,
    shellVersion: manifest.shellVersion,
    minShellVersion: manifest.minShellVersion,
    ipcApiVersion: manifest.ipcApiVersion,
    bundleFile: manifest.bundleFile,
    bundleSha256: manifest.bundleSha256,
    bundleSizeBytes: manifest.bundleSizeBytes,
    reuseAssets: sortedReuse,
    createdAtIso: manifest.createdAtIso,
  });
}

async function readIpcApiVersion() {
  const versionSrc = await fs.readFile(path.join(REPO_ROOT, 'src', 'shared', 'version.ts'), 'utf-8');
  const m = versionSrc.match(/export\s+const\s+IPC_API_VERSION\s*=\s*(\d+)\s*;/);
  return m ? Number(m[1]) : 1;
}

async function collectFiles(dir, baseDir = dir) {
  const out = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await collectFiles(full, baseDir)));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      out.push({ full, rel });
    }
  }
  return out;
}

async function main() {
  const pkg = JSON.parse(await fs.readFile(path.join(REPO_ROOT, 'package.json'), 'utf-8'));
  const version = String(process.env.APP_VERSION_OVERRIDE || pkg.lusterVersion || pkg.version).trim();
  const minShellVersion = String(
    process.env.MIN_SHELL_VERSION || pkg.lusterMinShellVersion || version
  ).trim();
  const ipcApiVersion = await readIpcApiVersion();

  const entries = await collectFiles(DIST_DIR);
  entries.sort((a, b) => a.rel.localeCompare(b.rel));

  const files = {};
  const reuseAssets = [];

  for (const entry of entries) {
    const buf = await fs.readFile(entry.full);
    const ext = path.posix.extname(entry.rel).toLowerCase();
    // Reuse large bundled media assets (> 100 KB) already unpacked inside the installed app shell
    if (REUSABLE_EXTENSIONS.has(ext) && buf.byteLength > 100 * 1024) {
      reuseAssets.push({
        path: entry.rel,
        sha256: sha256Hex(buf),
        sizeBytes: buf.byteLength,
      });
    } else {
      files[entry.rel] = buf.toString('base64');
    }
  }

  if (!files['index.html']) {
    throw new Error('dist/index.html not found — run `npm run build` first.');
  }

  const bundleJson = JSON.stringify({ format: 1, files });
  const bundleGz = zlib.gzipSync(Buffer.from(bundleJson, 'utf-8'), { level: 9 });
  const bundleSha256 = sha256Hex(bundleGz);

  const manifest = {
    format: 1,
    appName: 'BookSmith',
    version,
    shellVersion: version,
    minShellVersion,
    ipcApiVersion,
    bundleFile: BUNDLE_FILE,
    bundleSha256,
    bundleSizeBytes: bundleGz.byteLength,
    reuseAssets,
    createdAtIso: new Date().toISOString(),
  };

  const privateKeyPem = (process.env.RENDERER_UPDATE_PRIVATE_KEY || '').trim();
  if (privateKeyPem) {
    const payload = Buffer.from(canonicalizeManifestPayload(manifest), 'utf-8');
    const sig = crypto.sign(null, payload, privateKeyPem);
    manifest.signature = sig.toString('base64');
  }

  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.writeFile(path.join(OUT_DIR, BUNDLE_FILE), bundleGz);
  await fs.writeFile(path.join(OUT_DIR, MANIFEST_FILE), JSON.stringify(manifest, null, 2) + '\n', 'utf-8');

  console.log(
    `Built renderer hot-update v${version}: ${BUNDLE_FILE} (${Math.round(bundleGz.byteLength / 1024)} KB), ` +
      `${Object.keys(files).length} embedded file(s), ${reuseAssets.length} reused asset(s), ` +
      `minShell=${minShellVersion}, ipcApi=${ipcApiVersion}, signed=${Boolean(manifest.signature)}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
