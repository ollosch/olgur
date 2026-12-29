# 12: Make System and Module slugs immutable after create

**What to build:** Treat System and Module slugs as creation-only identities: remove slug from update requests, frontend update payloads/types, and docs so API renames cannot break media URLs, qualified Rule references, bookmarks, or offline cache keys.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Backend: remove `slug` validation/payload from `backend/app/Http/Requests/UpdateSystemRequest.php` and `backend/app/Http/Requests/UpdateModuleRequest.php` (keep slug required/unique in `StoreSystemRequest`/`StoreModuleRequest`); update `backend/app/Http/Requests/Concerns/ValidatesSystemConfig.php::systemPayload()` / `ValidatesModuleConfig.php::modulePayload()` or controller behavior so update payloads contain no slug and a submitted slug does not change the stored value. `slug` remains in responses/models and creation; keep import-time manifest reconciliation behavior unchanged (offline operator path, not the update API).
- [ ] Frontend: remove `slug` from `UpdateModuleRequest` in `frontend/src/types/domain.ts` (`UpdateSystemRequest` already has no slug); remove manual `slug` construction from `frontend/src/stores/system.ts::updateSystem` and remove `slug` from `frontend/src/views/EditModuleView.vue::save` payload. Ensure `EditSystemView.vue`/`MetadataEditForm` do not send slug; update tests `EditSystemView.spec.ts`, `EditModuleView.spec.ts`, `system.spec.ts` to expect slug-free update payloads and immutable slugs.
- [ ] Invariants: System/Module slug changes are impossible through update endpoints/frontend; create still validates slug uniqueness (`alpha_dash`, length); no alias/rewrite flow is added; existing stored links/media/cache identifiers remain valid against immutable slugs.
- [ ] Tests: `backend/tests/Feature/SystemControllerTest.php` and `ModuleControllerTest.php` update tests assert slug is unchanged even when update requests include a slug (or that slug field is not accepted), while create tests still reject duplicate/invalid slugs; update `SystemTest.php`/`ModuleTest.php` if needed. Update frontend tests above.
- [ ] Update docs: `docs/reference/backend.md` System/Module fields and API update contract (slug create-only), `docs/reference/frontend/ui-shell.md` `MetadataEditForm` payload rules (Module keeps config/sort_order, no slug), and any frontend types/stores docs naming Update payload slug.
- [ ] Verify with `docker exec olgur-workspace-1 composer test` and frontend `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`.
