# ASL Terrain Effects Chart — PoC

Status: ready-for-agent
Type: spec
Date: 2026-12-27
Source: ASL Tank Tool / Terrain Effects Chart PoC discussion; review of `backend/data/asl/HTML/Terrain Chart - B.html`, `- F.html`, `- G.html`, `backend/data/asl/PDF/tec.pdf`, `tec_dto.pdf`, `tec_pto.pdf`, `asl_rules.json`, and the shared search/tool architecture

## Problem Statement

The full ASL Terrain Effects Charts are 16 columns wide and 88–96 rows tall across the base, Desert (DTO/F), and PTO (G) charts. On a game table the reader only wants the movement types/columns and terrain rows relevant to the current situation, and wants PTO/DTO terrain hidden or shown quickly. Reading the full chart in a half-screen panel or on a phone is impractical without hiding columns and rows.

A player also needs to find a terrain type by name quickly and jump to its row from either inside the tool or Super Search.

## Solution

Add a dedicated **Terrain Effects Chart** System Tool to the shared responsive tool surface, available for the ASL System. It renders the base B terrain chart in a compact, readable table with:

- column toggles grouped by the chart's official column groups (movement types and other columns) with sensible defaults,
- row toggles grouped by chart/terrain,
- PTO (G chart rows) and DTO/F (Desert chart rows) show/hide toggles that hide or show those rows,
- an in-tool terrain search field,
- local-only persisted preferences (columns, rows, PTO/DTO state),
- responsive layouts driven by container queries for the vertical docked PC panel and the horizontal full-screen modal used on mobile/half PC screens.

The tool also publishes every terrain row as a search result to Super Search through a new generic "tool-published results" seam in the shared search module. Selecting a terrain result opens the TEC tool scrolled to that row with the row highlighted (enabling the owning chart transiently if needed).

The TEC data is static and changes rarely. For the PoC it is a tracked frontend data module authored from the official PDF charts (HTML copies are used only as helper input/reference). No backend changes are required.

## User Stories

1. As an ASL player, I want a Terrain Effects Chart toolbar button when the ASL System is active, so that I can open the chart from the workspace.
2. As an ASL player, I want the TEC to open in the shared right-panel/modal tool surface and replace any other open tool, so that it fits the existing workspace.
3. As an ASL player, I want to toggle which columns are visible (grouped by identity, LOS/TEM, MF costs, MP costs, and miscellaneous), so that I can hide columns I do not use.
4. As an ASL player, I want sensible default columns (movement costs and main fire columns visible; Kindle and Notes hidden), so that the chart is readable immediately.
5. As an ASL player, I want a quick way to show all columns or restore defaults, so that I can recover from experiments.
6. As an ASL player, I want to show/hide individual terrain rows grouped by chart, so that only the terrain types relevant to my scenario remain.
7. As an ASL player, I want to toggle PTO terrain on/off (showing/hiding G chart rows) and DTO/Desert terrain on/off (showing/hiding F chart rows), so that I can work with the theater charts without mixing them permanently.
8. As an ASL player, I want all shown charts in one flat table sorted alphabetically by terrain name (not appended by chart), with a small chart badge on duplicated names, so that I can scan the whole chart in one alphabetical list and still tell B/F/G rows apart.
9. As an ASL player, I want my column, row, and PTO/DTO preferences saved locally on this device only, so that they survive reloads without server state.
10. As an ASL player, I want a Reset control in the settings popover, so that I can return to the default table.
11. As an ASL player, I want a search field in the tool that filters terrain names quickly, so that I can find a row without scrolling.
12. As an ASL player, I want a "no terrain matches" message and a hint when a match exists only in a hidden F/G chart, so that search results are never confusing.
13. As an ASL player, I want the chart's legend/notes to be readable in a collapsible disclosure, so that symbols in the cells are explainable.
14. As an ASL player, I want red concealment terrain and underlined terrain (where applicable) rendered faithfully with the legend note, so that visual semantics are not lost.
15. As an ASL player, I want multi-line/bracket cell values preserved as printed, so that alternate values and terrain variants remain readable.
16. As an ASL player, I want long/wide charts to scroll horizontally inside the panel with the Terrain column staying visible, so that wide tables stay usable.
17. As an ASL player, I want a vertical/dense layout in the docked right panel and a horizontal/wider layout in the full-screen modal, using container queries, so that the tool works on a PC and on mobile/half a PC screen.
18. As an ASL player, I want Super Search to find the Terrain Effects Chart tool by name/alias (`Terrain`, `Terrain Effects Chart`, `TEC`, `Terrain Chart`), so that I can open it without the toolbar.
19. As an ASL player, I want Super Search to return terrain types (e.g. Woods, Jungle, Building) as their own grouped results, so that I can jump straight to a terrain row.
20. As an ASL player, I want selecting a Super Search terrain result to open the TEC tool with that terrain row visible, scrolled into view, and highlighted, so that I land on the right row immediately.
21. As an ASL player, I want that highlight to work even if the row's chart/row was hidden in my preferences without permanently changing my saved preferences, so that navigation always lands usefully.
22. As an ASL player, I want other tools to be able to publish search results through a generic seam rather than TEC-specific code in the search module, so that future tools can reuse it.
23. As an ASL player, I want the TEC to work offline from the cached app, so that it matches the reader experience.
24. As an ASL player, I want the chart data to follow the official PDF charts rather than unverified HTML copies, so that values and row sets are authoritative.

