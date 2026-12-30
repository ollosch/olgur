# Search Modes, Matching Rules, Tool Providers, And Global Shortcuts

Status: ready-for-agent
Type: spec
Date: 2026-12-30
Source: Owner grilling session on 2026-12-30 (questions Q2, and features F03, F10, F13, F15, F16, F17).

## Problem Statement

Search behavior is inconsistent and the left-panel Index tab duplicates Super Search. Index entries match definitions as well as terms, every search surface is always case-insensitive, the Tank Tool never publishes vehicles/ordnance into Super Search, and acronym popups always say "See rules" even for a single reference.

Global shortcuts are hardcoded and incomplete: `i`/`t` toggle left-panel tabs, there is no `c` (chapters/tree), no Super Search content scopes, and no number-row quickslots. Tables already reopen the last selected Table and offer an inline searchable picker; the remaining gap for tables is quick access via shortcuts/quickslots.

## Solution

Use one shared search-matching contract (lowercase query = case-insensitive; any uppercase letter = case-sensitive) and make Index entry search term-only everywhere. Remove the left Index tab and move index browse/search into Super Search's index-only scope with letter buttons. Add content scopes `i` (Index only), `t` (Tables + Tools), `u` (units only, provider-declared), and `f`/`Ctrl K` (all), with tools declaring search intents instead of core knowing ASL. Publish Tank Tool Vehicles/Ordnance groups. Fix acronym popup singular/plural copy. Define the fixed global shortcuts and per-System number-row quickslots stored in membership preferences.

## Implementation Decisions

### Shared matching (F03, F16)

- Index entry matching uses `term` only everywhere (Super Search, Index scope, Index entry picker). Definitions are still displayed in results, but never ranked or searched; remove definition-match snippets and the `matchDefinitions` split.
- One shared pure matching helper owns the case rule: a trimmed query with no uppercase letters matches case-insensitively; a query containing at least one uppercase letter matches case-sensitively. Apply it in `lib/search.ts` (all built-in kinds, tools, published groups), `lib/tableSearch.ts`, `lib/sopContent.ts`, `lib/asl/units.ts`, and `lib/terrainChart.ts`.
- Acronym `{{A:...}}` lookup keeps its exact-term map behavior; it is not a text search.
- Existing ranking order, result cap/show-all behavior, active-module/visibility filtering, and tool-published groups stay unchanged.

### Index mode and left panel (Q2)

- Remove the left-panel Index tab (`IndexTab.vue` and its tab entry). Left-panel tabs are Tree, Bookmarks, History.
- Super Search gains a scope state. Index scope (`i`) shows the letter bar under the search input when the trimmed query is empty: letters come from visible top-level active entries; selecting a letter lists top-level entries starting with that letter (cap 50 + "more…"). Typing searches active visible Index entries with term-only matching. Results use the existing hierarchical `IndexEntryResult` (children expansion, module label, See also).
- Super Search scope resets to `all` when the overlay closes; opening via a shortcut selects that scope.

### Super Search scopes and tool intents (F10)

- Scopes:
  - `all` (`f` or `Ctrl/Cmd+K`, toolbar search): all built-in groups plus tool entries and tool-published groups in the existing group order.
  - `index` (`i`): Index entries only, with letter bar.
  - `tables-tools` (`t`): Tables, Sequence of Play, and Tools entries only; excludes tool-published `tool-entry` groups (for example TEC Terrain, Tank vehicles/ordnance), Index entries, and Rules.
  - `units` (`u`): only tool-published groups from providers that declare a unit search intent.
- Extend the tool search provider descriptor with an optional declared search intent (for now `units`). The registry exposes available intents and only includes intent-matching published groups for the unit scope. Core never imports ASL/Tank to decide availability.
- `u` is unavailable (no-op) when no active provider declares the unit intent. BCS formations are not units and are not searchable.

### Tank Tool units (F15)

