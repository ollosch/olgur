# 03: ASL unit slugs and unit counter image extraction

**What to build:** Add name-derived slugs to ASL unit data and extract Chapter H vehicle/ordnance counter artwork as unit counter images bound to each unit record.

**Blocked by:** None

**Status:** resolved

- [x] Add an explicit `slug` field to every vehicle and ordnance record in the normalized authoring data (`backend/data/asl/asl_vehicles.json`, `asl_ordnance.json`) and keep the local normalizer producing it. Slug convention: nationality prefix + lowercase name, whitespace runs → `_`, strip punctuation/non-alphanumerics (U.S. `M18 GMC` → `us_m18_gmc`, German `PzKpfw III(Fl)` → `german_pzkpfw_iiifl`). Resolve remaining same-nationality duplicate names with deterministic `_2`, `_3`, ... suffixes in source order and log each collision. Preserve existing Game data slugs (`vehicle-<id>`, `ordnance-<id>`).
- [x] Create a local untracked extraction script under `backend/data/asl/` that matches Chapter H vehicle/ordnance entries to these records and renders each printed counter thumbnail at 300 dpi transparent PNG to `backend/storage/app/private/images/asl/core/units/{slug}.png`, normalized to canonical 5/8" or 1/2" sizes with a 2px black border. Write a manifest and log unmatched/missing entries and slug collisions.
- [x] Store nullable `counter_image: "{slug}.png"` on unit records that have extracted art; omit/null it when no image was found. Re-run local normalization/import so Game data content carries `slug` and `counter_image`. Do not commit scripts, manifests, logs, or images.

## Testing

- Verify all 547 vehicles and 248 ordnance records have unique per-kind slugs (name collisions suffixed/logged), every extracted image has a matching `counter_image`, and unresolved entries are logged.
- Spot-check representative counters and missing-image records.

## Out of scope

- Frontend unit parsing/Tank Tool rendering (ticket 04).
- Rule images (ticket 02).
