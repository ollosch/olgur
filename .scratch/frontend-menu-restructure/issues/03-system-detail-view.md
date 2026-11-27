# 03: System Detail view

**What to build:** A member-facing system detail view with "My Modules" and "Other Modules" sections read from the member's subscriptions, active modules highlighted with a distinct border that matches the reader's composed active set, and permission-gated gears: a screen-level gear for system admins and a per-card gear on modules the viewer can edit. Clicking a My System card on Home opens the reader; its gear opens this System Detail view. Clicking a module card opens the Module Detail view.

**Blocked by:** 01 (core module invariant).

**Status:** resolved

- [x] My Modules and Other Modules sections render from the viewer's subscriptions.
- [x] Active modules are visually highlighted consistently with the reader's composition.
- [x] The system gear appears only with `system.manage`; module gears only with `module.update`.
- [x] My System cards: clicking the card opens the reader, the gear opens System Detail.
- [x] Module cards open the Module Detail view.
- [x] Gears target the edit views (stubs are acceptable until ticket 08 lands).
- [x] Tests cover section rendering, active highlighting, permission-gated gears, and navigation.

## Comments

Implemented in `e2e9516` on `tickets/frontend-menu-restructure`. Adds `/systems/:systemId/details`, subscription-derived My/Other Modules, active highlighting from the reader composition, permission-map gating, and card/gear navigation.
