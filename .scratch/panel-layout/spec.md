# Responsive Panel State Machine And Shared Panel Widths

Status: ready-for-agent
Type: spec
Date: 2026-12-30
Source: Owner grilling session on 2026-12-30 (features F12 and F14).

## Problem Statement

Left and right panels use different breakpoints (left docked at ≥768px, right tool surface docked only above 1500px or pinned), different pin behavior (left pin appears only on the narrow overlay and closing unpins; right pin is always visible but does nothing above 1500px), and provisional minimum widths. The left narrow panel is a click-opened Sheet with no hover panel behavior, and the states are spread across stores/composables with redundant derived flags.

Right-panel width also misbehaves between Tools: all tools share one `panel-right-width` storage key, but each mounted `ToolSurface` keeps its own loaded size ref and only reloads/clamps on mount. Adjusting SOP/Table and switching to TEC/Tank shows stale or clamped widths, and dragging one tool can appear to change others.

## Solution

Use one `screenSize` breakpoint at 1024px and a small explicit panel state model. On small screens the left panel is an overlay ("hover") panel with a pin button that converts it to a docked side panel; on large screens it is a docked side panel toggled by the hamburger. The right tool panel always has a pin button: pinned = docked side panel, unpinned = full-screen modal; default docked on large and modal on small, with the user's choice persisted. Each panel owns one remembered width shared across all tools; minimum widths are 150px for left/right and 100px for the center, enforced during drag and viewport resize.

## Implementation Decisions

### Breakpoint and screen state

- One breakpoint: `large` = viewport width ≥ 1024px; `small` = below 1024px. Replace the separate left 768px and right 1500px dock queries.
- Resize behavior: switching to `small` closes the requested-open state (`panelOpen = false`, hover panel hidden; a pinned left panel stays docked); switching to `large` opens the left side panel (`panelOpen = true`, right panel uses its persisted pin preference / default).

### Left panel

- Large: docked side panel by default; no pin button; hamburger toggles open/closed.
- Small: unpinned overlay ("hover") panel floating over content, hidden by default; hamburger toggles it; pin button converts it to a docked side panel (and unpin converts it back to the overlay panel). Selecting a rule closes an unpinned overlay; pinned side panel stays.
- Derived visibility: small → `pinned ? side panel : panelOpen ? hover panel : hidden`; large → `panelOpen ? side panel : hidden`.

### Right tool panel

- Pin button is always visible at every screen size (it is the single surface switch).
- `pinned = true` → docked side panel; `pinned = false` → full-screen modal (at both small and large widths, so large tables can be viewed full-screen).
- Default on first use: pinned/docked when `large`, unpinned/modal when `small`. Once the user toggles pin, the choice is persisted; closing a tool never changes pin.
- Keep the shared single-tool-surface behavior (one tool open at a time).

### Widths (F12, F14)

- Left and right panel minimum width = 150px; center content minimum = 100px; panel widths are clamped against the viewport and the other docked panel so the center never drops below 100px. Hover/modal surfaces do not consume center width.
- One remembered right-panel width for all Tools, owned by the panel/layout state (not by each tool mount) and persisted under one key. Switching Tools must show the same current width without stale resets; dragging updates all tools immediately. The Tool just fills available space; tools have no width state.
- Left panel keeps its own persisted width (`panel-left-width`), clamped to its minimum and center constraint.

## Testing Decisions

- Store/composable tests for responsive state: large/small transitions, left open/pinned/overlay/hover states, rule selection closing unpinned overlay, right pin default and persistence, modal/panel surface selection at both sizes, no pin on large left / pin always on right.
- Width tests: clamp calculations for 150px/150px/100px, viewport shrink/narrow cases, drag clamping, shared reactive right width across ToolSurface instances/tools (switching tools preserves width; dragging one updates all), persistence of left/right widths.
- Update existing `leftPanel`, resize composable, ToolSurface, SystemView, and surface specs; update `docs/reference/frontend.md` and `ui-shell.md` responsive descriptions.
- Run `bun run type-check`, `bun run lint`, and Vitest unit suite.

## Out of Scope

- New panel/tool features, changing the tool-surface chrome design, or tool-specific panel widths.
- Remembering per-tool widths.
- Left-panel tab content changes (covered by `search-and-shortcuts`).

## Further Notes

- Owner accepted the simplified state machine (`screenSize`, `panelOpen`, `pinned`) and changed the earlier proposal so the right panel keeps a pin button on large screens to allow full-screen modals.
- Existing local-storage pin/width keys are pre-production; adjust/drop stale values freely without migration code.