## Implementation Decisions

### Data source, schema, and storage

- Canonical source is the official PDF charts from the latest rulebook version: `backend/data/asl/PDF/tec.pdf` (B), `tec_dto.pdf` (F Desert/DTO), `tec_pto.pdf` (G PTO). The HTML files under `backend/data/asl/HTML/` are helper/reference only because the comparison found real differences (B HTML has 57 rows vs PDF 49 including missing Wire/Rail Cars/Entrenchment/Debris and extra FB/O3/Q1/13.8 rows; F HTML lacks `13.7 Candelabra Trees` and has at least one wrong value; G HTML closely matches).
- Store the TEC dataset as a tracked frontend data module (e.g. `frontend/src/data/asl/terrainEffectsChart.ts`, exporting typed data; a JSON file imported by Vite is acceptable) generated/authored from the PDFs. No backend/API/content-type changes in the PoC. Raw HTML/PDF inputs remain gitignored.
- Schema (versioned; exact TypeScript names may be adjusted, semantics below are required):
  - Document: `{ version: 1, columns: TerrainColumn[], charts: TerrainChart[] }`.
  - `TerrainColumn`: `{ id, label, group: 'identity'|'fire'|'mf'|'mp'|'misc', defaultVisible: boolean }`. Terrain is the fixed row-label column and cannot be hidden. Column IDs are the stable lowercase ids below.
  - `TerrainChart`: `{ id: 'B'|'F'|'G', title, kind: 'base'|'dto'|'pto', rows: TerrainRow[], legend: string[], notes?: string[] }`.
  - `TerrainRow`: `{ id, rule: string, label: string, crossRef?: string, flags: { concealment: boolean, rallyDrm: boolean }, cells: Record<string, string> }`.
  - Cells preserve the printed text faithfully: normalize whitespace, convert `<br>`/line breaks to `\n`, preserve bracket/brace alternates and inline markers as characters (e.g. `[NA]`, `{1+COT}`, `*`, `§`); no interactive note-ref extraction is required for the PoC (legend lines stay in `legend`). Empty/`—` cells are stored as printed.
  - Row IDs: chart prefix + kebab-case slug of the canonical printed terrain label (`b-open-ground`, `f-candelabra-trees`, `g-dense-jungle`); disambiguate with rule number if needed. `rule` is the printed rule number (`12.`, `13.1`, `7.5`); `label` is the printed terrain name without the chapter parenthetical; cross-reference parentheticals like `(B9.6)` go in `crossRef` and are rendered with the label (or as a subtle suffix). `flags.concealment` = red terrain name (Concealment Terrain, A12.12); `flags.rallyDrm` = underlined terrain (-1 Rally DRM where the chart legend says so).
  - Data arrays keep the official PDF rule-number order as the source order (used for IDs/tie-breaks). The rendered table always sorts shown rows **alphabetically by terrain `label`** (case-insensitive, tie-break by chart order B → F → G then source order); rows are never appended in B/F/G groups. Chart order is B, F (DTO), G (PTO).
  - `legend` is the chart's legend/notes text lines from the official PDF; `notes` carries chart-level narrative such as the G.1 PTO conversion block (displayed as text; conversion behavior is out of scope for this PoC).
