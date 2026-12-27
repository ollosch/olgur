# Frontend — ASL Terrain Effects Chart (TEC)

> **LLM REFERENCE — terse by design.** Human tutorial: `docs/developer-guide/` (temporary). If the two disagree, the code wins; correct this file.

This file is the read-first map for the ASL Terrain Effects Chart tool. It complements `ui-shell.md` (shared `ToolSurface` shell, toolbar entry, and global-search selection), `stores.md` (`gameDataPanel` and `terrainChart` stores), `types.md` (`TerrainEffectsChartDocument` and the generic published-search types), and `docs/reference/frontend.md` (generic tool-published search seam).

## Dataset And Schema

- Types live in `frontend/src/types/terrainChart.ts` and data in the tracked static module `frontend/src/data/asl/terrainEffectsChart.ts` (`terrainEffectsChart`).
- Canonical source is the official PDF charts: `backend/data/asl/PDF/tec.pdf` (B base), `tec_dto.pdf` (F Desert/DTO), and `tec_pto.pdf` (G PTO). Canonical row counts are **B = 49, F = 17, G = 22** in official PDF rule-number source order. The HTML copies under `backend/data/asl/HTML/` are helper/reference only because they differ from the PDFs (for example B HTML has 57 entries with HTML-only rows and misses PDF-only rows such as Wire/Rail Cars/Entrenchment/Debris; F HTML misses `13.7 Candelabra Trees` and has wrong values/wording; G HTML closely matches but differs in markers/notes). Raw PDF/HTML inputs stay gitignored; the PoC has no backend/API/content-type pipeline.
- Schema is versioned: `TerrainEffectsChartDocument` is `{ version: 1, columns: TerrainColumn[], charts: TerrainChart[] }`.
  - 16 canonical columns in order: `rule` (Rule#, identity), `terrain` (Terrain, fixed row-label column, identity), `example` (Example, identity), `los` (LOS Obstacle/Hindrance, fire), `tem` (TEM/Indirect†, fire), `infantry`/`cavalry`/`horse_drawn` (mf: MF Entrance Costs), `motorcycle`/`armored_car`/`fully_tracked`/`halftrack`/`truck` (mp: MP Entrance Costs), `kindle`/`fortifiable`/`notes` (misc: Miscellaneous). `defaultVisible` is false only for `kindle` and `notes`; `terrain` is always visible.
  - Charts are ordered B (`base`), F (`dto`), G (`pto`), each with `title`, source-order `rows`, `legend` string lines from the PDF, and optional `notes` (G carries the G.1 PTO conversion narrative as display-only text).
  - `TerrainRow` has `id` (chart prefix + kebab-case label slug, rule-disambiguated when needed), printed `rule`, printed `label` without chapter/cross-reference parentheticals, optional `crossRef` (e.g. `(B9.6)`), `flags: { concealment, rallyDrm }`, and `cells` keyed by every canonical `TerrainColumnId`, including `rule` and `terrain`.
  - Cells preserve printed text faithfully: `\n` inside multi-line cells, blanks as `''`, printed dashes as `—`, bracket/brace alternates, fractions, and footnote markers. Prepared Fire Zone's two printed variants fold into the single rule 36 row; Railroads' spanned movement text sits in `cells.infantry` with the spanned columns blank. `flags.concealment` marks red Concealment Terrain labels; `flags.rallyDrm` marks underlined labels.
- `terrainEffectsChart.spec.ts` validates the schema, 16 columns, canonical row counts/order, unique IDs, complete cell maps, flags, legends/notes, and PDF spot checks.

## Chart Layers, Rows, And Table Rendering

- B is always present; DTO shows/hides F rows and PTO shows/hides G rows (both off by default). Per-row visibility applies within each chart.
- All shown rows render in **one flat table sorted alphabetically by terrain `label`** (case-insensitive), never appended by chart; duplicate labels tie-break by chart order B → F → G, then source order.
- Every Terrain label carries a small `B`/`F`/`G` badge (title = chart title). `crossRef` renders as a subtle suffix on the label. Concealment labels use the red style (`text-red-400`); rally-DRM labels are underlined.
- The table scroll wrapper (`terrain-chart-table-scroll`) is the single scroll container for both axes (`overflow-x-auto` / `overflow-y-auto` within the fixed body), so the header row stays sticky at the top and the Terrain column stays sticky left while cell text uses `whitespace-pre-line` to keep printed line breaks. Controls stay fixed above the scrollable body.
- The legend/notes disclosure below the table is collapsed by default, accessible (`aria-expanded`/`aria-controls`), and lists only active charts' `legend` and `notes` lines in a bounded scroll area.
- Empty state messages distinguish `No terrain matches “<query>”.` from `No terrain rows are visible.`. When no visible rows match but matching rows exist in a disabled F/G chart (excluding row-hidden rows), it shows per-chart hint counts and `Show F`/`Show G` buttons that enable the chart (persisting the chart toggle). It also offers Clear search, Show all rows (when rows are hidden), and Reset to defaults.

## Preferences And Helpers

- Device-local preferences use localStorage key **`settings.terrainEffectsChart.preferences`** through `lib/storage.ts` safe helpers (`loadString`/`saveItem`). Stored JSON is `{ pto: boolean, dto: boolean, hiddenColumns: string[], hiddenRows: string[] }`.
- Defaults: `{ pto: false, dto: false, hiddenColumns: ['kindle', 'notes'], hiddenRows: [] }`.
- `frontend/src/lib/terrainChartPreferences.ts` exports the key, `TerrainChartPreferences`, `defaultTerrainChartPreferences`, `normalizeTerrainChartPreferences`, `parseTerrainChartPreferences`, `loadTerrainChartPreferences`, `saveTerrainChartPreferences`, `toggleTerrainChartPto`, `toggleTerrainChartDto`, `toggleTerrainChartColumn`, `toggleTerrainChartRow`, and `resetTerrainChartPreferences`.
  - Normalization drops unknown column/row IDs, collapses duplicates, preserves canonical column order and dataset row order, forces `terrain` visible, and fills missing/malformed keys with defaults. Toggles are pure and ignore unknown IDs / the fixed `terrain` column; callers save normalized output.
- `frontend/src/lib/terrainChart.ts` exports pure helpers and constants (`TERRAIN_CHART_TOOL_ID = 'terrain-chart'`, `TERRAIN_CHART_SEARCH_PROVIDER_ID = 'terrain'`, `TERRAIN_CHART_SEARCH_PROVIDER_LABEL = 'Terrain'`):
  - `isTerrainChartAvailableSystem(slug)` — ASL-only availability check (`slug === 'asl'`) shared by `SystemHeader`, `SystemView`, and `GlobalSearchOverlay`.
  - `isTerrainChartEnabled(chart, preferences)` — shared B / F (DTO) / G (PTO) chart visibility check for the lib and surface.
  - `getVisibleTerrainColumns(document, preferences)` — canonical order, terrain forced visible.
  - `getVisibleTerrainRows(document, preferences)` — flat ascending alphabetical list with chart metadata (`chartId`, `chartTitle`, `chartKind`).
  - `searchTerrainChart(document, preferences, query)` — matches visible chart-enabled/row-enabled rows only by label then rule/`crossRef` (exact → prefix → contains, case-insensitive), returns `matches`, `matchCount`, and `hiddenChartHints` for disabled F/G charts' matching non-row-hidden rows. An empty query returns all visible rows. Search never mutates preferences.
  - `getTerrainChartPublishedEntries` / `getTerrainChartPublishedGroup` — maps every B/F/G row regardless of preferences into alphabetically ordered entries (label, then chart order, then rule) with `id = row.id`, `label = row.label`, `aliases = [rule, crossRef?]`, `snippet = "<chart> · <rule> · <label>"`, and `target = { toolId: 'terrain-chart', entryId: row.id }`; the group is `{ id: 'terrain', label: 'Terrain', entries }`. `TerrainChartPublishedEntry` / `TerrainChartPublishedGroup` alias the generic `SearchPublishedEntry` / `SearchPublishedGroup` types from `lib/search.ts`. Cell contents/notes are not searched.

## Tool Surface And Layout

- `TerrainChartSurface.vue` wraps the shared `ToolSurface` with tool kind `terrain-chart` (description `Terrain Effects Chart`), title `Terrain Effects Chart`, and `terrain-chart-*` test hooks. It inherits docked right-panel (>1500px or pinned) vs full-screen modal, resize (`panel-right-width`), pin, and modal-guard behavior.
- Toolbar entry is ASL-only via `isTerrainChartAvailableSystem(systemStore.currentSystem?.slug)`: `SystemHeader.vue` renders an icon button (`data-test="terrain-chart-toolbar-button"`, title/aria-label `Terrain Effects Chart`, Map icon, `aria-pressed`) toggling `gameDataPanel.terrainChartOpen`. `SystemView.vue` mounts `TerrainChartSurface` only for ASL, closes it on close/System switch/unmount, clears its highlight on close, and resets the session store on System switch/unmount.
- `stores/gameDataPanel.ts` owns `terrainChartOpen` with `toggleTerrainChart`/`openTerrainChart`/`closeTerrainChart`; opening it closes SOP, any open Table, and Formation Manager, matching the one-tool-at-a-time rule.
- `stores/terrainChart.ts` holds session-only UI state: `searchQuery`, `targetRowId`, `revealChartOverrides`, `revealRowOverrides`, plus `setSearchQuery`, `clearSearchQuery`, `setTargetRow`, `clearHighlight`, `setRevealOverrides`, `clearRevealOverrides`, and `reset`. Search/target state survives closing/reopening the tool in the same session but resets on System switch/unmount/reload.
- Layout uses component container queries (`@container/terrain-chart`), not viewport breakpoints: below 560px container width controls stack/wrap with a full-width search input; at ≥560px they sit on one row with actions nowrap. Controls and legend stay fixed around the scrolling body.
- Settings popover (`TerrainChartSettingsPopover.vue`) follows the existing popover conventions: `role="dialog"`, `aria-haspopup="dialog"`, trigger `aria-expanded`, click-outside and capture-phase Escape close (closing before an enclosing modal), `max-h-96 overflow-y-auto`, ≥28px controls.
  - Columns are grouped as Identity, Fire-LOS, MF Entrance Costs, MP Entrance Costs, and Miscellaneous; `Terrain` checkbox is checked and disabled. Actions: Show all columns and Reset to defaults.
  - Rows are grouped by chart with a mini filter over label/rule/crossRef, per-chart Select all / Clear, overall Select all / Clear / Reset rows, and individual checkboxes. Every preference change saves immediately and clears the transient target highlight/reveal overrides.
  - The toolbar PTO and DTO buttons share the same persisted preference values as the popover and update/save immediately.

## Search And Super Search

- Generic tool-published seam in `frontend/src/lib/search.ts` (no Vue/Pinia/router/DOM dependencies):
  - `SearchTarget` includes `{ kind: 'tool-entry'; toolId; entryId }`; `SearchResultKind` includes `tool-entry`.
  - `SearchInput.publishedGroups?: readonly SearchPublishedGroup[]` accepts provider groups `{ id, label, entries }` with entries `{ id, label, aliases?, snippet?, target: { toolId, entryId } }`.
  - Published entries match `label` + `aliases` with the shared exact/prefix/contains ranking and alphabetical/id tie-break, then use the shared cap (`SEARCH_RESULT_CAP = 10`) and show-all pagination. Groups return after all built-ins in provider input order, omit empty groups, and carry `kind: 'tool-entry'`, provider `label`, and collision-safe `key` (`published:<providerId>`, suffixed `#2`, … if repeated). `SearchGroup` now exposes `key`/`label`; expansion uses `expandedGroupKeys` (collision-safe, works for built-ins and published groups) alongside legacy `expandedKinds` for built-ins; the cap/show-all policy is independent per group.
- `GlobalSearchOverlay.vue` registers the TEC provider only on ASL systems via `isTerrainChartAvailableSystem`: one tool entry `Terrain Effects Chart` (aliases `Terrain`, `TEC`, `Terrain Chart`, target `{ kind: 'tool', toolId: 'terrain-chart' }`) in the Tools group plus the published `Terrain` group covering all B/F/G rows. Non-ASL systems hide both. `Terrain Effects Chart` and the `Tank Tool` entry (shown when active vehicles/ordnance exist; see `asl-tank-tool.md`) are ordinary toolbar tool entries; no TEC-specific logic lives in `lib/search.ts`.
- The overlay renders published groups through the same group/row/show-all UI; published result rows expose `data-test="search-tool-entry-result"`, `data-tool-id`, `data-entry-id`, and show the chart/rule snippet only for `kind === 'tool-entry'` results (built-in result rows keep their existing rendering).
- Selection behavior:
  - Selecting the TEC tool entry clears any highlight and opens the TEC tool (no target row), then closes the overlay.
  - Selecting a published terrain result closes the overlay, opens the TEC tool, and calls `terrainChartStore.setTargetRow(rowId)` (which clears the in-tool search query).
  - When the surface is open with a target, a watcher computes transient reveal overrides from saved preferences — chart `F` when the row is DTO and DTO is off, chart `G` when the row is PTO and PTO is off, and the row id when it is in `hiddenRows` — stores them in the session store, waits for DOM update, and calls `scrollIntoView({ block: 'center' })` on the matching `tr[data-terrain-row-id]`.
  - Effective preferences merge saved preferences with the transient chart/row overrides for rendering only; saved preferences and localStorage are never mutated. The target row gets `data-highlighted="true"` (`bg-primary/15`, terrain cell `bg-muted`).
  - The highlight and transient overrides clear when the user changes in-tool search or preferences/settings, when a new target replaces the old one, when the surface closes, or on close/System switch/unmount via `SystemView`.

## Verification Checklist

Automated verification (frontend unit/component suites):

- Dataset/schema: `terrainEffectsChart.spec.ts` covers version 1, 16 columns/groups/defaults, B=49/F=17/G=22 rows, unique IDs, complete 16-cell maps, flags, legibility of printed markers/multi-line values, B/F/G legends/notes, PDF-only F/G rows and corrected values.
- Preferences: `terrainChartPreferences.spec.ts` covers key/defaults, round-trip storage, malformed fallback, normalization/filtering/dedupe/order, terrain fixed visible, pure toggles, reset.
- Helpers/search: `terrainChartHelpers.spec.ts` covers visible columns/rows, flat alphabetical sort and B/F/G tie-break, DTO/PTO filtering, hidden-row filtering, in-tool label/rule/crossRef ranking, hidden chart hints, and published entries/group shape/ordering/snippets.
- Session store: `terrainChartStore.spec.ts` covers search, target-row clearing search, transient overrides, `clearHighlight`, `reset`, and explicit `null` target clearing.
- Surface/component: `terrainChartSurface.spec.ts` covers docked panel and narrow modal mounting, fixed controls/scrolling body, flat table/badges, DTO/PTO toggles, stored visible columns/rows, sticky/red/underline/multi-line rendering, in-tool search/empty states/hints/clear, settings popover grouping/column toggles/show-all/reset/row groups/filter/select-all/clear/reset, persistence, legend disclosure, container-query hooks (no viewport breakpoints), transient target reveal/highlight without changing saved prefs, highlight clearing, target replacement, and target-before-open.
- Toolbar/SystemView: `SystemHeader.spec.ts` covers ASL-only visibility and pressed toggle; `SystemView.spec.ts` covers mount/close, non-ASL absence, and close/reset on System switch and unmount.
- Super Search: `search.spec.ts` (tool-published groups: ordering/labels/keys, ranking on label/aliases, cap/show-all independence, empty omission, collision-safe keys) and `globalSearchOverlay.spec.ts` (Terrain group rendering/snippets/show-all, selection opens TEC with target and closes overlay, all tool aliases, non-ASL hiding).
- Full frontend checks: `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`, and `bun run build` verified in this ticket's final run.

Manual browser checklist result:

- PC docked panel (>1500px / pinned) and mobile/half-screen modal layouts: structural behavior verified by component tests (`ToolSurface` panel/modal rendering and container-query hooks); no live browser visual sanity check was performed for this documentation ticket.
- Column/row/PTO/DTO preference persistence: verified by unit/component storage tests (including reload/load round-trip and surface persistence); no live browser click-through was performed.
- In-tool search: verified by pure helper and component tests (ranking, match count, clear, no-match/hidden-chart hints); no live browser check was performed.
- Super Search terrain jump/highlight: verified by overlay/store/surface tests (target set, transient overrides, highlight, mocked `scrollIntoView({ block: 'center' })`, clearing); no live browser visual check was performed.

## Out Of Scope

- PTO terrain conversion behavior beyond showing/hiding G rows and displaying the G.1 narrative as text.
- Backend/game-data TEC pipeline, content types, or API changes (the dataset is a tracked frontend static module for the PoC; raw PDFs/HTML remain gitignored).
- Interactive terrain-cost lookup/calculation, per-terrain detail dialogs, cross-chart equivalence links, or interactive footnote refs.
- Editing chart data, user-defined rows/columns, reordering, or server-synced preferences.
- Retiring the generic Table surface (the Tank Tool owns To Hit calculation; the generic Table remains reference-only) and extracting per-terrain table components.

## Key Files

- Data/types: `frontend/src/data/asl/terrainEffectsChart.ts`, `frontend/src/types/terrainChart.ts`
- Preferences/helpers: `frontend/src/lib/terrainChartPreferences.ts`, `frontend/src/lib/terrainChart.ts`, `frontend/src/lib/storage.ts`
- Surface/popover: `frontend/src/components/game-data/TerrainChartSurface.vue`, `frontend/src/components/game-data/TerrainChartSettingsPopover.vue`, `frontend/src/components/game-data/ToolSurface.vue`
- Stores/views: `frontend/src/stores/terrainChart.ts`, `frontend/src/stores/gameDataPanel.ts`, `frontend/src/components/systems/SystemHeader.vue`, `frontend/src/views/SystemView.vue`
- Search seam: `frontend/src/lib/search.ts`, `frontend/src/components/GlobalSearchOverlay.vue`
- Tests: `frontend/src/__tests__/terrainEffectsChart.spec.ts`, `terrainChartPreferences.spec.ts`, `terrainChartHelpers.spec.ts`, `terrainChartStore.spec.ts`, `terrainChartSurface.spec.ts`, `search.spec.ts`, `globalSearchOverlay.spec.ts`, `SystemHeader.spec.ts`, `SystemView.spec.ts`
