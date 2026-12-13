# 08: Mutation seam core

**What to build:** Editing or deleting content by id goes through one mutation path that locates the entity, applies the change, and mirrors it to the saved copy. Live and saved-copy deletion apply the same rule.

**Why:** Locate-and-replace is written in four places, and deletion has two semantics — an in-place live mutation and a pure saved-copy filter — that diverge after a source switch.

**Blocked by:** 04: One saved-source read.

**Status:** needs-triage

- [ ] The mutation interface takes a Module, an entity id, and a patch or delete mode; no caller must hold the entity.
- [ ] One locate-and-replace implementation serves Rule and Index-entry updates.
- [ ] One subtree-removal implementation is shared by reparent and recursive delete.
- [ ] One pure removal function serves both the in-memory content and the saved copy.
- [ ] The saved-copy patch happens inside the seam after a successful write.
- [ ] Reparent, recursive delete, released-Rule amend, and Draft-only edit gating keep their current behaviour.
- [ ] A regression test proves the live and saved-copy results agree after a source switch.
- [ ] ADR-0001 item 3 is marked extracted and its interface widened to the comparison and saved-copy mirror.
