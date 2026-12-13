# 03: One source truth

**What to build:** The reader has one answer to “which source is displayed”. Edit, delete, proofread, and amend controls appear only when the displayed source is the one on screen.

**Why:** A writable intent flag gates eight authoring controls while every loader follows an availability-aware projection, so the two can disagree when the selected source is unavailable.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The writable source flag is private and no longer exported.
- [ ] The test-only setter is removed; tests choose a source through the saved device choice or the switch transaction.
- [ ] Every gate and loader reads the same displayed-source projection.
- [ ] Duplicate source predicates collapse to that one read.
- [ ] An unavailable Draft source is still not selectable, and a saved Draft stays readable read-only.
- [ ] The source-switch transaction tests pass unchanged.
- [ ] The result reports the corrected behaviour: authoring controls can no longer disagree with the rendered source.
- [ ] The frontend reference describes one source projection, not a flag plus a projection.
