# BookSmith *(codename: LusterBlurb)*

**A warm, modern, BookSmart-inspired desktop and browser photo book studio for Blurb PDF-to-Book printing — by LusterSoft.**

BookSmith brings back the fast, tactile, clutter-free photo book workflow inspired by Blurb's classic BookSmart, engineered on a physical-inch coordinate model (`RectInches`), a scalable Electron + React architecture built for 200+ page books, JSON extension packs for themes and templates, and a real 300 DPI sRGB Blurb PDF exporter.

---

## Support & Compatibility

### Platforms & Runtimes
- **Desktop App (Electron):** Windows 10/11 and macOS (Apple Silicon & Intel) with native file dialogs, quarantined photo libraries in `Documents/PhotoBooks/`, multi-threaded image proxying (`sharp` + `worker_threads`), crash-safe atomic saves, native OS spellchecking, and 300 DPI PDF export.
- **Browser Studio (Web Fallback):** Modern Chromium, Safari, and Firefox browsers via Vite dev/preview server — powered by `localStorage` persistence, two built-in interactive demo books (*Pacific Light* and *The Kitchen Table*), and a **12-photo high-resolution built-in sample library** for zero-setup testing.
- **Runtime Prerequisites:** Node.js **20+** and npm (or Bun).

### Supported Blurb Print Specifications

