# ASL Terrain Effects Chart — Terrain Detail Browser

Status: ready-for-agent
Type: spec
Date: 2026-12-27
Source: Follow-up to `.scratch/asl-terrain-chart/spec.md`; design discussion replacing the table with a one-terrain detail browser; `backend/data/asl/PDF/railroads_smoke_oritinal_DR_kindling.pdf` (B32 Railroad Movement Costs Chart); SOP preference saving pattern

## Problem Statement

The current TEC tool renders all terrain rows in a 16-column table. At the table a player almost always wants one terrain type's effects, not simultaneous comparison across all terrain and movement columns. The column selector, hidden rows, horizontal table scrolling, sticky columns, and table hover/row-highlighting are complexity that serves the wrong shape. The printed B chart's Railroads row also depends on the reverse-side B32 Railroad Movement Costs Chart, which is now available as a PDF.

The terrain selector's configuration should also be saved like SOP filters rather than living only in a device-local localStorage key, with a simple Save button for now and a shape that can later become a Save-game section.

## Solution

Replace the TEC table surface with a master/detail terrain browser in the shared responsive tool surface:

- a persistent, searchable terrain list on the left, with terrain bookmarks first alphabetically, then remaining terrain alphabetically; on narrow/mobile containers the list and detail are full-width panes with a Back action from detail to list,
- one detail view for the selected terrain showing its rule link, flags, grouped field values, notes, and chart legend/notes,
- PTO/DTO toggles filtering the list and terrain bookmark stars instead of column/row visibility selectors,
- B32 Railroad Movement Costs Chart rows added to the B chart data from the newly supplied PDF,
- Rule# rendered as a real rule link with the existing rule-link popup/navigation behavior,
- preferences `{ pto, dto, bookmarks }` saved in the membership config `terrain_chart` key (alongside a nested `sop.hidden_topics` tool key replacing the misnamed top-level `ignored_tags`) plus a per-System device working copy in `reader.context`, with a SOP-style Save button.

## User Stories

1. As an ASL player, I want a searchable terrain list and one detail view for the selected terrain, so that I can look up a single terrain type quickly without reading a wide table.
2. As an ASL player, I want the terrain list persistently visible to the left of the detail on wide containers and full-width with a Back action on narrow containers, so that the tool works in the docked panel, half-screen modal, and mobile.
3. As an ASL player, I want my bookmarked terrains shown first alphabetically and all other terrain after them alphabetically, so that I can use the list without typing.
4. As an ASL player, I want to toggle a terrain bookmark from the list or detail view, so that frequently used terrain is always near the top.
5. As an ASL player, I want PTO/DTO toggles to filter which chart terrain appears in the list, so that theater terrain is not mixed permanently.
6. As an ASL player, I want the detail view to show all printed values for the selected terrain grouped clearly, including multi-line/bracket values, concealment red styling, and rally-DRM underline, so that visual semantics are preserved.
7. As an ASL player, I want the printed Rule# to be an actual rule link that opens the rule/popups and navigates like other rule links, so that I can jump to the full rule.
8. As an ASL player, I want the chart legend and notes readable in a disclosure, so that symbols in values are explainable.
9. As an ASL player, I want Super Search to find terrain rows and open the tool with that terrain selected (transiently including a disabled F/G chart without changing saved preferences), so that I land on the right terrain immediately.
10. As an ASL player, I want Railroads movement costs for GLRR/EmRR/ElRR/SuRR from the B32 chart, including printed primary/alternate values and markers, so that the missing Railroad data is available.
11. As an ASL player, I want my terrain bookmarks and PTO/DTO preferences restored on this device and across sessions when saved, using the same Save pattern as SOP topic filters, so that my setup follows my account without overwriting SOP filters.
12. As a signed-out or offline reader, I want the last device copy of TEC preferences to work, with Save disabled, so that the tool still works offline.

## Implementation Decisions

### Data and Railroads rows

