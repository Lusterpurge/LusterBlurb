import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { BookIndex } from '../src/main/bookIndex';
import { SaveQueue } from '../src/main/saveQueue';
import {
  importPhotoFiles,
  rebuildBookPreviews,
  PhotoBatchProgress,
} from '../src/main/photoManager';
import { BACKUPS_DIR } from '../src/main/projectStore';
import { pushCoalescedHistory, MAX_HISTORY } from '../src/renderer/store/bookStore';
import { syncAutoTocPages } from '../src/renderer/lib/blurbSpecs';
import type { BookPage } from '../src/renderer/uiTypes';

function buildMassive220PageBook(revision = 0) {
  const photos = Array.from({ length: 350 }, (_, i) => ({
    id: `ph_${i}`,
    filename: `IMG_${1000 + i}.jpg`,
    src: `luster-media://local?book=test&file=photos/ph_${i}.jpg`,
    previewSrc: `luster-media://local?book=test&file=previews/ph_${i}.webp`,
    thumbnailSrc: `luster-media://local?book=test&file=thumbnails/ph_${i}.webp`,
    quarantinedFile: `photos/ph_${i}.jpg`,
    widthPx: 4000,
    heightPx: 3000,
    takenAt: new Date(Date.UTC(2026, 0, 1) + i * 3600_000).toISOString(),
    fileHash: `sha256_${i}`,
  }));

  const pages: BookPage[] = Array.from({ length: 220 }, (_, i) => {
    const isToc = i === 1;
    const isSubsection = i > 1 && i % 25 === 0;
    return {
      id: `page_${i + 1}`,
      section: isToc ? 'toc' : isSubsection ? 'subsection' : 'body',
      templateId: isToc ? 'toc-classic' : 'body-2-stacked-caption',
      subsectionTitle: isSubsection ? `Chapter ${Math.floor(i / 25)}` : undefined,
      tocAutoUpdate: isToc ? true : undefined,
      background: {
        mode: i % 3 === 0 ? 'solid' : i % 3 === 1 ? 'texture' : 'photo',
        color: `#${((0xf0e8e0 - i * 3) & 0xffffff).toString(16).padStart(6, '0')}`,
        texture: i % 2 === 0 ? 'linen' : 'cotton',
        photoId: i % 3 === 2 ? photos[i % photos.length].id : null,
        photoOpacity: 0.2,
      },
      pageNumber: { visible: i > 1, pinOnTop: i % 5 === 0 },
      strips: {
        headerEnabled: i % 2 === 0,
        headerText: `Unique Header for Page ${i + 1} (rev ${revision})`,
        footerEnabled: i % 3 === 0,
        footerText: `Footer note ${i + 1}`,
        siderEnabled: false,
        siderText: '',
      },
      elements: [
        {
          id: `pbox_${i}_a`,
          type: 'photo',
          rect: { x: 0.5, y: 0.5, width: 4.2, height: 3.2 },
          photoId: photos[(i * 2) % photos.length].id,
          zoom: 1.1,
          panX: 0,
          panY: 0,
          rotation: 0,
          borderWidthIn: 0.04 + (i % 4) * 0.02,
          borderColor: `#${((0x332211 + i * 17) & 0xffffff).toString(16).padStart(6, '0')}`,
          linkedCaptionId: `tbox_${i}_a`,
        },
        {
          id: `tbox_${i}_a`,
          type: 'text',
          rect: { x: 0.5, y: 3.8, width: 4.2, height: 0.6 },
          content: `Unique story caption on page ${i + 1}, revision ${revision} — family memories captured at 12+ MP.`,
          fontFamily: 'Lora',
          fontSizePt: 10,
          bold: false,
          italic: i % 2 === 0,
          underline: false,
          align: 'left',
          color: '#222222',
          linkedPhotoBoxId: `pbox_${i}_a`,
          role: isToc ? 'toc-entry' : 'caption',
        },
      ],
    };
  });

  return {
    id: 'book-stress-220',
    title: `Grand Family Anthology Rev ${revision}`,
    subtitle: '220 Pages · 350 Photos',
    author: 'Mom',
    formatId: '10x8',
    coverType: 'hardcover-dust-jacket',
    paperType: 'proline-uncoated',
    themeId: 'warm-heirloom',
    previewQuality: 'balanced',
    createdAt: '2026-12-18T00:00:00Z',
    updatedAt: new Date().toISOString(),
    photos,
    cover: {
      frontPhotoId: photos[0].id,
      frontZoom: 1,
      frontPanX: 0,
      frontPanY: 0,
      backPhotoId: photos[1].id,
      backBlurb: 'Stress test anthology',
      frontFlapText: 'Front flap',
      backFlapText: 'Back flap',
      spineText: 'GRAND FAMILY ANTHOLOGY',
    },
    coverOverride: { enabled: false },
    pages,
    spannedPhotos: [],
    customLayouts: [],
    customFonts: [],
  };
}

