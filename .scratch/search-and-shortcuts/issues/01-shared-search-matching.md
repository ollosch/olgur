# 01: Shared case rule and term-only Index search

**What to build:** Centralize search matching with the lowercase/uppercase case rule and stop matching Index entry definitions everywhere.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Add one shared pure matcher/query helper implementing: trimmed query with no uppercase letters = case-insensitive; query containing at least one uppercase letter = case-sensitive. Export it from the core search lib.
- [ ] Apply it in `frontend/src/lib/search.ts`, `lib/tableSearch.ts`, `lib/sopContent.ts`, `lib/asl/units.ts`, and `lib/terrainChart.ts`; preserve ranking order/caps and existing active/visible filtering.
- [ ] Change `rankIndexEntry` / Index entry search to match `term` only everywhere; remove definition ranking, definition matching option, and definition-match snippets; keep definitions displayed in result rows. Update `IndexEntrySearchInput` callers/tests.
- [ ] Keep acronym `{{A:...}}` exact-term lookup unchanged.
- [ ] Update/add tests in `search.spec.ts`, `searchSurfaces.spec.ts`, `tableSearch`, SOP/TEC/Tank search tests: lowercase-insensitive, uppercase-sensitive (including mixed-case queries), Index definitions not searched in Super Search and Index surfaces.
- [ ] Update docs describing Index search matching (definition snippets/fields) in `docs/reference/frontend.md`.
- [ ] Run `bun run type-check`, `bun run lint`, and Vitest unit suite.
