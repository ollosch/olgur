# 05: Membership proofreading transparency and flag management

**What to build:** Make proofreading capability understandable in member management: show the proofreader flag toggle for non-admin members including Editors, show System admins as automatic proofreaders, and keep explicit stored flags stable across role changes.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Membership management shows the proofreader toggle for non-admin members, including Editors, so they can be granted the flag to proofread other subscribed Modules without edit rights.
- [ ] System admins are shown as automatic proofreaders rather than receiving an editable proofreader flag control.
- [ ] Granting/revoking the stored `membership.proofreader` flag continues through the membership API and member manager; role changes do not auto-set or auto-clear a stored flag.
- [ ] Verify behavior for explicit flag retention after editor demotion, implicit editor proofreading of own Module, and denial on other Modules without the flag.
- [ ] Add backend membership/policy tests and frontend member-management store/component tests; update reference docs.

## Comments
