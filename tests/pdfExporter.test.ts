import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { exportBlurbPdfs, type PdfExportProject } from '../src/main/pdfExporter';

const tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('Phase 5: Blurb 300 DPI sRGB PDF Exporter', () => {
  it('generates single-page Interior PDF (trim + bleed) and wraparound Dust Jacket Cover PDF with sliced spanned photo', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'booksmith-pdf-'));
    tempDirs.push(dir);

    const photosDir = path.join(dir, 'photos');
    await fs.mkdir(photosDir, { recursive: true });

    // Create a crisp synthetic test image (1200x900 sRGB JPEG)
    const samplePhotoPath = path.join(photosDir, 'test_sample.jpg');
    await sharp({
      create: {
        width: 1200,
        height: 900,
        channels: 3,
        background: { r: 64, g: 128, b: 180 },
      },
    })
      .jpeg({ quality: 90 })
      .toFile(samplePhotoPath);

    const project: PdfExportProject = {
      id: 'bk-pdf-test',
      title: 'Coastal Memories',
      subtitle: 'Autumn 2026',
      author: 'LusterSoft Test',
      formatId: '10x8',
      coverType: 'hardcover-dust-jacket',
      paperType: 'proline-uncoated',
      themeId: 'modern-gallery',
      photos: [
        {
          id: 'ph1',
          filename: 'test_sample.jpg',
          src: 'photos/test_sample.jpg',
          quarantinedFile: 'photos/test_sample.jpg',
          widthPx: 1200,
          heightPx: 900,
        },
      ],
      cover: {
        frontPhotoId: 'ph1',
        backBlurb: 'A quiet journey along the rain-washed coast.',
        spineText: 'Coastal Memories',
      },
      coverOverride: { enabled: false },
      pages: [
        {
          id: 'pg1',
          section: 'body',
          background: { mode: 'solid', color: '#FAF6F0' },
          pageNumber: { visible: true, pinOnTop: false },
          elements: [
            {
              id: 'el1',
              type: 'photo',
              rect: { x: 0.5, y: 0.5, width: 4.0, height: 3.0 },
              photoId: 'ph1',
              zoom: 0.75, // Test sub-100% photo shrinking inside box
              panX: 10,
              panY: 5,
              rotation: 0,
              borderWidthIn: 0.04,
              borderColor: '#FFFFFF',
              cornerRadiusIn: 0.15,
            },
            {
              id: 'tx1',
              type: 'text',
              rect: { x: 0.5, y: 4.0, width: 4.0, height: 1.0 },
              content: 'Smart quotes “hello” — and em-dash wrapping test for Blurb PDF.',
              fontFamily: 'Playfair Display',
              fontSizePt: 12,
              bold: false,
              italic: false,
              align: 'left',
              color: '#1C1917',
              backgroundColor: '#FFFFFF',
              backgroundOpacity: 0.85,
              paddingIn: 0.08,
            },
          ],
        },
        {
          id: 'pg2',
          section: 'body',
          background: { mode: 'theme-default' },
          pageNumber: { visible: true },
          elements: [],
        },
        {
          id: 'pg3',
          section: 'body',
          background: { mode: 'theme-default' },
          pageNumber: { visible: true },
          elements: [],
        },
        {
          id: 'pg4',
          section: 'body',
          background: { mode: 'theme-default' },
          pageNumber: { visible: true },
          elements: [],
        },
      ],
      spannedPhotos: [
        {
          id: 'sp1',
          leftPageId: 'pg2',
          rightPageId: 'pg3',
          rect: { x: 0, y: 0, width: 20, height: 8 },
          photoId: 'ph1',
          zoom: 1,
          panX: 0,
          panY: 0,
          rotation: 0,
        },
      ],
    };

    const result = await exportBlurbPdfs(dir, project);

    expect(result.interiorBytes).toBeGreaterThan(1000);
    expect(result.coverBytes).toBeGreaterThan(1000);

    // Verify Interior PDF structure and exact (trim + bleed) dimensions: 10.25" x 8.25"
    const interiorRaw = await fs.readFile(result.interiorPdfPath);
    const interiorDoc = await PDFDocument.load(interiorRaw);
    expect(interiorDoc.getPageCount()).toBe(4);
    const p1Size = interiorDoc.getPage(0).getSize();
    expect(p1Size.width).toBeCloseTo(10.25 * 72, 1);
    expect(p1Size.height).toBeCloseTo(8.25 * 72, 1);

    // Verify Cover PDF is a single wraparound page including dust jacket flaps
    const coverRaw = await fs.readFile(result.coverPdfPath);
    const coverDoc = await PDFDocument.load(coverRaw);
    expect(coverDoc.getPageCount()).toBe(1);
    const cSize = coverDoc.getPage(0).getSize();
    // Flaps (2 * 3.25) + back (10) + front (10) + spine (>= 0.25) = >= 26.75"
    expect(cSize.width).toBeGreaterThanOrEqual(26.75 * 72 - 1);
    expect(cSize.height).toBeCloseTo(8.25 * 72, 1);
  });

  it('respects manual Blurb Cover Calculator override dimensions', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'booksmith-pdf-ov-'));
    tempDirs.push(dir);

    const result = await exportBlurbPdfs(dir, {
      id: 'bk-ov',
      title: 'Override Test',
      formatId: '8x10',
      coverType: 'hardcover-imagewrap',
      paperType: 'standard',
      photos: [],
      cover: { spineText: 'Override Test' },
      coverOverride: {
        enabled: true,
        spineWidthIn: 0.75,
        totalCoverWidthIn: 18.25,
        totalCoverHeightIn: 10.5,
      },
      pages: [
        { id: 'p1', section: 'body', elements: [] },
        { id: 'p2', section: 'body', elements: [] },
      ],
    });

    const coverDoc = await PDFDocument.load(await fs.readFile(result.coverPdfPath));
    const cSize = coverDoc.getPage(0).getSize();
    expect(cSize.width).toBeCloseTo(18.25 * 72, 1);
    expect(cSize.height).toBeCloseTo(10.5 * 72, 1);
  });
});
