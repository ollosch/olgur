# 04: Limit trusted proxies to explicit environment configuration

**What to build:** Replace wildcard proxy trust with a configurable `TRUSTED_PROXIES` list (no wildcard default) so forwarded headers are honored only from known proxy addresses/CIDRs.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Add `trusted_proxies` configuration in `backend/config/app.php` (or a dedicated config file) parsed from `TRUSTED_PROXIES` as a comma-separated list of trimmed IP/CIDR values; empty string means trust no proxies. Reject/ignore `*` so an accidental wildcard cannot enable trust-all (e.g. filter it out or fail clearly on boot/tests).
- [ ] In `backend/bootstrap/app.php`, replace `$middleware->trustProxies(at: '*', headers: ...)` with the configured list (`config('app.trusted_proxies')` or dedicated config), keeping `HEADER_X_FORWARDED_FOR|HOST|PORT|PROTO|PREFIX`; when the list is empty trust no proxy. Do not use `'*'` anywhere in code or `.env.example`.
- [ ] Add `TRUSTED_PROXIES=` (empty) to `backend/.env.example` and document in `docs/reference/backend.md` (and cross-reference the deployment env contract in `.scratch/deployment-readiness/spec.md`); production Compose forwards the value from root `.env`; concrete Traefik IP/CIDR is supplied later by the owner.
- [ ] Add tests (e.g. `backend/tests/Feature/TrustedProxyTest.php` and/or `AuthenticationTest.php`) proving: with `TRUSTED_PROXIES` empty, spoofed `X-Forwarded-For` from any peer does not change the login throttle key/client IP and spoofing cannot bypass the login attempt limit; with a configured trusted proxy/CIDR matching `REMOTE_ADDR`, forwarded IP/proto/host are honored; with a non-matching `REMOTE_ADDR`, forwarded headers are ignored; URL/scheme generation follows only trusted forwarded proto/host.
- [ ] Run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.
