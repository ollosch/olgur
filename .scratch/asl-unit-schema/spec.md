# ASL Unit Schema v2 And Structured To Hit Data

Status: ready-for-agent
Type: spec
Date: 2026-12-28
Source: Grilling session settling the ASL vehicle/ordnance schema, To Hit helper data, and lossless normalization.

## Problem Statement

The ASL Tank Tool's normalized vehicle/ordnance data and To Hit engine have accumulated schema ambiguity and information-loss risks:

- The vehicle/ordnance JSON still mixes canonical fields with duplicate/derived copies, always-empty fields, inconsistent names, and parse diagnostics (`issues`, `warnings`, `nonstandard`, `unknown_tokens`). Some current transforms are lossy or inaccurate (`10<sup>4+</sup>` becomes towing value `104`, `Opt2`/`Opt4` machine guns become `optional: false`, `T-NT` loses the secondary gun type, `RST`/`1MT` collapse into `ST`, partial-armor flat flags are smeared across cells, inline dagger/superscript MG markers are dropped).
- The To Hit engine is forced to parse display-only prose strings and labels out of the generic Table content (`"T +1 / ST +2 / NT +3"`, range labels, `{{L:…}}` citations) and carries a hardcoded fallback rule-ref map. That makes a straightforward C3–C6 table calculation feel fragile and overcomplicated.
- Unit-specific exceptions (Chapter H dagger notes) and TH-colour rules are not represented consistently, so the helper can silently return a result when a relevant unit exception should apply.

The user needs one canonical, lossless vehicle/ordnance schema and structured To Hit data that preserves every source fact (with dropped raw/diagnostic detail moved to a separate report) and keeps the To Hit and Kill Matrix helpers trustworthy.

## Solution

- Adopt a canonical, rule-shaped vehicle/ordnance schema for identity, dates, target size, armor, weapons, features, machine guns, movement, crew, breakdown, smoke/towing usage, notes, exceptions, TH-colour overrides, and gyrostabilizer capability.
- Preserve every dropped raw/source value, diagnostic, and curation decision in a separate local report keyed by kind/id, documented for maintainers and LLMs; leave pre-normalization backups untouched.
- Curate the handful of malformed/ambiguous source records against the PDF (armor cases, odd ordnance target sizes, Moebelwagen simplification) and re-run the normalizer/import.
- Encode To Hit engine values and range bounds in a tracked TypeScript module instead of display prose, and remove the To Hit YAML table source (YAML+compiler remains for generic tables `ambush.yaml` and `ift.yaml`). Remove display-string parsing and the hardcoded fallback rule-ref map from the frontend To Hit engine while keeping generic Table rendering for the remaining generic tables unchanged.
- Keep the To Hit tab/engine and Kill Matrix integration, defined by this correctness contract: standard direct-fire C3–C6 Gun/Ordnance cases are computed; when a relevant unmodeled unit exception applies, the engine warns/refuses instead of silently guessing. Add a validation report for usable-Gun units.
- Derive TH colour from nationality/weapon/date defaults plus explicit per-unit overrides; extract gyrostabilizer capability from Note G/counter/prose sources. Update frontend types, parser, Reference detail, To Hit/Kill Matrix consumers, fixtures, docs, and tests for the new schema.

## User Stories

