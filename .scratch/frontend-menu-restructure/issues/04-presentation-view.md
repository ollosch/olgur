# 04: Presentation view

**What to build:** A redacted, read-only presentation read path for any authenticated user, returning only system presentation fields and its modules with release status. Add the Presentation View surface that renders it, route Other System cards from Home to it, and keep it reachable for members so shared links resolve. No permissions map, drafts, or module content are exposed, and there are no editing affordances.

**Blocked by:** 02 (discoverable systems + Home split).

**Status:** ready-for-agent

- [ ] A non-member can load a system's presentation without gaining content access.
- [ ] The presentation lists modules with release status and leaks no permissions or content.
- [ ] Other System cards route to the Presentation View.
- [ ] Members can still reach the Presentation View.
- [ ] The surface offers no editing affordances.
- [ ] Tests cover non-member access, redaction, and routing.
