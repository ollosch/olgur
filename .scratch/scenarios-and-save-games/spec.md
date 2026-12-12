# Scenarios and Save games

**Status:** needs-info

**Scheduling:** Postponed as a separate topic from the system content architecture work. No implementation is authorized until the user explicitly revisits and approves it.

## Scope for later discussion

- A Module-provided **Scenario** is an authored starting game state, such as a BCS Module's starting Scenarios.
- A **Save game** is a player's saved game state. File handling, private online storage, offline continuation, and the detailed save/discard workflow all belong to this postponed topic.

## Recorded direction and open questions

- The Formation Manager would list and load a selected Module's authored starting Scenarios, delivered as Module content. Arracourt has five Scenarios describing formations, units, and other starting state; their real details must be obtained or confirmed before import.
- The earlier recorded direction uses the same JSON format for a Scenario and a Save game, with possible additional Tool configuration in the Save game. The format may contain state for several Tools, each keyed by resource slug; neither contains System configuration.
- Whether formation definitions are separate content or embedded in Scenario data remains open. Formation content in the current system-content work must not require Scenario implementation.
- Scenario source data, the exact JSON representation, and the meaning of the envisioned personal "save folder" remain open, as do persistence, file handling, offline continuation, conflicts, retention, and legacy compatibility.
- The tickets preserve the existing direction and proposals for later discussion, not permission to implement them now. When this topic resumes, exercise Scenario import, release, access, and existing offline delivery with representative fixtures, without inventing production data.

## Ticket provenance

These issues were moved out of `.scratch/system-content-architecture/`. Their original numbers remain here for traceability; the retained system-content issues keep their original numbers.

| Original issue | Postponed issue |
| --- | --- |
| 08: Module-aware Save game files | [01: Module-aware Save game files](issues/01-module-aware-save-game-files.md) |
| 09: Private online Save games | [02: Private online Save games](issues/02-private-online-save-games.md) |
| 10: Offline continuation of online Save games | [03: Offline continuation of online Save games](issues/03-offline-continuation-of-online-save-games.md) |
| 14: Module-provided starting Scenarios | [04: Module-provided starting Scenarios](issues/04-module-starting-scenarios.md) |

The original dependencies on [system content issue 07](../system-content-architecture/issues/07-module-formation-content.md) are recorded in issues 01 and 04. The retained system-content work is not blocked by these postponed issues.
