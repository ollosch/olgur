# Production Deployment Readiness

Status: ready-for-agent
Type: spec
Date: 2026-12-29
Source: Architecture review card `deploy-seam` and the deployment/config rows in the report's "Security & release-readiness findings" table. Owner confirmed the production runtime contract and that they will test on the server next week.

## Problem Statement

The production stack currently forwards only `APP_KEY` (and Xdebug variables) into `php-fpm`, while `.dockerignore` correctly excludes `.env` from the image. Every other Laravel setting falls back to local defaults:

- `DB_CONNECTION` defaults to `sqlite` / `127.0.0.1`, so MariaDB is unreachable or ignored.
- `SESSION_DOMAIN`, `SESSION_SECURE_COOKIE`, and `SESSION_SAME_SITE` are unset for the `olgur.de` / `api.olgur.de` split.
- `FRONTEND_URL` defaults to `http://localhost:5173`, so CORS rejects the production SPA.
- `SANCTUM_STATEFUL_DOMAINS` defaults to localhost, so session auth is not stateful for the production frontend.
- `APP_URL` defaults to `http://localhost`; generated URLs and secure detection are wrong.
- `CACHE_STORE`, `SESSION_DRIVER`, and `QUEUE_CONNECTION` rely on local defaults rather than an explicit production contract.
- `REGISTRATION_ENABLED` and `PAYMENTS_STUBBED` are not explicitly pinned off in production.
- The entrypoint caches config/routes/views but never runs migrations, so a fresh deploy has no schema.

There is also a production configuration escalation path: if `PAYMENTS_STUBBED=true` reaches production, any signed-in user can self-join any System and self-subscribe to any Module through the stubbed-payment policies.

## Solution

Give the production deployment one explicit, renderable runtime environment contract sourced from the server's root `.env`, with safe production defaults for URLs and cookies and fail-fast checks for required secrets. Keep all secrets out of the image. Make the production entrypoint validate the contract, build the existing caches, and run `php artisan migrate --force` deterministically before starting php-fpm. Guard the stubbed-payments flag in application code so production cannot enable self-service entitlements accidentally. Add a deployment runbook and server verification checklist for the owner's test next week.

## User Stories

1. As the operator, I want `docker-compose.prod.yaml` to forward one named set of runtime variables from the server's root `.env`, so that production does not depend on hidden Laravel local defaults.
2. As the operator, I want safe production defaults for the API/frontend URLs, Sanctum stateful domains, session cookie domain/security/same-site, and registration/payment flags, so that a minimal root `.env` still renders a safe stack.
3. As the operator, I want the php-fpm container to fail fast when `APP_KEY` or the database password is missing or when unsafe production values are supplied, so that misconfiguration is visible at startup instead of in broken cookies or unreachable storage.
4. As the operator, I want the php-fpm entrypoint to run migrations and the existing config/route/view caches on boot, so that a fresh deploy is schema-ready and deterministic.
5. As the operator, I want no secrets baked into the image, so that image layers and registries never contain production credentials.
6. As the operator, I want a concrete server verification runbook covering rendered Compose config, container health, cookies/CORS/Sanctum, migrations, registration/payment flags, and media headers, so that I can validate the stack on the server next week.
7. As a maintainer, I want the stubbed-payments flag to be inert in production, so that a misconfigured environment cannot grant self-service memberships/subscriptions.

## Implementation Decisions

### Production runtime environment contract

`docker-compose.prod.yaml` passes an explicit environment mapping to `php-fpm`. Compose interpolates values from the server's root `.env` (project directory) with the defaults below; `.env` remains excluded from the image by `.dockerignore` and the Dockerfile must not copy it.

| Key | Production default | Required | Notes |
|---|---|---|---|
| `APP_NAME` | `Olgur` | no | Used in cookie name/log prefix |
| `APP_ENV` | `production` | no | Entrypoint rejects non-production |
| `APP_DEBUG` | `false` | no | Entrypoint rejects `true` |
| `APP_KEY` | — | **yes** | Compose `${APP_KEY:?}` and entrypoint check |
| `APP_URL` | `https://api.olgur.de` | no | Default safe production API URL |
| `FRONTEND_URL` | `https://olgur.de` | no | CORS allowed origin |
| `SANCTUM_STATEFUL_DOMAINS` | `olgur.de` | no | Matches SPA host |
| `SESSION_DRIVER` | `database` | no | |
| `SESSION_COOKIE` | `olgur-session` | no | Stable production cookie name |
| `SESSION_DOMAIN` | `.olgur.de` | no | Shared parent domain |
| `SESSION_SECURE_COOKIE` | `true` | no | Entrypoint rejects `false` in production |
| `SESSION_SAME_SITE` | `lax` | no | Safe same-site default; reject `none` unless explicitly secured |
| `REGISTRATION_ENABLED` | `false` | no | Entrypoint rejects `true` in production |
| `PAYMENTS_STUBBED` | `false` | no | Entrypoint rejects `true` in production; code guard in ticket 02 |
| `DB_CONNECTION` | `mariadb` | no | |
| `DB_HOST` | `db` | no | Compose service name |
| `DB_PORT` | `3306` | no | |
| `DB_DATABASE` | `olgur` | no | Also feeds the `db` service |
| `DB_USERNAME` | `olgur` | no | Also feeds the `db` service |
| `DB_PASSWORD` | — | **yes** | Compose `${DB_PASSWORD:?}` and entrypoint check |
| `DB_ROOT_PASSWORD` | — | **yes for db service** | Used only by the MariaDB container |
| `CACHE_STORE` | `database` | no | |
| `QUEUE_CONNECTION` | `database` | no | |
| `FILESYSTEM_DISK` | `local` | no | Local media storage |
| `LOG_CHANNEL` | `stack` | no | |
| `LOG_LEVEL` | `info` | no | |
| `MAIL_MAILER` | `log` | no | Override in root `.env` for real mail |
| `MAIL_HOST` / `MAIL_PORT` / `MAIL_USERNAME` / `MAIL_PASSWORD` / `MAIL_FROM_ADDRESS` | Laravel/local-appropriate defaults | no | Passed through when set in root `.env` |
| `TRUSTED_PROXIES` | empty (`""`) | no | Forwarded from root `.env`; never default to `*`. Code/config enforcement is ticket `release-security-hardening/04`; concrete Traefik IP/CIDR supplied later. |

