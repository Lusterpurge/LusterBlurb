# BookSmith (codename: LusterBlurb) Changelog

## [0.6.3t] - 2027-01-01
### Changed, Optimized & Hardened (Full Desktop Shell Rebuild — `minShell=0.6.3t`)
- **Apple Silicon (`arm64`) & Multi-Core Photo Pipeline (`photoWorker.ts`, `photoManager.ts`):**
  - Added APFS Copy-on-Write (`COPYFILE_FICLONE`) photo import cloning for instant zero-byte copies when importing from the same Mac SSD volume (with automatic cross-volume / Windows NTFS fallback).
  - Added an Apple Silicon native hardware HEIC/HEIF conversion fast-path via `/usr/bin/sips` (~15–25× faster than WASM `heic-convert`), retaining automatic `sharp` + `heic-convert` fallback on Windows.
  - Eliminated double full-resolution decoding during photo import by decoding camera originals once into the oriented preview WebP buffer and cascading the 400px thumbnail from that buffer, enabled `{ failOn: 'none' }` for vendor JPEG metadata tolerance, cached worker directory checks, and scaled auto worker concurrency via `os.availableParallelism()` up to 6 threads on 8+ core CPUs.
- **Cross-Platform macOS & Windows Backend Hardening (`bookIndex.ts`, `projectStore.ts`, `main.ts`, `saveQueue.ts`, `pdfExporter.ts`, `rendererUpdater.ts`):**
  - Added case-safe `isPathInsideDir` and backslash-tolerant `normalizeRelativeMediaPath` across `luster-media://`, book deletion, external media adoption, and PDF export to eliminate Windows drive-letter casing false `403`s and backslash portability issues.
  - Hardened book folder/filename sanitization against Windows-invalid trailing dots/spaces (e.g., titles ending in `...`) and Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`), and set `app.setAppUserModelId` on Windows.
  - Serialized concurrent `BookIndex.hydrate()` calls via a single-flight mutex, parallelized `listSummaries()` sidecar reads, switched PDF exports to atomic writes (`writeFileAtomic`) + tolerant `sharp({ failOn: 'none' })`, and auto-cleaned superseded `updates/versions/` folders on full `.dmg`/`.exe` shell upgrades.
- **Strict Apple Silicon (`arm64` only) & Windows (`x64`) Packaging (`package.json`, `build.yml`, `AboutModal.tsx`):**
  - Explicitly pinned `--arm64` on macOS (`minimumSystemVersion: "12.0"`, excluding any Intel `darwin-x64`, Windows `ia32`, and `.map` files from `app.asar`) and `--x64` on Windows, bumped `lusterMinShellVersion` to `"0.6.3t"` to trigger the full-installer update flow, and added a prominent **Download Full Installer** button in **About BookSmith**.

## [0.6.2a] - 2027-01-01
### Added
- **Accurate Miniature Page & Cover Previews (`MiniPagePreview.tsx`, `MiniCoverPreview.tsx`, `coverSnapshotCache.ts`, `PageFilmstrip.tsx`, `OrganizePagesModal.tsx`, `LibraryHome.tsx`):**
  - Replaced simplified single-photo/placeholder thumbnails across the **Bottom Filmstrip**, **Organize Pages & Spreads** modal, and **Bookshelf** cover cards with scaled physical-inch previews displaying actual page backgrounds (solid, textures, photo opacity), cropped/zoomed/rotated photos, borders, shadows, typography text boxes, header/footer/sider strips, margin flourishes & page numbers, gutter shading, exact-rect spanned 2-page photos, and full Studio/Manual front covers.
  - Added a lightweight `localStorage` cover snapshot cache with lazy background hydration so Bookshelf cover cards stay 100% renderer-only and hot-updatable.
- **Multi-Spread Selection & Scoped Apply Menus (`PageFilmstrip.tsx`, `bookStore.ts`, `chapterSections.ts`, `InspectorPanel.tsx`, `MarginElementsModal.tsx`, `uiTypes.ts`):**
  - Added `Shift+Click` (contiguous range) and `Cmd/Ctrl+Click` (toggle) multi-spread selection in the bottom filmstrip with amber highlight rings, check badges, and a floating selection status banner with a **Clear** action.
  - Added `"Apply to selected spreads (N)"` / `"{Lock|Unlock} selected spreads (N)"` as the **top option** (hidden when multiple spreads are not selected) across **Page** (Page Frame Lock, Background, Page Numbers/Margins/Strips, Margin Elements modal), **Layout** (single-page and 2-page spread templates), and **Theme** apply menus.
- **In-App Post-Update Notification Popup (`App.tsx`):**
  - Added a one-shot floating confirmation banner (`"Your UI was updated to version …"`) shown right after an in-app UI hot-update finishes reloading, with **OK** dismiss and **Version Details** shortcut.

## [0.6.1a] - 2027-01-01
### Changed & Improved
- **Photo Tray Thumbnail Size Popup Button (`PhotoTray.tsx`, `devLayoutPrefs.ts`, `DevLayoutMenu.tsx`):**
  - Replaced the inline header `S / M / L` buttons with a single **Thumbnail Size** button fixed to the left of **Smart Auto-Fill** in the Photo Tray footer, opening a popup menu to switch between **Small**, **Medium** (default), and **Large**.
  - Made **Thumbnail Size** presets the default and retained the draggable right-edge pane divider as a **DEV-only** experiment.
- **Medium Default Page Filmstrip (`PageFilmstrip.tsx`, `DevLayoutMenu.tsx`):**
  - Set the default bottom filmstrip thumbnail height to **Medium** (`76px`) with dynamic container height (`h-36` for Medium, `h-44` for Large) to prevent vertical clipping.
  - Kept the filmstrip size switcher strictly as a **DEV-only** option.

## [0.6.0a] - 2027-01-01
### Added
- **In-App UI / Renderer Hot-Update System (`src/main/rendererUpdater.ts`, `updater.ts`, `main.ts`, `preload.ts`, `lusterClient.ts`, `App.tsx`, `AboutModal.tsx`, `scripts/build-renderer-update.mjs`, `.github/workflows/build.yml`):**
  - Added support for lightweight renderer-only updates (`renderer-update.json` + ~433 KB `renderer-bundle.json.gz`, reusing unchanged bundled demo `.jpg` assets via SHA-256) downloaded into `<userData>/updates/` without modifying `/Applications/BookSmith.app` or re-triggering macOS Gatekeeper.
  - Enforces HTTPS + GitHub host allowlist, exact byte-size and SHA-256 verification, optional Ed25519 signature verification (`scripts/generate-update-keypair.mjs`), path-traversal/extension guards, gzip-bomb limits, and `IPC_API_VERSION` / `minShellVersion` compatibility checks.
  - Added automatic boot rollback (load failure, repeated unconfirmed boots, or 12s watchdog) plus a **Revert to Built-in** button in **About BookSmith**, and auto-cleanup whenever a newer full `.dmg`/`.exe` installer is installed.
  - Updated GitHub Actions (`build.yml`) to build and attach `renderer-update.json` and `renderer-bundle.json.gz` to every tagged release.
- **Early Pre-`whenReady` Startup Trace & macOS Troubleshooting Toolkit (`src/main/startupTrace.ts`, `scripts/mac-install.sh`, `docs/MACOS_LAUNCH_TROUBLESHOOTING.md`):**
  - Added zero-dependency startup breadcrumb logging to `~/Library/Logs/BookSmith/startup-trace.log` (`module-load`, `app-ready`, `window-created`, `window-did-finish-load`, `diagnostics-complete`) to distinguish Gatekeeper `_dyld_start` blocks from JS hangs.
  - Added a bash-safe clean-install helper (`scripts/mac-install.sh`) that clears DMG quarantine, copies to a fresh inode, strips xattrs, ad-hoc re-signs for a fresh CDHash, verifies, installs, and launches BookSmith.
  - Documented the full macOS launch-hang root-cause audit in `docs/MACOS_LAUNCH_TROUBLESHOOTING.md` and updated `AboutModal.tsx` and `README.md`.

### Changed & Fixed
- **Lazy-Loaded Native Image Modules (`src/main/main.ts`):** Moved `photoManager` (`sharp`, `exifr`, `heic-convert`) and `pdfExporter` (`sharp`, `pdf-lib`, `@pdf-lib/fontkit`) to on-demand `await import(...)` inside IPC handlers so app launch loads zero native image libraries.
- **Enhanced macOS Startup Diagnostics (`src/main/startupDiagnostics.ts`):** Decodes `com.apple.quarantine` hex flags (`0x0040` user-approved vs. unapproved), logs `com.apple.provenance`, captures `codesign -dv` metadata (`CDHash`, `flags`, `TeamID`), bumps `codesign --verify --deep --strict` timeout to 8s, and records `spctl --assess` Gatekeeper verdict.
- **Version Suffix Ordering (`src/main/updater.ts`):** Fixed `compareVersions()` to compare letter suffixes alphabetically (`0.5.5b` > `0.5.5a` < `0.5.5`).

## [0.5.5a] - 2027-01-01
### Added & Improved
- **Lightbox 100% Zoom Centering, Focal-Point Click & Drag-to-Pan (`LightboxModal.tsx`):**
  - Entering **100%** view now centers on the middle of the photo (via the toolbar button) or directly on the clicked point (when clicking on the image in Fit view, e.g., a face).
  - Added click-and-drag panning in 100% view and double-click to return to Fit view.
- **Draggable Left Photo Tray Divider + DEV S/M/L Preset Fallback (`PhotoTray.tsx`, `devLayoutPrefs.ts`, `DevLayoutMenu.tsx`):**
  - Added a draggable right-edge divider (`248px`–`520px`, persisted in `localStorage`, double-click to reset) that keeps 2 columns and dynamically scales the uncropped contact-sheet thumbnails up or down.
  - Added a **DEV** toggle to switch to a lightweight **S / M / L** thumbnail size preset bar in the Photo Tray header.
- **DEV Bottom Filmstrip Size Presets (`PageFilmstrip.tsx`, `devLayoutPrefs.ts`, `DevLayoutMenu.tsx`):**
  - Added a **DEV** toggle to expose **Compact / Medium / Large** thumbnail size presets on the bottom filmstrip bar.
- **Spread-Grouped Organize Pages & Cross-Spread Filmstrip Reorganization (`OrganizePagesModal.tsx`, `PageFilmstrip.tsx`):**
  - Grouped **Organize Pages & Spreads** visually by facing spreads (`Page 1 (Right)`, `Pages 2–3`, etc.) with per-spread **Swap** buttons while preserving full individual-page drag/drop, move, and delete controls.
  - Extended bottom filmstrip drag-and-drop so any page on any visible spread can be dragged to swap Left ↔ Right within its spread or inserted into any other visible spread.

## [0.5.4f] - 2026-12-31
### Added
- **Startup Security & Permissions Diagnostics Log (`src/main/startupDiagnostics.ts`, `main.ts`, `preload.ts`, `lusterClient.ts`, `AboutModal.tsx`):**
  - Automatically checks App Data/Logs read-write access, `Documents/PhotoBooks` permissions, packaged photo worker availability, and (on packaged macOS builds) `com.apple.quarantine` status and `codesign --verify --deep --strict` on startup, saving a timestamped report to `<userData>/logs/startup-diagnostics.log`.
  - Added a **Security & Permissions Log** section to the **About BookSmith** modal with live status badges, actionable remediation hints, a **Re-check** button, and a 1-click **Open Logs Folder** shortcut.

### Fixed & Improved
- **Smooth, Zero-Jitter Left Photo Tray Scrolling (`PhotoTray.tsx`):**
  - Replaced flow-spacer virtualization (whose mismatched row height fought Chromium scroll anchoring and re-rendered on every scroll pixel) with invariant-height, GPU-positioned (`translate3d`) virtual rows, `overflow-anchor: none`, and `requestAnimationFrame` row-range throttling.
- **Accurate Portrait & Landscape Thumbnails (`PhotoTray.tsx`, `PhotoLibraryManager.tsx`, `SetupWorkspace.tsx`):**
  - Switched photo thumbnails from cropped `4:3` `object-cover` tiles to cohesive Lightroom-style square contact-sheet matte frames using `object-contain` with subtle print shadows, so horizontal, vertical, and square photos display their true aspect ratio while keeping rows, badges, and filenames cleanly aligned.

## [0.5.3f] - 2026-12-31
### Fixed
- **macOS Launch Hang / Bouncing Dock Icon (`src/main/main.ts`, `package.json`, `.github/workflows/build.yml`):**
  - Removed unnecessary `BrowserWindow({ icon })` path on macOS (macOS uses the `.app` bundle's `icon.icns` natively) and unpacked `assets/icon.png` for Windows/Linux.
  - Moved `createWindow()` ahead of `bookIndex.hydrate()` in `app.whenReady()` so macOS `~/Documents/PhotoBooks` permission prompts or filesystem delays never prevent the main window from opening.
  - Generated `build/icon.icns` with Apple's native `sips` + `iconutil` in macOS CI right before DMG packaging.

## [0.5.2f] - 2026-12-31
### Fixed
- **Photo Link Persistence Across Book Reloads (`SetupWorkspace.tsx`, `CreationWizard.tsx`, `bookIndex.ts`, `saveQueue.ts`, `tests/manualSaveRecovery.test.ts`):**
  - Fixed new-book photo staging passing a mismatched `staging-<title>` ID instead of `draftIdRef.current`, which previously quarantined photos in one folder while saving `.booksmith` in a sibling folder and broke all photo links after exiting and returning to the book.
  - Preserved in-memory staged book folder mappings across `BookIndex.hydrate(true)` and `listSummaries()` before a book's first `.booksmith` save is written.
  - Added `adoptExternalMediaFilesInProject` in `saveQueue.ts` to automatically copy referenced external `luster-media://` photo tiers into the book's own folder before stripping URLs to relative paths.

