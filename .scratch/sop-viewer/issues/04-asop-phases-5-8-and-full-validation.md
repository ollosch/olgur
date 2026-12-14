# 04: ASOP phases 5–8 and full validation

**What to build:** The Advancing Fire, Rout, Advance, and Close Combat phases converted from the authoritative ASOP PDF, completing the full ASOP JSON and passing the whole-document validation for correctness and completeness.

**Blocked by:** 03 (ASOP phases 1–4).

**Status:** ready-for-agent

- [ ] Advancing Fire, Rout, Advance, and Close Combat appear in full with the authoritative PDF wording, one original sentence per line.
- [ ] Phase, part, and step structure is preserved, including each step reference and actor badge.
- [ ] All conditional text uses the converted legacy tags where valid and TODO where PDF wording or structure is new/changed.
- [ ] Brace groups in these phases are structured nested lists with per-item conditions and rule references.
- [ ] Shared terms with multiple independently governed rule references preserve one term and separate references.
- [ ] Rule citations resolve against the ASL rules data.
- [ ] The complete ASOP JSON contains the title, intro/notes, pre-game, and all eight phases with no missing PDF sentences.
- [ ] Whole-document validation passes: PDF coverage, topic existence, rule-link resolution, brace-list structure, no stale placeholder text, and a complete TODO report.
- [ ] Every remaining TODO is listed for manual review; unresolved tags are never silently guessed.
- [ ] The complete JSON is importable new-format SOP content without switching the live app yet.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
- Final ASOP data slice; the next ticket cuts the live app over to this data.
