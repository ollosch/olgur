# 13: Derive one API base URL and require/validate the CSRF cookie URL

**What to build:** Centralize frontend API/media URL derivation in one module and require/validate `VITE_COOKIE_URL` so HTTP requests, media URLs, auth bootstrap, and connectivity probes share one consistent base policy.

**Blocked by:** None

**Status:** resolved

- [x] Add `frontend/src/lib/apiConfig.ts` (name may vary) exporting the normalized `API_BASE_URL` and validated `CSRF_COOKIE_URL` from pure resolver helpers so tests can exercise missing/invalid env values. Define one fallback policy: trim trailing slash and use `VITE_API_BASE_URL` consistently across HTTP and media; require `VITE_COOKIE_URL` as a non-empty absolute `http`/`https` URL (or clear documented fallback only in dev/test if chosen — in production fail clearly on missing/invalid, and reject mixed-content `http` cookie URL when API base is `https`). Do not silently fall back to `http://localhost` in production.
- [x] Update `frontend/src/lib/http.ts` to use `API_BASE_URL` (remove its local fallback), `frontend/src/lib/renderContent.ts` `mediaImageUrl` to use the same constant (remove its duplicate `apiBase`), `frontend/src/stores/auth.ts` `fetchCsrfCookie` to use `CSRF_COOKIE_URL`, and `frontend/src/composables/useOnline.ts` probe to use the shared resolved cookie URL instead of its own `/` fallback.
- [x] Add typed `ImportMetaEnv` fields in `frontend/env.d.ts` for `VITE_API_BASE_URL`, `VITE_COOKIE_URL`, `VITE_APP_DEBUG`, and `VITE_REGISTRATION_ENABLED`; align `frontend/.env.example` (and `.env` if needed for local dev) and update `docs/reference/frontend.md` environment-variable table and `docs/reference/frontend/flows.md` (CSRF/connectivity/HTTP notes).
- [x] Add tests (new `apiConfig.spec.ts` plus updates to `http.spec.ts`, `renderContent.spec.ts`, `auth.spec.ts`, `useOnline.spec.ts`): trailing-slash normalization; API and media URLs share one base; missing/invalid cookie URL throws/fails clearly; mixed-content/malformed URLs rejected; no `http://localhost` fallback when env is set/absent per policy.
- [x] From `frontend/` run `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`.

## Comments

Implemented and verified: single apiConfig module for normalized API base and validated CSRF cookie URL, shared across HTTP/media/auth/probe, env typing and docs updated, tests green.
