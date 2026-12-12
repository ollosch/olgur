# 03: Fall back to the Core Sequence of Play

**What to build:** Players always reach the appropriate Sequence of Play (SOP) for their current Module selection.

**Blocked by:** None.

**Status:** resolved

- [x] With no Module selected, the Core SOP opens when present.
- [x] With a Module selected, its SOP takes precedence; when it has none, the Core SOP opens instead.
- [x] When neither SOP exists, the player receives a clear empty state.
- [x] Selection and fallback are verified through the shared SOP surface.

## Comments

Failed source loads are reported in the SOP; previously loaded content remains visible with a warning.
