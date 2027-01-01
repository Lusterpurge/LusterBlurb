# macOS Launch Hang Audit & Troubleshooting Log

This document records the investigation into why packaged **BookSmith** macOS builds (Apple Silicon `arm64`, macOS 26.6.2 / Darwin 25.6.0, downloaded via Zen browser) intermittently hang on launch with an endlessly bouncing Dock icon. It is maintained for both the user and any engineer/model cross-auditing the codebase.

---

## Executive Verdict: Security Permissions vs. App Code vs. Terminal Commands

| Factor | Verdict | Evidence |
| --- | --- | --- |
| **macOS Security / Gatekeeper (`syspolicyd`)** | **PRIMARY ROOT CAUSE** | `sample` showed the main thread frozen at **`_dyld_start + 0`** with **96 KB physical footprint** and `Binary images description not available`. No app JS executed. |
| **Terminal Commands / Instructions** | **MAJOR CONTRIBUTOR** | 1) The `v0.5.5a` command only ran `sudo xattr -cr` (dropped the `sudo codesign --force --deep --sign -` step that worked for `v0.5.4f`, and did not copy to a fresh inode). 2) Earlier instructions pointed to the wrong log folder (`lusterblurb` instead of `BookSmith`). 3) Earlier instructions included `!` in bash, causing `event not found`. 4) Modifying `/Applications/*.app` requires **App Management → Terminal** on macOS 15+/26+. |
| **App Code (`v0.5.5a` diff)** | **NOT the cause of the hang** | `v0.5.4f..v0.5.5a` changed **zero** main-process, preload, worker, dependency, or packaging files (only 5 renderer components, `devLayoutPrefs.ts`, and version strings). The uploaded `startup-diagnostics.log` was still from `v0.5.4f`, proving `v0.5.5a` never reached `app.whenReady()`. |
| **App Code / Startup Hardening (Real Gaps Found & Fixed)** | **Improved for auditability & resilience** | Prior to this audit, `main.ts` statically imported `photoManager` and `pdfExporter` (eagerly loading native `sharp`/libvips, `exifr`, `heic-convert`, `pdf-lib`, and `fontkit` before `app.whenReady()`), had no pre-`whenReady` trace log, and `startupDiagnostics.ts` did not decode quarantine bits, inspect `CDHash`, or run `spctl --assess`. |

---

## Version-by-Version Incident Timeline

| Version | Commit | Main/Packaging Changes | CI Status | Mac Launch Result | Notes |
| --- | --- | --- | --- | --- | --- |
| `v0.5.2f` | `50b3b7b` | App icons (`build/icon.icns`), `saveQueue.ts` cache, `photo-link` fixes | Pass (macOS `codesign --verify` passed) | **Hung** (bouncing Dock) | `sample` confirmed `_dyld_start + 0`, 96K footprint. `xattr` / `codesign` returned `Operation not permitted` until **App Management → Terminal** was enabled. |
| `v0.5.3f` | `66fee8a` | `createWindow()` before `bookIndex.hydrate()`, `iconutil` `.icns` step, darwin window icon guard | Pass | **Hung** | Confirmed `main.ts` ordering was *not* the cause. |
| `v0.5.4f` | `b6ffdfd` | Added `startupDiagnostics.ts`, `AboutModal` log panel, PhotoTray virtualizer rewrite, aspect-ratio thumbnails | Pass (`codesign --verify --deep --strict` valid) | **Launched OK** | Worked after enabling **App Management → Terminal** and running **both** `sudo xattr -cr` **and** `sudo codesign --force --deep --sign -`. Uploaded log showed `com.apple.quarantine` was **`03c1;...`** (note bit `0x0040` = user approved!). |
| `v0.5.5a` | `0dc1ca9` | **Renderer-only** (Lightbox zoom/pan, PhotoTray divider/presets, filmstrip presets/drag, spread-grouped OrganizePages) | Pass (`codesign --verify --deep --strict` valid) | **Hung** (bouncing Dock) | Quarantine flag was **`0381;6b37626a;Zen;...`** (no `0x0040` bit). Last retry ran `sudo xattr -cr` **without** ad-hoc re-sign or fresh inode copy. |

---

## Key Technical Evidence

### 1. What `_dyld_start + 0` (96 KB footprint) Means
When `sample "$PID" 1` outputs:
```text
Physical footprint:         96K
Call graph:
    865 Thread_...: Main Thread
      865 _dyld_start  (in dyld) + 0
Binary images description not available
```
macOS has suspended the process inside kernel/Gatekeeper (`syspolicyd` / `amfid`) **before `dyld` has even mapped `Electron Framework` or started V8/Node.js**. JavaScript (main or renderer) cannot cause this state.