1. As a data maintainer, I want one canonical vehicle/ordnance schema with no duplicate or derived fields, so that I know which field is authoritative.
2. As a data maintainer, I want no information lost by transformation, so that dropped source raw values and diagnostics remain available in a sidecar report.
3. As an LLM maintainer, I want the sidecar report keyed by kind/id and documented, so that I can inspect original raw values, issues, and curation decisions.
4. As a data maintainer, I want the pre-normalization backups left untouched, so that rollback and provenance remain possible.
5. As a data maintainer, I want known source/parse bugs fixed (towing `10<sup>4+</sup>` as 10 from 1944, `Opt*` machine-gun optional flags, GT splits, dates, armor curation), so that the data matches the PDF.
6. As a data maintainer, I want Chapter H listing provenance hidden from game records but retained in the report, so that unused `hlink`/`directory` do not pollute runtime data.
7. As a data maintainer, I want `rf` stored as numeric from/to values plus its note (no inferred dates), so that rarity values are structured without inventing schedules.
8. As a data maintainer, I want dates stored as start/end date points with no raw/nonstandard/issue fields, so that corrected dates are clean.
9. As a data maintainer, I want target size as a plain number (allowing nonstandard values like `+3`) with no raw or nonstandard flag, so that unusual sizes stay explicit and UI-derived names/warnings remain possible.
10. As a data maintainer, I want armor stored as front/side hull values plus per-facing turret offsets and partial marker, so that armor is rule-shaped and not six redundant cells.
11. As an ASL player, I want the Reference armor grid to render the compact armor model correctly, including unarmored and partially armored vehicles, so that I can read all facings/aspects at a glance.
12. As a data maintainer, I want weapon data to preserve the full `T`/`ST`/`RST`/`1MT`/`NT` gun-type vocabulary and physical mount separately, so that rule differences are not collapsed.
13. As a data maintainer, I want derived/unusable presentation fields removed from weapon data and `requires_bu` kept explicitly, so that stored fields are meaningful.
14. As a data maintainer, I want `features` sparse and deduplicated, with vehicle passenger capacity distinct from ordnance portage cost, so that feature flags are clear and small.
15. As an ASL player, I want the Reference tab to show sparse features, structured smoke/towing usage dates, movement/crew/breakdown fields, and machine guns correctly, so that all unit data remains visible and readable.
16. As a data maintainer, I want machine guns to keep `fp`, optional, rear, and footnote/dagger markers without parsing multiplicity expressions further, so that existing formalized information is preserved without overengineering.
17. As a data maintainer, I want `breakdown` to carry B#, X#, and R# together, including the M-35 `R2`, so that weapon repair/removal data has one home.
18. As a data maintainer, I want notes/exceptions to keep `exceptions` with `subjects`, and `note_refs` to keep rule/letter/superscripts/dagger/struck (without derived `link`), so that Chapter H notes remain structured and lossless.
19. As an ASL player, I want struck note references to render as negated/line-through references (for example `P̸`), so that the source meaning is visible.
20. As a data maintainer, I want TH colour expressed as nationality/weapon/date defaults plus optional per-unit overrides, and colour-related notes/exceptions scanned for review, so that colour is correct without parsing all notes blindly.
21. As an ASL player, I want the To Hit tab to prefill TH colour/gyrostabilizer correctly where known and warn when a unit has an unmodeled relevant exception, so that results are trustworthy.
22. As a data maintainer, I want To Hit table values and range bounds authored as explicit structured data in the tracked table source, so that no regex parsing of display prose is needed.
23. As an ASL player, I want the generic Table surface for To Hit to keep rendering the same readable C3–C6 reference content after structuring, so that reference reading is unchanged.
24. As a developer, I want the To Hit engine to consume structured table data with no fallback rule-ref map, so that calculations are easier to verify and extend.
25. As an ASL player, I want the To Hit engine to keep computing standard C3–C6 direct-fire cases and to refuse/warn on unmodeled applicable unit exceptions, so that it never silently returns an unreliable number.
26. As an ASL player, I want Kill Matrix to keep using the same To Hit core and reflect exception warnings consistently, so that per-shot probabilities stay aligned with To Hit.
27. As a data maintainer, I want a validation report showing usable-Gun units with no unmodeled applicable exception (targeting >95%), so that correctness coverage is measurable.
28. As a developer, I want existing Tank Tool behaviour and accessibility preserved while schema consumers are updated, so that the cleanup does not regress the Reference, To Hit, or Kill Matrix tabs.
29. As a maintainer, I want schema, table-data, and tool reference docs updated, including the sidecar report contract, so that future agents can work from accurate documentation.
30. As a maintainer, I want all local unit data re-imported and full backend/frontend checks passing, so that the schema change is complete.

## Implementation Decisions

### Canonical unit schema

- **Identity/provenance:** keep `id` (Chapter H listing id), `kind` near top, `slug`, `counter_image`, `name`, `nation`, `counters`, `type`, `bpv`, `rf_notes`, `note`, `note_refs`, `exceptions`. Drop `hlink`/`directory` from records; preserve in sidecar.
- **RF:** `rf: { from: number, to: number | null } | null` plus `rf_notes`. No inferred dates; curate scrape artifacts (`1.4.1-5`) against the PDF.
- **Dates:** `dates: { start: DatePoint | null, end: DatePoint | null }`; drop `raw`, `nonstandard`, `issue`. Corrected typos remain the curated values.
- **Target size:** unify `size`/`target_size` as `target_size: number | null`; drop `raw`/`nonstandard`; allow out-of-range values (Goliath `3`); derive name/warnings in frontend.
- **Armor:** compact rule-shaped object:
  ```json
  {
    "front": { "hull": 8, "turret": -1 },
    "side":  { "hull": 3, "turret": 1 },
    "rear":  { "turret": 0 },
    "partial": "u"
  }
  ```
  `turret`: `-1` inferior, `0` same, `1` superior (JSON integers). Rear hull derives from side hull. `partial` is `"u"` | `"uT"` | omitted. Unarmored is `{ "unarmored": true }`. An unsupported escape hatch exists only if a record cannot be curated. Drop `status`, per-cell flags, `adjustments`, `issues`, `warnings`.
  - Curate FT-17C/75BS/AMR 33/AMR 35/AMR 35(L) as `1/0` with `+FSR`/`+SR`; Nimbus unarmored; Marmon-Herr typo fixed; Moebelwagen simplified to armored `front: 6, side: 3` with no turret offsets and its Moving/Firing exception kept in prose.
