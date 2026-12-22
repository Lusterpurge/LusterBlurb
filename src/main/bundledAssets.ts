import fs from 'node:fs/promises';
import path from 'node:path';
import { PHOTOS_DIR } from './projectStore';

/**
 * Candidate directories where built-in demo / sample pack JPGs live in dev, test, or packaged Electron builds.
 */
function getBundledImageSearchDirs(): string[] {
  const dirs = [
    path.resolve(__dirname, '../../src/renderer/assets/images'),
    path.resolve(__dirname, '../../dist/assets'),
    path.resolve(process.cwd(), 'src/renderer/assets/images'),
    path.resolve(process.cwd(), 'dist/assets'),
  ];
  const resPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (resPath) {
    dirs.push(
      path.join(resPath, 'app.asar.unpacked', 'dist', 'assets'),
      path.join(resPath, 'app', 'dist', 'assets'),
      path.join(resPath, 'dist', 'assets')
    );
  }
  return Array.from(new Set(dirs));
}

/**
 * Candidate directories where bundled OFL TrueType fonts live.
 */
export function getBundledFontsSearchDirs(): string[] {
  const dirs = [
    path.resolve(__dirname, '../../assets/fonts'),
    path.resolve(process.cwd(), 'assets/fonts'),
  ];
  const resPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (resPath) {
    dirs.push(
      path.join(resPath, 'app.asar.unpacked', 'assets', 'fonts'),
      path.join(resPath, 'app', 'assets', 'fonts'),
      path.join(resPath, 'assets', 'fonts')
    );
  }
  return Array.from(new Set(dirs));
}

/**
 * Checks whether a photo `src` string looks like a built-in Vite / bundled studio asset URL.
 */
export function isBundledAssetUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length === 0) return false;
  if (raw.startsWith('luster-media://') || raw.startsWith('data:') || raw.startsWith('blob:')) {
    return false;
  }
  if (raw.startsWith('photos/') || raw.startsWith('previews/') || raw.startsWith('thumbnails/')) {
    return false;
  }
  return (
    raw.includes('/assets/images/') ||
    raw.startsWith('./assets/') ||
    raw.startsWith('/assets/') ||
    raw.startsWith('assets/')
  );
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves a bundled asset URL (e.g. `/src/renderer/assets/images/coastal_cliff_sunrise_1797579433644.jpg`
 * or `./assets/coastal_cliff_sunrise_1797579433644-Ab12Cd34.jpg`) to its actual `.jpg` file on disk.
 */
export async function resolveBundledAssetDiskPath(rawUrl: string): Promise<string | null> {
  const cleanUrl = rawUrl.split('?')[0].split('#')[0];
  const baseName = path.basename(cleanUrl);
  if (!baseName || baseName === '.' || baseName === '..') return null;

  // Vite prod builds append a content hash like `coastal_cliff_sunrise_1797579433644-Bx9k2a1Q.jpg`
  const ext = path.extname(baseName);
  const stem = baseName.slice(0, baseName.length - ext.length);
  const unhashedBaseName = stem.replace(/-[A-Za-z0-9_-]{6,12}$/, '') + ext;

  const candidateNames =
    unhashedBaseName !== baseName ? [baseName, unhashedBaseName] : [baseName];

  for (const dir of getBundledImageSearchDirs()) {
    for (const name of candidateNames) {
      const candidate = path.join(dir, name);
      if (await fileExists(candidate)) {
        return candidate;
      }
    }
    // Also check if a hashed version of `baseName` exists in dist/assets
    try {
      const entries = await fs.readdir(dir);
      const prefix = stem.replace(/-[A-Za-z0-9_-]{6,12}$/, '');
      const match = entries.find(
        (e) => e.startsWith(prefix) && e.toLowerCase().endsWith(ext.toLowerCase())
      );
      if (match) return path.join(dir, match);
    } catch {
      // Directory doesn't exist
    }
  }

  return null;
}

function sanitizeAssetFilename(name: string): string {
  const base = path.basename(name).replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
  return base || 'bundled_photo.jpg';
}

/**
 * Ensures any built-in demo or sample-pack photos referenced by a project are copied into
 * `<bookFolderPath>/photos/` and updated to portable relative `photos/<filename>` paths.
 *
 * Returns `{ project, copiedCount }` — if nothing needed copying, returns the original project untouched.
 */
export async function materializeBundledPhotosInProject(
  bookFolderPath: string,
  project: Record<string, unknown>
): Promise<{ project: Record<string, unknown>; copiedCount: number }> {
  if (!Array.isArray(project.photos) || project.photos.length === 0) {
    return { project, copiedCount: 0 };
  }

  const photosDir = path.join(bookFolderPath, PHOTOS_DIR);
  let copiedCount = 0;
  let mutated = false;

  const updatedPhotos = await Promise.all(
    (project.photos as Array<Record<string, unknown>>).map(async (photo) => {
      // If it already has a valid quarantinedFile in photos/, verify it exists on disk
      const existingRel =
        typeof photo.quarantinedFile === 'string' && photo.quarantinedFile.startsWith('photos/')
          ? photo.quarantinedFile
          : typeof photo.src === 'string' && photo.src.startsWith('photos/')
            ? photo.src
            : null;

      if (existingRel) {
        const existingDisk = path.resolve(bookFolderPath, existingRel);
        if (await fileExists(existingDisk)) {
          return photo;
        }
      }

      // Check if src or thumbnailSrc points to a bundled studio asset
      const bundledUrl = isBundledAssetUrl(photo.src)
        ? photo.src
        : isBundledAssetUrl(photo.thumbnailSrc)
          ? photo.thumbnailSrc
          : null;

      if (!bundledUrl) return photo;

      const sourceDiskPath = await resolveBundledAssetDiskPath(bundledUrl);
      if (!sourceDiskPath) return photo;

      await fs.mkdir(photosDir, { recursive: true });

      const preferredName = sanitizeAssetFilename(
        typeof photo.filename === 'string' && photo.filename.trim().length > 0
          ? photo.filename
          : path.basename(sourceDiskPath)
      );
      const destDiskPath = path.join(photosDir, preferredName);

      if (!(await fileExists(destDiskPath))) {
        await fs.copyFile(sourceDiskPath, destDiskPath);
        copiedCount += 1;
      }

      const relPath = `${PHOTOS_DIR}/${preferredName}`;
      mutated = true;

      return {
        ...photo,
        quarantinedFile: relPath,
        previewFile: relPath,
        thumbnailFile: relPath,
        src: relPath,
        previewSrc: relPath,
        thumbnailSrc: relPath,
      };
    })
  );

  if (!mutated) {
    return { project, copiedCount: 0 };
  }

  return {
    project: {
      ...project,
      photos: updatedPhotos,
    },
    copiedCount,
  };
}
