# LusterBlurb

**A warm, modern, BookSmart-inspired desktop photo book studio for Blurb PDF-to-Book printing — by LusterSoft.**

LusterBlurb brings back the fast, friendly, clutter-free photo book workflow that lifelong book makers loved in Blurb's retired BookSmart, built on a clean physical-inch coordinate engine (`RectInches`) with live print quality checks, automatic Table of Contents syncing, and realistic spread previews.

---

## Key Features

- **My Books Library Shelf & 2-Step New Book Wizard**
  - Visual shelf of saved photo books showing proportional cover previews, Blurb format, binding type, page & photo counts, and last-edited date.
  - Friendly 2-step wizard to configure Title, Subtitle, Author, Blurb Format, Cover Binding, Paper Stock, and pick from 5 curated Modern Themes with live font and color palette previews.
  - Ships with two built-in interactive demo books (*Pacific Light* and *The Kitchen Table*) and local project import (`Open Book Folder…`).
- **Photo Tray & Full-Resolution Lightbox**
  - Import individual photos or entire local folders directly in the browser.
  - Sort by EXIF capture date (Oldest → Newest default, Newest → Oldest, or Filename) and filter by **All**, **Unused**, **Used**, or **Duplicates**.
  - Clear thumbnail badges for **Used** (with placement count), **Dup** (duplicate hash detection), and **Low Res** (placed below 200 DPI).
  - Drag photos directly onto canvas frames or click any thumbnail to inspect full resolution, EXIF date, pixel dimensions, and placement status.
- **Physical-Inch Spread Canvas & 5-Panel Cover Designer**
  - All element positions and sizes are stored in physical inches (`RectInches`) relative to the selected Blurb trim size.
  - Renders BookSmart-style interior spreads (Page 1 right-hand solo, 2-page interior spreads with subtle center gutter fold shadow, final even page left-hand solo) plus a dedicated **Cover View** (Back Flap, Back Cover, Spine, Front Cover, and Front Flap for Dust Jackets).
  - Toggleable dashed **Print Guides** (red bleed line, dark trim line, blue safe-margin and gutter zones).
  - Direct manipulation: drop photos into frames, drag inside filled photos to pan crop, drag move handles and corner handles to reposition/resize with snap-to-margin alignment guides, add **+ Photo Box**, **+ Text Box**, or **+ Spanned 2-Page Photo**, and edit text inline.
  - Automatic bottom-outer page numbers (`Show Page Number` and `Pin Above Photos`) plus optional **Header**, **Footer**, and **Sider** text strips.
- **Context-Aware Inspector Panel**
  - **Page & Layout**: Switch section types (`Copyright`, `About Author`, `Table of Contents`, `Subsection Divider`, `Main Body`, `Miscellaneous`), edit Subsection Titles that automatically update TOC pages live, toggle TOC Auto-Update vs. Manual, switch page templates while **preserving already-placed photos**, save any page as a reusable **"My Layout"**, and customize page backgrounds (Theme Default, Solid Color, Subtle Linen/Cotton Texture, or Full-Bleed Photo with opacity slider).
  - **Element**: Adjust Photo Box zoom/crop (`1.0x–3.0x`), 90° rotation, frame border width/color, monitor the live **Print Quality DPI Meter** (`300+ DPI Great`, `200–299 DPI Fair`, `<200 DPI Low`), unlink or delete linked captions, and style Text Boxes with curated editorial fonts or imported custom fonts (`.ttf`, `.otf`, `.woff`, `.woff2`).
  - **Theme**: Live-switch global book themes across all pages and covers.
- **Page Filmstrip, Organize Pages, Smart Auto-Fill & Preflight Export**
  - Bottom filmstrip with Cover thumbnail, numbered spreads, section indicators, and **+ Add Page / Section** menu.
  - **Organize Pages** drag-and-drop grid modal that automatically updates TOC page numbers as pages move.
  - **Smart Auto-Fill** modal to generate Main Body spreads from Unused or All photos (`1–4 per page` or orientation-aware `Auto Mix`, with optional linked captions).
  - **Preflight & Export PDF** modal checking even page count, low-DPI placements, empty photo boxes, and safe margins with clickable **Jump to Page** links, plus an optional **Blurb Cover Calculator Override** accordion.

---

## Supported Blurb Specifications

| Category | Supported Options |
| --- | --- |
| **Trim Formats** | `5×5` Mini Square, `7×7` Small Square, `8×10` Standard Portrait, `10×8` Standard Landscape, `12×12` Large Square, `13×11` Large Landscape |
| **Cover Types** | Hardcover Dust Jacket (with 3.25" flaps), Hardcover ImageWrap, Softcover, Layflat ImageWrap |
| **Paper Stocks** | Standard Matte (148 gsm), ProLine Uncoated (148 gsm), ProLine Pearl Photo (190 gsm), Layflat Archival Matte (380 gsm) |
| **Modern Themes** | Modern Gallery, Warm Heirloom, Nordic Minimal, Travel Journal, Midnight Studio |

---

## Tech Stack & Project Structure

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Zustand (state + undo/redo history), `lucide-react`, Vite
- **Browser-Safe Adapter**: Zero Node.js or Electron imports inside UI code — all persistence and import/export operations sit behind `src/client/lusterClient.ts` (backed by `localStorage` and built-in demo projects for instant browser preview, ready to swap to Electron IPC or a local backend).

```text
src/
├── App.tsx                       # Root shell (My Books shelf / Studio workspace)
├── index.css                     # Tailwind v4 & editorial paper/gutter styles
├── shared/
│   └── types.ts                  # BookProject, PhotoAsset, BookPage, Element & Blurb types
├── lib/
│   ├── blurbSpecs.ts             # Physical trim/spine/cover math, DPI meter, spreads, TOC sync, preflight
│   ├── blurbSpecs.test.ts        # Unit tests (node:test) for core print & layout engine
│   └── themesAndTemplates.ts     # 5 Modern Themes, page templates, photo-preserving switcher, Auto-Fill
├── client/
│   └── lusterClient.ts           # Clean browser-safe data adapter & seeded demo books
├── store/
│   └── bookStore.ts              # Zustand store with 40-step Undo/Redo history
└── components/
    ├── LibraryHome.tsx           # "My Books" shelf
    ├── NewBookWizard.tsx         # 2-step New Book creation wizard
    ├── EditorWorkspace.tsx       # Studio toolbar, keyboard shortcuts & 3-panel layout
    ├── PhotoTray.tsx             # Left panel photo browser, filters, badges & drag source
    ├── SpreadCanvas.tsx          # Interior 2-page spreads, 5-panel cover view & direct manipulation
    ├── InspectorPanel.tsx        # Context-aware Page & Layout / Element / Theme inspector
    ├── PageFilmstrip.tsx         # Bottom spread thumbnail strip & + Add Page / Section menu
    ├── OrganizePagesModal.tsx    # Drag-and-drop page organizer
    ├── AutoFillModal.tsx         # Smart Auto-Fill generator modal
    ├── PreflightModal.tsx        # Print preflight checklist, cover overrides & PDF export
    └── LightboxModal.tsx         # Full-resolution photo inspection modal
```

---

## Getting Started

### Prerequisites

- Node.js 20+ and npm

### Install & Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. Tip: append `?autostart=1` to jump directly into the demo book editor.

### Build, Type-Check & Test

```bash
# TypeScript type-check
npm run lint

# Run pure print-engine & layout unit tests
npx tsx --test src/lib/blurbSpecs.test.ts

# Production build
npm run build
```

---

## License

Built for LusterSoft's **LusterBlurb** photo book workflow.
