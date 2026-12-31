import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { BookIndex } from '../src/main/bookIndex';
import { SaveQueue } from '../src/main/saveQueue';
import { AUTOSAVE_FILENAME, BACKUPS_DIR } from '../src/main/projectStore';

function makePortableBook(id: string, title: string, caption = 'Initial'): Record<string, unknown> {
  return {
    id,
    title,
    subtitle: 'Portable Test',
    author: 'Mom',
    formatId: '10x8',
    coverType: 'hardcover-dust-jacket',
    paperType: 'proline-uncoated',
    themeId: 'modern-gallery',
    latestEditionNumber: 0,
    createdAt: '2026-12-19T00:00:00Z',
    updatedAt: '2026-12-19T00:00:00Z',
    photos: [
      {
        id: 'ph_1',
        filename: 'summer.jpg',
        src: 'luster-media://local?book=C%3A%5COldDrive%5CPhotoBooks%5CBook&file=photos%2Fph_1.jpg',
        previewSrc:
          'luster-media://local?book=C%3A%5COldDrive%5CPhotoBooks%5CBook&file=previews%2Fph_1.webp',
        thumbnailSrc:
          'luster-media://local?book=C%3A%5COldDrive%5CPhotoBooks%5CBook&file=thumbnails%2Fph_1.webp',
        widthPx: 4000,
        heightPx: 3000,
        takenAt: '2026-07-01T10:00:00Z',
        fileHash: 'hash_summer',
      },
    ],
    cover: { frontPhotoId: 'ph_1', backPhotoId: null, backBlurb: '', spineText: title },
    pages: [
      {
        id: 'p_1',
        section: 'body',
        templateId: 'body-1-framed-caption',
        background: { mode: 'theme-default' },
        pageNumber: { visible: true, pinOnTop: false },
        strips: { headerEnabled: false, headerText: '', footerEnabled: false, footerText: '', siderEnabled: false, siderText: '' },
        elements: [
          {
            id: 't_1',
            type: 'text',
            rect: { x: 1, y: 1, width: 4, height: 1 },
            content: caption,
            fontFamily: 'Inter',
            fontSizePt: 11,
            bold: false,
            italic: false,
            underline: false,
            align: 'left',
            color: '#111111',
          },
        ],
      },
    ],
    spannedPhotos: [],
    customLayouts: [],
    customFonts: [],
  };
}

