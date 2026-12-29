# 02: Harden forgot-password, registration, and password-reset sessions and fix registration UI gate

**What to build:** Make forgot-password non-enumerating and rate-limit guest auth entry points, rotate sessions on registration, invalidate sessions on password reset, and fix the frontend registration gate to use a Vite-exposed env var.

**Blocked by:** None

**Status:** resolved

- [x] In `backend/app/Http/Controllers/Auth/PasswordResetLinkController.php`, return one generic 200 response (`['status' => __('passwords.sent')]`) for every valid email whether or not an account exists; still send the reset notification only for existing users. Keep 422 only for missing/malformed email. Update `backend/tests/Feature/Auth/PasswordResetLinkTest.php` unknown-email expectation from 422 to 200 with no notification sent.
- [x] In `backend/routes/auth.php`, add throttle middleware to `/register`, `/forgot-password`, and `/reset-password` (and keep `/login` attempt limiting through `LoginRequest`) and add an email+IP rate limiter (e.g. named limiter or `RateLimiter` hit/clear in the controllers) for forgot/reset mail sends so repeated requests for one address are throttled. Add tests asserting 429 after the limit for forgot/reset/register.
- [x] In `backend/app/Http/Controllers/Auth/RegisteredUserController.php`, call `$request->session()->regenerate()` after `Auth::login($user)`; add a test proving the session id rotates on registration.
- [x] In `backend/app/Http/Controllers/Auth/NewPasswordController.php`, after updating password/remember_token and dispatching `PasswordReset`, invalidate all active sessions for that user (delete their rows from the `sessions` table / configured session store). Add a test inserting a session row for the user, resetting the password, and asserting the row is gone while the reset succeeds.
- [x] Fix the frontend registration env gate: change `frontend/src/router/auth.ts` and `frontend/src/stores/auth.ts` from `import.meta.env.REGISTRATION_ENABLED` to `import.meta.env.VITE_REGISTRATION_ENABLED`; add `VITE_REGISTRATION_ENABLED=false` to `frontend/.env` and `frontend/.env.example`; type it in `frontend/env.d.ts` (`ImportMetaEnv`) and update `docs/reference/frontend.md` / `docs/reference/frontend/ui-shell.md` env/route notes.
- [x] Update/add frontend tests (`frontend/src/__tests__/auth.spec.ts`, `LoginView.spec.ts`, `RegisterView.spec.ts`, router specs) showing registration route/button/stored flag activate when `VITE_REGISTRATION_ENABLED=true` and stay hidden by default.
- [x] Run `docker exec olgur-workspace-1 composer lint`, `docker exec olgur-workspace-1 composer test`, and from `frontend/`: `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`.

## Comments

Implemented and verified: non-enumerating forgot-password, guest/email+IP throttles, registration session rotation, reset session invalidation, and VITE_REGISTRATION_ENABLED gate. Full backend/frontend checks green.
