# 11: Validate post-login redirect targets

**What to build:** Restrict post-login redirects to internal rooted paths and fall back to home for off-site or malformed redirect query values.

**Blocked by:** None

**Status:** resolved

- [x] In `frontend/src/lib/sessionNavigation.ts`, validate the `redirect` query value in `redirectAfterLogin` before navigating: accept only strings that start with a single leading `/`, are not `//`, contain no scheme, and do not use backslash/control-character off-site tricks; otherwise navigate to `{ name: 'home' }`. Keep the existing behavior of ignoring non-string query values and other navigation helpers unchanged.
- [x] Review `frontend/src/router/index.ts` callers/pass-through to ensure only the sanitized path reaches `router.push`; document the rule in `docs/reference/frontend/flows.md` (login redirect) if it describes redirect handling.
- [x] Add unit tests (new `frontend/src/__tests__/sessionNavigation.spec.ts` or extend `router.spec.ts`/`LoginView.spec.ts`) covering accepted internal paths (`/systems/abc?tab=1`), fallback for `//evil.com`, `https://evil.com`, `javascript:...`, `/\evil.com`, empty/whitespace, arrays, and missing redirect; verify `router.push` receives home/name fallback rather than the untrusted value.
- [x] From `frontend/` run `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`.

## Comments

Implemented and verified: post-login redirect accepts only safe internal rooted paths with home fallback, unit tests and docs. Frontend tests/type-check/lint green.
