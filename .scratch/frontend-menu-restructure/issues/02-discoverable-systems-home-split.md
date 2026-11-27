# 02: Discoverable systems + Home split

**What to build:** An authenticated discovery endpoint returns systems whose core has a released version, with a per-system release summary (released module count and which modules are released). Home shows My Systems (systems you hold a membership in) and Other Systems (discoverable systems you are not a member of) as visually separate sections, excluding systems whose core is unreleased. The existing app-wide options and "+ New System" entry stay on Home.

**Blocked by:** 01 (core module invariant).

**Status:** resolved

- [x] The discoverable endpoint requires auth and returns only systems whose core has a released version, with a release summary.
- [x] Home renders member systems and non-member discoverable systems in separate, clearly labelled sections.
- [x] A system with released expansions but an unreleased core never appears in "Other Systems".
- [x] Existing options and "+ New System" remain available on Home.
- [x] Tests cover endpoint filtering (core-released gate) and the Home split.

## Comments

Implemented in `8ef4423` on `tickets/frontend-menu-restructure`. Adds `GET /api/systems/discoverable`, the redacted discoverable resource with release summary, and the Home My Systems / Other Systems split.
