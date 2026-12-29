# 02: Batch latest released version lookup in the manifest

**What to build:** Load each Module's latest released `ModuleVersion` in the system manifest with a bounded batch query instead of one query per Module.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Update `backend/app/Http/Controllers/SystemManifestController.php` to resolve latest released versions for all system Modules in one query (for example an eager-loaded latest-released relation/subquery with deterministic `released_at desc, id desc` tie-break), preserving module ordering, null-version Module output, revision cache-buster URLs, and existing manifest serialization.
- [ ] Add or reuse a `Module` latest-released relation/helper in `backend/app/Models/Module.php` so eager-loaded released versions are used without loading every version when not needed; keep tie-breaking deterministic.
- [ ] Add tests in `backend/tests/Feature/SystemManifestControllerTest.php` for tie-breaking/latest selection, Modules with no release, and a query-count assertion that the manifest query count stays constant as more Modules/versions are added.
- [ ] Verify `docker exec olgur-workspace-1 composer test`.
