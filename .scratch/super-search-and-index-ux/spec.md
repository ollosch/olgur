# Super Search And Index UX

Status: ready-for-agent
Type: spec
Date: 2026-12-29
Source: Architecture review cards `search-tool-seam`, `search-provider-registry`, `search-double-navigation`, `index-visibility`, `server-search-scope`, plus the user-requested Super Search result-order change.

## Problem Statement

- `lib/search.ts` already models tools as a generic `SearchTool`/`SearchPublishedGroup` seam, but `GlobalSearchOverlay.vue` hardcodes four tool surfaces (Tables, SOP, TEC, Tank), imports tool-specific stores/helpers, and dispatches actions through tool-id `if` chains. Adding or changing a tool edits the global overlay.
- Search kinds and toolbar tools are hardcoded across result kinds, group order, labels, `SearchInput` assembly, result hydration, and action switches. The overlay and `IndexTab` assemble `SearchInput` and rehydrate results independently, and every new kind/tool touches several switch points.
- Super Search currently orders groups Rules, Index entries, Tables, Sequence of Play, Tools, then tool-published groups. Tool and table results should appear first, followed by Index entries and Rules, with tool-published groups grouped with tool results before Index entries.
- Active Rule-link clicks in Super Search are handled by the overlay (`preventDefault`, no `stopPropagation`) and then bubble to the document-level delegation handler, causing duplicate navigation. Overlay tests mount detached and miss the document delegation wiring.
- Index surfaces disagree about visibility and navigation state: whitespace-only `definition`/`notes` count as content; acronym popups look up `indexEntriesByTerm` without filtering `visibleIndexEntryIds`; letter browsing uses API/module order; the letter toolbar reacts to immediate `search` while results use debounced search, producing transient "No results" states.
- Super Search has no server-side endpoint and silently searches only already-loaded active-scope content. The product decision for launch needs to be recorded and documented rather than implying broader coverage.

## Solution

- Move each tool's Super Search registration, aliases/availability, published groups, and action into that tool's own provider descriptor through the existing generic seam; the overlay only composes providers and dispatches generic targets/actions with no tool-specific imports or `if` chains.
- Introduce a small provider registry for built-in result kinds and tools (`id`, `label`, rank/toResult, availability, action) while keeping pure ranking primitives in `lib/search.ts`. Extend the published-group seam. Share `SearchInput` assembly and result hydration helpers between the overlay and IndexTab.
- Define an explicit Super Search group order: **Tables, Sequence of Play, Tools, tool-published groups, Index entries, Rules** (empty groups omitted; published groups in provider input order with collision-safe keys, positioned after Tools and before Index entries). Update tests and docs.
- Use a single navigation path for search link clicks through the shared navigation outcome; stop the document delegation from handling the same click again; add an integration test with delegation mounted.
- Fix Index consistency: trim-aware blank check in `visibleIndexEntryIds`, acronym lookups filtered through visible entries, deterministic letter list ordering, and align the letter toolbar/empty state with debounced search mode.
- Record the launch decision that Super Search remains client-only over loaded active-scope content; document its scope clearly, add no backend endpoint now, and mark a server-side search seam as a future out-of-scope option.
- Mention the already-recorded deferred items in `.scratch/next-features.md` (rule-picker reference exclusion, trimming eager Index editor mounts/pager/overlay debounce) as out of scope; do not duplicate them as tickets or edit `.scratch/next-features.md`.

## User Stories

1. As a maintainer adding a tool to Super Search, I want the tool module to own its search names, availability, published groups, and action, so that I do not edit `GlobalSearchOverlay.vue` for every tool.
2. As a maintainer adding a new search result kind, I want to register a provider with label/rank/toResult/availability/action, so that new kinds are additive and pure rankers remain independently testable.
3. As a developer, I want the overlay and IndexTab to share `SearchInput` assembly and result hydration, so that search scope and result lookups cannot drift between surfaces.
4. As a user typing a table or tool name, I want Tables, Sequence of Play, Tools, and tool-published results to appear before Index entries and Rules, so that actionable tool results are easy to reach.
5. As a search user, I want tool-published group results (such as TEC Terrain rows) to appear with the tool results before Index entries, so that tool results are grouped together logically.
6. As a reader clicking an active Rule link inside Super Search, I want navigation to occur exactly once with the overlay closed, so that I do not get duplicate route pushes or inconsistent search/reader state.
7. As a reader viewing the Index tab, I want whitespace-only definitions/notes treated as empty, acronym popups to only show visible Index entries, and letter lists in deterministic order, so that all Index surfaces agree.
8. As a reader typing in the Index tab, I want the letter toolbar and empty state to follow the debounced search state, so that I do not see a transient "No results" while the search debounce is pending.
9. As a product owner/maintainer, I want the client-only scope of Super Search explicitly documented, so that readers and future contributors know it searches only loaded active-scope content and a server endpoint is a future option.
10. As a maintainer, I want tests and docs updated for group order, provider seams, single navigation, Index fixes, and search scope, so that behavior stays discoverable and verifiable.

