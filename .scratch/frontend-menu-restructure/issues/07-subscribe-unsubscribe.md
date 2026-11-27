# 07: Subscribe / Unsubscribe end-to-end

**What to build:** Flag-gated self-service subscribe and unsubscribe, reusing the existing entitlement actions so core auto-subscription and selection pruning hold. Wire both into the Module Detail view with a simulated payment. A non-member is routed through Join before subscribing, and entitlement changes are reflected immediately across access, module lists, and active composition. Core remains non-revocable.

**Blocked by:** 05 (Join end-to-end), 06 (Module Detail view).

**Status:** resolved

- [x] With the flag off, self-service subscribe/unsubscribe are refused and admin-only behaviour is unchanged.
- [x] Subscribe grants the module and auto-subscribes core; it is idempotent.
- [x] Unsubscribe removes a non-core subscription and prunes the selected module; core cannot be unsubscribed.
- [x] A non-member is routed through Join before subscribing.
- [x] The frontend simulates payment, then reflects the new entitlement state immediately.
- [x] Tests cover flag on/off, idempotency, core rules, selection pruning, and non-member routing.

## Comments

Implemented in `40b2aa1` on `tickets/frontend-menu-restructure`. Adds flag-gated self-subscribe/unsubscribe reusing the entitlement actions, core protection and selection pruning, Module Detail simulated-payment actions, immediate entitlement refresh, and join-first routing.
