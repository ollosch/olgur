# 02: ASOP converter, taxonomy, intro, and pre-game

**What to build:** A converter/validator in the ignored ASL data folder plus an intermediate ASOP JSON containing the complete legacy topic taxonomy and the authoritative intro and pre-game content in the new Sequence of Play format. The data is not yet switched into the live app.

**Blocked by:** 01 (generic SOP format and viewer content).

**Status:** ready-for-agent

- [ ] The converter reads the legacy ASOP settings/HTML for topic groups, labels, refs, AND/OR intent, and original tag assignments.
- [ ] The topic taxonomy is preserved exactly: all legacy groups and topics, including groups with no subtopics as leaf topics.
- [ ] Nested legacy spans become AND groups; combined legacy special classes become OR groups.
- [ ] The authoritative PDF supplies the text for the title, any intro/notes, and the full pre-game sequence.
- [ ] Every brace group in the converted intro/pre-game content is a structured nested list with per-item conditions and rule references.
- [ ] Shared terms with multiple independently conditioned rule references are represented without duplicating the term.
- [ ] DYO-only pre-game items remain indented and are conditioned by the Design-your-own topic.
- [ ] Rule citations become canonical rule links validated against the ASL rules data.
- [ ] New or changed PDF passages are marked with TODO in their conditions instead of being assigned guessed tags.
- [ ] The validator checks intro/pre-game PDF coverage, topic existence, rule-link resolution, brace-list structure, leftover placeholder text, and TODO reporting.
- [ ] The intermediate JSON is valid new-format content; phase content may remain scaffolded for later tickets.
- [ ] The converter is repeatable and its validation output identifies every unresolved TODO.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
- This is the first of three ASOP data slices; phases 1–4 and 5–8 follow.
