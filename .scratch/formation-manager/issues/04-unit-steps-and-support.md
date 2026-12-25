# 04: Unit steps and Support within a formation

**What to build:** A formation's detail view lists its intrinsic units with step controls, loss display, and formation/unit step totals. Support can be assigned to a formation from its own in-play units, is never duplicated across formations, and displays the same unit step state.

**Blocked by:** 03 — Formation markers and detail panel

**Status:** ready-for-agent

- [ ] The detail view lists intrinsic units with increment/decrement step controls bounded from zero through the unit's roster step value, and shows unit/formation step totals and step pips/loss state consistently on tiles and detail.
- [ ] A Support picker lets the player select one or more in-play intrinsic units of that formation as Support using keyboard-free controls.
- [ ] A Support unit can belong to Support for at most one formation on its side; assigning it elsewhere is prevented or moved explicitly, and Support references are cleared when the unit is no longer part of the formation.
- [ ] Support rows display the unit's live steps and step controls update the same underlying unit state rather than a duplicate value.
- [ ] Step and Support changes mark state unsaved and round-trip through Save/load; loading unknown unit references skips them with the existing warning path.
- [ ] Pure state, store, and surface tests cover step bounds, totals/pips, Support selection, single-Support ownership, shared Support steps, and persistence; full project checks pass.