describe('.booksmith Format, Relative Paths & Manual Save / Temp Autosave Split', () => {
  let tmpRoot: string;
  let booksRoot: string;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'booksmith-msave-'));
    booksRoot = path.join(tmpRoot, 'PhotoBooks');
    await fs.mkdir(booksRoot, { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it('writes a human-recognizable .booksmith file with strictly relative photo paths and re-hydrates dynamically on load', async () => {
    const index = new BookIndex(booksRoot);
    const queue = new SaveQueue(index);

    const book = makePortableBook('book-port-1', 'Autumn in Kyoto');
    const saved = await queue.manualSave('book-port-1', 'Autumn in Kyoto', book);

    expect(path.basename(saved.saveFilePath)).toBe('Autumn-in-Kyoto.booksmith');

    // On-disk JSON must NOT contain the old absolute drive path!
    const rawOnDisk = await fs.readFile(saved.saveFilePath, 'utf-8');
    expect(rawOnDisk).not.toContain('OldDrive');
    expect(rawOnDisk).toContain('"photos/ph_1.jpg"');
    expect(rawOnDisk).toContain('"previews/ph_1.webp"');
    expect(rawOnDisk).toContain('"thumbnails/ph_1.webp"');

    // Loading dynamically points luster-media:// to the current folderPath
    const loaded = await queue.loadBookSafe('book-port-1');
    const loadedPhoto = (loaded!.project.photos as Array<{ src: string }>)[0];
    const parsedUrl = new URL(loadedPhoto.src);
    expect(parsedUrl.protocol).toBe('luster-media:');
    expect(parsedUrl.searchParams.get('book')).toBe(saved.folderPath);
    expect(parsedUrl.searchParams.get('file')).toBe('photos/ph_1.jpg');

    // Relinking to a different photo library folder works cleanly
    const relinked = await queue.relinkPhotoLibrary('book-port-1', 'D:\\External\\KyotoPhotos');
    const relinkedPhoto = (relinked!.photos as Array<{ src: string }>)[0];
    expect(relinkedPhoto.src).toContain(encodeURIComponent('D:\\External\\KyotoPhotos'));
  });

  it('keeps temporary autosave strictly separate from .booksmith and clears it on manual save or clean discard', async () => {
    const index = new BookIndex(booksRoot);
    const queue = new SaveQueue(index);

    const initial = makePortableBook('book-split-1', 'Coastal Walk', 'Official Saved Caption');
    const saved = await queue.manualSave('book-split-1', 'Coastal Walk', initial);

    // Trigger temporary autosave with unsaved edits
    const edited = makePortableBook('book-split-1', 'Coastal Walk', 'Unsaved Autosave Caption');
    await queue.writeTempAutosave('book-split-1', 'Coastal Walk', edited);

    // Official .booksmith file MUST remain completely untouched!
    const onDiskJson = await fs.readFile(saved.saveFilePath, 'utf-8');
    expect(onDiskJson).toContain('Official Saved Caption');
    expect(onDiskJson).not.toContain('Unsaved Autosave Caption');

    // Reloading detects pending autosave recovery from unexpected quit
    const loadedWithRecovery = await queue.loadBookSafe('book-split-1');
    expect(loadedWithRecovery?.hasAutosaveRecovery).toBe(true);
    expect(loadedWithRecovery?.autosaveMeta?.title).toBe('Coastal Walk');

    // Recovering gives the unsaved edits
    const recovered = await queue.recoverAutosave('book-split-1');
    const recText = ((recovered!.project.pages as Array<{ elements: Array<{ content: string }> }>)[0]
      .elements[0].content);
    expect(recText).toBe('Unsaved Autosave Caption');

    // Clean manual save updates .booksmith and deletes autosave.json.gz
    await queue.manualSave('book-split-1', 'Coastal Walk', edited);
    await expect(
      fs.access(path.join(saved.folderPath, BACKUPS_DIR, AUTOSAVE_FILENAME))
    ).rejects.toThrow();

    const loadedClean = await queue.loadBookSafe('book-split-1');
    expect(loadedClean?.hasAutosaveRecovery).toBe(false);

    // Writing another temp autosave then simulating "Don't Save" clears it cleanly
    await queue.writeTempAutosave('book-split-1', 'Coastal Walk', initial);
    await queue.clearTempAutosave('book-split-1');
    const loadedAfterDiscard = await queue.loadBookSafe('book-split-1');
    expect(loadedAfterDiscard?.hasAutosaveRecovery).toBe(false);
  });

  it('retains strictly the 3 most recent manual saves per version scope without touching Editions', async () => {
    const index = new BookIndex(booksRoot);
    const queue = new SaveQueue(index, { maxManualSavesPerVersion: 3 });

    const base = makePortableBook('book-ret-1', 'Recipe Book');

    // 5 manual saves on pre-publish draft (versionScope = 0) -> only 3 kept!
    for (let i = 1; i <= 5; i++) {
      await queue.manualSave('book-ret-1', 'Recipe Book', makePortableBook('book-ret-1', 'Recipe Book', `Draft ${i}`));
      await new Promise((r) => setTimeout(r, 12));
    }

    // Publish Edition 1 -> active versionScope moves to 2 (Ed. 2 Draft)
    const ed1 = await queue.publishEdition('book-ret-1', 'First published edition', base);

    // 5 manual saves on Ed. 2 Draft (versionScope = 2) -> only 3 kept for scope 2, 3 still kept for scope 0!
    for (let i = 1; i <= 5; i++) {
      await queue.manualSave('book-ret-1', 'Recipe Book', {
        ...ed1.project,
        subtitle: `Ed2 save ${i}`,
      });
      await new Promise((r) => setTimeout(r, 12));
    }

    const versions = await queue.listVersions('book-ret-1');
    const editions = versions.filter((v) => v.kind === 'edition');
    const scope0Manual = versions.filter((v) => v.kind === 'manual' && v.versionScope === 0);
    const scope2Manual = versions.filter((v) => v.kind === 'manual' && v.versionScope === 2);

    expect(editions).toHaveLength(1);
    expect(scope0Manual).toHaveLength(3);
    expect(scope2Manual).toHaveLength(3);
  });

  it('keeps staged photo folder mapped across listSummaries()/hydrate(true) before first save', async () => {
    const index = new BookIndex(booksRoot);
    const queue = new SaveQueue(index);

    // 1. User imports photos during Setup before .booksmith or summary.json exists
    const stagedFolder = await index.resolveOrCreateFolder('draft-mac-1', 'Autumn Trip');
    await fs.writeFile(path.join(stagedFolder, 'photos', 'photo_a.jpg'), Buffer.from('jpg-a'));
    await fs.writeFile(path.join(stagedFolder, 'previews', 'photo_a.webp'), Buffer.from('prev-a'));
    await fs.writeFile(
      path.join(stagedFolder, 'thumbnails', 'photo_a.webp'),
      Buffer.from('thumb-a')
    );

    // 2. Bookshelf refresh triggers hydrate(true) before first save
    await index.listSummaries();

    // 3. First manualSave must reuse the exact same folder (no Autumn-Trip-2 orphan!)
    const stagedUrl = (rel: string) =>
      `luster-media://local?${new URLSearchParams({ book: stagedFolder, file: rel }).toString()}`;
    const saved = await queue.manualSave('draft-mac-1', 'Autumn Trip', {
      id: 'draft-mac-1',
      title: 'Autumn Trip',
      subtitle: '',
      updatedAt: new Date().toISOString(),
      pages: [{ id: 'p1', elements: [] }],
      photos: [
        {
          id: 'ph-a',
          filename: 'IMG_001.jpg',
          quarantinedFile: 'photos/photo_a.jpg',
          src: stagedUrl('photos/photo_a.jpg'),
          previewSrc: stagedUrl('previews/photo_a.webp'),
          thumbnailSrc: stagedUrl('thumbnails/photo_a.webp'),
        },
      ],
    });

    expect(path.resolve(saved.folderPath)).toBe(path.resolve(stagedFolder));

    // 4. Simulate exiting and reopening in a fresh BookIndex/SaveQueue
    const freshIndex = new BookIndex(booksRoot);
    const freshQueue = new SaveQueue(freshIndex);
    const reloaded = await freshQueue.loadBookSafe('draft-mac-1');
    expect(reloaded).not.toBeNull();
    const reloadedPhoto = (reloaded!.project.photos as Array<Record<string, string>>)[0];
    const parsed = new URL(reloadedPhoto.src);
    const resolvedDiskFile = path.resolve(
      parsed.searchParams.get('book')!,
      parsed.searchParams.get('file')!
    );
    await expect(fs.access(resolvedDiskFile)).resolves.toBeUndefined();
  });

  it('adopts external luster-media photo files into the book folder before stripping URLs on save', async () => {
    const index = new BookIndex(booksRoot);
    const queue = new SaveQueue(index);

    // Simulate photos quarantined in a separate staging folder
    const externalFolder = path.join(booksRoot, 'Legacy-Staging-Folder');
    await fs.mkdir(path.join(externalFolder, 'photos'), { recursive: true });
    await fs.mkdir(path.join(externalFolder, 'previews'), { recursive: true });
    await fs.mkdir(path.join(externalFolder, 'thumbnails'), { recursive: true });
    await fs.writeFile(path.join(externalFolder, 'photos', 'photo_ext.jpg'), Buffer.from('ext-jpg'));
    await fs.writeFile(
      path.join(externalFolder, 'previews', 'photo_ext.webp'),
      Buffer.from('ext-prev')
    );
    await fs.writeFile(
      path.join(externalFolder, 'thumbnails', 'photo_ext.webp'),
      Buffer.from('ext-thumb')
    );

    const extUrl = (rel: string) =>
      `luster-media://local?${new URLSearchParams({ book: externalFolder, file: rel }).toString()}`;

    const saved = await queue.manualSave('book-adopt-1', 'Adopted Book', {
      id: 'book-adopt-1',
      title: 'Adopted Book',
      subtitle: '',
      updatedAt: new Date().toISOString(),
      pages: [{ id: 'p1', elements: [] }],
      photos: [
        {
          id: 'ph-ext',
          filename: 'IMG_EXT.jpg',
          quarantinedFile: 'photos/photo_ext.jpg',
          src: extUrl('photos/photo_ext.jpg'),
          previewSrc: extUrl('previews/photo_ext.webp'),
          thumbnailSrc: extUrl('thumbnails/photo_ext.webp'),
        },
      ],
    });

    // Verify all 3 tiers were copied into the saved book's own folder
    await expect(
      fs.readFile(path.join(saved.folderPath, 'photos', 'photo_ext.jpg'), 'utf-8')
    ).resolves.toBe('ext-jpg');
    await expect(
      fs.readFile(path.join(saved.folderPath, 'previews', 'photo_ext.webp'), 'utf-8')
    ).resolves.toBe('ext-prev');
    await expect(
      fs.readFile(path.join(saved.folderPath, 'thumbnails', 'photo_ext.webp'), 'utf-8')
    ).resolves.toBe('ext-thumb');

    // Reloading in a fresh session points to saved.folderPath and resolves cleanly on disk
    const freshQueue = new SaveQueue(new BookIndex(booksRoot));
    const reloaded = await freshQueue.loadBookSafe('book-adopt-1');
    const reloadedPhoto = (reloaded!.project.photos as Array<Record<string, string>>)[0];
    const parsed = new URL(reloadedPhoto.thumbnailSrc);
    expect(path.resolve(parsed.searchParams.get('book')!)).toBe(path.resolve(saved.folderPath));
    await expect(
      fs.access(path.resolve(parsed.searchParams.get('book')!, parsed.searchParams.get('file')!))
    ).resolves.toBeUndefined();
  });
});
