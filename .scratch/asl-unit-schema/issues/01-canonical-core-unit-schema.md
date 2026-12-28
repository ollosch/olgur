# 01: Canonical core unit schema and sidecar foundation

**What to build:** Emit the canonical core vehicle/ordnance schema for identity/provenance, RF, dates, target size, armor, and weapons; create the lossless sidecar report foundation; curate known malformed records from the PDF; update frontend types/parser, Reference detail rendering, and To Hit/Kill Matrix profile consumption so all 547 vehicles and 248 ordnance re-import and existing tool behavior keeps working.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Canonical fields replace old ones for this slice: `rf: { from: number, to: number | null } | null` + `rf_notes`; `dates: { start, end }` without raw/nonstandard/issue; unified `target_size: number | null` without raw/nonstandard; compact armor `{ front: { hull, turret }, side: { hull, turret }, rear: { turret }, partial? }` with integer turret offsets `-1/0/1` and derived rear hull, `{ unarmored: true }` for unarmored vehicles, unsupported escape hatch only if needed; weapon keeps full `gun_type` `t|st|rst|1mt|nt` per weapon, `mount`, `caliber_mm`, `barrel: null|short|long|extra_long`, `no_ap`, `no_he`, `ft`, `ft_two_hex`, `optional`, `requires_bu`, and drops `usable`, `unusable_reason`, `stabilized`, `superscripts`, `unknown_tokens`.
- [ ] Known source/parse fixes applied from PDF/counters: GT splits (`T-NT`, `1MT-NT`) assigned per weapon; FT-17C/75BS/AMR 33/AMR 35/AMR 35(L) armor curated as `1/0` with `+FSR`/`+SR`; Nimbus unarmored; Marmon-Herr typo fixed; Moebelwagen represented as one armored `6/3` record with no turret offsets and its Moving/Firing exception prose kept.
- [ ] Four malformed ordnance target-size records are curated from the PDF or brought to the user rather than guessed.
- [ ] `hlink`/`directory` and all dropped raw/source values for this slice (raw armor/TA, raw dates/target sizes, etc.) are preserved in the local sidecar report keyed by kind/id; pre-normalization backups remain untouched.
- [ ] Frontend normalized types/parser, fixtures, Reference armor/weapon presentation, and To Hit/Kill Matrix profile inputs consume the canonical fields (`barrel: null`, full gun types, `requires_bu`, compact armor).
- [ ] Local normalizer rerun and game-data re-import still contain 547 vehicles and 248 ordnance records; all frontend and backend checks pass.