## Implementation Decisions

### Tool-owned Super Search registration and action seam

- Define the tool-owned registration contract (for example in `frontend/src/lib/searchProviders.ts` with tool provider descriptors created via a composable using stores, or provider factory functions co-located with each tool). Each provider declares:
  - stable `id` and result kind/label/order metadata;
  - names/aliases and availability predicate/input;
  - optional published groups (via the existing `SearchPublishedGroup` seam—not replaced);
  - action(s) for its tool result/target (`tool` and `tool-entry` targets) returning whether the action ran.
- Move all tool-specific registration out of `GlobalSearchOverlay.vue`:
  - **Tables:** available when `contentStore.activeTables.length > 0`; label `Tables`, alias `Tables`, tool target `{ kind: 'tool', toolId: 'tables' }`; action preserves `gameDataPanel.toggleTable(contentStore.activeTables[0]?.id ?? null)`.
  - **Sequence of Play:** available when `contentStore.activeSop` exists; label `Sequence of Play`, aliases `SOP`, `Sequence of Play`; action `gameDataPanel.toggleSop()`.
  - **Terrain Effects Chart:** ASL availability via `isTerrainChartAvailableSystem`; label `Terrain Effects Chart`, aliases `Terrain`, `TEC`, `Terrain Chart`; action clears TEC selection and opens TEC; published `Terrain` group from `lib/terrainChart.ts` (`getTerrainChartPublishedGroup`); entry action opens TEC and calls `setTargetRow(entryId)`.
  - **Tank Tool:** available when `contentStore.hasTankData`; label `Tank Tool`, aliases `Tank`, `Tanks`, `Vehicles`, `Ordnance`, `To Hit`, `Tank Kill`; action `gameDataPanel.openTankTool()`; publishes no group.
- `GlobalSearchOverlay.vue` removes tool-specific imports/stores (`terrainChart`, Tank/ASL checks, `getTerrainChartPublishedGroup`, `TERRAIN_CHART_TOOL_ID`, etc.), the `toolEntries`/`publishedGroups` if-chain, and `performToolAction`/`performToolEntryAction`; it composes tool providers and dispatches generic target actions through the registry. Keep core Rules/Index/Tables rendering and generic row rendering.
- Tests: provider/registry unit tests for availability/names/actions/published groups; update `globalSearchOverlay.spec.ts` to cover each tool result/action through the new seam and assert overlay behavior without tool imports. Update `docs/reference/frontend/ui-shell.md`, `docs/reference/frontend/asl-terrain-chart.md`, `docs/reference/frontend/asl-tank-tool.md`, and `docs/reference/frontend.md` where they describe overlay-hardcoded tool registration.

### Provider registry for kinds and tools; shared assembly/hydration

- Extend `frontend/src/lib/search.ts` / add a pure registry module (for example `frontend/src/lib/searchProviders.ts`) with a provider shape containing `id`, `label`, rank/toResult (or equivalent pure ranking + conversion pair), availability, order/group metadata, and optional action. Built-in result kinds (`rule`, `index`, `table`, `sop`, `tool`, `tool-entry`) and toolbar tools become providers/descriptors; keep pure ranking primitives (`rankRule`, `rankRuleMatches`, `rankIndexEntryMatches`, `rankTableMatches`, `rankSopMatch`, `rankToolMatches`, `rankMatchLower`, snippets, pagination helpers) exported and independently tested.
- `search(input, options)` consumes providers/provided groups while keeping its pure, Vue/Pinia/router/DOM-free contract. Providers are additive: adding a kind/provider adds ranking/conversion/order/action without editing multiple switch points. Published-group seam remains supported and is produced/extended by providers.
- Shared helpers (for example `frontend/src/lib/searchResults.ts` or a composable) own:
  - **SearchInput assembly:** one path constructs the scope-filtered input (`query`, `allRules`, `allIndexEntries`, `activeTables`, `activeSop`, tool entries, published groups, `activeModuleIds`, `visibleIndexEntryIds`) for the overlay and the Index-only subset for `IndexTab`, instead of both components hand-assembling fields.
  - **Result hydration:** one helper maps `SearchGroup[]` results to view items (fetching `rulesById`/`indexEntriesById` where applicable) for both overlay and `IndexTab`.
