# 11c: Migrate the view and component suites

**What to build:** Every view/component spec seeds content through the shared fake content source. View specs keep asserting user-visible outcomes and stop being the only home for reader rules.

**Why:** Third slice of ticket 11. After 11a and 11b the remaining direct content-map writes are in view and component specs.

**Blocked by:** 11b: Migrate the remaining content-store suites.

**Status:** resolved

- [x] View/component specs establish loaded content through the fake source, not internal maps.
- [x] No spec anywhere writes a content map directly outside the shared helper.
- [x] View specs keep asserting user-visible outcomes; reader rules live in the store/cache-first harness.
- [x] System, Module, Rule, Index, manifest, membership, request-mock, and route-stub fixtures come from the one shared helper.
- [x] Migrated suites: `SystemView.spec.ts`, `offline-browsing-context.spec.ts`, `ruleLinkStates.spec.ts`, `globalSearchOverlay.spec.ts`, `ruleContent.spec.ts`, `proofread.spec.ts`, `bookmarks.spec.ts`, `offline-content.spec.ts`, `DeleteRuleDialog.spec.ts`.

## Comments

- Third slice of parent ticket 11. Resolving this slice completes parent ticket 11.

- Migrated the listed suites plus `gameDataView.spec.ts`, `SystemHeader.spec.ts`, the four Create/Edit dialog specs, and the three composable suites that still wrote content maps (`useVersionStatus`, `useRuleLinkTargets`, `useRuleDelegation`). `simulateUnsavedEdit` is the only remaining in-place editor simulation.
- `contentMutationFixtures.ts` is deleted; the dialogs now seed Draft copies through `contentSource.seedSavedCopy` and assert the saved copy through the faked `useCacheStore`, with no IndexedDB in the dialog specs.
- Grep for direct content-map assignments across specs is clean (`rulesByModule|indexEntriesByModule|gameDataByModule|manifestByModule`), and `cacheStore.spec.ts` still exercises the real persistence seam.