- **Weapon:** keep `display`, `caliber_mm`, `barrel: null | "short" | "long" | "extra_long"`, `kind`, `no_ap`, `no_he`, `ft`, `ft_two_hex`, `optional`, `gun_type: "t" | "st" | "rst" | "1mt" | "nt"`, `mount`, `requires_bu`. Fix GT split (`T-NT`, `1MT-NT`) per main/secondary weapon. Drop `usable`, `unusable_reason`, `stabilized`, `superscripts`, `unknown_tokens`.
- **Features:** sparse object (omit false/null/empty); remove duplicate `low_ammo`/`has_ife`/`portage_points`; split `portage_capacity` (vehicle passenger PP) vs `portage_cost` (ordnance PP); replace `rule_tokens`/`unknown_tokens` with explicit structured data/exceptions (including the two AP TK overrides: Cannone-aa da 75/39 = 16, Year-38 Type Field Gun (Improved) = 12; M-35 `R2` moves to `breakdown.r`); `gyrostabilizer: true` sparse capability extracted from Note G refs (`H.6.0.7`, `H.8.0.7`, `H.14.0.7`) and prose mentions.
- **Machine guns:** sparse `bmg`/`cmg`/`aamg` objects:
  ```json
  { "fp": "2", "optional": true, "rear_fp": 2, "rear_optional": true, "markers": ["2"] }
  ```
  `fp` remains a string for `2x2`, `4x2`, `6x2`, `4 or 6`, `2 or AAMG`, `2 or CMG`, `Opt 2 or 4` (with `Opt` moved to `optional`); `rear_fp`/`rear_optional` represent `R#`/`OptR#`; rear-only `_R#`/bare `R#` omit `fp`; `markers` preserve numeric/dagger footnote markers. Drop `display`, `value`, `superscripts`, `unknown_tokens`; fix the 78 broken `Opt*` optional flags and the display concatenation bug.
- **Smoke dispensers / towing:** `{ usage|value: number, from: DatePoint | null, to: DatePoint | null }`; `to: null` = open-ended; superscript `4` = closed to 1944 (end month 12), `4+` = from 1944 onward. Drop `raw`, `onward`, `unknown_tokens`; fix towing `10<sup>4+</sup>` to value 10 from 1944.
- **Movement:** `{ mp, ground_pressure: "low" | "normal" | "high", red_mp, as_truck, amphibious_mp }`.
- **Crew:** `{ survival, brew_up, passenger_only_cs }` (lower-case `cs#` means crew survival applies to passengers/riders only).
- **Breakdown:** `{ b, x, r, low_ammo?, for_flamethrower? }`; `x` is X#; `r` is repair number (M-35 `R2`).
- **IFE:** `ife: number | null` on base (remove `features.has_ife`).
- **Notes/exceptions:** `exceptions: [{ subjects: [...], text }]` (subjects include `to_kill`, `range`, `general`, etc.); `note_refs: { rule, letter, superscripts, dagger, struck }` (drop `link`; keep `dagger`; keep name `struck`, semantically negated/line-through note reference).
- **TH colour:** optional `th_color: "black" | "red" | "red_before_1944"` override only on records that need it (for example AM Dodge `(a)` black, Marmon-Herr IIv/III MFF red, note A vehicles red pre-1944); defaults derive from nationality/kind/weapon/dates; runtime Area/captured/non-qualified/MG/ATR rules stay in the To Hit engine. Scan notes/exceptions for colour keywords and send ambiguous hits to review/report.
- **Sidecar report:** local report keyed by kind/id containing dropped raw/source values (`special_raw`, raw armor/TA, dates/size/smoke/towing, MG raw strings, `hlink`/`directory`), issues/warnings, normalization-bug fixes, and curation notes; documented for LLMs.
- **Curations still pending:** four odd ordnance `target_size` values (`+`, `1+`, `10`) curated from PDF; Moebelwagen as above; any remaining anomalies brought to the user rather than guessed.
- Preserve backup files untouched; local normalizer rerun and re-import must still yield 547 vehicles and 248 ordnance.

