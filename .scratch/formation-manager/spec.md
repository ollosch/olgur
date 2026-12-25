# BCS Formation Manager — first cut

Status: ready-for-agent
Type: spec
Date: 2026-12-25
Source: discussion on Scenarios/Save games and BCS Formation Manager, with review of BCS Arracourt formation data, BCS formation rules (1.3, 1.7, 1.8, 3.1.c, 5.4), and the retired Formation Manager in git history

## Problem Statement

A BCS player setting up and playing an Arracourt scenario needs one place to record the formations and units that are in play and their current formation state: unit steps, waiting arrivals, eliminated units, independent assignments, artillery points, Support, MSR status, Prepared Defense, Fatigue, and Done markers. Today the app has no active Formation Manager, and the existing BCS formation roster data is not imported into the app.

The immediate need is deliberately smaller than a full game engine or scenario system: the player selects formations and units manually from the module's formation data, rearranges units and pools between formations, edits state, and has one reliable way to save and later load that state.

## Solution

Restore the BCS Formation Manager as a System Tool, reusing the good interaction patterns and pure logic from the retired Formation Manager in git history and adapting them to the current architecture. It is opened from the shared responsive tool surface, presents the active module's formation roster grouped by side, lets the player manage in-play/waiting/eliminated units and reassign independent units, Support, and artillery points, and explicitly saves the state to one server-side slot per user and module. Opening the Formation Manager loads that saved state. Scenario files, multiple named save slots, file export, and offline synchronization remain deferred.

## User Stories

