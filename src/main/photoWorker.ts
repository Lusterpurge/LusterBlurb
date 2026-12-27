import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parentPort } from 'node:worker_threads';
import sharp from 'sharp';
import exifr from 'exifr';
import heicConvert from 'heic-convert';
import type { PhotoAsset, PreviewQuality } from '../shared/types';

// Kept inline so the unpacked worker_threads script has zero relative ./projectStore dependency inside app.asar
const PHOTOS_DIR = 'photos';
const PREVIEWS_DIR = 'previews';
const THUMBNAILS_DIR = 'thumbnails';

// Prevent libvips from holding file handles open on Windows or oversubscribing cores across worker threads
sharp.cache(false);
sharp.concurrency(1);

export const THUMBNAIL_MAX_DIM = 400;

export const PREVIEW_QUALITY_PRESETS: Record<
  PreviewQuality,
  { maxDim: number; quality: number; label: string }
> = {
  performance: { maxDim: 1024, quality: 78, label: 'Best Performance (1024px)' },
  balanced: { maxDim: 1600, quality: 84, label: 'Balanced (1600px)' },
  high: { maxDim: 2400, quality: 88, label: 'Best Quality (2400px)' },
};

const HEIC_EXTENSIONS = new Set(['.heic', '.heif']);

export interface ImportWorkerTask {
  kind: 'import';
  taskId: number;
  bookFolderPath: string;
  sourceFilePath: string;
  previewQuality: PreviewQuality;
  relativeFolder?: string;
}

export interface RebuildPreviewWorkerTask {
  kind: 'rebuild-preview';
  taskId: number;
  bookFolderPath: string;
  photoId: string;
  quarantinedFile: string;
  previewQuality: PreviewQuality;
}

export type PhotoWorkerTask = ImportWorkerTask | RebuildPreviewWorkerTask;

export interface PhotoWorkerResponse {
  taskId: number;
  ok: boolean;
  asset?: PhotoAsset;
  previewFile?: string;
  error?: string;
}

/**
 * Streams SHA-256 directly from disk so 20+ MB raw camera files don't need full RAM buffers just to hash.
 */
