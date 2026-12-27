# Rulebook Images, Unit Counter Images, And Tank Tool Display

Status: ready-for-agent
Type: spec
Date: 2026-12-27
Source: Grilling session covering ASL, BCS, and ZOC-Bond rulebook/Tables PDFs, the existing rule-image endpoint, and the ASL Tank Tool.

## Problem Statement

Olgur has a Rule image token (`{{I:key}}`), a RuleImageController that serves `/api/rules/images/{filename}`, and ASL vehicle/ordnance Game data, but no extracted images exist. The source PDFs are InDesign documents whose illustrations are composites of raster masks, vector fills, vector callouts/text, and overlaid counters; raw XObject extraction produces fragments and black/white masks rather than finished pictures. ASL also has 547 vehicles and 248 ordnance records whose Chapter H counter art should be shown in the Tank Tool, and BCS/ZOC-Bond rule and Tables PDFs contain rule illustrations and table imagery that should be available locally without committing copyrighted assets.

## Solution

- Replace the ASL-only rule image endpoint with one public per-system image endpoint backed by per-system/module storage, with categories `rules`, `units`, and `tables`.
- Extract PDF illustrations locally at 300 dpi as tightly cropped transparent PNGs, composited as printed, with local manifests and warning/error logs; extracted assets and extraction scripts remain untracked.
- Extract ASL Rule images for all available rules chapters (including F and W), ASL unit counter images for vehicle/ordnance records with generated name slugs, BCS rule images, and ZOC-Bond rules plus Tables imagery.
- Store unit counter image filenames on ASL vehicle/ordnance records, show the counter in the Tank Tool Reference detail header, and simplify the Kill Matrix by removing the tank silhouette and duplicate compact matrix table.

## User Stories

1. As an ASL reader, I want existing `{{I:key}}` tokens to resolve through one generic image endpoint using the owning system and module, so Rule images work for any system without ASL-specific routes.
2. As a rule proofreader, I want every rule-proper illustration extracted as a clean composite PNG with a log of missing/ambiguous images, so I can proofread the rulebook without discovering missing pictures one at a time.
3. As an ASL player, I want vehicle and ordnance counters in the Tank Tool Reference header, so I can identify the unit visually.
4. As an ASL player, I want the Kill Matrix to show the three hit-zone cards without a redundant tank picture or duplicate matrix table, so the result is focused and works on narrow panels.
5. As a BCS/ZOC-Bond player or proofreader, I want rulebook and Tables imagery extracted locally with rule-number-based names and manifests, so I can add or delete images later without hand-extracting the missing one.
6. As a maintainer, I want all copyrighted image assets and extraction scripts to remain untracked local data, so nothing copyrighted enters git and server deployment remains a manual copy.

## Implementation Decisions

### Shared media endpoint and storage

- Replace `/api/rules/images/{filename}` with public `GET /api/images/{system}/{module}/{category}/{filename}`, where `system` is the System slug, `module` is the Module slug, `category` is `rules | units | tables`, and `filename` matches `^[\w.\-]+\.png$` (case-insensitive). Invalid category/filename or missing files return 404. Successful responses use `Content-Type: image/png` and immutable public cache headers.
- Storage path on the local disk is `images/{system}/{module}/{category}/{filename}` (under `backend/storage/app/private/`). Each System has its own root, and module subfolders prevent collisions across BCS/ZOC-Bond modules/documents.
- Frontend Rule image rendering derives the URL from the owning content's system/module context rather than a hardcoded ASL path. No image files exist at the old path, so no migration is needed.

### Extraction conventions

- Render tightly cropped illustration regions from the PDF pages at 300 dpi as RGBA PNGs with transparent canvas outside drawn artwork; preserve fills the PDF itself draws (including white/colored counter backgrounds). Include all parts printed as one illustration: overlaid counters, vector labels/callouts, maps, and annotations.
- Exclude cover art, introductions/index/TOC art, publisher logos, page headers/footers, per-chapter header emblems, and other page furniture. Include rule-proper illustrations and examples.
- Token-referenced ASL Rule images use the exact `{{I:key}}` key as filename (`A.0.12.png`, etc.). Unreferenced rule illustrations use a deterministic name based on the rule number where the illustration occurs in the PDF plus a `_n` sequence where needed; if no rule number can be resolved, use a page-based provisional name and log a warning.
- BCS/ZOC-Bond rule images use the rule number where the illustration occurs plus `_n` where needed; Tables imagery uses terrain/table-label slugs where identifiable, otherwise page/sequence names. Log every unmapped/ambiguous image.
- Local untracked extraction scripts and outputs live under `backend/data/<system>/` (manifest and `.log` files) and `backend/storage/app/private/images/...`; nothing extracted is committed.