1. As a BCS player, I want to open the Formation Manager from the System toolbar when the active module supplies formation data, so that I can track my scenario setup in the app.
2. As a BCS player, I want the Formation Manager to open in the existing shared right-panel/full-screen modal tool surface with pinning and resizing, so that it works on both small and large screens.
3. As a BCS player, I want to see Allied and German panels side by side with the selected formation's detail in the opposite panel, so that I can track both sides quickly during play.
4. As a BCS player, I want to see the sides, formations, and units supplied by the active module's formation data, so that I do not have to re-type unit names.
5. As a BCS player, I want to add a formation to the in-play set from the module roster, so that only the formations in my scenario are tracked.
6. As a BCS player, I want to remove a formation from the in-play set, so that unused formations do not clutter the tracker.
7. As a BCS player, I want a newly added formation to hold all of its intrinsic units, with units initially in play at their roster step values, so that setup starts from the scenario data.
8. As a BCS player, I want to mark units of a formation as waiting to arrive on a later turn and hide them from the formation view and step totals until I move them into play, while the Manager still holds them, so that reinforcements do not clutter the current formation view.
9. As a BCS player, I want to move a waiting unit into play when it arrives, so that it appears in the formation view with its current steps.
10. As a BCS player, I want to move an in-play unit back to waiting if I corrected it by mistake, so that its state is not lost.
11. As a BCS player, I want to adjust each in-play unit's current steps with increment/decrement controls, so that I can track losses and recoveries without typing.
12. As a BCS player, I want to set a formation's Fatigue to Fresh or Fat-0 through Fat-4, so that I can track the formation fatigue level.
13. As a BCS player, I want to toggle a formation's Prepared Defense status, so that I can track whether that marker is present.
14. As a BCS player, I want to set a formation's MSR status to Complete, Blocked Level 1, or Blocked Level 2, so that I can track the MSR marker.
15. As a BCS player, I want to toggle a formation's Done marker and clear all Done markers with a confirmation, so that I can track activation completion.
16. As a BCS player, I want to assign Support units from a formation's own units or its assigned independent units, so that I can track BCS Support and its steps.
17. As a BCS player, I want a Support unit to be assignable to only one formation at a time, so that support is never double-counted.
18. As a BCS player, I want to see each side's independent units separately from formations, so that they are not mistaken for intrinsic units.
19. As a BCS player, I want to move an independent unit from unassigned to a formation, from one formation to another, or back to unassigned, so that its assignment is always clear and never duplicated.
20. As a BCS player, I want moving or unassigning an independent unit to remove it from the old formation's Support if it was there, so that Support never references a unit belonging elsewhere.
21. As a BCS player, I want moving or unassigning an independent unit to preserve its step state, so that reassignment does not reset losses.
22. As a BCS player, I want a per-side unassigned artillery point pool and per-formation artillery point counts, so that artillery points can be unassigned from one formation and assigned to another without losing or duplicating points.
23. As a BCS player, I want to unassign an artillery point from a formation back to the side pool and assign it from the pool to any formation on that side, so that reassignment is explicit.
24. As a BCS player, I want removing a formation from play to return its artillery points to the side pool and unassign its independent units, so that tracked resources are not lost.
25. As a BCS player, I want a Dead Pool listing all eliminated units per side, so that I can see every eliminated intrinsic or independent unit in one place.
26. As a BCS player, I want eliminating a unit to happen when its steps reach zero, and restoring steps above zero to remove it from the Dead Pool, so that the Dead Pool stays a derived list rather than separate duplicated state.
27. As a BCS player, I want to see unit and formation step totals and unit step pips on formation tiles, so that I can read the board state at a glance.
28. As a BCS player, I want all state controls to work with buttons, selects, pickers, and steppers rather than requiring typed input, so that the tool is usable at the game table.
29. As a BCS player, I want an explicit Save button that writes the current state to my server slot, so that I control when state is persisted.
30. As a BCS player, I want a clear saved/unsaved/saving/error indicator, so that I always know whether my current state is on the server.
31. As a BCS player, I want opening the Formation Manager to load my saved state for the active module automatically, so that I resume where I left off.
32. As a BCS player, I want saving to overwrite the single current slot for this user and module, so that I do not have to manage slots yet.
33. As a BCS player, I want one saved state per module for my user, so that switching the selected module loads that module's own state rather than mixing formation data.
34. As a BCS player, I want unsaved edits to remain in memory while I keep using the current system session, so that closing and reopening the panel does not lose my work.
35. As a BCS player, I want a page reload or System exit to discard unsaved working state rather than silently writing it to the server, so that only explicit saves persist.
36. As an offline or signed-out reader, I want the Formation Manager to open with the cached formation roster and let me edit state in memory, while clearly disabling Save/load because server persistence is unavailable; I do not want a false "saved" success or a hidden offline queue.
37. As a BCS player, I want Save/load errors to be shown without silently discarding my in-memory working state, so that a network failure does not destroy edits.
38. As a BCS player, I want a saved state that references a formation or unit no longer present in the active module data to load the valid parts and show a warning about skipped entries, rather than crashing.
39. As a BCS player, I want a missing saved state to start an empty formation selection with roster independents waiting, so that I can begin setting up a scenario.
40. As a BCS player, I want other users' saved Formation Manager state to be inaccessible to me, so that personal game state stays private.
41. As a BCS player, I want Formation Manager access to require the same module-content access as reading that module, so that unsubscribed users cannot use a module's formation roster data.
42. As a BCS player, I want the SOP viewer and Table surfaces to keep working unchanged and only one tool surface to be open at a time, so that the Formation Manager fits the existing workspace.
43. As a BCS editor, I want formation roster data to live in the existing game-data content pipeline, so that draft editing, release publishing, back-edits, and proofreading work without a separate pipeline.
44. As a BCS player, I want the Formation Manager toolbar entry to appear only when the active browsing scope supplies formation data, so that ASL and other Systems are unaffected.
45. As a BCS player, I want the skip-warning to remain visible until I dismiss it, so that I notice when my saved state does not fully match current module data.

## Implementation Decisions

### Formation data as Module Game data

- Add a `formation` Game data type alongside `sop`, `table`, `ordnance`, and `vehicle`.
- Make the import manifest's existing `formations` key map to the new type, so the import command imports a formation roster through the existing game-data path. The existing draft, release, back-edit, and proofreading pipeline then applies to formation data automatically.
- Augment the BCS Arracourt formation data into a normalized roster record with stable identifiers. The shape is a list containing the roster record:
  - roster: `id`, `name`, `sides`
  - side: `id`, `name`, `formations`, `independents`
  - formation: `id`, `name`, `units`
  - independent unit: `id`, `name`, `steps`
  - unit: `id`, `name`, `steps`
