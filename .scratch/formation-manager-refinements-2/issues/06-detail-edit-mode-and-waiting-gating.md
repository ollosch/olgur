# 06: Detail edit mode and Waiting/Arrivals gating

**What to build:** Add a transient edit mode to Formation detail that reveals only the unit lifecycle controls for moving units between play and Waiting/Arrivals.

**Blocked by:** 05 — Detail layout, artillery row, unit rows, and Support-list exclusion

**Status:** ready-for-agent

- [ ] Add a pencil edit button in the detail header top row next to the close `X`, always visible, with `aria-pressed` and accessible label/title.
- [ ] Edit mode is transient component state: default off, resets on close/formation change, not saved or stored in preferences/state.
- [ ] When edit mode is off, hide the per-row `Move … to waiting` clock button on intrinsic in-play unit rows and hide the `Waiting / Arrivals` section (including `Into play`), even if waiting units exist.
- [ ] When edit mode is on, show those lifecycle controls; all other actions (step steppers, Support picker, markers, artillery, remove formation, independent Unassign) remain available regardless of edit mode.

## Testing

- Surface tests for edit button activation/aria, showing/hiding move-to-waiting button and Waiting/Arrivals section, reset on close/formation change, no persistence across reopen, other controls unaffected, and accessibility.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Gating steps, Support, markers, artillery, remove formation, or independent unassign behind edit mode; persisting edit state.
