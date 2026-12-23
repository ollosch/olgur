# 08: Share import provisioning and release-note grouping

**What to build:** Imported Systems reuse the same user-provisioning and core-subscription path as non-import operations, and pending semantic-group keys are computed by one shared helper used by both import publishing and release-note coverage validation.

**Blocked by:** 07 — Thin `import:game` command into callable import modules

**Status:** ready-for-agent

- [ ] Import provisioning uses the shared provisioning action for system-admin status, memberships, and module/core subscriptions.
- [ ] Non-import provisioning paths use the same action and preserve their existing behavior.
- [ ] One helper computes pending semantic-group keys and is used by both import version publishing and release-note coverage validation.
- [ ] Existing import and manual publish tests continue to pass, with added tests proving provisioning and release-note grouping parity.
- [ ] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.
