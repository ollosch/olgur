# 01: Shared case rule and term-only Index search

**What to build:** Centralize search matching with the lowercase/uppercase case rule and stop matching Index entry definitions everywhere.

**Blocked by:** None

**Status:** resolved

- [x] Add one shared pure matcher/query helper implementing: trimmed query with no uppercase letters = case-insensitive; query containing at least one uppercase letter = case-sensitive. Export it from the core search lib.
- [x] Apply it in `frontend/src/lib/search.ts`, `lib/tableSearch.ts`, `lib/sopContent.ts`, `lib/asl/units.ts`, and `lib/terrainChart.ts`; preserve ranking order/caps and existing active/visible filtering.
- [x] Change `rankIndexEntry` / Index entry search to match `term` only everywhere; remove definition ranking, definition matching option, and definition-match snippets; keep definitions displayed in result rows. Update `IndexEntrySearchInput` callers/tests.
- [x] Keep acronym `{{A:...}}` exact-term lookup unchanged.
- [x] Update/add tests in `search.spec.ts`, `searchSurfaces.spec.ts`, `tableSearch`, SOP/TEC/Tank search tests: lowercase-insensitive, uppercase-sensitive (including mixed-case queries), Index definitions not searched in Super Search and Index surfaces.
- [x] Update docs describing Index search matching (definition snippets/fields) in `docs/reference/frontend.md`.
- [x] Run `bun run type-check`, `bun run lint`, and Vitest unit suite.

## Comments

Resolved: added shared `createSearchQuery` matcher (trimmed lowercase-insensitive, any uppercase letter case-sensitive) and applied it in `lib/search.ts`, Table picker, SOP content, Tank unit search, and TEC search while preserving single-character ranking behavior per surface. Index entry matching is term-only everywhere; definition ranking, matching option, and snippets were removed while definitions still display. Acronym lookup unchanged. Docs and tests updated; frontend type-check, lint, and Vitest (133 files, 1879 tests) passed.