- Keep the tracked static dataset `frontend/src/data/asl/terrainEffectsChart.ts` and schema types in `frontend/src/types/terrainChart.ts`; no backend game-data content type.
- Add the B32 Railroad Movement Costs Chart from `backend/data/asl/PDF/railroads_smoke_oritinal_DR_kindling.pdf` (canonical PDF; HTML helper only). Replace the single merged B rule 32 Railroads row with four railroad-type rows: GLRR, EmRR, ElRR, SuRR. Each row keeps B rule `32.`, shared printed fields from the old Railroads row (example `Overlays`, LOS `—/Half-Level/Level-One/Depression`, TEM `FFMO: -1*`, kindle `—`, fortifiable `No Entrench`, notes), and its B32 movement cells with both printed lines preserved (primary line + bracketed alternate line) in every movement column.
- Preserve printed markers on the railroad labels (`GLRR`, `EmRR (D)`, `ElRR (D O)`, `SuRR (D S)`) and add the B32 legend/footnote lines (including `B1`, `h1`, `O`, `p`, `S`, and `Crossing RR hexside...` notes) to the B chart legend/notes. Update B row count/tests/provenance; row IDs use `b-railroads-*`.
- Rule references: add a pure helper mapping a row to its ASL rule reference: explicit chapter-prefixed printed rules such as `D10.` become `D.10`; otherwise `${chartId}.${rule without trailing dot}` (B `13.1` → `B.13.1`, F `1.` → `F.1`, G `2.2` → `G.2.2`). Render Rule# through the existing `RuleContent`/`ruleLinkToken` seam with the system/active module context so links resolve, pop up, navigate, and show unavailable states when a target rule is absent; never hardcode a non-link label.
- Keep PTO/DTO chart kinds; PTO enables G rows, DTO enables F rows; B always included. No hidden row or column visibility in preferences. No PTO conversion behavior.

### Preferences, bookmarks, and saved config

- Replace the old preference shape with `{ pto: boolean, dto: boolean, bookmarks: string[] }` (row IDs). Defaults: `pto: false, dto: false, bookmarks: []`. Normalize unknown/duplicate bookmark IDs away against the dataset and preserve canonical row order or bookmark sort order deterministically.
- Backend membership config shape: replace the top-level misnamed `ignored_tags` with a nested SOP tool key `sop: { hidden_topics: string[] }` (tool-key grouping), and add `terrain_chart: { pto, dto, bookmarks: string[] }` alongside it. Keep existing `bookmarks` and `selected_module_id` behavior and partial-config merge semantics intact; no migration of old `ignored_tags` data is needed pre-production. Validate both nested shapes in `UpdateMembershipConfigRequest` and preserve them in `MembershipConfig::fromArray`/`toArray` (including partial updates such as saving only `terrain_chart` or only `sop`).
- Frontend `MembershipConfig` type gains `sop?: { hidden_topics?: string[] }` and `terrain_chart?: TerrainChartPreferenceState`; update SOP code/tests from `ignored_tags` to `config.sop.hidden_topics` (`content.ts` session seeding, `SystemView` adapters, docs/tests). Add per-System device working state to `readerContext` (alongside `hiddenTopics`), restored for offline/signed-out readers.
- Mirror the SOP preference adapter flow in `SystemView`: effective preferences come from active session → membership `config.terrain_chart` → device `readerContext`; changing PTO/DTO/bookmarks updates the device working copy immediately (no server write); Save calls `membershipStore.updateMembership(systemId, { terrain_chart: state })` and updates the device copy on success. Save is disabled while offline/signed out/no membership, with the same disabled explanation as SOP. Provide a Reset to defaults action; show save success/failure feedback like SOP.
- Remove use of the old `settings.terrainEffectsChart.preferences` localStorage key and its column/hidden-row helpers/tests/docs. No production data migration is required.

### Terrain list and detail surface

