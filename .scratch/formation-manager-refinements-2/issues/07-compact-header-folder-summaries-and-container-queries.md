# 07: Compact header/folder summaries and component container queries

**What to build:** Replace side/header and folder summary stats with the compact format and hide them below the component breakpoint; establish component-level container-query responsive behavior.

**Blocked by:** 03 — Roster Support type schema and Formation state v3

**Status:** ready-for-agent

- [ ] Side header compact stats: `N fm · N u · AV cur/start · nonAv cur/start` (e.g. `2 fm · 16 u · 15/18 AV · 58/58`), abbreviations invariant; trailing Non-AV count visually unlabeled with full accessible label/title enumerating formations, units, AV steps, Non-AV steps. Use compact format instead of the previous fuller stats.
- [ ] Folder and Unfiled title bars show only folder name + compact summary `N fm · N units` (`1 unit` singular, `N units` plural); remove AV/Non-AV step counts.
- [ ] Hide side-header and folder-title stats entirely when the header's own container is `< 220px` using CSS container queries; no manager-wide responsive breakpoint tiers; card grid remains auto-fill unchanged.
- [ ] Confirm detail unit-row container-query threshold (`< 240px` pips below name) and 28px button sizing from ticket 05 follow the same component-level convention.

## Testing

- Surface tests for exact compact strings, singular/plural, accessible labels, removed folder AV/non-AV text, and container-query classes/markers; visibility of stats follows markup/CSS hooks (jsdom cannot compute container layout).
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Manager-wide breakpoints, changing the card grid, detail layout changes (ticket 05), card changes (ticket 04).
