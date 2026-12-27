# 04: Replace TEC table with terrain list/detail browser and rule links

**What to build:** Replace the table surface with the master/detail terrain browser, bookmarks-first list, detail view, Rule# links, Save button, mobile Back flow, and Super Search selection.

**Blocked by:** 01, 02, 03

**Status:** ready-for-agent

- [ ] Rework `TerrainChartSurface.vue` (and remove/replace table settings popover) into a master/detail browser inside `ToolSurface tool="terrain-chart"`:
  - wide container (`@container` query): persistent searchable terrain list left, detail right, independent scroll; narrow: full-width list, selecting opens full-width detail with Back; controls fixed.
  - list ordering: bookmarks first alphabetically, then remaining eligible terrain alphabetically (case-insensitive; chart B→F→G/source tie-break); chart badge, concealment red/rally underline, bookmark star toggle, selected row state; search input with clear/count; PTO/DTO toggles filter list; no-results/hidden-chart F/G hints with enable buttons; no hidden rows/columns.
  - detail: selected terrain header with badge/chart, flags-styled label, crossRef, Rule# rendered as a real rule link via `RuleContent`/`ruleLinkToken` (existing popups/navigation/unavailable handling; use system/active module context correctly), example, bookmark toggle; grouped printed fields (Identity, Fire/LOS, MF Entrance Costs, MP Entrance Costs, Miscellaneous/Notes) using canonical column labels, preserving `\n` (`whitespace-pre-line`), omitting empty fields or showing clearly blank; legend/notes disclosure (collapsed default, accessible) for active charts.
  - Save button + Reset to defaults wired to SystemView preference adapters (SOP-style disabled reason offline/signed out, success/failure toast); bookmark toggles/PTO/DTO update working copy immediately; Save persists membership `terrain_chart`.
- [ ] Session store/surface selection: selected terrain row id, list search (clear on Super Search target), transient chart reveal override for disabled F/G (never mutates/saves prefs), reset on System switch/unmount/close as appropriate. Super Search published `Terrain` result opens tool with terrain selected and detail shown (including narrow flow), list search cleared, chart transiently revealed; no table row highlight/scroll requirements.
- [ ] Keep ASL-only toolbar button, tool name entry, one-tool-at-a-time behavior, ToolSurface kind/description; verify ToolSurface panel/modal data-test hooks still work.
- [ ] Component tests: list ordering/bookmarks/PTO-DTO/search/hints, detail fields/flags/multi-line/Rule# anchor + delegated popup/navigation behavior, bookmark/selection persistence adapters + Save button disabled/online flow, mobile Back vs wide split classes/container-query hooks, legend disclosure, Super Search selection/transient reveal/no saved-pref mutation, removal of column selector/table remnants. Keep existing toolbar/store tests green.
- [ ] Full frontend checks.

## Testing

- Vitest component/store tests; jsdom cannot compute container layout so assert class/hook and pane-switch state behavior.
- Full frontend test/type-check/lint/build.

## Out of scope

- Docs/next-features cleanup and final verification (ticket 05); new Railway data extraction (ticket 02) or backend config (ticket 03).
