# Google AI Studio — Phase 3 UI Build Prompt (LusterBlurb)

Copy and paste everything below the line into **Google AI Studio** (Build / App Builder mode, or Gemini chat with canvas). Once you're happy with the look and feel in AI Studio, download/export the generated React files and tell Antigravity to integrate them into `S:\AI-Studio-Apps\LusterBlurb\src\renderer\`.

---

## Copy-Paste Prompt

Build the complete, polished React + TypeScript + Tailwind CSS frontend UI for **LusterBlurb** (by LusterSoft) — a warm, modern, BookSmart-inspired desktop photo book creator for Blurb PDF-to-Book printing.

### Design Philosophy & Aesthetic
- **Target User:** A lifelong photo book maker who loved Blurb's retired **BookSmart** for its fast, friendly, clutter-free workflow and disliked BookWright's sluggish, overly technical interface.
- **Visual Style:** Warm editorial craft studio — soft stone/ivory workspace (`stone-100` / `stone-50`), crisp white tool panels with subtle `stone-200` borders, realistic paper shadows on book spreads, warm amber/terracotta accents (`amber-600` / `amber-700`), generous touch/click targets, clear icons (`lucide-react`), and zero visual clutter.
- **Important:** Do NOT use any Node.js or Electron imports (`fs`, `path`, `electron`) in the UI. Keep all data access behind a clean client adapter (`lusterClient.ts`) with a rich built-in **mock demo book** (including sample placeholder photos, a Cover, Copyright page, auto-updating Table of Contents, a Subsection divider, and Main Body photo pages) so the entire app is immediately interactive inside this preview.

### Technical Stack & Coordinate System
- **Stack:** React 19, TypeScript, Tailwind CSS, Zustand (for state + undo/redo history), and `lucide-react`.
- **Physical Print Units:** All page element coordinates (`x`, `y`, `width`, `height`) are stored in **inches** (`RectInches`) relative to the book's physical Blurb trim dimensions (e.g. `10×8 in`), rendered on screen via `pixelsPerInch * zoom`.
- **Supported Blurb Formats:** `5x5`, `7x7`, `8x10`, `10x8`, `12x12`, `13x11`.
- **Supported Cover Types:** `hardcover-dust-jacket` (with front/back flaps), `hardcover-imagewrap`, `softcover`, `layflat-imagewrap`.
- **Supported Sections:** `cover`, `copyright`, `about-author`, `toc`, `subsection`, `body`, `misc`.

### Core Screens & Components to Build

1. **`LibraryHome.tsx` & `NewBookWizard.tsx` (BookSmart-Style "My Books" Shelf)**
   - Clean shelf of saved book cards showing cover thumbnail, book title, Blurb format badge (`10×8 Landscape`), cover type, page count, photo count, and last-edited date.
   - Primary **"Create New Book"** button opening a friendly 2-step wizard:
     - Step 1: Book Title, Subtitle, Author, Blurb Format (visual aspect-ratio cards), Cover Type, and Paper Type.
     - Step 2: Pick a **Modern Theme** (`Modern Gallery`, `Warm Heirloom`, `Nordic Minimal`, `Travel Journal`, `Midnight Studio`) with live font & color palette preview.
   - Secondary **"Open Book Folder…"** button (wired to the client adapter).

