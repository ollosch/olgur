# 02: Single left-panel shell owner

**What to build:** The shell owns one left-panel mount for both docked and overlay modes; the left-panel store owns expanded-module state, toggling, docking, pinning, and resize ownership; the header and System view read stores directly instead of forwarding mirrored props and emits.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The left-panel content module is mounted once and switches between docked and overlay presentation under one shell owner.
- [x] Expanded-module state, toggling, docking/pinning predicates, and resize handling have one owner; duplicate prop/emit chains and duplicate resize/dock computations are removed.
- [x] The System header and System view read the left-panel store and content projections directly for panel state.
- [x] Existing provisional panel sizing, dock breakpoint, pin persistence, focus-target behavior, and responsive behavior remain unchanged.
- [x] Component and store tests verify single-mount rendering, docked versus overlay behavior, expansion, resize ownership, and focus targets.
- [x] Frontend tests, type-check, and lint pass; shell reference docs updated where interfaces changed.

## Comments

- Resolved. Added `LeftPanelShell.vue` as the single panel owner mounted by `SystemView`, moving the overlay Sheet out of `SystemHeader` and mounting one `LeftPanelContent` for both surfaces. `leftPanel` store now owns expanded-module toggling, pin/dock predicates, open/pin actions, and remembered width/scroll/focus state; `LeftPanelContent` and `SystemHeader` read stores/content directly with no mirrored panel prop/emit chain. One `useLeftPanelResize` instance in the shell handles reactive docked/overlay bounds and persistence. Updated shell/panel tests and `docs/reference/frontend/stores.md` + `ui-shell.md`.
