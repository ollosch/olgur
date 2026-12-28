# 01: Clean normalized unit schema with structured notes and exceptions

**What to build:** Emit the reduced normalized ASL vehicle/ordnance schema (dropping only duplicate/derived fields while keeping all other fields), replace raw notes/dagger markup with structured multi-applicable note references and field-targeted exceptions, fix close-defense usage parsing, re-import the data, and update the frontend parser/types and To Hit/To Kill consumers so existing Tank Tool behavior keeps working with no `†` glyphs displayed.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Normalizer emits the cleaned schema with exact drop list applied: top-level `schema_version`/`special_text` removed; weapon/secondary/machine-gun `raw` removed; ammo `raw`/`display`/`sources`/derived `availability`/depletion `raw`/`date_token`/`footnote_markers` removed; armor flat AF fields/derived booleans/`partial_kind`/`unarmored_aspects` removed with `raw` kept only for unsupported or flagged records; size/target-size `name` removed.
- [x] All non-redundant fields remain, including currently unused fields (`directory`, `hlink`, `crew`, `weight`, `radioless`, movement flags, `breakdown.flame`, all features, armor adjustments, ordnance `special_raw`, raw dates/sizes, smoke dispenser raw).
- [x] Raw `notes` become ordered structured `note_refs` preserving rule id/letter/superscripts with `†` stripped; raw `dagger` prose becomes structured `exceptions` with affected field targets (general fallback) and `†` stripped; ambiguous field targets are brought to the user for confirmation rather than guessed.
- [x] Close-defense `7<sup>4</sup>` parses as usage 7 with availability 1944, not usage 74.
- [x] Local normalization and re-import succeed with 547 vehicles and 248 ordnance records; pre-normalization backups are untouched.
- [x] Frontend normalized types/parser and To Hit/To Kill engines consume the cleaned schema (no `special_text` dependency); existing engines remain behaviorally unchanged except corrected close-defense usage data.
- [x] Existing Reference detail still renders all unit information through the new structures with safe RuleContent rendering and no displayed `†` glyphs.
- [x] Updated frontend unit/engine tests cover the cleaned schema, structured notes/exceptions, To Kill schema consumption, and close-defense parsing; full checks pass.

## Comments

Updated the local gitignored normalizer and regenerated/imported local ASL data: 547 vehicles + 248 ordnance, exact drop/keep key validation passed, no dagger glyph artifacts remain, `note_refs`/`exceptions` emitted (386 exceptions; 76 ambiguous entries kept on `general` fallback), armor `raw` retained only for 13 unsupported/flagged records, and close-defense `7<sup>4</sup>` now parses as usage 7 from 1944. Updated frontend types/parser, To Kill matching, fixtures/tests, and schema/tool docs. Frontend checks: 121 files / 1824 tests, type-check, lint all pass.