- Convert the existing `Independent` group per side into that side's `independents` list instead of treating it as a formation. Keep all existing unit names and initial step values unchanged. IDs are stable slug-like strings authored in the data; unit IDs must be unique within their side and formation IDs unique within the roster.
- The backend stores the roster content opaquely, as it already does for other game-data types. The frontend owns parsing and validation.
- The active module supplies the formation roster. Resolve a singular active formation roster similarly to the singular SOP rule: selected module first, falling back to the Core module. The Formation Manager toolbar entry is shown only when an active singleton roster exists.

### Reuse the retired Formation Manager

- The retired Formation Manager in git history is the starting reference for interaction patterns and pure roster/state helpers. Restore or adapt its components and helpers where they fit this spec rather than rebuilding the UI from scratch.
- Preserve its good behaviors: Allied/German split panels, formation tiles with step bars/pips, click-to-select detail pane, unit step controls, touch/keyboard-free controls, value picker dialogs for Fatigue/artillery, Done/Clear Done with confirmation, Support selection and support step visibility, unit loss tracking, and dimmed Done presentation.
- Adapt its model to this spec: stable IDs from Game data instead of bundled formation charts, three-state MSR instead of Complete/Blocked boolean, waiting-arrival units, reassignable independent/artillery pools, unit-level derived Dead Pool, and the server single-slot persistence below.
- Do not restore its local IndexedDB scenario library, last-scenario metadata, autosave, or JSON export/import in this cut; those belong to the deferred Scenario/multi-slot/file work.

### Shared tool-state table, single slot

- Add one `tool_states` table, not a table per tool:
  - `id`: ULID primary key
  - `user_id`: foreign key to users, cascade delete
  - `module_id`: foreign key to modules, cascade delete
  - `tool`: string tool id, with the Formation Manager using `formation-manager`
  - `name`: string, defaulting to a sensible current-game label
  - `content`: JSON state document
  - `created_at`, `updated_at`
  - Index on `(user_id, module_id, tool)`; no uniqueness constraint on that tuple yet, so the table is list-capable for future named slots and future tools without a schema change or extra table.
- This is a small persistence table, not the deferred generic Game state/Save section/Tool registry architecture. Keep the API and validation scoped to the Formation Manager; other features reuse the table later if they have comparable bulk state.
- Simple preference or bookmark data (for example base ASL Tank Tool bookmarks) belongs in existing Membership preferences/bookmarks. Scenario-specific tool state (for example bookmarks saved inside a future ASL Scenario or Save game) belongs in `tool_states`. A sidecar saved-state table is only for user-owned tool documents.
- Scope is one state per user, module, and tool. System is implied by module.
- Add authenticated, scoped endpoints:
  - `GET /api/systems/{system}/modules/{module}/formation-manager-state` — returns the current user's saved state resource, or `{ data: null }` when none exists.
  - `PUT /api/systems/{system}/modules/{module}/formation-manager-state` — accepts `{ name?: string, content: object }`, validates the request, and upserts the current user's single state for that module. Overwrites the existing row's content and optionally name; preserves its stable id. Returns the state resource with id, name, content, and timestamps.
- No list, delete, file export/import, or multi-slot endpoints in this cut. The first slot is found by user, module, and tool `formation-manager`; future named slots can add endpoints/UI on the same table.
- Authorization lives in a policy, not the controller. Reading or saving Formation Manager state requires access to the module's released content (System admin or module subscriber/member as defined by existing content access rules); `super_admin` continues to bypass through the global gate hook. Endpoints only ever operate on the authenticated user's own row, so another user's state can never be read or changed by id.
- Persistence is online-only. There is no IndexedDB/localStorage copy, offline write queue, or automatic sync for this feature.

### Formation Manager state document

