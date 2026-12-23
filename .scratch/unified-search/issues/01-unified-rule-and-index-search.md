# 01: Unified Rule and Index search across surfaces

**What to build:** One pure ranked-search module owns visibility, ranking, ordering, grouping, result caps, and show-all for Rule and Index search. Rules match number and title only (never body content); Index entries match term and definition with definition snippets. The global overlay, Index tab, and search inputs use the shared module.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] One pure search module owns active-scope filtering, visible Index-entry filtering, ranking, sorting, grouping, result caps, and show-all behavior; it has no Vue, Pinia, router, or DOM dependency.
- [ ] Rule results match number and title only; Rule body content is never searched.
- [ ] Index results match term and definition; definition matches include a short snippet and rank after term matches; root/nested ordering matches existing rules.
- [ ] The global search overlay, Index tab, Rule search input, and Index-entry search input consume the shared module instead of local ranking/filtering/cap copies.
- [ ] Index tab letter browsing and existing keyboard open/close/navigation/selection behavior remain preserved.
- [ ] Result shape includes kind, stable identity, label, optional snippet, and navigation target, ready for future result kinds but with no contributor registry.
- [ ] Tests cover Rule number/title ranking, explicit no-body-match behavior, Index definition snippets, visibility/active scope, shared caps/show-all, and integration through all search surfaces.
- [ ] Frontend tests, type-check, and lint pass; reference docs updated where interfaces changed.
