# 07: Expire and forget superseded released version cache keys

**What to build:** Bound released version content cache lifetime and retire old-revision cache keys after back-edits instead of caching forever.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Replace `Cache::rememberForever()` in `backend/app/Http/Controllers/ModuleVersionContentController.php` with a shared cache-key/TTL seam (24-hour TTL) while keeping the key format `version-content:{versionId}:{revision}:{kind}` and cached payload shape/behavior.
- [ ] Add a forget operation for a version revision's `rules`, `index`, and `game-data` keys; call it after a successful revision increment in `backend/app/Actions/ApplyModuleVersionBackEdit.php` so the superseded revision keys are retired immediately (and handle transaction success ordering so rolled-back amendments do not falsely evict current keys).
- [ ] Add/adjust tests in `backend/tests/Feature/ModuleVersionContentControllerTest.php` and `ModuleVersionBackEditTest.php` using `Cache` fakes/spies: finite TTL is set, cached hits work, new revision misses and serves updated content, and superseded revision keys are forgotten on successful back-edit while cache keys remain isolated by version/revision/kind.
- [ ] Verify `docker exec olgur-workspace-1 composer test`.
