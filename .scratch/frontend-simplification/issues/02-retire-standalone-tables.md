# 02: Retire standalone tables

**What to build:** Players use the existing reader without the standalone table browser or renderers. Preserve the current table components and useful supporting code as inactive reference material; embedded tables in Rule content are not part of this removal.

**Blocked by:** None (can start immediately).

**Status:** resolved

**Planning:** Cleanup implementation is authorized. Responsive-panel and local-first caching work will be discussed after the cleanup baseline.

- [x] The standalone table browser and renderers are no longer part of the active frontend. Their components and useful supporting code are kept as dead reference code in an inactive area and excluded from normal frontend builds, checks, and test discovery; the archive does not need working imports.
- [x] Standalone-table discovery, search results, bookmarks, feature flags, and table-specific state and integrations are removed. Direct links and proofreading lists do not open retired tables; the Sequence of Play remains accessible. Any Tools that have not yet been retired remain usable.
- [x] Backend records, cached game data, and ignored source data are not deleted. Remove obsolete table-bookmark frontend state without building legacy compatibility or migrations.
- [x] Existing embedded HTML tables in Rule content are neither removed nor converted, and their known rendering issue remains deferred.
- [x] Authentication, Systems, Modules, the Rule reader, Index, Rule bookmarks and history, editing, proofreading, releases, and remaining reader shortcuts continue to work. Search still finds Rules, Index entries, and the Sequence of Play.
- [x] Cross-Module Rule links, separate Module Index entries, and selected-Module/Core Sequence of Play fallback retain their existing behavior. Current offline and panel behavior is unchanged.
- [x] Remove shared Tool/table scaffolding only once its last active consumer has been retired. Update relevant tests and reference documentation; frontend tests, type checking, and the production build pass.

## Comments

Standalone table code is a reference-only snapshot. Frontend tests, type checking, lint, and a production build passed; the build was written outside the working tree.
