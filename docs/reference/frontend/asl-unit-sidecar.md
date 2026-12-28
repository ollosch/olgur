# ASL Unit Sidecar Report Contract

> **LLM REFERENCE — terse by design.** `backend/data/asl/unit_schema_report.json` is the local, gitignored sidecar for normalized ASL unit records. It is written by `backend/data/asl/scripts/normalize_asl_units.py` alongside `asl_vehicles.json` and `asl_ordnance.json`, and is keyed so maintainers/LLMs can answer: "what raw value was dropped?", "what was fixed mechanically?", "what was curated from the PDF?", and "which TH-colour/gyro/To Hit decisions were reviewed?". Runtime data lives only in the normalized JSON/`GameDatum.content`; this report is never imported into the app. See [asl-unit-schema.md](asl-unit-schema.md) for the canonical runtime schema.

## Top-Level Shape

```json
{
  "_meta": {
    "version": 2,
    "generated_by": "backend/data/asl/scripts/normalize_asl_units.py",
    "description": "...",
    "source_corrections": [ { "kind": "vehicle", "id": "2054", "field": "dates", "raw": "3/44-35", "value": "3/44-45", "note": "..." } ],
    "record_contract": { "...": "description of each per-record section" },
    "to_hit_exception_curation": {
      "description": "...",
      "new_subjects": { "secondary_weapon": "...", "towing": "...", "other": "..." },
      "feature_completions": [ { "kind": "ordnance", "id": "9006", "field": "features.air_bursts_na", "value": true, "note": "..." } ],
      "curated_entries": [ { "kind": "vehicle", "id": "2083", "exception_index": 0, "from": ["movement"], "to": ["other"], "reason": "..." } ]
    }
  },
  "vehicle": { "<id>": { ...record entry... } },
  "ordnance": { "<id>": { ...record entry... } }
}
```

- `_meta.source_corrections`: manual source corrections applied to in-memory copies by the normalizer, each with `kind`, `id`, `field`, original `raw` value(s), corrected `value`(s), and `note` (currently 30 entries: dates, RF artifacts, armor/portage curations, target-size typo fixes, lowercase GP/TA, B1-bis secondary armament, M-35 `R2`/`X6`). Raw backup files remain untouched.
- `_meta.record_contract`: short description of every per-record key (provenance, source_raw, dropped, diagnostics, normalization_fixes, curation_notes, th_color_review, gyrostabilizer_review, to_hit_exception_curation).
- `_meta.to_hit_exception_curation`: describes ticket-05 exception-subject refinement and lists every changed exception index with old/new subjects/reason; also records the DBT `features.air_bursts_na` completion.
- `vehicle` / `ordnance`: one entry per normalized record keyed by id string (547 vehicles + 248 ordnance, matching runtime counts).

## Per-Record Entry

Every entry has these base sections:
- `provenance`: `{ "hlink": string | null, "directory": string | null }` — dropped Chapter H listing provenance (`directory` null for ordnance). Never present on runtime records.
- `source_raw`: original raw backup authoring values before any source correction or normalization (corrected values are recorded in `normalization_fixes`/`curation_notes` and `_meta.source_corrections`): `dates`, `rf`, `rf_notes`, `target_size: { field, raw }` (`size` for vehicles, `tsize` for ordnance), `weapon` (vehicle `ma`/`ma_mount`/`ma_no-AP`/`ma_no-HE`/`ma_ft`/`ma_ft_2hex`/`sa`/`sa_mount`/`sa_no-AP`/`sa_no-HE`/`sa_ft`/`sa_ft_2hex`/`gt`; ordnance `csize`/`special`), plus vehicle `armor: { af, ta }`, `portage: { field: "ppt", raw }`, `machine_guns: { bmg, cmg, aamg }`, `smoke_dispensers: { sd, sm, sp, sn }`, `towing: { field: "t", raw }`, `movement: { mp, gp, mp_red, mp_truck, mp_amphib }`, `crew: { cs, cs_brewup, cs_passenger }`, `breakdown: { b, x, b_low_ammo, b_ft }`, `ife`; ordnance `breakdown: { b }`, `ife: { field: "special", raw }`.
- `dropped`: legacy normalized/raw representations removed from runtime records: `rf`, legacy `dates` (`{ raw, start, end, nonstandard, issue }`), legacy `target_size` (`{ raw, value, nonstandard }`), legacy `armor` (`{ raw, status, cells, adjustments, issues, warnings }`), `weapon`/`secondary_weapon` (`{ usable, unusable_reason, stabilized, superscripts, unknown_tokens }`), ordnance `special_raw`, `feature_rule_tokens`, `feature_unknown_tokens`, etc. Use this to recover any old display/raw form or parse diagnostic context.
- `diagnostics`: `{ "issues": [...], "warnings": [...] }` from legacy parsers and normalization (e.g. old armor-unsupported issues, unrecognized MG/usage/GP tokens). Items carry `field` plus `message` (and sometimes `code`). These are historical diagnostics: normalized records no longer store issues/warnings.
- `normalization_fixes`: array of `{ field, before, after, note }` mechanical/source fixes (GT splits, armor offset normalization, MG `Opt*`/display/rear/marker fixes, usage/towing closed-year vs `+` fixes, IFE/breakdown moves, `features.ap_tk` extraction, ground-pressure case, RF semicolon). Use to see exactly what changed relative to `source_raw`/legacy shapes.
- `curation_notes`: array of strings for manual PDF/counter curations and derived override decisions (e.g. `th_color` override, Moebelwagen/Nimbus/FT-17/AMR armor, Chinese target sizes, M-35 R2/X6, `features.ap_tk`).

