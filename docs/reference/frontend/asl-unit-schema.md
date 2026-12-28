# ASL Unit Data Schema (Normalized)

> **LLM REFERENCE — terse by design.** The authoring JSON is local and gitignored (`backend/data/asl/asl_vehicles.json`, `asl_ordnance.json`); converted records are not committed. The frontend reads normalized fields directly from `GameDatum.content` through `frontend/src/lib/asl/units.ts`; no HTML-span, ammo/date, gun-type, `ta`, or armor parsing happens in the frontend. Dropped raw/source values, legacy diagnostics, normalization fixes, curations, and TH-colour/gyro review evidence live in the local sidecar report — see [asl-unit-sidecar.md](asl-unit-sidecar.md).

## Envelope

Every vehicle/ordnance content record starts with `id` (Chapter H listing id as a string) and `kind: "vehicle" | "ordnance"`, followed by the shared base:

`slug`, `counter_image`, `name`, `nation`, `counters`, `type`, `bpv`, `rf`, `rf_notes`, `dates`, `note`, `note_refs`, `exceptions`, optional `th_color`, `weapon`, `ammo`, `features`, `ife`, `target_size`.

There is no `schema_version`, `special_text`, raw `notes`/`dagger`, `hlink`, `directory`, `special_raw`, top-level `x`, or raw feature token arrays. Listing dagger glyphs (`†`/`‡`/`&dagger`) are stripped from all runtime strings; provenance, raw source values, and legacy diagnostics live only in the sidecar report.

Shared pieces:
- `slug`: normalized identifier from `(nation, name)`, NFKD/lowercase/`_`-joined, punctuation stripped; same-base collisions within vehicles or within ordnance get deterministic `_2`, `_3`, … suffixes in source order (logged in `backend/data/asl/logs/slug_collisions.log`). Empty base falls back to `<kind>_<id>`.
- `counter_image`: nullable front counter filename (`{slug}.png`) under `images/asl/core/units/`; filename only, never a path/URL. The back `{slug}_back.png` asset is a local convention derived in the frontend. Imported `GameDatum.slug` remains `vehicle-<id>`/`ordnance-<id>` and is separate from normalized `slug`.
- `rf`: `{ "from": number, "to": number | null } | null` (`to: null` = single printed RF value). `rf_notes`: string | null. No inferred dates/schedules; RF source corrections are applied by the normalizer (raw backups stay untouched) and recorded with both original and corrected values in `_meta.source_corrections`.
- `dates`: `{ "start": DatePoint | null, "end": DatePoint | null }`, where `DatePoint = { "year": number, "month": number | null }` (`month` 1–12 or null). Two-digit years map to 19xx. Empty dates are both null. No `raw`, `nonstandard`, or `issue` fields; corrected date typos remain the curated values.
- `target_size`: plain `number | null` (vehicle `size` and ordnance `tsize` unified). Out-of-range values such as Goliath `3` remain explicit. The frontend derives the size name (`-2` Very Small, `-1` Small, `0` Average, `+1` Large, `+2` Very Large) and nonstandard warning.
- `note`: unit-specific note prose (safe `RuleContent` markup, e.g. `{{A:…}}`/`{{L:…}}`/`<br>`/`<b>`/`<i>`), or `null`.
- `note_refs`: ordered list of multi-applicable note references parsed from the listing Notes column. Each entry is `{ "rule": string | null, "letter": string | null, "superscripts": string[], "dagger": boolean, "struck": boolean }`. There is **no** stored `link`: the frontend builds the RuleContent link token from `rule` + readable label (`Note B` / `Rule H.2.0.14`) and renders `struck` as negated/line-through with accessible ARIA. `dagger` preserves listing-dagger association without the glyph; `superscripts` preserves source markers such as `F`, `T`, `FT` or footnote digits.
- `exceptions`: ordered list of `{ "subjects": string[], "text": string }` entries split from the source unit-specific dagger prose. `text` preserves original prose and safe rule/acronym markup with dagger glyphs/entities removed. `subjects` is the affected-field allowlist:
  - Auto-classified listing subjects: `armor`, `ammo`, `to_kill`, `rf`, `size`, `smoke_dispensers`, `dates`, `movement`, `range`, `features`, `weapon`; ambiguous prose falls back to `general`.
  - Refined To Hit-relevance subjects added by curation: `secondary_weapon`, `towing`, `other` (the full frontend union also retains `general`).
  - `classify_exception_subjects` in the normalizer assigns predictable cases; `curate_to_hit_exceptions.py` refines coarse subjects for To Hit applicability, and those curations are applied when the normalizer runs (recorded per record as `to_hit_exception_curation`).
