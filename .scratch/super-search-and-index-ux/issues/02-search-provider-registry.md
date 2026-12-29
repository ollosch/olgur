# 02: Provider registry for search kinds/tools and shared assembly/hydration

**What to build:** Promote built-in search result kinds and toolbar tools to a small provider registry (`id`, `label`, rank/toResult, availability, action) while keeping pure ranking primitives, and share `SearchInput` assembly plus result hydration between `GlobalSearchOverlay.vue` and `IndexTab.vue`.

**Blocked by:** 01 (Tool-owned search registration)

**Status:** ready-for-agent

- [ ] Extend `frontend/src/lib/search.ts` and/or add a pure provider registry module (e.g. `frontend/src/lib/searchProviders.ts`) where built-in kinds (`rule`, `index`, `table`, `sop`, `tool`, `tool-entry`) and tools are descriptors/providers with `id`, `label`, rank/toResult, availability, order/group metadata, and optional action. Fold the tool providers from ticket 01 into the same shape; keep the published-group seam extended, not replaced.
- [ ] Keep pure ranking primitives in `frontend/src/lib/search.ts` exported and independently testable (`rankMatchLower`, `rankRule`, `rankRuleMatches`, `rankIndexEntryMatches`, `rankTableMatches`, `rankSopMatch`, `rankToolMatches`, definition snippets, pagination helpers). `search(input, options)` remains pure (no Vue/Pinia/router/DOM imports) and derives groups/ranking/conversion/order from providers.
- [ ] Add one shared `SearchInput` assembly helper and one shared result hydration helper (e.g. `frontend/src/lib/searchResults.ts` or composable) that build the scope-filtered input from content projections/tool providers/published groups and hydrate `SearchGroup` results (`rulesById`/`indexEntriesById`) for view rows. Refactor `GlobalSearchOverlay.vue` and `components/systems/IndexTab.vue` to use them instead of hand-assembling fields/rehydrating results.
- [ ] Preserve existing behavior: active-Module/visible Index filtering, shared caps (`SEARCH_RESULT_CAP = 10`), `INDEX_LETTER_BROWSE_CAP = 50`, show-all per group, collision-safe `expandedGroupKeys` plus legacy `expandedKinds`, expansion reset on query change, and snippet behavior.
- [ ] Tests: update `frontend/src/__tests__/search.spec.ts` for provider-driven ranking/grouping/conversion; add unit tests proving adding/registering a provider is additive (label/rank/toResult/action without editing search switches); update `globalSearchOverlay.spec.ts`, `globalSearchOverlaySnippetScope.spec.ts`, and Index tab tests for shared assembly/hydration parity.
- [ ] Update docs `docs/reference/frontend/ui-shell.md`, `docs/reference/frontend.md` (and tool docs if provider ownership text changes) to describe the provider registry, pure ranking primitives, and shared assembly/hydration.
- [ ] Verify frontend `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`.
