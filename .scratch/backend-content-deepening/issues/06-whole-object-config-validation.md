# 06: Whole-object System and Module config validation

**What to build:** System and Module configuration writes validate the whole typed config object, enforce immutable fields in the write contract, and remove the controller pattern of copying raw config and restoring immutable keys by hand.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] System and Module config creation and update validate the complete typed config object rather than a subset of keys.
- [ ] Immutable System fields are enforced by the validation/write contract and cannot be changed through update requests.
- [ ] Controllers persist the validated config payload and do not copy raw input or manually restore immutable fields.
- [ ] Invalid partial or malformed config payloads are rejected and existing valid config behavior is preserved.
- [ ] Tests cover whole-object validation, immutable-key rejection/preservation, and controller behavior for System and Module config.
- [ ] Reference documentation describing config write semantics is updated if behavior or validation visibility changes.
- [ ] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.
