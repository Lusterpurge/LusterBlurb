# BookSmith (codename: LusterBlurb) Changelog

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
