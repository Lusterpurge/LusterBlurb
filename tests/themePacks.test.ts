import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {
  getAllColorPalettes,
  getAllFontPacks,
  getAllTemplateFamilies,
  legacyThemeIdToSelection,
  registerThemePack,
  resolveBookTheme,
} from '@shared/themePacks';
import { importPhotosFromDirectory } from '../src/main/photoManager';

describe('Milestone A: Extensible 3-Axis Theme Packs & Recursive Folder Import', () => {
  let tmpRoot: string;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'booksmith-m1-'));
  });

  afterEach(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it('loads bundled JSON Theme Pack with 3 mix-and-match axes and supports dynamic pack registration', () => {
    expect(getAllFontPacks().length).toBeGreaterThanOrEqual(6);
    expect(getAllColorPalettes().length).toBeGreaterThanOrEqual(10);
    expect(getAllTemplateFamilies().map((f) => f.id)).toEqual(
      expect.arrayContaining(['modern', 'rounded', 'cute', 'text-heavy', 'no-text'])
    );

    const mixed = resolveBookTheme({
      fontPackId: 'handcrafted-journal',
      colorPaletteId: 'sage-botanical',
      templateFamilyId: 'cute',
      customColors: { accent: '#FF3366' },
    });

    expect(mixed.captionFont).toBe('Caveat');
    expect(mixed.pageBg).toBe('#F6F8F5');
    expect(mixed.accent).toBe('#FF3366');
    expect(mixed.defaultCornerRadiusIn).toBe(0.2);

    // Register a new future update Theme Pack dynamically
    registerThemePack({
      packId: 'holiday-bonus-v1',
      packName: 'Holiday Bonus Pack',
      packVersion: '1.0.0',
      fontPacks: [],
      colorPalettes: [
        {
          id: 'winter-pine',
          name: 'Winter Pine',
          pageBg: '#F4F7F5',
          coverBg: '#163020',
          coverText: '#FFFFFF',
          textPrimary: '#111F16',
          textMuted: '#4A5D50',
          accent: '#B91C1C',
          borderDefault: '#CBD5CE',
        },
      ],
      templateFamilies: [],
    });

    expect(getAllColorPalettes().some((c) => c.id === 'winter-pine')).toBe(true);
    expect(legacyThemeIdToSelection('midnight-studio').colorPaletteId).toBe('midnight-charcoal');
  });

  it('recursively imports subfolders and preserves relativeFolder on each PhotoAsset', async () => {
    const bookDir = path.join(tmpRoot, 'Book');
    const srcRoot = path.join(tmpRoot, 'TripPhotos');
    const subA = path.join(srcRoot, 'Day 1 - Venice');
    const subB = path.join(srcRoot, 'Day 2 - Florence', 'Evening');
    await fs.mkdir(bookDir, { recursive: true });
    await fs.mkdir(subA, { recursive: true });
    await fs.mkdir(subB, { recursive: true });

    await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 200, g: 140, b: 90 } },
    })
      .jpeg()
      .toFile(path.join(subA, 'canal.jpg'));

    await sharp({
      create: { width: 600, height: 800, channels: 3, background: { r: 80, g: 120, b: 190 } },
    })
      .jpeg()
      .toFile(path.join(subB, 'duomo.jpg'));

    const imported = await importPhotosFromDirectory(bookDir, srcRoot, true);
    expect(imported).toHaveLength(2);

    const byName = new Map(imported.map((p) => [p.originalName, p]));
    expect(byName.get('canal.jpg')?.relativeFolder).toBe('Day 1 - Venice');
    expect(byName.get('duomo.jpg')?.relativeFolder).toBe('Day 2 - Florence/Evening');
  });
});
