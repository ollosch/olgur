# 05: Paginate Draft-change and Version listings without truncating content

**What to build:** Give Draft changes and released Versions listings an explicit paginated contract with deterministic order and client-side full-page assembly for pending Draft changes. Rules, Index entries, and Game data stay complete-content arrays because the reader and offline cache always load all of them.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [ ] Add pagination with default/max `per_page` and deterministic ordering to `backend/app/Http/Controllers/ModuleDraftChangeController.php` (`changed_at, id`, preserving `pending=1`; 100/500) and `backend/app/Http/Controllers/ModuleVersionController.php` (`released_at desc, created_at desc, id desc`; 25/100). Return the standard Laravel paginated envelope (`data`, `links`, `meta`) and clamp/reject `per_page` consistently.
- [ ] Keep `backend/app/Http/Controllers/RuleController.php`, `IndexEntryController.php`, `GameDatumController.php`, and `ModuleVersionContentController.php` (`rules`, `index`, `game-data`) returning complete arrays (no pagination); preserve deterministic ordering/tie-breakers and cache keyed by version/revision/kind.
- [ ] Add one frontend pagination helper (for example in `frontend/src/lib/`) that follows `links.next`/page metadata to assemble complete arrays, validates envelope shape, and fails clearly when a documented page safety limit is exceeded instead of truncating; update `frontend/src/types/domain.ts` collection types for pagination metadata.
- [ ] Use the helper for pending Draft change loading (`frontend/src/composables/useDraftReview.ts`), preserving the top-level `draft_revision` field. Draft/Released content reads and cache sync/downloads stay direct complete-array reads (`content.ts`, `cacheStore.ts`).
- [ ] Add backend/frontend tests covering page metadata, ordering/tie-breakers, max bounds, multi-page assembly for Draft changes, empty/partial pages, malformed responses, page-limit failure, and existing reader/cache/source-switch behavior. Touch the relevant suites listed in `spec.md`.
- [ ] Document the paginated response contract, page sizes for Draft changes/Versions, complete-array content endpoints, and "reader fetches complete content" approach in `docs/reference/backend.md` and affected frontend reference maps (`docs/reference/frontend/types.md`, `stores.md`, `flows.md`).
- [ ] Verify `docker exec olgur-workspace-1 composer test` and frontend `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`.
