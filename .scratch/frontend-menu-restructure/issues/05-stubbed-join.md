# 05: Join end-to-end (stubbed payment)

**What to build:** Flag-gated self-service join that simulates a successful payment in the Presentation View and writes a real membership, auto-subscribing the joiner to the core module so they can start reading immediately. With the flag off, the existing admin-only behaviour is unchanged. Joining is idempotent.

**Blocked by:** 04 (Presentation view).

**Status:** ready-for-agent

- [ ] With the flag off, self-join is refused and admin-only membership behaviour is unchanged.
- [ ] Join creates the membership and auto-subscribes the user to the core module.
- [ ] Join is idempotent.
- [ ] The frontend shows a simulated payment confirmation, then reflects the membership and core subscription.
- [ ] Tests cover flag on/off, idempotency, and core auto-subscription.
