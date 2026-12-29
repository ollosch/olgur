# 03: Keep account email verification truthful and enforce verified access explicitly

**What to build:** Require the current password on email change, clear verification and resend verification for the new address, and enforce an explicit `verified` middleware policy across protected API routes.

**Blocked by:** 01

**Status:** resolved

- [x] In `backend/app/Http/Requests/UpdateProfileRequest.php`, keep name/email rules and require `current_password` (validated with Laravel's `current_password` rule against the authenticated guard) only when the submitted email differs from `$this->user()->email`; same-email/name-only updates do not require it. Keep the request self-owned.
- [x] In `backend/app/Http/Controllers/MeController.php`, when the email changes set `email_verified_at` to null, save name/email, and send a verification notification (`$user->sendEmailVerificationNotification()`); return fresh user resource. When email is unchanged preserve `email_verified_at`.
- [x] In `backend/routes/web.php`, apply explicit `verified` middleware to protected system/content/management routes while keeping account routes (`/api/me`, `PATCH /api/me`, `/api/me/memberships`, `/api/me/subscriptions`, `PATCH /api/me/memberships/{system}`) and verification routes (`auth:sanctum` + signed verify and resend) available to unverified accounts. Register the `verified` alias in `backend/bootstrap/app.php` if Laravel's default alias is not active, and ensure unauthenticated behavior remains 401 JSON.
- [x] Document the chosen policy in `docs/reference/backend.md` Auth Shape: all protected API routes require a verified email; unverified accounts may still manage profile/membership config and verify/resend email. Note registration sends the initial verification.
- [x] Update the frontend profile form (`frontend/src/views/UserProfileView.vue`) and `UpdateProfileRequest` type in `frontend/src/types/domain.ts` to include an optional `current_password` input shown/required when the email changes, and handle the post-change unverified state/verification message. Update related tests (`frontend/src/__tests__/auth.spec.ts`, `HomeView.spec.ts` or new profile view test).
- [x] Add backend tests: password change required/wrong password 422 on email change; email change clears `email_verified_at` and sends verification notification (`Notification::fake`/mail assertion); name-only update preserves verification; unverified user gets 403 on `GET /api/systems` and content endpoints; unverified user can still `GET/PATCH /api/me` and request verification; verified user succeeds. Update existing `MeTest.php`/`EmailVerificationTest.php` expectations.
- [x] Run `docker exec olgur-workspace-1 composer lint`, `docker exec olgur-workspace-1 composer test`, and from `frontend/`: `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`.

## Comments

Implemented and verified: email change requires current password, clears verification and resends; explicit verified middleware policy and profile UI updated. Backend and frontend suites green.
