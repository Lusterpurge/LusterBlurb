import {
  BlurbFormatId,
  BookTheme,
  CoverType,
  PageElement,
  PageTemplate,
  PhotoBoxElement,
  RectInches,
  TextBoxElement,
} from './types';
import { getInteriorGeometry, roundIn } from './blurbSpecs';

export const PAGE_TEMPLATES: PageTemplate[] = [
  // --- COPYRIGHT / EDITION ---
  {
    id: 'copyright-classic',
    name: 'Classic Copyright & Edition',
    sectionType: 'copyright',
    photoCount: 0,
    hasCaptions: false,
    description: 'Clean lower-left colophon with edition, year, and dedication space.',
    slots: [
      {
        id: 'title',
        type: 'text',
        role: 'heading',
        nx: 0.08,
        ny: 0.56,
        nw: 0.84,
        nh: 0.1,
        defaultText: 'Book Title',
        align: 'left',
      },
      {
        id: 'colophon',
        type: 'text',
        role: 'body',
        nx: 0.08,
        ny: 0.68,
        nw: 0.84,
        nh: 0.24,
        defaultText:
          'First Edition\nCopyright © 2026. All rights reserved.\nCreated with LusterBlurb.',
        align: 'left',
      },
    ],
  },

  // --- ABOUT THE AUTHOR ---
  {
    id: 'about-author-editorial',
    name: 'Portrait & Biography',
    sectionType: 'about-author',
    photoCount: 1,
    hasCaptions: false,
    description: 'Author portrait on the left with heading and biography text on the right.',
    slots: [
      {
        id: 'author-photo',
        type: 'photo',
        nx: 0.06,
        ny: 0.16,
        nw: 0.38,
        nh: 0.56,
        preferredOrientation: 'portrait',
      },
      {
        id: 'author-heading',
        type: 'text',
        role: 'heading',
        nx: 0.49,
        ny: 0.16,
        nw: 0.45,
        nh: 0.11,
        defaultText: 'About the Author',
        align: 'left',
      },
      {
        id: 'author-bio',
        type: 'text',
        role: 'body',
        nx: 0.49,
        ny: 0.3,
        nw: 0.45,
        nh: 0.54,
        defaultText: 'Write a short biography or note about the memories captured in this book.',
        align: 'left',
      },
    ],
  },

  // --- TABLE OF CONTENTS ---
  {
    id: 'toc-classic',
    name: 'Classic Auto-Updating Contents',
    sectionType: 'toc',
    photoCount: 0,
    hasCaptions: false,
    description: 'Auto-populated list of chapter titles and live page numbers.',
    slots: [
      {
        id: 'toc-title',
        type: 'text',
        role: 'heading',
        nx: 0.1,
        ny: 0.1,
        nw: 0.8,
        nh: 0.12,
        defaultText: 'Contents',
        align: 'left',
      },
      {
        id: 'toc-list',
        type: 'text',
        role: 'toc-entry',
        nx: 0.1,
        ny: 0.26,
        nw: 0.8,
        nh: 0.64,
        defaultText: '(Chapter titles will appear here automatically)',
        align: 'left',
      },
    ],
  },
  {
    id: 'toc-with-photo',
    name: 'Contents with Feature Photo',
    sectionType: 'toc',
    photoCount: 1,
    hasCaptions: false,
    description: 'Auto-updating contents list paired with a vertical highlight photo.',
    slots: [
      {
        id: 'toc-title',
        type: 'text',
        role: 'heading',
        nx: 0.05,
        ny: 0.1,
        nw: 0.46,
        nh: 0.12,
        defaultText: 'Contents',
        align: 'left',
      },
      {
        id: 'toc-list',
        type: 'text',
        role: 'toc-entry',
        nx: 0.05,
        ny: 0.26,
        nw: 0.46,
        nh: 0.64,
        defaultText: '(Chapter titles will appear here automatically)',
        align: 'left',
      },
      {
        id: 'toc-photo',
        type: 'photo',
        nx: 0.56,
        ny: 0.1,
        nw: 0.39,
        nh: 0.8,
        preferredOrientation: 'portrait',
      },
    ],
  },
  {
    id: 'toc-blank',
    name: 'Blank Contents Template',
    sectionType: 'toc',
    photoCount: 0,
    hasCaptions: false,
    description: 'Start from a completely blank contents page.',
    slots: [],
  },

  // --- SUBSECTION DIVIDERS ---
  {
    id: 'subsection-editorial',
    name: 'Editorial Chapter Opener',
    sectionType: 'subsection',
    photoCount: 1,
    hasCaptions: false,
    description: 'Clean chapter title above a large hero photograph.',
    slots: [
      {
        id: 'sub-title',
        type: 'text',
        role: 'heading',
        nx: 0.08,
        ny: 0.08,
        nw: 0.84,
        nh: 0.14,
        defaultText: 'Chapter Title',
        align: 'center',
      },
      {
        id: 'sub-photo',
        type: 'photo',
        nx: 0.08,
        ny: 0.25,
        nw: 0.84,
        nh: 0.66,
        preferredOrientation: 'landscape',
      },
    ],
  },
  {
    id: 'subsection-minimal',
    name: 'Minimalist Typographic Divider',
    sectionType: 'subsection',
    photoCount: 0,
    hasCaptions: false,
    description: 'Centered section title with optional subtitle and generous white space.',
    slots: [
      {
        id: 'sub-title',
        type: 'text',
        role: 'heading',
        nx: 0.12,
        ny: 0.38,
        nw: 0.76,
        nh: 0.14,
        defaultText: 'Chapter Title',
        align: 'center',
      },
      {
        id: 'sub-desc',
        type: 'text',
        role: 'body',
        nx: 0.18,
        ny: 0.54,
        nw: 0.64,
        nh: 0.14,
        defaultText: 'Dates or location notes',
        align: 'center',
      },
    ],
  },

  // --- MAIN BODY: 1 PHOTO ---
  {
    id: 'body-1-fullbleed',
    name: 'Full-Bleed Hero',
    sectionType: 'body',
    photoCount: 1,
    hasCaptions: false,
    description: 'Edge-to-edge full-bleed single photograph.',
    slots: [
      {
        id: 'p1',
        type: 'photo',
        nx: 0,
        ny: 0,
        nw: 1,
        nh: 1,
        fullBleed: true,
        preferredOrientation: 'any',
      },
    ],
  },
  {
    id: 'body-1-framed-caption',
    name: '1 Photo + Caption',
    sectionType: 'body',
    photoCount: 1,
    hasCaptions: true,
    description: 'Large framed photograph with a linked caption centered beneath.',
    slots: [
      {
        id: 'p1',
        type: 'photo',
        nx: 0.04,
        ny: 0.05,
        nw: 0.92,
        nh: 0.78,
        preferredOrientation: 'landscape',
      },
      {
        id: 'c1',
        type: 'text',
        role: 'caption',
        nx: 0.08,
        ny: 0.85,
        nw: 0.84,
        nh: 0.1,
        linkedToSlotId: 'p1',
        defaultText: 'Add a caption…',
        align: 'center',
      },
    ],
  },

  // --- MAIN BODY: 2 PHOTOS ---
  {
    id: 'body-2-side-by-side-caption',
    name: '2 Side-by-Side + Captions',
    sectionType: 'body',
    photoCount: 2,
    hasCaptions: true,
    description: 'Two balanced vertical/square photos side by side with linked captions.',
    slots: [
      {
        id: 'p1',
        type: 'photo',
        nx: 0.03,
        ny: 0.08,
        nw: 0.45,
        nh: 0.72,
        preferredOrientation: 'portrait',
      },
      {
        id: 'c1',
        type: 'text',
        role: 'caption',
        nx: 0.03,
        ny: 0.82,
        nw: 0.45,
        nh: 0.1,
        linkedToSlotId: 'p1',
        defaultText: 'Caption…',
        align: 'center',
      },
      {
        id: 'p2',
        type: 'photo',
        nx: 0.52,
        ny: 0.08,
        nw: 0.45,
        nh: 0.72,
        preferredOrientation: 'portrait',
      },
      {
        id: 'c2',
        type: 'text',
        role: 'caption',
        nx: 0.52,
        ny: 0.82,
        nw: 0.45,
        nh: 0.1,
        linkedToSlotId: 'p2',
        defaultText: 'Caption…',
        align: 'center',
      },
    ],
  },
  {
    id: 'body-2-stacked-caption',
    name: '2 Stacked Landscape + Captions',
    sectionType: 'body',
    photoCount: 2,
    hasCaptions: true,
    description: 'Two wide landscape photos stacked vertically with linked captions.',
    slots: [
      {
        id: 'p1',
        type: 'photo',
        nx: 0.06,
        ny: 0.03,
        nw: 0.88,
        nh: 0.39,
        preferredOrientation: 'landscape',
      },
      {
        id: 'c1',
        type: 'text',
        role: 'caption',
        nx: 0.06,
        ny: 0.43,
        nw: 0.88,
        nh: 0.06,
        linkedToSlotId: 'p1',
        defaultText: 'Caption…',
        align: 'left',
      },
      {
        id: 'p2',
        type: 'photo',
        nx: 0.06,
        ny: 0.51,
        nw: 0.88,
        nh: 0.39,
        preferredOrientation: 'landscape',
      },
      {
        id: 'c2',
        type: 'text',
        role: 'caption',
        nx: 0.06,
        ny: 0.91,
        nw: 0.88,
        nh: 0.06,
        linkedToSlotId: 'p2',
        defaultText: 'Caption…',
        align: 'left',
      },
    ],
  },
  {
    id: 'body-2-clean',
    name: '2 Clean Gallery (No Captions)',
    sectionType: 'body',
    photoCount: 2,
    hasCaptions: false,
    description: 'Two modern side-by-side frames with crisp spacing.',
    slots: [
      { id: 'p1', type: 'photo', nx: 0.03, ny: 0.08, nw: 0.45, nh: 0.84, preferredOrientation: 'portrait' },
      { id: 'p2', type: 'photo', nx: 0.52, ny: 0.08, nw: 0.45, nh: 0.84, preferredOrientation: 'portrait' },
    ],
  },

  // --- MAIN BODY: 3 PHOTOS ---
  {
    id: 'body-3-feature-left',
    name: '3 Editorial Feature + Captions',
    sectionType: 'body',
    photoCount: 3,
    hasCaptions: true,
    description: 'One tall feature photo on the left paired with two stacked photos on the right.',
    slots: [
      { id: 'p1', type: 'photo', nx: 0.03, ny: 0.05, nw: 0.48, nh: 0.78, preferredOrientation: 'portrait' },
      { id: 'c1', type: 'text', role: 'caption', nx: 0.03, ny: 0.85, nw: 0.48, nh: 0.09, linkedToSlotId: 'p1', defaultText: 'Caption…', align: 'left' },
      { id: 'p2', type: 'photo', nx: 0.55, ny: 0.05, nw: 0.42, nh: 0.36, preferredOrientation: 'landscape' },
      { id: 'c2', type: 'text', role: 'caption', nx: 0.55, ny: 0.42, nw: 0.42, nh: 0.06, linkedToSlotId: 'p2', defaultText: 'Caption…', align: 'left' },
      { id: 'p3', type: 'photo', nx: 0.55, ny: 0.5, nw: 0.42, nh: 0.36, preferredOrientation: 'landscape' },
      { id: 'c3', type: 'text', role: 'caption', nx: 0.55, ny: 0.87, nw: 0.42, nh: 0.06, linkedToSlotId: 'p3', defaultText: 'Caption…', align: 'left' },
    ],
  },
  {
    id: 'body-3-clean',
    name: '3 Asymmetric Modern (No Captions)',
    sectionType: 'body',
    photoCount: 3,
    hasCaptions: false,
    description: 'One wide hero photo on top with two balanced photos underneath.',
    slots: [
      { id: 'p1', type: 'photo', nx: 0.03, ny: 0.04, nw: 0.94, nh: 0.46, preferredOrientation: 'landscape' },
      { id: 'p2', type: 'photo', nx: 0.03, ny: 0.54, nw: 0.45, nh: 0.42, preferredOrientation: 'any' },
      { id: 'p3', type: 'photo', nx: 0.52, ny: 0.54, nw: 0.45, nh: 0.42, preferredOrientation: 'any' },
    ],
  },

  // --- MAIN BODY: 4 PHOTOS ---
  {
    id: 'body-4-grid-caption',
    name: '4 Modern Grid + Captions',
    sectionType: 'body',
    photoCount: 4,
    hasCaptions: true,
    description: 'Classic 2×2 grid with neat linked captions underneath each frame.',
    slots: [
      { id: 'p1', type: 'photo', nx: 0.03, ny: 0.03, nw: 0.45, nh: 0.37, preferredOrientation: 'landscape' },
      { id: 'c1', type: 'text', role: 'caption', nx: 0.03, ny: 0.41, nw: 0.45, nh: 0.06, linkedToSlotId: 'p1', defaultText: 'Caption…', align: 'center' },
      { id: 'p2', type: 'photo', nx: 0.52, ny: 0.03, nw: 0.45, nh: 0.37, preferredOrientation: 'landscape' },
      { id: 'c2', type: 'text', role: 'caption', nx: 0.52, ny: 0.41, nw: 0.45, nh: 0.06, linkedToSlotId: 'p2', defaultText: 'Caption…', align: 'center' },
      { id: 'p3', type: 'photo', nx: 0.03, ny: 0.51, nw: 0.45, nh: 0.37, preferredOrientation: 'landscape' },
      { id: 'c3', type: 'text', role: 'caption', nx: 0.03, ny: 0.89, nw: 0.45, nh: 0.06, linkedToSlotId: 'p3', defaultText: 'Caption…', align: 'center' },
      { id: 'p4', type: 'photo', nx: 0.52, ny: 0.51, nw: 0.45, nh: 0.37, preferredOrientation: 'landscape' },
      { id: 'c4', type: 'text', role: 'caption', nx: 0.52, ny: 0.89, nw: 0.45, nh: 0.06, linkedToSlotId: 'p4', defaultText: 'Caption…', align: 'center' },
    ],
  },
  {
    id: 'body-4-grid-clean',
    name: '4 Clean Grid (No Captions)',
    sectionType: 'body',
    photoCount: 4,
    hasCaptions: false,
    description: 'Clean 2×2 gallery grid maximizing photo size.',
    slots: [
      { id: 'p1', type: 'photo', nx: 0.03, ny: 0.04, nw: 0.45, nh: 0.44, preferredOrientation: 'any' },
      { id: 'p2', type: 'photo', nx: 0.52, ny: 0.04, nw: 0.45, nh: 0.44, preferredOrientation: 'any' },
      { id: 'p3', type: 'photo', nx: 0.03, ny: 0.52, nw: 0.45, nh: 0.44, preferredOrientation: 'any' },
      { id: 'p4', type: 'photo', nx: 0.52, ny: 0.52, nw: 0.45, nh: 0.44, preferredOrientation: 'any' },
    ],
  },

  // --- MISCELLANEOUS ---
  {
    id: 'misc-story-page',
    name: 'Full Story / Journal Page',
    sectionType: 'misc',
    photoCount: 0,
    hasCaptions: false,
    description: 'Heading and long-form narrative text block.',
    slots: [
      { id: 'h1', type: 'text', role: 'heading', nx: 0.08, ny: 0.08, nw: 0.84, nh: 0.1, defaultText: 'Story Title', align: 'left' },
      { id: 'b1', type: 'text', role: 'body', nx: 0.08, ny: 0.22, nw: 0.84, nh: 0.7, defaultText: 'Write your story here…', align: 'left' },
    ],
  },
  {
    id: 'misc-blank',
    name: 'Blank Canvas',
    sectionType: 'misc',
    photoCount: 0,
    hasCaptions: false,
    description: 'Completely empty page for freehand photo and text placement.',
    slots: [],
  },
];