- State document version `1`:
  - `version`: `1`
  - `sides`: ordered list of side states, each containing `id`, `unassignedArtilleryPoints`, `formations`, and `independents`
  - formation state: `formationId`, `fatigue`, `preparedDefense`, `msrBlockedLevel`, `done`, `artilleryPoints`, `supportUnitIds`, `units`
  - unit state: `unitId`, `status` (`in_play` or `waiting`), `steps`
  - independent state: `unitId`, `status` (`in_play` or `waiting`), `steps`, `assignedFormationId` (string or null)
- Values and defaults:
  - `fatigue`: `fresh`, `0`, `1`, `2`, `3`, `4`; default `0` (Fat-0 is normal; Fresh is better).
  - `preparedDefense`: boolean; default `false`.
  - `msrBlockedLevel`: `0` (Complete), `1` (Blocked Level 1), `2` (Blocked Level 2); default `0`.
  - `done`: boolean; default `false`.
  - `artilleryPoints`: non-negative integer, capped at 5 per formation; default `0`.
  - `unassignedArtilleryPoints`: non-negative integer; default `0`.
  - `steps`: integer from `0` through that unit's roster steps; default is the roster value.
- A selected formation holds all of its intrinsic roster units. Unselected formations are not part of the state and can be added from the roster.
- Newly added formations start with all intrinsic units `in_play` at roster steps, except that the user can move units to `waiting` and back. Waiting units are held in state but omitted from the formation view, formation step totals, Support choices, and Dead Pool; moving a waiting unit into play makes it visible with its stored steps.
- Add independent units model:
  - Every side keeps its roster independent units held in state. New/empty states start them as `waiting`, unassigned, at roster steps; moving one into play makes it available for assignment and Support.
  - Assignment is exclusive: an independent unit can be assigned to at most one formation on the same side or left unassigned.
  - Moving an independent unit from formation A to formation B, or unassigning it, preserves its steps and removes it from formation A's Support and assignment. Independent units still `waiting` cannot be assigned and do not count as Support.
- Support is stored as `supportUnitIds` per formation and must reference units on the same side that belong to that formation (its intrinsic units or independent units assigned to it). A unit can be in Support for at most one formation; moving/unassigning/waiting/removing the unit clears any Support reference to it.
- Artillery reassignment:
  - Each side has an unassigned pool. Assigning moves one point from the side pool to a formation (up to 5); unassigning moves one point back to the pool.
  - The side pool is adjustable with increment/decrement controls so the player can record the markers available to that side.
  - Removing a formation returns its artillery points to the side pool.
- Removing a formation from play removes its intrinsic unit state and Support references, sets any independent units assigned to it back to unassigned, returns its artillery points to the side pool, and drops its Done state.
- Dead Pool is derived, not separately stored: any unit (intrinsic or independent) in state with `steps === 0` is eliminated and listed in the Dead Pool for its side. Restoring a dead unit's steps above zero removes it from the Dead Pool. Removing an eliminated formation still removes its intrinsic units from state.
- Saved-state loading is tolerant:
  - Unsupported document version: treat as not loadable, show a warning, start with an empty working state.
  - Unknown side, formation, unit, or assignment target: skip that entry, keep valid entries, and show a dismissible warning listing what could not be matched.
  - Missing optional fields use the defaults above. Missing `version` or malformed content is treated as not loadable with a warning.
- No migration code: schema changes may reject older saved state pre-production.

### Frontend behavior and seams

