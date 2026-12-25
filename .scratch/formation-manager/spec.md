# BCS Formation Manager — first cut

Status: ready-for-agent
Type: spec
Date: 2026-12-25
Source: discussion on Scenarios/Save games and BCS Formation Manager, with review of BCS Arracourt formation data and BCS formation rules (1.3, 1.7, 1.8, 3.1.c, 5.4)

## Problem Statement

A BCS player setting up and playing an Arracourt scenario needs one place to record the formations and units that are in play and their current formation state: which independent units and artillery points are assigned where, unit steps, MSR status, Prepared Defense, and Fatigue. Today the app has no Formation Manager, and the existing BCS formation roster data is not imported into the app.

The immediate need is deliberately smaller than a full game engine or scenario system: the player selects formations and units manually from the module's formation data, edits their state, and has one reliable way to save and later load that state.

## Solution

Add a BCS Formation Manager Tool to the System workspace, opened from the shared responsive tool surface. It presents the active module's formation roster grouped by side, lets the player select formations and units in play, edit formation and unit state with keyboard-free controls, and explicitly save the current state to one server-side slot per user and module. Opening the Formation Manager loads that saved state. Scenario files, multiple named save slots, file export, and offline synchronization are deferred.

## User Stories

1. As a BCS player, I want to open the Formation Manager from the System toolbar when the active module supplies formation data, so that I can track my scenario setup in the app.
2. As a BCS player, I want the Formation Manager to open in the existing shared right-panel/full-screen modal tool surface with pinning and resizing, so that it works on both small and large screens.
3. As a BCS player, I want to see the sides, formations, and units supplied by the active module's formation data, so that I do not have to re-type unit names.
4. As a BCS player, I want to add a formation to the in-play set from the module roster, so that only the formations in my scenario are tracked.
5. As a BCS player, I want to remove a formation from the in-play set, so that unused formations do not clutter the tracker.
6. As a BCS player, I want a newly added formation to include its intrinsic units at their roster step values, so that setup starts from the scenario data rather than an empty list.
7. As a BCS player, I want to remove an individual intrinsic unit from a formation and add it back from the roster, so that I can match the exact units listed in my scenario.
8. As a BCS player, I want to adjust each unit's current steps with increment/decrement controls bounded by zero and its roster value, so that I can track losses and recoveries without typing.
9. As a BCS player, I want to set a formation's Fatigue to Fresh or Fat-0 through Fat-4, so that I can track the formation fatigue level.
10. As a BCS player, I want to toggle a formation's Prepared Defense status, so that I can track whether that marker is present.
11. As a BCS player, I want to set a formation's MSR status to Complete, Blocked Level 1, or Blocked Level 2, so that I can track the MSR marker.
12. As a BCS player, I want to increase and decrease a formation's assigned artillery points with a numeric control, so that I can track how many Arty Points it currently has.
13. As a BCS player, I want to see each side's independent units separately from formations, so that they are not mistaken for intrinsic units.
14. As a BCS player, I want to add or remove an independent unit as in play, so that only relevant independents are tracked.
15. As a BCS player, I want to assign an in-play independent unit to any in-play formation on the same side or leave it unassigned, so that I can track independent attachments.
16. As a BCS player, I want removing a formation to unassign any independent units assigned to it rather than deleting them, so that I do not lose tracked units.
17. As a BCS player, I want all state controls to work with buttons, selects, and steppers rather than requiring typed input, so that the tool is usable at the game table.
18. As a BCS player, I want an explicit Save button that writes the current state to my server slot, so that I control when state is persisted.
19. As a BCS player, I want a clear saved/unsaved/saving/error indicator, so that I always know whether my current state is on the server.
20. As a BCS player, I want opening the Formation Manager to load my saved state for the active module automatically, so that I resume where I left off.
21. As a BCS player, I want saving to overwrite the single current slot for this user and module, so that I do not have to manage slots yet.
22. As a BCS player, I want one saved state per module for my user, so that switching the selected module loads that module's own state rather than mixing formation data.
23. As a BCS player, I want unsaved edits to remain in memory while I keep using the current system session, so that closing and reopening the panel does not lose my work.
24. As a BCS player, I want a page reload or System exit to discard unsaved working state rather than silently writing it to the server, so that only explicit saves persist.
25. As an offline or signed-out reader, I want the Formation Manager to open with the cached formation roster and let me edit state in memory, while clearly disabling Save/load because server persistence is unavailable; I do not want a false "saved" success or a hidden offline queue.
26. As a BCS player, I want Save/load errors to be shown without silently discarding my in-memory working state, so that a network failure does not destroy edits.
27. As a BCS player, I want a saved state that references a formation or unit no longer present in the active module data to load the valid parts and show a warning about skipped entries, rather than crashing.
28. As a BCS player, I want a missing saved state to start an empty selection, with a message that no saved state exists yet, so that I can begin setting up a scenario.
29. As a BCS player, I want other users' saved Formation Manager state to be inaccessible to me, so that personal game state stays private.
30. As a BCS player, I want Formation Manager access to require the same module-content access as reading that module, so that unsubscribed users cannot use a module's formation roster data.
31. As a BCS player, I want the SOP viewer and Table surfaces to keep working unchanged and only one tool surface to be open at a time, so that the Formation Manager fits the existing workspace.
32. As a BCS editor, I want formation roster data to live in the existing game-data content pipeline, so that draft editing, release publishing, back-edits, and proofreading work without a separate pipeline.
33. As a BCS player, I want the Formation Manager toolbar entry to appear only when the active browsing scope supplies formation data, so that ASL and other Systems are unaffected.
34. As a BCS player, I want the skip-warning to remain visible until I dismiss it, so that I notice when my saved state does not fully match current module data.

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

