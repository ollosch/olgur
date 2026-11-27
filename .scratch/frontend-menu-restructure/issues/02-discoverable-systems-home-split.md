# 02: Discoverable systems + Home split

**What to build:** An authenticated discovery endpoint returns systems whose core has a released version, with a per-system release summary (released module count and which modules are released). Home shows My Systems (systems you hold a membership in) and Other Systems (discoverable systems you are not a member of) as visually separate sections, excluding systems whose core is unreleased. The existing app-wide options and "+ New System" entry stay on Home.

**Blocked by:** 01 (core module invariant).

**Status:** ready-for-agent

- [ ] The discoverable endpoint requires auth and returns only systems whose core has a released version, with a release summary.
- [ ] Home renders member systems and non-member discoverable systems in separate, clearly labelled sections.
- [ ] A system with released expansions but an unreleased core never appears in "Other Systems".
- [ ] Existing options and "+ New System" remain available on Home.
- [ ] Tests cover endpoint filtering (core-released gate) and the Home split.