The `db` service references the same `DB_*` values (`MYSQL_DATABASE: ${DB_DATABASE:-olgur}`, `MYSQL_USER: ${DB_USERNAME:-olgur}`, `MYSQL_PASSWORD: ${DB_PASSWORD:?...}`, `MYSQL_ROOT_PASSWORD: ${DB_ROOT_PASSWORD:?...}`). Root `.env.example` documents this contract (and `backend/.env.example` may document the new trusted-proxy/session keys for local development).

The production `frontend` build args remain explicit: `VITE_API_BASE_URL` (default `https://api.olgur.de/api`), `VITE_COOKIE_URL` (default `https://api.olgur.de/sanctum/csrf-cookie`), `VITE_REGISTRATION_ENABLED` (default `false`), and `VITE_APP_DEBUG` (default `false`). Cross-reference: frontend API-base/cookie validation ticket `release-security-hardening/14` and registration env fix `release-security-hardening/02`.

### Production entrypoint

`docker/production/php-fpm/entrypoint.sh` (POSIX `sh`, `set -e`):

1. Fix storage/bootstrap-cache permissions as today.
2. Validate required secrets: `APP_KEY`, `DB_CONNECTION`, `DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `APP_URL`, `FRONTEND_URL`, `SANCTUM_STATEFUL_DOMAINS`, `SESSION_DOMAIN` must be non-empty; print a clear missing-variable error and exit non-zero.
3. Validate production safety: `APP_ENV=production`, `APP_DEBUG=false`, `REGISTRATION_ENABLED=false`, `PAYMENTS_STUBBED=false`, `SESSION_SECURE_COOKIE=true`; reject invalid values at startup.
4. Run `php artisan config:cache`, `php artisan route:cache`, `php artisan view:cache`.
5. Run `php artisan migrate --force` (idempotent on restart; failures abort startup).
6. `exec "$@"` as today.

No secrets are required in the image; only `.env.example` stays in the build context and `.dockerignore` continues excluding `.env*`.

### Stubbed payments guard

`App\Support\StubbedPayments::enabled()` returns `false` whenever the application environment is `production`, regardless of `config('payments.stubbed')`. The config comment documents that the flag is non-production only. Deploy defaults and entrypoint validation provide defense in depth.

### Verification and owner server test

A deployment runbook in `docs/reference/deployment.md` (linked from `docs/reference/backend.md`) documents the env contract, entrypoint behavior, and an exact server verification checklist. Actual server deployment/secret provisioning is performed by the owner next week; agents do not require or request production secrets.

## Testing Decisions

- Shell: `sh -n docker/production/php-fpm/entrypoint.sh`.
- Rendered config: `docker compose -f docker-compose.prod.yaml config` must render the explicit env mapping and safe defaults from a temporary/root `.env`; verify `php-fpm` does not receive only `APP_KEY` and that no `.env` is copied into the image.
- PHP: add a `StubbedPayments` test that enables `payments.stubbed` under the production environment and asserts `enabled()` is false and self-join/self-subscribe policies deny; run `docker exec olgur-workspace-1 composer test`.
- Manual server verification checklist (owner, next week) covers `/up`, `php artisan about`, `migrate:status`, `config:show` for `database`/`session`/`sanctum`/`cors`, CSRF/login `Set-Cookie` attributes, CORS preflight, registration 404, payments self-join 403, and media responses with `X-Content-Type-Options: nosniff`.

## Out of Scope

- Provisioning the actual server, DNS/TLS certificates, Traefik routing, backups, monitoring, or production secrets.
- Choosing the concrete `TRUSTED_PROXIES` Traefik IP/CIDR value (owner supplies later; code/config contract lives in `release-security-hardening/04`).
- Real payment-provider integration; production keeps stubbed payments disabled.
- Application feature changes beyond production config guards.

## Further Notes

- Production Compose currently only passes `APP_KEY` plus Xdebug variables; this spec replaces that implicit contract with the table above.
- `TRUSTED_PROXIES` is included in the production env contract here, but the trusted-proxy middleware/config implementation is owned by `.scratch/release-security-hardening/issues/04-trusted-proxies.md`.
- Owner will test the rendered stack on the server next week.
