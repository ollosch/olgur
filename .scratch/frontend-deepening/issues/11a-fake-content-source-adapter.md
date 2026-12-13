# 11a: Fake content source adapter and core harness

**What to build:** One fake content source that serves both the network read and the saved-device read behind the existing loader, plus the shared fixtures and the parameterised cache-first harness. Prove it by migrating the three loader-focused suites off direct content-map writes.

**Why:** This is the first slice of ticket 11. The adapter must exist before the remaining suites can be migrated. `content.ts` currently branches on `'recordDraftSystemCopy' in cacheStore`, which exists only because specs partially mock the cache store.

**Blocked by:** None (ticket 11's blockers are resolved).

**Status:** resolved

- [x] One fake adapter covers both roles behind the loader: network reads and saved-device reads.
- [x] Specs use it by calling fetch and asserting outputs, failures, and source; no spec in the migrated set writes a content map.
- [x] System, Module, Rule, Index, manifest, membership, request-mock, and route-stub fixtures live in one shared helper.
- [x] The cache-first rule is tested once with a parameterised harness (the per-kind loader suites stop repeating it).
- [x] Production code contains no branch keyed on the presence of a mocked store member (`recordDraftSystemCopy` check removed).
- [x] Migrated suites: `content-kind-loader.spec.ts`, `content-cache-first.spec.ts`, `content-manifest.spec.ts`.

## Comments

- First slice of parent ticket 11; see `11-fake-content-source.md` for the binding goal and acceptance.
- `src/__tests__/helpers/fakeContentSource.ts` is the singleton fake. It serves Draft collections and the manifest from `useApi().get`, Released manifest URLs from `request`, and the saved-device copies from `cacheStore.getCachedSourceContent`, all over one seeded in-memory model. It exposes `seedSystem`, `seedManifest`/`seedCachedManifest`, per-kind server/saved seeds, failure controls, a deferred-Draft control for the refresh race, and call/saved-copy assertions. A `vi.mock` factory loads it with a dynamic import, so the same module instance is shared by the spec.
- `content-kind-loader.spec.ts` keeps the per-kind `describe.each` harness for Draft-vs-Released precedence, permissions, read-only/offline, device-only and version matching, and failures; it now seeds the fake instead of maps and mock returns. `content-cache-first.spec.ts` pins the cache-first rule once in a per-kind `describe.each` (match, version mismatch, cold fetch) plus one snapshot-remap test and the device-only cases. `content-manifest.spec.ts` drives manifest, routing, view-mode, empty-state, refresh and clear behavior through the fake.
- Removed the `'recordDraftSystemCopy' in cacheStore` production branch; `syncOfflineCopy` now always records the Draft copy when a current system exists. `SystemView.spec.ts`'s cache mock gained the missing `recordDraftSystemCopy` member (it was the only mock reaching that path).
- Checks: `bunx vitest --run` (948 passed), `bun run type-check`, `bun run lint`.
- Docs: noted the fake content source in `docs/reference/frontend/stores.md`.
