# Local Media Image Extraction Reference

> **LLM REFERENCE — terse by design.** This guide documents the local, untracked extraction pipelines for ASL Rule images, ASL unit counter images, BCS Rule images, and ZOC-Bond Rule/Tables images. The extracted PNGs, scripts, manifests, and logs are local-only and gitignored; the API that serves them is documented in `docs/reference/backend.md`.

## Storage And Deployment

- Extracted PNGs live under `backend/storage/app/private/images/{system}/{module}/{category}/{filename}`. The public endpoint `GET /api/images/{system}/{module}/{category}/{filename}` (see `docs/reference/backend.md`) serves them with categories `rules`, `units`, and `tables`.
- ASL local tooling layout under `backend/data/asl/`: importable JSON (`index.json`, `asl_*.json`), local scripts in `scripts/`, extraction manifests in `manifests/`, logs in `logs/`, raw local source backups in `backups/` (`asl_vehicles.json`, `asl_ordnance.json`; normalizer input), local sidecar `unit_schema_report.json`, scratch checkpoints/caches under `work/`, and source inputs in `PDF/`, `HTML/`, and `colors/`. Canonical schema/sidecar contracts are in `docs/reference/frontend/asl-unit-schema.md` and `asl-unit-sidecar.md`.
- `/backend/data` is gitignored in the root `.gitignore`, and `backend/storage/app/private/.gitignore` ignores `images/`. Nothing extracted is committed.
- Deployment is a manual copy of the local `backend/storage/app/private/images/{system}/{module}/{category}/` tree to the server's storage so System/Module slugs and categories match.
- Run extraction from the repo root with the local PDFs present under each `backend/data/<system>/PDF/`, Python (`PIL`, `numpy`, `scipy`, `lxml`), Poppler utilities (`pdftocairo`, `pdftotext`, `pdfimages`), and `mutool`. All scripts clear/replace their own output PNGs before rendering and verify output/manifest 1:1, exiting non-zero on errors.

## ASL Rule Images

- Script: `backend/data/asl/scripts/extract_rule_images.py` (source `backend/data/asl/PDF/eASLRB.pdf`) writes 300 dpi RGBA tightly cropped rule illustrations to `backend/storage/app/private/images/asl/{core,k,w}/rules/`.
- Local manifests/logs: `backend/data/asl/manifests/rule_images_manifest[_<tag>].json|.jsonl`, `backend/data/asl/logs/rule_images_warnings[_<tag>].log`, `backend/data/asl/logs/rule_images_errors[_<tag>].log`, `backend/data/asl/work/rule_images_checkpoint.txt`, and `backend/data/asl/work/rule_cache/`.
- Naming: token-referenced images use the exact `{{I:key}}` key as filename (`A.0.12.png` etc.); unreferenced illustrations use rule-number-based names with `_n` suffixes, or page-based provisional names (logged).
- Color-managed rendering requirement: ASL rasterization uses Poppler `pdftocairo` with lcms2 ICC via shared `backend/data/asl/scripts/pdf_render.py`, not the lcms-less Debian `mutool` build (its DeviceCMYK → RGB conversion produces naive primaries instead of the printed palette). `mutool` remains the trace-geometry source for ASL rule extraction (`mutool draw -F trace`, `mutool show`, outline parsing), with `pdftotext` for text boxes.
- Re-extract (two batches then merge; use `--dry-run` first if desired):
  - `python3 backend/data/asl/scripts/extract_rule_images.py --dry-run --chapters A`
  - `python3 backend/data/asl/scripts/extract_rule_images.py --chapters A,B,C --manifest-tag ABC`
  - `python3 backend/data/asl/scripts/extract_rule_images.py --chapters D,E,G,H,J,K,F,W --manifest-tag DEGHJKFW`
  - `python3 backend/data/asl/scripts/extract_rule_images.py --merge --tags ABC,DEGHJKFW`
  The merged manifest/logs without a tag are the final `manifests/rule_images_manifest.json|.jsonl` and `logs/rule_images_warnings.log` / `logs/rule_images_errors.log`; the merge validates active token coverage and output/manifest consistency.

## ASL Unit Counter Images