### Server-side single slot

- Add a `formation_manager_states` table:
  - `id`: ULID primary key
  - `user_id`: foreign key to users, cascade delete
  - `module_id`: foreign key to modules, cascade delete
  - `name`: string, defaulting to a sensible current-game label
  - `content`: JSON state document
  - `created_at`, `updated_at`
  - Index on `(user_id, module_id)`; no uniqueness constraint on that pair yet, so the table is list-capable for future named slots without a schema change.
- Scope is one state per user and module. System is implied by module.
- Add authenticated, scoped endpoints:
  - `GET /api/systems/{system}/modules/{module}/formation-manager-state` — returns the current user's saved state resource, or `{ data: null }` when none exists.
  - `PUT /api/systems/{system}/modules/{module}/formation-manager-state` — accepts `{ name?: string, content: object }`, validates the request, and upserts the current user's single state for that module. Overwrites the existing row's content and optionally name; preserves its stable id. Returns the state resource with id, name, content, and timestamps.
- No list, delete, file export/import, or multi-slot endpoints in this cut. The first slot is found by user and module; future named slots can add endpoints/UI on the same table.
- Authorization lives in a policy, not the controller. Reading or saving Formation Manager state requires access to the module's released content (System admin or module subscriber/member as defined by existing content access rules); `super_admin` continues to bypass through the global gate hook. Endpoints only ever operate on the authenticated user's own row, so another user's state can never be read or changed by id.
- Persistence is online-only. There is no IndexedDB/localStorage copy, offline write queue, or automatic sync for this feature.

### Formation Manager state document

- State document version `1`:
  - `version`: `1`
  - `sides`: ordered list of side states, each containing `id`, `formations`, and `independents`
  - formation state: `formationId`, `fatigue`, `preparedDefense`, `msrBlockedLevel`, `artilleryPoints`, `units`
  - unit state: `unitId`, `steps`
  - independent state: `unitId`, `steps`, `assignedFormationId` (string or null)
- Values and defaults:
  - `fatigue`: `fresh`, `0`, `1`, `2`, `3`, `4`; default `0` (Fat-0 is normal; Fresh is better).
  - `preparedDefense`: boolean; default `false`.
  - `msrBlockedLevel`: `0` (Complete), `1` (Blocked Level 1), `2` (Blocked Level 2); default `0`.
  - `artilleryPoints`: non-negative integer; default `0`, controlled by increment/decrement.
  - `steps`: integer from `0` through that unit's roster steps; default is the roster value.
- State only stores in-play entities. Adding a formation seeds all of its roster units at their roster steps; the player may remove individual units and add them back. Adding an independent adds it unassigned by default.
- Removing a formation removes its intrinsic unit entries and sets any independent unit assigned to it back to `assignedFormationId: null`.
- Independent assignment is limited to formations on the same side; the UI only offers those formations.
- Saved-state loading is tolerant:
  - Unsupported document version: treat as not loadable, show a warning, start with an empty working state.
  - Unknown side, formation, unit, or assignment target: skip that entry, keep valid entries, and show a dismissible warning listing what could not be matched.
  - Missing optional fields use the defaults above. Missing `version` or malformed content is treated as not loadable with a warning.
- No migration code: schema changes may reject older saved state pre-production.

### Frontend behavior and seams

