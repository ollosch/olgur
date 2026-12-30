# 02: Own one shared right-panel width and enforce 150/100 minimum panel widths

**What to build:** Make the panel/layout state own the single resizable width used by all tools, share it reactively across ToolSurface instances, and clamp left/right/center widths.

**Blocked by:** 01

**Status:** resolved

- [x] Move right-panel width state out of per-mount `ToolSurface` refs into one shared reactive store/composable used by all tools and persisted under one key; switching tools must keep the same for all tools and dragging must propagate immediately. Remove stale per-instance loading/writes.
- [x] Set left/right minimum width to 150px and center content minimum to 100px; compute effective max/clamped display widths from viewport and other docked panel width; enforce while dragging and on viewport resize. Hover/modal surfaces do not reduce center width.
- [x] Update `useResizablePanel`/left and right resize composables and any layout container styles (center min-width) to respect the shared clamping; adjust ToolSurface default/min/max logic accordingly.
- [x] Update/add tests for shared width across tools, persistence, drag/vp clamping (150/150/100), narrow viewports, and modal/overlay non-consumption of center width. Update docs responsive/panel notes.
- [x] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (resizable panel, ToolSurface, left panel, SystemView specs).

## Comments

Resolved: right-panel width is now one shared reactive `gameDataPanel.panelWidth` persisted under `panel-right-width`, with `useRightPanelResize` reading/writing it so all tools share and immediately propagate drags. Shared clamping in `lib/panelWidths.ts` enforces 150px left/right minimums and a 100px center minimum against the viewport and other docked panel for drag and resize, with hover overlays and modals not consuming center width; `SystemView` center has `min-w-[100px]`. Tests and responsive/panel docs updated. Frontend type-check, lint, and full Vitest (131 files / 1849 tests) passed.
