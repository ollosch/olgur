# ASL Unit Data Schema (Normalized)

> **LLM REFERENCE — terse by design.** The authoring JSON is local and gitignored (`backend/data/asl/asl_vehicles.json`, `asl_ordnance.json`); converted records are not committed. The frontend reads normalized fields directly from `GameDatum.content` through `frontend/src/lib/asl/units.ts`; no HTML-span, ammo/date, gun-type, `ta`, or armor parsing happens in the frontend.

## Envelope

Every vehicle/ordnance content record carries `kind: "vehicle" | "ordnance"`, `id`, `nation`, `counters`, `name`, `slug`, `counter_image`, `type`, `bpv`, `rf`, `rf_notes`, `dates`, `note`, `note_refs`, `exceptions`, `weapon`, `ammo`, `features`, `hlink`, and (vehicles) `directory`. There is no `schema_version` and no raw `notes`/`dagger`/`special_text`; listing dagger glyphs (`†`/`‡`/`&dagger`) are stripped from all data strings.

Common normalized pieces:
- `dates`: `{ raw, start, end, nonstandard, issue }`; `start`/`end` are `{ year, month: number | null }`. Two-digit years map to 19xx. Empty dates are `start: null, end: null`; unparseable or end-before-start dates set `nonstandard: true` and `issue`.
- `note`: unit-specific note prose (safe `RuleContent` markup, e.g. `{{A:…}}`/`{{L:…}}`/`<br>`/`<b>`/`<i>`), or `null` when absent.
- `note_refs`: ordered list of multi-applicable note references parsed from the source listing's Notes column. Each entry is `{ rule: string | null, letter: string | null, link: string | null, superscripts: string[], dagger: boolean, struck: boolean }`. `link` is the canonical safe rule-link markup (`{{L:H.2.0.14#N}}`) or `null` for a malformed bare-letter source entry; `rule`/`letter` preserve the rule id/number and note letter; `superscripts` preserves source superscripts such as `F`, `T`, `FT` or exception footnote digits; `dagger` records that the source attached a listing dagger to that reference without keeping the glyph; `struck` records a source line-through or overlay artifact.
- `exceptions`: list of `{ fields: string[], text: string }` entries from the source unit-specific dagger prose, split at dagger-separated paragraphs. `text` preserves the original prose and safe rule/acronym markup with dagger glyphs/entities removed. `fields` names the affected Reference field/section using the allowlist `armor`, `ammo`, `to_kill`, `rf`, `size`, `smoke_dispensers`, `dates`, `movement`, `range`, `features`, `weapon`, or `general` when the prose is ambiguous or multi-topic. Predictable cases are classified automatically; ambiguous targets are never guessed.
- `weapon`: `{ display, caliber_mm, barrel: "none"|"short"|"long"|"extra_long", kind: "gun"|"mg"|"atr"|"dc"|"other", no_ap, no_he, ft, ft_two_hex, mount, gun_type: "t"|"st"|"nt", stabilized, requires_buttoned_up, usable, unusable_reason, optional, superscripts, unknown_tokens }`. `display` is the plain base value (no `raw` duplicate). Overline HTML on `csize` becomes `no_ap`; underline becomes `no_he` (C.2.2.1). `mount` is `turret | bow | rear | side | non_turreted | null`. Vehicle `gt` codes normalize to T/ST/NT (`RST`/`1MT` are ST with `requires_buttoned_up: true`); ordnance `special` leading `T`/`ST`/`NT` sets turret type. `stabilized` is currently always `false` because the local authoring records do not carry an explicit gyrostabilizer field.
- `features` (structured known flags): boolean flags `qsu`, `rfnm`, `no_if`, `nm`, `h_d`, `no_gunshield`, `acq_na`, `low_ammo`, `crewed`, `apcr_only`, `uses_apcr_tk_table`, `towing_na`, `towing_risk`, `air_bursts_na`, `oba`, `no_oba`, `has_ife`, `towed`; nullable values `ife_breakdown`, `multiple_tk_dr`, `portage_points`, `portage_points_dismounted`, `limbered_fire` (bracket content for `LF [...]`), `towed_from` (parsed date from `Towed<sup>...</sup>`); arrays `rule_tokens` (e.g. `"12" AP TK#`) and `unknown_tokens`. Any special token not recognized is preserved in `unknown_tokens` with raw `special_raw` still intact (ordnance).

## Slug And Counter Image

