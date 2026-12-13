# 01: Retire standalone Tools

**What to build:** Players use the existing reader without standalone Tools. Preserve the current Tool components and useful supporting code as inactive reference material rather than rebuilding the Tool architecture.

**Blocked by:** None (subject to the planning hold below).

**Status:** needs-info

**Planning:** Implementation is paused pending explicit authorization. Responsive-panel and local-first caching work will be discussed after the cleanup baseline.

- [ ] The Formation Manager, Unit Data, and Ordnance vs Armor are no longer part of the active frontend. Their components and useful supporting code are kept in an inactive reference area and excluded from normal frontend builds, checks, and test discovery.
- [ ] Tool launchers, search results, bookmarks, feature flags, and Tool-specific state and integrations are removed. Any standalone table functionality that has not yet been retired remains usable.
- [ ] Saved Tool state, backend records, cached game data, and ignored source data are not deleted. Existing Tool and table bookmark records remain stored, including when a player adds or removes a Rule bookmark; retired Tool bookmarks are not displayed.
- [ ] Authentication, Systems, Modules, the Rule reader, Index, Rule bookmarks and history, editing, proofreading, releases, and remaining reader shortcuts continue to work. Search still finds Rules, Index entries, and the Sequence of Play.
- [ ] Cross-Module Rule links, separate Module Index entries, and selected-Module/Core Sequence of Play fallback retain their existing behavior. Current offline and panel behavior is unchanged.
- [ ] Remove shared Tool/table scaffolding only once its last active consumer has been retired. Update relevant tests and reference documentation; frontend tests, type checking, and the production build pass.
