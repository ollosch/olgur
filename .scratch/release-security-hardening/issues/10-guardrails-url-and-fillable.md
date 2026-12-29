# 10: Tighten cover-image URL schemes and super_admin mass assignment

**What to build:** Restrict cover images to HTTP(S) URLs, remove `super_admin` from mass-assignable user fields, and confirm the media nosniff response guardrail is covered.

**Blocked by:** None

**Status:** resolved

- [x] In `backend/app/Http/Requests/Concerns/ValidatesSystemConfig.php` and `ValidatesModuleConfig.php`, change `cover_image` validation from generic `url` to HTTP(S)-only (`Rule::url()->protocols(['http', 'https'])` or `'url:http,https'`), keeping nullable/string rules and rejecting `data:`, `file:`, `view-source:`, `javascript:`, and other schemes.
- [x] In `backend/app/Models/User.php`, remove `super_admin` from `#[Fillable([...])]` (keep `name`, `email`, `password`); update `backend/database/factories/UserFactory.php` `superAdmin()` state to set it explicitly without mass assignment (e.g. `afterMaking`/`forceFill` or factory `create` with direct property save) so `User::factory()->superAdmin()->create()` still yields `super_admin=true`. Ensure `UserResource` still exposes `super_admin`.
- [x] Media `X-Content-Type-Options: nosniff` is implemented and tested in ticket 05; verify `MediaControllerTest` asserts the header (add a guardrails-focused assertion there only if missing) and document the header in `docs/reference/backend.md`.
- [x] Add tests: `ValidatesSystemConfig`/system create/update and module config create/update reject `data:`, `file:`, `view-source:`, `javascript:` cover images with 422 and accept `http://`/`https://` (update `SystemControllerTest`/`ModuleControllerTest`/`SystemConfigTest`); `SuperAdminTest`/`MeTest` assert `fill(['super_admin' => true])`/`update(['super_admin' => true])` does not grant super admin and factory state still works; cover-image validation surfaces through API requests without mass-assignment regressions.
- [x] Run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.

## Comments

Implemented and verified: HTTP(S)-only cover_image validation, super_admin removed from mass assignment with factory forceFill, media nosniff assertion confirmed, tests/docs updated. Full `composer test` green.