### Added
- **Native macOS & Windows App Icons (`build/icon.icns`, `build/icon.ico`, `build/icon.png`, `assets/icon.png`, `package.json`, `main.ts`):**
  - Designed and packaged a solid, sculptural white open hardcover book icon on BookSmith's default amber-orange theme gradient for both macOS (`.icns` squircle) and Windows (`.ico` multi-resolution + NSIS installer icons), plus runtime Electron window/Dock icon wiring.

## [0.5.1f] - 2026-12-28
### Fixed
- **macOS Apple Silicon Ad-Hoc Signing & ARM-Only Builds (`package.json`, `.github/workflows/build.yml`, `README.md`, `AboutModal.tsx`):**
  - Switched `build.mac` from `"identity": null` to explicit ad-hoc signing (`"identity": "-"`, `"hardenedRuntime": false`, `"gatekeeperAssess": false`, `"notarize": false`) so Apple Silicon Macs no longer reject downloaded DMGs as *"damaged and can't be opened"*.
  - Targeted Apple Silicon (`arm64`) only for macOS DMG builds and added `codesign --verify --deep --strict` verification in GitHub Actions.
  - Updated README and in-app **macOS First-Launch Help** / update prompts for macOS 15 (Sequoia) and newer (**System Settings → Privacy & Security → Open Anyway** and `xattr -cr` shortcut).
- **Packaged Local Photo & Directory Imports + Electron 36 Drag-and-Drop (`photoWorker.ts`, `photoManager.ts`, `package.json`, `preload.ts`, `lusterClient.ts`, `CreationWizard.tsx`, `PhotoLibraryManager.tsx`, `tests/photoManager.test.ts`):**
  - Removed the relative `./projectStore` runtime import from `photoWorker.ts` and added all transitive `sharp`, `exifr`, and `heic-convert` runtime dependencies to `build.asarUnpack` so packaged `worker_threads` no longer crash with `MODULE_NOT_FOUND`.
  - Added automatic bounded in-process fallback in `runWorkerPool` if worker threads fail unexpectedly, and hardened directory scanning for macOS symlinks and unreadable nested folders.
  - Replaced deprecated `File.path` drag-and-drop lookups with Electron's `webUtils.getPathForFile` bridge and added a packaging regression test in `tests/photoManager.test.ts`.

## [0.5.0v] - 2026-12-24
### Re-versioning (Christmas Release)
- Promoted BookSmith to **`v0.5.0v`** (displayed as **`v0.5.0`** to standard users) for the inaugural cross-platform Windows & macOS GitHub Release.

## [0.4.9t] - 2026-12-24
### Fixed
- **Windows CI Temp Path URL-Encoding Test Fix (`tests/manualSaveRecovery.test.ts`, `tests/versionHistory.test.ts`):**
  - Parsed `luster-media://` URLs via `new URL(src).searchParams.get('book')` instead of string-matching `encodeURIComponent()`, fixing false test failures on Windows runners whose `TEMP` path contains `RUNNER~1` (`~` vs `%7E`).

## [0.4.8u] - 2026-12-24
### Documentation
- **Windows & macOS End-User Install Guide (`README.md`):**
  - Added dedicated step-by-step download & installation instructions for **macOS** (Apple Silicon `arm64` & Intel `x64` `.dmg`, plus Gatekeeper first-launch walkthrough) and **Windows 10/11** (`.exe` installer + SmartScreen steps), along with update checking and accurate developer build commands.

## [0.4.7a] - 2026-12-24
### Fixed & Added (Backend & Cross-Platform Compatibility Audit)
- **Desktop Plan Draft & Cover Studio Shelf Persistence (`src/main/bookIndex.ts`):**
  - Persisted `isSetupDraft`, `setupDraftTab`, and `themeSelection` in `FastBookSummary` (`summary.json`) so Plan Drafts retain their badge and resume directly into Plan after app restart on Windows and macOS.
  - Resolved Book Shelf cover thumbnails from `cover.studio.photoId` before falling back to `cover.frontPhotoId`.
- **PDF Exporter v0.4 Parity & Bundled Cover Studio Fonts (`src/main/pdfExporter.ts`, `assets/fonts/`):**
  - Added missing `standard-matte` (`0.0044"`) and `layflat-matte` (`0.0115"`) Blurb paper calipers to `PAPER_CALIPER`.
  - Bundled all 9 new Cover Designer Studio OFL `.ttf` display fonts (*Abril Fatface*, *Antonio*, *Archivo Black*, *Bebas Neue*, *Bodoni Moda*, *Bricolage Grotesque*, *Libre Baskerville*, *Shippori Mincho*, *Syne*) in `assets/fonts/` and registered them in `pdfExporter.ts` for offline 100% embedded PDF typography on both macOS and Windows.
  - Wired `cover.studio` photo/spine/blurb/flap/headline-font overrides into Wraparound Cover PDF export.
- **Native Window Title & External Link Polish (`src/main/main.ts`):**
  - Applied `formatDisplayVersion(APP_VERSION, false)` to the native Electron window title bar (`BookSmith 0.4.7`) and allowed `blurb.com` alongside `www.blurb.com` in `luster:openExternalUrl`.

## [0.4.6a] - 2026-12-24
### Added & Changed
- **Clean Empty Bookshelf on New Installs (`lusterClient.ts`, `LibraryHome.tsx`):**
  - Fresh installs now open to an empty bookshelf instead of auto-seeding demo books into `Documents/PhotoBooks/`.
- **On-Demand Showcase Sample Books (`showcaseSampleBooks.ts`, `bookStore.ts`, `LibraryHome.tsx`):**
  - Added a **Load Sample Books (2)** button on the empty bookshelf (and a subtle **Load Sample Books** button in the shelf bar when not yet loaded) that creates two updated showcase books built from BookSmith's bundled photography and v0.4 design features:
    - **Pacific Light (Horizontal `10×8` · Hardcover Dust Jacket · ProLine Uncoated):** Features Cover Designer Studio (*Pacific Highway*), ALL CAPS spine, Title Page, auto-updating Table of Contents, Modern bordered spreads, a 2-page full-bleed spanned panorama, and Colophon.
    - **Kyoto & Stillness (Vertical `8×10` · Hardcover ImageWrap · ProLine Pearl):** Features Cover Designer Studio (*Kyoto Obi* wraparound band), ALL CAPS spine, Title Page, Dedication, Foreword, portrait gallery spreads, a 2-page spanned mist spread, and Colophon.

## [0.4.5a] - 2026-12-24
### Added & Improved
- **Spine All-Caps Option & Descender-Safe Vertical Spine Rendering (`coverStudioEngine.ts`, `CoverDesignerStudioModal.tsx`, `InspectorPanel.tsx`, `CoverStudioFullWrapRenderer.tsx`, `SpreadCanvas.tsx`, `FinalizingWorkspace.tsx`, `pdfExporter.ts`):**
  - Added a **Convert spine text to ALL CAPS** toggle in **Cover Designer Studio → Back, Spine & Flaps** and an inline **All Caps** toggle beside **Spine Text** in **Inspector → Cover Settings**, synced across Studio covers, Manual covers, Review full-res previews, and PDF export so lowercase descenders (`g`, `j`, `p`, `q`, `y`) never get clipped on narrow vertical spines.
  - Increased vertical spine line-height (`1.35`) across Studio, Manual, and Review renderers so mixed-case spine descenders also stay cleanly unclipped.
- **Clickable Placed Page Numbers in Image Preview (`blurbSpecs.ts`, `LightboxModal.tsx`, `PhotoTray.tsx`, `bookStore.ts`):**
  - Added `getPhotoPlacementTargets()` to map every placement of a photo across **Cover** (front, back, overlays, manual wrap), **interior pages**, and **2-page spanned spreads**, aligned with `computePhotoUsageStats()`.
  - Updated the photo preview lightbox footer to display clickable page badges (e.g., `Cover`, `Page 4`, `Pages 6–7`) right beside `Placed N time(s)`; clicking any badge closes the preview (and Photo Library Manager if open) and jumps directly to that spread/page in Editing with the photo element selected.
- **Edge-to-Edge Fit Zoom in Cover Designer Studio (`CoverDesignerStudioModal.tsx`):**
  - Replaced hardcoded pixel caps with a live `ResizeObserver`-driven stage fit calculation for both **`Front Only`** and **`Full Wrap`** views, plus a sleeker bottom Curator Note strip, so covers scale right up to the edges of the center canvas across all screen sizes without clipping or overflow.

## [0.4.4a] - 2026-12-24
### Fixed & Added
- **Pixel-Aligned Front, Spine & Back Cover Continuity (`CoverStudioRenderer.tsx`, `CoverStudioFullWrapRenderer.tsx`):**
  - Locked **Kyoto Obi**'s wraparound washi obi band to identical vertical geometry (`top: 62%, height: 27%`) across the Back Cover, Spine, and Front Cover so the horizontal band and hairline borders align flush across all three panels.
  - Aligned back-cover and spine decorative rules and frames across **Milanese Arch**, **Silk Road Folio**, **Mid-Century Poster**, **Zurich Grid**, **Seoul Overlook**, and **Phaidon Split** to match each archetype's front cover proportions cleanly.
