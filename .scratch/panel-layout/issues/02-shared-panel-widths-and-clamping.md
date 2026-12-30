# 02: Own one shared right-panel width and enforce 150/100 minimum panel widths

**What to build:** Make the panel/layout state own the single resizable width used by all tools, share it reactively across ToolSurface instances, and clamp left/right/center widths.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Move right-panel width state out of per-mount `ToolSurface` refs into one shared reactive store/composable used by all tools and persisted under one key; switching tools must keep the same for all tools and dragging must propagate immediately. Remove stale per-instance loading/writes.
- [ ] Set left/right minimum width to 150px and center content minimum to 100px; compute effective max/clamped display widths from viewport and other docked panel width; enforce while dragging and on viewport resize. Hover/modal surfaces do not reduce center width.
- [ ] Update `useResizablePanel`/left and right resize composables and any layout container styles (center min-width) to respect the shared clamping; adjust ToolSurface default/min/max logic accordingly.
- [ ] Update/add tests for shared width across tools, persistence, drag/vp clamping (150/150/100), narrow viewports, and modal/overlay non-consumption of center width. Update docs responsive/panel notes.
- [ ] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (resizable panel, ToolSurface, left panel, SystemView specs).
