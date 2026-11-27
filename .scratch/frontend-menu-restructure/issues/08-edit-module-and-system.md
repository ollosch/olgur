# 08: Edit Module and Edit System views

**What to build:** Dedicated edit surfaces for module and system metadata: name, description, and image, saved with server-driven validation. Activate `cover_image` for both module and system config. Module edits are available to system admins and that module's editors; system edits are admin-only and preserve unrelated config values.

**Blocked by:** 03 (System Detail view).

**Status:** resolved

- [x] Edit Module saves name, description, and image for system admins and that module's editors only.
- [x] Edit System saves name, description, and image for system admins only, preserving unrelated config keys.
- [x] Module image input is validated as a URL; invalid image URLs surface clear validation errors.
- [x] Gears in System Detail navigate to these edit views.
- [x] Tests cover authorization, validation, and config preservation.

## Comments

Implemented in `280928a` on `tickets/frontend-menu-restructure`. Adds the Edit Module and Edit System views, `config.cover_image` URL validation for modules, permission-map gating, and full-config preservation for system edits.
