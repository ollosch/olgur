# 04: Publish Tank Tool vehicles and ordnance to Super Search

**What to build:** Make the Tank Tool search provider publish Vehicles and Ordnance groups from active Game data and open the Tool on the selected unit.

**Blocked by:** 03

**Status:** resolved

- [x] In the Tank Tool search provider (`frontend/src/tools/tank/lib/tankToolSearch.ts` after cleanup, currently `lib/asl/tankToolSearch.ts`), declare the `units` search intent and implement `publishedGroups` returning Vehicles and Ordnance groups from active vehicles/ordnance projections, matching unit names through the shared matcher.
- [x] Give published entries stable ids and `tool-entry` targets; implement the provider action to open the Tank Tool Reference and select the chosen unit (reuse/extend tank store selection actions).
- [x] Ensure ordinary/all Super Search shows the groups in the `tool-entry` slot, the `units` scope shows only those groups, and opening a unit closes the overlay and reveals the Reference unit.
- [x] Update `useSearchToolRegistry` bindings and tank search provider tests (`tankToolSearch`, registry, overlay actions). Update docs `docs/reference/frontend.md` and `docs/reference/frontend/asl-tank-tool.md` to remove "publishes no rows / no vehicle or ordnance rows" statements.
- [x] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (tank tool, search providers/results/overlay).

## Comments

Resolved: Tank Tool search provider declares the `units` intent and publishes Vehicles/Ordnance groups from active-scope `activeVehicles`/`activeOrdnance` projections using unit display names and stable datum ids as `tool-entry` targets. Tool-entry action opens Tank Tool Reference and selects the target unit via new store actions that clear stale in-tool search/filters; registry bindings updated. All/units scopes, overlay close/select, and provider tests added; docs updated to remove no-rows statements. Frontend type-check, lint, and Vitest (134 files, 1900 tests) passed.