- `slug`: explicit normalized identifier derived from `(nation, name)` by `backend/data/asl/scripts/normalize_asl_units.py`. The nationality prefix and name are each Unicode NFKD-normalized with combining marks removed, lowercased, whitespace runs replaced with `_`, and punctuation/non-alphanumeric characters other than `_` stripped; they are joined with `_` (an empty base falls back to `<kind>_<id>`). Examples: U.S. `M18 GMC` → `us_m18_gmc`; German `PzKpfw III(Fl)` → `german_pzkpfw_iiifl`. Same-base collisions within vehicles or within ordnance get deterministic `_2`, `_3`, ... suffixes in source order and are logged in `backend/data/asl/logs/slug_collisions.log`.
- `counter_image`: nullable front counter image filename (`{slug}.png`) under `images/asl/core/units/`; omitted/null when no counter was extracted. It is a filename only, not a path or URL. The back-side `{slug}_back.png` is a local asset convention and is not stored in normalized or Game data. Existing Game data slugs (`vehicle-<id>` / `ordnance-<id>`) are unchanged and separate from the normalized `slug`; the frontend parser maps `counter_image` to `counterImage` and falls back to `datum.slug` if normalized `slug` is absent/empty.

### Vehicle-specific fields

`weight`, `radioless`, `open_topped`, `size` (`{ raw, value, nonstandard }`), `armor`, `secondary_weapon` (same weapon shape or `null`), `machine_guns` (`bmg`/`cmg`/`aamg` factors with `display`, `value`, `optional`, `rear`, `superscripts`, `unknown_tokens`, or `null`), `smoke_dispensers` (`discharger`/`mortar`/`pots`/`close_defense` usage-number objects or `null`), `movement` (`mp`, `gp: "L"|"H"|null`, `red`, `truck`, `amphibious`), `crew` (`survival`, `brew_up`, `passenger`), `breakdown` (`number`, `low_ammo`, `flame`), `x`, `ife`, `rof`, `towing_number`, `portage_points`, `directory`, `hlink`.

Absent optional hardware (`breakdown.number`, `x`, `ife`, `rof`, `secondary_weapon`, `ammo`, `note`, `note_refs`, `exceptions`, `portage_points`, `towing_number`) is `null`/empty and hidden in Reference detail groups. Meaningful zero values (`af: 0`, `size: 0`, derived size name `"Average"`) remain explicit.

### Ordnance-specific fields

`special_raw` (original markup without dagger glyphs), `rof`, `breakdown`, `range`, `manhandling`, `target_size` (same target-size shape). `special` ammo entries are split into `ammo` and `features`; raw markup remains in `special_raw` (there is no derived `special_text`; To Kill matching reads structured features/exceptions/notes).

## Target Size

Vehicle/ordnance `size` / `target_size` stores canonical `{ raw, value, nonstandard }`; `name` is derived in the frontend from `value`:

| Value | Name |
| --- | --- |
| `-2` | Very Small |
| `-1` | Small |
| `0` | Average |
| `+1` | Large |
| `+2` | Very Large |

Out-of-range/nonstandard values (for example Goliath `size: "3"`) keep `value` and `raw`, derive `name: null`, and set `nonstandard: true` rather than being hidden or silently remapped.

## Armor

Vehicle `armor` is one representation:
- `raw: { af, ta }` is kept **only** when `status === "unsupported"` or `issues`/`warnings` are non-empty (source evidence for bad/flagged records); it is omitted for standard supported records.
- `status: "armored" | "unarmored" | "partial" | "unsupported"`.
- Six explicit cells `cells.front|side|rear.hull|turret = { af: number|null, unarmored, partial_unarmored }`.
- `adjustments`: parsed `ta` tokens `{ raw, sign, facings }`.
- `issues`: `{ code: "armor-missing"|"armor-unsupported", message }[]`; `warnings: string[]` (e.g. lowercase `ta` normalization, ignored `ta` on unarmored/partial rear turret).

Derived values (`supported`, flat `frontHull`/`frontTurret`/etc., `unarmored`, `partialUnarmored`, `partialTurretUnarmored`, `partialKind`, `unarmoredAspects`) are computed in the frontend from `status`/`cells`/`issues`/`warnings`; they are not stored in normalized JSON.

Rules (D.1.2.2, D.1.6.3–.4, C.3.9):
- `X/Y`: upper `X` is front hull; lower `Y` is side/rear hull. Without `ta` box/circle markings, turret AF equals hull AF; `ta` modifiers change turret AFs using `AF_SEQUENCE = [0,1,2,3,4,6,8,11,14,18,26]` (superior `+` = next higher, inferior `-` = next lower) per named facing (`F` front, `S` side, `R` rear).
- `u` = fully unarmored; all six cells unarmored.
- `/u` = partially armored (only front and side Target Facings armored); rear hull and rear turret are unarmored.
- `/uT` = partially armored with only the rear turret/upper-superstructure aspect unarmored; rear hull stays armored.
- Missing `af` (`""`) records are `unsupported` with `armor-missing`; odd records (`6T/3T` + `✱`, unknown `ta` facings, non-sequence AF values) are `unsupported` with explicit issues, never guessed.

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
Removed duplicates/derived copies: `ammo[].raw`, `ammo[].display`, `ammo[].sources`, derived `ammo[].availability`, `ammo[].depletion[].raw`, `ammo[].depletion[].date_token`, `ammo[].footnote_markers`. Display text and overall availability dates are derived in the frontend from the schedules.

