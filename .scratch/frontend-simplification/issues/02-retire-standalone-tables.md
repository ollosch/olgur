# 02: Retire standalone tables

**What to build:** Players use the existing reader without the standalone table browser or renderers. Preserve the current table components and useful supporting code as inactive reference material; embedded tables in Rule content are not part of this removal.

**Blocked by:** None (subject to the planning hold below).

**Status:** needs-info

**Planning:** Implementation is paused pending explicit authorization. Responsive-panel and local-first caching work will be discussed after the cleanup baseline.

- [ ] The standalone table browser and renderers are no longer part of the active frontend. Their components and useful supporting code are kept in an inactive reference area and excluded from normal frontend builds, checks, and test discovery.
- [ ] Standalone-table discovery, search results, bookmarks, feature flags, and table-specific state and integrations are removed. Direct links and proofreading lists do not open retired tables; the Sequence of Play remains accessible. Any Tools that have not yet been retired remain usable.
- [ ] Backend records, cached game data, ignored source data, and saved Tool state are not deleted. Existing table and Tool bookmark records remain stored, including when a player adds or removes a Rule bookmark; retired table bookmarks are not displayed.
- [ ] Existing embedded HTML tables in Rule content are neither removed nor converted, and their known rendering issue remains deferred.
- [ ] Authentication, Systems, Modules, the Rule reader, Index, Rule bookmarks and history, editing, proofreading, releases, and remaining reader shortcuts continue to work. Search still finds Rules, Index entries, and the Sequence of Play.
- [ ] Cross-Module Rule links, separate Module Index entries, and selected-Module/Core Sequence of Play fallback retain their existing behavior. Current offline and panel behavior is unchanged.
- [ ] Remove shared Tool/table scaffolding only once its last active consumer has been retired. Update relevant tests and reference documentation; frontend tests, type checking, and the production build pass.
