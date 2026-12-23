# 01: Unified Rule and Index search across surfaces

**What to build:** One pure ranked-search module owns visibility, ranking, ordering, grouping, result caps, and show-all for Rule and Index search. Rules match number and title only (never body content); Index entries match term and definition with definition snippets. The global overlay, Index tab, and search inputs use the shared module.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] One pure search module owns active-scope filtering, visible Index-entry filtering, ranking, sorting, grouping, result caps, and show-all behavior; it has no Vue, Pinia, router, or DOM dependency.
- [x] Rule results match number and title only; Rule body content is never searched.
- [x] Index results match term and definition; definition matches include a short snippet and rank after term matches; root/nested ordering matches existing rules.
- [x] The global search overlay, Index tab, Rule search input, and Index-entry search input consume the shared module instead of local ranking/filtering/cap copies.
- [x] Index tab letter browsing and existing keyboard open/close/navigation/selection behavior remain preserved.
- [x] Result shape includes kind, stable identity, label, optional snippet, and navigation target, ready for future result kinds but with no contributor registry.
- [x] Tests cover Rule number/title ranking, explicit no-body-match behavior, Index definition snippets, visibility/active scope, shared caps/show-all, and integration through all search surfaces.
- [x] Frontend tests, type-check, and lint pass; reference docs updated where interfaces changed.

## Approach

- Added `frontend/src/lib/search.ts`, a pure module with no Vue/Pinia/router/DOM imports. It owns query normalization, active-Module and visible-Index filtering, ranking/sorting, grouping in fixed kind order, the shared result cap (`SEARCH_RESULT_CAP = 10`), show-all (`expandedKinds`) with `total`/`hiddenCount`, and shared pagination (`paginateItems` plus `INDEX_LETTER_BROWSE_CAP = 50`).
- Moved the ranking primitives (`rankMatchLower`, `rankRule`, `compareIndexEntries`) out of `lib/utils.ts` into the search module and replaced the old `utils.spec.ts` ranking tests with `search.spec.ts`. `SEARCH_DEBOUNCE_MS` stays in utils.
- Results use a generic shape (`kind`, stable `id`, `label`, optional `snippet`, discriminated navigation `target`) with Rule and Index kinds. No contributor registry or speculative tool schema is added.
- Rules match number/title only; body content is never read. Index entries match term and definition (`matchDefinitions` option lets pickers stay term-only), with term matches ranked before definition matches and definition-only matches carrying a short plain-text snippet.
- `GlobalSearchOverlay.vue` renders grouped results from the module, expands per kind, resets expansions when the query changes, preserves Rule-link handling/Enter selection/states, and passes the snippet to `IndexEntryResult`.
- `IndexTab.vue` runs debounced text search through the module using the shared Index group/cap/show-all, while letter browsing remains separate with its 50-entry cap via `paginateItems`.
- `RuleSearchInput.vue` and `IndexEntrySearchInput.vue` use the module's ranked helpers (`rankRuleMatches`, `rankIndexEntryMatches`) with their existing scopes, exclusions, `rootOnly`, term-only Index behavior, and compact uncapped dropdowns.
- `IndexEntryResult.vue` accepts an optional `snippet` prop and presents it in place of the full definition for definition matches, leaving term/letter results unchanged.
- Updated `docs/reference/frontend.md` and `docs/reference/frontend/ui-shell.md`, and added pure module plus integration surface specs (`search.spec.ts`, `searchSurfaces.spec.ts`, extended `globalSearchOverlay.spec.ts`).

## Result

- One shared search policy now drives Rule and Index search across the overlay, Index tab text search, and both pickers.
- Rules never match body content; Index definitions are searchable with snippets; hidden/inactive entries are filtered by the module.
- Shared cap/show-all and pagination behavior is centralized; Index letter browsing keeps its separate browsing flow and 50-entry cap.
- `frontend/src/__tests__/search.spec.ts` covers ranking primitives, result shape, no-body-match regression, active/visible filtering, term/definition ordering and snippets, grouping, caps/show-all, normalization, picker helpers, and pagination.
- `frontend/src/__tests__/searchSurfaces.spec.ts` and `globalSearchOverlay.spec.ts` cover integration through the overlay, Index tab, `RuleSearchInput`, and `IndexEntrySearchInput`.
- `utils.spec.ts` removed after moving its ranking tests into `search.spec.ts`.

## Comments

- Checks: `cd frontend && bunx vitest --run` (1235 passed), `cd frontend && bun run type-check`, `cd frontend && bun run lint`.
- The Index tab's old separate nested-results toggle is replaced by the shared group cap/show-all policy, as required by this ticket; text-search results now include root and nested entries in the single Index group while letter browsing remains root-only.
- Ticket 02 (Tables/SOP/tool names) remains out of scope; the result shape, fixed kind ordering, and grouping seam are ready for it without adding a contributor registry now.
