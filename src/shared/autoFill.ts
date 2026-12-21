import {
  BlurbFormatId,
  BookPage,
  BookTheme,
  CoverType,
  PageTemplate,
  PhotoAsset,
  PhotoBoxElement,
} from './types';
import { PAGE_TEMPLATES, instantiateTemplateElements } from './templates';
import { sortPhotosChronologically } from './blurbSpecs';

export interface AutoFillOptions {
  photosPerPage: 1 | 2 | 3 | 4 | 'auto-mix';
  includeCaptions: boolean;
  startPageIndex?: number; // Existing interior page count to compute left/right parity
  showPageNumbers?: boolean;
}

type Orientation = 'landscape' | 'portrait' | 'square';

function getOrientation(photo: PhotoAsset): Orientation {
  const ratio = photo.widthPx / Math.max(1, photo.heightPx);
  if (ratio > 1.15) return 'landscape';
  if (ratio < 0.87) return 'portrait';
  return 'square';
}

function pickBestBodyTemplate(
  batch: PhotoAsset[],
  includeCaptions: boolean
): PageTemplate {
  const count = batch.length;
  const bodyTemplates = PAGE_TEMPLATES.filter((t) => t.sectionType === 'body');

  // Prefer matching photo count & caption preference
  const exact = bodyTemplates.filter(
    (t) => t.photoCount === count && t.hasCaptions === includeCaptions
  );
  const candidates =
    exact.length > 0
      ? exact
      : bodyTemplates.filter((t) => t.photoCount === count);

  if (candidates.length === 1) return candidates[0];
  if (candidates.length > 1) {
    // Score by how well photo orientations match the template's preferred orientations
    let best = candidates[0];
    let bestScore = -1;
    for (const tpl of candidates) {
      const photoSlots = tpl.slots.filter((s) => s.type === 'photo');
      let score = 0;
      batch.forEach((photo, idx) => {
        const pref = photoSlots[idx]?.preferredOrientation ?? 'any';
        const orient = getOrientation(photo);
        if (pref === 'any' || pref === orient) score += 2;
        else if (orient === 'square') score += 1;
      });
      if (score > bestScore) {
        bestScore = score;
        best = tpl;
      }
    }
    return best;
  }

  // Fallback to 1-photo template
  return (
    bodyTemplates.find((t) => t.photoCount === 1 && t.hasCaptions === includeCaptions) ??
    bodyTemplates[0]
  );
}

let pageSeq = 1;
function makePageId(): string {
  pageSeq += 1;
  return `page_${Date.now().toString(36)}_${pageSeq}`;
}

/**
 * Generates Main Body BookPages from a list of photos (sorted oldest -> newest by default).
 */
export function generateAutoFillPages(
  photos: PhotoAsset[],
  formatId: BlurbFormatId,
  coverType: CoverType,
  theme: BookTheme,
  options: AutoFillOptions
): BookPage[] {
  const sorted = sortPhotosChronologically(photos);
  const generated: BookPage[] = [];
  const startIdx = options.startPageIndex ?? 0;

  let cursor = 0;
  let pageOffset = 0;

  while (cursor < sorted.length) {
    const remaining = sorted.length - cursor;
    let take: number;

    if (options.photosPerPage === 'auto-mix') {
      // Rhythmic mix: alternate between 1, 2, 3, and 4 photos based on orientation & remaining count
      const nextOrient = getOrientation(sorted[cursor]);
      if (remaining === 1) {
        take = 1;
      } else if (pageOffset % 4 === 0 && nextOrient === 'landscape') {
        take = 1; // Hero moment
      } else if (remaining >= 3 && pageOffset % 3 === 1) {
        take = 3;
      } else if (remaining >= 4 && pageOffset % 4 === 3) {
        take = 4;
      } else {
        take = Math.min(2, remaining);
      }
    } else {
      take = Math.min(options.photosPerPage, remaining);
    }

    const batch = sorted.slice(cursor, cursor + take);
    const template = pickBestBodyTemplate(batch, options.includeCaptions);

    // Index 0 is Page 1 (right-hand); odd index (1, 3, ...) is left-hand page
    const isLeftPage = (startIdx + pageOffset) % 2 === 1;
    const elements = instantiateTemplateElements(
      template,
      formatId,
      coverType,
      isLeftPage,
      theme
    );

    // Assign photos into photo boxes
    const photoBoxes = elements.filter(
      (el): el is PhotoBoxElement => el.type === 'photo'
    );
    batch.forEach((photo, i) => {
      if (photoBoxes[i]) {
        photoBoxes[i].photoId = photo.id;
      }
    });

    generated.push({
      id: makePageId(),
      sectionType: 'body',
      templateId: template.id,
      background: { kind: 'theme' },
      pageNumber: {
        visible: options.showPageNumbers ?? true,
        pinOnTop: false,
      },
      elements,
    });

    cursor += take;
    pageOffset += 1;
  }

  return generated;
}

/**
 * Deletes a photo box and its linked caption (unless unlinked).
 */
export function deletePhotoBoxFromPage(page: BookPage, photoBoxId: string): BookPage {
  const target = page.elements.find(
    (e): e is PhotoBoxElement => e.type === 'photo' && e.id === photoBoxId
  );
  if (!target) return page;

  const idsToRemove = new Set<string>([photoBoxId]);
  if (target.linkedCaptionId) {
    idsToRemove.add(target.linkedCaptionId);
  }

  return {
    ...page,
    elements: page.elements.filter((e) => !idsToRemove.has(e.id)),
  };
}

/**
 * Unlinks a caption from its photo box so either can be deleted independently.
 */
export function unlinkCaptionFromPhotoBox(page: BookPage, photoBoxId: string): BookPage {
  return {
    ...page,
    elements: page.elements.map((el) => {
      if (el.type === 'photo' && el.id === photoBoxId) {
        return { ...el, linkedCaptionId: null };
      }
      if (el.type === 'text' && el.linkedPhotoBoxId === photoBoxId) {
        return { ...el, linkedPhotoBoxId: null };
      }
      return el;
    }),
  };
}
