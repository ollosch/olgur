# 01: Tank Tool shell, toolbar entry, session state, and vehicle/ordnance projections

**What to build:** Add the ASL Tank Tool as an integrated System Tool shell with data projections, toolbar/Super Search entry, one-tool-at-a-time state, and session-only tool state.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Add `activeVehicles` and `activeOrdnance` computed projections to `frontend/src/stores/content.ts` (active Modules, filter `type === 'vehicle' | 'ordnance'`, dedupe by slug with selected Module overriding Core), export them, and add store tests.
- [ ] Extend `frontend/src/components/game-data/ToolSurface.vue`: add `'tank'` to `ToolSurfaceKind` and a modal description; preserve shared panel/modal, pin, resize, and `data-test` hooks.
- [ ] Extend `frontend/src/stores/gameDataPanel.ts` with `tankToolOpen`, `toggleTankTool`, `openTankTool`, `closeTankTool`; ensure every tool-open action clears the other tool flags so one surface is active at a time; add store tests.
- [ ] Add `frontend/src/stores/tankTool.ts` session store for active tab (`reference` / `kill-matrix` / `to-hit`), reference filters/selection, kill-matrix selections/conditions, and To Hit profile/conditions; no localStorage/IndexedDB/backend persistence; expose reset for System changes/exits.
- [ ] Mount `TankToolSurface.vue` (placeholder tabs for now) in `frontend/src/views/SystemView.vue`, pass data/close wiring, and close/reset on System id change or when active vehicles and ordnance are both empty.
- [ ] Add the Tank Tool toolbar button in `frontend/src/components/systems/SystemHeader.vue` (`data-test="tank-tool-toolbar-button"`, title/aria-label `Tank Tool`, active pressed state, Lucide icon) shown only when active vehicles or ordnance exist.
- [ ] Add Super Search `SearchTool` entry for Tank Tool with label `Tank Tool` and names `Tank`, `Tanks`, `Vehicles`, `Ordnance`, `To Hit`, `Tank Kill`; handle its action in `GlobalSearchOverlay.vue` to open the tool. (Vehicle/ordnance row publishing is not in this ticket; the generic tool-published-results seam belongs to the Terrain Chart spec.)
- [ ] Add component tests for toolbar visibility/open-close, ToolSurface kind behavior, mutual exclusion with SOP/Tables/Formation Manager, Super Search open, and session reset on System change.

## Testing

- Frontend unit/component tests for store projections, gameDataPanel exclusion, SystemHeader visibility, GlobalSearchOverlay tool action, SystemView mount/close, and tankTool store reset.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Internal Reference/Kill Matrix/To Hit implementations (later tickets).
- Publishing vehicle/ordnance rows to Super Search.
- Backend changes or persistence.
