# 08: Redact personal membership config from admin membership listings

**What to build:** Split the admin membership projection from the self projection so System admin membership endpoints expose roles/identity without other members' personal `config`, while `/api/me` endpoints keep the owner's config.

**Blocked by:** None

**Status:** resolved

- [x] Create a dedicated admin membership resource (e.g. `backend/app/Http/Resources/AdminMembershipResource.php`) with `id`, `system_id`, `user_id`, `user_name`, `user_email`, `admin`, `proofreader`, `created_at`, `updated_at`, and no `config`. Use it in `backend/app/Http/Controllers/MembershipController.php` for `index`, `store`, and `update` responses; keep `MembershipResource` (with `config`) used by `backend/app/Http/Controllers/MeController.php` (`memberships`, `updateMembership`).
- [x] Ensure admin list still eager-loads `user` (no user N+1) and does not serialize personal bookmark/SOP/terrain/selected-module preferences; verify `PATCH /api/me/memberships/{system}` still returns and preserves config.
- [x] Update backend tests (`MembershipControllerTest.php`, `MeTest.php`): admin `GET /api/systems/{system}/memberships` items have role/user fields and no `config` key; admin store/update responses likewise redact config; `/api/me/memberships` and `PATCH /api/me/memberships/{system}` still include config; query-count sanity for list `user` eager loading.
- [x] Update frontend `frontend/src/types/domain.ts` admin membership types (remove/stop requiring `config` on `MembershipWithUser`/admin listing while keeping `Membership` config for self), `frontend/src/stores/memberManagement.ts`, and affected tests (`membership.spec.ts`, any ManageMembers/HomeView test) so admin UI does not depend on config.
- [x] Update `docs/reference/backend.md` API/resource shape and `docs/reference/frontend/types.md` if it describes membership fields.
- [x] Run `docker exec olgur-workspace-1 composer lint`, `docker exec olgur-workspace-1 composer test`, and from `frontend/`: `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`.

## Comments

Implemented and verified: AdminMembershipResource redacts personal config on admin membership endpoints while self endpoints retain MembershipResource config. Backend/frontend tests and docs updated, all suites green.
