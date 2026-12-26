# 09: Add formations dialog multi-add

**What to build:** Keep the Add Formations dialog open after adding a formation so multiple formations can be added in one session.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Clicking an available formation adds it without closing the dialog; the added formation disappears from the available list immediately and the side's `+ N` availability count updates live.
- [ ] Newly added formations are not auto-selected.
- [ ] When no formations remain, show the existing empty message inside the still-open dialog.
- [ ] Dialog dismisses via its close button, Escape, or backdrop click as before.

## Testing

- Surface tests for adding two or more formations in one dialog opening, live updated list/count, empty state, no auto-selection, and closing via close/Escape/backdrop.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Changing formation selection/add ordering behavior beyond keeping the dialog open; adding other bulk actions.