- Canonical row counts with the official PDFs: B = 49, F = 17, G = 22. Do not silently merge HTML-only or PDF-only rows; if the user chooses the HTML edition after review, re-scope extraction explicitly.
- Columns (16 canonical, in order) and defaults:
  1. `rule` — Rule# — identity — visible
  2. `terrain` — Terrain — identity — fixed row label (always visible)
  3. `example` — Example — identity — visible
  4. `los` — LOS Obstacle/Hindrance — fire — visible
  5. `tem` — TEM/Indirect† — fire — visible
  6. `infantry` — Infantry — mf — visible
  7. `cavalry` — Cavalry — mf — visible
  8. `horse_drawn` — Horse Drawn — mf — visible
  9. `motorcycle` — Motorcycle — mp — visible
  10. `armored_car` — Armored Car — mp — visible
  11. `fully_tracked` — Fully Tracked — mp — visible
  12. `halftrack` — Halftrack — mp — visible
  13. `truck` — Truck — mp — visible
  14. `kindle` — Kindle #/Spread # — misc — hidden by default
  15. `fortifiable` — Fortifiable — misc — visible
  16. `notes` — Notes — misc — hidden by default
  - Official super-header groups: MF Entrance Costs (infantry/cavalry/horse_drawn), MP Entrance Costs (motorcycle/armored_car/fully_tracked/halftrack/truck), Miscellaneous (kindle/fortifiable/notes). The settings picker groups these with Identity (rule/example) and Fire/LOS (los/tem). Column picker offers Reset to defaults and Show all.
- Chart visibility:
  - B is the always-present base chart (not hidden by PTO/DTO toggles). Its rows are subject to row preferences.
  - PTO toggle shows/hides G chart rows; DTO toggle shows/hides F chart rows. Default both off. When multiple charts are visible, render **one flat table** containing all shown rows sorted alphabetically by terrain label (no chart section headers, no append-by-chart). A small chart badge (`B`/`F`/`G`) appears on the Terrain label for every row (or at minimum duplicates across charts) so identical terrain names from B and F are distinguishable.
  - Per-row visibility preferences apply within each chart; enabling PTO/DTO shows the rows not hidden in the row picker. HTML-only G conversions are not applied to B rows in this PoC; G rows display as printed.
- Local preferences (device-only, no server/save document): key `settings.terrainEffectsChart.preferences`, JSON `{ pto: boolean, dto: boolean, hiddenColumns: string[], hiddenRows: string[] }`. Defaults: `{ pto: false, dto: false, hiddenColumns: ['kindle', 'notes'], hiddenRows: [] }`. Normalize unknown IDs away, force `terrain` visible, fill missing keys with defaults; load/save through `frontend/src/lib/storage.ts` safe helpers. Provide pure parse/normalize/toggle/reset helpers and tests.

### Tool registration and layout

- Add `'terrain-chart'` to `ToolSurfaceKind` and its modal description. Add `terrainChartOpen` + `toggleTerrainChart`/`openTerrainChart`/`closeTerrainChart` to `gameDataPanel.ts`; every tool-open action keeps one-tool-at-a-time semantics. Mount the surface in `SystemView.vue`; close/reset on System switch/unmount.
- Toolbar button in `SystemHeader.vue` with `data-test="terrain-chart-toolbar-button"`, title/aria-label `Terrain Effects Chart`, active pressed state, Lucide map/terrain-style icon. Visible when the active System is ASL (`slug === 'asl'`) since the dataset is static ASL data in this PoC.
- Add a Super Search tool entry: label `Terrain Effects Chart`, aliases `Terrain`, `TEC`, `Terrain Chart`, target opens the tool.
- Tool layout: shared `ToolSurface` supplies the vertical docked PC right panel (>1500px or pinned) and full-screen modal otherwise (mobile/half PC). Inside, use component container queries (no viewport breakpoints):
  - Header/control bar: terrain search input, PTO toggle, DTO toggle, settings popover trigger (and reset inside popover). Narrow layout stacks/wraps controls with full-width search; wide layout keeps them on one row; body scrolls while controls stay fixed.
  - Table wrapper scrolls horizontally (`overflow-x-auto`); the Terrain column is sticky left; header row stays readable (sticky top within the scroll area where practical). Table rows are a single flat list sorted alphabetically by terrain label across all shown charts, with chart badges. Cell text uses `whitespace-pre-line` for multi-line values; Notes column can be wide; default hidden avoids horizontal sprawl. Use sensible min-widths per column. Keep text readable in dark theme.
  - Row height variable; concealment terrain labels render with the red style; `rallyDrm` rows underline the terrain label; legend disclosure below/above the table lists active charts' legend/notes, collapsed by default with an accessible toggle.
  - Empty state when preferences/search hide all rows; clear/hint controls.
- Settings popover follows existing `FormationDisplaySettingsPopover`/`SopSettingsPopover` conventions (`role="dialog"`, `aria-haspopup`, click-outside + Escape close, `max-h-* overflow-y-auto`, small touch targets ≥28px). Columns tab/section with grouped checkboxes; Rows tab/section with a mini row-search/filter, per-chart Select all/Clear, and row checkboxes; Reset to defaults; Show all columns. Keep one popover implementation, not nested modals.
- Search field in the tool: filters visible/eligible rows by terrain label (case-insensitive prefix/contains ranking, optionally rule/crossRef/aliases), clears with a clear button, shows match count; searches only chart-enabled/row-enabled rows, and when no visible matches exist but hidden F/G rows match, shows a short hint with buttons to enable the matching chart(s). It does not mutate saved preferences.
- DTO/PTO toggles are the same persisted preference values as the popover; changing them updates the table immediately and saves locally.

