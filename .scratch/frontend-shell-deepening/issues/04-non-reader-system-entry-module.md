# 04: Non-reader System entry module

**What to build:** Non-reader views share one ordered entry module that cancels a conflicting reader session, enters the System context, and loads metadata, memberships, subscriptions, and manifest as needed, while the reader entry module remains the reader's single entry.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] One non-reader entry module owns the ordered cancel-conflicting-reader-session → enter-System → load-metadata sequence.
- [x] System detail, Module detail, System edit, and Module edit views use the shared entry module instead of repeating the sequence.
- [x] Membership, subscription, and manifest metadata load in the same order and error behavior as before.
- [x] Reader entry remains separate and unchanged for reader surfaces.
- [x] View tests cover session cancellation ordering, metadata loading, and navigation outcomes for the affected non-reader screens.
- [x] Frontend tests, type-check, and lint pass; reference docs updated where interfaces changed.

## Comments

- Resolved. Added `nonReaderEntry` store owning the ordered cancel/enter/metadata sequence with options for reload, required Modules, and requested memberships/subscriptions/manifest, plus `loadEntitlements()` for Module detail's access check. Refactored System/Module detail and edit views to use it; `readerEntry` stayed unchanged. Added store and view tests for cancellation ordering, metadata loads, non-member presentation isolation, and navigation; updated `stores.md`, `flows.md`, and `ui-shell.md`.
