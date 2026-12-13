# 14: Root TOC projection

**What to build:** The TOC row is written once, and the root Rules come from one projection. The accessor functions drilled through three components disappear.

**Why:** The row markup exists in three places, and the left panel and header are told to build root Rules even though the tree projection already computes them.

**Blocked by:** 03: One source truth.

**Status:** needs-triage

- [ ] One projection supplies each Module's root Rules from the existing tree.
- [ ] One row component renders both the flat global-number TOC and the grouped TOC.
- [ ] The three-hop prop chain for root Rules is gone.
- [ ] The unused depth prop on Rule detail children is removed.
- [ ] TOC tests assert the rendered rows for both system shapes.
- [ ] TOC layout and ordering are unchanged.
