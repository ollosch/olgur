# 07: Fix the index re-parent collision check

**What to build:** Exclude the Index entry being deleted as well as the child from the re-parent collision query so valid `re_parent` deletes succeed when a parent and child share a term.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] In the shared tree delete/collision path used by `backend/app/Actions/DraftMutation.php` (`assertIndexEntriesCanBeReParented` or its shared equivalent after ticket 03), exclude both the child being re-parented and the deleted Index entry itself from the `(module_id, parent_id, term)` collision query (e.g. `whereKeyNot([$child->id, $indexEntry->id])`). Keep genuine collision detection when a third entry occupies the target parent with the same term, including root (`parent_id = null`) handling.
- [ ] Invariant: deleting entry X in `re_parent` mode with child C is valid whenever no other entry (excluding C and X) has C's term under X's target parent; the check runs under the locked mutation seam.
- [ ] Tests: add regression in `backend/tests/Feature/IndexEntryDeleteTest.php` where parent X and child C share a term and deleting X re-parents C successfully (both root and non-root target parent cases), plus a case where another entry still causes 422 on `parent_id`. Update `IndexEntryTest.php`/`IndexEntryControllerTest.php` as needed.
- [ ] Update `docs/reference/backend.md` IndexEntry/Deleting A Rule Or Index Entry section if it documents collision behavior.
- [ ] Verify with `docker exec olgur-workspace-1 composer test`.
