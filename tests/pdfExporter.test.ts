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

    // Verify real TrueType font embedding (Blurb requirement: /FontFile2 streams present)
    expect(interiorRaw.includes(Buffer.from('/FontFile2'))).toBe(true);
    expect(coverRaw.includes(Buffer.from('/FontFile2'))).toBe(true);
  });

  it('copies built-in demo photos into book photos/ folder and emits export progress', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'booksmith-demo-pdf-'));
    tempDirs.push(dir);

    const progressStages: string[] = [];
    const project: PdfExportProject = {
      id: 'bk-demo-test',
      title: 'Pacific Light Demo',
      subtitle: 'Bundled Asset Test',
      author: 'BookSmith',
      formatId: '10x8',
      coverType: 'hardcover-dust-jacket',
      paperType: 'proline-uncoated',
      themeId: 'modern-gallery',
      photos: [
        {
          id: 'demo-coast',
          filename: 'IMG_4012_SeaStacks_Sunrise.jpg',
          src: '/src/renderer/assets/images/coastal_cliff_sunrise_1797579433644.jpg',
          widthPx: 6000,
          heightPx: 3375,
        },
      ],
      cover: {
        frontPhotoId: 'demo-coast',
        backBlurb: 'Bundled demo photo test.',
      },
      coverOverride: { enabled: false },
      pages: [
        {
          id: 'p1',
          section: 'body',
          elements: [
            {
              id: 'el-photo',
              type: 'photo',
              rect: { x: 0.5, y: 0.5, width: 9.0, height: 6.5 },
              photoId: 'demo-coast',
              cornerRadiusIn: 0.2,
              borderWidthIn: 0.05,
              borderColor: '#FFFFFF',
            },
            {
              id: 'el-title',
              type: 'text',
              rect: { x: 0.5, y: 7.1, width: 9.0, height: 0.6 },
              content: 'Fraunces Heading · Embedded TTF Test',
              fontFamily: 'Fraunces',
              fontSizePt: 18,
              bold: true,
              align: 'center',
              color: '#1C1917',
            },
          ],
        },
      ],
    };

    const result = await exportBlurbPdfs(dir, project, {
      onProgress: (p) => progressStages.push(p.stage),
    });

    // Built-in demo image must have been copied into <bookFolder>/photos/
    const copiedPath = path.join(dir, 'photos', 'IMG_4012_SeaStacks_Sunrise.jpg');
    const stat = await fs.stat(copiedPath);
    expect(stat.size).toBeGreaterThan(100_000);

    // Exported PDFs must contain embedded JPEG image data (/DCTDecode) and embedded TTF (/FontFile2)
    const interiorRaw = await fs.readFile(result.interiorPdfPath);
    expect(interiorRaw.includes(Buffer.from('/DCTDecode'))).toBe(true);
    expect(interiorRaw.includes(Buffer.from('/FontFile2'))).toBe(true);

    expect(progressStages).toContain('preparing');
    expect(progressStages).toContain('interior');
    expect(progressStages).toContain('cover');
    expect(progressStages).toContain('done');

    // Re-exporting must archive previous PDFs in exports/previous-exports/ rather than overwriting
    await exportBlurbPdfs(dir, project);
    const archived = await fs.readdir(path.join(dir, 'exports', 'previous-exports'));
    expect(archived.some((f) => f.includes('interior') && f.endsWith('.pdf'))).toBe(true);
    expect(archived.some((f) => f.includes('cover') && f.endsWith('.pdf'))).toBe(true);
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
