# 10: Delete dead projections and redundant request artifacts

**What to build:** Remove the listed dead/unused backend branches and duplicate request classes without changing observable contracts.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `backend/app/Http/Controllers/RuleController.php`: remove the unused `with('module')` eager load in `index()` (`RuleResource` does not use the relation).
- [ ] `backend/app/Policies/ProofreadPolicy.php`: remove `view()` (no route uses it) and delete the corresponding test in `backend/tests/Feature/ProofreadPolicyTest.php`; keep `viewAny`, `create`, `delete` behavior tested. Ensure 100% coverage remains.
- [ ] `backend/app/Services/PermissionMap.php`: simplify `allModulePermissions(bool $value)` to a parameterless all-true array (only called for `super_admin`), update its call, and preserve `PermissionMapTest` output.
- [ ] `backend/app/Http/Controllers/ModuleVersionController.php`: replace `$validated['notes'] ?? ''` with direct `$validated['notes']` since `StoreModuleVersionRequest` requires `notes` present/string.
- [ ] `backend/app/Http/Controllers/ModuleVersionContentController.php`: remove `assertVersionBelongsToModule()` and its three calls because the routes are already inside `Route::scopeBindings()` with the Module `versions` binding; confirm mismatched version still returns 404 via scoped binding and keep `ModuleVersionContentControllerTest` coverage.
- [ ] Merge `backend/app/Http/Requests/DeleteRuleRequest.php` and `DeleteIndexEntryRequest.php` into one shared delete request (e.g. `backend/app/Http/Requests/DeleteContentRequest.php`) using the same `ClassifiesDraftChange` + `ResolvesTreeDeletionMode` traits; update `RuleController::destroy` and `IndexEntryController::destroy` type hints (keep typed controller methods) and delete the old two request files. No route/request contract change.
- [ ] Invariants: no unused eager load, no unroutable policy method, no unreachable parameter value, no duplicated scoped-binding check, one shared delete request contract; all existing HTTP behavior and validation responses stay the same.
- [ ] Tests: update `ProofreadPolicyTest.php`, `ModuleVersionControllerTest.php`, `ModuleVersionContentControllerTest.php`, `RuleDeleteTest.php`/`IndexEntryDeleteTest.php` (delete request validation mode/classification), `RuleControllerTest.php`/`IndexEntryControllerTest.php`, `PermissionMapTest.php`, and `SuperAdminTest.php` as needed; ensure deleted branches had no coverage-only tests left.
- [ ] Update `docs/reference/backend.md` (proofread policy methods, Draft Content Writes delete request name if referenced, routes/scope-binding note if referenced) and frontend docs only if they name deleted request classes.
- [ ] Verify with `docker exec olgur-workspace-1 composer test`.
