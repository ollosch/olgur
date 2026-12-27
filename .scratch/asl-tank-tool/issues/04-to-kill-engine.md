# 04: To Kill lookup data and kill-probability engine

**What to build:** Tracked To Kill lookup data and a pure engine computing facing/aspect kill probabilities, including armor parsing and the TH-derived per-shot/aspect weighting.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Author a tracked frontend data module (e.g. `frontend/src/lib/asl/toKillTables.ts`) with AP, APCR/APDS, HEAT Basic TK# tables, AP/APCR/APDS Case D range charts, unarmored TK values, AF sequence, and identifiable nationality/colour exceptions, transcribed from `backend/data/asl/HTML/TK.html` and `asl_rules.json` C.7 with source comments. Include AP, APCR/APDS, and HEAT only; exclude HE/Flame/DC/MOL/mortars/aircraft.
- [ ] Add armor parsing for vehicle `af`/`ta`: front/side/rear hull and turret values, single value expansion, `u` unarmored, `uT` partial unarmored aspect, `ta` `+`/`-` facing adjustments using the AF sequence, and clear unsupported/blocked results for missing/odd armor (`af:""`, `6T/3T`, `✱`, nonstandard values). Test PzKpfw IVH and T-34 M43 calibration fixtures.
- [ ] Add `frontend/src/lib/asl/toKill.ts` pure functions: Basic TK# lookup from weapon profile + ammo (with nationality/colour handling where identifiable), Case A rear +1, Case D range adjustments for AP/APCR/APDS vs armored facing, unarmored handling, Final TK# = Modified TK# − AF, conditional kill probability (`P(2d6 < Final TK# and 2d6 !== 12)`), and breakdown of Dud/Burning Wreck/Immobilize/Shock thresholds (with threshold bands/colors for the UI). Critical Hit (Case C) is deferred (see spec Ignored / Deferred Rules).
- [ ] Integrate with the To Hit result to produce a 3 × 2 matrix (Front/Side/Rear × Hull/Turret): per-shot probability, conditional-on-hit probability, any-aspect weighted probability using coloured/white dice pairs, and HD handling (turret-only hits; hull cells unavailable). Provide per-cell breakdown input and unsupported-state reasons (no usable gun/ammo, unavailable armor, missing TH table, non-vehicle target).
- [ ] Tests: lookup table boundaries, each supported ammo/caliber group, nationality exceptions, armor `af`/`ta` cases, unarmored/partial, Case A/C/D, Dud exclusion, Pz IVH vs T-34 M43 worked example (13–18 hexes values: front hull 27.8%, side 91.7%, rear 97.2% conditional; per-shot using hit probability), any-aspect weighting, HD, and unsupported/warning states.

## Testing

- Pure unit tests for data tables, armor parsing, TK math, probability thresholds, aspect weighting, and unsupported data.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Matrix UI (ticket 06).
- HE/Flame/DC/MOL/mortar TK, full Destruction tables, ammo depletion/malfunction/RoF, Critical/Improbable/Multiple hits.
- Game-data table pipeline for TK tables.
