# 04: Re-evaluate ADR-0001 seam inventory and update the contentStore ownership map

**What to build:** Keep ADR-0001 as historical record while updating the live ownership map/seam decision for tool projections after content-mutation-architecture work.

**Blocked by:** Content-mutation-architecture work (`write-seam` / `content-kind-seam` / related specs) landing; coordinate so this ticket does not duplicate or conflict with those changes.

**Status:** resolved

- [x] Keep `docs/adr/0001-content-store-seams.md` as the historical accepted record; do not delete it or rewrite its historical decision narrative. If the seam inventory/order/triggers change, add a new ADR (for example `docs/adr/0003-*.md`) that links and supersedes ADR-0001; otherwise record the re-evaluation in the ownership map.
- [x] Update the `contentStore ownership map` in `docs/reference/frontend/stores.md` to match the current `frontend/src/stores/content.ts` after content-mutation-architecture work lands: responsibilities, interfaces, callers, tests, couplings, and triggers, including the current content-kind/mutation seams.
- [x] Explicitly re-evaluate ADR-0001's seam inventory against tool projections now in `content.ts`: `parseFormationRoster`/`activeFormationRoster`, `activeTables`, `activeVehicles`, `activeOrdnance`/`hasTankData`, TEC preference normalization (`normalizeTerrainChartPreferences`), and related game-data projections. Record the `content-tool-concerns` decision: do not extract a game-data/tool projection seam for size alone; extract it only when the next concrete tool need lands and passes the ADR deletion test; otherwise keep composition in `content.ts` and record the trigger.
- [x] Record the disposition of test-only exports (`isRuleAvailable`, `hasRuleReference`, `allGameData`) in the ownership map and hand off the concrete removal/wiring to ticket 05.
- [x] Verify the ownership map's interface lists match the actual exports returned by `useContentStore()` and ADR links resolve; docs only, no code changes in this ticket.

## Comments

Implemented and verified: ADR-0001 preserved unchanged; ownership map updated to match all 101 useContentStore() exports, current content-kind/mutation seams, and explicitly re-evaluated Game data/tool projections (no seam for size; trigger recorded). No superseding ADR needed; test-only export disposition handed off to ticket 05. Docs-only.
