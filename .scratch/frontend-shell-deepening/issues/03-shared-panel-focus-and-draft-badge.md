# 03: Shared panel focus and Draft badge

**What to build:** One panel-focus module provides focus-on-open and wrapped up/down navigation for Bookmarks, History, Tree, and Index with one disabled-entry rule, and Bookmarks and History share one Draft badge marker.

**Blocked by:** 02 — Single left-panel shell owner

**Status:** resolved

- [x] One reusable panel-focus/navigation module discovers eligible entries, focuses the first entry on activation, and wraps up/down arrow navigation.
- [x] Bookmarks, History, Tree, and Index use the shared module instead of local focus/arrow-key copies.
- [x] Disabled entries are treated consistently across tabs, including skipping or disabling them with one rule.
- [x] Bookmarks and History use one shared Draft badge marker.
- [x] Tests cover focus-on-open, wrap-around navigation, disabled-entry handling, and Draft badge rendering.
- [x] Frontend tests, type-check, and lint pass.

## Comments

- Resolved. Added `usePanelFocus.ts` as the single panel focus/navigation module (eligible entry discovery, activation focus, wrapped ↑/↓ navigation, one disabled-entry rule for `disabled`/`aria-disabled`), used by Bookmarks, History, Tree, and Index. Extracted the shared `DraftBadge.vue` marker used by both Bookmarks and History. Added composable, badge, and SystemView tab/tree tests; updated `docs/reference/frontend/ui-shell.md` and `stores.md`.