Optional machine-readable review sections:
- `th_color_review` (present when an override or colour-keyword scan hit exists): `{ "override": "black" | "red" | "red_before_1944" | null, "evidence"?: string[], "note_ref_scan"?: [{ rule, letter, disposition, evidence }], "text_scan"?: [{ source, keyword, excerpt, disposition }] }`. Current local data has 86 vehicle + 29 ordnance review entries; 47 vehicle overrides (7 black, 11 red, 29 `red_before_1944`), 0 ordnance overrides.
- `gyrostabilizer_review` (present when Note G ref or prose mention found): `{ "feature": "gyrostabilizer" | null, "value": boolean, "note_g_refs": string[], "prose_mention": boolean, "evidence": string[] }`. Note G refs recognized: `H.6.0.7#G`, `H.8.0.7#G`, `H.14.0.7#G`; positive prose without a negative mention also sets `features.gyrostabilizer: true`. Current local data: 37 vehicle review entries (35 true), 0 ordnance.
- `to_hit_exception_curation`: array of `{ exception_index, from_subjects, to_subjects, reason }` — the per-record record of refined exception subjects (current local data: 80 vehicle + 21 ordnance records). Mirrors `_meta.to_hit_exception_curation.curated_entries`.

## Inspecting Raw Values, Curations, And Remaining Unmodeled Rules

- Inspect one record: `python3 -c "import json; r=json.load(open('backend/data/asl/unit_schema_report.json')); print(json.dumps(r['vehicle']['4007'], indent=2))"`.
- Inspect all source corrections: `r['_meta']['source_corrections']`; inspect all curation notes via the `curation_notes` arrays; inspect all To Hit subject curations via `_meta.to_hit_exception_curation.curated_entries`.
- To compare runtime vs raw for any field: read `source_raw` + `dropped` + `normalization_fixes` on that record and the normalized record in `asl_vehicles.json`/`asl_ordnance.json`. Runtime records intentionally omit all sidecar-only sections.
- To Hit exception guard coverage is a separate local report: `backend/data/asl/to_hit_validation_report.json` (generated by `bun backend/data/asl/scripts/build_to_hit_validation_report.ts`). It lists every usable-Gun unit in `units`, plus `flaggedUnits` (applicable unmodeled exception → runtime refuses To Hit/To Kill results) and `conditionalUnits` (unmodeled rule only when movement/firing-status conditions are active). Current local summary: `usableGunUnits: 618`, `unitsWithNoUnmodeledApplicableException: 591` (`coverage: 0.95631`, `coveragePercent: 95.63`, target `> 95%`, `meetsTarget: true`), `unitsWithUnmodeledApplicableException: 27`, `conditionalReviewUnits: 5`, exception counts `{ notApplicable: 233, modeled: 34, unmodeled: 27 }`. `_meta.methodology` documents the baseline context (Vehicle target, normal firing status, preferred ammo, range 7), usable-Gun rule, relevance subjects, and regeneration command.
- `flaggedUnits` are expected long-tail unmodeled rules (e.g. VCA firing restrictions like Archer/Laffly, ammo-vehicle dependency, limbered-fire barrel rules, mortar special HE/SMOKE rules, M12/Deacon armor+weapon crew/arc notes, Nimbus multi-rule exception, T-13 turret-as-unarmored target rule, multiple-hit/Multiple TK DR notes). `conditionalUnits` currently are Moebelwagen, FlaKPz IV, Morris C9/B, Camion de 13.2 CAJ, Camion de 20 CA (movement-mode/firing-status rules). When a runtime calculation hits any relevant unmodeled exception, `calculateTankToHit` returns an unavailable result with `unmodeledExceptions` and warnings instead of a silent number.
- Known AP TK# overrides live in runtime `features.ap_tk` with source tokens in `source_raw.weapon.special`/`dropped.feature_rule_tokens` and notes in `curation_notes`. Exception-subject refinement is applied by the normalizer itself (imports `CURATIONS`/`FEATURE_ADDITIONS` from `curate_to_hit_exceptions.py`), so re-running the normalizer preserves and re-records the To Hit curations; `curate_to_hit_exceptions.py` can also be run directly to patch already-normalized JSON + sidecar.
- Source-correction workflow: never edit the raw local source backups (`backend/data/asl/backups/asl_vehicles.json`/`asl_ordnance.json`). Add the correction to `SOURCE_CORRECTIONS` in `normalize_asl_units.py` (applied to in-memory copies; `_meta.source_corrections` and per-record `normalization_fixes`/`curation_notes` record raw → corrected), rerun the normalizer, verify counts/sidecar (547/248), re-run the To Hit validation report, then `import:game data/asl --fresh --no-interaction`. Backups keep the pre-normalization originals so `source_raw` remains lossless.

## Commands

- Normalize local source: `python3 backend/data/asl/scripts/normalize_asl_units.py` → writes `asl_vehicles.json` (547), `asl_ordnance.json` (248), `unit_schema_report.json`, slug collision log.
- Validation report: `bun backend/data/asl/scripts/build_to_hit_validation_report.ts` → writes `to_hit_validation_report.json`.
- Optional one-off curation patch: `python3 backend/data/asl/scripts/curate_to_hit_exceptions.py`.
- Compile generic tables: `docker exec olgur-workspace-1 php artisan tables:compile` (2 tables: `ambush`, `ift`; no `to-hit` YAML table).
- Re-import: `docker exec olgur-workspace-1 php artisan import:game data/asl --fresh --no-interaction` (547 vehicles, 248 ordnance, 2 tables).
