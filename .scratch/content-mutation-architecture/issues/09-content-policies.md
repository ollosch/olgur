# 09: Collapse four identical content policy adapters

**What to build:** Replace `RulePolicy`, `IndexEntryPolicy`, `GameDatumPolicy`, and `ModuleDraftChangePolicy` with one Gate content policy adapter mapped to the four content models, keeping `ContentAuthorization` as the source of truth.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Add `backend/app/Policies/ContentPolicy.php` delegating to `App\Services\ContentAuthorization`: `viewAny`/`view` → `viewDraft`; `create`/`update`/`delete` → `edit`; add a dedicated draft-change read ability (e.g. `viewDraftChanges`) delegating to `edit` so `ModuleDraftChangeController::index` remains editor/system-admin-only (not draft-reader-only). Keep method signatures matching existing Gate calls (`User, System, Module`).
- [ ] In `backend/app/Providers/AppServiceProvider.php::boot()`, map `Rule::class`, `IndexEntry::class`, `GameDatum::class`, and `ModuleDraftChange::class` to `ContentPolicy::class` via `Gate::policy()`. Delete `backend/app/Policies/RulePolicy.php`, `IndexEntryPolicy.php`, `GameDatumPolicy.php`, and `ModuleDraftChangePolicy.php`.
- [ ] Update `backend/app/Http/Controllers/ModuleDraftChangeController.php::index` to authorize the new draft-change read ability; keep `reclassify` on `update`. Do not change `ContentAuthorization` decisions or `PermissionMap` output/DTOs; do not add `super_admin` checks to the policy (`Gate::before()` handles bypass).
- [ ] Invariants: one Gate adapter for the four content models; `ContentAuthorization` remains the single authorization module; permission map test surface unchanged; draft-change listing remains denied to non-editor draft readers; super_admin bypass still comes only from `Gate::before()`.
- [ ] Tests: update `backend/tests/Feature/ContentPolicyTest.php` to resolve `ContentPolicy` only, exercise all four models/abilities (content viewAny/view/create/update/delete and draft-change read/reclassify), preserve role matrix and super_admin no-policy-bypass assertions; update `PermissionMapTest.php` if needed; run `SuperAdminTest.php`, `DraftContentAccessTest.php`, `ModuleDraftChangeTest.php`.
- [ ] Update `docs/reference/backend.md` policy file list and shared content-authorization paragraph to describe one `ContentPolicy` Gate adapter mapped to the four models; keep `ContentAuthorization` as authority.
- [ ] Verify with `docker exec olgur-workspace-1 composer test`.
