# 03: ASOP phases 1–4

**What to build:** The Rally, Prep Fire, Movement, and Defensive Fire phases converted from the authoritative ASOP PDF into the new Sequence of Play format, with all topic conditions, nested lists, shared-term references, actors, markers, and rule links attached.

**Blocked by:** 02 (ASOP converter, taxonomy, intro, and pre-game).

**Status:** ready-for-agent

- [ ] Rally, Prep Fire, Movement, and Defensive Fire appear in full with the authoritative PDF wording, one original sentence per line.
- [ ] Phase, part, and step structure is preserved, including the START/DURING/END parts and each step reference and actor badge.
- [ ] The sniper marker on applicable phase headers and the sniper footnote content are represented as tagged content rather than viewer booleans.
- [ ] All conditional text uses the converted legacy tags where valid and TODO where PDF wording or structure is new/changed.
- [ ] Brace groups in these phases are structured nested lists with visibly filtered items.
- [ ] Shared terms with multiple independently conditioned rule references preserve one term and separate references.
- [ ] Rule citations resolve against the ASL rules data.
- [ ] The validator confirms PDF coverage for these four phases, topic existence, rule-link resolution, nested-list structure, no stale placeholder text, and reports remaining TODOs.
- [ ] The generated JSON remains importable new-format content without switching the live app yet.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
- Second of three ASOP data slices.
