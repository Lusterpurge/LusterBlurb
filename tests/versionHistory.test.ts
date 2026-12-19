import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { BookIndex } from '../src/main/bookIndex';
import { SaveQueue } from '../src/main/saveQueue';
import { PHOTOS_DIR, PROJECT_FILENAME } from '../src/main/projectStore';
import { diffBookVersions, DiffableBook } from '../src/shared/versionDiff';

function makeBook(id: string, title: string, pageCount = 6): Record<string, unknown> {
  return {
    id,
    title,
    subtitle: 'Family Keepsake',
    author: 'Mom',
    formatId: '10x8',
    coverType: 'hardcover-dust-jacket',
    paperType: 'proline-uncoated',
    themeId: 'warm-heirloom',
    latestEditionNumber: 0,
    createdAt: '2026-12-19T00:00:00Z',
    updatedAt: '2026-12-19T00:00:00Z',
    photos: [
      {
        id: 'ph_1',
        filename: 'pic1.jpg',
        src: 'luster-media://local?book=placeholder&file=photos/ph_1.jpg',
        thumbnailSrc: 'luster-media://local?book=placeholder&file=thumbnails/ph_1.webp',
        widthPx: 4000,
        heightPx: 3000,
        takenAt: '2026-07-01T10:00:00Z',
        fileHash: 'hash1',
      },
    ],
    cover: {
      frontPhotoId: 'ph_1',
      backPhotoId: null,
      backBlurb: 'Original blurb',
      spineText: title.toUpperCase(),
    },
    pages: Array.from({ length: pageCount }, (_, i) => ({
      id: `p_${i + 1}`,
      section: 'body',
      templateId: 'body-1-framed-caption',
      background: { mode: 'theme-default', color: '#ffffff' },
      pageNumber: { visible: true, pinOnTop: false },
      strips: { headerEnabled: false, headerText: '', footerEnabled: false, footerText: '', siderEnabled: false, siderText: '' },
      elements: [
        {
          id: `pb_${i + 1}`,
          type: 'photo',
          rect: { x: 0.5, y: 0.5, width: 5, height: 4 },
          photoId: 'ph_1',
          zoom: 1,
          panX: 0,
          panY: 0,
          rotation: 0,
          borderWidthIn: 0,
          borderColor: '#000000',
        },
        {
          id: `tb_${i + 1}`,
          type: 'text',
          rect: { x: 0.5, y: 4.8, width: 5, height: 0.5 },
          content: `Caption on page ${i + 1}`,
          fontFamily: 'Lora',
          fontSizePt: 10,
          bold: false,
          italic: false,
          underline: false,
          align: 'center',
          color: '#222222',
        },
      ],
    })),
    spannedPhotos: [],
    customLayouts: [],
    customFonts: [],
  };
}

