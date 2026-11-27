# 03: System Detail view

**What to build:** A member-facing system detail view with "My Modules" and "Other Modules" sections read from the member's subscriptions, active modules highlighted with a distinct border that matches the reader's composed active set, and permission-gated gears: a screen-level gear for system admins and a per-card gear on modules the viewer can edit. Clicking a My System card on Home opens the reader; its gear opens this System Detail view. Clicking a module card opens the Module Detail view.

**Blocked by:** 01 (core module invariant).

**Status:** ready-for-agent

- [ ] My Modules and Other Modules sections render from the viewer's subscriptions.
- [ ] Active modules are visually highlighted consistently with the reader's composition.
- [ ] The system gear appears only with `system.manage`; module gears only with `module.update`.
- [ ] My System cards: clicking the card opens the reader, the gear opens System Detail.
- [ ] Module cards open the Module Detail view.
- [ ] Gears target the edit views (stubs are acceptable until ticket 08 lands).
- [ ] Tests cover section rendering, active highlighting, permission-gated gears, and navigation.
