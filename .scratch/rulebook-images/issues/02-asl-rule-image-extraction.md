# 02: ASL Rule image extraction

**What to build:** A local, untracked extraction pipeline that renders ASL Rule images from `backend/data/asl/PDF/eASLRB.pdf` into per-system storage with a manifest and warning/error log.

**Blocked by:** None

**Status:** resolved

- [x] Create a local untracked script under `backend/data/asl/` that composites/renders rule-proper illustrations at 300 dpi as transparent RGBA PNGs, tightly cropped to artwork plus printed labels/callouts/overlaid counters, preserving PDF-drawn fills. Extract all chapters present in the PDF: A–H, J, K, F, and W (core/F under module `core`, K under `k`, W under provisional `w`).
- [x] Keep exact `{{I:key}}` token keys as filenames. For rule-proper illustrations without a token, derive a deterministic filename from the rule number where the illustration occurs plus `_n` when needed (fall back to page-based name + warning when unresolved). Extract unreferenced rule illustrations (including F/W) even if tokens do not exist yet.
- [x] Exclude cover/intro/index/TOC art, page headers/footers, per-chapter header emblems, decorative chapter furniture; exclude Chapter H per-entry vehicle/ordnance counter thumbnails (ticket 03 owns them) while keeping other Chapter H rule illustrations.
- [x] Write PNGs under `backend/storage/app/private/images/asl/{module}/rules/`. Write a local manifest (source PDF, page, bbox, key/filename, module) and log warnings/errors for ambiguous, unmatched, or missing images.
- [x] Render pages with an ICC/color-managed rasterizer that matches the PDF viewer appearance rather than the naive CMYK conversion from the lcms-less `mutool` build (e.g. Ghostscript or Poppler validated against the PDF screenshot reference). Keep 300 dpi transparent RGBA output, tight cropping, and trace-based geometry. Re-run all chapter batches and regenerate the final merged manifest/logs with the color-managed renderer.
- [x] Log P/O/Q/S token uses as unavailable because those chapters are absent from `eASLRB.pdf`; do not invent their images. Do not commit scripts, manifests, logs, or images.

## Testing

- Script/dry-run report proves every extracted image has a manifest entry and every warning/error is logged; spot-check representative chapters (A.0.12 counters, A.10.9 rout example, F, K, W).
- Color-managed rerun spot-checks representative images (including task C.6.1.7) against the PDF screenshot palette; no naive pure-primary/black CMYK artifacts.
- No tracked repo files should change.

## Out of scope

- Inserting new tokens into rules JSON.
- Unit counter images and Tank Tool (tickets 03/04).
- BCS/ZOC-Bond images (tickets 05/06).


## ASL unit counter fronts, backs, and color-managed rerender (merged from ticket 08)

- [x] Update the local untracked ASL unit-counter extraction pipeline (`backend/data/asl/extract_unit_counters.py`) to render with the same ICC/color-managed rasterizer selected above (Poppler `pdftocairo`, shared helper `pdf_render.py`) instead of the lcms-less `mutool` build. Re-render all existing front-side `{slug}.png` images at `backend/storage/app/private/images/asl/core/units/` preserving all existing slugs, filenames, mappings, canonical sizing/border rules, and `counter_image` values on unit records; update the local manifest/logs and verify colors match the PDF appearance.
- [x] Extract distinct Chapter H vehicle/ordnance back-side counter artwork for matching records, applying the same 300 dpi transparent crop, canonical size normalization, and 2px black border conventions. Leave existing front filenames unchanged and write back-side images using the identical front filename stem plus `_back` before the extension (`{slug}.png` -> `{slug}_back.png`). Pair backs with the printed counter adjacent to the front in the PDF (same row, separated by the printed diamond); handle shared backs and split-side records, do not invent back sides where the PDF has none, and log missing/unmatched entries while leaving no file. Keep back-side filenames as local assets for now (no new Game schema field unless separately decided).
- [x] Record source PDF/page/bbox/kind/side/front-back relation info in the local manifest and warnings/errors logs for both fronts and backs. Do not commit scripts, manifests, logs, or images, and preserve existing ticket 03 mapping/data.

## Testing (merged ticket 08)

- Every existing front-side `{slug}.png` is re-rendered color-managed with unchanged filename/mapping and matches the PDF counter palette; added back-side files follow `{slug}_back.png`; every output PNG has a manifest entry and unresolved/missing back sides are logged.
- Spot-check representative front/back counters and confirm no tracked changes.

## Comments

- Merged ticket 08 (ASL unit counter back images and color-managed counter rerender) into this ticket per user request; back-side `{slug}_back.png` assets are extracted alongside fronts using the shared Poppler/lcms2 rasterizer (`pdf_render.py`).
- Verified rule rerun: 961 PNGs = 961 manifest entries, 606/606 active token keys covered, 0 errors, unavailable P/O/Q/S tokens logged (144 uses / 143 distinct), C.6.1.7 palette matches PDF screenshot.
- Verified unit rerun: 795 fronts + 795 backs = 1590 PNGs = 1590 manifest entries; existing slugs/filenames/`counter_image` mapping unchanged; `{slug}_back.png` naming; 0 errors/missing backs; 2 shared-back headings (6 records) and 2 split-side headings (4 records) logged; 375dpi color-managed render matches PDF counter palette. No tracked assets/scripts/manifests/logs/images added.
