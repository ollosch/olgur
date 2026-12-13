# 01: Retire standalone Tools

**What to build:** Players use the existing reader without standalone Tools. Preserve the current Tool components and useful supporting code as inactive reference material rather than rebuilding the Tool architecture.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Planning:** Cleanup implementation is authorized. Responsive-panel and local-first caching work will be discussed after the cleanup baseline.

- [ ] The Formation Manager, Unit Data, and Ordnance vs Armor are no longer part of the active frontend. Their components and useful supporting code are kept as dead reference code in an inactive area and excluded from normal frontend builds, checks, and test discovery; the archive does not need working imports.
- [ ] Tool launchers, search results, bookmarks, feature flags, and Tool-specific state and integrations are removed. Any standalone table functionality that has not yet been retired remains usable.
- [ ] Backend records, cached game data, and ignored source data are not deleted. Remove obsolete Tool-only frontend state, including unit-bookmark and scenario handling, without building legacy compatibility or migrations.
- [ ] Authentication, Systems, Modules, the Rule reader, Index, Rule bookmarks and history, editing, proofreading, releases, and remaining reader shortcuts continue to work. Search still finds Rules, Index entries, and the Sequence of Play.
- [ ] Cross-Module Rule links, separate Module Index entries, and selected-Module/Core Sequence of Play fallback retain their existing behavior. Current offline and panel behavior is unchanged.
- [ ] Remove shared Tool/table scaffolding only once its last active consumer has been retired. Update relevant tests and reference documentation; frontend tests, type checking, and the production build pass.
