# 03: Hardware and usage schema

**What to build:** Canonicalize machine guns, smoke/towing usage dates, movement, crew, breakdown, and IFE data; fix the known MG/towing parsing bugs; update the Reference tab and tests so all hardware and usage details remain visible and accurate.

**Blocked by:** 01 (Canonical core unit schema and sidecar foundation)

**Status:** ready-for-agent

- [ ] Machine guns are sparse `bmg`/`cmg`/`aamg` objects with `fp` string, `optional`, `rear_fp`, `rear_optional`, and `markers` (for numeric/dagger footnote markers); `Opt` prefixes no longer remain in `fp`; rear-only `_R#`/bare `R#` omit `fp`; the 78 broken `Opt*` optional flags and display concatenation bugs are fixed.
- [ ] Smoke dispenser and towing numbers use `{ usage|value: number, from: DatePoint | null, to: DatePoint | null }` with `to: null` for open-ended (`4+`) and closed year end for plain `4`; `raw`/`onward`/`unknown_tokens` are dropped; towing `10<sup>4+</sup>` is value 10 from 1944, not 104.
- [ ] Movement is `{ mp, ground_pressure: "low"|"normal"|"high", red_mp, as_truck, amphibious_mp }`; crew is `{ survival, brew_up, passenger_only_cs }`; breakdown is `{ b, x, r, low_ammo?, for_flamethrower? }` with M-35 `R2` in `r`; `ife` is `number | null` on the base without `features.has_ife`.
- [ ] Reference detail renders the new MG, usage/date, movement, crew, breakdown, and IFE structures correctly, and absent optional fields stay hidden while meaningful zeros remain visible.
- [ ] Dropped raw MG/smoke/towing source strings and normalization anomalies are preserved in the sidecar report.
- [ ] Updated parser/fixtures/Reference/To Hit/Kill Matrix tests cover the new shapes and bug fixes; all checks pass and local data still re-imports 547 vehicles and 248 ordnance.