| Category | Supported Options |
| --- | --- |
| **Trim Formats** | `5×5` Mini Square, `7×7` Small Square, `8×10` Standard Portrait, `10×8` Standard Landscape, `12×12` Large Square, `13×11` Large Landscape |
| **Cover Bindings** | Hardcover Dust Jacket (with 3.25" flaps), Hardcover ImageWrap, Softcover, Layflat ImageWrap |
| **Paper Stocks** | Standard Matte (148 gsm), ProLine Uncoated (148 gsm), ProLine Pearl Photo (190 gsm), Layflat Archival Matte (380 gsm) |
| **Image Import** | JPEG, PNG, WebP, TIFF, and Apple HEIC (Desktop Electron via `sharp` + `heic-convert`); standard web image formats in Browser mode |
| **Custom Fonts** | `.ttf`, `.otf`, `.woff`, `.woff2` (embedded into exported PDFs via `@pdf-lib/fontkit`) |

---

## Installation & Getting Started

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Lusterpurge/LusterBlurb.git
cd LusterBlurb
npm install
```

### 2. Run in Browser Development Mode

```bash
npm run dev
```

Open `http://localhost:3000` in your browser. All UI features run cleanly in browser fallback mode with sample demo books and the **Load High-Res Samples (+12)** button in the Photo Tray.

### 3. Build, Type-Check & Run Tests

```bash
# TypeScript type-check (renderer & shared)
npm run lint

# Production Vite bundle
npm run build

# Run template, mirroring & spread unit tests (Node test runner via tsx)
npx tsx --test tests/templatesAndMirroring.test.ts
```

> **Note for Desktop Electron Builds:** The Electron main-process backend (`src/main/`) uses native dependencies (`electron`, `sharp`, `pdf-lib`, `@pdf-lib/fontkit`, `exifr`, `heic-convert`) and compiles via `tsconfig.main.json` in the desktop repository setup.

---

## Key Features

### 3-Phase Studio Workflow
1. **Creation Setup (`CreationWizard.tsx`):** Configure Book Title, Subtitle, Author, Blurb Trim Format (locked post-creation with *Save as New Project…* resize support), Cover Binding, Paper Stock, 3-Axis Theme Studio (mix-and-match Font Packs, Color Palettes, and Template Families), recursive folder photo import, and book sections (`Copyright`, `About Author`, `Table of Contents`, `Subsection Divider`, `Main Body`, `Index`, `Miscellaneous`).
2. **Editing Studio (`EditorWorkspace.tsx`):** Calm 3-panel layout featuring the left **Photo Tray**, center **Physical-Inch Spread Canvas** + **Page Filmstrip**, and right 4-tab **Inspector Panel** (`Layout`, `Page`, `Element`, `Theme`).
3. **Finalizing & Export (`FinalizingWorkspace.tsx`):** Full-resolution chrome-free spread preview, Specs Review, guided Page-by-Page inspector, Textbox-by-Textbox native spellcheck proofreader, unified preflight alerts with 1-click *Fix →* jumps, Edition tagging, and real **300 DPI sRGB Interior + Wraparound Cover PDF export**.

### Unified Cross-Spread Photo Manipulation & Layout Engine
- **Cross-Spread Drag & Resize:** Move or 4-corner resize any photo box freely across either or both pages of an interior spread with an unclipped live preview and full-spread magnetic alignment snap lines. Crossing the center gutter automatically promotes a photo box to a 2-page spanned photo; moving it back onto one side re-attaches it cleanly while keeping all settings intact.
- **Full Spanned Photo Parity:** Spanned 2-page photos support the exact same inspector controls as single-page photo boxes — `0.25×–3.0×` zoom/crop, natural 1:1 cursor panning, double-click recenter, 90° rotation, concentric Frame Borders, Corner Radius, Drop Shadows (`None` / `Soft` / `Lifted`), live Print Quality DPI Meter, scoped Locks, and **Apply to all…**.
- **JSON Extension Template Packs:** Modular declarative JSON packs (`basic-pack.json` and `modern-pack.json`) supporting both **Single Page** and **2-Page Spread** templates (from Blank and 1 photo up to 5+ photos, including asymmetric and mixed spanned/single layouts with selective captions).
- **Automatic Left/Right Mirroring:** Single-page templates author in Right-Page (recto) coordinates and automatically mirror horizontally when applied to Left pages or when page insertions/deletions/reorders shift Left↔Right parity. Page-level chrome (flourishes, page numbers, outer-side strips) always mirrors automatically, while element mirroring can be toggled inline in the Layout tab.
- **Overflow Photo Memory:** Reducing a page or spread to fewer photo boxes remembers displaced placed photos and restores them automatically if you switch back to a higher-count layout.

### Photo Library, Persistence & Versioning
- **Photo Library Manager & Broken Images Wizard:** Organize large libraries with virtual folders, tags, multi-select (`Shift+Click` / `Ctrl+Click`), duplicate-file grouping vs. multi-placement badges, configurable WebP preview quality, and an on-demand **Broken Images Wizard** that restores broken links in place without duplicating assets.
- **Portable `.booksmith` Format & 3-Tier Versioning:** Saves self-contained book folders with relative media paths (`photos/`, `previews/`, `thumbnails/`), separate manual saves vs. crash-recovery autosaves, permanent numbered **Editions**, named **Alternate Versions**, rolling gzipped backups, and structural page-by-page version diffs.
- **7-Position Margin Elements & Granular Locks:** Configure Page Numbers, Running Text, or 6 built-in SVG flourishes in any of 7 margin slots (`top-left/center/right`, `bottom-left/center/right`, `outer-side`) with *Hide Under Photo* / *Always Show on Top* rules, plus scoped **Lock / Unlock** and **Apply to all…** menus (`this item`, `this spread`, `<Section Name>`, `entire book`).

---

## Architecture

BookSmith cleanly separates the **Renderer UI**, **Shared Domain Engine**, and **Electron Desktop Main Process** so the React studio runs identically inside Electron or a standalone browser:

```text
├── assets/
│   └── theme-packs/                 # Declarative 3-axis JSON theme packs
├── src/
│   ├── shared/                      # Framework-agnostic print, diff & theme logic
│   │   ├── blurbSpecs.ts            # Trim, bleed, spine, cover wrap & DPI math
│   │   ├── themePacks.ts            # Dynamic JSON theme pack registry & resolver
│   │   ├── versionDiff.ts           # Structural book & page diff engine
│   │   ├── autoFill.ts              # Orientation-aware auto-fill helpers
│   │   └── types.ts                 # Shared project & Blurb schemas
│   ├── main/                        # Electron desktop backend (Node.js)
│   │   ├── main.ts & preload.ts     # IPC handlers, menus & luster-media:// protocol
│   │   ├── bookIndex.ts             # Fast summary.json index & duplicate-ID guard
│   │   ├── saveQueue.ts             # Single-flight atomic saves, backups & Editions
│   │   ├── photoManager.ts          # Quarantine, EXIF extraction & SHA-256 hashing
│   │   ├── photoWorker.ts           # Bounded worker_threads WebP proxy generator
│   │   ├── pdfExporter.ts           # 300 DPI sRGB Interior & Cover PDF renderer
│   │   ├── crashLogger.ts           # Uncaught error logging & safe shutdown flush
│   │   └── updater.ts               # GitHub Releases version check
│   └── renderer/                    # React 19 + TypeScript + Tailwind v4 + Zustand UI
│       ├── uiTypes.ts               # Renderer UI, template, lock & stashed-photo types
│       ├── client/lusterClient.ts   # Electron IPC bridge + localStorage browser adapter
│       ├── store/bookStore.ts       # Zustand state store with coalesced Undo/Redo
│       ├── assets/template-packs/   # JSON template packs (basic-pack.json, modern-pack.json)
│       ├── lib/
│       │   ├── templateRegistry.ts  # JSON pack loader, filter, instantiator & photo stash
│       │   ├── pageMirroring.ts     # Recto/verso mirroring, parity shift & spread classifier
│       │   ├── editingHelpers.ts    # Visible-crop geometry, flourishes & margin overlap
│       │   ├── finalizingHelpers.ts # Preflight audit & proofreading helpers
│       │   ├── samplePhotoLibrary.ts# Procedural high-res sample photography generator
│       │   ├── blurbSpecs.ts        # Renderer-side spread builder, TOC sync & DPI helpers
│       │   └── themesAndTemplates.ts# Theme definitions & legacy template adapter
│       └── components/              # Modular studio views, canvas, inspector & modals
│           ├── LibraryHome.tsx, CreationWizard.tsx, EditorWorkspace.tsx
│           ├── SpreadCanvas.tsx, InspectorPanel.tsx, PageFilmstrip.tsx
│           ├── PhotoTray.tsx, PhotoLibraryModal.tsx, BrokenImagesWizardModal.tsx
│           ├── FinalizingWorkspace.tsx, VersionsModal.tsx, MarginElementsModal.tsx
│           └── OrganizePagesModal.tsx, AutoFillModal.tsx, LightboxModal.tsx, ...
└── tests/                           # Unit & integration tests (node:test & Vitest)
```

---

## 5 Most Recent Changes

1. **Overflow Photo Memory, Spread-Scoped "Apply to All…" & Basic Style Design Reset**
   - Reducing a page or spread to fewer photo boxes now stashes displaced placed photos on the page/spread and automatically restores them when returning to a higher-count template.
   - Updated every **Apply to all…** menu (and scoped lock/margin controls) to include an **in this spread** option and show the active section's real name (e.g., *Main Body*, *Subsection Divider*) instead of generic *"this section"* text.
   - Applying any **Basic** template now clears inherited element designs (borders, rounded corners, shadows) while keeping placed photos and crops intact.

2. **Compact Cycle-Toggle Layout Filter Bar**
   - Refined the Layout tab filter bar into a crisp 2-row layout: `[All | 1 | 2 | 3 | 4 | 5+ | Blank]` on the top row, and two full-width cycle-through toggles on the bottom row switching between **Single Page ↔ Spread** and cycling **Any Captions → With Captions → No Captions**.

3. **Unified Cross-Spread Photo Manipulation, JSON Template Packs & Auto-Mirroring**
   - Enabled any photo box on an interior spread to drag and 4-corner resize freely across the center gutter with auto-promotion to a spanned 2-page photo and automatic re-attachment when moved back onto a single page, backed by full inspector parity for spanned photos.
   - Introduced declarative JSON extension template packs (`basic-pack.json` and starter `modern-pack.json` with bold borders), covering single-page and asymmetric/mixed 2-page spread layouts from Blank to 5+ photos.
   - Added automatic Left/Right horizontal mirroring for single-page templates and parity-shifted pages, with an inline **Mirror Left Pages** toggle in the Layout tab (while page-level flourishes and page numbers always mirror automatically).

4. **Built-In High-Resolution Sample Photo Library for Browser Testing**
   - Added a procedural high-resolution sample generator (`Load High-Res Samples (+12)`) directly inside the Photo Tray so every layout, zoom/DPI, spread, and preflight workflow can be tested immediately in browser fallback mode without needing local disk folders.

5. **Real 300 DPI sRGB Blurb PDF Exporter & Finalizing Studio (`0.2.10a` – `0.2.11a`)**
   - Built the full-screen **Finalizing & Export** workspace (full-res chrome-free preview, Specs Review, Page-by-Page inspector, Textbox-by-Textbox spellcheck proofreader, and unified preflight alerts with Edition tagging).
   - Implemented the Blurb PDF exporter (`src/main/pdfExporter.ts`) generating separate 300 DPI sRGB **Interior** and **Wraparound Cover** PDFs with exact bleed dimensions, rounded corners, custom font embedding, and spanned-photo gutter slicing.

---

## License

Built for LusterSoft's **BookSmith** (*LusterBlurb*) photo book studio workflow.
