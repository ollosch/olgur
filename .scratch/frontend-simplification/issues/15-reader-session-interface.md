# 15: Stop exporting the reader-session protocol

**What to build:** Give `readerSession` a small interface — open, run an operation, end — and move stale-result adoption and session UI state inside it. Callers should not capture handles, pass signals, re-check staleness after every await, or write `loading`/`switching`/`syncing`/`stale`/`syncError` directly.

**Why:** `readerSession` correctly replaced six overlapping counters with one identity, but its interface is the protocol: seven functions plus six reactive members, with eleven direct writes from `content.ts`. The identity is exported rather than enforced, so every caller can get staleness wrong.

**Files:** `frontend/src/stores/readerSession.ts`, `frontend/src/stores/content.ts`, `frontend/src/views/SystemView.vue`, `frontend/src/stores/proofread.ts`, `frontend/src/stores/system.ts`, tests for session cancellation and late responses.

**Blocked by:** 13: Make reader entry one operation

**Status:** ready-for-agent

**Recommendation:** Worth exploring

- [ ] The session exposes a small operation-oriented interface; handles, signals, `currentFor`, `isCurrent`, and the six UI flags stop being caller-facing protocol.
- [ ] Operations run through the session, and late results are discarded inside it under one staleness rule.
- [ ] Callers no longer write session-scoped UI state directly; loading, switching, syncing, stale, and error are owned and updated by session operations.
- [ ] Abort still cancels network work when opening another System or ending the reader.
- [ ] The unused `handle.systemId` protocol surface is removed or given a real role.
- [ ] Late-response and cancellation tests target the session module rather than repeating the same assertions in every caller.
- [ ] No second session identity or per-operation counter is introduced.
