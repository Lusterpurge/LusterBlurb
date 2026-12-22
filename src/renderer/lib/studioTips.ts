/**
 * Curated list of non-obvious BookSmith UI/UX tips shown on the Book Shelf.
 * Edit, add, or remove entries here to customize the shelf tip box.
 */
export interface StudioTip {
  id: string;
  category: 'Canvas' | 'Photos' | 'Layouts' | 'Preview' | 'Workflow';
  text: string;
}

export const STUDIO_TIPS: StudioTip[] = [
  {
    id: 'swap-unselected-photos',
    category: 'Canvas',
    text: 'Drag any unselected photo directly onto another photo box to swap (or move) them. Click a photo box first to select it when you want to pan the image inside its frame.',
  },
  {
    id: 'span-drag-gutter',
    category: 'Canvas',
    text: 'Drag any photo box across the center spine gutter to automatically turn it into a 2-page spanned photo — or drag it back onto one page to un-span it.',
  },
  {
    id: 'double-click-recenter',
    category: 'Canvas',
    text: 'Double-click any placed photo on the canvas to quickly recenter it inside its frame.',
  },
  {
    id: 'zoom-below-100',
    category: 'Canvas',
    text: 'You can zoom a photo below 100% inside its frame if you want it smaller or tucked into a corner without resizing the photo box.',
  },
  {
    id: 'ctrl-scroll-wheel',
    category: 'Canvas',
    text: 'Hold Ctrl (or Cmd) while scrolling the mouse wheel to use the secondary wheel action (zoom vs. flip spreads) without changing your toolbar setting.',
  },
  {
    id: 'overflow-photo-memory',
    category: 'Layouts',
    text: 'Switching to a layout with fewer photo boxes does not lose your extra photos — BookSmith remembers overflow photos and restores them if you pick a higher-count layout later.',
  },
  {
    id: 'apply-to-all',
    category: 'Layouts',
    text: 'Look for the "Apply to all…" button under any inspector subsection (fonts, borders, backgrounds, margins) to apply a style to the current spread, section, or entire book.',
  },
  {
    id: 'add-page-more-menu',
    category: 'Layouts',
    text: 'Click the small menu icon next to "+ Add Page" in the bottom filmstrip to switch the button between Add, Duplicate, or Delete for single pages or 2-page spreads.',
  },
  {
    id: 'scoped-locks',
    category: 'Layouts',
    text: 'Use "Lock…" on a photo or text box to lock just that item, the entire spread, the section, or the whole book so accidental drags cannot move finished pages.',
  },
  {
    id: 'shift-click-library',
    category: 'Photos',
    text: 'In the Photo Library Manager, Shift+Click lets you select a range of photos at once to tag them, file them into virtual folders, or remove duplicates.',
  },
  {
    id: 'expand-collapse-folders',
    category: 'Photos',
    text: 'Click the Folder Tree icon in the Photo Tray a second time to expand or collapse all photo folders at once.',
  },
  {
    id: 'broken-images-wizard',
    category: 'Photos',
    text: 'If you move a book folder and photos show as broken, open Photo Library Manager → Broken Images Wizard to relink them in place without creating duplicates.',
  },
  {
    id: 'preview-jump-picker',
    category: 'Preview',
    text: 'In Full-Res Preview, click the "Pages n–m" indicator in the bottom bar to open a quick thumbnail strip or full grid to jump straight to any spread.',
  },
  {
    id: 'preview-arrow-keys',
    category: 'Preview',
    text: 'Use the Left and Right arrow keys in Full-Res Preview to flip through spreads hands-free, and click "Back to Editing" to jump straight to that spread.',
  },
  {
    id: 'full-res-sharpness',
    category: 'Preview',
    text: 'Canvas previews use lightweight compressed images for fast editing. Always inspect Finalizing & Export → Full-Res Preview to verify true 300 DPI print sharpness.',
  },
  {
    id: 'spellcheck-right-click',
    category: 'Workflow',
    text: 'In Finalizing & Export → Spellcheck, right-click any red-underlined word inside a text box to see native OS spelling suggestions or add words to your dictionary.',
  },
  {
    id: 'versions-editions',
    category: 'Workflow',
    text: 'Click "Versions" on any book card to compare published Editions, save Alternate layout experiments, or roll back to one of your last 3 manual saves.',
  },
  {
    id: 'manual-save-shortcut',
    category: 'Workflow',
    text: 'Press Ctrl+S (Cmd+S on Mac) to save manually. Automatic backups are kept strictly for crash recovery and never overwrite your manually saved .booksmith file.',
  },
  {
    id: 'logo-about-updates',
    category: 'Workflow',
    text: 'Click the BookSmith logo in the top-left corner of My Books anytime to view version details or check GitHub for newer releases.',
  },
];

export function pickRandomTipIndex(excludeIndex?: number): number {
  if (STUDIO_TIPS.length <= 1) return 0;
  let idx = Math.floor(Math.random() * STUDIO_TIPS.length);
  if (excludeIndex !== undefined && idx === excludeIndex) {
    idx = (idx + 1) % STUDIO_TIPS.length;
  }
  return idx;
}
