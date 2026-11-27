# 07: Subscribe / Unsubscribe end-to-end

**What to build:** Flag-gated self-service subscribe and unsubscribe, reusing the existing entitlement actions so core auto-subscription and selection pruning hold. Wire both into the Module Detail view with a simulated payment. A non-member is routed through Join before subscribing, and entitlement changes are reflected immediately across access, module lists, and active composition. Core remains non-revocable.

**Blocked by:** 05 (Join end-to-end), 06 (Module Detail view).

**Status:** ready-for-agent

- [ ] With the flag off, self-service subscribe/unsubscribe are refused and admin-only behaviour is unchanged.
- [ ] Subscribe grants the module and auto-subscribes core; it is idempotent.
- [ ] Unsubscribe removes a non-core subscription and prunes the selected module; core cannot be unsubscribed.
- [ ] A non-member is routed through Join before subscribing.
- [ ] The frontend simulates payment, then reflects the new entitlement state immediately.
- [ ] Tests cover flag on/off, idempotency, core rules, selection pruning, and non-member routing.
