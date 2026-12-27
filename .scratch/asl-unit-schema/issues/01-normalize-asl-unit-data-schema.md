# 01: Normalize ASL vehicle/ordnance JSON schema and remove frontend parsing heuristics

**What to build:** Convert the local ASL vehicle/ordnance authoring JSON to a typed normalized schema, document the schema and ammo/depletion date grammar, re-import it locally, and simplify the frontend to consume it directly.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Back up or confirm existing local backups of `backend/data/asl/asl_vehicles.json` and `asl_ordnance.json` before converting them in place (files are gitignored; converted output is not committed). Re-import the converted records into the local dev database using the existing import workflow (run PHP/Artisan only through `docker exec olgur-workspace-1`).
- [ ] Define and document the normalized unit schema (e.g. `docs/reference/frontend/asl-unit-schema.md` or a suitable reference doc):
  - Weapon: raw display string plus typed `caliber_mm`, `barrel` (`none`/`short`/`long`/`extra_long`), `kind` (`gun`/`mg`/`atr`/`dc`/`other`), `no_ap`, `no_he`, `mount`, normalized gun/turret type, stabilized/requires-buttoned-up flags; replace overline/underline HTML spans with `no_ap`/`no_he`.
  - Ammo: structured list per ammo type with per-ammo availability start/end dates and depletion schedules by date (depletion numbers can differ by year; different ammo types can have different dates). Document the exact ammo/depletion superscript grammar observed in the data — including `F`, `P`, and `S` tokens — from authoritative ASL rules/Chapter H/source notes; do not guess. Preserve unknown/unparsed tokens explicitly alongside raw text.
  - Features/special: structured known flags/ammo entries (e.g. `QSU`, `RFNM`, `no IF`, `NM`, `h-d`, `PP`, `LF`, smoke/IR/WP/canister/depletion values) with unrecognized tokens preserved; keep display notes/rule-content markup intact.
  - Armor: one consistent representation (`status: armored | unarmored | partial` plus explicit six cells or unarmored aspects) following D.1.2.2 (`u` unarmored; `/u` only front and side Target Facings armored so rear hull + rear turret unarmored; `/uT` only rear turret/upper-superstructure unarmored) and D.1.6.3/4 (`ta` encased box/circle superior/inferior turret; store effective cell AFs or explicit adjustments). Handle `af: ""` records and odd records (`6T/3T` + `✱`) explicitly rather than guessing.
  - Dates and size: vehicle service dates use start AND end dates; map Target Size `-2..+2` to named categories (`-2` Very Small, `-1` Small, `0` Average, `+1` Large, `+2` Very Large) and flag any out-of-range/nonstandard values (e.g. existing `+3`).
  - Absent optional hardware: normalize absent `b`, `x`, `ife`, `rof`, `sa`, ammo, notes to `null`/empty arrays; keep meaningful values like `af: 0`, `size: 0` as explicit values, not hidden zeros.
- [ ] Convert the local vehicle/ordnance JSON records to the normalized schema (preserving raw display strings where useful for tooltips/traceability) and verify re-import works.
- [ ] Simplify frontend `types/asl.ts`, `lib/asl/units.ts`, `lib/asl/toKill.ts` (and related UI detail/To Hit/Kill Matrix consumers) to read normalized fields directly: remove HTML-span/normalizer regexes, ammo/date regex detection, gun-type/ta/armor parsing, and `"0"`-placeholder filtering where the schema now supplies presence/absence. Keep Tank Tool behavior and rule math unchanged.
- [ ] Update reference UI detail groups to hide absent fields/named sizes/structured ammo/features while preserving safe RuleContent rendering for notes/rule links.
- [ ] Update tests to use normalized fixtures; remove obsolete parsing tests; add coverage for armor `/u` and `/uT` D.1.2.2 semantics, named target sizes, per-ammo dates/depletion schedules, absent optional fields hidden, and unknown token preservation.
- [ ] Update `docs/reference/frontend.md` / `ui-shell.md` / `types.md` (and any Tank Tool reference doc) to describe the normalized schema and simplified parsing.
- [ ] Run full frontend checks (`bun run test:unit -- --run`, `type-check`, `lint`, `build`); run backend tests only if backend PHP files change.

## Testing

- Unit tests for the converted schema shape/validation, armor semantics, ammo dates/depletion, size labels, absent-field hiding, and unknown token handling.
- Tank Tool component/engine regression tests using normalized fixtures.
- Full frontend checks pass; report behavior, conversion notes, re-import result, and remaining concerns.

## Out of scope

- Changing To Hit/Kill probability rules or Tank Tool UX beyond consuming normalized data.
- Backend game-data schema validation, migrations, or committing gitignored data files.
- Restoring/removing the user's JSON backups.
