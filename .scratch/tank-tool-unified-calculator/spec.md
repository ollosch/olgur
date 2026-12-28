# Unified Tank Tool Calculator, Searchable Unit Pickers, And Merged Tool Toolbars

Status: complete
Type: spec
Date: 2026-12-28
Source: Grilling session settling the Tank Tool unified calculator, searchable unit pickers, Reference list behaviour, reference quick actions, and merged tool toolbars.

## Problem Statement

The ASL Tank Tool works, but its UX wastes space and separates related calculations:

- The `Kill Matrix` and `To Hit` tabs are separate entities even though players usually want one answer. The Kill Matrix always includes To Hit and cannot show pure To Kill probability given a hit; the To Hit tab shows all weapon profile fields even when a vehicle/ordnance is selected and already provides them.
- The Attack conditions controls expose Moving, Defensive First Fire, and three MP options separately, plus large always-expanded `Other` modifier groups. The weapon profile fields (calibre, barrel, gun/turret type, weapon kind, TH colour) take a lot of vertical space when derived from the selected unit.
- Attacker and target selection use native `<select>` controls with roughly 700 unit entries, which is slow and awkward to search.
- The Reference list shows all ~700 units by default, and its type/nation filters also restrict search results, so a player browsing one nation cannot search for another nation's unit without clearing filters.
- Every tool surface has a separate 48px header row above its own top control row, wasting vertical space in every tool.
- The Reference tab has no quick way to send a unit directly into the calculator as firer or target.

## Solution

- Merge each tool's `ToolSurface` title/pin/close header into that tool's existing first control row across SOP, Table, Terrain Effects Chart, Formation Manager, and Tank Tool.
- Replace the Tank Tool's three tabs with a default `Reference` view and one `Calculator` toggle in the merged toolbar. Remove the old tab row and tab ids.
- Give the Reference view empty-by-default browse behaviour: show no unit list until a search query or a type/nation filter is entered; make non-empty search ignore filters; replace All/Vehicles/Ordnance with a Vehicles/Ordnance toggle-off filter; keep Reference detail layout intact while tightening only toolbar/list chrome.
- Add two icon quick-action buttons to every Reference unit row and detail header: set as firer and set as target, updating calculator selection and opening Calculator (target disabled for ordnance).
- Replace the giant native unit selects with two independent search-as-you-type `TankUnitPicker` controls sharing one component, matching unit name only with exact → prefix → contains ranking, keyboard navigation, clear selection, and ARIA combobox/listbox semantics.
- Build one unified Calculator with a 2/3 controls left + 1/3 output right split at ≥720px container width and output stacked above controls on narrow widths:
  - Pure To Kill mode is the default (`Include To Hit` off): attacker, target vehicle, range, ammo, Hull Down toggle; results conditioned on a hit; To Hit condition controls hidden.
  - Enabling `Include To Hit` reveals the collapsible weapon profile, Attack conditions, To Hit results, and combined per-shot kill probabilities while preserving all inputs when toggled off.
  - Weapon profile is collapsed to a one-line derived summary for selected units and auto-expanded for manual profiles; Ammo stays a primary control.
  - Attack conditions keep core controls visible, collapse both `Other firer modifiers` and `Other target modifiers` groups with active-count badges, and combine Moving/MP options into `Moving` plus `≤1` / `≤3` chips (removing the separate Defensive First Fire and Other MP controls while preserving engine semantics).
  - Result cards keep the facing-card layout with hull/turret tiles and Any aspect; remove the top-right TK# badge and PER SHOT/Given hit text in favour of a big headline percentage plus `TK# n (given-hit %)` line; keep band colours/pattern chips and collapsed legend; details open on tile selection.
- Preserve calculation correctness, To Hit exception guard/refusal, warnings, validation-report coverage, accessibility/touch targets, container-query responsiveness, and session-only state/reset expectations. Defer bookmarks/favourites.

## User Stories

