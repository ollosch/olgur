# 07: Add number-row quickslot bindings in membership preferences

**What to build:** Persist per-System `0`–`9` quickslot bindings to a Tool or Table in membership config and dispatch them from the keyboard.

**Blocked by:** 06

**Status:** resolved

- [x] Backend: extend `UpdateMembershipConfigRequest` validation and `MembershipConfig` normalization/round-trip for `config.quickslots` (digit keys `0`–`9`, max 10, entries `{ type: 'tool' | 'table', target: string }` with bounded target string). Update `docs/reference/backend.md` Membership Config and add feature tests for validation/round-trip/merge behavior.
- [x] Frontend: add typed membership-config quickslot support through the existing membership config PATCH seam (signed-in sync) and update membership store tests; document that entries are per System.
- [x] Add quickslot dispatch in the global shortcut handler for unblocked `0`–`9`: resolve tool id or table slug against active system resources; open the tool surface or specific table, toggling closed if that same resource is already open; missing/unavailable bindings are no-ops.
- [x] Add frontend tests for tool binding open/toggle, table binding by slug to active table, unavailable/no-binding no-op, input/modal suppression, and membership config persistence.
- [x] Keep assignment UI and shortcut help/info modal out of scope; update docs where shortcuts/membership config are described.
- [x] Run `docker exec olgur-workspace-1 composer lint`, `docker exec olgur-workspace-1 composer test`, and frontend type-check/lint/Vitest.

## Comments

Resolved: backend `MembershipConfig`/`UpdateMembershipConfigRequest`/`MembershipResource` validate, normalize, and JSON-object round-trip `config.quickslots` (digit keys 0-9, max 10, `{type: 'tool'|'table', target}` with target 1-255 chars) with feature tests and docs. Frontend adds typed quickslot config + membership store `quickslots`/`updateQuickslots` via existing PATCH seam; global shortcuts dispatch unblocked `0`-`9` to active tool surfaces (open/toggle) or active Table slug (open/close when same table), no-op missing/unavailable, suppressed in inputs/modifiers/modals/overlay. Tests/docs updated. Backend `composer lint` + `composer test` passed; frontend type-check, lint, Vitest (135 files, 1922 tests) passed.
