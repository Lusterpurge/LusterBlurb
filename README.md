# BookSmith *(codename: LusterBlurb)* — `v0.6.0`

**A warm, modern, BookSmart-inspired desktop and browser photo book studio for Blurb PDF-to-Book printing — by LusterSoft.**

BookSmith brings back the fast, tactile, clutter-free photo book workflow inspired by Blurb's classic BookSmart, engineered on a physical-inch coordinate model (`RectInches`), a scalable Electron + React architecture built for 200+ page books, JSON extension packs for themes and templates, and a real 300 DPI sRGB Blurb PDF exporter.

---

## Support & Compatibility

### Platforms & Runtimes
- **Desktop App (Electron):** Windows 10/11 and macOS (Apple Silicon) with native file dialogs, quarantined photo libraries in `Documents/PhotoBooks/`, multi-threaded image proxying (`sharp` + `worker_threads`), crash-safe atomic saves, native OS spellchecking, and 300 DPI PDF export.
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

## Download & Install (macOS & Windows)

Download the latest installer for your computer from the [**GitHub Releases page**](https://github.com/Lusterpurge/LusterBlurb/releases).

### Installing on macOS (Apple Silicon)
1. Download the Apple Silicon macOS installer (`BookSmith-*-arm64.dmg`) from the latest GitHub Release (for M1, M2, M3, M4 Macs).
2. Double-click the downloaded `.dmg` file and drag **BookSmith** into your **Applications** folder.
3. **First-time launch (macOS Gatekeeper):** Because BookSmith is an independent family release using ad-hoc signing (without a paid Apple notarization certificate), macOS will block the very first launch after downloading or updating:
   - **macOS 15 (Sequoia) and newer:** Double-click **BookSmith** in your **Applications** folder once, click **Done** on the Gatekeeper dialog, then open **System Settings → Privacy & Security**, scroll down to the **Security** section, and click **Open Anyway** next to BookSmith.
   - **macOS 14 (Sonoma) and earlier:** **Right-Click (or Control-Click)** **BookSmith** in **Applications** and choose **Open** → click **Open** in the confirmation dialog.
   - **Terminal shortcut (any macOS version, especially if the Dock icon bounces endlessly):** Enable **System Settings → Privacy & Security → App Management → Terminal**, then run:
     ```bash
     pkill -9 BookSmith 2>/dev/null; sudo xattr -cr /Applications/BookSmith.app && sudo codesign --force --deep --sign - /Applications/BookSmith.app && open /Applications/BookSmith.app
     ```
     *(Or run `bash scripts/mac-install.sh` to cleanly install a fresh inode from the `.dmg`, strip quarantine, re-sign, and launch. See [docs/MACOS_LAUNCH_TROUBLESHOOTING.md](./docs/MACOS_LAUNCH_TROUBLESHOOTING.md) for the full root-cause log and diagnostic commands.)*
   - After this one-time approval, BookSmith opens normally with a regular double-click.
4. Your photo books are saved cleanly in **`Documents/PhotoBooks/`**.

### Installing on Windows 10 / 11
1. Download the Windows installer (`BookSmith Setup *.exe`) from the latest [**GitHub Release**](https://github.com/Lusterpurge/LusterBlurb/releases).
2. Double-click the `.exe` file to launch the installer.
3. **First-time launch (Windows SmartScreen):** If Windows Defender SmartScreen shows *"Windows protected your PC"*, click **More info** and then **Run anyway**.
4. Follow the installer prompts (you can choose your install folder and optionally add a Desktop shortcut), then launch **BookSmith**.
5. Your photo books are saved cleanly in **`Documents\PhotoBooks\`**.

### Getting Started & Updates
- **Fresh Shelf + Optional Examples:** New installs start with a clean, empty bookshelf. Click **Load Sample Books (2)** on the welcome card anytime to load two example books — a horizontal `10×8` (*Pacific Light*) and a vertical `8×10` (*Kyoto & Stillness*).
- **Updating BookSmith:** Click the **BookSmith** logo in the top-left corner of the Bookshelf and press **Check for Updates** to see when a newer release is available on GitHub. Your books in `Documents/PhotoBooks/` remain untouched across updates.

---

## Developer Setup (Building from Source)

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Lusterpurge/LusterBlurb.git
cd LusterBlurb
git checkout desktop-app
npm install
```

### 2. Run the Desktop App Locally (Electron + Vite)

```bash
npm run dev
```

This starts Vite (`http://localhost:5173`), compiles the Electron main process, and launches the desktop **BookSmith** window.

### 3. Type-Check, Test & Build Installers

```bash
# TypeScript type-check (renderer & Electron main)
npm run typecheck

# Run full Vitest suite (16 suites / 90 tests)
npm test

# Production build (dist/ + dist-electron/)
npm run build

# Package native installers locally (outputs to release/)
npm run dist:win   # Windows .exe (NSIS)
npm run dist:mac   # macOS .dmg (Apple Silicon)
```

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

## 5 Most Recent Version Updates

1. **`v0.3.2a` *(2026-12-23)* — Unified Setup Scale, Dev Layout Toggles, Editing Ergonomics & Cascading Named Chapters**
   - Anchored Setup **Book Cover** and **Sample Spread** previews to the same fixed Cover scale with scrolling on large trims, centered the Setup sub-bar with top-bar **Dev** layout comparison toggles, and added an Import **`?`** help guide for Library Health & the 3 preview resolutions.
   - Reorganized the Editing sub-bar (**Save / Versions / Undo-Redo** left, **Wheel / Zoom / Print Guides** center), moved **Smart Auto-Fill** to the Photos pane footer, renamed **Preview Book & Export**, stacked **Organize Pages** above **+ Add Page** in an expanded filmstrip with delete confirmation, after-spread insertion, and drag-to-swap pages, defaulted empty canvas clicks to **Layout**, renamed **Main Body** to **Photo Pages**, defaulted **Chapter Titles** to **Minimal Title Plate** with two-way Title/Subtitle/TOC sync, and introduced cascading named chapter sections with quoted **Apply to all…** menus.

2. **`v0.3.1a` *(2026-12-22)* — Setup Draft Autosave, `½"` Dotted Scale Grid, Style Default Fonts & Import Progress**
   - Added automatic **Setup Draft** saving/discarding on **My Bookshelf**, a fixed-scale `½" × ½"` dotted drafting mat preserving true book aspect ratios across all Setup steps, renamed **Subsection Dividers** to **Chapter Titles**, built a scrollable 2-column Template Style picker with automatic default font pairing, added batch photo import progress tracking, carried full Setup theme/size specs into new books, and placed **Page** as the first Inspector tab.

3. **`v0.3.0v` *(2026-12-22)* — Full-Window Creation & Setup Studio with Live Preview & Inline Photo Manager**
   - Moved Setup out of its modal popup into a full-window studio with an unbound **2-panel → seamless 3-panel** layout (**Photos | Live Cover & Section Preview | Controls**), reordered steps (**1. Specs**, **2. Sections**, **3. Theme**, **4. Import**), Blurb spec dropdowns with crisp vector diagrams, live spine width & approximate Blurb pricing estimates, template-registry styles (**Basic** & **Modern**) with annotated color/font diagrams, live auto-apply for existing books, and an embedded shared **Photo Library Manager**.

4. **`v0.2.27u` *(2026-12-22)* — Unified Studio Top Bar & Reorganized Editing Secondary Toolbar**
   - Unified the 3-zone top bar across **My Bookshelf**, **Editing**, and **Finalizing** (showing the open book title on the left, **Setup | Editing | Finalizing** with an amber/orange underline in the center, and dynamic phase actions on the right), and moved Editing/Navigation/Print Guides to the left and Versions/Smart Auto-Fill/Setup shortcuts to the right of the Editing secondary toolbar.

5. **`v0.2.26t` *(2026-12-22)* — Centered Book Shelf, Blurb Link, Unified Tip Card & Hidden DEV Mode**
   - Centered bookshelf cards when fewer than 3 books exist, added `by LusterSoft` beneath the BookSmith logo, placed a Blurb-blue `blurb.com` hyperlink directly beneath the shelf header divider, wrapped the 60%-width Studio Tip into a single separated two-part card, and added a hidden **Developer Mode** (`Alt+Shift+D` or 5× click on the About version badge) with a dotted-orange **`DEV Books`** shelf-count tester (`0–20`).

---

## Changelog & License

- **Full Version History:** See [CHANGELOG.md](./CHANGELOG.md) for all releases since `v0.1.1a`.
- **License:** Built for LusterSoft's **BookSmith** (*LusterBlurb*) photo book studio workflow.
