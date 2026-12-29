# Read-path performance and bounded listings

Status: ready-for-agent
Type: spec
Date: 2026-12-29
Source: Pre-release architecture review card `read-path-cost` ("Bound and batch the core read paths").

## Problem Statement

Several core read paths scale with row counts through per-row queries, full-table loads, or unbounded listings. The largest Systems will feel this first:

- Permission maps are computed with repeated policy queries per System/Module row, including `ModuleResource::permissions` resolving each Module's System again.
- `SystemManifestController` queries the latest released version once per Module.
- `DiscoverableSystemsController` eager-loads every version, including unreleased snapshots, and filters them in PHP.
- `SystemPolicy::lint` queries Modules and editor subscriptions per Module; `RuleNumberIntegrity::conflictsWithLatestReleases` queries the latest released version per sibling Module.
- Rules, Index entries, Game data, Draft changes, and Versions listings return every row with no pagination or bound.
- `ProofreadController::status` loads every proofread row in a System and aggregates in PHP.
- Released version content cache entries use `Cache::rememberForever`, so superseded revisions accumulate without bound.

The reader must still load complete Rules, Index entries, and Game data for link resolution, search, editing, and offline caching; bounding these endpoints must not silently truncate content.

## Solution

- Batch permission-map inputs and latest-release lookups per request so query counts stay flat as Systems and Modules grow.
- Filter Discoverable's version eager load to released versions in SQL.
- Remove remaining policy/service/resource N+1 queries.
- Add explicit pagination with deterministic ordering to growth-prone listings, and make reader/cache/Draft-review clients follow pages to assemble complete content with a hard safety bound.
- Aggregate proofread counts in SQL.
- Give released version content cache entries a finite TTL and forget superseded revision keys after a back-edit.
- Add query-count regression tests as the performance guardrail (no fragile wall-clock benchmarks) and update backend/frontend reference docs with the pagination and cache contracts.

## Implementation Decisions

### Permission maps

- Add batch permission-map entry points on `PermissionMap` that resolve all inputs for a listing once (user memberships/admin/proofreader state, subscriptions per Module, System/Module relations) and compute the same `system.*` and module permission maps as the single-item policies. Policies remain authoritative; share the decision logic rather than duplicating role rules.
- `SystemController::index` and `ModuleController::index` pass the preloaded/current user and batched permission maps to their resources; resources do not call `PermissionMap` per row.
- `ModuleResource::permissions` must not call `Module::system()->firstOrFail()` per row. Pass/rely on the already known System or a preloaded `system` relation while preserving the serialized `permissions` payload exactly.
- Single-resource store/show/update responses keep returning the same permission maps.
- Keep the pre-existing super-admin projection (`allModulePermissions(true)`) and `Gate::before()` bypass behavior unchanged.
- Coordinate with the security review's `permission-ui-gates` and `proofread-projection` work: this spec owns query batching only and must not change permission semantics or policy outcomes.

### Manifest and Discoverable

- `SystemManifestController` fetches the latest released version for all Modules in one query/set of bounded queries (for example an eager-loaded latest-released relation with a deterministic tie-break `released_at desc, id desc`). Modules with no released version still appear with null version fields and `content: null`.
- `DiscoverableSystemsController` eager-loads only released versions in SQL (`whereNotNull('released_at')`), so `DiscoverableSystemResource` no longer loads or filters unreleased versions in PHP. The `publiclyAvailable` core-release check remains unchanged, and `release_summary` behavior/tests stay the same.
- Add a `lookup`/relation helper on `Module` for latest released version that works with eager-loaded released versions and avoids loading every version when not eager-loaded.

### N+1 removals

- `SystemPolicy::lint` uses the single-query editor check (`System::hasEditorSubscription` or equivalent), not `modules()->get()` plus `isEditor()` per Module. Keep the same authorization outcome; module-visibility scoping belongs to the separate `lint-scope` security ticket.
- `RuleNumberIntegrity::conflictsWithLatestReleases` resolves all sibling Modules' latest released version IDs in one query (or one joined query) instead of calling `latestReleasedVersion()` per Module, while preserving the existing collation-aware chunked comparison and SQLite chunking behavior.
- `ModuleResource::permissions` per-row System lookup is removed by the permission-map batch work above.

### Pagination of growth-prone listings

All affected endpoints return a standard Laravel paginated envelope: `data`, `links` (including `next`), and `meta` (`current_page`, `last_page`, `per_page`, `total`). Responses must have deterministic ordering with a unique tie-breaker so pages cannot skip or duplicate rows.

- Draft Rules collection (`RuleController::index`): ordered `sort_order, id`, default `per_page` 500, maximum 1000.
- Draft Index entries collection (`IndexEntryController::index`): ordered `term, id`, default `per_page` 500, maximum 1000.
- Draft Game data collection (`GameDatumController::index`): ordered by a stable deterministic order (id or `type, slug, id`; choose one and test it), default `per_page` 500, maximum 1000.
- Released version content collections (`ModuleVersionContentController` rules/index/game-data): ordered like the corresponding draft kind, default `per_page` 500, maximum 1000. The manifest `?rev=` query stays intact on page links.
- Draft changes (`ModuleDraftChangeController::index`): keep the `pending=1` filter, order `changed_at, id`, default `per_page` 100, maximum 500.
- Released versions (`ModuleVersionController::index`): order `released_at desc, id desc`, default `per_page` 25, maximum 100.
- `per_page` is validated/clamped to the maximum (invalid values rejected or clamped consistently and documented); unknown query parameters are ignored. No endpoint may return an unbounded collection.