### Structured To Hit table data

- Keep To Hit tab/engine and Kill Matrix integration.
- Keep YAML table sources/compiler/generic Table surface for generic tables (`ambush.yaml`, `ift.yaml`); drop `to-hit.yaml` and its imported `GameDatum` table because the To Hit table becomes system-tool code.
- Add a tracked TypeScript To Hit module under `frontend/src/data/asl/`, imported directly by the To Hit engine like other immutable ASL tool tables, with explicit structured values: range bounds for C3/C4 columns, typed C4 row values/triggers, and typed C5/C6 entry values/case semantics (gun-type values, terrain second tier, Case C/C1/C2 increments, Motion Fire stabilized/special-dice behavior, point-blank one/two-hex values, target-size bounds, case metadata, rule citations, etc.).
- Remove display-string parsing and the hardcoded fallback rule-ref map from the To Hit engine; engine values and rule citations come from the static TS data module. Tank Tool To Hit/Kill Matrix no longer require a `to-hit` GameDatum table.
- Keep the existing table compiler validation and generic Table rendering behaviour unchanged for the remaining generic tables.
- Add an exception guard: when a unit's structured exceptions/TH-colour/gyrostabilizer data carries a relevant unmodeled exception for the current calculation, warn/refuse rather than silently computing. Keep a validation report measuring usable-Gun units with no unmodeled applicable exception (target >95%).
- The Tank Tool To Hit/Kill Matrix UI and supported calculations remain intact for players.

### Frontend integration and docs

- Update normalized types/parser, fixtures, Reference detail rendering (armor, weapons, sparse features, MG, usage dates, movement/crew/breakdown, notes/exceptions), To Hit profile/colour/gyrostabilizer handling, To Kill overrides, Kill Matrix, and tests.
- Update schema reference, table-data reference, tank-tool reference, and sidecar LLM contract docs.
- No runtime data migrations for production; local authoring data is regenerated and re-imported.

## Testing Decisions

- Tests assert external behaviour and data contracts, not implementation details.
- Use two existing seams:
  1. **Data contract seam:** normalized unit records + sidecar report validated over all 547 vehicles and 248 ordnance records, plus the existing `import:game` test seam to verify counts/import; generic Table sources (ambush/ift) compiled through the existing table compiler seam and fixture; To Hit table/engine data imported from its tracked TS module (no `to-hit` YAML).
  2. **Frontend behaviour seam:** existing parser + engine/component test suites for ASL units, Tank Tool Reference, To Hit, Kill Matrix, and To Kill.
- Data validation must verify canonical schema shape, absence of forbidden fields, lossless preservation of source facts in typed fields/sidecar, fixed towing/MG/GT/armor/date/target-size values, graph of TH colour/gyrostabilizer overrides, and 547/248 counts.
- To Hit tests must cover structured range bands/values, absence of prose parsing/fallback refs, unchanged reference table rendering, exception warnings/refusal, TH colour override/derivation, gyrostabilizer gating, and Kill Matrix consistency.
- Frontend tests must cover Reference rendering for compact armor, sparse features, MG, usage dates, movement/crew/breakdown, notes/exceptions, struck refs, and preservation of existing accessibility/responsive behaviour.
- Full frontend `test:unit`, type-check, lint, and backend full test suite must pass; local data re-import must be verified.

## Out of Scope

- Implementing every ASL vehicle/ordnance exception or unit-specific mode (for example Moebelwagen Moving/Firing mode); long-tail prose stays in exceptions and triggers warnings where relevant.
- New To Kill rules, Critical Hits, or other previously deferred game calculations.
- To Hit edge rules not already modeled (LATW own tables/backblast, aerial/ocean/bypass, etc.).
- Changing generic table UI/rendering, IFT, or other table schemas beyond what structured To Hit data needs.
- Changing ammo schema beyond consuming existing data; re-extracting rule images/counter images; editing PDFs.
- Production data migration or persistence; game data remains local/regenerated.

## Further Notes

- All prior grilling decisions (Q1–Q24) are settled; no user interview is needed during implementation. Bring data anomalies to the user only if they cannot be resolved from the PDF/counters.
- The sidecar report is especially for LLM maintainers: it must explain dropped source fields, curation, and any remaining unmodeled exceptions.
- The former scratch note `.scratch/tank-tool-data-cleanup.md` was superseded by this spec and removed.
