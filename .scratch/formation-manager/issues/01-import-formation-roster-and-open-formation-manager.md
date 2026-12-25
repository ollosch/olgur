# 01: Import the Arracourt formation roster and open the Formation Manager

**What to build:** The BCS Arracourt formation roster is normalized and imported as Module Game data, and the Formation Manager opens in the System workspace showing that roster over split side panels. The player can add and remove formations from the in-play set in memory, with each added formation holding its intrinsic units at roster steps. The retired Formation Manager in git history is the reference for the split-panel/tile interaction, adapted to the new data and workspace.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The Arracourt formation data is augmented into the normalized roster shape with stable side, formation, independent-unit, and unit ids; the existing `Independent` groups become each side's independent-unit list rather than formations; existing names and initial step values are preserved.
- [ ] A `formation` Game data type is added and the import manifest's `formations` key imports the normalized roster through the existing Game data path, including draft/release behavior for Game data.
- [ ] Frontend content loading recognizes the `formation` type and resolves the active singular formation roster with selected-module precedence over Core.
- [ ] A Formation Manager toolbar entry appears only when the active browsing scope supplies a formation roster and opens in the shared responsive tool surface with one-tool-at-a-time behavior against SOP and Tables.
- [ ] The surface shows roster sides (Allied/German or roster-provided names) in split side panels, lists roster formations, and allows adding/removing in-play formations in memory with their intrinsic units seeded at roster steps.
- [ ] Responsive docked/modal, pin, resize, and keyboard-free controls work through the shared tool surface; SOP and Table behavior remains unchanged.
- [ ] Backend import tests, frontend pure/roster tests, surface/workspace tests, and the full project checks pass.