Reader and cache behavior must not break complete loading:

- Add one frontend pagination helper that follows pagination `links.next`/page metadata until the last page, preserving existing query strings (for example `rev`), validating the envelope, and failing clearly if the page count exceeds a documented safety limit rather than silently truncating.
- Use the helper for Draft content network reads (`readSourceKind` in `frontend/src/stores/content.ts`), released manifest URL reads (`fetchAuthenticatedCollection`), Draft cache sync and Released cache pin collection downloads (`frontend/src/stores/cacheStore.ts`), and pending Draft change loading (`frontend/src/composables/useDraftReview.ts`).
- Cached source records still store the complete assembled arrays, so offline reading, source switching, link resolution, search, and editing remain unchanged.
- Update the shared fake content source (`frontend/src/__tests__/helpers/fakeContentSource.ts`) to serve paginated envelopes and test multi-page assembly, empty pages, malformed envelopes, and safety-limit failure.
- Released content payload shape changes from a bare array to the paginated envelope (pre-production; no compatibility shim required). Update `types.md`/backend docs accordingly.

### Proofread aggregation

- `ProofreadController::status` computes per-entity distinct-user counts and the current user's own flag in SQL (`GROUP BY` the entity key with `COUNT(DISTINCT user_id)` and a `me` aggregate/expression) instead of loading every Proofread row into PHP.
- Keep the response shape and threshold behavior compatible with the current contract unless the separate `proofread-projection` security spec lands first; coordinate `(entity_type, entity_id)` grouping and viewable-Module filtering with that spec, without changing authorization/projection semantics in this ticket.
- Query count stays constant regardless of the number of proofread rows or users.

### Version content cache

- Replace `Cache::rememberForever()` in `ModuleVersionContentController` with a bounded TTL (24 hours) via one shared cache-key/helper seam, and expose a forget operation for a specific version revision/kind.
- After a successful back-edit increments a `ModuleVersion` revision in `ApplyModuleVersionBackEdit`, forget the three content keys for the superseded revision so old payloads are retired immediately. Publishing a new version needs no old-key cleanup because it creates a new version ID; old version caches expire by TTL.
- Keep the key format including version ID, revision, and kind so browser `?rev` cache-busting and revision behavior remain correct.

### Tests and benchmarks

- Backend tests use query logs/listeners to assert query counts stay flat when seeded System/Module/version/proofread counts increase (for example small vs large fixtures with equal counts), not wall-clock timing thresholds. These query-count tests are the benchmark/regression guardrail.
- Cover permission map equivalence (batched output equals single-item policy output for admin/editor/subscriber/proofreader/super_admin), manifest latest selection/ties, Discoverable only counts released versions, N+1 fixes, pagination metadata/order/max bounds, multi-page frontend assembly, SQL proofread counts including unique users/me/threshold, cache TTL and superseded-key forget on back-edit, and docs contracts.

## Testing Decisions

- Backend: `docker exec olgur-workspace-1 composer test` after any PHP change, including full coverage/type coverage/PHPStan/lint gates.
- Frontend (pagination helper, content/cache/Draft-review loaders): `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`.
- Update existing suites rather than adding parallel assertions: `SystemControllerTest`, `ModuleControllerTest`, `PermissionMapTest`, `SystemManifestControllerTest`, `DiscoverableSystemsTest`, `SystemLintTest`, `RuleNumberIntegrityTest`, `RuleControllerTest`, `IndexEntryControllerTest`, `GameDatumControllerTest`, `ModuleDraftChangeTest`, `ModuleVersionControllerTest`, `ModuleVersionContentControllerTest`, `ProofreadControllerTest`, `ModuleVersionBackEditTest`, plus frontend `content-kind-loader.spec.ts`, `content-manifest.spec.ts`, `content-cache-first.spec.ts`, `draft-content-cache.spec.ts`, `automatic-released-cache.spec.ts`, `cacheStore.spec.ts`, `useDraftReview.spec.ts`, `ReleaseVersionDialog.spec.ts`.

## Out of Scope

- Changing authorization semantics, permission projection values, proofread visibility scoping, or lint visibility scoping (owned by the separate security workstream).
- Offline/local-first state changes, new caching layers, or changing what content the reader holds in memory.
- Pagination UI redesigns for admin screens beyond following pages to preserve current behavior.
- Renaming content kinds or API paths; vocabulary reconciliation is owned by `.scratch/naming-and-docs/`.
- Changing search ranking or moving content fetches to per-record lazy loading; the reader still requires complete content.

## Further Notes

- Coordinate with the security review tickets touching `PermissionMap`, `ProofreadController`, `SystemPolicy`, and `RuleNumberIntegrity` so only one spec changes each semantic contract.
- The read-path contracts (pagination envelope/default/max page sizes, cache TTL/key forgetting, query-count expectations) must be reflected in `docs/reference/backend.md` and affected frontend reference maps as tickets land.