function computeFileSha256Streaming(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function readHeaderSlice(filePath: string, maxBytes = 65536): Promise<Buffer> {
  const fh = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(maxBytes);
    const { bytesRead } = await fh.read(buf, 0, maxBytes, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await fh.close();
  }
}

async function extractDateTakenIso(filePath: string): Promise<string | null> {
  try {
    // Pass a bounded 64 KB header buffer so exifr never opens/leaks Node FileHandles
    const headerBuf = await readHeaderSlice(filePath, 65536);
    const exif = await exifr.parse(headerBuf, ['DateTimeOriginal', 'CreateDate']);
    const dt: unknown = exif?.DateTimeOriginal ?? exif?.CreateDate;
    if (dt instanceof Date && !Number.isNaN(dt.getTime())) {
      return dt.toISOString();
    }
    if (typeof dt === 'string') {
      const parsed = new Date(dt);
      if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
    }
  } catch {
    // EXIF missing or unreadable; fall back to file mtime
  }

  try {
    const stat = await fs.stat(filePath);
    return stat.mtime.toISOString();
  } catch {
    return null;
  }
}

async function decodeHeicToJpegBuffer(sourceFilePath: string): Promise<Buffer> {
  const rawBuffer = await fs.readFile(sourceFilePath);
  try {
    const meta = await sharp(rawBuffer).metadata();
    if (meta.width && meta.height) {
      return await sharp(rawBuffer).rotate().jpeg({ quality: 95 }).toBuffer();
    }
  } catch {
    // Fall through to pure-JS/WASM heic-convert
  }

  const converted = await heicConvert({
    buffer: rawBuffer,
    format: 'JPEG',
    quality: 0.95,
  });
  return Buffer.isBuffer(converted) ? converted : Buffer.from(converted);
}

export async function processPhotoImportTask(task: ImportWorkerTask): Promise<PhotoAsset> {
  const { bookFolderPath, sourceFilePath, previewQuality } = task;
  const ext = path.extname(sourceFilePath).toLowerCase();
  const isHeic = HEIC_EXTENSIONS.has(ext);
  const preset = PREVIEW_QUALITY_PRESETS[previewQuality] ?? PREVIEW_QUALITY_PRESETS.balanced;

  const photosDir = path.join(bookFolderPath, PHOTOS_DIR);
  const previewsDir = path.join(bookFolderPath, PREVIEWS_DIR);
  const thumbsDir = path.join(bookFolderPath, THUMBNAILS_DIR);
  await Promise.all([
    fs.mkdir(photosDir, { recursive: true }),
    fs.mkdir(previewsDir, { recursive: true }),
    fs.mkdir(thumbsDir, { recursive: true }),
  ]);

  const [contentHash, dateTakenIso] = await Promise.all([
    computeFileSha256Streaming(sourceFilePath),
    extractDateTakenIso(sourceFilePath),
  ]);

  const id = `photo_${crypto.randomUUID().slice(0, 12)}`;
  const originalName = path.basename(sourceFilePath);
  const storedExt = isHeic ? '.jpg' : ext;
  const quarantinedRel = `${PHOTOS_DIR}/${id}${storedExt}`;
  const previewRel = `${PREVIEWS_DIR}/${id}.webp`;
  const thumbnailRel = `${THUMBNAILS_DIR}/${id}.webp`;

  const quarantinedAbs = path.join(bookFolderPath, quarantinedRel);
  const previewAbs = path.join(bookFolderPath, previewRel);
  const thumbnailAbs = path.join(bookFolderPath, thumbnailRel);

  let sharpInput: string | Buffer = quarantinedAbs;
  if (isHeic) {
    const jpegBuf = await decodeHeicToJpegBuffer(sourceFilePath);
    await fs.writeFile(quarantinedAbs, jpegBuf);
    sharpInput = jpegBuf;
  } else {
    await fs.copyFile(sourceFilePath, quarantinedAbs);
  }

  // Read oriented dimensions once
  const meta = await sharp(sharpInput).metadata();
  const swapsAxes =
    meta.orientation !== undefined && meta.orientation >= 5 && meta.orientation <= 8;
  const widthPx = (swapsAxes ? meta.height : meta.width) ?? 0;
  const heightPx = (swapsAxes ? meta.width : meta.height) ?? 0;

  // Generate medium preview (1024/1600/2400px) and fast 400px thumbnail from a single rotated pipeline
  const basePipeline = sharp(sharpInput).rotate();
  await Promise.all([
    basePipeline
      .clone()
      .resize({
        width: preset.maxDim,
        height: preset.maxDim,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: preset.quality })
      .toFile(previewAbs),
    basePipeline
      .clone()
      .resize({
        width: THUMBNAIL_MAX_DIM,
        height: THUMBNAIL_MAX_DIM,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toFile(thumbnailAbs),
  ]);

  return {
    id,
    originalName,
    quarantinedFile: quarantinedRel,
    previewFile: previewRel,
    thumbnailFile: thumbnailRel,
    contentHash,
    widthPx,
    heightPx,
    dateTakenIso,
    importedAtIso: new Date().toISOString(),
    ...(task.relativeFolder ? { relativeFolder: task.relativeFolder } : {}),
  };
}

export async function processRebuildPreviewTask(
  task: RebuildPreviewWorkerTask
): Promise<string> {
  const preset =
    PREVIEW_QUALITY_PRESETS[task.previewQuality] ?? PREVIEW_QUALITY_PRESETS.balanced;
  const previewsDir = path.join(task.bookFolderPath, PREVIEWS_DIR);
  await fs.mkdir(previewsDir, { recursive: true });

  const sourceAbs = path.join(task.bookFolderPath, task.quarantinedFile);
  const previewRel = `${PREVIEWS_DIR}/${task.photoId}.webp`;
  const previewAbs = path.join(task.bookFolderPath, previewRel);

  await sharp(sourceAbs)
    .rotate()
    .resize({
      width: preset.maxDim,
      height: preset.maxDim,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: preset.quality })
    .toFile(previewAbs);

  return previewRel;
}

// Worker thread message loop when spawned via worker_threads
if (parentPort) {
  const port = parentPort;
  port.on('message', async (task: PhotoWorkerTask) => {
    try {
      if (task.kind === 'import') {
        const asset = await processPhotoImportTask(task);
        const resp: PhotoWorkerResponse = { taskId: task.taskId, ok: true, asset };
        port.postMessage(resp);
      } else {
        const previewFile = await processRebuildPreviewTask(task);
        const resp: PhotoWorkerResponse = { taskId: task.taskId, ok: true, previewFile };
        port.postMessage(resp);
      }
    } catch (err) {
      const resp: PhotoWorkerResponse = {
        taskId: task.taskId,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
      port.postMessage(resp);
    }
  });
}
