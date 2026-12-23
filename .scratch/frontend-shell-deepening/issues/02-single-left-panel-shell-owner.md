# 02: Single left-panel shell owner

**What to build:** The shell owns one left-panel mount for both docked and overlay modes; the left-panel store owns expanded-module state, toggling, docking, pinning, and resize ownership; the header and System view read stores directly instead of forwarding mirrored props and emits.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The left-panel content module is mounted once and switches between docked and overlay presentation under one shell owner.
- [ ] Expanded-module state, toggling, docking/pinning predicates, and resize handling have one owner; duplicate prop/emit chains and duplicate resize/dock computations are removed.
- [ ] The System header and System view read the left-panel store and content projections directly for panel state.
- [ ] Existing provisional panel sizing, dock breakpoint, pin persistence, focus-target behavior, and responsive behavior remain unchanged.
- [ ] Component and store tests verify single-mount rendering, docked versus overlay behavior, expansion, resize ownership, and focus targets.
- [ ] Frontend tests, type-check, and lint pass; shell reference docs updated where interfaces changed.
