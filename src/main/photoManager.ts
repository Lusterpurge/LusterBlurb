import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import exifr from 'exifr';
import heicConvert from 'heic-convert';
import type { PhotoAsset } from '../shared/types';
import { sortPhotosChronologically } from '../shared/blurbSpecs';
import { PHOTOS_DIR, THUMBNAILS_DIR } from './projectStore';

// Prevent libvips from holding file handles open on Windows
sharp.cache(false);

export const SUPPORTED_IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.tif',
  '.tiff',
  '.heic',
  '.heif',
]);

const HEIC_EXTENSIONS = new Set(['.heic', '.heif']);
const THUMBNAIL_MAX_DIM = 400;

export function isSupportedImageFile(filePath: string): boolean {
  return SUPPORTED_IMAGE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

async function computeSha256(buffer: Buffer): Promise<string> {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function extractDateTakenIso(filePath: string, buffer: Buffer): Promise<string | null> {
  try {
    const exif = await exifr.parse(buffer, ['DateTimeOriginal', 'CreateDate']);
    const dt: unknown = exif?.DateTimeOriginal ?? exif?.CreateDate;
    if (dt instanceof Date && !Number.isNaN(dt.getTime())) {
      return dt.toISOString();
    }
    if (typeof dt === 'string') {
      const parsed = new Date(dt);
      if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
    }
  } catch {
    // EXIF not present or unreadable; fall back to file mtime
  }

  try {
    const stat = await fs.stat(filePath);
    return stat.mtime.toISOString();
  } catch {
    return null;
  }
}

async function decodeImageBufferIfHeic(
  buffer: Buffer,
  ext: string
): Promise<{ decodedBuffer: Buffer; convertedToJpeg: boolean }> {
  if (!HEIC_EXTENSIONS.has(ext)) {
    return { decodedBuffer: buffer, convertedToJpeg: false };
  }

  // Try sharp natively first (works if libvips has HEVC support)
  try {
    const meta = await sharp(buffer).metadata();
    if (meta.width && meta.height) {
      const jpegBuf = await sharp(buffer).rotate().jpeg({ quality: 95 }).toBuffer();
      return { decodedBuffer: jpegBuf, convertedToJpeg: true };
    }
  } catch {
    // Fall through to pure-JS/WASM heic-convert
  }

  const converted = await heicConvert({
    buffer,
    format: 'JPEG',
    quality: 0.95,
  });

  const outBuf = Buffer.isBuffer(converted) ? converted : Buffer.from(converted);
  return { decodedBuffer: outBuf, convertedToJpeg: true };
}

/**
 * Imports a single image into the book's quarantined photos/ folder,
 * generates a fast 400px WebP thumbnail, extracts EXIF date & dimensions,
 * and computes SHA-256 for duplicate detection.
 */
export async function importSinglePhoto(
  bookFolderPath: string,
  sourceFilePath: string
): Promise<PhotoAsset> {
  const ext = path.extname(sourceFilePath).toLowerCase();
  if (!SUPPORTED_IMAGE_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported image format: ${ext}`);
  }

  const photosDir = path.join(bookFolderPath, PHOTOS_DIR);
  const thumbsDir = path.join(bookFolderPath, THUMBNAILS_DIR);
  await Promise.all([
    fs.mkdir(photosDir, { recursive: true }),
    fs.mkdir(thumbsDir, { recursive: true }),
  ]);

  const rawBuffer = await fs.readFile(sourceFilePath);
  const contentHash = await computeSha256(rawBuffer);
  const dateTakenIso = await extractDateTakenIso(sourceFilePath, rawBuffer);

  const { decodedBuffer, convertedToJpeg } = await decodeImageBufferIfHeic(rawBuffer, ext);

  const id = `photo_${crypto.randomUUID().slice(0, 12)}`;
  const originalName = path.basename(sourceFilePath);
  const storedExt = convertedToJpeg ? '.jpg' : ext;
  const quarantinedRel = `${PHOTOS_DIR}/${id}${storedExt}`;
  const thumbnailRel = `${THUMBNAILS_DIR}/${id}.webp`;

  const quarantinedAbs = path.join(bookFolderPath, quarantinedRel);
  const thumbnailAbs = path.join(bookFolderPath, thumbnailRel);

  // Store quarantined full-resolution image
  if (convertedToJpeg) {
    await fs.writeFile(quarantinedAbs, decodedBuffer);
  } else {
    await fs.copyFile(sourceFilePath, quarantinedAbs);
  }

  // Read oriented dimensions and generate fast WebP thumbnail
  const pipeline = sharp(decodedBuffer).rotate();
  const meta = await pipeline.metadata();

  // When EXIF orientation is 5, 6, 7, or 8, width and height are swapped after .rotate()
  const swapsAxes = meta.orientation !== undefined && meta.orientation >= 5 && meta.orientation <= 8;
  const widthPx = (swapsAxes ? meta.height : meta.width) ?? 0;
  const heightPx = (swapsAxes ? meta.width : meta.height) ?? 0;

  await sharp(decodedBuffer)
    .rotate()
    .resize({
      width: THUMBNAIL_MAX_DIM,
      height: THUMBNAIL_MAX_DIM,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toFile(thumbnailAbs);

  return {
    id,
    originalName,
    quarantinedFile: quarantinedRel,
    thumbnailFile: thumbnailRel,
    contentHash,
    widthPx,
    heightPx,
    dateTakenIso,
    importedAtIso: new Date().toISOString(),
  };
}

/**
 * Imports an explicit list of image files into a book project.
 */
export async function importPhotoFiles(
  bookFolderPath: string,
  filePaths: string[]
): Promise<PhotoAsset[]> {
  const validFiles = filePaths.filter(isSupportedImageFile);
  const imported: PhotoAsset[] = [];

  for (const filePath of validFiles) {
    try {
      const asset = await importSinglePhoto(bookFolderPath, filePath);
      imported.push(asset);
    } catch (err) {
      console.error(`[LusterBlurb] Failed to import photo ${filePath}:`, err);
    }
  }

  return sortPhotosChronologically(imported);
}

/**
 * Scans a directory (non-recursively by default, optionally recursive) and imports all supported images.
 */
export async function importPhotosFromDirectory(
  bookFolderPath: string,
  sourceDirPath: string,
  recursive = false
): Promise<PhotoAsset[]> {
  const collected: string[] = [];

  async function walk(dir: string): Promise<void> {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue; // Skip hidden macOS/Windows files
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory() && recursive) {
        await walk(fullPath);
      } else if (entry.isFile() && isSupportedImageFile(fullPath)) {
        collected.push(fullPath);
      }
    }
  }

  await walk(sourceDirPath);
  return importPhotoFiles(bookFolderPath, collected);
}

/**
 * Returns a map of contentHash -> count across a book's photos so the UI can badge duplicates.
 */
export function findDuplicatePhotoIds(photos: PhotoAsset[]): Set<string> {
  const hashCounts = new Map<string, number>();
  for (const p of photos) {
    hashCounts.set(p.contentHash, (hashCounts.get(p.contentHash) ?? 0) + 1);
  }
  const duplicateIds = new Set<string>();
  for (const p of photos) {
    if ((hashCounts.get(p.contentHash) ?? 0) > 1) {
      duplicateIds.add(p.id);
    }
  }
  return duplicateIds;
}
