# 07: Rule-link delegation seam

**What to build:** A clicked or hovered Rule link resolves through one path for the reader, the popup, and search. A missing registration can no longer silently drop navigation, and ranges resolve from the same source of truth.

**Why:** Search reimplements click delegation, four call sites read the Module context by hand, and one registration is optional, so popup clicks can no-op without an error.

**Blocked by:** 06: Rule-link render seam.

**Status:** needs-triage

- [ ] One interface maps an element to a resolved Rule target or range.
- [ ] Range endpoints resolve through the existing Rule-reference policy once.
- [ ] Search delegates clicks instead of re-deriving rule and range selection.
- [ ] There is one navigation registration path; the duplicate is removed.
- [ ] The registered-but-unused interaction member is removed.
- [ ] Reader, popup, and search agree on link states and range handling.
- [ ] Delegation and search tests pass through the shared interface.
