# 06: Implement the fixed global shortcut map

**What to build:** Wire the final fixed global shortcuts (`b`, `c`, `f`, `Ctrl/Cmd+K`, `h`, `i`, `s`, `t`, `u`) to panels, Super Search scopes, and the SOP.

**Blocked by:** 03

**Status:** resolved

- [x] Update `frontend/src/composables/useGlobalShortcuts.ts`: `b` Bookmarks panel, `c` Tree/Chapters panel, `h` History panel, `f` and `Ctrl/Cmd+K` Super Search `all`, `i` Super Search `index`, `t` Super Search `tables-tools`, `u` Super Search `units` (no-op when unavailable), `s` SOP toggle with existing modal allowance preserved; keep `Escape` and input/modifier/modal guards.
- [x] Remove old `i`/`t` panel-tab behavior; ensure opening shortcuts while the overlay is open switches its scope safely and closing resets to `all`.
- [x] Add composable/App tests covering every key, suppression in inputs/modals/with modifiers, scope opening, SOP modal allowance, and `u` no-op when no unit intent is available.
- [x] Update shortcut documentation in `docs/reference/frontend.md` / `ui-shell.md`.
- [x] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (shortcuts/App/overlay specs).

## Comments

Resolved: final fixed shortcut map in `useGlobalShortcuts.ts` (`b` Bookmarks, `c` Tree with activation tick, `h` History, `f`/`Ctrl/Cmd+K` Super Search all, `i` index, `t` tables-tools, `u` units when registry reports unit intent else no-op, `s` SOP with own-modal allowance). Scope shortcuts switch an already-open overlay's scope; panel/SOP keys stay blocked while overlay open; input/contenteditable/modifier/modal suppression and Escape preserved (Ctrl/Cmd+K also blocked by modals). Removed old i/t panel behavior; new shortcut tests, docs updated. Frontend type-check, lint, and Vitest (135 files, 1915 tests) passed.
