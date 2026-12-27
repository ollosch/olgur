# 04: TEC tool surface, controls, settings popover, and responsive chart table

**What to build:** The Terrain Effects Chart System Tool surface with PTO/DTO toggles, settings popover (rows/columns), in-tool search, responsive chart table, flags, and legend.

**Blocked by:** 01, 03

**Status:** ready-for-agent

- [ ] Add `'terrain-chart'` to `ToolSurfaceKind` and a modal description; add `terrainChartOpen`, `toggleTerrainChart`, `openTerrainChart`, `closeTerrainChart` to `gameDataPanel.ts` and include it in one-tool-at-a-time clearing. Add a small `terrainChart` session store (e.g. search query, pending highlight row id, transient chart/row reveal overrides) if needed; prefs remain in localStorage via ticket 03.
- [ ] Mount the surface in `SystemView.vue` and add the ASL-only toolbar button in `SystemHeader.vue` (`data-test="terrain-chart-toolbar-button"`, title/aria-label `Terrain Effects Chart`, active pressed state, Lucide icon). Close/reset on System switch/unmount.
- [ ] Build the tool header/control bar: terrain search input (debounced or immediate, clear button, match count), PTO toggle (G rows), DTO toggle (F rows), settings popover trigger. Changing PTO/DTO saves preferences immediately.
- [ ] Build the settings popover following `FormationDisplaySettingsPopover`/`SopSettingsPopover` conventions (`role="dialog"`, `aria-haspopup`, click-outside + Escape, max-height scroll):
  - Columns section grouped Identity / Fire-LOS / MF Entrance Costs / MP Entrance Costs / Miscellaneous with checkboxes, Terrain fixed/disabled, defaults reflected, "Show all columns" and "Reset to defaults" actions.
  - Rows section grouped by chart B/F/G with row checkboxes, mini filter/search, Select all/Clear per chart (and overall), and reset; unknown/duplicate IDs handled safely.
- [ ] Build the chart table from visible columns/rows as **one flat table** sorted alphabetically by terrain label across all shown charts (never append by chart / no chart section header rows): sticky-left Terrain label column with small chart badge (B/F/G), horizontal scroll wrapper, multi-line cell rendering (`whitespace-pre-line`), concealment red styling, rallyDrm underline, accessible table markup, empty state, hidden-chart hint when search matches only F/G rows (with buttons to enable those charts). Legend/notes disclosure for active charts (collapsed by default).
- [ ] Responsive via component container queries: narrow docked/phone layout stacks/wraps controls and search full-width with horizontal-scroll table; wide modal layout keeps controls inline and uses available width. Keep header/controls fixed and body scrollable; controls ≥28px touch targets; respect dark theme and existing table style tokens.
- [ ] Component tests: toolbar visibility and open/close, controls/toggles persist prefs, popover sections/checkboxes/select-all/reset/show-all, table rows/columns, flat alphabetical ordering across charts and chart badges, multi-line cells/flags/legend, search/no-results/hints, empty state, responsive container-query hooks, and ToolSurface hooks.

## Testing

- Component tests for the surface, controls, popover, table rendering, search/hint states, persistence, and responsive markup/classes.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Super Search published entries/selection/highlight flow (ticket 05).
- Editing chart data or PTO conversion behavior.
- Backend content types.