### ASL Rule images

- Source only `backend/data/asl/PDF/eASLRB.pdf`. Extract rule-proper illustrations from chapters A–H, J, K, F, and W, including illustrations not referenced by tokens (F and W have no/extensive token data respectively; W uses provisional module slug `w`; core and F use core module `core`; K uses module `k`).
- Keep exact token keys for existing `{{I:...}}` entries (748 distinct keys total). P, O, Q, and S have no chapter pages/source PDFs here; log their 144 token uses as unavailable instead of failing or guessing.
- Chapter H per-entry vehicle/ordnance counter thumbnails are extracted only as unit counter images, not duplicated as Rule images. Other Chapter H rule illustrations remain part of the Rule image pass.

### ASL unit counter images and data

- Add an explicit `slug` field to every authoring/normalized vehicle and ordnance record. Generate it as the nationality prefix plus `name`: lowercase, replace whitespace runs with `_`, strip punctuation/non-alphanumerics (e.g. U.S. `M18 GMC` → `us_m18_gmc`, German `PzKpfw III(Fl)` → `german_pzkpfw_iiifl`). Remaining same-nationality name collisions get deterministic `_2`, `_3`, ... suffixes in source order and are logged.
- Extract each Chapter H entry's counter artwork at 300 dpi transparent PNG to `images/asl/core/units/{slug}.png`, normalized to a canonical ASL counter size (5/8" → 188px artwork; 1/2" → 150px artwork; 4px transparent padding) with a uniform 2px black border overlaid on every counter; store a nullable `counter_image` filename (`{slug}.png`) on the corresponding unit record, leaving existing Game data slugs (`vehicle-<id>` / `ordnance-<id>`) unchanged. Missing/unmatched entries are logged and leave no `counter_image`.
- Re-run local normalization and import as needed so the normalized vehicle/ordnance Game data contains `slug` and `counter_image`.

### Tank Tool

- Extend normalized unit types/parsing with `slug` and `counterImage`; derive the counter image URL through the generic endpoint using the owning system/module context.
- Reference detail header (`TankUnitDetail`) renders the selected unit's counter image when `counter_image` exists; hide it cleanly on absent/failed load, with no broken-image placeholder. Do not add list-row thumbnails.
- Kill Matrix: remove the central top-down tank silhouette and the compact matrix table beneath the diagram (it duplicates the tiles). Keep the three facing zone cards (Front/Side/Rear tiles + Any aspect) arranged side-by-side at wide container widths and stacked on narrow widths, with the existing `kill-matrix-details` selected-cell breakdown panel retained.

### BCS and ZOC-Bond images

- BCS: extract content illustrations (maps, diagrams, charts, counter examples, historical photos) from all Rules PDFs: `BCS - Rules v2.0.pdf` (module slug `bcs`), Arracourt (`arracourt`), DF (`danger-forward`), IP (`inflection-point`), IP Chir (`inflection-point-chir`), IP Kalach (`inflection-point-kalach`), LB (`last-blitzkrieg`), PLS (`panzers-last-stand`). Exclude cover art, publisher logos, and all Tables/Loss Charts/Axis/Soviet Books/Playbooks. Store under `images/bcs/{module}/rules/`.
- ZOC-Bond: extract content illustrations (including historical photos) from all four Rules PDFs into `images/zbs/{module}/rules/` using module slugs `holland-44`, `normandy-44`, `north_africa_41`; Ardennes has no module yet and uses provisional `ardennes-44`.
- ZOC-Bond Tables: for all four game Tables PDFs, identify and extract all discrete image content — raster photos, counters, icons, card-frame images, diagram images, and vector terrain-hex symbols (Ardennes/Holland/North Africa TECs; Normandy Tables has no raster images) — into `images/zbs/{module}/tables/`. Exclude table/chart grids, rules text, titles/footers, and logos. Do not extract BCS Tables.

## Out of Scope

- Committing extracted PNGs, manifests, extraction scripts, or manifests into git.
- Creating Rule image tokens for unreferenced ASL/BCS/ZOC-Bond illustrations or adding unreferenced images to Rule content.
- ASL P/O/Q/S chapter extraction until their PDFs are supplied.
- Scenario extraction/loading (separate `.scratch/scenarios/` spec).
- Resizing/optimizing images for delivery; 300 dpi originals are sufficient for now.

## Issues

- `issues/01-generic-media-endpoint.md`
- `issues/02-asl-rule-image-extraction.md`
- `issues/03-asl-unit-counter-images.md`
- `issues/04-tank-tool-counter-display.md`
- `issues/05-bcs-rule-image-extraction.md`
- `issues/06-zoc-bond-image-extraction.md`
- `issues/07-docs-and-verification.md`