let idSeq = 1;
function makeId(prefix: string): string {
  idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${idSeq}`;
}

export function instantiateTemplateElements(
  template: PageTemplate,
  formatId: BlurbFormatId,
  coverType: CoverType,
  isLeftPage: boolean,
  theme: BookTheme
): PageElement[] {
  const geom = getInteriorGeometry(formatId, coverType);
  const safe = isLeftPage ? geom.safeRectLeftPage : geom.safeRectRightPage;

  const slotIdToElementId = new Map<string, string>();
  const elements: PageElement[] = [];

  // First pass: assign element IDs
  for (const slot of template.slots) {
    slotIdToElementId.set(slot.id, makeId(slot.type === 'photo' ? 'pbox' : 'tbox'));
  }

  // Second pass: build elements with real inch rects and bidirectional caption links
  template.slots.forEach((slot, index) => {
    const elId = slotIdToElementId.get(slot.id)!;
    const rect: RectInches = slot.fullBleed
      ? {
          x: roundIn(-geom.bleedIn),
          y: roundIn(-geom.bleedIn),
          width: roundIn(geom.trimWidthIn + geom.bleedIn * 2),
          height: roundIn(geom.trimHeightIn + geom.bleedIn * 2),
        }
      : {
          x: roundIn(safe.x + slot.nx * safe.width),
          y: roundIn(safe.y + slot.ny * safe.height),
          width: roundIn(slot.nw * safe.width),
          height: roundIn(slot.nh * safe.height),
        };

    if (slot.type === 'photo') {
      const linkedCaptionSlot = template.slots.find((s) => s.linkedToSlotId === slot.id);
      const photoEl: PhotoBoxElement = {
        id: elId,
        type: 'photo',
        rect,
        photoId: null,
        crop: { zoom: 1, panX: 0, panY: 0, rotationDeg: 0 },
        linkedCaptionId: linkedCaptionSlot
          ? slotIdToElementId.get(linkedCaptionSlot.id) ?? null
          : null,
        zIndex: index + 1,
      };
      elements.push(photoEl);
    } else {
      const role = slot.role ?? 'body';
      const fontFamily =
        role === 'heading'
          ? theme.headingFont
          : role === 'caption'
            ? theme.captionFont
            : theme.bodyFont;
      const fontSizePt =
        role === 'heading'
          ? theme.headingSizePt
          : role === 'caption'
            ? theme.captionSizePt
            : theme.bodySizePt;

      const textEl: TextBoxElement = {
        id: elId,
        type: 'text',
        role,
        rect,
        runs: [{ text: slot.defaultText ?? '' }],
        fontFamily,
        fontSizePt,
        lineHeight: role === 'heading' ? 1.2 : 1.45,
        color: role === 'caption' ? theme.mutedTextColor : theme.textColor,
        align: slot.align ?? 'left',
        linkedPhotoBoxId: slot.linkedToSlotId
          ? slotIdToElementId.get(slot.linkedToSlotId) ?? null
          : null,
        zIndex: index + 10,
      };
      elements.push(textEl);
    }
  });

  return elements;
}
