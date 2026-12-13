# 11c: Migrate the view and component suites

**What to build:** Every view/component spec seeds content through the shared fake content source. View specs keep asserting user-visible outcomes and stop being the only home for reader rules.

**Why:** Third slice of ticket 11. After 11a and 11b the remaining direct content-map writes are in view and component specs.

**Blocked by:** 11b: Migrate the remaining content-store suites.

**Status:** ready-for-agent

- [ ] View/component specs establish loaded content through the fake source, not internal maps.
- [ ] No spec anywhere writes a content map directly outside the shared helper.
- [ ] View specs keep asserting user-visible outcomes; reader rules live in the store/cache-first harness.
- [ ] System, Module, Rule, Index, manifest, membership, request-mock, and route-stub fixtures come from the one shared helper.
- [ ] Migrated suites: `SystemView.spec.ts`, `offline-browsing-context.spec.ts`, `ruleLinkStates.spec.ts`, `globalSearchOverlay.spec.ts`, `ruleContent.spec.ts`, `proofread.spec.ts`, `bookmarks.spec.ts`, `offline-content.spec.ts`, `DeleteRuleDialog.spec.ts`.

## Comments

- Third slice of parent ticket 11. Resolving this slice completes parent ticket 11.