- Replace the table surface with master/detail components (e.g. `TerrainChartSurface.vue` composing list/detail) using the same `ToolSurface tool="terrain-chart"` kind, ASL-only toolbar button, Super Search tool entry, and session store/reset lifecycle.
- Controls: list search input with clear/count, PTO toggle, DTO toggle, Save button, and bookmark/reset controls as needed. An explicit user change to PTO/DTO updates working prefs immediately; search never mutates prefs.
- List: persistent on the left in wide containers; full-width on narrow containers. Ordering: bookmarked rows first alphabetically by label (case-insensitive; tie-break chart B→F→G/source order), then remaining eligible rows alphabetically. Each row shows chart badge, printed label with concealment/rally styling, and a bookmark toggle; selected row is visually and programmatically (`aria-current`/selected state) indicated. Search filters eligible rows by label/rule/crossRef with the existing ranking rules; empty/no-match states and disabled F/G chart hint buttons remain (enabling a chart is explicit preference update). Rows from disabled charts are hidden from the list.
- Detail: shows selected terrain identity (chart badge, label with flags, `crossRef`, Rule# link, example), grouped fields for Identity, Fire/LOS, MF Entrance Costs, MP Entrance Costs, Miscellaneous/Notes using the canonical column metadata/labels; non-empty cell text rendered with `whitespace-pre-line`; empty cells omitted or clearly blank. A bookmark toggle is available in detail. On narrow containers selecting a row shows the full-width detail with a Back button returning to the list; on wide containers list and detail are side by side with independent scrolling.
- Legend/notes disclosure remains available (collapsed by default, accessible toggle) and renders active charts' legend/notes.
- Super Search published `Terrain` group remains one entry per terrain row across B/F/G regardless of prefs; selecting opens the tool with that row selected, clears list search, and transiently reveals its F/G chart if disabled at the time (view-only override, never mutating saved prefs). Use the selected row in the list/detail; no table row scrolling/highlighting required. Transient reveal resets on preference change/close/reset.
- Remove the table-only UX (column selector, hidden rows, table hover/striping, horizontal table scroll, table settings popover). Keep touch targets ≥28px, dark theme tokens, component container queries (no viewport breakpoints), and accessible labels/states.

## Testing Decisions

- Pure data tests: B32 Railroads rows (4 rows, labels/markers, primary + bracketed movement values, shared fields, legends/notes), row counts/IDs/cell completeness, rule-reference mapping (B/F/G/D cases), preferences normalize/default/toggle bookmark/filter search/bookmark-first ordering, published entries.
- Backend tests: membership config round-trip/merge preserves `terrain_chart` and other keys; request validation accepts valid `terrain_chart` shapes and rejects invalid ones.
- Frontend store/component tests: readerContext device persistence; SystemView adapter/save/offline disable; list search/ordering/bookmarks/PTO-DTO hints; detail grouping/flags/multi-line/empty states/RuleContent link hooks/popups delegation; mobile Back vs wide split classes/container queries; Super Search selection/transient reveal/no saved-pref mutation; Reset/Save; no table/column-selector remnants; full frontend checks (tests, type-check, lint, build) and backend tests because backend files change.
- Update docs (`docs/reference/frontend/asl-terrain-chart.md`, `frontend.md`, `ui-shell.md`, `stores.md`, `types.md`, `docs/reference/backend.md` if membership config documented) and `.scratch/next-features.md` (remove the old TEC Railroads merged-cell follow-up; note detail-browser/saved-config state).

## Out of Scope

- PTO conversion behavior, interactive terrain-cost lookup/calculation, per-terrain cross-chart equivalence, editing chart data.
- Full save-game/scenario record architecture (membership config + device copy is sufficient now; shape stays serializable for later Save-game sections).
- Changing Tank Tool/vehicle browser; only reuse its master/detail interaction patterns.
- Retaining the old table UI, column selector, hidden-row state, or the old localStorage preferences key.

## Resolved Decisions

- Terrain detail browser replaces the table; one terrain detail at a time.
- Persistent searchable list left / detail right on wide; full-width list/detail with Back on narrow.
- Bookmarks shown first alphabetically; star toggles bookmark; PTO/DTO filter list; no column selector and no hidden rows.
- Preferences are `{ pto, dto, bookmarks }`, stored in membership `config.terrain_chart` alongside SOP settings nested under `config.sop.hidden_topics` (replacing `ignored_tags`), with device copy in `reader.context` and SOP-style Save button.
- Rule# is a real rule link with popups/navigation; Railroads rows come from the B32 PDF.
