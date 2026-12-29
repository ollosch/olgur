# 07: Scope lint reports to Modules the editor may see with a single editor lookup

**What to build:** Filter broken-link lint results to viewable Modules for non-admin editors and remove the per-Module editor query N+1 in lint authorization, leaving admin whole-system lint unchanged.

**Blocked by:** None

**Status:** resolved

- [x] In `backend/app/Policies/SystemPolicy.php::lint`, replace `$system->modules()->get()->contains(fn ($m) => $m->isEditor($user))` with a single-query editor check (e.g. `$system->hasEditorSubscription($user)` or one `modules()->whereHas('subscriptions', ... editor=true, user_id)->exists()`); keep admin and super-admin behavior unchanged.
- [x] Update `backend/app/Actions/ScanBrokenLinks.php` and `backend/app/Http/Controllers/SystemLintController.php` to accept the viewer/visible Module scope: admins/super_admins get all system Modules; other editors get only Modules they may view (Modules they subscribe to / `ContentAuthorization::viewDraft`-visible). Filter returned `BrokenReference` records to viewable source Modules; preferably scan content only for viewable Modules while still resolving cross-Module/global references without leaking hidden Module terms/contents. Keep existing lint output shape and authoring behavior for admins.
- [x] Add tests in `backend/tests/Feature/SystemLintTest.php`: editor of Module A sees only broken references from A even when hidden Module B has dangling refs; admin sees both; subscriber still 403; super_admin sees all; add a query-count/`DB::listen` assertion that an editor lint request's authorization/module-scope lookup does not perform one query per Module (single query lookup).
- [x] Update `docs/reference/backend.md` System/Module lint authorization note to state editor lint is Module-scoped.
- [x] Run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.

## Comments

Implemented and verified: single-query editor lint authorization and Module-scoped lint output for non-admin editors with hidden Module reference resolution. Full `composer test` green.
