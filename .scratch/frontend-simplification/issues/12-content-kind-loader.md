# 12: Load content kinds through one source-aware loader

**What to build:** Replace the separate Rules, Index, and game-data loading cascades with one content-kind loader. The loader owns the source precedence; three kind adapters supply the endpoint, manifest URL, normalizer, and cache kind.

**Why:** `fetchRules`, `fetchIndexEntries`, and `fetchGameData` each repeat the same four-branch policy: cached Live, permitted Live network, device-only/read-only Released, cached/network Released. Ticket 10 proved the cost when `1bca352` had to add the same Live-permission gate to all three paths.

**Files:** `frontend/src/stores/content.ts`, `frontend/src/stores/cacheStore.ts`, tests covering source loading and permission gates.

**Blocked by:** None (recommended first)

**Status:** ready-for-agent

**Recommendation:** Strong

- [ ] Source precedence is expressed once: cached Live, permitted Live fetch, permission-independent device/read-only copy, permitted Released fetch. No kind repeats the branch matrix.
- [ ] Three kind adapters provide the per-kind endpoint, manifest URL, normalizer, and cache key while sharing the loading and permission policy.
- [ ] A cached source is readable without current server permission; a network fetch still requires the corresponding server permission.
- [ ] Missing or failed content is reported per kind and never falls through to the other source.
- [ ] The source switch and background refresh use the same loader; one active source remains the rule.
- [ ] Tests cover the precedence matrix for all three kinds, revoked permissions, missing copies, device-only Modules, and partial failures.
- [ ] No unrelated reader behavior changes and no second in-memory source cache is introduced.