- **Removed Archetype Country Fallback Text from Back Covers (`CoverStudioFullWrapRenderer.tsx`):**
  - Stopped printing archetype country/region labels (*"Japan"*, *"Italy"*, *"Germany"*, *"Denmark / Sweden"*, etc.) on the back cover when no **Edition / Year / Location Tag** is specified.
- **Auto-Sized Vertical Spine Typography (`coverStudioEngine.ts`, `CoverStudioFullWrapRenderer.tsx`, `SpreadCanvas.tsx`, `FinalizingWorkspace.tsx`):**
  - Added `computeAutoSpineFontSizePx()` to automatically scale spine text within a legible min–max range so longer titles fit cleanly inside their vertical spine box (including Kyoto Obi's upper spine above the obi band) without cutting off.
- **Unselect Cover Elements on Outside Click (`bookStore.ts`, `CoverManualFrontPanel.tsx`):**
  - Clicking outside any cover photo or text box (anywhere on the cover wrap or drafting mat) now cleanly unselects the active cover element.
- **Remove Photo from Photo Box (`InspectorPanel.tsx`):**
  - Added a **"Remove Photo from Photo Box"** button directly above **"Delete Photo Box"** (and **"Delete Cover Photo Box"**) in the **Element** tab for all photo boxes (interior single-page, spanned 2-page, cover overlay, converted cover, and manual cover), clearing the assigned photo and resetting crop/rotation while keeping the photo frame intact.

## [0.4.3a] - 2026-12-24
### Added & Changed
- **Full-Wrap Cover Design Language Across All 14 Archetypes (`CoverStudioFullWrapRenderer.tsx`, `coverStudioEngine.ts`, `SpreadCanvas.tsx`, `FinalizingWorkspace.tsx`):**
  - Extended every Cover Designer Studio archetype's bespoke visual language across the **Back Cover**, **Spine**, and **Dust-Jacket Flaps** (when Dust Jacket binding is active) — including wraparound obi bands, hairline editorial frames, geometric rules, archival badges, back-cover blurbs, optional back-cover portrait/plate photos, and flap notes.
  - Added 2 new single-image continuous wrap-spanning archetypes (bringing the studio batch to **14 archetypes**): **Patagonia Panorama** (*Americas*, full-bleed continuous photograph wrapping seamlessly across Back Cover → Spine → Front Cover) and **Nordic Frieze** (*European*, non-full-bleed horizontal panoramic ribbon framed inside chalk-linen architectural margins).
- **Cover Designer Studio `Front Only` & `Full Wrap` Views + Back/Spine/Flap Controls (`CoverDesignerStudioModal.tsx`):**
  - Added a **`Front Only` | `Full Wrap`** view switcher in the Studio modal header, automatically switching to `Full Wrap` when selecting a wrap-spanning archetype or editing back/spine/flap settings.
  - Added a **`Back, Spine & Flaps`** tab in the left rail with live toggles and inputs for Spine Title, Back Cover Blurb, Back Cover Photo picker, and Front/Back Dust-Jacket Flaps, plus a **`Full Wrap (2)`** filter pill in the design gallery.
- **Top Cover Canvas Pill, Default Overlay Mode & Developer Convert-to-Editable Mode (`SpreadCanvas.tsx`, `CoverManualFrontPanel.tsx`, `InspectorPanel.tsx`, `bookStore.ts`, `DevLayoutMenu.tsx`, `devLayoutPrefs.ts`):**
  - Moved the **`Cover Studio | Manual Canvas`** switcher pill into the stationary top canvas toolbar center slot, alongside **`Open Studio`** and **`+ Photo Box` / `+ Text Box`** quick-add buttons in Overlay Mode (or **`Convert to Editable`** when Convert Mode is selected in DEV).
  - Enabled **Overlay Mode** by default so users keep their Designer Studio cover cleanly underneath while adding movable/resizable photo and text boxes anywhere across the front cover, back cover, and flaps.
  - Added a **Studio Cover Canvas Editing** toggle in the **DEV** menu to test **Convert to Editable Elements**, which explodes the active Studio cover into movable photo and text boxes across the full wrap while preserving decorative bands, borders, and graphic rules as a fixed non-moving backdrop.
- **Defaulted Text Box Editing Back to Single-Click to Type (`devLayoutPrefs.ts`, `DevLayoutMenu.tsx`, `SpreadCanvas.tsx`, `CoverManualFrontPanel.tsx`):**
  - Restored **Single-Click to Type** as the default text-box interaction (preventing accidental drags when clicking a text box to edit) while keeping **Two-Click to Type** available in Developer Controls.

## [0.4.2a] - 2026-12-24
### Changed & Fixed
- **Replaced *Seoul Horizon* with *Seoul Overlook* (`coverStudioEngine.ts`, `CoverStudioRenderer.tsx`, `uiTypes.ts`):**
  - Replaced the wide-margin *Seoul Horizon* layout with **Seoul Overlook**—an edge-to-edge full-bleed travel photobook cover inspired by contemporary Korean cinema and architectural monographs, with an elevated top hairline masthead, centered serif title, optional subtitle, and lantern-gold accent rule floating cleanly over a soft atmospheric upper scrim.
  - Added automatic migration so any saved books or shortlists referencing `seoul-horizon` seamlessly load `seoul-overlook`.
- **Guaranteed High-Contrast Spine Text Across All 12 Cover Designs (`coverStudioEngine.ts`, `SpreadCanvas.tsx`, `FinalizingWorkspace.tsx`, `SetupLivePreview.tsx`):**
  - Fixed band/cartouche designs with dark cover boards and light front bands (such as **Kyoto Obi** in *Washi & Ink* and **Silk Road Folio** in *Lacquer Rouge* / *Himalayan Slate*, plus *Match My Book Theme*) where dark front-band ink previously rendered invisibly on dark spines.
  - Added WCAG contrast-verified `wrapInkColor` resolution so every archetype, palette alternative, book theme, and custom cover color guarantees crisp, readable spine, back cover, and flap text styled with the active Cover Studio headline font and a fallback title placeholder.

## [0.4.1a] - 2026-12-24
### Fixed & Added
- **Accurate Default Templates & Smart / Ghost Text for Every Section Type (`templateRegistry.ts`, `bookStore.ts`, `lusterClient.ts`):**
  - Changing a page's **Section Type** in **Page Settings** now reliably applies the canonical default template for all 11 interior sections (`title-page`, `copyright`, `dedication`, `foreword`, `about-author`, `toc`, `subsection`, `body`, `colophon`, `index`, `misc`) without leaking titles or text from the previous section.
  - Added `hydrateSectionSmartText()` so metadata-driven sections (Title Page, Copyright, About the Author, Colophon, Chapter Title, Table of Contents) populate accurate smart pre-filled text (book title, subtitle, author, year, format, paper stock, fonts), while author-written slots (Dedication, Foreword, Bio, Gear/Field Notes, Index columns, Misc/Story, Captions) start cleanly empty with accurate non-printing ghost placeholder text.
  - Fixed newly created **Index** pages to use the dedicated two-column `index-columns` template instead of reusing the Table of Contents layout.
- **Two-Click Text Box Editing (Select to Move/Resize → Click Again to Type) & Developer Toggle (`SpreadCanvas.tsx`, `CoverManualFrontPanel.tsx`, `DevLayoutMenu.tsx`, `devLayoutPrefs.ts`):**
  - Updated text boxes across both interior pages and manual covers so the **1st click selects** the box without jumping into typing mode—exposing draggable hit strips along all 4 borders, crisp corner resize handles (with a smaller vertical minimum height for single-line captions), and a subtle non-printing **`Click again to type`** tip inside the text box.
  - Clicking an already-selected text box a **2nd time** (without dragging) switches into typing mode; pressing **`Esc`** returns to move/resize controls.
  - Added a **Text Box Editing** toggle in the **DEV** menu (**Two-Click to Type (Default)** vs. **Single-Click to Type + Move/Resize Icon**), where single-click mode enters typing immediately and displays a **Move / Resize** icon button on the box to switch back to movement and corner resize controls.

## [0.4.0a] - 2026-12-24
### Added & Changed
- **Cover Designer Studio — 12 Global Travel & Art Photobook Archetypes (`coverStudioEngine.ts`, `CoverStudioRenderer.tsx`, `CoverDesignerStudioModal.tsx`):**
  - Added a full-screen **Cover Designer Studio** modal launchable from both the Cover canvas toolbar and the Inspector (**Layout**, **Page**, and **Element** tabs).
  - Implemented a 12-design research batch spanning **European** (*Zurich Grid*, *Paris Monograph*, *Milanese Arch*, *Göttingen Linen*), **Asian** (*Kyoto Obi*, *Tokyo Vertical*, *Seoul Horizon*, *Silk Road Folio*), and **American / Transatlantic** (*Pacific Highway*, *Mid-Century Poster*, *Magnum Reportage*, *Phaidon Split*) photobook traditions — each with an authentic artistic/historical source note, proportional adaptation across all 6 Blurb trims (`5×5` to `13×11`) and 4 cover bindings, and interactive photo drag-to-pan.
  - Expanded typography with expressive headline display fonts (*Abril Fatface*, *Antonio*, *Archivo Black*, *Bebas Neue*, *Bodoni Moda*, *Bricolage Grotesque*, *Libre Baskerville*, *Shippori Mincho*, *Syne*).
  - Added **1 Preferred Palette + 2 Curated Regional Alternatives** per archetype, plus **Match My Book Theme** and **Custom Color** overrides, along with a persisted **★ Shortlist** filter so designs can be starred and narrowed to a curated shipping set.
- **Separate Non-Destructive Cover Modes & Canvas-Editable Manual Cover (`SpreadCanvas.tsx`, `CoverManualFrontPanel.tsx`, `InspectorPanel.tsx`, `FinalizingWorkspace.tsx`, `bookStore.ts`):**
  - Kept **Cover Studio** and **Manual Canvas** as independent, non-destructive cover modes so switching preserves both configurations.
  - Added 6 **Basic & Modern Cover Templates** (*Full-Bleed Title Cover*, *Classic Framed Plate*, *Typographic Monograph*, *Modern · Bold Bordered Showcase*, *Modern · Asymmetric Duo*, *Blank Cover Canvas*) plus full drag, resize, photo drop, inline text editing, and Inspector controls for Manual Canvas covers.
  - Brought Cover Studio and Manual Cover parity into **Plan** previews (`SetupLivePreview.tsx`) and **Review** proof previews & filmstrip thumbnails (`FinalizingWorkspace.tsx`).
- **4 New Canvas-Editable Special Book Sections & Expanded Basic/Modern Templates (`types.ts`, `uiTypes.ts`, `blurbSpecs.ts`, `setupSpecsEngine.ts`, `basic-pack.json`, `modern-pack.json`):**
  - Added **Title Page / Half-Title**, **Dedication / Epigraph**, **Foreword / Introduction**, and **Colophon / Gear & Notes** across **Plan → Sections**, **Editing → Page Settings**, **Review**, and **SetupLivePreview**.
  - Added dedicated **Basic** and **Modern** canvas-editable starter templates for every special section (including Modern styled templates for Copyright, About the Author, Table of Contents, Chapter Titles, and Index).
- **Hidden Developer Mode Entry & Clean Version Suffix Display (`version.ts`, `AboutModal.tsx`):**
  - Bumped release version to **`v0.4.0a`**, displaying **`v0.4.0`** (without trailing letter suffix) to standard users and revealing **`v0.4.0a`** only when Developer Mode is active.
  - Kept Developer Mode instructions completely hidden by default (silently toggleable by clicking the version badge 5 times in About or pressing `Alt+Shift+D`).

## [0.3.3a] - 2026-12-23
### Added & Changed
- **Finalized Plan & Filmstrip Defaults (`SetupWorkspace.tsx`, `PageFilmstrip.tsx`, `EditorWorkspace.tsx`):**
  - Locked Plan step alignment to **Active Step Under "Plan"** and live book specs summary to the **Right**, and kept **Organize Pages** permanently in the bottom-right filmstrip (removing the 3 retired comparison toggles).
- **Renamed "Setup" → "Plan" and "Finalizing" → "Review", & Streamlined Phase Navigation (`EditorWorkspace.tsx`, `SetupWorkspace.tsx`, `LibraryHome.tsx`, `FinalizingWorkspace.tsx`, `studioTips.ts`):**
  - Renamed the **Setup** phase to **Plan** (and **Setup Draft** cards to **Plan Draft**) and **Finalizing** to **Review** across top-bar tabs, tooltips, and Studio Tips (`Plan | Editing | Review`).
  - Updated the **Review** top bar so the top-left button returns directly via **`< Back to Editing`** and the top-right orange button reads **`Finalize and Export`** (jumping straight to **5. Alerts & Export**).
  - Reversed the **`Back to Editing >`** arrow in existing-book Plan mode so it points forward into Editing.
- **Developer Mode Styled Dev Menu & Review Sub-Bar Alignment Toggle (`DevLayoutMenu.tsx`, `devLayoutPrefs.ts`, `FinalizingWorkspace.tsx`):**
  - Styled the top-bar **Dev** button with the standard Developer Mode dotted-orange **DEV** badge and gated its visibility on Developer Mode (`Alt+Shift+D`, `?dev=1`, or 5× click About version).
  - Added a **Review Sub-Bar Alignment** developer toggle to compare the default strip against dynamically centering the active Review tab directly under top-bar **"Review"**.
- **Editing Canvas Pill & Smart Auto-Fill Updates (`SpreadCanvas.tsx`, `PhotoTray.tsx`):**
  - Locked the floating **`+ Photo Box | + Text Box | + Spanned Photo Box`** pill strictly in the center column of a 3-column grid so it never shifts when page numbers change, and renamed **`+ Spanned 2-Page Photo`** to **`+ Spanned Photo Box`**.
  - Disabled **Smart Auto-Fill** in the Photos pane footer (marked **Soon**) pending a fuller intelligent layout engine.
- **Delete All Blank Pages Option (`pageDeletion.ts`, `bookStore.ts`, `PageFilmstrip.tsx`, `OrganizePagesModal.tsx`):**
  - Added a **`Delete all blank pages`** checkbox to the delete confirmation dialog (detecting pages with no placed photos or user text) that automatically updates the listed page numbers in real time while preserving the 2-page minimum.
- **Default `"Photos"` Chapter Title & Non-Printing Ghost Text Placeholders (`templateRegistry.ts`, `SpreadCanvas.tsx`, `InspectorPanel.tsx`, `bookStore.ts`, `lusterClient.ts`, `basic-pack.json`, `finalizingHelpers.ts`):**
  - Changed the default Chapter Title from `"Chapter One"` / `"New Chapter"` to **`"Photos"`**.
  - Updated caption, body, subtitle, and newly added text boxes to start empty (`content: ""`) with unselectable, non-editable ghost placeholders that immediately clear when typed over and never appear in Review previews, Spellcheck, or exported PDFs.

## [0.3.2a] - 2026-12-23
### Added & Changed
- **Unified Cover & Sample Spread Scale in Setup (`setupSpecsEngine.ts`, `SetupLivePreview.tsx`):**
  - Anchored both **Book Cover** and **Sample Spread** previews to the same fixed Cover scale on the `½" × ½"` dotted drafting mat, enabling smooth horizontal/vertical scrolling when large trims (such as `13×11`) open wider than the viewport.
- **Centered Setup Sub-Bar & Developer Layout Comparison Menu (`SetupWorkspace.tsx`, `EditorWorkspace.tsx`, `DevLayoutMenu.tsx`, `devLayoutPrefs.ts`):**
  - Centered the **1 Specs | 2 Sections | 3 Theme | 4 Import** step tabs in the Setup secondary toolbar and added a compact top-bar **Dev** popover with persisted toggles to compare: (1) Setup step alignment (**Fixed Centered**, **Centered Under "Setup"**, **Active Step Under "Setup"**), (2) Setup spec summary position (**Left** vs. **Right**), and (3) **Organize Pages** placement (**Filmstrip above + Add Page** vs. **Top Bar right**).
- **Import Library Health & Preview Resolutions Help Guide (`PhotoLibraryManager.tsx`):**
  - Added an interactive **`?`** help popover beside **Library Health & Previews** explaining all Library Health statuses (Unused, Multi-Placed, Duplicates, Low Resolution, Broken Links), the 3 preview resolutions (**Performance 1024px**, **Balanced 1600px**, **Best Quality 2400px**), and that final PDF exports always use full-resolution originals.
- **Reorganized Editing Header, Sub-Bar, Photos Pane & Filmstrip (`EditorWorkspace.tsx`, `PhotoTray.tsx`, `PageFilmstrip.tsx`, `SpreadCanvas.tsx`, `OrganizePagesModal.tsx`):**
  - Renamed the primary orange CTA from **Finalize & Export** to **Preview Book & Export**.
  - Reorganized the Editing sub-bar: **Save**, **Versions**, and **Undo/Redo** on the left; **Wheel Mode**, **Zoom**, and **Print Guides** centered; **Theme Studio | Import | Sections** on the right.
  - Moved **Smart Auto-Fill** to the bottom footer of the **Photos** pane.
  - Placed **Organize Pages** directly above **+ Add Page** in an expanded bottom filmstrip (`h-32`, toggleable back to the top bar via **Dev**).
  - Added explicit `"Delete page X?"` / `"Delete pages X–Y?"` confirmation dialogs before deleting pages or spreads in the filmstrip and **Organize Pages**.
  - Updated **Add Spread** to always append after the active spread rather than splitting between its left and right pages.
  - Added filmstrip **drag-to-swap** between left and right pages within a 2-page spread (`swapSpreadPages`).
  - Clicking empty canvas space or a page background now defaults the Inspector to the **Layout** tab.
- **Cascading Named Chapter Sections, Minimal Title Plate Default, Two-Way Sync & Scoped Apply Menus (`chapterSections.ts`, `bookStore.ts`, `InspectorPanel.tsx`, `MarginElementsModal.tsx`, `OrganizePagesModal.tsx`, `blurbSpecs.ts`):**
  - Renamed **Main Body** to **Photo Pages** throughout the app.
  - Defaulted **Chapter Title** pages to the **Minimal Title Plate** (`subsection-centered`) template with live two-way sync between the Inspector's **Chapter Title (syncs with Table of Contents)** and **Optional Subtitle** inputs, canvas text boxes, and auto-updating Table of Contents.
  - Made **Chapter Title** pages establish cascading named chapter sections across all subsequent **Photo Pages** until the next chapter or distinct section, surfacing named chapters (`Chapter: Kyoto`, `Kyoto`, `Photo Pages`) in **Organize Pages**, the filmstrip, and canvas badges.
  - Quoted named chapters in **Apply to all…** menus (e.g., `Apply to all pages in "Kyoto"`), included both **Apply to all Chapter Title pages** and `Apply to all pages in "<Chapter>"` on Chapter Title pages, and omitted redundant section-wide Apply options on single-page front-matter sections (**Copyright**, **About the Author**, **Table of Contents**).
### Fixed
- **Setup Draft Autosave Mid-Session Remount (`App.tsx`):**
  - Removed the dynamic draft-ID React key on `SetupWorkspace` so saving a new setup draft for the first time no longer unmounts open popovers or interrupts typing mid-session.

## [0.3.1a] - 2026-12-22
### Added & Changed
- **Setup Draft Autosave & Discard (`bookStore.ts`, `SetupWorkspace.tsx`, `LibraryHome.tsx`):**
  - Automatically saves partially completed new-book setups as **Setup Draft** cards on **My Bookshelf** (only when fields have been modified) so users can resume Setup or discard the draft directly from the shelf.
- **True-Scale `½" × ½"` Dotted Drafting Mat & Aspect-Ratio Preservation (`SetupLivePreview.tsx`, `setupSpecsEngine.ts`):**
  - Added a fixed-scale `½" × ½"` dotted grid mat in Setup so switching trims visibly reflects physical book size (`5×5` vs. `13×11`) while keeping the book's exact aspect ratio across Specs, Sections, and Theme steps.
- **Chapter Titles Rename, Expandable Template Styles & Default Font Pairing (`blurbSpecs.ts`, `templateRegistry.ts`, `SetupWorkspace.tsx`):**
  - Renamed **Subsection Dividers** to **Chapter Titles** across the application.
  - Converted the Template Style picker into a compact 2-column scrollable grid built for 10–12+ styles, automatically applying each style's paired default font pack (e.g., **Modern** → **Nordic Modern Sans**) while remaining freely editable afterward.
- **Batch Photo Import Progress & Large-Library Smoothness (`PhotoLibraryManager.tsx`, `lusterClient.ts`):**
  - Added a live import progress bar/tracker and chunked large multi-hundred-photo imports to keep the UI responsive.
- **Inspector Tab Order & Full Setup-to-Book Propagation (`InspectorPanel.tsx`, `lusterClient.ts`):**
  - Swapped the Inspector tabs so **Page** appears first ahead of **Layout**, and ensured selected book size, template style, color palette, and font pack carry completely into newly created books.

## [0.3.0v] - 2026-12-22
### Added
- **Full-Window Creation & Setup Studio (`SetupWorkspace.tsx`, `SetupLivePreview.tsx`, `SetupVisualDiagrams.tsx`, `setupSpecsEngine.ts`):**
  - Moved book creation and project setup out of the floating modal popup into a full-window **Setup** phase sharing the unified 3-zone top bar (**Setup | Editing | Finalizing**, with Editing/Finalizing disabled while creating a new book, and dynamic **Create Book** / **Back to Editing** actions) and a compact secondary toolbar (**1. Specs**, **2. Sections**, **3. Theme**, **4. Import** on the left; unboxed live spec summary on the right).
  - Designed an unbound **2-panel → seamless 3-panel** spatial layout: **Live Cover & Sample Spread Preview** on the left with **Setup Controls** on the right, smoothly expanding to **Photos | Live Preview | Controls** once photographs are imported.
  - **Step 1 (Specs):** Promoted clean Title, Subtitle, and Author fields without placeholder clutter; converted Book Size, Cover Type, and Paper Stock to dropdown lists paired with crisp vector diagrams (true-to-scale size comparison, binding cross-sections, tactile paper finish swatches) and Blurb-aligned descriptions.
  - **Step 2 (Sections):** Moved ahead of Theme Studio; added real-time **Estimated Spine Width** (inches & mm) and **Sample Blurb Price Estimate** (approx. USD + direct Blurb pricing link) alongside interactive live-preview examples for all six book sections.
  - **Step 3 (Theme):** Bound Template Style directly to installed template packs (**Basic** and **Modern** on launch) with crisp vector wireframes, plus an annotated **Color Palette Role Diagram** and **Font Pack Typography Specimen**.
  - **Step 4 (Import) & Shared Photo Manager (`PhotoLibraryManager.tsx`, `PhotoLibraryModal.tsx`):** Extracted a single reusable Photo Library Manager embedded inline in Step 4 and shared with Editing, adding **Include Subfolders**, drag-and-drop import, and the relocated greyed-out **Auto-Populate Main Body Pages (Coming Soon)** toggle.
  - Existing-book edits in Setup apply live automatically while keeping Book Size locked with inline **Change Size via Save as New Project…**.

## [0.2.27u] - 2026-12-22
### Changed
- **Unified Studio Top Bar & Reorganized Editing Secondary Toolbar (`LibraryHome.tsx`, `EditorWorkspace.tsx`, `FinalizingWorkspace.tsx`):**
  - Renamed the top bar center label on the bookshelf from **My Books** to **My Bookshelf** (keeping **My Books** as the shelf heading below).
  - Carried the same 3-zone top bar structure into Editing and Finalizing: active editable book title (plus back to **My Bookshelf** and Save status) on the left, centered **Setup | Editing | Finalizing** phase tabs with an amber/orange bottom underline on the active phase, and phase-specific dynamic buttons on the right (**Organize Pages** + **Finalize & Export** in Editing; **Back to Editing** in Finalizing).
  - Reorganized the compact **Secondary Toolbar** below the top bar in Editing mode, placing **Undo/Redo**, **Fit/Zoom**, **Print Guides**, and the **Scroll Wheel** selector on the left, and **Versions**, **Smart Auto-Fill**, **Theme Studio | Import | Sections** on the right.

## [0.2.26t] - 2026-12-22
### Changed
- **Book Shelf Header, Centered Books & Unified Tip Card (`LibraryHome.tsx`):**
  - Centered the bookshelf cards automatically when fewer than 3 books are on the shelf while preserving standard 3-column card proportions.
  - Added small `by LusterSoft` lettering beneath the **BookSmith (beta)** logo lockup in the header.
  - Removed the shelf subtitle paragraph and moved **PDF-to-Book creator for blurb.com** directly below the horizontal divider, styling `blurb.com` as a Blurb-blue (`#0076B6`) hyperlink to `https://www.blurb.com` (routed via `lusterClient.openExternalUrl` in desktop Electron mode).
  - Wrapped the 60%-width Studio Tip inside a single bordered card with a dedicated header bar cleanly separated from the white tip body below.
### Testing (Temporary DEV Controls)
- **Hidden Developer Mode & Bookshelf Count Simulator (`devMode.ts`, `LibraryHome.tsx`, `AboutModal.tsx`, `FinalizingWorkspace.tsx`):**
  - Added a hidden **Developer Mode** toggle (press `Alt+Shift+D`, click the version badge 5× in **About BookSmith**, or open with `?dev=1`) so temporary testing controls stay hidden by default and can be cleanly stripped before v1.0.0.
  - Added a temporary dotted-orange-bordered **`DEV Books:`** dropdown on the Book Shelf simulating `0, 1, 2, 3, 4, 5, 6, 7, 10, 15, 20` displayed books without modifying real saved projects, and unified the existing **`DEV Turn:`** dropdown in Full-Res Preview under the same Developer Mode toggle and dotted-orange highlight.

## [0.2.25u] - 2026-12-22
### Changed
- **Book Shelf Studio Tip Box Restyle (`LibraryHome.tsx`):**
  - Narrowed the Studio Tip section to 60% of the main shelf width (centered on desktop/tablet) and promoted the tip copy into its own elevated white card box.
  - Moved the bulb icon, **Tip** label/category, refresh button, and close button into a compact header bar directly above the tip card, and added an explicit accessible label to the refresh control.

## [0.2.24a] - 2026-12-22
### Added
- **Phase 6 — Cross-Platform CI/CD & Packaged App Hardening (`.github/workflows/build.yml`, `package.json`, `photoManager.ts`, `AboutModal.tsx`):**
  - Added automated GitHub Actions workflow (`.github/workflows/build.yml`) to run typecheck, unit tests, and build **Windows (`.exe` NSIS)** and **macOS (`.dmg` Apple Silicon + Intel)** installers, uploading artifacts on every push to `main` and publishing GitHub Releases automatically on `v*` tags.
  - Added `asarUnpack` rules in `package.json` for `sharp`, `@img`, `assets/fonts`, bundled demo JPGs, and `photoWorker.js`, and updated `getCompiledWorkerPath()` in `photoManager.ts` to resolve `app.asar.unpacked` cleanly inside packaged builds.
  - Added `dist`, `dist:win`, and `dist:mac` scripts to `package.json` and a collapsible **macOS First-Launch Gatekeeper Guide** inside `AboutModal.tsx`.

## [0.2.23u] - 2026-12-22
### Changed & Fixed
- **Eliminated Zoom-Threshold Canvas Shuttering (`SpreadCanvas.tsx`):**
  - Attached the canvas `ResizeObserver` to the outer non-scrolling stage wrapper instead of the scrollable viewport so scrollbar appearance/disappearance at intermediate zoom steps can never trigger a resize feedback loop.
- **Top-Center Auto-Hiding Zoom % Pill (`SpreadCanvas.tsx`):**
  - Added a top-center zoom pill (`95%`, `120%`, etc.) that appears on zoom changes, resets zoom to `100%` when clicked, houses the zoomed-canvas preview-proxy warning, and auto-hides after 4 seconds.
- **Clamped Photo Panning at ≥100% Zoom (`editingHelpers.ts`, `SpreadCanvas.tsx`, `pdfExporter.ts`):**
  - Added `clampPhotoPan()` so panning a photo at `zoom >= 100%` always keeps the photo filling its frame edge-to-edge (no accidental gaps), while `zoom < 100%` still allows free positioning anywhere inside the box.
- **Smooth Continuous 100% → 95% Photo Zoom (`editingHelpers.ts`, `blurbSpecs.ts`, `pdfExporter.ts`):**
  - Removed the `coverScale` → `containScale` discontinuity at `zoom = 1.0`, making `coverScale * zoom` continuous across all zoom levels so stepping from `100%` to `95%` shrinks smoothly by exactly `5%` on canvas, DPI meter, and exported PDFs.

## [0.2.22a] - 2026-12-22
### Added & Fixed
- **Fixed Bottom-Center Canvas Navigation & Zoom Scroll Fix (`SpreadCanvas.tsx`, `FinalizingWorkspace.tsx`):**
  - Pinned the `< Prev` / `Next >` pill centered just above the bottom `PageFilmstrip` with **Left Page #** and **Right Page #** fixed on the outside — unaffected by canvas zooming or panning.
  - Positioned zoomed-canvas warning banners cleanly above the fixed navigation pill.
  - Replaced `items-center justify-center` on scrollable zoom containers with `m-auto` on the inner spread/cover wrappers in both the Editing Canvas and Full-Res Preview, fixing clipped left-edge horizontal scrolling when zoomed in.
- **Select-Before-Pan & Drag-to-Swap Photos (`SpreadCanvas.tsx`, `bookStore.ts`, `studioTips.ts`):**
  - Panning a photo inside its frame now requires clicking to select the photo box first.
  - Dragging an **unselected** photo onto any other unlocked photo box (single-page or 2-page spanned, same page or across the spread) now swaps the two photos (or moves into an empty frame) with a floating thumbnail ghost and drop-target highlight.

## [0.2.21u] - 2026-12-22
### Changed
- **Book Shelf Header Simplification (`LibraryHome.tsx`):**
  - Kept **My Books** in the header, moved **Open Book Folder…** to a compact outline-only button to the right of **+ Create New Book**, and removed **About & Updates** from the nav bar (now accessible directly by clicking the **BookSmith (beta)** logo).
- **Dismissible Random Studio Tip Box (`studioTips.ts`, `LibraryHome.tsx`):**
  - Added a subtle, dismissible tip card below the bookshelf that surfaces random non-obvious BookSmith UI/UX shortcuts from an easy-to-audit `src/renderer/lib/studioTips.ts` list, with a quick button to cycle to another tip.

## [0.2.20a] - 2026-12-22
### Added & Fixed
- **BookSmith `(beta)` Subscript Logo (`LibraryHome.tsx`):**
  - Added a subtle `(beta)` subscript next to the **BookSmith** brand title matching the amber book icon color (`text-amber-700`).
- **Always Open Books in Editing Phase (`bookStore.ts`):**
  - Opening or creating a book from the Book Shelf (or closing a book back to the library) now always resets `studioPhase` to `'editing'` so switching books never drops into Finalizing from a previous book's state.
- **Full-Res Preview Animation Styles & Temporary Dev Dropdown (`styles/index.css`, `FinalizingWorkspace.tsx`):**
  - Added 5 selectable page-turn animations from very low cost to medium cost (`None`, `Crossfade`, `Book Slide`, `Spine Hinge`, and `3D Paper Flip` with a turning paper-leaf shadow) via a temporary **DEV Turn** dropdown in the preview bar.
- **Simplified Jump-to-Page Popup & Auto-Centered Active Spread (`FinalizingWorkspace.tsx`, `PageFilmstrip.tsx`):**
  - Clicking the spread label in Full-Res Preview now cleanly toggles the popup open/closed while keeping the explicit **Strip | Grid** toggle inside the popup header.
  - Both the Editor bottom `PageFilmstrip` and the Full-Res Preview horizontal Strip popup now automatically scroll to center and highlight the active spread (including when returning from Finalizing on deep pages of large books).

## [0.2.19a] - 2026-12-22
### Added
- **Full-Res Preview Page-Flip Animation (`styles/index.css`, `FinalizingWorkspace.tsx`):**
  - Added a lightweight, GPU-accelerated CSS 3D page-turn animation (`preview-flip-next` / `preview-flip-prev`, respecting `prefers-reduced-motion`) when stepping forward or backward through spreads (also supports Left/Right arrow keys).
- **2-Mode Quick Page/Spread Jump Popup (`FinalizingWorkspace.tsx`):**
  - Clicking the spread indicator (`Pages n–m (n / x)`) in the bottom bar opens a horizontal scrolling thumbnail strip; clicking it a second time expands to a vertically scrollable thumbnail grid for rapid jumping across large books; clicking a third time (or `Esc` / outside) closes it.
- **Synced Editing ↔ Finalizing Active Page (`bookStore.ts`, `FinalizingWorkspace.tsx`):**
  - Clicking **Back to Editing** now lands directly on the active preview spread (or inspected page), and returning to **Finalizing & Export** restores the last previewed spread automatically. Resets cleanly when closing or switching books.

## [0.2.18a] - 2026-12-22
### Added & Fixed
- **Full-Bleed Blurb Trim Extension (`src/main/pdfExporter.ts`):**
  - Photos and 2-page spanned photos touching any trim edge now automatically extend into Blurb's mandatory `0.125"` bleed zone (including gutter bleed on spans), eliminating blank white borders around full-bleed photos in exported PDFs.
- **Previous Export Archiving (`src/main/pdfExporter.ts`):**
  - Re-exporting a book now moves existing PDFs into `exports/previous-exports/<filename>_<timestamp>.pdf` instead of overwriting them.
- **Spanned Photo DPI Inspection & Alerts (`src/renderer/lib/finalizingHelpers.ts`, `FinalizingWorkspace.tsx`):**
  - Included 2-page spanned photos in Page-by-Page Check DPI & photo counts (`summarizePageInspection`), surfaced spanned low-DPI/broken/duplicate alerts on both the left and right pages of the spread (`secondaryPageId`).
- **Full-Res Preview Fit-to-Window & Floating Spread Navigation (`FinalizingWorkspace.tsx`):**
  - Replaced hardcoded preview scale with dynamic `ResizeObserver` viewport fitting so **"Fit Spread"** fills the window width/height cleanly.
  - Moved **Prev Spread / Next Spread** out of the bottom bar into a centered floating control bar inside the preview canvas just above the bottom status bar, and added a Blurb bleed specification note.

## [0.2.17a] - 2026-12-22
### Added & Fixed
- **Full-Res Preview Spanned Photos (`FinalizingWorkspace.tsx`):**
  - Rendered 2-page spanned photos (including full-bleed spans, zoom, pan, rotation, borders, corner radius, and drop shadows) in both the Full-Res Print Preview (Tab 1) and the single-page Page-by-Page Inspector (Tab 3).
- **Book Shelf Cover Thumbnail Fix (`bookIndex.ts`):**
  - Resolved relative `coverThumbnailSrc` paths stored in `summary.json` into cache-busted `luster-media://` URLs in `listSummaries()` and improved fallback candidate lookup in `extractSummaryFromRawProject()`, ensuring cover images always render accurately on the Book Shelf after editing or exporting.
- **Copyright Page Edition & Spec Mismatch Preflight Alerts (`finalizingHelpers.ts`, `FinalizingWorkspace.tsx`):**
  - Added automated preflight warnings when copyright page text lists a different edition (e.g., *"First Edition"* while exporting Edition 2), paper stock, cover type, or book trim size than the current book specifications, with one-click **`Fix →`** navigation to the copyright text box.
  - Expanded `tests/finalizingStudio.test.ts` to verify all copyright mismatch checks.

## [0.2.16a] - 2026-12-22
### Added & Fixed
- **PDF Export Freeze / OOM Fix for Large Books (`src/main/pdfExporter.ts`):**
  - Replaced lossless 300 DPI PNG alpha-masking for rounded photo corners (which caused 2.3+ GB RAM spikes and main-thread freezes on 160-page / 234-photo books) with native **PDF vector cubic-Bezier clipping paths** and **concentric vector rounded borders** over crisp 300 DPI sRGB JPEGs.
  - Optimized `renderPhotoToJpegBuffer` to a single-pass `sharp` extract→resize pipeline (avoiding 3× image re-decoding and giant zoomed intermediate buffers) and added per-page event-loop yielding (`setImmediate`).
  - Saved PDFs with `useObjectStreams: false` for broad Blurb print-RIP compatibility.
- **Bundled OFL TrueType Font Embedding (`assets/fonts/`, `src/main/pdfExporter.ts`):**
  - Bundled all 19 SIL Open Font License `.ttf` font files for BookSmith's 8 studio typography families (`Fraunces`, `Plus Jakarta Sans`, `Lora`, `Playfair Display`, `Cormorant Garamond`, `DM Sans`, `Caveat`, `JetBrains Mono`) and lazy-embedded them as subsetted TrueType fonts (`/FontFile2`) with OS system-font TTF fallback so every exported PDF meets Blurb's mandatory font-embedding rules.
- **Self-Contained Built-In Demo & Sample Photos (`src/main/bundledAssets.ts`, `src/main/saveQueue.ts`, `src/main/pdfExporter.ts`):**
  - Built-in demo books (such as *Pacific Light*) and sample-pack photos are now automatically copied into `Documents/PhotoBooks/<Book>/photos/` on load, save, and export, rewriting their URLs to portable relative `photos/<filename>` paths so photos never go missing in exported PDFs.
- **Live PDF Export Progress & Error Reporting (`main.ts`, `preload.ts`, `lusterClient.ts`, `FinalizingWorkspace.tsx`):**
  - Added real-time `luster:pdfExportProgress` streaming with a progress bar (`Exporting Page X/Y…`) and explicit red error alerts in the Finalizing Studio.
  - Expanded `tests/pdfExporter.test.ts` to verify bundled demo photo copying, `/FontFile2` font embedding, `/DCTDecode` JPEG embedding, and progress events.

## [0.2.15a] - 2026-12-21
### Added & Fixed
- **Overflow Photo Memory (`uiTypes.ts`, `templateRegistry.ts`, `bookStore.ts`):**
  - Reducing a page or 2-page spread to fewer photo boxes now stashes displaced placed photos (`page.stashedPhotos`) and automatically restores them in order whenever switching back to a higher-count template (regardless of layout).
- **Spread-Scoped & Named-Section "Apply to All…" (`InspectorPanel.tsx`, `MarginElementsModal.tsx`, `bookStore.ts`, `pageMirroring.ts`):**
  - Added `'spread'` (`Apply to all … in this spread`) across all **Apply to all…**, scoped **Lock / Unlock**, and **Margin Elements** controls.
  - Replaced generic *"this section"* menu labels with the active page's actual section name (e.g., **Main Body**, **Subsection Divider**, **Table of Contents**, **Copyright**).
- **Basic Style Element Design Reset (`templateRegistry.ts`):**
  - Applying any **Basic** template now clears inherited element styling (frame borders, rounded corners, drop shadows) while preserving placed photos, crop/zoom, and rotation.
- Expanded `tests/templatesAndMirroring.test.ts` (12 passing unit tests).

## [0.2.14u] - 2026-12-21
### Changed
- **Cycle-Toggle Layout Filter Bar (`InspectorPanel.tsx`):**
  - Replaced the 4-button second row in the Layout tab with two roomy cycle-through toggle buttons: **Single Page ↔ Spread** on the left and **Any Captions → With Captions → No Captions** on the right.

## [0.2.13a] - 2026-12-21
### Added
- **Unified Cross-Spread Photo Manipulation & Spanned Photo Parity (`SpreadCanvas.tsx`, `InspectorPanel.tsx`, `bookStore.ts`, `pageMirroring.ts`):**
  - Any photo box on an interior spread (Left, Right, or Spanned) can now be moved and 4-corner resized freely across either or both pages with an unclipped floating drag preview and full-spread magnetic alignment snap lines.
  - Crossing the center gutter automatically promotes a photo box to a `SpannedPhotoElement`, and moving it back fully onto one page re-attaches it while preserving all framing and styling.
  - Brought Spanned Photos to full visual and inspector parity with single-page photo boxes (`0.25×–3.0×` zoom, natural 1:1 cursor panning, 90° rotation, concentric borders, corner radius, drop shadows, DPI meter, scoped locks, and `Apply to all…`).
- **JSON Extension Template Packs & Spread Templates (`templateRegistry.ts`, `basic-pack.json`, `modern-pack.json`):**
  - Replaced hardcoded page templates with declarative JSON extension packs: a comprehensive **Basic** pack (single-page and 2-page spread templates from Blank/0 to 5+ photos, including asymmetric and mixed spanned/single layouts with selective captions) and a starter **Modern** style pack featuring bold solid borders.
  - Applying a Spread Template preserves existing placed photos across Left page, Spanned layer, and Right page in left-to-right reading order.
- **Automatic Left/Right Page Mirroring (`pageMirroring.ts`, `InspectorPanel.tsx`, `bookStore.ts`):**
  - Single-page templates author in Right-Page (recto) coordinates and automatically mirror horizontally when applied to Left pages or when page insertions, deletions, or reorders shift Left↔Right parity.
  - Added an inline **Mirror Left Pages** toggle in the Layout tab (`book.autoMirrorTemplates`); page-level chrome (margin flourishes, outer-corner page numbers, side strips) always mirrors automatically.
  - Added `tests/templatesAndMirroring.test.ts`.

## [0.2.12a] - 2026-12-20
### Added
- **Built-In High-Resolution Sample Photo Library (`samplePhotoLibrary.ts`, `PhotoTray.tsx`):**
  - Added a procedural high-resolution sample photography generator (`Load High-Res Samples (+12)`) directly in the Photo Tray so every layout, spread, DPI meter, zoom, and preflight workflow can be tested immediately in browser fallback mode without local disk libraries.

## [0.2.11a] - 2026-12-20
### Added
- **Phase 5 — Real Blurb 300 DPI sRGB PDF Exporter (`src/main/pdfExporter.ts`):**
  - Generates print-ready **Interior PDF** (`<slug>_interior_<format>_<N>pp.pdf`) as single pages at exact Blurb `(trim + 0.125" bleed)` dimensions with zero crop marks.
  - Resamples quarantined full-resolution photos via `sharp` to **300 DPI sRGB**, matching canvas `zoom` (including sub-100% shrinking inside frames), `panX`/`panY`, `rotation`, rounded-corner SVG alpha masks, borders, and **2-page spanned photo slicing**.
  - Renders wrapped text boxes (WinAnsi-sanitized standard font fallback + custom `.ttf`/`.otf` font loading via `@pdf-lib/fontkit`), optional fills/borders/padding, automatic page numbers, and 7-position margin slots.
  - Generates separate single-page **Wraparound Cover PDF** (`<slug>_cover_<type>.pdf`) matching calculated spine/flap dimensions or manual **Blurb Cover Calculator Override** values.
  - Wired `luster:exportBlurbPdfs` and `luster:revealInFolder` IPC handlers (`main.ts`, `preload.ts`, `lusterClient.ts`) with a **"Show PDFs in Folder"** button in `FinalizingWorkspace.tsx`.
  - Added `tests/pdfExporter.test.ts`.

## [0.2.10a] - 2026-12-20
### Added
- **3-Phase UI/UX Overhaul — Milestone D (Finalizing & Checkout Studio):**
  - Built full-screen `FinalizingWorkspace.tsx` wired directly into the Top 3-Phase Studio Stepper (`3. Finalizing & Export`) and toolbar (`Finalize & Export`) in `EditorWorkspace.tsx`.
  - **1. Full-Res Chrome-Free Preview:** Renders Cover and Interior spreads using full-resolution original `photo.src` with all editing guides, dashed placeholders, selection rings, and badges hidden, plus Fit / Close-Up zoom and spread navigation.
  - **2. Specs Review Screen:** Dedicated pre-publish specification review covering Title/Author/Edition, Trim/Bleed/Margins, Cover Type & Spine/Wrap dimensions (with Blurb Cover Calculator override toggle), Paper Stock, and Content Readiness summary.
  - **3. Page-by-Page Step-Through Inspector:** Guided inspection across every page with per-page DPI/photo/alert summary, *"Mark Reviewed & Next Page"* progress tracking, and 1-click *"Edit Page in Studio"* jump.
  - **4. Textbox-by-Textbox Spellcheck Proofreader:** Steps through every Cover and Interior text box in reading order inside a live-synced `<textarea spellCheck={true}>` powered by macOS/Windows/Chromium native spellcheck & grammar, flagging placeholder text and tracking proofread progress.
  - **5. Unified Alerts & Export Settings:** Aggregates preflight errors/warnings (Low DPI, Broken Photos, Duplicate Placements, Safe Margins, Empty Frames, Placeholder Text) with 1-click *"Fix →"* jumps, plus **"Mark this export as Edition N"** (checked by default) and Edition Notes.
  - Added `src/renderer/lib/finalizingHelpers.ts` and `tests/finalizingStudio.test.ts`.

## [0.2.9f] - 2026-12-20
### Fixed
- **Critical Photo Restore Persistence Bug (`bookIndex.ts`, `bookStore.ts`, `uiTypes.ts`):**
  - Fixed `stripMediaUrlsToRelative` so it prefers the active `src`/`previewSrc`/`thumbnailSrc` relative paths **before** stale `quarantinedFile`/`previewFile`/`thumbnailFile` metadata — previously, restoring/replacing a photo updated the live URLs while open, but saving and reopening reverted `previewSrc` and `thumbnailSrc` back to the old missing filenames.
  - Updated `replacePhotoAsset` and `batchReplacePhotoAssets` to update `previewFile` and `thumbnailFile` alongside `quarantinedFile`.

## [0.2.8u] - 2026-12-20
### Changed & Improved
- **Broken Images Wizard Progress & Safety (`BrokenImagesWizardModal.tsx`, `lusterClient.ts`):**
  - Added a live restore progress bar (showing `processed / total`, percentage, and current filename) for both browser and Electron desktop restores.
  - Disabled the **Done** button, close (`×`) button, and backdrop dismissal while scanning or restoring so users know to wait until the operation completes.
- **Photo Library Manager Polish (`PhotoLibraryModal.tsx`):**
  - Added a **`Select…`** quick-selection dropdown next to the search bar (`All Shown`, `Placed (Used)`, `Unplaced (Unused)`, `Placed Multiple`, `Low Resolution`, `Unfiled`, `Extra Duplicate Copies (keep 1)`, `Broken Links`, and **By Tag**).
  - Grouped **Library Duplicates** by file hash inside bordered violet boxes (`Duplicate Pair (2 copies)` / `Triplet` / `Group`) with a clear notice and **Select Extras** button so users don't accidentally delete every copy.
  - Renamed `Placed 2×+` to **`Placed Multiple`**.
  - Moved the **`Broken Links`** view directly below the **`Broken Images Wizard…`** button under *Library Health & Optimization*.

## [0.2.7a] - 2026-12-20
### Added & Fixed
- **Dedicated Broken Images Wizard (`BrokenImagesWizardModal.tsx`):**
  - Replaced automatic per-image `onError` scanning (which caused 300+ sequential re-renders when opening large libraries) with an on-demand **Manual Scan** that probes in batches of 20 and persists `photo.broken` directly in the book until restored.
  - Added **Option A: Restore from Original Photo Folder(s)** — matches broken photos by filename (case-insensitive) and replaces them **in-place** (`batchReplacePhotoAssets`), preserving every canvas placement, folder, and tag with **zero duplicates** (works in both Electron Desktop and localhost browser).
  - Added **Option B: Relink BookSmith Library Folder** for Desktop Electron books stored in `Documents\PhotoBooks`.
- **Instant Large-Library Opening (`PhotoLibraryModal.tsx`):** Eliminated `onError` re-render storms and added 100-card pagination (`Load More`) so 400+ photo libraries open instantaneously.

## [0.2.6u] - 2026-12-20
### Fixed & Improved
- **Restore All Broken Images:** Added **Restore All Broken / Relink…** in `PhotoLibraryModal.tsx` (`restoreAllBrokenPhotos` in `bookStore.ts`) to re-point the photo library folder and refresh all thumbnails/previews at once while preserving every canvas placement.
- **Distinct Duplicate Indicators:** Separated **Same Photo Placed Multiple Times** (amber `2×`/`3×` alert badge) from **Duplicate File in Library** (violet `Copy` badge) across `PhotoTray.tsx`, `PhotoLibraryModal.tsx`, and `LightboxModal.tsx`.
- **Photo Tray Organization:** Clicking the **Folder Tree** icon again now toggles **Expand All / Collapse All** folders, and added a 3rd **Organize by Tags** view (also supporting Expand/Collapse All).
- **Library Manager Safety & Multi-Select:** Added a Delete confirmation dialog (warning when placed photos are affected) and **Shift+Click** range selection (plus Ctrl/Cmd+Click toggle) in `PhotoLibraryModal.tsx`.
- **Accurate DPI Below 100% Zoom, Double-Click Recenter & Smooth 60fps Dragging:** Fixed `computeEffectiveDpi` in `blurbSpecs.ts` for `zoom < 1.0`, added double-click on placed photos to recenter, and moved transient pan/move/resize frames to local component state (committing once on `pointerup` and deferring shadow paint during pan) for silky-smooth dragging.
- **Magnetic Smart Alignment Guides:** Moving or resizing photo/text boxes now magnetically snaps to sibling element edges & centers (rose guide lines) as well as page margins & centers (amber guide lines).

## [0.2.5a] - 2026-12-20
### Added
- **3-Phase UI/UX Overhaul — Milestone C (Photo Library Manager, Free Photo Positioning & Canvas Navigation):**
  - **Dedicated Photo Library Manager (`PhotoLibraryModal.tsx`):** Opened from a dedicated card in `PhotoTray.tsx`; supports virtual folders, tags, drag-to-rearrange manual order, adding photos/folders, preview quality optimization, relinking photo folders, restoring individual broken image links, and batch deleting.
  - **Icon-Only Photo Tray Badges & Folder-Tree View (`PhotoTray.tsx`):** Replaced verbose text pills with compact status/warning icons (green check circle for Used, amber `2×`/`3×` alert for Duplicates, red alert for Low Res, red broken-image icon for broken links) plus a Grid / Folder Tree toggle preserving virtual and imported subfolders.
  - **Enhanced Lightbox Preview (`LightboxModal.tsx`):** Added quick **Fit** / **100%** full-resolution zoom toggle, detailed status/folder/tag metadata, **Restore / Replace Image**, and **Delete from Library** with placement warning.
  - **Natural Free Photo Positioning & Smart Visible-Portion Styling (`SpreadCanvas.tsx`, `InspectorPanel.tsx`, `editingHelpers.ts`):** Fixed reversed photo dragging to natural 1:1 cursor tracking, lowered photo zoom minimum to `0.25×` so photos can sit smaller inside frames, and added smart clipped-intersection rendering so borders, corner radii, and drop shadows (`None` / `Soft` / `Lifted`) hug strictly the visible portion of the image.
  - **On-Canvas Warnings, Bottom Navigation & Configurable Scroll Wheel (`SpreadCanvas.tsx`, `EditorWorkspace.tsx`):** Added on-canvas Low-DPI, Duplicate (`2×`+), and Safe-Margin violation badges, bottom `◀ Prev` / `Next ▶` spread navigation arrows, and a configurable scroll wheel selector (`Zoom` [default], `Flip Pages`, or `Scroll` + `Ctrl/Cmd+Wheel` alternate).

## [0.2.4u] - 2026-12-19
### Fixed & Changed
- **Dropdown Viewport Auto-Flip:** Upgraded `ApplyToAllButton` and `ScopedLockButton` popovers in `InspectorPanel.tsx` to fixed viewport positioning with automatic upward flipping near the bottom of the window so options are never clipped.
- **Concentric Rounded Photo Corners:** Fixed rounded border rendering in `SpreadCanvas.tsx` so the inner photo radius equals `max(0, outerRadius - borderWidth)` with matching border backdrop, eliminating the hairline gap between rounded photos and their frame border.
- **Refined Auto-Tab Switch:** Clicking inside a page background switches to **Layout** (unless already on **Page**), while clicking outside the book on the grey canvas stage deselects elements without changing the active right-panel tab.
- **Compact Split-Button Filmstrip Control:** Replaced the wide `More…` button in `PageFilmstrip.tsx` with a sleek icon-only (`⋮`) split button attached directly to `+ Add Page`.
- **Curated 48-Color Grid Picker (`ColorSwatchPicker.tsx`):** Replaced raw OS 16M-color pickers in `InspectorPanel.tsx` and `MarginElementsModal.tsx` with a 48-swatch print-friendly palette grid (with an optional `Custom…` eyedropper fallback).

## [0.2.3u] - 2026-12-19
### Changed
- **Lock Buttons, Theme Scope & Filmstrip `More…` Popup Polish:**
  - Simplified Element lock buttons to `Lock…` / `Unlock…` with lock icon, and removed the redundant `Lock Frames` button from the **Page** tab.
  - Added per-page / per-section / per-book **`Apply to all…`** scoping to the **Theme** tab (`switchTheme(themeId, scope, pageId)`).
  - Updated the Filmstrip action control to a large dynamic **`Add Page`** button paired with a compact **`More…`** button that opens a popup to switch between `[Add | Duplicate | Delete]` and `[Page | Spread]`.

## [0.2.2u] - 2026-12-19
### Changed
- **Editing Panel & Filmstrip UX Polish:**
  - Rotated outer-edge (`outer-side`) flourishes vertically along the page edge (`-90°` left page, `90°` right page) in `SpreadCanvas.tsx`.
  - Split right Inspector Panel into 4 dedicated tabs: **Layout** (templates only + greyed-out *Save Layout to Template*), **Page** (section type, frame lock, background, page numbers/margins & flourishes), **Element** (photo/text controls & locks), and **Theme**.
  - Clicking off an element onto the page background or empty canvas stage now automatically returns the right panel to **Layout**.
  - Replaced the global top-bar locks & margins buttons with panel-scoped **Lock / Unlock** popovers (Page tab for Frames; Element tab for Photo Boxes / Text Boxes) supporting **This item only**, **This section**, or **Entire book** (with full partial-unlock support).
  - Replaced the top scope bar with per-subsection **"Apply to all…"** dropdowns across Layout, Page, Photo Box, and Text Box subsections.
  - Replaced the Filmstrip Add Page menu with a compact vertical `[Add | Dup | Del]` + `[Page | Spread]` toggle and **Go** execute button; **Add Page** / **Add Spread** inserts blank page(s), jumps directly to them, and switches the right panel to **Layout**.

## [0.2.1a] - 2026-12-19
### Added
- **3-Phase UI/UX Overhaul — Milestone B (Editing Phase Core Upgrades):**
  - **Granular Lock System:** Added per-element locks, per-page locks, and book-wide type locks (`Lock Frames`, `Lock Photos`, `Lock Text`) in `EditorWorkspace.tsx`, `InspectorPanel.tsx`, and `SpreadCanvas.tsx` (locking frames still permits swapping photos and editing text).
  - **7-Position Margin Elements & Flourishes Dialog (`MarginElementsModal.tsx`):** Configure Page Numbers, Running Margin Text, or 6 built-in SVG Flourishes in any of the 7 margin slots (`top-left`, `top-center`, `top-right`, `outer-side`, `bottom-left`, `bottom-center`, `bottom-right`), with *"Hide Under Photo"* vs *"Always Show on Top"* overlap rules and per-page / per-section / per-book application.
  - **Per-Page / Per-Section / Per-Book Scope Bar:** Added scope selector in `InspectorPanel.tsx` for applying templates, backgrounds, and margin slots across a single page, matching section, or entire book.
  - **Page & Spread Management:** Added **Add 2-Page Photo Spread** (defaults to photo layout), **Duplicate Page**, **Duplicate Spread**, and **Delete Spread** in `PageFilmstrip.tsx` and `InspectorPanel.tsx`.
  - **Dual Canvas + Sidebar Text Editing & Enhanced Styling:** Added a live-synced spellchecked `<textarea>` in `InspectorPanel.tsx`, Text Box background fill/opacity/border/padding controls, and Photo Box corner radius slider.
  - Greyed out the simplistic Auto-Populate checkbox in `CreationWizard.tsx` (`Coming Soon`) until a smarter layout engine is built.
  - Added `tests/editingFeatures.test.ts`.

## [0.2.0a] - 2026-12-19
### Added
- **3-Phase UI/UX Overhaul — Milestone A (Extensible Theme Packs & Creation Phase):**
  - Added declarative JSON Theme Pack architecture (`assets/theme-packs/default-pack.json` + `src/shared/themePacks.ts`) separating 3 mix-and-match theme axes: 6 Font Packs, 10 Color Palettes, and 5 Template Families (`modern`, `rounded`, `cute`, `text-heavy`, `no-text`), plus user custom overrides and dynamic `registerThemePack()` extensibility for future updates.
  - Built 4-step `CreationWizard.tsx` (Specs, 3-Axis Theme Studio with live preview, Drag-and-Drop / Folder + Subfolder Photo Import, and Blurb Page Cutoffs + Sections including Index + prerequisite-gated Auto-Populate).
  - Enforced Book Size lock post-creation (with *"Change Size via Save as New Project…"*), while keeping Cover Type and Paper Stock freely editable in the Editing phase.
  - Added Top **3-Phase Studio Stepper** (`1. Creation Setup… ▸ 2. Editing ▸ 3. Finalizing & Export`) with quick re-openable dialogs in `EditorWorkspace.tsx`.
  - Upgraded `photoManager.ts`, `photoWorker.ts`, `main.ts`, and `preload.ts` for recursive subfolder import, `relativeFolder` path preservation, drag-and-drop mixed path import (`importPhotoPaths`), and Electron's built-in OS/Chromium spellchecker (`spellcheck: true` + native right-click suggestions).
  - Added `tests/themePacks.test.ts`.

## [0.1.9a] - 2026-12-19
### Added
- **Portable `.booksmith` Save Format & Relative Photo Paths:**
  - Official saves now write human-recognizable `<BookTitle>.booksmith` files (compact UTF-8 JSON inside) while keeping full backward compatibility for legacy `project.json` files.
  - Media URLs are stripped to strictly relative paths (`photos/`, `previews/`, `thumbnails/`) on save and hydrated dynamically on load so book folders move cleanly across drives and between macOS and Windows.
  - Added `relinkPhotoLibrary` / `relinkPhotoLibraryDialog` IPC for re-linking a `.booksmith` file if moved separately from its photo library.
- **Manual Save vs. Temporary Autosave Recovery Split:**
  - Temporary autosaves (`backups/autosave.json.gz` + `autosave-meta.json`) are strictly for unexpected-quit crash recovery and **never** overwrite the official `.booksmith` file.
  - Explicit manual saves update `.booksmith`, clear the temp autosave, and retain the **3 most recent manual saves per version scope**.
  - Added **Unsaved Changes** warning (`Save` / `Don't Save` / `Cancel`) on both window close and returning to **My Books** (`Don't Save` clears the temp autosave cleanly).
  - Added **File → Save Book** (`CmdOrCtrl+S`), a dedicated toolbar **Save button** displaying exact timestamp + `Manual`/`Auto` state and `"Saved!"` confirmation flash, and a **Save Book Now** button inside `VersionsModal.tsx`.
  - Editions are now hidden until **Edition 1** is published; once published, both **Edition 1** and **Edition 2 (Current Draft)** are shown.

## [0.1.8a] - 2026-12-19
### Added
- **About & Preliminary GitHub Update Checker:**
  - Added `src/main/updater.ts` comparing the installed version against `https://api.github.com/repos/Lusterpurge/LusterBlurb/releases/latest` (handles `404` gracefully when no release is published yet, timeouts, and offline errors).
  - Added native Electron application menu (`Help → About BookSmith & Version Info…`, `Check for Updates…`, `GitHub Releases`) and macOS app menu entries in `src/main/main.ts`.
  - Added `src/renderer/components/AboutModal.tsx` with version info, codename, **Check for Updates** button, release notes preview, safe external link opener, and macOS Gatekeeper tip.
  - Added **About & Updates** link to the `LibraryHome.tsx` header nav and wired `onOpenAboutModal` in `App.tsx`.

## [0.1.7a] - 2026-12-19
### Added
- **3-Tier Book Versioning, Editions & Recovery System (Single Shelf Card):**
  - Added `src/shared/versionDiff.ts`: fast structural diff engine (`diffBookVersions`) computing book-level deltas and per-page change tags (`Text edited`, `Photo swapped`, `Background changed`, `Border updated`, `Template changed`, `Added`, `Removed`, `Moved`).
  - Upgraded `src/main/saveQueue.ts`: permanent linear **Editions** (`Ed. 1` → `Ed. 2`…), permanent user-described **Alternate Versions**, rolling 5-minute auto-backups (cap 10, never pruning Editions/Alternates), automatic `pre-restore` safety snapshots, tagged crash **Recovery** with `promoteRecoveryToMain`, disk-size estimator, and APFS Copy-on-Write (`COPYFILE_FICLONE`) separate-book forking with full fallback and `luster-media://` URL rewriting.
  - Upgraded `src/main/bookIndex.ts`: surfaces `latestEditionNumber` in `summary.json` for shelf card title badges and automatically resolves external duplicate-folder `bookId` collisions (e.g., Finder/Explorer copies or Time Machine restores).
  - Added `src/renderer/components/VersionsModal.tsx` wired into both `LibraryHome.tsx` (shelf card Edition badge + `Versions` button) and `EditorWorkspace.tsx` (toolbar button + recovery banner with `Compare Versions` and `Roll Into Main Version`), showing only the newest backup by default with expandable `Show All Backups` and side-by-side mini page previews.
  - Added `tests/versionHistory.test.ts` verifying linear Editions, Alternates, Recovery roll-in, pre-restore safety, 220-page diffs, CoW-safe forking, and duplicate-ID collision protection.

## [0.1.6a] - 2026-12-18
### Added
- **Backend Hardening & 200+ Page Scalability Architecture:**
  - Added `src/main/bookIndex.ts` (`BookIndex`) with in-memory `bookId → folderPath` caching and tiny ~500B `summary.json` sidecars for instant Library Home loading without parsing 200-page books.
  - Added `src/main/saveQueue.ts` (`SaveQueue`) with single-flight per-book write serialization, compact atomic JSON + `fsync` + Windows `EPERM`/`EBUSY` retry backoff, rolling 5-minute gzipped backups (`backups/backup-*.json.gz`, last 10 retained), and automatic corruption recovery on load.
  - Added `src/main/photoWorker.ts` and upgraded `src/main/photoManager.ts` with a reusable bounded `worker_threads` pool (`min(4, cpus - 1)`), streaming SHA-256 hashing, configurable 3-tier image proxies (`400px` thumbnail / `1024px`–`2400px` WebP preview / untouched original), live progress + ETA streaming, `AbortSignal` cancellation, and on-demand **Optimize Library** (`rebuildBookPreviews`).
  - Added `src/main/crashLogger.ts` (`CrashLogger`) and wired `uncaughtException`, `unhandledRejection`, `render-process-gone`, `unresponsive`, and graceful `before-quit` / window-close save flushing into `src/main/main.ts`, plus `Cache-Control: immutable` on `luster-media://`.
  - Added React `ErrorBoundary.tsx`, `3s`-idle / `15s`-max-wait debounced save scheduler (`lusterClient.ts`) with `Ctrl/Cmd+S` immediate flush, save-status indicator, and backup recovery banner (`EditorWorkspace.tsx`).
  - Added action-coalesced 30-step undo history (`1200ms` grouping window) and reference-preserving `syncAutoTocPages` short-circuiting.
  - Upgraded `SpreadCanvas.tsx` to use preview proxies + `>125%` zoom sharpness note; upgraded `PhotoTray.tsx`, `PageFilmstrip.tsx`, and `OrganizePagesModal.tsx` with live import progress, Preview Quality / Optimize Library controls, and generously overscanned virtualization.
  - Added `tests/stressBackend.test.ts` validating 220-page / 350-photo save storms, gzip backup recovery, 12 MP 3-tier proxy generation & Optimize Library downscaling, cancellation, and coalesced undo history.

## [0.1.5u] - 2026-12-18
### Changed
- Updated user-facing display name, window title, dialogs, and branding to **BookSmith** (keeping `LusterBlurb` as the internal codename, folder name, and repository name).

## [0.1.4a] - 2026-12-18
### Added
- Wired React UI (`lusterClient.ts`, `PhotoTray.tsx`) directly to the Electron desktop backend (`window.lusterAPI` + `luster-media://`).
- Added desktop IPC handlers (`listRawBooks`, `loadRawBook`, `saveRawBook`, `deleteRawBook`, `resolveBookFolder`, `getBooksRootDir`) in `src/main/main.ts` and `src/main/preload.ts` so every book created or edited persists atomically to `Documents/PhotoBooks/<Book>/project.json`.
- First desktop launch automatically seeds the 2 starter demo books into `Documents/PhotoBooks/`.
- **Import Folder** and **Add Photos** now trigger native OS dialogs in Electron, quarantining originals via `sharp` + `heic-convert` + `exifr` + SHA-256 and displaying 400px WebP thumbnails via `luster-media://`.
- Installed local Electron binary (`node_modules/electron/dist/electron.exe`) for immediate local testing.

## [0.1.3a] - 2026-12-18
### Added
- Integrated full BookSmart-inspired React UI generated in Google AI Studio into `src/renderer/` (`LibraryHome`, `NewBookWizard`, `EditorWorkspace`, `PhotoTray`, `SpreadCanvas`, `InspectorPanel`, `PageFilmstrip`, `OrganizePagesModal`, `AutoFillModal`, `PreflightModal`, `LightboxModal`, `bookStore.ts`).
- Imported 6 demo studio photography assets with Vite ES imports for Electron `file://` compatibility.
- Added `src/renderer/vite-env.d.ts` for image asset module typings.
- Connected local `S:\AI-Studio-Apps\LusterBlurb` repository to GitHub (`https://github.com/Lusterpurge/LusterBlurb.git`).

## [0.1.2a] - 2026-12-17
### Added
- Self-contained book project storage (`src/main/projectStore.ts`) managing `Documents/PhotoBooks/<Book>/` with atomic `project.json` saves, starter section pages, book listing, and custom `.ttf`/`.otf` font quarantining.
- Photo quarantine and media engine (`src/main/photoManager.ts`) using `sharp`, `exifr`, and `heic-convert`: imports folders or individual images (JPEG, PNG, WebP, TIFF, Apple HEIC), generates 400px WebP thumbnails, extracts EXIF dates for chronological sorting, and computes SHA-256 hashes for duplicate detection.
- Electron IPC handlers and path-traversal-guarded `luster-media://` protocol in `src/main/main.ts` + `getBookMediaUrl` helper in `src/renderer/api/lusterClient.ts`.
- Phase 2 integration test suite (`tests/photoManager.test.ts`).

## [0.1.1a] - 2026-12-17
### Added
- Initial Electron + React + TypeScript + Vite + Tailwind CSS project scaffold.
- Core data model (`src/shared/types.ts`) for self-contained photo book projects, quarantined photo assets, linked captions, spanned two-page photos, sections, themes, and custom layouts.
- Blurb Photo Book specification engine (`src/shared/blurbSpecs.ts`) supporting all 6 standard photo book sizes (`5×5`, `7×7`, `8×10`, `10×8`, `12×12`, `13×11`), 4 cover types (Dust Jacket, ImageWrap, Softcover, Layflat), spine/cover dimension calculator with manual override, bleed/safe margin geometry, and dynamic 300 DPI calculations.
- Curated modern themes (`src/shared/themes.ts`), responsive section/page templates (`src/shared/templates.ts`), auto-updating Table of Contents resolver, and orientation-aware Smart Auto-Fill engine (`src/shared/autoFill.ts`).
- Typed Electron preload bridge (`window.lusterAPI`) with browser mock fallback for Google AI Studio UI prototyping.
- Vitest unit test suite covering Blurb specs, spine math, DPI checks, Smart Auto-Fill, linked captions, and auto-updating TOC.
