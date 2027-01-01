import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  BookPage,
  BookProject,
  BookSettings,
  BookSummary,
} from '../shared/types';
import { SCHEMA_VERSION } from '../shared/version';
import { getThemeById } from '../shared/themes';
import { PAGE_TEMPLATES, instantiateTemplateElements } from '../shared/templates';

export const BOOKSMITH_EXTENSION = '.booksmith';
export const PROJECT_FILENAME = 'project.json';
export const SUMMARY_FILENAME = 'summary.json';
export const AUTOSAVE_FILENAME = 'autosave.json.gz';
export const AUTOSAVE_META_FILENAME = 'autosave-meta.json';
export const PHOTOS_DIR = 'photos';
export const PREVIEWS_DIR = 'previews';
export const THUMBNAILS_DIR = 'thumbnails';
export const BACKUPS_DIR = 'backups';
export const FONTS_DIR = 'fonts';
export const EXPORTS_DIR = 'exports';

/**
 * Finds the primary save file inside a book folder.
 * Prefers `*.booksmith` (human-recognizable plain JSON save file), falling back to legacy `project.json`.
 */
export async function findPrimarySaveFile(folderPath: string): Promise<string | null> {
  try {
    const entries = await fs.readdir(folderPath, { withFileTypes: true });
    const booksmithFile = entries.find(
      (e) => e.isFile() && e.name.toLowerCase().endsWith(BOOKSMITH_EXTENSION)
    );
    if (booksmithFile) {
      return path.join(folderPath, booksmithFile.name);
    }
    const legacyFile = entries.find((e) => e.isFile() && e.name === PROJECT_FILENAME);
    if (legacyFile) {
      return path.join(folderPath, legacyFile.name);
    }
  } catch {
    return null;
  }
  return null;
}

const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function sanitizeWindowsSafeSlug(title: string): string {
  const cleaned = title
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, '-')
    .replace(/[. ]+$/g, '')
    .slice(0, 64)
    .replace(/[. -]+$/g, '');
  if (!cleaned) return 'Untitled-Book';
  return WINDOWS_RESERVED_NAMES.test(cleaned) ? `${cleaned}-Book` : cleaned;
}

export function getBooksmithFilename(title: string): string {
  return `${sanitizeWindowsSafeSlug(title)}${BOOKSMITH_EXTENSION}`;
}

function sanitizeFolderName(title: string): string {
  return sanitizeWindowsSafeSlug(title);
}

async function ensureUniqueFolder(rootDir: string, baseName: string): Promise<string> {
  await fs.mkdir(rootDir, { recursive: true });
  let candidate = path.join(rootDir, baseName);
  let suffix = 2;
  while (true) {
    try {
      await fs.access(candidate);
      candidate = path.join(rootDir, `${baseName}-${suffix}`);
      suffix += 1;
    } catch {
      return candidate;
    }
  }
}

async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  const tempPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const payload = JSON.stringify(data, null, 2);
  await fs.writeFile(tempPath, payload, 'utf-8');
  await fs.rename(tempPath, filePath);
}

function buildStarterPages(settings: BookSettings): BookPage[] {
  const theme = getThemeById(settings.themeId);

  const copyrightTpl = PAGE_TEMPLATES.find((t) => t.id === 'copyright-classic')!;
  const tocTpl = PAGE_TEMPLATES.find((t) => t.id === 'toc-classic')!;
  const subTpl = PAGE_TEMPLATES.find((t) => t.id === 'subsection-editorial')!;
  const bodyTpl = PAGE_TEMPLATES.find((t) => t.id === 'body-1-framed-caption')!;

  const makePage = (
    idx: number,
    sectionType: BookPage['sectionType'],
    template: typeof copyrightTpl,
    extra: Partial<BookPage> = {}
  ): BookPage => ({
    id: `page_${crypto.randomUUID().slice(0, 8)}`,
    sectionType,
    templateId: template.id,
    background: { kind: 'theme' },
    pageNumber: {
      visible:
        sectionType === 'body' || sectionType === 'subsection'
          ? settings.showPageNumbersByDefault
          : false,
      pinOnTop: false,
    },
    elements: instantiateTemplateElements(
      template,
      settings.formatId,
      settings.coverType,
      idx % 2 === 1,
      theme
    ),
    ...extra,
  });

  // Page 1 (Right): Copyright/Edition
  // Page 2 (Left): Table of Contents (auto-updating)
  // Page 3 (Right): First Subsection divider
  // Page 4 (Left): First Main Body page
  return [
    makePage(0, 'copyright', copyrightTpl),
    makePage(1, 'toc', tocTpl, { tocAutoUpdate: true }),
    makePage(2, 'subsection', subTpl, { subsectionTitle: 'Chapter One' }),
    makePage(3, 'body', bodyTpl),
  ];
}