1. As an ASL player, I want each tool's title and pin/close controls integrated into its top control row, so that the tool does not waste a full row of vertical space.
2. As an ASL player, I want the Tank Tool to open on Reference by default, so that I can look up a unit without first dismissing a calculator surface.
3. As an ASL player, I want one Calculator toggle in the Tank Tool toolbar, so that I can show or hide the calculator without a tab row.
4. As an ASL player, I want Reference and Calculator to keep their own state when I switch between them, so that I do not lose selections or search state.
5. As an ASL player, I want the Reference list to stay empty until I search or choose a filter, so that I am not confronted with hundreds of units at once.
6. As an ASL player, I want Vehicles and Ordnance as toggle-off filters without an All button, so that I can narrow the browse list and clear the filter by pressing the active one again.
7. As an ASL player, I want a non-empty search to search all units by name and ignore active filters, so that a selected nation filter does not hide a unit I am searching for.
8. As an ASL player, I want clearing a search to restore my filtered browse list, so that my filters are not lost while searching.
9. As an ASL player, I want to set any Reference unit as firer or target with two icon buttons, so that I can jump straight from browsing to a calculation.
10. As an ASL player, I want target quick-action disabled on ordnance, so that I cannot select an invalid target.
11. As an ASL player, I want Attacker and Target search-as-you-type pickers matching name only, so that I can select from hundreds of units quickly by typing.
12. As an ASL player, I want picker results ranked exact, prefix, then contains, with counter thumbnail, name, and nation/type metadata, so that the right unit is easy to identify.
13. As an ASL player, I want keyboard navigation, clear selection, empty/no-results state, and proper combobox/listbox ARIA on pickers, so that they work with keyboard and assistive technology.
14. As an ASL player, I want the selected unit to remain visible when the picker is closed and even if it is not in the current option list, so that selection is never ambiguous.
15. As an ASL player, I want pure To Kill calculation by default with only attacker, target vehicle, range, ammo, and Hull Down, so that I can quickly see kill probability given a hit.
16. As an ASL player, I want Hull Down available in pure To Kill mode, so that turret-only hit location is handled for hull-down walls/positions.
17. As an ASL player, I want Hull/Turret card percentages to be pure kill-given-hit probabilities and Any aspect weighted with a clearly captioned neutral default To Hit#, so that pure To Kill does not depend on hidden To Hit modifier inputs.
18. As an ASL player, I want one `Include To Hit` toggle that reveals To Hit conditions and combined results, so that I can opt into the full attack calculation without a separate tab.
19. As an ASL player, I want To Hit to keep working without a target vehicle (manual/unusable profile plus manual target type/size) while To Kill is unavailable, so that To Hit-only questions still work.
20. As an ASL player, I want target type/size derived and hidden when a target vehicle is selected, so that I do not see redundant manual target controls.
21. As an ASL player, I want a collapsible Weapon profile with a one-line derived summary for selected units, so that derived calibre/barrel/gun type/stabilized/TH colour do not consume space unless I need to inspect or override them.
22. As an ASL player, I want the manual profile to start expanded and show override/reset state, so that manual inputs and derived overrides remain transparent.
23. As an ASL player, I want Attack conditions to combine Moving, Defensive First Fire, and MP restrictions into Moving plus ≤1/≤3 chips, so that mutually related controls are compact and clear.
24. As an ASL player, I want the long `Other firer modifiers` and `Other target modifiers` groups collapsed with active-count badges, so that common modifiers stay visible while uncommon ones don't dominate the panel.
25. As an ASL player, I want facing cards with a big headline percentage and `TK# n (given-hit %)`, so that cards are compact and both combined and conditional values are readable.
26. As an ASL player, I want the big headline percentage to be combined per-shot when Include To Hit is on and equal to given-hit when off, so that the headline always means the current mode's primary answer.
27. As an ASL player, I want Any-aspect cards to show given-hit percentage separately when Include To Hit is on, so that the missing single TK# does not hide the conditional value.
28. As an ASL player, I want the always-visible legend and unavailable-ammo explanatory note removed/collapsed, so that controls and results use less space.
29. As an ASL player, I want output above controls on narrow panels and controls left/output right on wide containers, so that results are visible without scrolling past all controls.
30. As an ASL player, I want existing disabled reasons, exception refusal, warnings, calculation breakdown, threshold details, colour/pattern encoding, touch targets, and ARIA behaviour preserved, so that the UX rework does not regress correctness or accessibility.
31. As an ASL player, I want bookmarks for scenario unit comparisons recorded as a future nice-to-have, so that repeated lookups can later be one click without expanding this pass.
32. As a maintainer, I want Reference search/filter, picker, calculator, store, and component tests plus docs/glossary updated, so that the new UX is verifiable and discoverable.

## Implementation Decisions

### Shared merged tool toolbar

- `ToolSurface` no longer renders a standalone 48px title/pin/close header row. Each tool's own top row hosts a truncated tool title, its controls, and pin/close in one integrated toolbar.
- Preserve existing `*-panel-header`, `*-panel-title`, and `*-panel-controls` test hooks; the title may be visually hidden (`sr-only`) when it cannot fit while remaining accessible.
- Integrations:
  - SOP: title + search + settings + pin/close.
  - Terrain Chart: title + search + PTO/DTO/Reset/Save + pin/close.
  - Formation Manager: title + roster status/settings/Clear Done/Save + pin/close.
  - Table: title + pin/close in one row; keep the document title content and avoid adding a separate header line above it.
  - Tank Tool: title + Calculator toggle/view controls + pin/close; Reference search/filter controls merge into the same row in Reference view.
