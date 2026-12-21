# BookSmith — Remaining Items to Plan, Add, and Fix

## 1. Needs Planning & Design
- **Element Design & Style Inheritance Model**: Define how template styles overwrite, merge, or reset element designs (borders, corner radius, shadows, page flourishes) when switching between styled packs (e.g., Modern → Classic) versus preserving user customizations.
- **Named Subsections & Custom Sections**: Plan user-named subsections and user-defined sections so templates, Table of Contents entries, and **Apply to all…** scopes can target specific named subsections rather than only section types.
- **Smart Auto-Populate Engine**: Design the upgraded layout engine for the currently disabled **Auto-Populate Main Body Pages** option in Creation Setup (including spread templates, photo aspect-ratio matching, and style selection).
- **Saving & Project Versioning Overhaul**: Redesign the saving, autosave, and version history experience—the current workflow is too confusing and unhelpful for reliably recovering previous work.
- **Spanned Photo Gutter Control**: Design spine-gutter compensation for cross-spread photos (supporting gutter offset and/or image strip duplication across the binding crease) to prevent excessive photo loss in the center gutter.
- **Element Presets (Frames, Flourishes & Corners)**: Plan reusable element-level visual presets—covering frame styles, decorative frame flourishes, and corner treatments—that can be mixed and matched independently of page layouts.

## 2. Features Still to Add
- **Additional Template Style Packs**: Build out additional publishing styles (Traditional, Classical, Art Nouveau, Editorial, etc.) as JSON extension packs, plus expanded templates for non-body sections (Copyright, About the Author, Table of Contents, Index, Subsection Divider).
- **Template Pack Import & Management UI**: Add in-app support for importing, previewing, enabling/disabling, and updating external JSON template packs, and implement the currently disabled **Save Layout to Template** button for user-created custom templates.
- **Spread-Level "Apply to All…" for Spread Templates**: Decide whether to enable **Apply to all…** in Spread mode in the Layout tab so a spread template can be applied across a section or entire book.
- **Pre-1.0 Schema Versioning & Migration Plan**: Before version `1.0.0`, finalize the saved project JSON format (including `stashedPhotos`, `autoMirrorTemplates`, and extended `spannedPhotos` properties) and introduce versioned migrations so future updates never break existing user books.

## 3. Fixes & Parity Gaps to Close
- **Finalizing Proof Preview for Spanned Photos**: Render `spannedPhotos` (along with their borders, corner radii, shadows, and `<1×` shrunk-frame framing) inside the Finalizing & Export proof workspace.
- **PDF Exporter Parity for Spanned Photos**: Update the Blurb PDF exporter so spanned photos export with full parity for rounded corners, drop shadows, borders, and `<1×` zoom framing when sliced cleanly across the center gutter.
- **Page Filmstrip Thumbnails for Spanned Photos & Styles**: Verify and refine filmstrip mini-previews so spanned photos with borders, corner radii, shadows, and non-full-bleed positions accurately mirror the main canvas.
- **Stashed Overflow Photo Visibility & Management**: Decide whether to show a subtle indicator when hidden overflow photos are stashed on a page/spread and provide an option to view or clear stashed photos when explicitly emptying a page.
- **Preflight & Print Checks for Spanned Photos**: Ensure the finalizing preflight audit checks spanned photos for low DPI, broken links, empty frames, and safe-margin/gutter warnings with the same rigor as single-page photo boxes.
- **Margin- & Gutter-Aware Template Positioning**: Account for asymmetric inner gutters and outer page margins when applying templates so photos and text boxes sit visually balanced inside the printable area instead of looking off-center when printed.
