# 04: Move tree-parent validation behind a model-keyed, locked seam

**What to build:** Key TreeGuard by content entity/model instead of raw table names and re-run the parent invariant inside the locked DraftMutation transaction so concurrent moves cannot create a cycle.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] `backend/app/Services/TreeGuard.php`: replace raw table-string parameters (`'rules'`, `'index_entries'`) with `ContentEntityType`/model-keyed parameters and query the model resolved by the descriptor (still scoped to the module). Remove table-string call sites from `backend/app/Rules/ValidTreeParent.php`, `backend/app/Http/Requests/Concerns/ValidatesRule.php`, and `backend/app/Http/Requests/Concerns/ValidatesIndexEntry.php`.
- [ ] `ValidTreeParent` carries the content entity type/model, not a table string; request validation still returns the ordinary 422 for invalid parents.
- [ ] `backend/app/Actions/DraftMutation.php`: after acquiring the locked seam transaction/locks (ticket 03), re-run the parent invariant (`parent_id` belongs to the same module, is not the record itself, and is not one of its descendants) before creating/updating Rule or Index entries. Any authoritative recheck failure throws `ValidationException` on `parent_id` with the normal validation message. Keep tree delete re-parent behavior safe under the same lock.
- [ ] Invariants: no table strings passed through validation; parent walk is testable in the tree guard seam; concurrent parent moves cannot produce a cycle because validation and write are inside one Module-locked transaction.
- [ ] Tests: add/extend `backend/tests/Feature/RuleTest.php`, `IndexEntryTest.php`/new `TreeGuardTest.php` for model-keyed parent walk (same module allowed, cross-module/self/descendant rejected), direct `DraftMutation` create/update with invalid parent rejected even when bypassing FormRequest, and a cycle-prevention regression (stale pre-validation cannot commit a parent that became its own descendant under the lock). Update `RuleControllerTest.php`/`IndexEntryControllerTest.php` for 422 behavior.
- [ ] Update `docs/reference/backend.md` Rule/IndexEntry parent validation and Draft Content Writes sections to describe model-keyed TreeGuard and locked recheck.
- [ ] Verify with `docker exec olgur-workspace-1 composer test`.