- Extend the existing shared tool-panel store with a `formation-manager` tool kind and open state. It obeys the same one-tool-at-a-time rule as SOP and Tables: opening Formation Manager closes SOP/Table, and opening SOP/Table closes Formation Manager.
- Reuse the existing shared tool surface for docked/full-screen behavior, pinning, and resizing. Add a Formation Manager toolbar button in the System header when an active formation roster exists.
- Add a Formation Manager Pinia store scoped by module id. It holds the working state, roster-derived selections, dirty/saved status, saving/loading/error state, and skipped-entry warnings. It clears on System exit and is not device-persisted; closing/reopening the panel within the session keeps the in-memory state.
- Opening the panel for a module loads its roster and, when online and authenticated with access, requests the saved state. If no saved state exists, initialize an empty working state. If loading fails, show the error and keep an empty/working state usable; do not claim state is saved.
- Save sends the current document to the PUT endpoint. Disable Save when offline, signed out, or a request is already in flight. On failure, keep the working state and show an error. On success, mark state saved and clear dirty.
- Offline/signed-out behavior: the panel still works from cached game data in memory, but server load is skipped and Save is disabled with an explanatory message. No automatic retry or sync on reconnect; the user can press Save once online/authenticated again.
- UI organization:
  - Side sections/tabs with readable side names from the roster.
  - Add-formation picker listing unselected roster formations.
  - Formation cards showing formation name, Fatigue control, Prepared Defense toggle, MSR control, artillery point stepper, and intrinsic unit list with step steppers and remove/add-unit controls.
  - Independent units section per side with in-play toggle, step stepper, and assignment selector.
  - Save button plus saved/unsaved/saving status and warning/error messages.
- All controls are button/select/stepper based; no required text entry. Use existing UI primitives and visual conventions.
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
  - deleting module/user cascades state.
- Existing game-data tests cover the new enum type where generic behavior applies; no special backend validation of the roster internals is added.

### Frontend tests

- Pure state module tests:
  - build empty state from roster and defaults;
  - add/remove formations, seed intrinsic units, add/remove units, enforce step bounds;
  - edit Fatigue, Prepared Defense, MSR, artillery points;
  - add/remove independent units and assign/unassign within the same side;
  - removing a formation unassigns its independents;
  - serialize/parse version 1, reject unsupported/malformed versions, skip unknown ids and report warnings;
  - resolve the active formation roster with selected-module precedence.
- Store tests:
  - load on panel open, no-state empty start, save success/dirty transitions, save failure preserves working state;
  - offline/signed-out skips load and disables save;
  - module switch keeps working/saved states scoped separately;
  - skipped-entry warning persists until dismissed;
  - System exit clears working state.
- Workspace/surface tests:
  - toolbar button appears only when an active formation roster exists;
  - opening Formation Manager closes SOP/Table and vice versa;
  - shared responsive surface, pin, resize, and keyboard-free controls render and emit expected state changes;
  - SOP and Table behavior remains unchanged;
  - warnings and saved/unsaved indicators are visible and accessible.

Prior art: existing backend import and controller feature tests, and frontend tests for SOP/Table surfaces, SystemView tool-surface exclusivity, and pure helper modules.

## Out of Scope

- Module-provided Scenario loading, Scenario authoring, Scenario game-data type, and any Scenario/Save-game document envelope.
- Multiple named save slots UI/API, copy/rename/delete slot flows, file export/import, cloud sync, sharing, offline write queue, or conflict resolution.
- Generic Tool registry, generic save-section architecture, and SOP-viewer-as-Tool conversion.
- Full BCS rules automation or simulation: SNAFU rolls/results, Orders, Coordination/Mixed markers, Activation status, OBJ markers, map positions, HQ/Combat Trains, Ghost, Support assignment, replacements/replenishment, dice/combat math, or turn phase tracking.
- UI editing of the formation roster; roster changes go through existing game-data authoring/import.
- Formation Manager global search integration and keyboard shortcuts beyond existing shared surface behavior.
- ASL Tank/Ordnance quick-reference bookmarker, Tank Tool To Hit/Kill automation, and Table/To Hit UI rework.
- Device-local persistence or offline availability of saved Formation Manager state.

## Further Notes

- The existing BCS formation JSON contains sides (`allies`, `germans`) and formations keyed by name plus an `Independent` group; it has not been imported to the database (current game-data counts show SOP, tables, ordnance, and vehicles only). It seeds this work but needs stable IDs and the normalized side/formation/independent schema above.
- BCS rule references for tracked formation state: Formations share Fatigue, MSR, Prepared Defense, and artillery points (1.3); Prepared Defense is a formation marker (1.7); Fatigue is Fresh or Fat-0 through Fat-4 (1.8.a); MSR is Complete or Blocked Level 1/2 (3.1.c); Arty Points may be intrinsic or assigned (5.4.b).
- Deferred Scenario/Save-game and Tool decisions from this conversation are recorded in `.scratch/next-features.md`; the tentative offline local-first state spec is not a requirement for this cut.
- No production data preservation or migration code is required.
