# 01: Tools own their Super Search registration and action

**What to build:** Move each tool's Super Search descriptors (names/aliases, availability, published groups) and action out of `GlobalSearchOverlay.vue` into tool-owned providers through the existing generic seam, removing tool-specific imports and if-chains from the overlay.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Define the tool-owned provider registration shape/seam (for example in `frontend/src/lib/searchProviders.ts` plus store-backed provider factories/composable) with `id`, label/order metadata, names/aliases, availability, optional `publishedGroups`, and generic action(s) for `tool`/`tool-entry` targets. Keep using/extending the existing `SearchTool`/`SearchPublishedGroup`/`SearchPublishedEntry` seam rather than replacing it.
- [ ] Co-locate tool descriptors/actions with their owning modules: Tables (`lib/tableSearch.ts` or table provider module; available on `activeTables.length > 0`, action `toggleTable(activeTables[0]?.id ?? null)`), Sequence of Play (`SOP`/`Sequence of Play`, available on `activeSop`, action `toggleSop()`), Terrain Effects Chart (`lib/terrainChart.ts` or co-located provider; ASL availability, aliases `Terrain`/`TEC`/`Terrain Chart`, action clears selection + opens TEC, published `Terrain` group, entry action opens TEC + `setTargetRow(entryId)`), and Tank Tool (`Tank`/`Tanks`/`Vehicles`/`Ordnance`/`To Hit`/`Tank Kill`, available on `hasTankData`, action `openTankTool()`, publishes no group). Preserve exact current labels/aliases/availability/actions.
- [ ] Refactor `frontend/src/components/GlobalSearchOverlay.vue`: remove tool-specific imports/stores/helpers (`terrainChart` helpers/store, ASL/Tank checks, `getTerrainChartPublishedGroup`, `TERRAIN_CHART_TOOL_ID`), remove `toolEntries`/`publishedGroups` if-chains and `performToolAction`/`performToolEntryAction`; compose providers and dispatch generic target actions through the registry while keeping core Rules/Index/Tables row rendering.
- [ ] Tests: add provider/registry unit tests (availability per tool, aliases, published group output, action dispatch including TEC entry target) and update `frontend/src/__tests__/globalSearchOverlay.spec.ts` (tool results/actions, TEC group, Tank aliases/hidden cases) to pass through the new seam without overlay tool imports.
- [ ] Update docs `docs/reference/frontend/ui-shell.md`, `docs/reference/frontend/asl-terrain-chart.md`, `docs/reference/frontend/asl-tank-tool.md`, and `docs/reference/frontend.md` where they describe tool registration in the overlay; keep published-group seam docs accurate.
- [ ] Verify frontend `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`.
