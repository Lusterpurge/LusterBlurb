import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {
  createBookProject,
  importCustomFontFile,
  listBookProjects,
  openBookProject,
  saveBookProject,
} from '../src/main/projectStore';
import {
  findDuplicatePhotoIds,
  importPhotosFromDirectory,
} from '../src/main/photoManager';
import type { BookSettings } from '../src/shared/types';

describe('Phase 2: Project Storage & Photo Quarantine Engine', () => {
  let tmpRoot: string;
  let booksRoot: string;
  let sourcePhotosDir: string;

  const sampleSettings: BookSettings = {
    title: 'Italy Summer 2026',
    subtitle: 'Family Memories',
    author: 'Mom',
    formatId: '10x8',
    coverType: 'hardcover-dust-jacket',
    paperType: 'premium-lustre',
    themeId: 'warm-heirloom',
    showPageNumbersByDefault: true,
    pageNumberPosition: 'bottom-outer',
    defaultHeaderText: '',
    defaultFooterText: '',
    defaultSiderText: '',
  };

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lusterblurb-test-'));
    booksRoot = path.join(tmpRoot, 'PhotoBooks');
    sourcePhotosDir = path.join(tmpRoot, 'SourcePhotos');
    await fs.mkdir(sourcePhotosDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it('creates, lists, saves, and reopens a self-contained book project', async () => {
    const { project, folderPath } = await createBookProject(booksRoot, sampleSettings);

    expect(project.settings.title).toBe('Italy Summer 2026');
    expect(project.pages.length).toBeGreaterThanOrEqual(4);

    // Subdirectories exist
    for (const sub of ['photos', 'thumbnails', 'fonts', 'exports']) {
      const stat = await fs.stat(path.join(folderPath, sub));
      expect(stat.isDirectory()).toBe(true);
    }

    // Save an edit and verify reopening reflects it
    project.settings.subtitle = 'Updated Subtitle';
    await saveBookProject(folderPath, project);

    const reopened = await openBookProject(folderPath);
    expect(reopened.settings.subtitle).toBe('Updated Subtitle');

    const summaries = await listBookProjects(booksRoot);
    expect(summaries).toHaveLength(1);
    expect(summaries[0].title).toBe('Italy Summer 2026');
  });

  it('quarantines imported photos, generates 400px thumbnails, sorts chronologically, and flags duplicates', async () => {
    const { folderPath } = await createBookProject(booksRoot, sampleSettings);

    // Create two distinct images and one exact duplicate in sourcePhotosDir
    const imgA = path.join(sourcePhotosDir, 'photo-old.jpg');
    const imgB = path.join(sourcePhotosDir, 'photo-new.png');
    const imgADup = path.join(sourcePhotosDir, 'photo-old-copy.jpg');

    await sharp({
      create: { width: 1200, height: 800, channels: 3, background: { r: 220, g: 120, b: 80 } },
    })
      .jpeg({ quality: 90 })
      .toFile(imgA);

    await sharp({
      create: { width: 900, height: 1400, channels: 3, background: { r: 60, g: 140, b: 200 } },
    })
      .png()
      .toFile(imgB);

    await fs.copyFile(imgA, imgADup);

    // Set deterministic file mtimes (imgA older than imgB)
    const olderDate = new Date('2025-05-01T10:00:00Z');
    const newerDate = new Date('2026-07-15T14:30:00Z');
    await fs.utimes(imgA, olderDate, olderDate);
    await fs.utimes(imgADup, olderDate, olderDate);
    await fs.utimes(imgB, newerDate, newerDate);

    const imported = await importPhotosFromDirectory(folderPath, sourcePhotosDir);
    expect(imported).toHaveLength(3);

    // Oldest -> newest sorting puts the 2025 photos before the 2026 photo
    expect(imported[2].originalName).toBe('photo-new.png');
    expect(imported[2].widthPx).toBe(900);
    expect(imported[2].heightPx).toBe(1400);

    // Exact duplicate detection flags imgA and imgADup, but not imgB
    const dupIds = findDuplicatePhotoIds(imported);
    expect(dupIds.size).toBe(2);
    expect(dupIds.has(imported[2].id)).toBe(false);

    // Delete original source directory to prove quarantine independence
    await fs.rm(sourcePhotosDir, { recursive: true, force: true });

    // Quarantined full-res files and thumbnails still exist and have valid dimensions
    for (const asset of imported) {
      const fullAbs = path.join(folderPath, asset.quarantinedFile);
      const thumbAbs = path.join(folderPath, asset.thumbnailFile);
      await fs.access(fullAbs);
      const thumbBuf = await fs.readFile(thumbAbs);
      const thumbMeta = await sharp(thumbBuf).metadata();
      expect(thumbMeta.format).toBe('webp');
      expect(Math.max(thumbMeta.width ?? 0, thumbMeta.height ?? 0)).toBeLessThanOrEqual(400);
    }
  });

  it('quarantines valid custom fonts and rejects non-font files', async () => {
    const { folderPath } = await createBookProject(booksRoot, sampleSettings);
    const fakeFont = path.join(tmpRoot, 'My Custom Font.ttf');
    const badFile = path.join(tmpRoot, 'not-a-font.txt');
    await fs.writeFile(fakeFont, Buffer.from('FAKE_TTF_BYTES'));
    await fs.writeFile(badFile, 'nope');

    const storedName = await importCustomFontFile(folderPath, fakeFont);
    expect(storedName).toBe('My_Custom_Font.ttf');
    await fs.access(path.join(folderPath, 'fonts', storedName));

    await expect(importCustomFontFile(folderPath, badFile)).rejects.toThrow(/\.ttf and \.otf/);
  });

  it('keeps photoWorker self-contained for packaged app.asar.unpacked worker_threads', async () => {
    const repoRoot = path.resolve(__dirname, '..');
    const workerSrc = await fs.readFile(path.join(repoRoot, 'src/main/photoWorker.ts'), 'utf-8');
    // No runtime relative imports (type-only imports are erased at compile time)
    const runtimeImports = workerSrc
      .split(/\r?\n/)
      .filter((line) => /^\s*import\s+(?!type\b).*from\s+['"]\./.test(line));
    expect(runtimeImports).toEqual([]);

    const pkg = JSON.parse(await fs.readFile(path.join(repoRoot, 'package.json'), 'utf-8')) as {
      build?: { asarUnpack?: string[] };
    };
    const unpacked = pkg.build?.asarUnpack ?? [];
    expect(unpacked).toContain('dist-electron/main/photoWorker.js');

    // Every transitive runtime dependency of sharp, exifr, and heic-convert must be unpacked
    const requiredPkgs = new Set<string>();
    const collect = async (pkgName: string): Promise<void> => {
      if (requiredPkgs.has(pkgName)) return;
      const pkgJsonPath = path.join(repoRoot, 'node_modules', pkgName, 'package.json');
      try {
        const meta = JSON.parse(await fs.readFile(pkgJsonPath, 'utf-8')) as {
          dependencies?: Record<string, string>;
        };
        requiredPkgs.add(pkgName);
        for (const dep of Object.keys(meta.dependencies ?? {})) {
          await collect(dep);
        }
      } catch {
        // Optional or missing package
      }
    };

    for (const rootDep of ['sharp', 'exifr', 'heic-convert']) {
      await collect(rootDep);
    }

    for (const dep of requiredPkgs) {
      const scopePrefix = dep.startsWith('@') ? dep.split('/')[0] : null;
      const isCovered = unpacked.some(
        (pattern) =>
          pattern === `node_modules/${dep}/**/*` ||
          (scopePrefix !== null && pattern === `node_modules/${scopePrefix}/**/*`)
      );
      expect(isCovered, `Expected ${dep} to be covered by build.asarUnpack`).toBe(true);
    }
  });
});
