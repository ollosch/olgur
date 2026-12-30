# 07: Add number-row quickslot bindings in membership preferences

**What to build:** Persist per-System `0`–`9` quickslot bindings to a Tool or Table in membership config and dispatch them from the keyboard.

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] Backend: extend `UpdateMembershipConfigRequest` validation and `MembershipConfig` normalization/round-trip for `config.quickslots` (digit keys `0`–`9`, max 10, entries `{ type: 'tool' | 'table', target: string }` with bounded target string). Update `docs/reference/backend.md` Membership Config and add feature tests for validation/round-trip/merge behavior.
- [ ] Frontend: add typed membership-config quickslot support through the existing membership config PATCH seam (signed-in sync) and update membership store tests; document that entries are per System.
- [ ] Add quickslot dispatch in the global shortcut handler for unblocked `0`–`9`: resolve tool id or table slug against active system resources; open the tool surface or specific table, toggling closed if that same resource is already open; missing/unavailable bindings are no-ops.
- [ ] Add frontend tests for tool binding open/toggle, table binding by slug to active table, unavailable/no-binding no-op, input/modal suppression, and membership config persistence.
- [ ] Keep assignment UI and shortcut help/info modal out of scope; update docs where shortcuts/membership config are described.
- [ ] Run `docker exec olgur-workspace-1 composer lint`, `docker exec olgur-workspace-1 composer test`, and frontend type-check/lint/Vitest.
