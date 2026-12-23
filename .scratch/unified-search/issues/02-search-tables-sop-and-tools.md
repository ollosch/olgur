# 02: Search Tables, Sequence of Play, and tool names

**What to build:** The unified search module and search surfaces include active Table names/slugs, the active Sequence of Play title/name, and current tool-surface names, with selecting each result performing its existing navigation action.

**Blocked by:** 01 — Unified Rule and Index search across surfaces

**Status:** resolved

- [x] Search includes active Table names and slugs, resolved across active Modules with selected-Module overrides, and selecting a result opens that Table in the shared tool surface.
- [x] Search includes the active Sequence of Play title/name and selecting it opens the Sequence of Play surface.
- [x] Search includes current tool-surface names such as Tables and Sequence of Play, and selecting a tool result performs the same action as its toolbar entry.
- [x] Results are grouped by kind in a fixed order with empty groups omitted; ranking and paging use the shared search-module policy.
- [x] Inactive Modules and Game data without a search surface (for example ordnance and vehicles) remain excluded.
- [x] The result shape remains generic for future tool-contributed entries; no tool-indexing registry or schema is introduced.
- [x] Tests cover Table/SOP/tool-name matching, selected-Module override, grouping, caps, and selection navigation.
- [x] Frontend tests, type-check, and lint pass.

## Approach

- Extended the pure `frontend/src/lib/search.ts` module with `table`, `sop`, and `tool` result kinds, fixed order Rules → Index entries → Tables → Sequence of Play → Tools (empty omitted), discriminated targets (`tableId`/`moduleId`, `sopId`, `toolId`), and a generic `SearchTool` input (`id`, `label`, searchable `names`, `target`) without adding a registry.
- Added shared ranking helpers `rankTableMatches`, `rankSopMatch`, and `rankToolMatches`: Tables match name/slug; SOP matches record name, content title, and `SOP`/`Sequence of Play` aliases; Tools match label/searchable names. All use `rankMatchLower` best-rank across fields with alphabetical label tie-breaking, defensive `type` checks, and active-Module filtering. Shared caps/show-all apply through the existing group loop.
- `GlobalSearchOverlay.vue` feeds `contentStore.activeTables`, `contentStore.activeSop`, and toolbar tool entries that exist only when their toolbar entries exist. It renders all five groups in fixed order, keeps existing Rule/Index rendering and Enter/empty states, adds click/Enter selection for Table/SOP/Tool rows, and dispatches: Table → `openTable`, SOP → `openSop`, Tables tool → shared picker, SOP tool → `toggleSop`, closing the overlay.
- Moved Tables picker open state into `gameDataPanel` (`tablePickerOpen`, `openTablePicker`, `closeTablePicker`, `setTablePickerOpen`) and added `openSop` (open SOP, clear open Table). `SystemHeader` uses the shared state and resets it on unmount; `SystemView` resets it on System change; one-tool-at-a-time behavior stays intact.
- Updated `docs/reference/frontend.md`, `docs/reference/frontend/ui-shell.md`, and `docs/reference/frontend/stores.md`.

## Result

- Unified search now finds Rules, Index entries, active Tables (name/slug, selected-Module override), the active SOP (title/name/aliases), and current toolbar tool names, with shared grouping, ranking, caps, and show-all.
- Table/SOP/Tool selection performs the same outcome as the corresponding toolbar action (`openTable`, `openSop`, Tables picker, `toggleSop`) and closes the overlay.
- Added pure tests in `search.spec.ts`, overlay integration tests in `globalSearchOverlay.spec.ts`, and store/header tests in `gameDataPanel.spec.ts` and `SystemHeader.spec.ts`; vehicles, ordnance, inactive Modules, and Table body/notes remain excluded.

## Comments

- Checks: `cd frontend && bunx vitest --run` (1255 passed), `cd frontend && bun run type-check`, `cd frontend && bun run lint`.
- No backend changes; no tool-indexing registry or Table/vehicle/ordnance body search was added.
- Unrelated pre-existing working-tree changes in `useRuleDelegation.ts`, `useRuleDelegation.spec.ts`, `SystemView.spec.ts`, and the acronym hunk of `ui-shell.md` were preserved untouched.
