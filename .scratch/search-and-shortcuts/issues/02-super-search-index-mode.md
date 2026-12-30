# 02: Move index browsing and search into Super Search index scope

**What to build:** Remove the left-panel Index tab and make Super Search's Index scope provide letter browsing plus hierarchical term-only Index search.

**Blocked by:** 01

**Status:** resolved

- [x] Remove `IndexTab.vue` and the Index tab from the left panel/navigation store; left tabs are Tree, Bookmarks, History. Remove its search-only tests and add equivalent coverage to Super Search.
- [x] Add Super Search scope state with an `index` scope: with an empty query, show letter buttons derived from visible top-level active Index entries and a list when a letter is selected (top-level entries starting with the letter, cap 50 with "more…"); typing searches active visible Index entries by term only using the shared matcher.
- [x] Render index-scope results through the existing `IndexEntryResult` (hierarchy/children expansion, module label, See also sets the query). Keep the overlay keyboard/close behavior and reset scope to `all` on close.
- [x] Update `search.ts` letter-browse helpers/tests (reuse `INDEX_LETTER_BROWSE_CAP` / pagination). Update `useGlobalShortcuts` `i` dispatch placeholder to open index scope (full shortcut ticket 06 owns final mapping; avoid duplicate implementation).
- [x] Update `docs/reference/frontend.md` / `ui-shell.md` for the removed tab and new Super Search index scope.
- [x] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (`searchSurfaces`, `globalSearchOverlay`, `leftPanel`, `IndexEntryResult` specs).

## Comments

Resolved: removed `IndexTab.vue` and the left-panel Index tab/store entry (left tabs are Tree, Bookmarks, History); proofread Index-entry navigation now opens Super Search in Index scope. Added Super Search scope state (`openSearch`/`closeSearch`, reset to `all` on close) with an Index scope showing letter browsing from visible top-level active Index entries (50-entry pagination + more), term-only Index search, hierarchical `IndexEntryResult` results, and See also query updates. Added pure Index letter-browse helpers in `lib/search.ts`; `i` opens Index scope. Docs and tests updated; frontend type-check, lint, and Vitest (133 files, 1883 tests) passed.
