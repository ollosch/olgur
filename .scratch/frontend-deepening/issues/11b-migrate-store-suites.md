# 11b: Migrate the remaining content-store suites

**What to build:** Every remaining content-store spec seeds content through the shared fake content source and asserts public projections, failures, and source instead of writing `rulesByModule` / `indexEntriesByModule` / `gameDataByModule` directly.

**Why:** Second slice of ticket 11. The demo adapter is in place after 11a; this is the mechanical migration of the store suites.

**Blocked by:** 11a: Fake content source adapter and core harness.

**Status:** ready-for-agent

- [ ] The remaining content-store suites call fetch, switch, compare, or mutate through the public store and assert outputs.
- [ ] No spec in this set writes a content map directly outside the shared helper.
- [ ] Reader entry/session suites still assert content and cache state, not status labels.
- [ ] The mutation and comparison suites keep their seam-level assertions.
- [ ] Migrated suites: `content.spec.ts`, `content-comparison.spec.ts`, `content-rule-actions.spec.ts`, `content-mutation-cache.spec.ts`, `source-switch-transaction.spec.ts`, `symmetric-cached-reading.spec.ts`, `draft-content-cache.spec.ts`, `automatic-released-cache.spec.ts`, `readerEntry.spec.ts`, `reader-session.spec.ts`, and `cacheStore.spec.ts` if it overlaps.

## Comments

- Second slice of parent ticket 11.