- Keep expansions reset-on-query-change, collision-safe `expandedGroupKeys`, per-group cap/show-all, and `expandedKinds` compatibility behavior. Do not build new pager UI beyond existing show-all controls.
- Tests: update `search.spec.ts` for provider-driven ranking/grouping/ordering and kept pure primitives; add registry tests; update `globalSearchOverlay.spec.ts` and Index tab tests for shared hydration/assembly behavior.

### Explicit Super Search result order

- Set the explicit group order to: **Tables, Sequence of Play, Tools, tool-published groups, Index entries, Rules**. Empty groups are omitted. Tool-published groups (all providers' `publishedGroups`, in provider input order, each with collision-safe `published:<providerId>` key and existing labels/caps/show-all) appear after the built-in Tools group and before Index entries; they are not appended after Rules.
- Refactor `SEARCH_KIND_ORDER` / search grouping so the order is data-driven from provider order/metadata (for example `SEARCH_GROUP_ORDER = ['table', 'sop', 'tool', 'tool-entry', 'index', 'rule']` with published groups taking the `tool-entry` slot before `index`) rather than a hardcoded old sequence. Labels remain `Tables`, `Sequence of Play`, `Tools`, provider label (e.g. `Terrain`), `Index entries`, `Rules`.
- `IndexTab` only exposes the Index group, so its relative behavior is unchanged beyond shared assembly/hydration.
- Update tests: `search.spec.ts` group order including published groups before Index/Rules and collision-safe keys; `globalSearchOverlay.spec.ts` fixed kind order expectation becomes Tables/Sequence of Play/Tools/[published groups]/Index entries/Rules; TEC group order test and any empty-group assertions. Update docs: `docs/reference/frontend/ui-shell.md`, `docs/reference/frontend.md`, `docs/reference/frontend/asl-terrain-chart.md`, and any Tank/TEC docs stating published groups follow built-ins or old kind order.

### Single navigation path for Super Search link clicks

- Make one navigation path for rendered Rule links inside Super Search:
  - Route active/disabled link clicks through the shared navigation outcome (`interactionStore.navigateRule`/`navigateRange` / the registered `useRuleDelegation` outcome) rather than an overlay-only route push that competes with document delegation. Include closing the overlay on navigation and handling disabled links without navigation.
  - Ensure the document-level delegation handler does not process the same click a second time when the overlay handled it (for example guard on `defaultPrevented` and/or stop propagation on every handled link including active links; use one owner for the click).
  - Preserve row/span click behavior: clicking the result row's Rule-number span selects the row normally; only actual anchors use link resolution. Preserve range deep-link behavior (`system-rule` + `?to=`) and overlay close.
- Add an integration test that mounts the overlay with `useRuleDelegation`/navigation registration attached to the document (and real DOM events or equivalent document dispatch), clicks an active Rule link inside search results, and asserts exactly one router push/navigation, overlay closure, and no duplicate handler effect. Keep detached overlay tests passing under the new single path.
- Update `docs/reference/frontend/ui-shell.md` Rule Popup/Global Search navigation notes.

### Index visibility, acronym lookup, and letter browsing

- `stores/content.ts` `visibleIndexEntryIds`: `hasContent` uses trim-aware checks—`definition.trim() !== ''`, `notes?.trim() !== ''`, and only non-blank trimmed entries in `rule_refs`/`see_also` count. Cascade upward behavior, broken-reference visibility, and circular-parent guard remain. Add `content.spec.ts` cases for whitespace-only definition/notes/refs and parent cascade.
- Acronym lookup (`composables/useRuleDelegation.ts` and `SystemView.vue` wiring): `acronymEntries(term)` filters top-level matching entries through `contentStore.visibleIndexEntryIds` (hidden entries never open acronym popups; a term with only hidden/nested entries produces the existing "No Index entry found for `<term>`" message). Update `useRuleDelegation.spec.ts`/`ruleLinkStates`-related acronym tests and docs.
- `IndexTab.vue`: deterministic letter browsing—`availableLetters` derived from visible top-level entries in stable sorted order; `letterEntries` sorted deterministically (e.g. alphabetical by trimmed term with stable id/module tie-break) instead of API/module order. Align the letter toolbar, displayed mode, and empty-state conditions with debounced search (`isSearchMode`/`debouncedSearch`) so the toolbar is shown/hidden and "No results" is determined by the same debounced mode used for search results; resetting active letter/expansion on query changes must not create a transient empty state. Add Index tab tests with fake timers for debounce transitions, hidden entries, deterministic sort, and acronym visibility.
- Update `docs/reference/frontend/ui-shell.md` and `docs/reference/frontend/stores.md` Index/acronym/letter visibility notes.

### Super Search scope: client-only launch decision

- Record and document the decision: for launch, Super Search remains **client-only**, searching only content already loaded/downloaded for the active scope (Core-only with no selected Module, otherwise Core + selected Module), filtered by active/visible projections. It does not search inactive/unsubscribed Modules, released snapshots not downloaded, other Modules' unloaded content, or across Systems.
- No backend search endpoint, route, index table, or API client is added now. Mark a server-side search interface over released/draft scope (with permission parity) as a future option/out of scope. Add the explicit scope note to `docs/reference/frontend.md` and `docs/reference/frontend/ui-shell.md` (and a comment/header docblock in `frontend/src/lib/search.ts` if helpful). Existing tests already cover active-Module/visible filtering; add any missing scope assertions if needed.

### Out of scope / deferred notes reference

- `.scratch/next-features.md` already records deferred follow-ups: **Rule picker reference exclusion** (normalize stored refs before excluding linked Rules in `RuleSearchInput`/`EditIndexEntryDialog`) and **trim eager Index mounts and duplicate pager/hydration logic / overlay search debounce** (`EditIndexEntryDialog` lazy mount, shared pager/hydration, debounce/memoize overlay search if needed). Do not duplicate these as tickets or edit `next-features.md`; the shared assembly/hydration helper required by ticket 02 covers only the requested overlay/IndexTab input assembly and result hydration, leaving lazy editor mounts, extra pager changes, and overlay debounce out of scope.

## Testing Decisions

- Frontend checks for each ticket: `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`. No backend/PHP changes are expected; run `docker exec olgur-workspace-1 composer test` only if backend files change.
- Primary suites: `frontend/src/__tests__/search.spec.ts`, `globalSearchOverlay.spec.ts`, `globalSearchOverlaySnippetScope.spec.ts`, `content.spec.ts`, `tableSurface.spec.ts`/`tablePicker.spec.ts` where Index/picker behavior touches, `composables/__tests__/useRuleDelegation.spec.ts`, `useRuleLinkTargets.spec.ts`, `ruleLinkStates.spec.ts`, and any new provider/search-results/IndexTab specs. Add a document-delegation integration test for single navigation.
- Keep pure ranking/provider helpers unit-testable without Vue/Pinia/DOM. Do not weaken existing overlay/Index/TEC/Tank coverage when moving seams; keep behavior parity for aliases, availability, snippets, caps/show-all, and actions.

## Out of Scope

- Adding any server-side Super Search backend endpoint, search index, or cross-system search; only record/document the client-only launch decision and future option.
- Rule-picker reference exclusion (`RuleSearchInput`/`EditIndexEntryDialog`) and lazy-mounting `EditIndexEntryDialog`; already in `.scratch/next-features.md`.
- Additional pager UI/behavior beyond existing show-all, and debounce/memoize overlay search unless needed for the requested changes; already noted in `.scratch/next-features.md`.
- Changing ranking formulas, match scoring, snippet length, per-group caps, Index definition matching, or tool-specific search content (e.g. publishing Tank vehicle rows or TEC cell contents).
- Redesigning Super Search visual styling/placement or adding new tools/result kinds beyond making the seam additive.
- Modifying `.scratch/next-features.md`.

## Further Notes

- Review cards live in `/tmp/opencode/architecture-review-20261229-122601.html` (`search-tool-seam`, `search-provider-registry`, `search-double-navigation`, `index-visibility`, `server-search-scope`); all five are mapped to tickets 01–06, plus the explicit group-order change in ticket 03.
- Card `search-tool-seam` notes timing: perform tool action registration first, then fold built-in kinds/tools into the same provider shape; card `search-provider-registry` overlaps and explicitly defers to that ordering.
- Card `search-tool-seam` also mentions debouncing overlay input/measuring large-scope typing; that remains deferred per `.scratch/next-features.md` and is not a ticket here.
- No ADR is required for the reversible search/index UI seams; the client-only search scope is recorded in docs as a product decision.
