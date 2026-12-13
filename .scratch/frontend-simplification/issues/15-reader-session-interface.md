# 15: Stop exporting the reader-session protocol

**What to build:** Give `readerSession` a small interface — open, run an operation, end — and move stale-result adoption and session UI state inside it. Callers should not capture handles, pass signals, re-check staleness after every await, or write `loading`/`switching`/`syncing`/`stale`/`syncError` directly.

**Why:** `readerSession` correctly replaced six overlapping counters with one identity, but its interface is the protocol: seven functions plus six reactive members, with eleven direct writes from `content.ts`. The identity is exported rather than enforced, so every caller can get staleness wrong.

**Files:** `frontend/src/stores/readerSession.ts`, `frontend/src/stores/content.ts`, `frontend/src/views/SystemView.vue`, `frontend/src/stores/proofread.ts`, `frontend/src/stores/system.ts`, tests for session cancellation and late responses.

**Blocked by:** 13: Make reader entry one operation

**Status:** resolved

**Recommendation:** Worth exploring

- [x] The session exposes a small operation-oriented interface; handles, signals, `currentFor`, `isCurrent`, and the six UI flags stop being caller-facing protocol.
- [x] Operations run through the session, and late results are discarded inside it under one staleness rule.
- [x] Callers no longer write session-scoped UI state directly; loading, switching, syncing, stale, and error are owned and updated by session operations.
- [x] Abort still cancels network work when opening another System or ending the reader.
- [x] The unused `handle.systemId` protocol surface is removed or given a real role.
- [x] Late-response and cancellation tests target the session module rather than repeating the same assertions in every caller.
- [x] No second session identity or per-operation counter is introduced.


## Comments

`readerSessionStore` is now an operation-oriented interface: `open(systemId)`, `run(systemId, mode, operation)`, and `end()`. The exported session handle and its `id`/`systemId`/`signal` protocol are gone; the `AbortController` is the single staleness identity. `run` reuses or opens the session, hands the operation a `ReaderRunContext` (signal, System id, guarded current check, guarded `ready`/`markStale`/`clearStale`/`reportSyncError`/`clearSyncError`), owns the mode's UI flag while the session stays current (`open` loading, `switch` switching, `sync` syncing, `background` none), resolves `undefined` for a superseded run, drops deliberate cancellation, and rethrows real errors only for the current session.

`loading`, `switching`, `syncing`, `stale`, and `syncError` are computed read-only state; callers can no longer write them. `content.ts`, `system.ts`, `proofread.ts`, `readerEntry.ts`, and `SystemView.vue` consume the run context. The source-switch counter is gone and the switch prepares inside a `switch` run; device-copy sync runs as a `sync` run with stale/error reported through the context; bare content calls start a quiet background run. Opening another System or ending the reader still aborts all Axios/`useApi`, manifest, cache-sync, switch, and proofreading requests, and late IndexedDB/content results are discarded under the one session rule.

`reader-session.spec.ts` now exercises the protocol directly: open/reuse/abort, mode flag ownership, ready/loading behavior, guarded stale/error writes, late-result discarding, and end. Caller-level late-response tests were removed where the session suite now owns them. Frontend tests (810), type checking, oxlint, eslint, and formatting pass. Remaining concerns: `readerEntry` keeps its internal entry-outcome guard so a newer retry owns the reactive outcome; nested same-mode runs are not depth-counted because no caller nests them.