- Row stays single-line when it fits and wraps only when the container is too narrow. Container-query responsiveness and compact minimum-width reachability are preserved.

### Tank Tool view structure and state

- Remove the `Reference` / `Kill Matrix` / `To Hit` tab row and old tab ids.
- Default view is `Reference`. One `Calculator` toggle shows/hides the Calculator view; turning it on hides Reference, turning it off returns to Reference; both preserve state; reset hides Calculator.
- Replace separate `killMatrix` and `toHit` state with one unified session-only calculator state. Inputs survive toggle/view switches; System switch/unmount resets everything. No localStorage/IndexedDB/API persistence.
- Reference state type filter changes from `'all' | 'vehicle' | 'ordnance'` to `'vehicle' | 'ordnance' | null`.

### Reference tab

- Default (empty query and no type/nation filter) shows no units, only a hint to search or choose a filter. The result count is hidden in this default state.
- Type filters are `Vehicles` and `Ordnance` as a single-select toggle-off group (`aria-pressed`), with no `All`. Clicking the active type clears it; click the other switches. Nation filter remains.
- Non-empty search ignores both type and nation filters and searches all units by name (debounced; exact → prefix → contains → alphabetical by name/nation/id). Clearing search restores the filtered browse list with filters still set.
- Empty messages distinguish no data, default prompt, no search matches, and no filter matches.
- Density pass tightens top controls/list padding only; Reference unit detail layout/content stays intact.
- Every unit row and detail header gets two icon buttons: set as firer and set as target. They update calculator selection and open Calculator. Target is disabled on ordnance with an accessible reason; firer remains available. Buttons do not trigger row selection.

### Searchable unit pickers

- Add one shared `TankUnitPicker` component used by two independent picker controls (Attacker and Target).
- Immediate search-as-you-type (no debounce) matching unit name only, case-insensitive, trimmed; rank exact → prefix → contains → alphabetical/stable.
- Rows show counter thumbnail, name, and nation/type metadata for disambiguation (metadata is not searchable).
- Anchored dropdown listbox with combobox/listbox ARIA, keyboard navigation (open/arrows/Enter/Escape/Tab), clear button, empty/no-results state, touch-friendly rows, result count, disabled/reason support, optional null/manual option, and selected unit always visible when closed even if absent from current options.
- Picker eligibility adapts to mode:
  - Pure To Kill mode: attacker options are usable direct-fire attackers only, with no manual profile; target options are vehicles only and target is required.
  - Include To Hit on: attacker options offer manual profile (no unit selected) and all active units; target picker stays vehicles-only and optional. Non-TK-capable selections leave TK unavailable with reasons while To Hit can still calculate.

### Calculator: pure To Kill mode

- Default `Include To Hit` off. Core inputs: Attacker, Target vehicle, Range (hexes), Ammo, Hull Down toggle, Include To Hit toggle.
- Hull Down is available in base mode because it changes hit location (turret-only), not a To Hit DRM.
- To Hit condition controls are hidden in base mode; their state is preserved for when Include To Hit is enabled.
- Conditional kill results use attacker unit, target vehicle, range, ammo, and Hull Down. A neutral default To Hit calculation (normal CE/stationary, no TEM/hindrance, derived from firer/range/ammo) is used only to weight relevant hull/turret hit pairs for `Any aspect`, captioned `Given hit · standard conditions`.
- Pure To Kill card headline percentage equals given-hit TK chance (same as the `TK# n (XX%)` line).

### Calculator: Include To Hit mode

- Toggling Include To Hit on reveals the Weapon profile, Attack conditions, To Hit output, and combined kill results; toggling off hides those controls/outputs but preserves state.
- Output shows Hit %, kill given hit, and combined kill per shot = P(hit) × P(kill | hit).
- To Hit-only still calculates without a target vehicle (manual/unusable profile plus manual target type/size); the TK grid is grayed out/unavailable with `Choose a target vehicle for To Kill`.
- When a target vehicle is selected, target type/size derive from it and manual target type/size controls are hidden.
- Preserve mortar/Area forcing, target picker disable, TH colour derivation/override/requirement, Case G validation, exception guard/refusal, warnings, applied-row breakdown, and disabled reasons.

### Weapon profile

- Collapsible `Weapon profile` section with one-line derived summary always visible (e.g. `75L · T/Gun · Stabilized · Black TH`).
- Collapsed by default when a unit is selected; expands to Calibre, Barrel, Gun type, Stabilized, Weapon kind, TH colour, override banner/reset; manual profile starts expanded.
- Ammo stays a primary top-level control outside the section.
- TH-colour derivation/verify notes live inside the disclosure; warnings still surface outside.

