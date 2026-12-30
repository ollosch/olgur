# 01: Implement the 1024px panel state machine and right-panel pin behavior

**What to build:** Unify left/right responsive panel states around a 1024px breakpoint with a small hover/overlay left panel and an always-visible right-panel pin that toggles docked panel versus full-screen modal.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Add one shared responsive screen-size query/state (`large` ≥1024px, `small` <1024px) and use it for both left panel and right tool surface instead of the 768px/1500px checks.
- [ ] Left panel: large = docked side panel (no pin, hamburger toggles); small = hidden-by-default overlay ("hover") panel (hamburger toggles) with pin button converting to/from docked side panel; selecting a rule closes unpinned overlay; resize transitions follow the spec.
- [ ] Right tool panel (`ToolSurface`): pin button always visible; pinned = docked side panel, unpinned = full-screen modal at all sizes; default pinned on large / unpinned on small on first use, persist explicit user choice; keep one-tool-open and pin independence from open/close.
- [ ] Update left-panel store/shell, app settings/panel state, `ToolSurface`, `ToolSurfaceHeader`, and `SystemHeader` interactions; move modal shortcut guard logic with the surface state.
- [ ] Update/add tests for store state transitions, resize behavior, overlay select-to-close, pin defaults/toggles, and surface types at both breakpoints; update `docs/reference/frontend.md`/`ui-shell.md`.
- [ ] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (`leftPanel`, `ToolSurface`, `SystemView`, shortcut guard specs).