describe('3-Tier Book Versioning: Editions, Alternates, Backups, Recovery & CoW Forks', () => {
  let tmpRoot: string;
  let booksRoot: string;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'booksmith-ver-'));
    booksRoot = path.join(tmpRoot, 'PhotoBooks');
    await fs.mkdir(booksRoot, { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it('publishes permanent linear Editions, preserves them across 12 auto-backups, and exposes latestEditionNumber on shelf summary', async () => {
    const index = new BookIndex(booksRoot);
    const queue = new SaveQueue(index, { maxBackups: 10 });

    const base = makeBook('book-ed-1', 'Italy 2026');
    await queue.enqueueSave('book-ed-1', 'Italy 2026', base, false);

    // Publish Edition 1
    const ed1 = await queue.publishEdition('book-ed-1', 'First print draft', base);
    expect(ed1.latestEditionNumber).toBe(1);
    expect(ed1.meta.kind).toBe('edition');
    expect(ed1.meta.editionNumber).toBe(1);
    expect(ed1.meta.parentEditionNumber).toBeUndefined();

    // Save an Alternate Version
    const alt = await queue.createAlternateVersion(
      'book-ed-1',
      'Minimalist Layout Test',
      'Testing 2-per-page white margins',
      ed1.project
    );
    expect(alt.kind).toBe('alternate');
    expect(alt.pinned).toBe(true);

    // Publish Edition 2 linearly building upon Edition 1
    const ed2 = await queue.publishEdition('book-ed-1', 'Final holiday edition', ed1.project);
    expect(ed2.latestEditionNumber).toBe(2);
    expect(ed2.meta.parentEditionNumber).toBe(1);

    // Trigger 12 forced auto backups -> auto backups cap at 10, Editions & Alternate survive forever
    for (let i = 0; i < 12; i++) {
      await queue.enqueueSave('book-ed-1', 'Italy 2026', ed2.project, true);
      await new Promise((r) => setTimeout(r, 10));
    }

    const versions = await queue.listVersions('book-ed-1');
    const editions = versions.filter((v) => v.kind === 'edition');
    const alternates = versions.filter((v) => v.kind === 'alternate');
    const autos = versions.filter((v) => v.kind === 'auto' || v.kind === 'open');

    expect(editions).toHaveLength(2);
    expect(alternates).toHaveLength(1);
    expect(autos).toHaveLength(10);

    // Shelf summary shows only 1 card with latestEditionNumber = 2
    const summaries = await index.listSummaries();
    expect(summaries).toHaveLength(1);
    expect(summaries[0].latestEditionNumber).toBe(2);
  });

  it('creates automatic pre-restore snapshot on rollback and supports tagged recovery roll-in', async () => {
    const index = new BookIndex(booksRoot);
    const queue = new SaveQueue(index, { maxBackups: 10 });

    const v1 = makeBook('book-rec-1', 'Garden Journal V1');
    const ed1 = await queue.publishEdition('book-rec-1', 'Edition 1', v1);

    // Make newer edits
    const v2 = { ...ed1.project, title: 'Garden Journal V2 Revised' };
    const saved = await queue.enqueueSave('book-rec-1', 'Garden Journal', v2, true);

    // Restore Edition 1 -> must auto-save a 'pre-restore' snapshot of V2 first!
    const restored = await queue.restoreVersion('book-rec-1', ed1.meta.filename);
    expect(restored?.project.title).toBe('Garden Journal V1');
    // Latest published edition number (1) is preserved
    expect(restored?.project.latestEditionNumber).toBe(1);

    const versionsAfterRestore = await queue.listVersions('book-rec-1');
    const preRestore = versionsAfterRestore.find((v) => v.kind === 'pre-restore');
    expect(preRestore).toBeDefined();
    expect(preRestore!.title).toBe('Garden Journal V2 Revised');

    // Now corrupt project.json -> loadBookSafe must tag a 'recovery' entry + pendingRecovery
    await fs.writeFile(path.join(saved.folderPath, PROJECT_FILENAME), '{broken', 'utf-8');
    const recovered = await queue.loadBookSafe('book-rec-1');
    expect(recovered?.recoveredFromBackup).toBe(true);
    expect(recovered?.project.pendingRecovery).toBeDefined();

    const versionsAfterCrash = await queue.listVersions('book-rec-1');
    expect(versionsAfterCrash.some((v) => v.kind === 'recovery')).toBe(true);

    // Promote recovery into main version -> clears pendingRecovery cleanly
    const promoted = await queue.promoteRecoveryToMain('book-rec-1');
    expect(promoted?.pendingRecovery).toBeUndefined();
  });

  it('computes accurate 220-page structural diffs with page change tags in < 30ms', () => {
    const current = makeBook('book-diff', 'Big Book', 220) as unknown as DiffableBook;
    const target = JSON.parse(JSON.stringify(current)) as DiffableBook;

    // Modify 4 distinct pages + add 1 page
    target.pages![4].elements![1].content = 'Updated caption text!';
    target.pages![19].elements![0].photoId = 'ph_999';
    target.pages![49].background = { mode: 'solid', color: '#111111' };
    target.pages![99].elements![0].borderWidthIn = 0.12;
    target.pages!.push({
      id: 'p_221',
      section: 'body',
      elements: [],
    });

    const t0 = performance.now();
    const diff = diffBookVersions(current, target);
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(30);
    expect(diff.pageCountDelta).toBe(1);
    expect(diff.unchangedPageCount).toBe(216);
    expect(diff.changedPages).toHaveLength(5);

    const byId = new Map(diff.changedPages.map((p) => [p.pageId, p]));
    expect(byId.get('p_5')?.tags).toContain('Text edited');
    expect(byId.get('p_20')?.tags).toContain('Photo swapped');
    expect(byId.get('p_50')?.tags).toContain('Background changed');
    expect(byId.get('p_100')?.tags).toContain('Border updated');
    expect(byId.get('p_221')?.status).toBe('added');
  });

  it('forks a version into a separate independent book copy (CoW-safe) and resolves external duplicate-ID folder collisions', async () => {
    const index = new BookIndex(booksRoot);
    const queue = new SaveQueue(index, { maxBackups: 10 });

    const orig = makeBook('book-fork-src', 'Summer Trip');
    const saved = await queue.enqueueSave('book-fork-src', 'Summer Trip', orig, false);

    // Put a real dummy photo file inside source photos/
    await fs.writeFile(path.join(saved.folderPath, PHOTOS_DIR, 'ph_1.jpg'), Buffer.from('JPEGDATA'));

    const alt = await queue.createAlternateVersion('book-fork-src', 'Short Gift Cut', '40pp version', orig);
    const est = await queue.estimateBookDiskSize('book-fork-src');
    expect(est.photoCount).toBe(1);
    expect(est.totalBytes).toBeGreaterThan(0);

    // Fork alternate version into a separate book on the shelf
    const forked = await queue.forkVersionToNewBook('book-fork-src', alt.filename, 'Summer Trip — Gift Edition');
    expect(forked.newBookId).not.toBe('book-fork-src');
    expect(forked.project.title).toBe('Summer Trip — Gift Edition');

    // Verify independent photo copy exists and media URL points to new folder
    await fs.access(path.join(forked.folderPath, PHOTOS_DIR, 'ph_1.jpg'));
    const forkedPhoto = (forked.project.photos as Array<{ src: string }>)[0];
    expect(forkedPhoto.src).toContain(encodeURIComponent(forked.folderPath));

    // Both books appear cleanly on the shelf
    let summaries = await index.listSummaries();
    expect(summaries).toHaveLength(2);

    // Simulate external Finder/Explorer folder duplication with colliding project.id!
    const externalCopyDir = path.join(booksRoot, 'Summer-Trip-Manual-Backup');
    await fs.cp(saved.folderPath, externalCopyDir, { recursive: true });

    const freshIndex = new BookIndex(booksRoot);
    summaries = await freshIndex.listSummaries();
    expect(summaries).toHaveLength(3);
    const uniqueIds = new Set(summaries.map((s) => s.id));
    expect(uniqueIds.size).toBe(3); // Zero shadowing!
  });
});