export async function createBookProject(
  booksRootDir: string,
  settings: BookSettings
): Promise<{ project: BookProject; folderPath: string }> {
  const baseName = sanitizeFolderName(settings.title);
  const folderPath = await ensureUniqueFolder(booksRootDir, baseName);

  await Promise.all([
    fs.mkdir(path.join(folderPath, PHOTOS_DIR), { recursive: true }),
    fs.mkdir(path.join(folderPath, THUMBNAILS_DIR), { recursive: true }),
    fs.mkdir(path.join(folderPath, FONTS_DIR), { recursive: true }),
    fs.mkdir(path.join(folderPath, EXPORTS_DIR), { recursive: true }),
  ]);

  const now = new Date().toISOString();
  const theme = getThemeById(settings.themeId);

  const project: BookProject = {
    schemaVersion: SCHEMA_VERSION,
    id: crypto.randomUUID(),
    createdAtIso: now,
    updatedAtIso: now,
    settings,
    photos: [],
    cover: {
      templateId: null,
      background: { kind: 'theme' },
      elements: [],
      spineText: settings.title,
      spineFontFamily: theme.headingFont,
      spineFontSizePt: 14,
      spineColor: theme.textColor,
    },
    pages: buildStarterPages(settings),
    spannedPhotos: [],
    customFonts: [],
    myLayouts: [],
  };

  await writeJsonAtomic(path.join(folderPath, PROJECT_FILENAME), project);
  return { project, folderPath };
}

export async function openBookProject(folderPath: string): Promise<BookProject> {
  const projectPath = path.join(folderPath, PROJECT_FILENAME);
  const raw = await fs.readFile(projectPath, 'utf-8');
  const parsed = JSON.parse(raw) as BookProject;
  if (!parsed || typeof parsed !== 'object' || !parsed.settings || !Array.isArray(parsed.pages)) {
    throw new Error(`Invalid LusterBlurb project file at ${projectPath}`);
  }
  return parsed;
}

export async function saveBookProject(
  folderPath: string,
  project: BookProject
): Promise<BookProject> {
  const updated: BookProject = {
    ...project,
    updatedAtIso: new Date().toISOString(),
  };
  await writeJsonAtomic(path.join(folderPath, PROJECT_FILENAME), updated);
  return updated;
}

export async function listBookProjects(booksRootDir: string): Promise<BookSummary[]> {
  try {
    await fs.mkdir(booksRootDir, { recursive: true });
  } catch {
    return [];
  }

  const entries = await fs.readdir(booksRootDir, { withFileTypes: true });
  const summaries: BookSummary[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const folderPath = path.join(booksRootDir, entry.name);
    const projectPath = path.join(folderPath, PROJECT_FILENAME);
    try {
      const raw = await fs.readFile(projectPath, 'utf-8');
      const project = JSON.parse(raw) as BookProject;
      if (!project?.settings) continue;

      const firstPhotoThumb = project.photos[0]?.thumbnailFile
        ? path.join(folderPath, project.photos[0].thumbnailFile)
        : null;

      summaries.push({
        id: project.id,
        folderPath,
        title: project.settings.title || entry.name,
        formatId: project.settings.formatId,
        coverType: project.settings.coverType,
        pageCount: project.pages.length,
        photoCount: project.photos.length,
        updatedAtIso: project.updatedAtIso,
        coverThumbnailPath: firstPhotoThumb,
      });
    } catch {
      // Skip folders that are not valid LusterBlurb book projects
    }
  }

  summaries.sort((a, b) => Date.parse(b.updatedAtIso) - Date.parse(a.updatedAtIso));
  return summaries;
}

export async function importCustomFontFile(
  folderPath: string,
  sourceFontPath: string
): Promise<string> {
  const ext = path.extname(sourceFontPath).toLowerCase();
  if (ext !== '.ttf' && ext !== '.otf') {
    throw new Error('Only .ttf and .otf font files are supported.');
  }
  const fontsDir = path.join(folderPath, FONTS_DIR);
  await fs.mkdir(fontsDir, { recursive: true });

  const safeName = path.basename(sourceFontPath).replace(/[^a-zA-Z0-9._-]/g, '_');
  const destPath = path.join(fontsDir, safeName);
  await fs.copyFile(sourceFontPath, destPath);
  return safeName;
}
