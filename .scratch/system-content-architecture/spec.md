# System-specific tools and Module content

**Status:** ready-for-agent

This is a direction-setting spec for planning, not authorization to begin implementation. Exact interfaces, migrations, and implementation slices remain open.

## Problem Statement

Olgur mixes shared application behavior with ASL- and BCS-specific tools, data, and presentation. Adding a game Module should not require the shared shell to understand its rules, and adding data for an existing tool should not require a frontend rebuild. Users also need Module selection, tables, tools, rule links, and saved games to work consistently across ASL, BCS, and future ZBS Modules.

## Solution

Keep shared **Olgur core** and ship System-specific implementations with the application. Modules supply their own content and may intentionally override a corresponding table or tool. Use BCS Formation Manager and its Module-supplied formation data as a concrete design case, then validate the approach against ASL and ZBS.

## User Stories

1. As a player, I want one shared shell for navigating Systems, Modules, rules, indexes, tables, and tools, so that the application is consistent.
2. As a player, I want rules and rule search to show all accessible Modules when none is selected, so that I can browse the whole System.
3. As a player, I want rules and rule search scoped to Core and my selected Module, so that I can focus on the game I am playing.
4. As a player, I want an accessible cross-Module rule link to open its target without changing my selection, so that references work without disrupting my context.
5. As a player, I want Core resources available without selecting a Module, so that shared ASL resources remain usable.
6. As a player, I want Module-specific tables and other resources gated by selection, so that I do not see multiple games' CRTs when no Module is selected.
7. As a player, I want the selected Module's SOP when present and otherwise the Core SOP, so that I can use a game-specific SOP or the shared ASOP.
8. As a player, I want the Core index when no Module is selected and Core plus the selected Module's index when one is selected, so that index browsing follows the chosen scope.
9. As a player, I want a Module's intentional table or tool override to replace its Core or System counterpart, so that game-specific behavior is used.
10. As a player, I want a bookmark or shortcut for an overridden table or tool to open the effective resource, so that it follows my selection.
11. As a BCS player, I want Formation Manager available as a System tool, so that each BCS game can use it.
12. As a BCS player, I want to select a game Module before using its formation data, so that I work with the correct game's formations.
13. As a content maintainer, I want to import formation data as Module content, so that I can maintain and reimport it alongside the Module's other content.
14. As a content maintainer, I want a new BCS Module to use the existing Formation Manager without a frontend rebuild, so that adding data does not require new tool code.
15. As a System developer, I want specialized table and tool implementations to ship with Olgur, so that I can provide game-specific behavior without an independent plugin system.
16. As a System developer, I want to reuse built-in table renderers or register specialized renderers, so that each table can use the layout it needs.
17. As a player, I want a Module-dependent tool to close or reset when I change Modules, so that it cannot silently carry the wrong Module's data forward.
18. As a player, I want unsaved play-state changes handled before closing or switching Modules, so that I do not lose my game accidentally.
19. As a player, I want saved games to retain their complete play state even if the Module's formation data is later reimported, so that an ongoing game does not silently change.
20. As a player, I want file and online saves to be independent copies, so that exporting or importing does not silently update another save.
21. As a player, I want online saves private and scoped to my selected Module, so that only I see the appropriate saved games.
22. As a player, I want file imports for another Module to tell me which Module to select without switching it automatically, so that I control my context.
23. As a player, I want to use JSON saves offline when the necessary Module content is available, so that I can continue playing without a connection.
24. As a player, I want one fully featured SOP viewer that supports topic filtering when the content provides it, so that ASL and other Systems use the same common viewing capability.

## Implementation Decisions