- The Tank Tool provider publishes Vehicles and Ordnance groups from `contentStore.activeVehicles` / `activeOrdnance` (active-scope slug resolution), matching unit name through the shared matcher.
- A published unit result opens the Tank Tool Reference on that vehicle/ordnance unit; tool-entry target ids are stable per unit.
- Update `docs/reference/frontend.md` and `docs/reference/frontend/asl-tank-tool.md` to remove "publishes no rows / no vehicle or ordnance rows" statements.

### Acronym popup (F17)

- Only visible top-level active Index entries are shown (nested entries stay excluded; no ancestor path).
- Rule reference label is `See rule:` when there is exactly one `rule_refs` entry and `See rules:` for more than one.

### Fixed global shortcuts (F10)

- `b` — open/toggle left-panel Bookmarks view.
- `c` — open/toggle left-panel Tree view (Chapters).
- `f` or `Ctrl/Cmd+K` — open Super Search in `all` scope.
- `h` — open/toggle left-panel History view.
- `i` — open Super Search in `index` scope.
- `s` — toggle SOP (existing modal allowance preserved).
- `t` — open Super Search in `tables-tools` scope.
- `u` — open Super Search in `units` scope when available, otherwise no-op.
- Keep existing input/modifier/modal suppression and `Escape` handling.

### Quickslots (F10, F13)

- Quickslots are number-row keys `0`–`9` bound per System to one System resource (a Tool or a specific Table). Stored in **Membership preferences** under `memberships.config.quickslots`, so they sync across devices.
- Config shape: `quickslots: { [digit]: { type: 'tool' | 'table', target: string } }` where tool target is the tool id and table target is the stable table slug; at most 10 entries, valid digit keys, string bounds. Backend validates and round-trips it in `MembershipConfig` / `UpdateMembershipConfigRequest`; frontend reads/writes it through the existing membership-config PATCH seam.
- Pressing an unblocked digit opens the bound resource; if that resource is already the open tool surface, it toggles closed. Unavailable/missing targets are no-ops (no hover note or info modal now).
- Table behavior already exists: the Tables toolbar button reopens the remembered Table or first active Table and hosts the inline searchable TablePicker. No new Table panel UI is built; quickslots add direct access.

## Testing Decisions

- Matching tests for lowercase vs uppercase queries across `search`, `tableSearch`, `sopContent`, `terrainChart`, and `asl/units`; Index definition match tests removed/updated to assert definitions are not searched.
- Super Search component tests for `all`/`index`/`tables-tools`/`units` scopes, letter browsing, hierarchical Index results, reset-on-close, and `u` no-op when unavailable.
- Provider tests: intent declaration/exposure, Tank `publishedGroups`, unit action opening/selecting the tank unit, TEC excluded from `units`, tool-published groups excluded from `tables-tools`.
- Acronym popup tests for singular/plural and root-only behavior.
- Shortcut tests for `b`, `c`, `f`, `Ctrl/Cmd+K`, `h`, `i`, `s`, `t`, `u` including suppression guards.
- Backend membership-config feature tests for quickslots validation/round-trip; frontend membership/store and shortcut dispatch tests for quickslot open/toggle/no-op.
- Update frontend/backend reference docs (search behavior, filters, shortcuts, membership config, Tank Tool publishing). Run frontend type-check/lint/Vitest and `docker exec olgur-workspace-1 composer test`.

## Out of Scope

- Server-side search.
- Shortcut help/info modal, unavailable-tool hover notes, and quickslot assignment UI (later).
- Per-user remapping of fixed keys.
- Searching BCS formation rosters as units.
- Draft/other new search providers.

## Further Notes

- Owner decision: `i` is index-only, `t` is tables+tools only, `u` is units only; `f`/`Ctrl K` is all. `u` is disabled/no-op when there are no units, with no hover note for now.
- Q6 live Formation Manager sharing is dropped and unrelated.
