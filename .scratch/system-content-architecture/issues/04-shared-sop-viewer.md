# 04: Restore shared SOP viewer fidelity

**What to build:** Players use one fully featured Olgur core SOP viewer for ASOP and other Systems, with filtering supplied by content rather than ASL-specific code in the viewer.

**Blocked by:** None.

**Status:** needs-info

**Planning:** Implementation is paused pending explicit user authorization; the ASOP representation remains to be chosen from the real source material.

- [ ] The shared viewer displays nested SOP content, bolding and popup lists, both with topic filtering and for content without topics.
- [ ] ASOP topic filtering preserves ordered sentence fragments, nested tagged parts, and combined-topic behavior, matching representative legacy-JS cases.
- [ ] The ASOP representation and content are derived from the actual legacy behavior and checked against the supplied authoritative ASOP PDF; the imported ASOP is valid and usable.
- [ ] Automated tests use representative, portable fixtures and do not depend on workspace-only data being present in another checkout.
- [ ] The representation is chosen during implementation from the real ASOP examples; no legacy data migration is required.