- Extend the existing shared tool-panel store with a `formation-manager` tool kind and open state. It obeys the same one-tool-at-a-time rule as SOP and Tables: opening Formation Manager closes SOP/Table, and opening SOP/Table closes Formation Manager.
- Reuse the existing shared tool surface for docked/full-screen behavior, pinning, and resizing. Add a Formation Manager toolbar button in the System header when an active formation roster exists.
- Add a Formation Manager Pinia store scoped by module id. It holds the working state, roster-derived selections, dirty/saved status, saving/loading/error state, and skipped-entry warnings. It clears on System exit and is not device-persisted; closing/reopening the panel within the session keeps the in-memory state.
- Opening the panel for a module loads its roster and, when online and authenticated with access, requests the saved state. If no saved state exists, initialize the empty state described above. If loading fails, show the error and keep an empty/working state usable; do not claim state is saved.
- Save sends the current document to the PUT endpoint. Disable Save when offline, signed out, or a request is already in flight. On failure, keep the working state and show an error. On success, mark state saved and clear dirty.
- Offline/signed-out behavior: the panel still works from cached game data in memory, but server load is skipped and Save is disabled with an explanatory message. No automatic retry or sync on reconnect; the user can press Save once online/authenticated again.
- UI organization:
  - Side panels with Allied/German or roster-provided side names, formation tiles, totals, and the selected formation's detail in the opposite panel (matching the retired manager's split-panel behavior).
  - Add-formation picker listing unselected roster formations.
  - Formation detail: Fatigue control, Prepared Defense toggle, MSR control, artillery stepper/picker with assign/unassign from side pool, Done toggle, Support picker, units-in-play list with step controls and move-to-waiting action, and a waiting-arrivals section per formation with move-into-play actions.
  - Independent units section per side showing unassigned and assigned groups with in-play/waiting toggle, step controls, assignment selector (including moving directly to another formation), and assignment status.
  - Per-side Dead Pool section listing all eliminated units with their formation and steps.
  - Clear Done toolbar action with confirmation.
  - Save button plus saved/unsaved/saving status and warning/error messages.
- All controls are button/select/picker/stepper based; no required text entry. Use existing UI primitives and visual conventions.
- Do not add Formation Manager to global search in this cut. Do not alter SOP preferences, Table rendering, bookmarks, history, or navigation state.
- Frontend game-data types and content loading include the new `formation` type. Content caching/released-content loading treats it like other game data with no new cache mechanism.

## Testing Decisions

### What makes a good test

Test externally observable behavior at the highest useful seam: the import command result, HTTP endpoint behavior and authorization, pure roster/state transformations, and user-visible surface interaction. Do not assert internal component structure or private helper details. Keep the full quality gate: backend 100% coverage/type coverage, PHPStan clean, Pint/Rector clean, and frontend Vitest green.

### Test seams

1. **Backend seam — import command + HTTP API:** Verify a fixture manifest with a `formations` file imports formation game data through the normal import path, and exercise the two state endpoints through real HTTP feature tests with authenticated users. This reuses existing command and controller feature-test patterns.
2. **Frontend seam — pure formation-state module + shared workspace integration:** Put roster normalization, default state creation, add/remove/assign transitions, bounds, serialization, and tolerant loading in a pure module tested directly. Test the Formation Manager surface and System workspace wiring through component/Pinia integration tests using fake content data and mocked HTTP, reusing the existing tool-surface and SystemView test harnesses.

### Backend tests

- Import: formation file is imported as `formation` game data with expected slugs, names, content, side/formation/independent/unit structure; `--fresh` replaces prior formation rows; a missing formation file warns/skips without failing unrelated content; other game-data types remain unchanged.
- State API:
  - unauthenticated requests are rejected;
  - a system member without module content access is forbidden;
  - a subscriber and system admin can GET `{ data: null }`, PUT a state, then GET the saved state;
  - a second PUT overwrites the same slot content and preserves id;
  - another user cannot read or overwrite the first user's state;
  - validation rejects missing/malformed content and invalid names;
  - scoped route bindings reject mismatched system/module pairs;
  - deleting module/user cascades state;
  - rows for another tool id do not leak into the Formation Manager state.
- Existing game-data tests cover the new enum type where generic behavior applies; no special backend validation of the roster internals is added.

### Frontend tests

- Pure state module tests:
  - build empty state from roster and defaults;
  - add/remove formations, hold all roster units, set waiting/in-play, exclude waiting units from view totals, preserve steps across transitions;
  - add/remove/assign independent units, move from one formation to another, preserve steps, clear Support on move/unassign/waiting;
  - assign/unassign/move artillery points between sides pool and formations, cap per formation, return points on formation removal;
  - edit Fatigue, Prepared Defense, MSR, Done, artillery points, Support; enforce single-support ownership;
  - derived Dead Pool includes units with zero steps across intrinsic and independent units and removes them when steps restore;
  - serialize/parse version 1, reject unsupported/malformed versions, skip unknown ids and report warnings;
  - resolve the active formation roster with selected-module precedence.
