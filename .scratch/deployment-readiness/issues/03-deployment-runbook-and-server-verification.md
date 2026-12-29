# 03: Add deployment runbook and owner server verification checklist

**What to build:** Document the production environment contract, entrypoint behavior, and a concrete server verification checklist the owner can execute next week without committing production secrets.

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] Create `docs/reference/deployment.md` documenting: the root `.env` contract table from `spec.md`; which variables are required vs defaulted; that secrets stay out of the image; the `TRUSTED_PROXIES` pass-through (empty default, no `*`, concrete Traefik IP/CIDR supplied by owner later; link to `.scratch/release-security-hardening/issues/04-trusted-proxies.md`); frontend build args (`VITE_API_BASE_URL`, `VITE_COOKIE_URL`, `VITE_REGISTRATION_ENABLED`, `VITE_APP_DEBUG`); entrypoint fail-fast/caches/`migrate --force`; and the fact that stubbed payments are non-production only.
- [ ] Link the new runbook from `docs/reference/backend.md` and update any stale deployment/config notes there.
- [ ] Include exact owner server verification steps: `docker compose -f docker-compose.prod.yaml config` renders the explicit env/defaults; `docker compose -f docker-compose.prod.yaml build` and `up -d`; confirm no `/var/www/.env` exists in the php-fpm image/container; check container logs and `/up` health; `php artisan about`; `php artisan config:show database`, `session`, `sanctum`, `cors`; `php artisan migrate:status`; verify CSRF/login `Set-Cookie` has `Secure`, `HttpOnly`, `SameSite=Lax`, `Domain=.olgur.de`; verify CORS preflight from `https://olgur.de`; verify `POST /api/register` returns 404; verify stubbed self-join `POST /api/systems/{id}/memberships` returns 403; verify public media for a released Module returns 200 with `X-Content-Type-Options: nosniff`; note that `TRUSTED_PROXIES` must be set to the real Traefik address before trusting forwarded headers.
- [ ] Document a rollback/restart note: migrations are idempotent `--force` on boot; config/route/view caches rebuild on each start; no secrets are printed in logs.
- [ ] Confirm markdown links/paths are valid and run `docker exec olgur-workspace-1 composer test` if any PHP file changed (otherwise report docs-only verification); do not run server deployment or request production secrets.