- `th_color`: optional per-unit TH-colour override, present only when needed: `"black" | "red" | "red_before_1944"`. Defaults derive in the frontend from nationality/kind/weapon/dates; runtime Area/captured/non-qualified rules still override at calculation time. `red_before_1944` resolves from `dates` (end < 1944 → red, start ≥ 1944 → black, spanning/unknown → black + verify note). Overrides are curated from Chapter H rules/prose and scanned into the sidecar `th_color_review`.
- `weapon`: `{ "display": string, "caliber_mm": number | null, "barrel": null | "short" | "long" | "extra_long", "kind": "gun" | "mg" | "atr" | "dc" | "other", "no_ap": boolean, "no_he": boolean, "ft": boolean, "ft_two_hex": boolean, "optional": boolean, "gun_type": "t" | "st" | "rst" | "1mt" | "nt", "mount": "turret" | "bow" | "rear" | "side" | "non_turreted" | null, "requires_bu": boolean }`.
  - `display` is the cleaned base value (dagger glyphs stripped). Overline HTML on `csize` → `no_ap`; underline → `no_he` (C.2.2.1). `optional` marks secondary `Opt…` armament.
  - `gun_type` preserves the full `T`/`ST`/`RST`/`1MT`/`NT` vocabulary. Vehicle `gt` split codes (`T-NT`, `1MT-NT`) are split across main/secondary weapons (`weapon.gun_type` + `secondary_weapon.gun_type`); `requires_bu` is true for `RST`/`1MT`. Ordnance `special` leading token sets `gun_type`/`mount` (defaults `nt`/`non_turreted`).
  - Derived/presentation fields (`usable`, `unusable_reason`, `stabilized`, `isGun`/`isMg`/`isLatw`, ammo availability) are computed in the frontend; they are not stored. Gyrostabilizer capability is `features.gyrostabilizer`, not a weapon field.
