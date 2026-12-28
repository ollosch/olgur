# 04: Structured To Hit engine data

**What to build:** Move the To Hit table to a tracked TypeScript module with explicit structured engine values and range bounds, drop `to-hit.yaml`/its imported GameDatum table, and make the engine consume the TS data instead of regex-parsing display prose or using hardcoded fallback rule refs. Keep YAML+compiler and generic Table rendering unchanged for the remaining generic tables (`ambush.yaml`, `ift.yaml`).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] A tracked TypeScript module under `frontend/src/data/asl/` carries the To Hit table/engine data: structured range bands (min/max), C3/C4 values/citations, and C5/C6 entry semantics needed by the engine (gun-type values, terrain tiers, Case C/C1/C2 increments, Motion Fire stabilized/special-dice data, point-blank one/two-hex values, target-size bounds, case metadata, rule citations), plus display content where needed by the tool.
- [ ] `backend/resources/tables/asl/to-hit.yaml` and its compiled/imported `to-hit` GameDatum table/fixture are removed; YAML+compiler and generic Table rendering remain unchanged for `ambush.yaml` and `ift.yaml`. Tank Tool To Hit/Kill Matrix no longer depend on a `to-hit` GameDatum table.
- [ ] The To Hit engine imports the static TS data directly; all display-string parsing helpers and the hardcoded fallback rule-ref map are removed.
- [ ] Existing To Hit engine tests are updated to use the static TS data and continue covering supported cases, range bands, C4 rows, exclusions, probability, missing structured data/entry errors, and that display prose cannot influence engine values / no fallback refs exist. Generic Table surface tests cover remaining tables and unchanged rendering.
- [ ] All frontend and backend checks pass.
