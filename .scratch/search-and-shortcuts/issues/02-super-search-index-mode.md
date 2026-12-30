# 02: Move index browsing and search into Super Search index scope

**What to build:** Remove the left-panel Index tab and make Super Search's Index scope provide letter browsing plus hierarchical term-only Index search.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Remove `IndexTab.vue` and the Index tab from the left panel/navigation store; left tabs are Tree, Bookmarks, History. Remove its search-only tests and add equivalent coverage to Super Search.
- [ ] Add Super Search scope state with an `index` scope: with an empty query, show letter buttons derived from visible top-level active Index entries and a list when a letter is selected (top-level entries starting with the letter, cap 50 with "more…"); typing searches active visible Index entries by term only using the shared matcher.
- [ ] Render index-scope results through the existing `IndexEntryResult` (hierarchy/children expansion, module label, See also sets the query). Keep the overlay keyboard/close behavior and reset scope to `all` on close.
- [ ] Update `search.ts` letter-browse helpers/tests (reuse `INDEX_LETTER_BROWSE_CAP` / pagination). Update `useGlobalShortcuts` `i` dispatch placeholder to open index scope (full shortcut ticket 06 owns final mapping; avoid duplicate implementation).
- [ ] Update `docs/reference/frontend.md` / `ui-shell.md` for the removed tab and new Super Search index scope.
- [ ] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (`searchSurfaces`, `globalSearchOverlay`, `leftPanel`, `IndexEntryResult` specs).
