# 09: Save private online BCS Scenarios

**What to build:** Players manage private online BCS Scenarios for their selected Module while keeping online saves and JSON files independent.

**Blocked by:** 08: Make BCS Scenario files Module-aware.

**Status:** ready-for-agent

- [ ] A player can save and reopen the complete current Formation Manager state online, and can list only their own Scenarios for the selected Module.
- [ ] Scenario names are unique per user and Module; saving an opened online Scenario updates it, while Save as creates another.
- [ ] A name conflict offers overwrite or Save as, never merge; a rejected or cancelled action preserves current work.
- [ ] JSON import opens an independent working copy rather than silently updating an online save, and export does not synchronize copies.
- [ ] Authorization, per-user and per-Module naming, conflict flows, full-state persistence, and copy independence are verified at meaningful API and UI boundaries.
- [ ] ASL Scenarios and migration of legacy test data are out of scope.
