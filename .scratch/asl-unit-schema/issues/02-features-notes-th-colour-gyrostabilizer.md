# 02: Sparse features, exceptions, TH colour, and gyrostabilizer

**What to build:** Make unit features sparse and deduplicated, rename exception subjects, clean note references, express TH colour as defaults plus per-unit overrides, extract gyrostabilizer capability from Note G/prose sources, and encode explicit To Kill AP TK overrides so the Reference, To Hit, and To Kill tools consume structured data without losing information.

**Blocked by:** 01 (Canonical core unit schema and sidecar foundation)

**Status:** ready-for-agent

- [ ] `features` is sparse (false/null/empty omitted), removes duplicate `low_ammo`/`has_ife`/`portage_points`, and splits vehicle `portage_capacity` from ordnance `portage_cost`.
- [ ] `exceptions` keeps its name with `{ subjects: [...], text }`; `note_refs` keeps `{ rule, letter, superscripts, dagger, struck }` and drops derived `link`; `dagger` and `struck` (semantically negated reference) are preserved.
- [ ] Colour-related notes/exceptions are scanned and reviewed: optional per-unit `th_color` override (`black | red | red_before_1944`) exists only where required (for example AM Dodge `(a)` black, Marmon-Herr IIv/III MFF red, note A vehicles red pre-1944); nationality/weapon/date defaults and runtime Area/captured/non-qualified/MG/ATR rules remain in the To Hit derivation.
- [ ] Sparse `features.gyrostabilizer: true` is extracted from gyrostabilizer Note G refs and prose mentions; the always-false `weapon.stabilized` field is removed from data and frontend types/UI prefill uses the capability.
- [ ] The two AP TK overrides (Cannone-aa da 75/39 = 16, Year-38 Type Field Gun (Improved) = 12) are encoded explicitly and To Kill reads them without relying on `rule_tokens`/unknown token bags.
- [ ] Dropped source values (`special_raw`, rule tokens/unknown token entries, colour/gyro review notes) are preserved in the sidecar report with curation notes.
- [ ] Reference notes/exceptions/struck rendering, To Hit TH-colour prefill/derivation, and To Kill override consumption work with the new schema; tests cover overrides, gyro capability, and negated/struck refs; all checks pass.
