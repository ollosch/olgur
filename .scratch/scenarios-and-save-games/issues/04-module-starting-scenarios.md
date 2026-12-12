# 04: Supply Module-provided starting Scenarios

**What to revisit:** A BCS Module supplies authored starting Scenarios that the shared Formation Manager can list and load for that Module. Arracourt has five such Scenarios. This work is postponed and is not approved for implementation.

**Blocked by:** [System content issue 07: Supply Formation Manager from Module content](../../system-content-architecture/issues/07-module-formation-content.md).

**Status:** needs-info

**Origin:** System content architecture issue 14; postponed with Scenarios and Save games.

**Planning:** Scenario and Save game work is a separate, postponed topic. Implementation is paused pending explicit user authorization. The Scenario source data, JSON representation, and Module-content delivery contract require further discussion; do not invent production Scenario data.

**Known direction:** A Scenario and a Save game use the same JSON format, except a Save game may add other Tool configuration. The format can hold state for several Tools, each keyed by resource slug; neither contains System configuration. Save-game design and implementation are deferred.

## Previously scoped acceptance criteria

- [ ] Authored Scenarios belong to their Module and can be imported, released, and delivered to authorized users through the eventual Module-content mechanism, including existing offline delivery when available.
- [ ] After a game Module is selected, Formation Manager can list and load its starting Scenarios, including their specified formations, units, and other starting state. Another Module can supply its own content without a frontend rebuild.
- [ ] Scenario JSON uses resource slugs for Tool state and contains no System configuration. No new Save game creation or persistence is required by this ticket.
- [ ] Loading a Scenario does not alter the Module's authored content. Save game persistence, file handling, and their detailed workflow are deferred.
- [ ] Tests use representative fixtures and exercise selected-Module scope, delivery, and loading without inventing production data. The real Arracourt Scenario details must be obtained or confirmed before importing them.

**Safety direction:** Existing player data must not be discarded; any migration or removal requires separate discussion and authorization.
