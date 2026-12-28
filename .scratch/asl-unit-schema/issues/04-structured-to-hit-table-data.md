# 04: Structured To Hit table data

**What to build:** Add explicit structured engine values and range bounds to the tracked To Hit table source and compiled table data, and make the To Hit engine consume them instead of regex-parsing display prose or using hardcoded fallback rule refs, while keeping the generic reference Table rendering unchanged.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The tracked To Hit table source carries structured data for range bands (min/max), C4 row numeric values, and C5/C6 entry semantics needed by the engine (gun-type values, terrain tiers, Case C/C1/C2 increments, Motion Fire stabilized/special-dice data, point-blank one/two-hex values, target-size bounds, case metadata), alongside display labels/notes preserved for the generic Table.
- [ ] The table compiler validates and compiles the structured payload; its fixture/tests prove the structured values and rendered reference content stay aligned and unchanged.
- [ ] The To Hit engine reads structured range bands/values/rule citations directly; all display-string parsing helpers and the hardcoded fallback rule-ref map are removed.
- [ ] Generic Table surface rendering of the To Hit table remains visually/content-equivalent, including C3/C4 grids, C5/C6 modifier lists, notes, styles, and rule links.
- [ ] Existing To Hit engine tests are updated to use structured table data and continue covering supported cases, range bands, C4 rows, exclusions, probability, and missing-block/entry errors.
- [ ] All frontend and backend checks pass.