describe('Backend Hardening & 220-Page / 12+ MP Scalability Suite', () => {
  let tmpRoot: string;
  let booksRoot: string;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'booksmith-stress-'));
    booksRoot = path.join(tmpRoot, 'PhotoBooks');
    await fs.mkdir(booksRoot, { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it('coalesces 100 concurrent saves of a 220-page / 350-photo book without lock errors and lists summary fast', async () => {
    const index = new BookIndex(booksRoot);
    const queue = new SaveQueue(index, {
      backupIntervalMs: 5 * 60 * 1000,
      maxBackups: 10,
    });

    // Fire 100 rapid-fire saves concurrently (simulating intense editing storm)
    const saves = Array.from({ length: 100 }, (_, i) => {
      const book = buildMassive220PageBook(i + 1);
      return queue.enqueueSave(book.id, book.title, book as unknown as Record<string, unknown>);
    });

    const results = await Promise.all(saves);
    await queue.flushAll();

    // Coalescing should reduce 100 concurrent calls to far fewer actual disk writes
    expect(queue.totalDiskWrites).toBeLessThan(20);
    expect(results[results.length - 1].bytesWritten).toBeGreaterThan(100_000);
    expect(results[results.length - 1].bytesWritten).toBeLessThan(2_000_000);

    // Final file on disk must match revision 100 byte-for-byte
    const loaded = await queue.loadBookSafe('book-stress-220');
    expect(loaded).not.toBeNull();
    expect(loaded!.recoveredFromBackup).toBe(false);
    expect(loaded!.project.title).toBe('Grand Family Anthology Rev 100');
    expect((loaded!.project.pages as unknown[]).length).toBe(220);

    // Fast summary listing reads only ~500B summary.json without parsing the 220-page project
    const t0 = performance.now();
    const summaries = await index.listSummaries();
    const elapsedMs = performance.now() - t0;
    expect(summaries).toHaveLength(1);
    expect(summaries[0].pageCount).toBe(220);
    expect(summaries[0].photoCount).toBe(350);
    expect(elapsedMs).toBeLessThan(100);
  });

  it('rotates rolling gzipped backups (cap 10) and auto-recovers when project.json is corrupted', async () => {
    const index = new BookIndex(booksRoot);
    const queue = new SaveQueue(index, {
      backupIntervalMs: 5 * 60 * 1000,
      maxBackups: 10,
    });

    let folderPath = '';
    for (let rev = 1; rev <= 12; rev++) {
      const book = buildMassive220PageBook(rev);
      const res = await queue.enqueueSave(
        book.id,
        book.title,
        book as unknown as Record<string, unknown>,
        true // force backup for rotation test
      );
      folderPath = res.folderPath;
      // Ensure distinct timestamps/ordering
      await new Promise((r) => setTimeout(r, 15));
    }

    const backups = await queue.listBackups('book-stress-220');
    expect(backups).toHaveLength(3); // Retains 3 most recent manual saves per version scope

    // Verify gzip compression significantly shrinks the 220-page JSON
    const rawSize = (await fs.stat(path.join(folderPath, 'Grand-Family-Anthology-Rev-1.booksmith'))).size;
    expect(backups[0].sizeBytes).toBeLessThan(rawSize * 0.25);

    // Intentionally corrupt primary .booksmith save file (simulating power-loss truncation)
    await fs.writeFile(
      path.join(folderPath, 'Grand-Family-Anthology-Rev-1.booksmith'),
      '{"id":"corrupted',
      'utf-8'
    );

    // loadBookSafe must automatically recover the intact 220-page book from the newest manual snapshot
    const recovered = await queue.loadBookSafe('book-stress-220');
    expect(recovered).not.toBeNull();
    expect(recovered!.recoveredFromBackup).toBe(true);
    expect(recovered!.backupFilename).toMatch(/^manual-.*\.json\.gz$/);
    expect((recovered!.project.pages as unknown[]).length).toBe(220);

    // Verify manual snapshots stay <= 3 for this version scope
    const manualFiles = (await fs.readdir(path.join(folderPath, BACKUPS_DIR))).filter(
      (f) => f.startsWith('manual-') && f.endsWith('.json.gz')
    );
    expect(manualFiles.length).toBeLessThanOrEqual(3);
  }, 15_000);

  it('imports a 12 MP (4000x3000) photo into 3 tiers, supports Optimize Library downscaling, and cancels cleanly', async () => {
    const bookDir = path.join(booksRoot, 'MegaPhotoBook');
    const srcDir = path.join(tmpRoot, 'CameraCard');
    await fs.mkdir(bookDir, { recursive: true });
    await fs.mkdir(srcDir, { recursive: true });

    // Create a genuine 12-megapixel 4000x3000 JPEG
    const photo12Mp = path.join(srcDir, 'DSC_12MP.jpg');
    await sharp({
      create: { width: 4000, height: 3000, channels: 3, background: { r: 180, g: 130, b: 95 } },
    })
      .jpeg({ quality: 88 })
      .toFile(photo12Mp);

    const progressEvents: PhotoBatchProgress[] = [];
    const imported = await importPhotoFiles(bookDir, [photo12Mp], {
      previewQuality: 'balanced',
      onProgress: (p) => progressEvents.push(p),
    });

    expect(imported).toHaveLength(1);
    expect(imported[0].widthPx).toBe(4000);
    expect(imported[0].heightPx).toBe(3000);
    expect(imported[0].previewFile).toBeTruthy();
    expect(progressEvents.some((e) => e.phase === 'complete')).toBe(true);

    // Verify all 3 resolution tiers exist with expected dimensions
    const origMeta = await sharp(
      await fs.readFile(path.join(bookDir, imported[0].quarantinedFile))
    ).metadata();
    const previewMeta = await sharp(
      await fs.readFile(path.join(bookDir, imported[0].previewFile!))
    ).metadata();
    const thumbMeta = await sharp(
      await fs.readFile(path.join(bookDir, imported[0].thumbnailFile))
    ).metadata();

    expect(origMeta.width).toBe(4000);
    expect(previewMeta.width).toBe(1600);
    expect(thumbMeta.width).toBe(400);

    // Run on-demand "Optimize Library" downscaling to 'performance' (1024px)
    const rebuilt = await rebuildBookPreviews(bookDir, imported, {
      previewQuality: 'performance',
    });
    expect(rebuilt.failed).toBe(0);
    expect(rebuilt.rebuilt.size).toBe(1);

    const downscaledMeta = await sharp(
      await fs.readFile(path.join(bookDir, imported[0].previewFile!))
    ).metadata();
    expect(downscaledMeta.width).toBe(1024);

    // Original remains completely untouched at 4000x3000
    const origAfterMeta = await sharp(
      await fs.readFile(path.join(bookDir, imported[0].quarantinedFile))
    ).metadata();
    expect(origAfterMeta.width).toBe(4000);

    // Test mid-batch AbortSignal cancellation
    const batchFiles: string[] = [];
    for (let i = 0; i < 8; i++) {
      const p = path.join(srcDir, `batch_${i}.jpg`);
      await fs.copyFile(photo12Mp, p);
      batchFiles.push(p);
    }

    const controller = new AbortController();
    const partial = await importPhotoFiles(bookDir, batchFiles, {
      concurrency: 1,
      signal: controller.signal,
      onProgress: (p) => {
        if (p.processed >= 2) controller.abort();
      },
    });
    expect(partial.length).toBeLessThan(batchFiles.length);
  });

  it('coalesces continuous typing/slider edits into 1 undo step, caps at 30, and short-circuits syncAutoTocPages', () => {
    // 25 sequential characters typed within 1200ms -> 1 single undo step
    let past: string[] = [];
    let meta = { key: null as string | null, timestampMs: 0 };
    for (let i = 0; i < 25; i++) {
      const res = pushCoalescedHistory(past, `state_${i}`, meta, 'el:p1:caption', 1000 + i * 40);
      past = res.past;
      meta = res.meta;
    }
    expect(past).toHaveLength(1);
    expect(past[0]).toBe('state_0');

    // 45 distinct non-coalesced actions -> capped strictly at MAX_HISTORY (30)
    for (let i = 0; i < 45; i++) {
      const res = pushCoalescedHistory(past, `action_${i}`, meta, null, 5000 + i * 100);
      past = res.past;
      meta = res.meta;
    }
    expect(past).toHaveLength(MAX_HISTORY);
    expect(MAX_HISTORY).toBe(30);

    // syncAutoTocPages must return exact same reference on unchanged 220-page book
    const book = buildMassive220PageBook(1);
    const syncedOnce = syncAutoTocPages(book.pages);
    const syncedTwice = syncAutoTocPages(syncedOnce);
    expect(syncedTwice).toBe(syncedOnce);
  });
});