- **Olgur core** is the shared application, distinct from a System's **Core module**. Its shell provides shared navigation, discovery, search, opening, and hosting of tools and tables; it does not interpret their game-specific behavior or data. Olgur core may provide reusable table renderers.
- System-specific implementations ship with the frontend; independently installed plugins are not required. Each System registers its Tools and tables in one shared registry when loaded; a registration supplies the shell with a stable ID, display name, and renderer. Tool and table are semantic distinctions, not separate registries. The exact interface is open.
- The BCS Core module declares the registered Formation Manager once, so every BCS Module can use it without redeclaring it. The selected Module supplies formation data; the Tool interprets that data and handles its absence. With no Module selected, it asks the player to select one before creating or opening a game.
- Module content may declare tables and specialized implementations or intentional tool overrides. Adding a Module that uses an already shipped implementation must not require a frontend rebuild.
- A table has a stable table ID and a separate renderer ID. Built-in and dedicated renderers are both supported. A Module override matches the corresponding stable ID; changing one ID breaks that relationship. A replacement can use its own data and renderer.
- Every Module, including Core, declares the System resources it provides. A selected Module's intentional override replaces its corresponding Core table or Tool. Registration alone does not make a resource available.
- When no Module is selected, rules and rule search include all accessible Modules, Core resources remain available, and Module-specific tables and other resources require selection. A Core-declared Tool can remain discoverable even when it requires selected-Module data to operate.
- Index scope remains Core only with no selection and Core plus selected Module otherwise. SOP precedence is selected Module, then Core. This is separate from the current SOP implementation, which does not yet fall back.
- Rule links may open accessible content outside the selected set without changing selection. Search and tree scope remain as above.
- System-specific data such as formations should be stored, released, and delivered as Module content without requiring a new hard-coded backend type for every System-specific data shape. The exact format, validation, import, and release contract are open.
- Olgur core owns one fully featured SOP viewer, including generic nested-content presentation, topic filtering, bolding, and popup lists. ASL supplies ASOP content and filtering conditions as data; Olgur core has no knowledge of ASL-specific topics or rules. Other Systems can use the same viewer without topics or filtering. The SOP remains a built-in surface; it need not register as a tool.
- Preserve nested and combined ASOP filtering semantics; determine the data representation from the old JS and the user-provided authoritative ASOP PDF. Individual sentences contain ordered fragments, and fragments can themselves contain tagged parts. The exact structure remains open; design the mechanism around the actual ASOP rather than hypothetical filtering needs.
- Formation data is manually maintained and reimported as Module content; there is no requested in-app formation editor. Saved games contain full play-state data; they are not automatically changed by later content imports.
- Olgur core owns the unsaved-changes guard and save-or-discard prompt for Scenarios in every System and Module. Before switching Modules with any unsaved changes, prompt the player to save or continue without saving; do not silently save or discard them. System-specific Scenario implementations supply their dirty state and save/discard behavior to the shared guard.
- JSON saves identify System and Module. Importing the correct file opens a working copy without automatically saving online. An incorrect Module leaves current work untouched and tells the user to select the required Module and reimport.
- Online saves are private, shown for the selected Module, and named uniquely per user and Module. Saving an opened online save updates it; Save as creates another. A name conflict offers overwrite or Save as, never merge.
- Online and JSON saves are independent copies. An online save can be played offline after loading, but updating it requires reconnection; JSON export remains available. Do not silently synchronize copies.

## Testing Decisions

- Test externally observable behavior at the highest practical existing seams, rather than mirroring implementation details. Confirm the proposed seams with the user during planning.
- Exercise shell discovery, Module selection and overrides through real content and tool/table navigation, including bookmark and shortcut resolution.
- Exercise Module-specific data through the import, release, access, and offline delivery paths with representative BCS data, and verify that an existing tool can consume a newly imported Module.
- Cover cross-Module link navigation, including rule children and ranges, while preserving selection; cover selected-SOP precedence and Core fallback.
- Cover online privacy, per-user/per-Module names, complete saved-game state, independent file copies, wrong-Module imports, and offline play at meaningful boundaries.
- Test the shared SOP viewer with and without topic filtering. Compare ASOP nested and combined filtering against representative old-JS cases, and check content against the PDF once the user provides it. Existing SOP and content-store tests are useful prior art, but current behavior is not automatically the desired behavior.

## Out of Scope

- Independently installed third-party plugins; a formation-data editor; proofreading changes; alternate ASL rule formatting.
- The frontend redesign, Matrix theme, independent content font sizing, personal index entries, and caching redesign are separate work. See the next-features list.
- Implementation, task breakdown, exact ASOP JSON schema, and full save-system design are not yet approved by this spec alone.

## Further Notes

- Use ASL and BCS as the concrete design cases; Holland '44 is the next intended ZBS case. Current Holland data has import and index issues that need investigation before use.
- The authoritative ASOP PDF supplied by the user is `backend/data/asl/PDFs/asop.pdf`. The other PDFs in that directory contain tables, some of which the user may want to integrate later.
- The current branch's frontend redesign is not desired; do not assume it is the target design or undo it without discussing the replacement.
- Open decisions include the exact registry and delivery interfaces, unavailable renderer behavior, data validation and migrations, concrete save flow, and legacy save compatibility. Resolve these against real cases rather than assuming a generic framework.
