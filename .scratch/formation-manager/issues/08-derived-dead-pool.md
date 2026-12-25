# 08: Derived unit-level Dead Pool

**What to build:** Each side shows a Dead Pool listing every eliminated unit with zero steps, across intrinsic and independent units. The list is derived from unit state rather than stored separately, so restoring steps removes the unit from the Dead Pool.

**Blocked by:** 06 — Independent units and reassignment

**Status:** ready-for-agent

- [ ] The Dead Pool is derived from held formation and independent units whose steps are zero, excluding waiting units, and lists unit name, formation or independent origin, and steps.
- [ ] The Dead Pool is displayed per side with keyboard-free navigation/controls and updates immediately as unit steps reach zero or return above zero.
- [ ] Restoring a dead unit's steps above zero removes it from the Dead Pool; no separate dead-pool status is persisted or duplicated in the state document.
- [ ] Removing a formation still removes its intrinsic units from state and therefore from the Dead Pool; assigned independent units behave according to their reassignment rules.
- [ ] The Dead Pool survives Save/load solely through unit state and tolerant loading; pure state, store, and surface tests cover derivation, waiting exclusion, restoration, and formation removal; full project checks pass.
