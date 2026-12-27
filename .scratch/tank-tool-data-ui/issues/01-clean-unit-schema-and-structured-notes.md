# 01: Clean normalized unit schema with structured notes and exceptions

**What to build:** Emit the reduced normalized ASL vehicle/ordnance schema (dropping only duplicate/derived fields while keeping all other fields), replace raw notes/dagger markup with structured multi-applicable note references and field-targeted exceptions, fix close-defense usage parsing, re-import the data, and update the frontend parser/types and To Hit/To Kill consumers so existing Tank Tool behavior keeps working with no `†` glyphs displayed.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Normalizer emits the cleaned schema with exact drop list applied: top-level `schema_version`/`special_text` removed; weapon/secondary/machine-gun `raw` removed; ammo `raw`/`display`/`sources`/derived `availability`/depletion `raw`/`date_token`/`footnote_markers` removed; armor flat AF fields/derived booleans/`partial_kind`/`unarmored_aspects` removed with `raw` kept only for unsupported or flagged records; size/target-size `name` removed.
- [ ] All non-redundant fields remain, including currently unused fields (`directory`, `hlink`, `crew`, `weight`, `radioless`, movement flags, `breakdown.flame`, all features, armor adjustments, ordnance `special_raw`, raw dates/sizes, smoke dispenser raw).
- [ ] Raw `notes` become ordered structured `note_refs` preserving rule id/letter/superscripts with `†` stripped; raw `dagger` prose becomes structured `exceptions` with affected field targets (general fallback) and `†` stripped; ambiguous field targets are brought to the user for confirmation rather than guessed.
- [ ] Close-defense `7<sup>4</sup>` parses as usage 7 with availability 1944, not usage 74.
- [ ] Local normalization and re-import succeed with 547 vehicles and 248 ordnance records; pre-normalization backups are untouched.
- [ ] Frontend normalized types/parser and To Hit/To Kill engines consume the cleaned schema (no `special_text` dependency); existing engines remain behaviorally unchanged except corrected close-defense usage data.
- [ ] Existing Reference detail still renders all unit information through the new structures with safe RuleContent rendering and no displayed `†` glyphs.
- [ ] Updated frontend unit/engine tests cover the cleaned schema, structured notes/exceptions, To Kill schema consumption, and close-defense parsing; full checks pass.
