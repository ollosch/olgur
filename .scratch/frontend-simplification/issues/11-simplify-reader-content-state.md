# 11: Simplify reader content state

**What to build:** Replace the reader's duplicated in-memory Draft/Released stashes and overlapping request-generation counters with one active source and one reader-session identity. Cache records remain separate by source. Navigating away from a loading System aborts its requests before the next System starts.

**Blocked by:** 10: Read cached Live and Released content symmetrically

**Status:** ready-for-agent

- [ ] Only the active source is held in the reader's content maps; switching source loads the target from its cached or online source instead of restoring a second full in-memory copy.
- [ ] Persistent Live and Released records remain distinct, keyed by System, Module, source, and content kind. Existing copies survive the refactor.
- [ ] One reader-session token identifies the active System/source load. Opening another System cancels the previous System's in-flight requests and discards any late responses; there is no overlapping per-operation generation counter for the same purpose.
- [ ] Loading, refresh, and cache-sync state belong to the active reader session, so an old operation cannot clear or overwrite the current spinner, error, or content.
- [ ] Source switching preserves the open Rule, selected Module, cached content, and unsaved editor input where practical, and reports a loading or unavailable state rather than showing the wrong source.
- [ ] `content.ts` is reduced by removing the six source-stash maps, the stash/restore paths, and redundant sequence guards. No unrelated feature work is included. Broader decomposition of the remaining store is tracked in [next features](../../next-features.md#next-features).
- [ ] The cache interface no longer requires callers to know separate Live and Released storage paths beyond the source they request.
- [ ] Tests cover one-source memory behavior, source switching from cache and online, cancelling System A before loading B, late responses after cancellation, cache preservation, and editor/context continuity.