- Store tests:
  - load on panel open, no-state empty start, save success/dirty transitions, save failure preserves working state;
  - offline/signed-out skips load and disables save;
  - module switch keeps working/saved states scoped separately;
  - skipped-entry warning persists until dismissed;
  - System exit clears working state;
  - Clear Done clears all formation Done flags.
- Workspace/surface tests:
  - toolbar button appears only when an active formation roster exists;
  - opening Formation Manager closes SOP/Table and vice versa;
  - shared responsive surface, pin, resize, and keyboard-free controls render and emit expected state changes;
  - waiting units are hidden from formation view until moved into play; Dead Pool and reassignment controls render correctly;
  - SOP and Table behavior remains unchanged;
  - warnings and saved/unsaved indicators are visible and accessible.

Prior art: retired Formation Manager tests in git history for pure state/store/component behavior, plus existing backend import and controller feature tests and frontend SOP/Table surface and SystemView tool-surface tests.

## Out of Scope

- Module-provided Scenario loading, Scenario authoring, Scenario game-data type, and any Scenario/Save-game document envelope.
- Multiple named save slots UI/API, copy/rename/delete slot flows, file export/import, cloud sync, sharing, offline write queue, or conflict resolution.
- Generic Tool registry, generic tool-state API, generic save-section architecture, and SOP-viewer-as-Tool conversion.
- Full BCS rules automation or simulation: SNAFU rolls/results, Orders, Coordination/Mixed markers, Activation status beyond the Done marker, OBJ markers, map positions, HQ/Combat Trains, Ghost, replacements/replenishment math, dice/combat math, or turn phase tracking.
- UI editing of the formation roster; roster changes go through existing game-data authoring/import.
- Formation Manager global search integration and keyboard shortcuts beyond existing shared surface behavior.
- Restoring the retired manager's local IndexedDB scenario library, last-opened metadata, autosave, or JSON export/import.
- ASL Tank/Ordnance quick-reference bookmarker, Tank Tool To Hit/Kill automation, and Table/To Hit UI rework.
- Device-local persistence or offline availability of saved Formation Manager state.

## Further Notes

- The existing BCS formation JSON contains sides (`allies`, `germans`) and formations keyed by name plus an `Independent` group; it has not been imported to the database (current game-data counts show SOP, tables, ordnance, and vehicles only). It seeds this work but needs stable IDs and the normalized side/formation/independent schema above.
- The Arracourt Rules PDF in the BCS PDF set contains the scenario setups and reinforcement information. It is the reference source for future Scenario loading and for manually setting up waiting-arrival units in this cut; the first cut does not parse the PDF or automate scenario setup.
- The retired Formation Manager in git history used a single formation-level `status` (`reserve`/`in_game`/`dead_pool`), a boolean complete MSR, name-based Support, per-formation artillery only, and local IndexedDB scenarios. This spec keeps its good interaction patterns while replacing those model choices with unit-level waiting, reassignable pools, three-state MSR, derived unit Dead Pool, and server single-slot persistence.
- BCS rule references for tracked formation state: Formations share Fatigue, MSR, Prepared Defense, and artillery points (1.3); independent units and Arty Points can be assigned/reassigned between Formations (1.1.e, 1.3.b, 5.4.b); Support units are assigned to a formation (1.5); Prepared Defense is a formation marker (1.7); Fatigue is Fresh or Fat-0 through Fat-4 (1.8.a); MSR is Complete or Blocked Level 1/2 (3.1.c).
- Deferred Scenario/Save-game and Tool decisions from this conversation are recorded in the project's next-features notes; the tentative offline local-first state spec is not a requirement for this cut.
- No production data preservation or migration code is required.
