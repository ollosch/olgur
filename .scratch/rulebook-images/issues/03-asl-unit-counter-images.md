# 03: ASL unit slugs and unit counter image extraction

**What to build:** Add name-derived slugs to ASL unit data and extract Chapter H vehicle/ordnance counter artwork as unit counter images bound to each unit record.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Add an explicit `slug` field to every vehicle and ordnance record in the normalized authoring data (`backend/data/asl/asl_vehicles.json`, `asl_ordnance.json`) and keep the local normalizer producing it. Slug convention: lowercase name, whitespace runs → `_`, strip punctuation/non-alphanumerics (`M18 GMC` → `m18_gmc`, `PzKpfw III(Fl)` → `pzkpfw_iiifl`). Resolve duplicate names with deterministic `_2`, `_3`, ... suffixes in source order and log each collision. Preserve existing Game data slugs (`vehicle-<id>`, `ordnance-<id>`).
- [ ] Create a local untracked extraction script under `backend/data/asl/` that matches Chapter H vehicle/ordnance entries to these records and renders each printed counter thumbnail at 300 dpi transparent PNG to `backend/storage/app/private/images/asl/core/units/{slug}.png`. Write a manifest and log unmatched/missing entries and slug collisions.
- [ ] Store nullable `counter_image: "{slug}.png"` on unit records that have extracted art; omit/null it when no image was found. Re-run local normalization/import so Game data content carries `slug` and `counter_image`. Do not commit scripts, manifests, logs, or images.

## Testing

- Verify all 547 vehicles and 248 ordnance records have unique per-kind slugs (name collisions suffixed/logged), every extracted image has a matching `counter_image`, and unresolved entries are logged.
- Spot-check representative counters and missing-image records.

## Out of scope

- Frontend unit parsing/Tank Tool rendering (ticket 04).
- Rule images (ticket 02).
