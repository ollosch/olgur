# 09: Mutation callers

**What to build:** Every writer — Rule edit, Index edit, delete, released amend, retrofix, and draft-change classification — goes through the mutation seam. The two editing dialogs are tested at that seam instead of through internal content maps.

**Why:** Two newer writers bypassed the seam, and the editing dialogs duplicate payload construction and subtree walks.

**Blocked by:** 08: Mutation seam core.

**Status:** needs-triage

- [ ] Draft-change classification writes through the seam, not a raw request.
- [ ] Retrofix and the edit dialogs share one update payload.
- [ ] The dialogs stop walking the tree themselves; the parent picker is shared between Rule and Index editing.
- [ ] The Rule and Index editing dialogs gain specs that drive the seam and assert the resulting content and saved copy.
- [ ] No component writes a content map directly.
- [ ] The mutation-cache spec no longer fetches the entity from an internal map.
