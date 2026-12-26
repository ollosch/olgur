# 05: Detail layout, artillery row, unit rows, and Support-list exclusion

**What to build:** Compact the Formation detail header and artillery row, fix unit-row layout/badges, and show in-Support units only in the Support section.

**Blocked by:** 03 — Roster Support type schema and Formation state v3

**Status:** ready-for-agent

- [ ] Header line 1 becomes `In play · AV steps/starting · Non-AV steps/starting` (no overall total); remove the two Formation step-line rows from detail; keep colour/name/markers and display visibility behavior.
- [ ] Artillery row: remove visible `Artillery`/`Intrinsic`/`Total`/`Pool`/`Assigned` labels; show crosshair icon → `+` button, assigned value button (opens move dialog), `−` button → `+` symbol/icon followed by `intrinsic : total` with total highlighted like unit step counts; intrinsic display-only; unassigned pool remains visible only in side panel and in stepper tooltip/aria-label.
- [ ] Exclude every unit currently in Support from the regular `Units` list (Support section only; fixes `773 TD Bn` duplicate); detail `Units` section count reflects rows shown; eligibility/locking and formation unit counts/AV/non-AV step totals unchanged.
- [ ] Unit list rows: horizontally center step count `steps / starting`; place step pips to the right of the unit name in aligned bands, shifting below name when the row container is `< 240px` (component container query); move `Assigned` badge into the same inline badge slot as `Dead` immediately after the name (Dead then Assigned if both); keep 28px action buttons at all widths.

## Testing

- Surface/component tests for header counts/removed step bars, artillery row structure/aria/disabled states/move dialog/intrinsic read-only, Support exclusion + totals unchanged, centered counts, badge placement, container-query markup/classes, display preferences.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Edit mode / Waiting-Arrivals gating (ticket 06), header/folder responsive summaries (ticket 07), Dead Pool click (ticket 08), Support eligibility changes.
