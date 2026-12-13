# 02: Delete the reader-entry outcome

**What to build:** Opening a System exposes only the entry operation its callers actually use. The unused success vocabulary is removed; the reader chrome keeps deriving its banners from the content state that genuinely drives them.

**Why:** Both production callers discard the entry result and nothing reads the reactive outcome, while the view's banners already distinguish more states with their own retry actions.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Opening and retrying a System await an operation that returns nothing.
- [x] The outcome type, reactive outcome, assessment helpers, device-copy flag, and reset are removed.
- [x] The read-only, first-visit, retry, failure, and superseded branches keep their early exits. *(D1 said to keep `hasUsableContent` private for control flow; verified it had no control-flow consumer — it only selected a removed label — so it is deleted with them. See Comments.)*
- [x] Tests prove the resulting content and cache state; assertions on the status label are removed.
- [x] The frontend reference stops describing the entry outcome as UI state.

## Comments

- `enter()` now resolves `Promise<void>`. Both `SystemView` callers already discarded its result, and `onBeforeUnmount` no longer calls `reset()`.
- Verified that `hasUsableContent` had no control-flow consumer: it was only consulted while selecting an outcome label (`assessOutcome` and three `settle(...)` calls). Deleting the labels left it unused, so it is deleted with them rather than kept as dead private code.
- The branch distinctions it encoded are asserted directly instead: an opened but empty System leaves `currentSystem` set, `modules` empty, and no loaded content; a first visit with no copy leaves no opened System. A failed Module-metadata load and a device-copy refresh failure are proven through `offlineSyncError`, `deviceCopyStale`, and the adopted content.
- Background device-copy maintenance still runs fire-and-forget; it no longer writes a status. `syncAndAdopt` returns a boolean supersession flag instead of a cache outcome no caller read.
- Docs updated: `docs/reference/frontend/stores.md` and `docs/reference/frontend/flows.md`.
- Checks: `bunx vitest --run` (838 passed), `bun run type-check`, `bun run lint`.
