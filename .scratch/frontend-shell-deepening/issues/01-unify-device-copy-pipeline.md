# 01: Unify device-copy per-kind pipeline

**What to build:** Device-copy caching requires its metadata fields, discards incomplete legacy copies instead of repairing them, and uses one internal per-kind collection path for both Released and Draft content while preserving offline and freshness behavior.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Cached System metadata fields for releases, revisions, and draft Modules are required; legacy-repair branches and incomplete-copy fallbacks are removed.
- [ ] Incomplete or unsupported device copies are discarded rather than repaired; offline and signed-out cached reading continues to work.
- [ ] One internal per-kind collector handles Rules, Index entries, and Game data for both Released and Draft sync; duplicate pipeline loops are removed.
- [ ] Version-change detection, Back-edit revision detection, saved-copy fallback, stale/error banners, and source-switching behavior remain unchanged.
- [ ] No seam is extracted from the reader-facing content store and ADR-0001 remains respected.
- [ ] Store tests cover required metadata, incomplete-copy discard, and Released/Draft hydration through the public cache-store interface.
- [ ] Frontend tests, type-check, and lint pass; reference docs updated where interfaces changed.
