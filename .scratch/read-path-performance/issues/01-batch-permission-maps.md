# 01: Batch permission-map queries for System and Module listings

**What to build:** Resolve permission-map inputs once per listing request and remove per-row System/permission queries from System/Module resources.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Extend `backend/app/Services/PermissionMap.php` with a batch entry point (or shared permission-input resolver used by the policies and `PermissionMap`) that computes the same `system.*` and module permission maps for every row from one set of user membership/subscription/module inputs; keep super-admin projection and all existing policy outcomes identical.
- [ ] Update `backend/app/Http/Controllers/SystemController.php` (`index`) and `backend/app/Http/Controllers/ModuleController.php` (`index`) so `SystemResource` / `ModuleResource` receive or reuse the batched maps instead of resolving `PermissionMap` per row.
- [ ] Remove the per-row `$module->system()->firstOrFail()` lookup in `backend/app/Http/Resources/ModuleResource.php::permissions` by using the known/preloaded System while keeping the serialized payload unchanged; ensure single-resource responses still include the same permissions.
- [ ] Do not change policy/authorization semantics owned by the security workstream (`permission-ui-gates`, `proofread-projection`); coordinate if those change `PermissionMap` shape.
- [ ] Add query-count regression tests in `backend/tests/Feature/PermissionMapTest.php`, `SystemControllerTest.php`, and `ModuleControllerTest.php`: batched maps equal single-module expectations for admin/editor/subscriber/reader/super-admin, and the listing query count stays flat as System/Module row counts grow.
- [ ] Verify `docker exec olgur-workspace-1 composer test`.
