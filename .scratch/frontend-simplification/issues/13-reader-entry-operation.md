# 13: Make reader entry one operation

**What to build:** Move the local-first → server refresh → adopt sequence out of `SystemView` and into one reader-entry operation. Opening a System, showing a device copy, refreshing in the background, adopting only written content, restoring the source choice, and loading proofreading status become one outcome. Retry is the same operation from a different starting state.

**Why:** The sequence is currently retyped across `loadSystem`, `refreshFromServer`, `retryContentLoad`, `retryOfflineSync`, and their content-store helpers. `SystemView.spec.ts` has grown to 2,264 lines because reader behavior is tested through the view.

**Files:** `frontend/src/views/SystemView.vue`, `frontend/src/stores/content.ts`, `frontend/src/stores/system.ts`, `frontend/src/stores/cacheStore.ts`, `frontend/src/stores/readerSession.ts`.

**Blocked by:** 12: Load content kinds through one source-aware loader

**Status:** resolved

**Recommendation:** Strong

- [x] One reader-entry operation owns the ordering: open, show cached content when present, refresh, adopt only successfully written content, restore source, and report proofreading/loading outcome.
- [x] `SystemView` renders and awaits the operation instead of coordinating system entry, manifest loading, cache sync, source initialization, and proofreading itself.
- [x] Explicit Retry uses the same operation with the failed starting state; it does not duplicate the sequence.
- [x] The operation preserves the one active source, read-only offline/signed-out behavior, deferred/no polling rules, and session cancellation.
- [x] The outcome distinguishes complete, stale/saved-copy, partial, failed, and unavailable states without claiming false success.
- [x] Entry tests exercise the operation directly; the view tests cover rendering and user interaction, not the full loading sequence.
- [x] Existing local-first, symmetric-source, and permission-gating behavior remains intact.


## Comments

Reader entry is now one operation in `frontend/src/stores/readerEntry.ts`. `enter(systemId, { retry?: true })` owns the ordering: it starts or reuses the reader session, unloads the previous System's content/history/proofreading state only on a real switch, hydrates and shows a complete device copy before network work, restores the saved source, expands loaded Modules, waits for a first visit's readable content, loads proofreading status, and runs the device-copy refresh in the background. `SystemView` calls this one operation on mount, on a direct URL System change, and from both explicit Retry buttons; it keeps routing, history recording, panels, auth wiring, and the existing banners.

The operation reports a reactive, session-scoped outcome: `complete`, `saved-copy`, `partial`, `failed`, or `unavailable`. A superseded run/System cannot write it. Failed Module metadata is `failed` rather than `complete`; a failed refresh over readable content is `saved-copy`/`partial` rather than fresh success. Retry reuses the open session and loaded reader, preserving a Live/Draft editor and unsaved input, and retries missing content plus the device-copy refresh without duplicating the sequence. Reconnect still performs no checks or fetches, and opening another System still aborts the previous entry.

New `readerEntry.spec.ts` covers first online visit, device copy then refreshed adoption, failed refresh keeping the copy, signed-out/read-only reading, unavailable and failed metadata, retrying failed content and failed sync, same-System reopen with Live content, failed same-System refresh reporting, and System A cancellation on System B entry. View tests still cover rendering, banners, and Retry interaction. Frontend tests (786), type checking, oxlint, eslint, and formatting pass.
