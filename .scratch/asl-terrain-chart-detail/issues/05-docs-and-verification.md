# 05: Update TEC docs, next-features notes, and final verification

**What to build:** Update reference documentation and next-features notes for the detail browser, Railroads rows, rule links, and membership-config persistence; run full verification.

**Blocked by:** 01, 02, 03, 04

**Status:** ready-for-agent

- [ ] Rewrite `docs/reference/frontend/asl-terrain-chart.md` for the detail browser: B/F/G dataset + B32 Railroad rows (B=52), list/bookmarks-first ordering, PTO/DTO filters, detail grouped fields/flags/legend, Rule# links, Super Search selection/transient chart reveal, preferences `{ pto, dto, bookmarks }` in membership `config.terrain_chart` + `reader.context` device copy, Save button/offline behavior, mobile Back/wide split, out-of-scope items. Remove table/column-selector/hidden-row/hover/striping/old localStorage references.
- [ ] Update `docs/reference/frontend.md`, `ui-shell.md`, `stores.md`, `types.md` and `docs/reference/backend.md` (membership config: `sop.hidden_topics` replacing `ignored_tags`, plus `terrain_chart`) for the new surface/stores/config adapters and rule-link/data helpers.
- [ ] Update `.scratch/next-features.md`: remove the stale TEC Railroads merged-cell follow-up (now resolved by B32 rows), note detail-browser/saved membership config state and any remaining deferred items (savegame sections/full conversion behavior).
- [ ] Run full backend tests (PHP changed in ticket 03) and full frontend checks (`bun run test:unit -- --run`, type-check, lint, build). Report verification checklist result; note any browser visual check not performed.

## Testing

- Full backend suite in `docker exec olgur-workspace-1 composer test` if backend changed (expected from ticket 03).
- Full frontend checks; report delivered behavior/checks/commit/concerns.

## Out of scope

- New features beyond documentation/verification; changing unrelated tools/docs.
