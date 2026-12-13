# 02: Delete the reader-entry outcome

**What to build:** Opening a System exposes only the entry operation its callers actually use. The unused success vocabulary is removed; the reader chrome keeps deriving its banners from the content state that genuinely drives them.

**Why:** Both production callers discard the entry result and nothing reads the reactive outcome, while the view's banners already distinguish more states with their own retry actions.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Opening and retrying a System await an operation that returns nothing.
- [ ] The outcome type, reactive outcome, assessment helpers, device-copy flag, and reset are removed.
- [ ] The private usable-content check still drives the read-only, first-visit, and retry branches.
- [ ] Tests prove the resulting content and cache state; assertions on the status label are removed.
- [ ] The frontend reference stops describing the entry outcome as UI state.
