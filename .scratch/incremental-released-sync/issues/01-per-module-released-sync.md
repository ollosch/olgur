# 01: Sync Released content per Module instead of re-pinning everything

**What to build:** Make system load/refresh fetch Released content only for Modules whose Manifest version or revision differs from the cached device copy (or that are missing), and adopt only those Modules in memory.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Refactor `frontend/src/stores/cacheStore.ts` (`syncSystem` / `pinSystem`) so a refresh always fetches system/modules/manifest metadata, then builds the per-Module target set by comparing each readable Module's Manifest `version_id`/`revision` and presence of cached content records.
- [ ] Fetch and write content records (`rules`, `index`, `game-data`) only for missing or changed Modules; keep existing `releasedContent`/`manifests` records and cached manifest entries for unchanged Modules. Keep device-only Modules and Draft records intact (`cachedDraftModules`, `draftContent`).
- [ ] Update `meta` (`cachedReleases`, `cachedRevisions`, `size`, `cachedAt`), System/modules records, and registry entries without discarding unchanged Modules.
- [ ] Preserve failure semantics: metadata or changed-Module fetch failure keeps the previous saved copy readable, reports sync failure/partial as today, and never corrupts unchanged records.
- [ ] Update `content.ts` sync/reload path so only changed/new Modules are adopted into the in-memory Released content (unchanged Modules keep their loaded data).
- [ ] Leave Draft refresh (`syncDraftSystem` / `syncDraftCache`) unchanged.
- [ ] Add/adjust tests in `cacheStore.spec.ts`, `content.spec.ts`, `readerEntry.spec.ts`, `offline-content.spec.ts`, `automatic-released-cache.spec.ts`: unchanged refresh makes zero content fetches; one new release/revision fetches only that Module's three kinds; new Module fetches only itself; back-edit revision change triggers only that Module; failed changed Module leaves cached copy intact; Draft behavior unchanged.
- [ ] Run `bun run type-check`, `bun run lint`, and Vitest unit suite; run `docker exec olgur-workspace-1 composer test` only if PHP changes (none expected).
