# 01: Merge tool header into integrated toolbar across all tools

**What to build:** Remove the standalone `ToolSurface` title/pin/close header row and integrate the title, pin/close controls, and each tool's existing top-row controls into one compact toolbar for SOP, Table, Terrain Effects Chart, Formation Manager, and Tank Tool. Preserve accessibility, narrow-width reachability, and existing test hooks.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] `ToolSurface` stops rendering a separate header row; title/pin/close are provided to descendant surfaces while existing `*-panel-header`, `*-panel-title`, and `*-panel-controls` hooks remain.
- [x] SOP toolbar merges title + search + settings + pin/close.
- [x] Terrain Effects Chart toolbar merges title + search + PTO/DTO/Reset/Save + pin/close.
- [x] Formation Manager toolbar merges title + status/settings/Clear Done/Save + pin/close.
- [x] Table toolbar merges title + pin/close without introducing a separate header line above the document content.
- [x] Tank Tool toolbar merges title + existing top-row controls + pin/close (the tab row is later replaced by the Calculator toggle in ticket 04).
- [x] Integrated rows stay single-line when they fit, wrap only when the container is too narrow, keep the title accessible (visually hidden if needed), and keep pin/close reachable at narrow docked widths.
- [x] Update affected surface/SystemView tests and verify frontend `test:unit -- --run`, `type-check`, and `lint`.