- Script: `backend/data/asl/scripts/extract_unit_counters.py` writes fronts to `backend/storage/app/private/images/asl/core/units/{slug}.png` and backs to `{slug}_back.png`.
- Local files: `backend/data/asl/manifests/unit_counters_manifest.json`, `backend/data/asl/logs/unit_counters_warnings.log`, `backend/data/asl/logs/unit_counters_errors.log`, and `backend/data/asl/logs/slug_collisions.log`.
- Rendering/normalization: counters are rendered color-managed at 375 dpi (some Chapter H thumbnails are printed scaled) and normalized/resampled to canonical 300 dpi sizes: 5/8" → 188px artwork and 1/2" → 150px artwork, plus 4px transparent padding and a uniform overlaid 2px black border.
- Counter artwork is composited over white so transparent/undrawn counter faces (common on white backs) become opaque white, while printed colored fills are preserved and only the outer 4px padding stays transparent.
- `counter_image` stores the front filename only (`{slug}.png`, nullable); back-side `{slug}_back.png` is a local asset not stored in normalized or Game data.
- Re-extract: `python3 backend/data/asl/scripts/normalize_asl_units.py` (if regenerating canonical normalized records + sidecar from the raw local source backups in `backend/data/asl/backups/`; assigns nationality-prefixed slugs/collisions and preserves existing `counter_image`) then `python3 backend/data/asl/scripts/extract_unit_counters.py`. The extractor also relies on the local ticket-03 detection checkpoints (`backend/data/asl/work/ticket03_work/headings7.json` and `comps2.json`); it re-renders fronts and backs, updates `counter_image` in `asl_vehicles.json`/`asl_ordnance.json`, and writes `manifests/unit_counters_manifest.json`/logs. Re-import when normalized content must reach the database: `docker exec olgur-workspace-1 php artisan import:game data/asl --fresh --no-interaction` (547 vehicles, 248 ordnance, 4 tables). `import:game` and `GameImporter::execute()` refuse to run in production, reporting an error and failing before loading the import manifest or writing to the database; there is no override flag.

## BCS Rule Images

- Script: `backend/data/bcs/extract_rule_images.py` reads the Rules PDFs in `backend/data/bcs/PDF/` and writes 300 dpi RGBA crops to `backend/storage/app/private/images/bcs/{module}/rules/` for modules `bcs`, `arracourt`, `danger-forward`, `inflection-point`, `inflection-point-chir`, `inflection-point-kalach`, `last-blitzkrieg`, and `panzers-last-stand`.
- Local manifest/logs: `backend/data/bcs/bcs_rule_images_manifest.json`/`.jsonl`, `bcs_rule_images_warnings.log`, `bcs_rule_images_errors.log`.
- Cover art, publisher logos, and non-Rules PDFs (Tables/Loss Charts/Axis/Soviet Books/Playbooks) are excluded; rasterization uses `pdftocairo`.
- Re-extract: `python3 backend/data/bcs/extract_rule_images.py`.

## ZOC-Bond Rule And Tables Images

- Scripts: `backend/data/zoc-bond/extract_zbs_images.py` (Rules) and `backend/data/zoc-bond/extract_zbs_tables.py` (Tables, importing shared `zbs_trace_util.py` and Rules helpers) read PDFs in `backend/data/zoc-bond/PDF/` and write 300 dpi RGBA crops to `backend/storage/app/private/images/zbs/{module}/rules/` and `/tables/` for modules `holland-44`, `normandy-44`, `north_africa_41`, and provisional `ardennes-44`.
- Local manifests/logs: `backend/data/zoc-bond/rules_manifest.json`, `rules_extraction.log`, `rules_warnings.log`, `rules_errors.log`; `tables_manifest.json`, `tables_extraction.log`, `tables_warnings.log`, `tables_errors.log`; `extraction_checkpoint.log`; and `.cache/`.
- Normandy Tables has no extractable discrete images and is logged as such. ZOC-Bond Rules/Tables use `mutool`/`pdfimages` (the ASL ICC/lcms2 requirement does not currently apply to those pipelines).
- Re-extract: `python3 backend/data/zoc-bond/extract_zbs_images.py` (Rules; writes/validates `rules_manifest.json` and rules logs) then `python3 backend/data/zoc-bond/extract_zbs_tables.py` (Tables; writes/validates `tables_manifest.json` and tables logs). Run Rules and Tables separately; Tables does not modify Rules outputs.

## Post-Run Checks

- Inspect `*_errors.log` (should be empty/no errors) and `*_warnings.log`; confirm every output directory matches its manifest (scripts enforce this).
- Spot-check ASL palette against `backend/data/asl/colors/C.6.1.7_screenshot.png` (e.g. `C.6.1.7.png`) and unit-counter interior alpha (only the 4px outer padding should be transparent; counters/backs opaque white or printed color).
- `git status` must remain clean of extracted assets/scripts/manifests/logs after any run.
