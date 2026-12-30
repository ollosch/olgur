# 01: Released-only Rule and root Index proofreading

**What to build:** Deliver the core proofreading redesign end-to-end: proofreading applies only to Released content for every Rule and only root Index entries, uses the revised permission model, keeps marks on stable content entities across releases/back-edits, removes the Proofread list, and shows the new checkmark + count toggle with threshold colors.

**Blocked by:** None

**Status:** resolved

- [ ] Enforce Released-only proofread targets in the backend: any Rule in the latest released snapshot accepted, root Index entries accepted, child Index entries rejected, Draft-only and out-of-System targets rejected, Table/Vehicle/Ordnance Game data records accepted as targets, and SOP/Formation Game data records rejected.
- [ ] Enforce permissions for target Module: System admin (no Subscription required), Editor on that Module’s Subscription, or per-System `proofreader` flag plus Module view. Deny plain subscribers, Editors who only edit another Module, and flagged members without a Subscription. Project the same decision as `content.proofread`.
- [ ] Keep proofread marks keyed to stable content entity ids (not released snapshot ids), unique per user/entity, counting distinct users and surviving Draft edits, Back-edits, revisions, and new releases. Keep the System `proofread_threshold` configuration (default 3).
- [ ] Remove the Proofread list/dialog, System menu entry, and needs-proofreading derivation; hide all proofread UI in Draft view and keep the status fetch for per-entity counts.
- [ ] Redesign the per-entity toggle to show only a checkmark and raw integer count, with no action words or `/threshold`; clicking adds the caller’s mark and clicking again removes it; provide an accessible add/remove label; color red below 50%, yellow from 50% up to below threshold, green at/above threshold.
- [ ] Show toggles for Rules and root Index entries in Released view only; child Index entries have no toggle; Index roots imply their subtree.
- [ ] Update backend/frontend reference docs and tests at the HTTP/API, policy/permission-map, store, and component seams for the behavior above.

## Comments
