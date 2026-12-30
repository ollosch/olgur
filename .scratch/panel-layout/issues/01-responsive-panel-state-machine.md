# 01: Implement the 1024px panel state machine and right-panel pin behavior

**What to build:** Unify left/right responsive panel states around a 1024px breakpoint with a small hover/overlay left panel and an always-visible right-panel pin that toggles docked panel versus full-screen modal.

**Blocked by:** None

**Status:** resolved

- [x] Add one shared responsive screen-size query/state (`large` ≥1024px, `small` <1024px) and use it for both left panel and right tool surface instead of the 768px/1500px checks.
- [x] Left panel: large = docked side panel (no pin, hamburger toggles); small = hidden-by-default overlay ("hover") panel (hamburger toggles) with pin button converting to/from docked side panel; selecting a rule closes unpinned overlay; resize transitions follow the spec.
- [x] Right tool panel (`ToolSurface`): pin button always visible; pinned = docked side panel, unpinned = full-screen modal at all sizes; default pinned on large / unpinned on small on first use, persist explicit user choice; keep one-tool-open and pin independence from open/close.
- [x] Update left-panel store/shell, app settings/panel state, `ToolSurface`, `ToolSurfaceHeader`, and `SystemHeader` interactions; move modal shortcut guard logic with the surface state.
- [x] Update/add tests for store state transitions, resize behavior, overlay select-to-close, pin defaults/toggles, and surface types at both breakpoints; update `docs/reference/frontend.md`/`ui-shell.md`.
- [x] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (`leftPanel`, `ToolSurface`, `SystemView`, shortcut guard specs).

## Comments

Resolved: added the shared 1024px `screenSize` store used by the left panel, right tool surface, header trigger, and shortcuts. Left panel now follows the large docked / small hover-overlay state machine with pinned side-panel conversion and resize transitions; right tool surface always shows pin, toggles docked panel vs full-screen modal at both sizes, defaults from screen size, and persists an explicit choice under `settings.rightPanelPinned`. `SystemView` owns the shared tool-surface modal shortcut guard via `gameDataPanel.modalOpen`. Tests and reference docs updated. Frontend type-check, lint, and full Vitest (129 files / 1839 tests) passed.