- `ammo`: structured entries (grammar below); no `raw`, `display`, `sources`, derived `availability`, or `footnote_markers`.
- `features`: sparse object; false/null/empty values are omitted and no duplicate/derived keys exist. Known keys:
  - Boolean flags: `qsu`, `rfnm`, `no_if`, `nm`, `h_d`, `no_gunshield`, `acq_na`, `crewed`, `apcr_only`, `uses_apcr_tk_table`, `towing_na`, `towing_risk`, `air_bursts_na`, `oba`, `no_oba`, `gyrostabilizer`, `towed`.
  - Values: `multiple_tk_dr` (number; `N TK DR`), `portage_capacity` (vehicle passenger PP capacity from listing `ppt`), `portage_cost` and `portage_cost_dismounted` (ordnance PP cost; `#PP` / `#PP (#PP dm)`), `limbered_fire` (non-empty bracket content for `LF [...]`), `towed_from` (`DatePoint` from `Towed<sup>…</sup>`), `ap_tk` (explicit AP Basic TK# override from `"N" AP TK#`: Cannone-aa da 75/39 = 16, Year-38 Type Field Gun (Improved) = 12).
  - `gyrostabilizer: true` is extracted from Note G refs (`H.6.0.7`, `H.8.0.7`, `H.14.0.7` letter G, not struck) and positive prose mentions without a negative mention; review evidence is in the sidecar `gyrostabilizer_review`.
  - Removed from features: `low_ammo` (now `breakdown.low_ammo`), `has_ife`/`ife_breakdown` (now base `ife`), `portage_points`/`portage_points_dismounted` (split `portage_capacity`/`portage_cost`), `rule_tokens`/`unknown_tokens` (replaced by explicit fields/exceptions; source tokens retained in the sidecar).
- `ife`: `number | null` on the base record (vehicle row `ife`; ordnance extracted from `special`/limbered-fire data). Meaningful zero handling: absent/invalid is `null`; explicit values like `B10` → `10`.

## Vehicle-Specific Fields

`weight: number | null`, `radioless: boolean`, `open_topped: boolean`, `armor`, `secondary_weapon: Weapon | null`, `machine_guns: { bmg, cmg, aamg }` (each `MgFactor | null`), `smoke_dispensers: { discharger, mortar, pots, close_defense }` (each usage object or `null`), `movement`, `crew`, `breakdown`, `rof: string | null`, `towing_number: { value, from, to } | null`.

## Ordnance-Specific Fields

`rof: string | null`, `breakdown`, `range: string | null`, `manhandling: number | null`. Ordnance `special` ammo/features are split into `ammo`/`features`/`breakdown`/`ife`; original special markup lives only in the sidecar `source_raw`/`dropped.special_raw`.

## Armor

Vehicle `armor` is compact and rule-shaped:

```json
{
  "front": { "hull": 8, "turret": -1 },
  "side":  { "hull": 3, "turret": 1 },
  "rear":  { "turret": 0 },
  "partial": "u"
}
```

- `front`/`side` store hull AF plus a turret offset (`-1` inferior, `0` same, `1` superior, integer relative to `AF_SEQUENCE = [0,1,2,3,4,6,8,11,14,18,26]`). `rear` stores only the turret offset; rear hull equals side hull.
- `partial` is `"u"` (rear hull and rear turret unarmored) or `"uT"` (only rear turret unarmored), omitted when fully armored. `rear.turret` is forced to `0` for partial armor.
- Unarmored vehicles are `{ "unarmored": true }`.
- Frontend `units.ts` derives `status` (`armored`/`partial`/`unarmored`), six cells (hull/turret × front/side/rear with `af`, `unarmored`, `partialUnarmored`), `unarmoredAspects`, flat fields, and `adjustments` (`+FSR`/`+SR` style) from the compact shape. To Kill consumes the derived cells through `toParsedTankArmor`; no string parsing.
- Curated source fixes (recorded in sidecar `_meta.source_corrections` with original raw and corrected values, plus per-record `normalization_fixes`/`curation_notes`): FT-17C/75BS/AMR 33/AMR 35/AMR 35(L) → `1/0` with `+FSR`/`+SR`; Nimbus unarmored with empty portage; Marmon-Herr. IIIv TA `+SR`; AM Dodge(a) unarmored; Moebelwagen simplified to `front: 6, side: 3` (no turret offsets) with its Moving/Firing exception prose kept. Malformed/non-sequence armor fails normalization instead of being guessed; legacy parse issues are preserved in `dropped.armor`/`diagnostics`.

## Machine Guns

Sparse `bmg`/`cmg`/`aamg` objects:

```json
{ "fp": "2", "optional": true, "rear_fp": 2, "rear_optional": true, "markers": ["2"] }
```

- `fp`: string (multiplicity expressions preserved verbatim: `2x2`, `4x2`, `6x2`, `4 or 6`, `2 or AAMG`, `2 or CMG`, `Opt 2 or 4` with `Opt` moved to `optional`). Omitted for rear-only factors (`_R#`/bare `R#`).
- `optional: true` marks leading `Opt`/`Opt2`/`Opt4` (fixes the old `Opt*` word-boundary bug); `rear_fp`/`rear_optional` represent `R#`/`OptR#`; `markers` preserves numeric footnote markers or the literal token `"dagger"` (no glyph).
- There is no stored `display`, `value`, `rear`, `superscripts`, or `unknown_tokens`; frontend `units.ts` derives display text from the sparse fields.

## Usage Dates, Movement, Crew, Breakdown, Towing

- Smoke dispensers (`discharger`/`mortar`/`pots`/`close_defense`) and towing (`towing_number`) use date-window objects: `{ "usage": number, "from": DatePoint | null, "to": DatePoint | null }` and `{ "value": number, "from": DatePoint | null, "to": DatePoint | null }`.
  - A plain year superscript (`7<sup>4</sup>`, `5<sup>5</sup>`) closes at end of that year: `from: {year: 1944, month: null}`, `to: {year: 1944, month: 12}`.
  - A trailing `+` (`5<sup>4+</sup>`) is open-ended: `to: null`. `10<sup>4+</sup>` towing therefore parses as value `10` from 1944 onward (not `104`). Usage/towing fixes are recorded in sidecar `normalization_fixes`; no `raw`, `availability_start`, `onward`, or `unknown_tokens` fields remain.
- `movement`: `{ "mp": number | null, "ground_pressure": "low" | "normal" | "high", "red_mp": boolean, "as_truck": boolean, "amphibious_mp": number | null }` (`gp` codes `L`/empty/`H`; lowercase scrape artifacts normalized).
- `crew`: `{ "survival": number | null, "brew_up": boolean, "passenger_only_cs": boolean }` (lower-case `cs#` means crew survival applies to passengers/riders only).
- `breakdown`: `{ "b": number | null, "x": number | null, "r": number | null, "low_ammo"?: true, "for_flamethrower"?: true }` (`b` = B#, `x` = X# removal; `r` = repair number, e.g. M-35 `R2`; low-ammo/FT flags omitted when false).
- Absent optional hardware (`breakdown` values, `ife`, `rof`, `secondary_weapon`, `ammo`, `note`, `note_refs`, `exceptions`, `towing_number`, usage entries) is `null`/empty and hidden in Reference detail groups. Meaningful zeros (`af: 0`, `size: 0` / Average, usage `0`, crew survival `0`) remain explicit.

## Structured Ammunition And Depletion Grammar

`ammo` is a list of entries:

```json
{
  "type": "AP|APCR|APDS|HEAT|HE|SMOKE|WP|IR|CANISTER",
  "theater": "ETO" | "PTO" | null,
  "depletion": [
    {
      "number": 7,
      "start": {"year": 1943, "month": 2},
      "end": {"year": 1943, "month": 12},
      "onward": false,
      "theater": null,
      "unknown_tokens": []
    }
  ],
  "unknown_tokens": []
}
```

Removed duplicates/derived copies: `ammo[].raw`, `ammo[].display`, `ammo[].sources`, derived `ammo[].availability`, `ammo[].depletion[].raw`, `ammo[].depletion[].date_token`, `ammo[].footnote_markers`. Display text and overall availability dates are derived in the frontend from schedules.

Ammo symbols (Chapter H listing keys, C.8): `A` = APCR, `AP` = AP limited stowage, `D` = APDS, `H` = HEAT, `HE` = HE limited stowage (non-depletable HE has no number), `s` = SMOKE, `WP` = white phosphorus, `IR` = illuminating round, `C` = Canister. The number after the symbol is the Depletion Number (C.8.9); multiple slash-separated numbers are year-dependent schedules (C.8.91). Each schedule carries its own start/end date. End dates are explicit: a schedule ends immediately before the next schedule's start, or at the end of its start year when no later schedule exists; a trailing `+` leaves `end: null` (open-ended, `onward: true`). `theater` is set when the theater marker applies to the whole ammo type; per-schedule theater is also retained.

Superscript tokens documented from authoritative Chapter H notes in `backend/data/asl/PDF/eASLRB.pdf`:
- Bare year digit `1..5` = `1941..1945` (e.g. `A4<sup>1</sup>` = APCR 4 in 1941; `4+` = 1944 onward).
- Leading month letter + year digit: `A` = August (`A2+` = August 1942 onward, H.6.0.3/H.7.0.3; `A4` August 1944 H.6.0.1), `F` = February (`F3+` February 1943 onward, H.8.0.25; `F3` February 1943), `S` = September (`S2+` September 1942 onward, H.10.0.8/H.11.0.8; `S4` September 1944, British Ordnance Note 8). `J` appears for June 1944 (`J4+`, `J4E`; H.8.0.10, H.7 gun note) and for `J3+` on Carrier C where the note says July 1943; the raw token is preserved in the sidecar and the ambiguity is noted, with `J` mapped to June in structured dates.
- `E` = ETO-only / theater restriction (US APCR not available in Italy/PTO per H.6.0.1; British APDS ETO-only per British Ordnance Note 6); `P` = PTO-only (105mm canister `C7<sup>P</sup>`, H.6.0.3/H.7.0.3). Combined tokens: `4+P`, `J4E`, `J4+E`, `A<sup>E</sup>5...`.
- Listing daggers are removed from data; exception prose lives in structured `exceptions`.
- Unknown/unparsed tokens are never guessed or dropped: e.g. B1-bis `AP` keeps `75`, ordnance HEAT `[9]`, `WP6<sup>B</sup>` keeps `B`, `IR2+` keeps `+`. They stay in `unknown_tokens` (displayed as `unparsed: …`); original ordnance special markup remains in the sidecar.

Vehicle `am` supplies general ammo; vehicle `s` is parsed as smoke/WP/etc after prefixing bare numeric expressions as `s#`. Identical entries across fields are deduplicated by normalized content; anomalous differing entries (e.g. LVT(A)4 `am: H8` vs `s: H98`) are both retained rather than silently dropped.

Smoke-dispenser usage numbers parse the leading usage digits before any date superscript: `7<sup>4</sup>` is usage `7` with availability from 1944 through Dec 1944 (not usage `74`). The same split applies to `5<sup>4+</sup>` (usage 5 from 1944, open-ended) and towing.

## Sidecar, Conversion, Backups, And Re-Import

- Raw local source backups are treated as the normalizer's input and are not modified by it: `backend/data/asl/backups/asl_vehicles.json`, `backend/data/asl/backups/asl_ordnance.json`. Generated outputs: `backend/data/asl/asl_vehicles.json`, `asl_ordnance.json`, and sidecar `backend/data/asl/unit_schema_report.json`.
- Run locally: `python3 backend/data/asl/scripts/normalize_asl_units.py` (optional source args / `--dry`). It assigns `slug`/collision suffixes, preserves extracted `counter_image` filenames, emits canonical records + sidecar report, applies To Hit exception-subject curations from `curate_to_hit_exceptions.py`, and writes the slug collision log. Local counter extraction remains `extract_unit_counters.py` (manifest `manifests/unit_counters_manifest.json`; `{slug}_back.png` assets are local-only).
- Source-correction workflow: leave raw backup files untouched. Add clear source typo/curation corrections to `SOURCE_CORRECTIONS` in `normalize_asl_units.py` (applied to in-memory copies before normalization); the normalizer writes `_meta.source_corrections` entries `{kind, id, field, raw, value, note}` and per-record `normalization_fixes`/`curation_notes`, then re-run the normalizer, inspect the sidecar diff, regenerate the validation report, and re-import. Current corrections cover dates (JgdPz IV `3/44-35` → `3/44-45`, Autocannone 75/27 `28-11/14` → `28-11/41`), RF scrape artifacts (`1.4.1-5` → `1.4-1.5`, trailing `;`), lowercase GP/TA, armor/portage curations (FT-17/AMR/Nimbus/Moebelwagen/Marmon-Herr/AM Dodge(a)), Chinese ordnance target sizes (`+`/`1+`/`10` → `+1`/`0`), B1-bis bow `75*`, and M-35 `R2`/`X6` into breakdown. Original raw values remain in each record's `source_raw` and in `_meta.source_corrections.raw`.
- Sidecar contract, per-record fields, and inspection instructions: [asl-unit-sidecar.md](asl-unit-sidecar.md). Local report path `backend/data/asl/unit_schema_report.json` (`_meta` + `vehicle`/`ordnance` keyed by id).
- Re-import locally via `docker exec olgur-workspace-1 php artisan import:game data/asl --fresh --no-interaction`: expected 547 vehicles and 248 ordnance records plus 2 generic tables (`ambush`, `ift`). Generate tables with `docker exec olgur-workspace-1 php artisan tables:compile`.
- To Hit exception-guard validation report: `backend/data/asl/to_hit_validation_report.json`, regenerated with `bun backend/data/asl/scripts/build_to_hit_validation_report.ts`. It records usable-Gun coverage (`618` units, `591` clean = `95.63%`, `27` flagged, `5` conditional review; target `> 95%`, `meetsTarget: true`), with full per-unit findings and methodology in `_meta`.

## Known Normalized Data Facts

- Goliath (`2101`) is unarmored; its `size: 3` becomes `target_size: 3` (frontend derives nonstandard warning/name null).
- JgdPz IV (`2054`) dates corrected to `3/44–45`; Autocannone da 75/27 CK (`6033`) dates corrected to `28-11/41`; no raw `issue` fields remain.
- Moebelwagen (`2092`) armor simplified to `front: 6, side: 3` with no turret offsets; Moving/Firing exception prose preserved in `exceptions`.
- Nimbus (`10028`) `{ "unarmored": true }`, no portage capacity; FT-17/AMR vehicles curated `1/0`; AM Dodge(a) (`9021`) unarmored with `th_color: "black"`; Marmon-Herrington IIv/IIIv/IIIv MFF (`5069`/`5070`/`5072`) carry `th_color: "red"`.
- Unknown ammo tokens retained: B1-bis `75` (`AP`), ordnance HEAT `[9]`, `WP` `B`, `IR` `+`. M-35 (`9019`) has `breakdown: { b: 11, x: 6, r: 2 }`, `ife: 10`; explicit AP TK# overrides live in `features.ap_tk` (16 on `5018`, 12 on `6012`).
- LVT(A)4 (`4050`) retains both `H8` (`am`) and `H98` (`s`) HEAT entries because the source fields disagree.
