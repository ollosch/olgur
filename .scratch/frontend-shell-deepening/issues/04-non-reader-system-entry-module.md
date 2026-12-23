# 04: Non-reader System entry module

**What to build:** Non-reader views share one ordered entry module that cancels a conflicting reader session, enters the System context, and loads metadata, memberships, subscriptions, and manifest as needed, while the reader entry module remains the reader's single entry.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] One non-reader entry module owns the ordered cancel-conflicting-reader-session → enter-System → load-metadata sequence.
- [ ] System detail, Module detail, System edit, and Module edit views use the shared entry module instead of repeating the sequence.
- [ ] Membership, subscription, and manifest metadata load in the same order and error behavior as before.
- [ ] Reader entry remains separate and unchanged for reader surfaces.
- [ ] View tests cover session cancellation ordering, metadata loading, and navigation outcomes for the affected non-reader screens.
- [ ] Frontend tests, type-check, and lint pass; reference docs updated where interfaces changed.
