# 03: Pure To Hit calculation engine

**What to build:** A pure, tested To Hit engine that derives all supported C.3–C.6 values from the active `to-hit` Table content and the selected attack profile/conditions, enforcing exclusions.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Add `frontend/src/lib/asl/tankToHit.ts` with typed input/result models and no Vue/Pinia/DOM dependency. Read C3 base values and C4/C5/C6 values/choices from a passed `TableDocument` (active table slug `to-hit`) so the table remains the source of truth; return an unavailable result if the document lacks the expected blocks/IDs.
- [ ] Support attacker inputs from a selected vehicle/ordnance profile or manual profile: caliber mm, barrel `none|short|long|extraLong`, gun type `t|st|nt` (only these three; normalize vehicle `gt` codes `T`→T, `ST/RST/1MT`→ST, `NT`→NT, `T-NT`→T, `1MT-NT`→ST, blank→NT unless `ma_mount` T→T), stabilized toggle, weapon kind `gun|mg|latw`, ammo `AP|APCR|APDS|HEAT|HE|SMOKE`; target type `vehicle|infantry|area`, target size -2..+2, exact hex range, black/red TH colour. Add a pure TH-colour derivation helper for unit profiles (Area red; ATR/MG black unless captured; captured/non-qualified red; simple nation/name/date hints; fallback black with verify note); manual profiles express `thColor` as required/undefined (never a silent default).
- [ ] Implement automatic C4 rows: barrel suffix (not MG/LATW), APCR/APDS range values, SMOKE ≤12 bonus, ≤57mm and additional ≤40mm caliber rows. Return each applied C4 row and the C4 total (Modified TH# = Basic + C4).
- [ ] Implement supported C5/C6 cases with plain-language result labels and rule links: A (hexspines × turret type, terrain doubling, not BFF/Area/NA), B, C/C1/C2 by Bounding Fire continuous-LOS MP and turret/stabilized, C4 Motion Fire (+1 stabilized; non-stabilized special double-lower-dr probability mode or explicit unsupported warning), D, E, F, **G Deliberate Immobilization (+5 with legality validation: ordnance/Gun vs vehicle target, range ≤6, Basic TK# chosen ammo > target lowest hull AF, not HD/immobilized, not Area/MG/IFE/indirect, Case N/Acquisition NA, hull hit only/no normal TK/no CH)**, H, I, J/J1/J2, **J3 FFNAM (-1) and J4 FFMO (-1) for DFF vs moving Infantry (Case J NA; both can stack when applicable; excluded by Case O/E etc.)**, K, L (auto from exact range), M, N, O, P (auto from target size), Q, R.
- [ ] Enforce exclusions/NA rules in the engine (Area restrictions, B vs C/C1/C2, C/C1/C2 one-of-three, J/J1/J2 one-of for vehicles, J3/J4 for moving Infantry and not together with Case J, O excludes all J cases, M/N conflict and N vs G, E conflicts with J3/J4/L/M, F conflicts with B/AFPH/D/pinned, G restrictions, L preconditions, HD/TEM choice, etc.) and return structured warnings for illegal or unsupported combinations.
- [ ] Compute 2d6 hit probability with `twoD6ProbabilityAtMost`; return Basic TH#, C4 rows/total, Modified TH#, signed DRM breakdown, total DRM, final roll threshold (`Modified TH# − DRM`), probability, and applied-row details. Optionally expose hull/turret hit-pair counts for the Kill Matrix ticket.
- [ ] Add focused tests using a `to-hit` table fixture: C4 auto rows, Case L at 1/2 hex, Case P, Area rules, B/C/C1/C2/C4 combinations, J/J1/J2, J3/J4 (including stacking/DFF/Exclusions), Case G validation/results, M/N/E exclusions, F conflicts, H/I, TH-colour derivation/manual-required, probabilities, warnings, and missing-table unavailable state.

## Testing

- Pure unit tests cover every supported case, each exclusion, exact-range thresholds, C4 auto-derivation, probability boundaries, and unavailable/invalid inputs.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- UI controls and layout (ticket 05).
- Critical Hits, Improbable Hits, Multiple Hits, hit location, Bypass, Aerial, LATW own table/backblast, Ocean, special note/dagger overrides (Deliberate Immobilization G and J3/J4 FFNAM/FFMO are in scope per spec).
- Changing the existing `to-hit` table content or helper.
