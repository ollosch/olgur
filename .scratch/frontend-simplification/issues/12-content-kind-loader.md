# 12: Load content kinds through one source-aware loader

**What to build:** Replace the separate Rules, Index, and game-data loading cascades with one content-kind loader. The loader owns the source precedence; three kind adapters supply the endpoint, manifest URL, normalizer, and cache kind.

**Why:** `fetchRules`, `fetchIndexEntries`, and `fetchGameData` each repeat the same four-branch policy: cached Live, permitted Live network, device-only/read-only Released, cached/network Released. Ticket 10 proved the cost when `1bca352` had to add the same Live-permission gate to all three paths.

**Files:** `frontend/src/stores/content.ts`, `frontend/src/stores/cacheStore.ts`, tests covering source loading and permission gates.

**Blocked by:** None (recommended first)

**Status:** resolved

**Recommendation:** Strong

- [x] Source precedence is expressed once: cached Live, permitted Live fetch, permission-independent device/read-only copy, permitted Released fetch. No kind repeats the branch matrix.
- [x] Three kind adapters provide the per-kind endpoint, manifest URL, normalizer, and cache key while sharing the loading and permission policy.
- [x] A cached source is readable without current server permission; a network fetch still requires the corresponding server permission.
- [x] Missing or failed content is reported per kind and never falls through to the other source.
- [x] The source switch and background refresh use the same loader; one active source remains the rule.
- [x] Tests cover the precedence matrix for all three kinds, revoked permissions, missing copies, device-only Modules, and partial failures.
- [x] No unrelated reader behavior changes and no second in-memory source cache is introduced.


## Comments

The three per-kind cascades in `content.ts` are replaced by one exported `loadContentKind()` loader and a `contentKindAdapters` map for Rules, Index, and game data. Each adapter supplies only the Live endpoint, manifest-URL selector, normalizer, cache kind, and target map. `fetchRules` / `fetchIndexEntries` / `fetchGameData` remain thin wrappers, so manifest loading, `loadMissingModules`, source switching, background Released reloads, and `refreshContent` all use the same precedence exactly once.

The loader keeps the existing policy: cached Live first (no current server permission needed), then a permitted Live fetch, then a permission-independent cached Released copy (device-only Modules require a matching manifest version), then a permitted Released manifest fetch. Failures are recorded against the individual kind and never fall through to the other source. No second in-memory cache or reader behavior change was introduced.

A new parameterized suite (`content-kind-loader.spec.ts`, 46 tests) characterizes the matrix for all three kinds: cached Live without permission, permitted and revoked Live fetch, no cross-source fallthrough, read-only/offline cached Released, missing copies, device-only version matches/mismatches, permitted Released fetch, partial per-kind failures, and a source switch through the same loader. Frontend tests (774), type checking, oxlint, eslint, and formatting all pass.
