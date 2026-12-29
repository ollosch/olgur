# 14: Enforce and test cross-system nested membership/subscription bindings

**What to build:** Prove that membership and subscription update/destroy routes reject cross-system/module mismatches with 404 (scoped bindings), fixing any unscoped binding if found.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Audit `backend/routes/web.php` `Route::scopeBindings()` and the nested relationships used by `systems.memberships` and `systems.modules.subscriptions`; ensure `MembershipController` update/destroy and `SubscriptionController` update/destroy/update-own only accept a membership belonging to `{system}` and a subscription belonging to `{module}`/`{system}`. If Laravel scoped binding does not cover a route/resource, add explicit scoped route bindings or controller abort checks so mismatch returns 404 before mutation.
- [ ] Add tests in `backend/tests/Feature/MembershipControllerTest.php` and `SubscriptionControllerTest.php`: admin of System A cannot `PATCH`/`DELETE` a membership from System B or a subscription from another module/system via System A/Module A URLs (404, no data change); cross-system/other-module `destroyOwn` also 404; valid same-system requests still succeed. Keep version-list denial covered in ticket 05.
- [ ] Confirm no route performs validation/DB mutation before the scoped binding rejects mismatch; run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.