Ammo symbols (Chapter H listing keys, C.8): `A` = APCR, `AP` = AP limited stowage, `D` = APDS, `H` = HEAT, `HE` = HE limited stowage (non-depletable HE has no number), `s` = SMOKE, `WP` = white phosphorus, `IR` = illuminating round, `C` = Canister. The number after the symbol is the Depletion Number (C.8.9); multiple slash-separated numbers are year-dependent schedules (C.8.91). Each schedule carries its own start/end date. End dates are explicit: a schedule ends immediately before the next schedule's start, or at the end of its start year when no later schedule exists; a trailing `+` leaves `end: null` (open-ended). `theater` is set when the theater marker applies to the whole ammo type; per-schedule theater is also retained.

Superscript tokens documented from authoritative Chapter H notes in `backend/data/asl/PDF/eASLRB.pdf`:
- Bare year digit `1..5` = `1941..1945` (e.g. `A4<sup>1</sup>` = APCR 4 in 1941; `4+` = 1944 onward).
- Leading month letter + year digit: `A` = August (`A2+` = August 1942 onward, H.6.0.3/H.7.0.3; `A4` August 1944 H.6.0.1), `F` = February (`F3+` February 1943 onward, H.8.0.25; `F3` February 1943), `S` = September (`S2+` September 1942 onward, H.10.0.8/H.11.0.8; `S4` September 1944, British Ordnance Note 8). `J` appears for June 1944 (`J4+`, `J4E`; H.8.0.10, H.7 gun note) and for `J3+` on Carrier C where the note says July 1943; the raw token is preserved and the ambiguity is noted, with `J` mapped to June in structured dates.
- `E` = ETO-only / theater restriction (US APCR not available in Italy/PTO per H.6.0.1; British APDS ETO-only per British Ordnance Note 6); `P` = PTO-only (105mm canister `C7<sup>P</sup>`, H.6.0.3/H.7.0.3). Combined tokens: `4+P`, `J4E`, `J4+E`, `A<sup>E</sup>5...`.
- Listing daggers are removed from data; exception prose lives in structured `exceptions`.
- Unknown/unparsed tokens are never guessed or dropped: e.g. `AP9<sup>75</sup>` keeps `75`, `H6[9]` keeps `[9]`, `WP6<sup>B</sup>` keeps `B`, `IR2+` keeps `+`, and `R2` in special features is preserved in `features.unknown_tokens`. The source `special_raw` remains for ordnance.

Vehicle `am` supplies general ammo; vehicle `s` is parsed as smoke/WP/etc after prefixing bare numeric expressions as `s#`. Identical entries across fields are deduplicated by normalized content; anomalous differing entries (e.g. LVT(A)4 `am: H8` vs `s: H98`) are both retained rather than silently dropped.

Smoke-dispenser usage numbers parse the leading usage digits before any date superscript: `7<sup>4</sup>` is usage `7` with availability start 1944 onward (not usage `74`). The same fix applies to `5<sup>4+</sup>` etc.

## Conversion, Backups, And Re-Import

- Local gitignored backups before in-place conversion remain untouched: `backend/data/asl/backups/asl_vehicles.pre-normalization.json` and `asl_ordnance.pre-normalization.json`. Do not commit/remove them with this task.
- Conversion script kept locally (gitignored data dir): `backend/data/asl/scripts/normalize_asl_units.py` (assigns `slug`/collision suffixes, preserves extracted `counter_image` front filenames, emits cleaned schema and structured `note_refs`/`exceptions`). Local counter extraction script: `backend/data/asl/scripts/extract_unit_counters.py` (manifest `backend/data/asl/manifests/unit_counters_manifest.json`); `{slug}_back.png` assets remain local-only.
- Re-imported locally via `docker exec olgur-workspace-1 php artisan import:game data/asl --fresh --no-interaction`: imported 547 vehicles and 248 ordnance records successfully.
- Conversion flags (not hidden):
  - Goliath (`2101`) has nonstandard `size: 3` (`value: 3`, `nonstandard: true`; derived name null).
  - JgPz IV (`2054`) dates `"3/44-35"` end before start; Autocann 75/27 (`6033`) dates `"28-11/14"` end before start; both keep `nonstandard: true` + issue text.
  - Unsupported armor records: Moebelwagen (`2092`, `6T/3T` + `✱`), Marmon-Herr. IIIv (`5072`, `+ASR`), FT-17C (`9002`), FT-17 75BS (`9003`), AMR 33 (`9004`), AMR 35 (`9005`), AMR 35(L) (`9006`) (all `af: ""`), Nimbus (`10028`, `af: ""`).
  - Unknown ammo/feature tokens listed above (B1-bis `75`; ordnance `[9]`, `B`, `+`, `R2`).
  - LVT(A)4 (`4050`) retains both `H8` (`am`) and `H98` (`s`) HEAT entries because the source fields disagree.
