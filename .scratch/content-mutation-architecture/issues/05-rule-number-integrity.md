# 05: Remove the dead parameter and tighten Rule-number locking

**What to build:** Simplify `RuleNumberIntegrity`, avoid System-row locking for local-number Systems, and make same-Module Rule-number duplicates under concurrency return the normal 422 validation response instead of a 500.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] `backend/app/Services/RuleNumberIntegrity.php`: remove the dead `?Rule $ignore` parameter from `hasCrossModuleDuplicate()` (the sibling-module query already excludes the current Module); remove its ignore SQL branch and update `DraftMutation` callers.
- [ ] `backend/app/Actions/DraftMutation.php`: acquire the System row lock (`RuleNumberIntegrity::lockSystem`) only when the Module's System has `global_rule_numbers = true`; local-number Systems skip the System lock. Preserve locking order System → Module per ticket 03 (for Rule writes: global systems lock System then Module; local systems lock Module only).
- [ ] Under the Module lock, recheck same-Module Rule-number uniqueness for create/update (excluding the updated Rule) using the Rule-number collation, and translate any remaining unique-constraint collision (`QueryException` on the Rule `(number, module_id)` unique index) into a `ValidationException` on `number` with the same 422 field-error shape as ordinary request validation (never a 500). Preserve cross-module duplicate validation under the System lock for global systems.
- [ ] Invariants: dead parameter gone; local-number Rule edits do not contend on the System row; cross-module uniqueness still enforced for global systems; concurrent duplicate creates/updates return 422; no 500 from unique index races.
- [ ] Tests: update `backend/tests/Feature/RuleNumberIntegrityTest.php` (no ignore argument; local vs global behavior), add action-level tests in `RuleTest.php`/`DraftMutationTest.php` that duplicate Rule numbers return `ValidationException`/422 rather than `QueryException` (including simulated concurrent/duplicate write and same-module case), and update `RuleControllerTest.php` for local/global duplicate validation. If feasible, assert the local-number path avoids locking the systems row (e.g. via query/statement observation) without making the test brittle.
- [ ] Update `docs/reference/backend.md` Rule-number locking/import/release sections and Draft Content Writes to state System lock is global-number only and duplicate races return 422.
- [ ] Verify with `docker exec olgur-workspace-1 composer test`.
