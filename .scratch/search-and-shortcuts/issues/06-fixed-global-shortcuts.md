# 06: Implement the fixed global shortcut map

**What to build:** Wire the final fixed global shortcuts (`b`, `c`, `f`, `Ctrl/Cmd+K`, `h`, `i`, `s`, `t`, `u`) to panels, Super Search scopes, and the SOP.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Update `frontend/src/composables/useGlobalShortcuts.ts`: `b` Bookmarks panel, `c` Tree/Chapters panel, `h` History panel, `f` and `Ctrl/Cmd+K` Super Search `all`, `i` Super Search `index`, `t` Super Search `tables-tools`, `u` Super Search `units` (no-op when unavailable), `s` SOP toggle with existing modal allowance preserved; keep `Escape` and input/modifier/modal guards.
- [ ] Remove old `i`/`t` panel-tab behavior; ensure opening shortcuts while the overlay is open switches its scope safely and closing resets to `all`.
- [ ] Add composable/App tests covering every key, suppression in inputs/modals/with modifiers, scope opening, SOP modal allowance, and `u` no-op when no unit intent is available.
- [ ] Update shortcut documentation in `docs/reference/frontend.md` / `ui-shell.md`.
- [ ] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (shortcuts/App/overlay specs).
