# 04: Structured To Hit engine data

**What to build:** Add explicit structured engine values and range bounds in a tracked TypeScript module for the To Hit engine, and make the engine consume them instead of regex-parsing display prose or using hardcoded fallback rule refs, while keeping the tracked YAML table source/compiler and generic reference Table rendering unchanged.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] A tracked TypeScript engine-data module under `frontend/src/data/asl/` carries structured data for range bands (min/max), C3/C4 values/citations, and C5/C6 entry semantics needed by the engine (gun-type values, terrain tiers, Case C/C1/C2 increments, Motion Fire stabilized/special-dice data, point-blank one/two-hex values, target-size bounds, case metadata, rule citations), alongside display labels/notes preserved in the generic YAML Table.
- [ ] The To Hit engine imports the static TS data directly; all display-string parsing helpers and the hardcoded fallback rule-ref map are removed. The YAML `to-hit.yaml`/compiler/generic Table display path remains display-only and unchanged (no engine payload added to YAML).
- [ ] Generic Table surface rendering of the To Hit table remains visually/content-equivalent, including C3/C4 grids, C5/C6 modifier lists, notes, styles, and rule links.
- [ ] Existing To Hit engine tests are updated to use the static TS data and continue covering supported cases, range bands, C4 rows, exclusions, probability, missing-data/block/entry errors, and that display prose cannot influence engine values / no fallback refs exist.
- [ ] All frontend and backend checks pass.
