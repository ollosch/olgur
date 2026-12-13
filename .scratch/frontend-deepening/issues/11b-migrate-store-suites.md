# 11b: Migrate the remaining content-store suites

**What to build:** Every remaining content-store spec seeds content through the shared fake content source and asserts public projections, failures, and source instead of writing `rulesByModule` / `indexEntriesByModule` / `gameDataByModule` directly.

**Why:** Second slice of ticket 11. The demo adapter is in place after 11a; this is the mechanical migration of the store suites.

**Blocked by:** 11a: Fake content source adapter and core harness.

**Status:** resolved

- [x] The remaining content-store suites call fetch, switch, compare, or mutate through the public store and assert outputs.
- [x] No spec in this set writes a content map directly outside the shared helper.
- [x] Reader entry/session suites still assert content and cache state, not status labels.
- [x] The mutation and comparison suites keep their seam-level assertions.
- [x] Migrated suites: `content.spec.ts`, `content-comparison.spec.ts`, `content-rule-actions.spec.ts`, `content-mutation-cache.spec.ts`, `source-switch-transaction.spec.ts`, `symmetric-cached-reading.spec.ts`, `draft-content-cache.spec.ts`, `automatic-released-cache.spec.ts`, `readerEntry.spec.ts`, `reader-session.spec.ts`, and `cacheStore.spec.ts` if it overlaps.

## Comments

- Second slice of parent ticket 11.
- Fake extensions (all generic, no per-spec mocks): seeded GET/write responses (`respondTo`), recorded write calls, deferred saved-device reads and deferred GETs, cached System/Module seeding, cached/served System metadata routes, multi-System manifests, and seeded sync outcomes with an `onSync` hook plus call recording. `updateCachedSourceItems` now honours `expectedVersionId`, so a mutation never patches a Released copy from another version.
- `content-mutation-cache.spec.ts` now asserts the saved copy through the fake instead of seeding IndexedDB; `content-rule-actions`, `content-comparison`, and `content` assert write calls and seam outputs. `source-switch-transaction`, `symmetric-cached-reading`, `draft-content-cache`, `automatic-released-cache`, `reader-session`, and `readerEntry` drive fetch/switch/sync through the store and assert content, failures, and answering source. `readerEntry`/`reader-session` assertions stayed on content and cache state.
- `cacheStore.spec.ts` did not overlap: it exercises the real cache store's persistence seam and never writes a content map, so it stays as-is.
- `contentMutationFixtures.ts` is still consumed by the four dialog specs (Create/Edit Rule, Edit Index Entry, Create Module/System); its consolidation is left for 11c.