2. **`EditorWorkspace.tsx` (Main Book Studio)**
   - **Top Toolbar:** Back to My Books, editable Book Title, Undo / Redo buttons, Zoom controls (`Fit`, `-`, `%`, `+`), Toggle Print Guides (`Bleed / Trim / Safe Margin`), **Smart Auto-Fill** button, **Organize Pages** button, and **Preflight & Export PDF** button.
   - **Left Panel — `PhotoTray.tsx`:**
     - Buttons: **Import Folder** and **Add Photos**.
     - Sort selector (default: **Oldest → Newest** by EXIF date) + filter pills (`All`, `Unused`, `Used`, `Duplicates`).
     - Clean 2-column thumbnail grid with clear status badges:
       - Green `Used` checkmark badge (with usage count if placed)
       - Amber `Dup` badge if duplicate hash detected
       - Red `Low Res` badge if placed below 200 DPI
     - Drag any photo from the tray directly onto a photo box on the canvas (or click to inspect in a **Full-Resolution Lightbox Modal** showing filename, date taken, and pixel dimensions).
   - **Center Stage — `SpreadCanvas.tsx`:**
     - Renders **2-page spreads side-by-side** (Page 1 right-hand solo, interior Left + Right spreads with a subtle realistic center gutter fold shadow, last page left-hand solo) AND a dedicated **Cover View** (Back Flap + Back + Spine + Front + Front Flap when Dust Jacket is selected).
     - Toggleable dashed print guides: red bleed line, dark trim line, subtle blue safe-margin & gutter zone.
     - Full direct manipulation:
       - Drop photos into photo boxes; drag inside a photo box to pan crop; resize/move any photo box or text box with corner handles and subtle snap-to-margin alignment.
       - Floating quick-action toolbar above the canvas: **+ Photo Box**, **+ Text Box**, **+ Spanned 2-Page Photo** (for interior spreads).
       - Click any text box to edit text inline; linked captions visually indicate their link to a photo box.
       - Automatic page numbers rendered at the bottom-outer corner (respecting per-page `visible` and `pinOnTop` settings), plus optional Header, Footer, and Sider text strips.
   - **Right Panel — `InspectorPanel.tsx` (Context-Aware):**
     - **Page & Layout Tab:**
       - Section Type selector (`Copyright`, `About Author`, `Table of Contents`, `Subsection`, `Main Body`, `Misc`).
       - If `Subsection`: editable **Subsection Title** field (automatically updates any `Table of Contents` page live!).
       - If `Table of Contents`: toggle for **Auto-Update from Subsections** vs. Manual.
       - Visual grid of modern **Page Templates** filtered by section & photo count (1, 2, 3, 4 photos, with/without captions, plus Blank Canvas) — switching templates preserves already-placed photos on that page!
       - **Save Current Page as "My Layout"** button.
       - Page Background selector (`Theme Default`, `Solid Color`, `Subtle Texture`, `Full-Bleed Photo` with opacity slider).
       - Page Number toggles (`Show Page Number`, `Pin Above Photos`) + Header / Footer / Sider toggles.
     - **Element Tab (when a Photo Box or Text Box is selected):**
       - *Photo Box:* Zoom/Crop slider (`1.0x–3.0x`), Rotate `90°` button, Border width & color picker, live **Print Quality DPI Meter** (`300+ DPI Great`, `200–299 DPI Fair`, `<200 DPI Low`), and **Linked Caption** controls (`Unlink Caption` or `Delete Photo & Caption`).
       - *Text Box:* Font family dropdown (curated serif, sans-serif, script fonts + "Import Custom Font" button), font size, Bold / Italic / Underline, alignment, text color, and Delete button.
     - **Theme Tab:** Switch the book's global Modern Theme live.
   - **Bottom Bar — `PageFilmstrip.tsx`:**
     - Scrollable horizontal strip of mini page/spread thumbnails starting with **Cover**, followed by numbered interior spreads with section badges, plus **+ Add Page / Section** button.
     - Clicking **Organize Pages** opens a clean grid modal where pages can be dragged and dropped to reorder (automatically updating Table of Contents page numbers!).

3. **Modals (`AutoFillModal.tsx` & `PreflightModal.tsx`):**
   - **Smart Auto-Fill Modal:** Pick photo source (`All Unused Photos` or `All Photos`), layout density (`1`, `2`, `3`, `4` per page, or `Auto Mix` based on orientation), and `Include Linked Captions` toggle, then generate pages into the Main Body.
   - **Preflight & Export Modal:** Displays a friendly checklist (Even page count, Low-DPI warnings, Empty photo boxes, Safe-margin checks) with clickable **Jump to Page** links, plus an optional **Blurb Cover Calculator Override** accordion and **Export Interior & Cover PDFs** button.

### Code Organization
Structure the code cleanly under modular components (`LibraryHome`, `NewBookWizard`, `EditorWorkspace`, `PhotoTray`, `SpreadCanvas`, `InspectorPanel`, `PageFilmstrip`, `AutoFillModal`, `PreflightModal`, `LightboxModal`, and `bookStore.ts`) using strict TypeScript interfaces that match our `BookProject`, `PhotoAsset`, `BookPage`, `PhotoBoxElement`, `TextBoxElement`, and `SpannedPhotoElement` data model.
