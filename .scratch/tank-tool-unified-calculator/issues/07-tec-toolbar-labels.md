# 07: TEC toolbar compact labels

**What to build:** In the Terrain Effects Chart surface, show the compact title `TEC` instead of `Terrain Effects Chart` in the merged toolbar, and show `Reset` instead of `Reset to defaults` on the reset action(s). Keep full descriptive names available to assistive technology where appropriate.

**Blocked by:** 01 (merged tool toolbar)

**Status:** ready-for-agent

- [ ] Merged TEC toolbar displays `TEC` as its visible title instead of `Terrain Effects Chart`; the full name remains available via accessible label/title or equivalent without cluttering the row.
- [ ] Visible reset controls/labels in the Terrain Chart surface read `Reset` instead of `Reset to defaults`; descriptive `aria-label`/title may retain the full meaning.
- [ ] Preserve merged toolbar single-line/wrapping behaviour, narrow-width reachability, existing test hooks, and other TEC controls/search.
- [ ] Update affected Terrain Chart surface/shell tests and verify frontend `test:unit -- --run`, `type-check`, and `lint`.
