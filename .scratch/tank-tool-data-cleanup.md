# Tank Tool data cleanup — drop list for review

Status: draft for review (not implemented)
Date: 2026-12-27
Scope: `backend/data/asl/asl_vehicles.json` (547 records) and `backend/data/asl/asl_ordnance.json` (248 records), plus the parser/types/engines that consume them.

## Principle

Keep **all** non-redundant source and parsed data, even fields the current UI does not display. Drop only data that can be reconstructed from the normalized fields (or is a strict duplicate/derived copy).

## Confirmed decisions

- `schema_version` is not needed: drop it (development schema changes freely; no validation/version gating exists).
- Multi-applicable Chapter H notes stay in Rules proper with their existing synthetic numbering; no change.
- `†` is removed from display/data strings; exception prose becomes structured field-targeted `exceptions`; multi-applicable note markup becomes structured `note_refs` (preserving order, rule id, letter, and superscript markers).
- Back-side unit counters remain expected companions; Tank Tool detail will show front and back side by side.
- UI redesign: counter thumbnails in Reference list (lazy-loaded, fallback to coloured nationality codes if needed); structured armor grid, ammo chips/rows, fixed usage-date display; identity metadata (Counters, Dates, BPV, RF, RF notes) moves below Movement and is collapsed by default.

## Fields to drop

### Top-level (vehicles + ordnance)

| Field | Applies to | Why drop |
| --- | --- | --- |
| `schema_version` | both | Unused metadata; no version validation anywhere. |
| `special_text` | both | Derived copy: vehicles duplicate stripped ammo markup; ordnance is `stripHtml(special_raw)`. Keep ordnance `special_raw` as source. |
| `notes` (raw markup) | both | Replace with structured `note_refs` (see below); `†` glyphs removed. |
| `dagger` (raw prose) | both | Replace with structured `exceptions` (see below); `†` glyphs removed. |

### Weapon fields (main and secondary)

| Field | Why drop |
| --- | --- |
| `weapon.raw` | Duplicate of `display` + flags; overline/underline meaning already in `no_ap`/`no_he`. |
| `secondary_weapon.raw` | Same weapon shape; same reason. |
| `machine_guns.bmg.raw`, `machine_guns.cmg.raw`, `machine_guns.aamg.raw` | Duplicate of `display`/`value`/`superscripts`/flags; raw only adds HTML markup. |

### Ammunition fields

| Field | Why drop |
| --- | --- |
| `ammo[].raw` | Source markup reconstructed by normalized schedules (`number`, dates, theater, unknown tokens). |
| `ammo[].display` | Display string derived from normalized schedules; UI will render structured schedules. |
| `ammo[].sources` | Source-column provenance (`am`/`s`/`special`); normalized entry is canonical. |
| `ammo[].availability` | Derived min/max across depletion schedules. |
| `ammo[].depletion[].raw` | Duplicate of schedule number/dates/unknown tokens. |
| `ammo[].depletion[].date_token` | Source superscript token already encoded into `start`/`end`/`onward`/`theater`. |
| `ammo[].footnote_markers` | `†` marker capture; daggers are removed and exceptions are structured separately. |

### Armor fields (vehicles only)

| Field | Why drop |
| --- | --- |
| `armor.front_hull`, `armor.front_turret`, `armor.side_hull`, `armor.side_turret`, `armor.rear_hull`, `armor.rear_turret` | Duplicates of `armor.cells.*.*.af`. |
| `armor.supported`, `armor.unarmored`, `armor.partial_unarmored`, `armor.partial_turret_unarmored`, `armor.partial_kind` | Derived from `armor.status` + `armor.cells`. |
| `armor.unarmored_aspects` | Derived from `armor.cells` flags. |
| `armor.raw` on supported standard records | Reconstructible from `armor.cells` + `armor.adjustments`; keep `armor.raw` only when `status === "unsupported"` or `issues`/`warnings` are non-empty (preserves evidence for bad records). |

### Size / target size fields

| Field | Applies to | Why drop |
| --- | --- | --- |
| `size.name` | vehicles | Derived from `size.value` category mapping. Keep `value`, `raw`, `nonstandard`. |
| `target_size.name` | ordnance | Derived from `target_size.value` category mapping. Keep `value`, `raw`, `nonstandard`. |

## Fields to replace (not discard content)

- `notes` → `note_refs`: ordered list preserving each multi-applicable note reference (rule id/number and letter, superscripts such as `F`/`T`, and any dagger association). Strip `†` glyphs.
- `dagger` → `exceptions`: list of `{ fields: [...], text }` entries. `text` preserves the original exception prose; `fields` names affected detail fields/sections (or `general`). Map predictable cases first and bring ambiguous cases to review.

## Keep (including currently unused)

All other fields are kept, notably:

- Top-level: `id`, `kind`, `nation`, `name`, `slug`, `counter_image`, `type`, `counters`, `dates` (including `raw`, `nonstandard`, `issue`), `bpv`, `rf`, `rf_notes`, `note`, `directory`, `hlink`, `weight`, `radioless`, `open_topped`, `x`, `ife`, `rof`, `portage_points`, `special_raw` (ordnance), `features` (all flags/tokens), `crew` (all fields), `movement` (all fields including `red`/`truck`/`amphibious`), `breakdown` (including `flame`), `smoke_dispensers` (all, including raw source for bug verification), `towing_number`, `weapon`/`secondary_weapon` (all fields except `raw`), `machine_guns` (all fields except `raw`, keeping `value`/`display`/`optional`/`rear`/`superscripts`/`unknown_tokens`), `ammo` (normalized type/theater/schedules/unknown tokens), `armor` (`status`, `cells` with both `unarmored` and `partial_unarmored`, `adjustments`, `issues`, `warnings`, conditional `raw`), `size`/`target_size` (`value`, `raw`, `nonstandard`), ordnance `range`, `manhandling`.
- Ignored `.pre-normalization.json` backups stay untouched for now.

## Follow-up code changes when this is applied

- Update `backend/data/asl/scripts/normalize_asl_units.py` to emit the reduced schema (`note_refs`, `exceptions`, no `schema_version`, etc.).
- Update `frontend/src/types/asl.ts` and `frontend/src/lib/asl/units.ts` for removed/replaced fields.
- Update To Hit/To Kill engines to stop reading `special_text`; use structured fields / minimal exception tokens.
- Remove `†` handling and render structured notes/exceptions; fix close-defense usage parsing (`7<sup>4</sup>` → usage `7` from 1944, not `74`).
- Re-import ASL game data after conversion.

## Review notes

- `ammo[].sources` is the one provenance field being dropped after Q9 approval; call it out tomorrow if you want it kept.
- `armor.raw` is proposed as conditional (kept only for unsupported/flagged records); happy to keep it everywhere if you want zero reconstruction ambiguity.
- `machine_guns.*.raw` is proposed for dropping by the same rule as `weapon.raw`.
