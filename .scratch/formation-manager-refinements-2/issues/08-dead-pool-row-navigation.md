# 08: Dead Pool row click navigation

**What to build:** Clicking a Dead Pool entry opens its Formation detail while preserving the `+1` restore action.

**Blocked by:** 05 — Detail layout, artillery row, unit rows, and Support-list exclusion

**Status:** ready-for-agent

- [ ] Ensure derived Dead Pool entries carry the assigned formation id for dead in-play assigned independent units (intrinsic entries already do); unassigned independents have no formation id.
- [ ] Clicking/keyboard-activating a Dead Pool row with a formation id selects that formation and opens its detail view (same selection behavior as a formation tile); no scrolling/focusing of the dead unit and no auto-edit mode.
- [ ] `+1` restore button stops propagation and only restores one step; disabled behavior unchanged.
- [ ] Dead rows without a formation id are not clickable/navigable but remain restorable; accessible semantics/cursor reflect clickability.

## Testing

- Pure state tests for derived Dead Pool formation id on assigned/unassigned independents; surface tests for row click opens detail, `+1` isolated, unassigned row non-clickable, keyboard access, no edit/scroll side effects.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Changing Dead Pool derivation scope/restore rules; focusing dead units or auto-entering edit mode.
