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
