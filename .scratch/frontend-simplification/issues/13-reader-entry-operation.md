# 13: Make reader entry one operation

**What to build:** Move the local-first → server refresh → adopt sequence out of `SystemView` and into one reader-entry operation. Opening a System, showing a device copy, refreshing in the background, adopting only written content, restoring the source choice, and loading proofreading status become one outcome. Retry is the same operation from a different starting state.

**Why:** The sequence is currently retyped across `loadSystem`, `refreshFromServer`, `retryContentLoad`, `retryOfflineSync`, and their content-store helpers. `SystemView.spec.ts` has grown to 2,264 lines because reader behavior is tested through the view.

**Files:** `frontend/src/views/SystemView.vue`, `frontend/src/stores/content.ts`, `frontend/src/stores/system.ts`, `frontend/src/stores/cacheStore.ts`, `frontend/src/stores/readerSession.ts`.

**Blocked by:** 12: Load content kinds through one source-aware loader

**Status:** ready-for-agent

**Recommendation:** Strong

- [ ] One reader-entry operation owns the ordering: open, show cached content when present, refresh, adopt only successfully written content, restore source, and report proofreading/loading outcome.
- [ ] `SystemView` renders and awaits the operation instead of coordinating system entry, manifest loading, cache sync, source initialization, and proofreading itself.
- [ ] Explicit Retry uses the same operation with the failed starting state; it does not duplicate the sequence.
- [ ] The operation preserves the one active source, read-only offline/signed-out behavior, deferred/no polling rules, and session cancellation.
- [ ] The outcome distinguishes complete, stale/saved-copy, partial, failed, and unavailable states without claiming false success.
- [ ] Entry tests exercise the operation directly; the view tests cover rendering and user interaction, not the full loading sequence.
- [ ] Existing local-first, symmetric-source, and permission-gating behavior remains intact.
