# Scenarios and Save Games (Tentative) — Formation-Tracker Scenario References

Status: tentative
Type: spec
Date: 2026-12-27
Source: Grilling session for the Arracourt campaign scenario; deferred Scenarios/Save games architecture decisions moved from `.scratch/next-features.md`.

> **Tentative.** This spec captures the current direction and is expected to be expanded before implementation. It has no implementation tickets yet. Scenarios and Save games are deferred; do not build the architecture yet.

## Problem Statement

BCS players use the Formation Manager as a formation tracker, but there is no Module-provided Scenario record to seed the tracker with the formations and units belonging to a printed scenario. Players already have the printed scenario and know its setup, reinforcement/withdrawal schedules, and rules; duplicating that prose and schedule in Olgur would be stale and bloated.

## Solution

A **Scenario** is a lean Module Game data record (`GameDataType::Scenario`) that only names/references the formations and units belonging to a scenario from the Module's Formation roster. Loading a Scenario later resolves those references against active Module data and copies the values into a self-contained Save game / Formation state; the Scenario itself stores no placement, status, schedules, or rules text.

## Captured Decisions

### Scenario shape and scope

- **Reference-only Scenario**: Scenario content references existing Formation roster formation and unit IDs only (for example from `arracourt_formations.json`). It does not store hex placement, initial in-play/waiting flags or statuses, reinforcement/withdrawal schedules, special rules, victory conditions, or scenario prose/description. Players track arrivals, withdrawals, waiting/in-play, markers, steps, and Support manually in the tracker.
- **Scenario vs Save game**: A Scenario has references; a Save game is independent and embeds the resolved values it uses. When the scenario is loaded (future work), active Module roster values are copied into the Save game/Formation state snapshot so later roster or module changes do not mutate the save. Unresolved references warn.
- **First scenario extraction**: Extract **5.1 Patton vs. Manteuffel: The Arracourt Campaign** from `backend/data/bcs/PDF/BCS - Arracourt - Rules.pdf` (pages 4–11), referencing every formation and unit mentioned anywhere in the scenario — setup, reinforcements, withdrawals, formations, and dead pile — resolved where possible to Arracourt Formation roster IDs, with unresolved labels logged. 5.3 Battle of Lunéville is a later addition. The player's printed scenario remains the authority for setup and schedules.

### Scenarios and Save games (deferred architecture; decisions captured, do not build yet)

Scenarios and Save games depend on Tools being available and are not part of Olgur core. The SOP viewer already exposes serializable preference state and a replaceable save adapter for future Scenario/Tool init/save hooks.

- **Vocabulary:** A **Game state** is a System-scoped collection of **Save sections**. A **Scenario** is a Module-provided Game state; a **Save game** is a player-owned Game state. Whether they are one entity or two remains open, but they share the payload shape. **Snapshot** stays reserved for publishing. The Arracourt Rules PDF in the BCS PDF set is the reference source for scenario setups and reinforcement information when Scenarios are built.
- **Document shape and storage:** Shared envelope: client-generated ULID `id`, `name`, `system`, `requiredModules`, `sections` (`sectionId -> {version, data}`), optional `source` (scenario slug/module/version), storage-managed timestamps. Keep it minimal. Scenarios are Module Game data using the existing `game_data`/`game_datum_versions` tables with a new `GameDataType::Scenario`, not a separate table; a minimal imported Scenario record may be added before player-facing scenario UI exists. Backend treats section payloads as opaque JSON and the owning feature validates its section on load (schema mismatch = skip section + warning). Schema changes may break saves; pre-production accepts no migration/data preservation.
- **Sections:** Any feature registers a versioned save section under a stable id and owns its shape/serialization/validation — Tools and Olgur core surfaces alike; the SOP viewer may become a structural Tool while living in core. Tree, Bookmarks and History stay as they are. Savable state is opt-in; anything not in a save section is ephemeral (e.g. To Hit modifiers ephemeral; Tank Tool bookmarks and SOP filters savable). The save system stores the envelope and treats section payloads as opaque.
- **Loading semantics:** Present sections overlay state; absent sections leave state untouched. No implicit "suggested settings". ASL Scenarios and Save games include SOP topic filters; BCS has none. Reset is a per-surface affordance, not universal (today the SOP topic filter and TEC preferences have Reset); a future save section would overlay the membership baseline without modifying it. Missing required Modules: partial load for available content plus a clear warning listing missing Modules; never auto-subscribe; unavailable sections preserved untouched. A shared save file loads as a Save game if required Modules are available and may work partially if not. BCS sections embed unit stats/state (self-contained); ASL Tank Tool bookmarks reference Module vehicle/ordnance data — the section owner decides embed vs reference.
- **Config taxonomy:** Olgur preferences are device-only (colour scheme, content font size) and never part of a Game state. System configuration and Module configuration are shared server-side settings and never part of a Game state. Membership preferences are per-user per-System baselines (including feature settings such as SOP topic filters and TEC preferences); loading a Game state overlays without modifying the baseline.
- **Persistence and sync:** Always save locally in IndexedDB behind a replaceable storage adapter first. Server `game_states` table (user-owned Save games only) and cloud sync are deferred; rules/game-data sync is one-way read-only and there is no offline write queue yet. User-owned cloud sync needs ownership policies, revisions, a conflict rule, deletion/tombstones, and an offline write queue; saving locally then loading and pressing Save online is feasible meanwhile. JSON file export/import is deferred. One slot is enough now but multiple named slots are wanted soon; build the save record list-capable without building the full Scenario/Save-game system.

### Deferred

- Scenario loading/browsing UI, Save game architecture build-out, scenario editing/release behavior, and any scenario-owned game rules/state beyond roster references. TEC retains membership config + device copy persistence; full save-game/scenario sections for TEC remain deferred. This spec will be expanded further before implementation.

## Open Questions To Expand Later

- Exact Scenario section payload shape for the roster references, and how Scenario Game data is declared/indexed in the module manifest (for example a `data.scenarios` key).
- Whether Scenario and Save game are one entity or two; they share the payload shape.
- How the Formation Manager loads a Scenario into a working Formation state / Save game and how the Save game records its source Scenario (the optional `source` field).
- Whether/how the player selects formations/units from a Scenario during play without re-importing Module data.
