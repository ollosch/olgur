# 11: Fake content source and spec migration

**What to build:** Specs establish “content is loaded” by driving the public store interface through one fake content source. Content maps become outputs, and the cache-first rule is pinned once instead of once per kind.

**Why:** Twenty-two specs write 224 entries into internal maps because the interface offers no way to reach a loaded state, and production code branches on the shape of a partially mocked store.

**Blocked by:** 03: One source truth; 04: One saved-source read; 05: Authoring capabilities; 06: Rule-link render seam; 07: Rule-link delegation seam; 08: Mutation seam core; 09: Mutation callers; 12: Move the resolver tests home.

**Status:** resolved

- [x] One fake adapter covers both roles behind the loader: network reads and saved-device reads.
- [x] Specs call fetch, switch, compare, or mutate and assert outputs, failures, and source.
- [x] No spec writes a content map directly outside the helper.
- [x] System, Module, Rule, Index, manifest, membership, request-mock, and route-stub fixtures live in one shared helper.
- [x] The cache-first rule is tested once with a parameterised harness.
- [x] Production code contains no branch keyed on the presence of a mocked store member.
- [x] View specs keep asserting user-visible outcomes and stop being the only home for reader rules.

**Note:** This is the largest ticket. At claim time, split adapter-plus-core-specs from the remaining suites if one reviewable commit is not achievable.

**Split at claim time:** this ticket is the parent for three reviewable commits:
- `11a-fake-content-source-adapter.md` — adapter, shared fixtures, cache-first harness, remove the mocked-store branch.
- `11b-migrate-store-suites.md` — remaining content-store suites.
- `11c-migrate-view-suites.md` — view/component suites; resolving this completes ticket 11.

This ticket resolves only when every acceptance box below is true across the three slices.

## Comments

- 11a and 11b are resolved; 11c (view/component suites) remains.

- Resolved across the three slices: 11a `20212d0` (fake adapter, shared fixtures, cache-first harness), 11b `aa908f7` (remaining content-store suites), 11c (this commit: view/component and dialog suites; duplicate fixture helper deleted). Every acceptance box is true across the three commits; direct content-map writes are gone from all specs.
