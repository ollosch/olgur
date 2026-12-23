# 02: Consolidate content authorization

**What to build:** One content-authorization module owns view-draft and create/update/delete decisions for Rules, Index entries, Game data, and Draft changes. Model policies delegate to it and the current-user permission projection reads the same decisions, while proofreading behavior stays unchanged.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] One shared content-authorization module expresses the view-draft and edit/delete decisions used by Rule, Index-entry, Game-data, and Draft-change policies.
- [x] The model policies become thin adapters that delegate to the shared module rather than repeating the same role checks.
- [x] The permission map reads the shared decisions instead of recomputing editor/admin/proofreader logic separately.
- [x] `super_admin` bypass remains global and is not reimplemented inside policies.
- [x] Proofreading policy behavior and its tests remain unchanged.
- [x] Existing HTTP authorization outcomes are preserved for members, editors, system admins, and super admins across all content routes.
- [x] Integration and policy tests cover the role matrix and permission projection for every content kind.
- [x] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.

## Comments

- Resolved. Added `App\Services\ContentAuthorization` owning `viewDraft` and `edit` decisions for Rules, Index entries, Game data, and Draft changes (without reimplementing the global `super_admin` bypass). `RulePolicy`, `IndexEntryPolicy`, `GameDatumPolicy`, `ModuleDraftChangePolicy`, and `ModulePolicy` now delegate to it. `PermissionMap` projects the shared decisions plus `ModulePolicy` and `ProofreadPolicy` outcomes. Added `ContentAuthorizationTest` (HTTP role matrix and permission projection per content kind) and `ContentPolicyTest` (policy role matrix and super-admin bypass separation); proofreading tests are unchanged. Updated `docs/reference/backend.md`.