### Super Search tool-published results

- Extend the pure shared search module (`frontend/src/lib/search.ts`) with a generic typed way for active tools to publish searchable entries as their own result group(s), ranked/scoped/paginated with the existing search policy. Required behavior:
  - `SearchTarget` gains a generic tool-entry target carrying `{ toolId, entryId }` (or equivalent); built-in rule/index/table/sop/tool results keep their current behavior and ordering.
  - `SearchInput` accepts optional published groups (provider id, display group label, entries with stable id, label, optional aliases, optional snippet, target). Search matches label + aliases with the existing exact/prefix/contains ranking, applies the shared result cap/show-all expansion, and returns each published group after the built-in groups under its provider label (e.g. `Terrain`). Group identity/key includes the provider id so multiple tools can publish without colliding.
  - `GlobalSearchOverlay.vue` renders the published groups with the same result rows/separators/show-all behavior and dispatches tool-entry selection. `Tank Tool` and `Terrain Effects Chart` themselves remain ordinary tool entries in the Tools group.
- TEC provider registration: when the ASL TEC tool is available, publish one group `{ id: 'terrain', label: 'Terrain', entries }` with one entry per terrain row across B/F/G. Entry label = terrain label (disambiguate duplicate names across charts with the chart/rule in the snippet, e.g. `B · 13. · Woods`); aliases may include crossRef/rule; exact snippet format is implementation-defined but must identify the chart. No cell contents/notes are searched.
- Opening from a published result: close the overlay, open the TEC tool, and pass the target row id (gameDataPanel or a small `terrainChart` session store). The TEC surface clears its in-tool search, ensures the owning chart's rows are shown for this view even if PTO/DTO is off or the row is in `hiddenRows` (transient override; do not mutate saved preferences), renders the row with a clear highlight style, and scrolls it into view after DOM update (`scrollIntoView({ block: 'center' })`). The highlight clears when the user changes search/filters/settings or selects another target (or after a reasonable timed fade if preferred, but must be visible on arrival).

## Testing Decisions

- Pure unit tests for the data schema/validation (unique IDs, 16 columns, row counts/required fields, cell maps cover all columns for canonical rows, flags/legend presence), preference load/save/normalize/default/reset and hidden/visible row-column computation, in-tool search filtering/ranking/hints, and Super Search published-group ranking/pagination/scoping.
- Component tests for toolbar visibility/one-tool-at-a-time, ToolSurface kind, controls (search, PTO/DTO toggles, settings popover groupedColumns/rows/select-all/reset), table rendering (visible columns/rows, single flat alphabetically sorted rows, chart badges, multi-line cells, sticky/scroll hooks, flags/legend), no-results/hint states, persistent preference updates via storage, and responsive container-query hooks (jsdom cannot compute CSS layout).
- Component tests for Super Search published terrain results, selection opening/highlighting/scrolling (mock `scrollIntoView`), transient chart/row reveal without changing saved prefs, and tool-name entries.
- Full frontend tests, type-check, lint, and build pass. No backend changes expected.

## Out of Scope

- G PTO terrain conversion behavior (turning woods into jungle, etc.) beyond showing/hiding G rows; only store/display the G conversion narrative as text if extracted.
- Interactive terrain-cost lookup/calculation, per-terrain detail dialogs, or cross-chart equivalence links.
- Converting TEC data into backend module game data/proofreading/release pipeline; this PoC uses a tracked frontend static dataset.
- Editing chart data, user-defined rows/columns, reordering columns/rows, or server-synced preferences.
- Extracting every footnote marker into structured `refs` or making footnotes interactive; preserving printed text and legend lines is enough for the PoC.
- Retiring/changing the generic Tables surface or `GameTable`/`GridBlock`.

## Resolved Decisions

- Official PDF charts (latest rulebook version) are canonical: B 49, F 17, G 22 rows; HTML copies are helper/reference only.
- TEC data is a tracked frontend static data module for the PoC; no backend change.
- PTO/DTO and row visibility combine into one flat table sorted alphabetically by terrain name (never append by chart), with chart badges for duplicate names.
- Preferences are local-only with defaults: PTO/DTO off, Kindle and Notes columns hidden, all rows visible.
- Published terrain results form their own `Terrain` group in Super Search; selecting one opens the tool with the row visible, scrolled to, and highlighted, using transient chart/row reveal without mutating saved preferences.