### 2. The Quarantine Flag Difference (`03c1` vs. `0381`)
- **`v0.5.4f` (worked):** `03c1;6b375185;Zen;F0BF4A2C-7DF3-4976-80BA-BCE8E288BFDF`
- **`v0.5.5a` (hung):** `0381;6b37626a;Zen;E366BDD2-F9B2-4CA2-81AF-78738E7FECAF`

The hex difference is **`0x0040`** (`03c1 = 0381 | 0040`). Bit `0x0040` indicates macOS previously recorded user approval to launch the quarantined app. Notably, **`startup-diagnostics.log` proves `v0.5.4f` ran successfully while `com.apple.quarantine` was still set** once approved/re-signed.

### 3. External Corroboration of the Exact Hang Pattern
The exact same symptom on recent Apple Silicon macOS releases is documented externally:
- **[Piwqust/BoltTorrent#18](https://github.com/Piwqust/BoltTorrent/issues/18):** Bouncing Dock icon, `sample` stuck at `_dyld_start + 0` with `Binary images description not available`. Reporter verified the same hang across multiple unnotarized apps and confirmed:
  > *"Removing `xattr -cr` in place without copying/re-signing did not help."*
  > What fixed it immediately: **(1) copy `.app` to a new path/inode**, **(2) `xattr -cr`**, **(3) `codesign --force --deep --sign -` for a fresh CDHash**.
- **CI Signing Config Check (`package.json` + `.github/workflows/build.yml`):**
  - BookSmith intentionally sets `"identity": "-"`, `"hardenedRuntime": false`, `"gatekeeperAssess": false`, `"notarize": false` with `CSC_IDENTITY_AUTO_DISCOVERY: 'false'`.
  - This is the correct ad-hoc config for `electron-builder` 26 on Apple Silicon without an Apple Developer ID: keeping `hardenedRuntime: true` with ad-hoc signing crashes at `dyld` with `"different Team IDs"`, while `identity: null` breaks the bundle seal (`"damaged and can't be opened"`).
  - CI runs `codesign --verify --deep --strict --verbose=2 release/mac-arm64/BookSmith.app` and **passed** for both `v0.5.4f` and `v0.5.5a`.

---

## Things to Look Out For (Terminal & Environment Pitfalls)

1. **Running `sudo xattr -cr` alone is not enough when `syspolicyd` has cached a stuck verdict.** Always include ad-hoc re-signing (fresh CDHash), and when upgrading or retrying, copy to a fresh path/inode (see `scripts/mac-install.sh`).
2. **Wrong log directory name:** Electron uses `productName` (`BookSmith`), **not** `name` (`lusterblurb`), for `app.getPath('userData')` when packaged.
   - Correct diagnostics log: `~/Library/Application Support/BookSmith/logs/startup-diagnostics.log`
   - New early trace log: `~/Library/Logs/BookSmith/startup-trace.log`
   - Wrong path (previously suggested): `~/Library/Application Support/lusterblurb/logs/`
3. **macOS App Management permission:** Editing `/Applications/BookSmith.app` with `xattr` or `codesign` fails with `Operation not permitted` unless **System Settings → Privacy & Security → App Management → Terminal** is toggled **ON** (and `sudo` is used if owned by root).
4. **Bash history expansion (`!`):** The user's default shell is **bash**, so `!` in interactive commands fails with `event not found`. Always give bash-safe commands (use `PID=$(pgrep -n BookSmith)` instead of `if ! ...`).
5. **Stale `syspolicyd` or leftover `BookSmith` process:** Kill stale processes (`pkill -9 BookSmith 2>/dev/null`), and if Gatekeeper remains wedged even after fresh copy + re-sign, run `sudo killall syspolicyd` or reboot.

---

## Code Audit Checklist & Fixes Applied

### What Was Checked in `v0.5.5a` (No Launch-Hang Bugs Found)
- `src/renderer/components/LightboxModal.tsx` — all hooks before early returns; scroll clamping safe when image < viewport; only mounted when a photo is inspected.
- `src/renderer/components/PhotoTray.tsx` — all hooks before early returns; tray width clamped `[248, 520]`, row height always `>= 140`; only mounted inside `EditorWorkspace`.
- `src/renderer/components/PageFilmstrip.tsx` — all hooks before early returns; cross-spread drag guards null/same-page drops.
- `src/renderer/components/OrganizePagesModal.tsx` — all hooks before early returns; spread grouping handles single-page cover-adjacent spreads cleanly.
- `src/renderer/lib/devLayoutPrefs.ts` — safe `try/catch` around `localStorage`.
- `src/main/preload.ts` — all IPC channel names match `src/main/main.ts`.
- `src/main/bookIndex.ts` — `hydrate()` runs non-blocking after `createWindow()`.

### Real Code / Tooling Gaps Fixed in This Audit
1. **Added `src/main/startupTrace.ts`:** Zero-dependency synchronous breadcrumb logger writing to `~/Library/Logs/BookSmith/startup-trace.log` at `module-load`, `app-ready`, `window-created`, `window-did-finish-load`, `window-did-fail-load`, `diagnostics-complete`, and uncaught errors. Now you can prove instantly whether macOS blocked launch before JS ran vs. stalled inside Electron/JS.
2. **Lazy-loaded heavy native modules in `src/main/main.ts`:** Replaced top-level runtime imports of `./photoManager` (which pulls in `photoWorker` → native `sharp`/libvips, `exifr`, `heic-convert`) and `./pdfExporter` (`sharp`, `pdf-lib`, `@pdf-lib/fontkit`) with on-demand `await import(...)` inside the IPC handlers that actually import photos or export PDFs. App startup no longer loads native image libraries at all.
3. **Enhanced `src/main/startupDiagnostics.ts`:**
   - Decodes `com.apple.quarantine` hex flags (`0x0040` user-approved vs. unapproved).
   - Checks `com.apple.provenance` (informational).
   - Logs `codesign -dv --verbose=2` metadata (`CDHash`, `flags`, `TeamIdentifier`).
   - Increases `codesign --verify --deep --strict` timeout from 3s to 8s to avoid cold-disk false warnings.
   - Runs `spctl --assess -vv -t exec` to record Gatekeeper's exact verdict.
   - Logs `TraceLog:` path and updates remediation text to the complete working recipe.
4. **Updated macOS instructions** in `src/renderer/components/AboutModal.tsx` and `README.md`.
5. **Added `scripts/mac-install.sh`:** One-command clean installer (bash-safe: clears DMG quarantine, copies to fresh inode, runs `xattr -cr` + `codesign --force --deep --sign -`, verifies, replaces `/Applications/BookSmith.app`, opens it).

---

## Bash-Safe Diagnostic Commands (When Investigating a Hang)

### Option A: Clean Install / Recovery (Recommended)
```bash
# Full v0.5.4f-proven recovery on an already-installed /Applications/BookSmith.app:
pkill -9 BookSmith 2>/dev/null; sudo xattr -cr /Applications/BookSmith.app && sudo codesign --force --deep --sign - /Applications/BookSmith.app && open /Applications/BookSmith.app

# Or clean install from the newest DMG in ~/Downloads (fresh inode + fresh CDHash):
bash scripts/mac-install.sh
```

### Option B: Collect Evidence While Hanging (Do NOT clear xattr first)
```bash
open /Applications/BookSmith.app
sleep 3
PID=$(pgrep -n BookSmith)
ps -p "$PID" -o pid,stat,command
sample "$PID" 1 2>&1 | head -n 45

echo "--- XATTR ---"
xattr -l /Applications/BookSmith.app
echo "--- CODESIGN ---"
codesign -dv --verbose=4 /Applications/BookSmith.app 2>&1
codesign --verify --deep --strict --verbose=2 /Applications/BookSmith.app 2>&1
echo "--- SPCTL ---"
spctl --assess -vv -t exec /Applications/BookSmith.app 2>&1
echo "--- SYSPOLICYD / AMFID LOGS ---"
log show --last 5m --predicate 'process == "syspolicyd" OR process == "amfid" OR eventMessage CONTAINS[c] "BookSmith"' --style compact | tail -n 60
echo "--- APP LOGS ---"
ls -lt ~/Library/Logs/BookSmith/ ~/Library/Application\ Support/BookSmith/logs/ 2>/dev/null
cat ~/Library/Logs/BookSmith/startup-trace.log 2>/dev/null
cat ~/Library/Application\ Support/BookSmith/logs/startup-diagnostics.log 2>/dev/null
```

### What to Look For in `startup-trace.log` (Next Build Onward)
- **No entry for the new version:** macOS/Gatekeeper blocked launch **before any JS executed** (check `sample`, `spctl`, `syspolicyd`).
- **`module-load` present, `app-ready` missing:** Stuck in Electron initialization or early `app` startup.
- **`app-ready` present, `window-created` missing:** Stuck in `registerMediaProtocol`, `registerIpcHandlers`, `buildAppMenu`, or `BrowserWindow` creation.
- **`window-created` present, `window-did-finish-load` missing:** Renderer load/bundle issue (also check `window-did-fail-load`).

---

## Permanent Fix (Eliminating All Mac Install Hoops)

Sign and notarize macOS builds in `.github/workflows/build.yml` using an Apple Developer Program account (**\$99/year**):
1. Switch `package.json` `mac.hardenedRuntime` back to `true`, remove `"identity": "-"`, add macOS Electron entitlements plist (`allow-jit`, `allow-unsigned-executable-memory`, `disable-library-validation`), and enable `notarize: true`.
2. Add GitHub Actions secrets: `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`.
3. Remove `CSC_IDENTITY_AUTO_DISCOVERY: 'false'` from the macOS package step.
