# 13: Router access decision

**What to build:** Whether a route is allowed, needs login, or should fall back to the cached-systems page is one pure decision. The router applies it instead of being the place where the whitelist is written twice.

**Why:** The offline and signed-out branches compute the same whitelist separately, and understanding the policy requires reading the guard alongside three modules.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] One pure decision takes the target route and an access snapshot and returns allow, login with redirect, or home.
- [x] The offline and signed-out branches no longer duplicate the whitelist.
- [x] Behaviour is unchanged for the offline whitelist, guest routes, authenticated routes, redirect query, and the initialization gate.
- [x] Guard tests drive the decision directly; integration tests keep the navigation outcomes.
- [x] No new store or global state is introduced.

## Comments

- Behaviour delivered: `router/accessDecision.ts` now owns the pure `decideAccess(target, snapshot)` decision returning allow, login-with-redirect, or home. The navigation guard only waits for auth initialization and translates the outcome (`allow` → proceed, `login` → login route with the redirect query, `home` → home route), so the offline whitelist and the signed-out whitelist have one definition.
- `accessDecision.spec.ts` drives the decision directly across the offline, guest, authenticated, cached-system, redirect, and home branches; the existing router integration specs keep the navigation outcomes.
- The guard passes `systemId` only when `to.params.systemId` is a string, otherwise `null`; array-valued or missing route params are normalized before they reach the decision.
- Checks: `bunx vitest --run` (935 passed), `bun run type-check`, `bun run lint`.
- Commit: `da719e3` (`refactor: extract pure router access decision`).
