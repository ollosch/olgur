# 11: Simplify reader content state

**What to build:** Replace the reader's duplicated in-memory Draft/Released stashes and overlapping request-generation counters with one active source and one reader-session identity. Cache records remain separate by source. Navigating away from a loading System aborts its requests before the next System starts.

**Blocked by:** 10: Read cached Live and Released content symmetrically

**Status:** resolved

- [x] Only the active source is held in the reader's content maps; switching source loads the target from its cached or online source instead of restoring a second full in-memory copy.
- [x] Persistent Live and Released records remain distinct, keyed by System, Module, source, and content kind. Existing copies survive the refactor.
- [x] One reader-session token identifies the active System/source load. Opening another System cancels the previous System's in-flight requests and discards any late responses; there is no overlapping per-operation generation counter for the same purpose.
- [x] Loading, refresh, and cache-sync state belong to the active reader session, so an old operation cannot clear or overwrite the current spinner, error, or content.
- [x] Source switching preserves the open Rule, selected Module, cached content, and unsaved editor input where practical, and reports a loading or unavailable state rather than showing the wrong source.
- [x] `content.ts` is reduced by removing the six source-stash maps, the stash/restore paths, and redundant sequence guards. No unrelated feature work is included. Broader decomposition of the remaining store is tracked in [next features](../../next-features.md#next-features).
- [x] The cache interface no longer requires callers to know separate Live and Released storage paths beyond the source they request.
- [x] Tests cover one-source memory behavior, source switching from cache and online, cancelling System A before loading B, late responses after cancellation, cache preservation, and editor/context continuity.

## Comments

The reader now holds one content source at a time. The six source-stash maps, `releaseCacheMeta`, and all stash/restore paths are gone; `switchViewMode` loads the target source from its persistent copy (or the network when signed in, online, and permitted) into a one-shot staging map and swaps the active maps only when the target is ready. Nothing from the outgoing source is retained after the swap, and the open Rule, selected Module, reader context, and an open editor's unsaved input stay in place while the target loads.

`readerSessionStore` is the single reader-session seam. It owns a generation id, the open System id, one `AbortController`, and the session-scoped `loading`, `switching`, `syncing`, `stale`, and `syncError` state. `SystemView` starts a session per System; System entry, manifest/content loads, cache sync, source switching, and proofread requests all capture its handle, pass `signal` to Axios/`useApi` and `request()`, and check `isCurrent(handle)` before adopting a result. Opening System B aborts System A's requests immediately and discards late metadata, content, cached IndexedDB reads, proofs, and cache-sync results. `refreshSeq`, `systemLoadSeq`, `offlineSyncSeq`, `viewSwitchSeq`, `systemEntrySeq`, and the proofread status token are removed. Deliberate aborts are typed `cancelled` in `lib/http.ts` and ignored by the global error handler, so they are neither content-load failures nor toasts.

The cache interface now exposes `getCachedSourceContent(systemId, moduleId, source, kind)` and hides the separate Live/Released accessors; the two physical IndexedDB stores and their records are unchanged, so existing copies stay readable. Source switches reload from those records instead of an in-memory duplicate, which supersedes the old “no re-request on toggle” expectations in `content-manifest` tests. Live and Released cache writes remain separate, and `syncLiveSystem`/`syncSystem` accept the session signal and avoid writing or reporting after an abort. A partial Live refresh keeps the failure banner, adopts only the copies that were written, and no longer clears a prior failure; the message now names the partial case.

Tests cover one-source memory, cached and online source switching, A→B request abort with a late response and a late saved-copy read, session-owned spinner/sync state, open Rule and Module continuity, unsaved editor input through a source switch (existing interaction test), and saved copies remaining readable after sign-out, offline use, and leaving a System. Full frontend tests (728), type checking, lint, changed-file formatting, and a production build passed. Remaining concerns: interaction-level cancellation is exercised through the store seam (the view test asserts the previous System's signal is aborted); broader `content.ts` decomposition remains the next feature.