### Attack conditions

- Keep core firing-status/firer/target controls visible. `Other firer modifiers` and `Other target modifiers` collapse by default with active-count badges.
- Replace separate Moving/Defensive First Fire/MP controls as follows: `Moving` toggle; when active, vehicle targets show `≤1` and `≤3` chips next to it (mutually exclusive; none = base Case J; selecting one implies Defensive First Fire); moving infantry shows FFNAM/FFMO next to Moving. Remove the separate DFF button and `Other` MP option from the UI. Internally, Moving sets `defensiveFirstFire` so engine rules remain correct.
- Preserve disabled reasons and mutual exclusions.

### Results presentation

- Layout uses 2/3 controls left + fixed `w-80` output right at `@min-[720px]` container width; below 720px output stacks above controls.
- Keep three compact facing cards (Front/Side/Rear), each with hull/turret tiles and Any aspect card, selecting a cell reveals details; keep probability band colours/patterns and threshold chips; move legend/assumptions into a collapsed disclosure.
- Card anatomy: aspect name, big headline %, `TK# n (given-hit %)` line, threshold chips. Remove top-right TK# badge and `PER SHOT` / `Given hit` labels.
- Big headline % = combined per-shot when Include To Hit is on; = given-hit TK chance when off.
- Any-aspect card has no single TK#: headline only when To Hit is off; adds small `Given hit Y%` when To Hit is on.
- Remove the unavailable-ammo explanatory note; keep disabled ammo chips with title/aria reasons.
- Details panel shows full To Hit/To Kill/threshold breakdown and warnings for selected cell/aspect with existing refusal states.

### Deferred

- Bookmarks for scenario unit comparisons (stored like SOP topic filters) are a nice-to-have at the end of the list; not implemented in this pass.

## Testing Decisions

- Test external user-visible behaviour and existing seams, not implementation details.
- Shared toolbar tests cover each tool surface rendering title+controls+pin/close in one row, pin/close behaviour, narrow wrapping/accessibility hooks, and no standalone header row.
- Reference tests cover default empty prompt, Vehicles/Ordnance toggle-off, filter-only browse, search ignoring filters, clear-search restoring filters, counts, no-results copy, quick actions (firer/target/open Calculator/ordnance target disabled/no row selection), and existing search/counter/detail tests adapted to the new default.
- Picker tests cover name-only exact/prefix/contains ranking, metadata display, keyboard navigation, clear, null/manual option, selected visibility when filtered out, disabled state/reason, ARIA combobox/listbox, empty/no-results, and outside-click close.
- Calculator tests cover pure To Kill mode, Include To Hit toggle/state preservation, neutral Any-aspect caption/weighting, picker eligibility by mode, Hull Down base mode, collapsible profile summary/manual/override reset, conditions Moving/DFF/MP simplification and collapsed Other groups with active counts, card anatomy in both modes, Any-aspect copy, details/breakdown/warnings/exception refusal, To Hit-only without target, target type/size deriving/hiding, responsive layout hooks, and accessibility/touch hooks.
- Store tests cover unified state defaults, toggle/view persistence, session-only storage, reset semantics, and removed old tab state.
- Full frontend `test:unit -- --run`, `type-check`, and `lint` must pass. If backend/schema-adjacent changes occur, run `docker exec olgur-workspace-1 composer test`; this feature is frontend-only unless shared data contracts change.

## Out of Scope

- Changing To Hit/To Kill calculation math, exception guard, or validation report coverage.
- Bookmarks/favourites persistence (deferred nice-to-have).
- Further visual/detail tuning beyond the captured decisions; revisit after use.
- Redesigning Reference unit detail content layout (only toolbar/list density and quick actions).
- Backend/API/schema/import changes, other game systems, or table helper features.
- Re-adding retired table helper/picker UI.

## Further Notes

- All grilling questions for this pass are settled; no further interview is needed for implementation.
- Key current docs to update: `docs/reference/frontend/asl-tank-tool.md`, shared shell/store docs affected by merged toolbars and view toggle, and `GLOSSARY.md` domain terms (`Tank Tool`, `Given hit`, `Per shot`, `Any aspect`).
- The old `Kill Matrix`/`To Hit` tabs are replaced by the unified Calculator; engine/data modules (`tankToHit.ts`, `toKill.ts`, `toHitExceptions.ts`, etc.) remain the calculation source of truth.
- Bookmarks follow the same storage approach as SOP topic filters, but are postponed.
