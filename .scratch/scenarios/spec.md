# Scenarios (Tentative) — Formation-Tracker Scenario References

Status: tentative
Type: spec
Date: 2026-12-27
Source: Grilling session for the Arracourt campaign scenario; extends the deferred Scenarios/Save games decisions in `.scratch/next-features.md`.

> **Tentative.** This spec captures the current direction and is expected to be expanded before implementation. It has no implementation tickets yet.

## Problem Statement

BCS players use the Formation Manager as a formation tracker, but there is no Module-provided Scenario record to seed the tracker with the formations and units belonging to a printed scenario. Players already have the printed scenario and know its setup, reinforcement/withdrawal schedules, and rules; duplicating that prose and schedule in Olgur would be stale and bloated.

## Solution

A **Scenario** is a lean Module Game data record (`GameDataType::Scenario`) that only names/references the formations and units belonging to a scenario from the Module's Formation roster. Loading a Scenario later resolves those references against active Module data and copies the values into a self-contained Save game / Formation state; the Scenario itself stores no placement, status, schedules, or rules text.

## Captured Decisions

- **Reference-only Scenario**: Scenario content references existing Formation roster formation and unit IDs only (for example from `arracourt_formations.json`). It does not store hex placement, initial in-play/waiting flags or statuses, reinforcement/withdrawal schedules, special rules, victory conditions, or scenario prose/description. Players track arrivals, withdrawals, waiting/in-play, markers, steps, and Support manually in the tracker.
- **Scenario vs Save game**: A Scenario has references; a Save game is independent and embeds the resolved values it uses. When the scenario is loaded (future work), active Module roster values are copied into the Save game/Formation state snapshot so later roster or module changes do not mutate the save. Unresolved references warn.
- **Storage**: Scenarios are Module Game data using the existing `game_data`/`game_datum_versions` tables with a new `GameDataType::Scenario`; not a separate table. A minimal imported Scenario record may be added before player-facing scenario UI exists.
- **First scenario extraction**: Extract **5.1 Patton vs. Manteuffel: The Arracourt Campaign** from `backend/data/bcs/PDF/BCS - Arracourt - Rules.pdf` (pages 4–11), referencing every formation and unit mentioned anywhere in the scenario — setup, reinforcements, withdrawals, formations, and dead pile — resolved where possible to Arracourt Formation roster IDs, with unresolved labels logged. 5.3 Battle of Lunéville is a later addition. The player's printed scenario remains the authority for setup and schedules.
- **Deferred**: Scenario loading/browsing UI, Save game architecture, scenario editing/release behavior, and any scenario-owned game rules/state beyond roster references. This spec will be expanded further before implementation.

## Open Questions To Expand Later

- Exact Scenario JSON envelope/content shape and whether it lives in the module manifest `data.scenarios` key.
- How the Formation Manager loads a Scenario into a working Formation state / Save game and how a Save game records its source Scenario.
- Whether/how the player selects formations/units from a Scenario during play without re-importing Module data.
