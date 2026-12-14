# 03: ASOP phases 1–4

**What to build:** The Rally, Prep Fire, Movement, and Defensive Fire phases converted from the authoritative ASOP PDF into the new Sequence of Play format, with all topic conditions, nested lists, shared-term references, actors, markers, and rule links attached.

**Blocked by:** 02 (ASOP converter, taxonomy, intro, and pre-game).

**Status:** resolved

- [x] Rally, Prep Fire, Movement, and Defensive Fire appear in full with the authoritative PDF wording, one original sentence per line.
- [x] Phase, part, and step structure is preserved, including the START/DURING/END parts and each step reference and actor badge.
- [x] The sniper marker on applicable phase headers and the sniper footnote content are represented as tagged content rather than viewer booleans.
- [x] All conditional text uses the converted legacy tags where valid and TODO where PDF wording or structure is new/changed.
- [x] Brace groups in these phases are structured nested lists with visibly filtered items.
- [x] Shared terms with multiple independently conditioned rule references preserve one term and separate references.
- [x] Rule citations resolve against the ASL rules data.
- [x] The validator confirms PDF coverage for these four phases, topic existence, rule-link resolution, nested-list structure, no stale placeholder text, and reports remaining TODOs.
- [x] The generated JSON remains importable new-format content without switching the live app yet.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
- Second of three ASOP data slices.

- Resolved. Extended ignored converter `backend/data/asl/asop_converter.py` and regenerated `backend/data/asl/asl_asop_v2.json`. Phases 1–4 are now complete; phases 5–8 remain pending for ticket 04.
- Structure: Rally 3 parts/10 steps, Prep Fire 3/9, Movement 5/20, Defensive Fire 3/8 — 14 parts, 47 steps, 151 phase lines. Markers on phases 2–4 are `{text:"†", tags:"snipers"}`; Rally has none. Movement has its 2-line phase description (supported by `feat(sop): render phase descriptions`, commit `1f92236`).
- Data checks: 480 text rule links + 46 shared-term refs resolve; 18 nested brace lists; 0 raw braces; 16 shared-term nodes; PDF sentence coverage matches 1:1 per phase; intro/pre-game unchanged. Two glued compounds restored (`Non-Aground`, `MOL-Projector(s)`); `E1.95/1.953` now links `E.1.9.5`/`E.1.9.5.3`; four lost-hyphen PDF citations normalized to legacy ranges (`E.1.9.3-E.1.9.3.2`, `E.7.5.1-E.7.5.1.2`, `G.12.4-G.12.4.5`, `G.17.4-G.17.4.2`).
- Size: compact output with common-condition hoisting and adjacent-text merging reduced the file to 85,663 bytes / 992 nodes / 729 condition tags (from 537 KB pretty / 148.6 KB compact, 1629 nodes, 1533 tags). Equivalence check proved visible text identical for 214 lines across 105 hidden-topic sets plus TODO-hidden.
- New phase TODO markers (3): Rally 1.12A `Rain/Falling-Snow` wording, Movement 3.43A `⅝"`/`½"` (legacy placeholders), Movement 3.53B `½" SMOKE (A24.11` (malformed legacy entity). Pre-game's 5 TODOs stand; 8 total.
- 25 citations stay plain text because chapters F and O/P/R are absent from `asl_rules.json`, plus `G12.211-.212` whose endpoint `G.12.2.1.2` is absent.
- Verified the real converted file renders through `SequenceOfPlay` (pre-game, all four phases, description, popup lists, search, all four normalized range links).
- Commit for tracked code: `1f92236 feat(sop): render phase descriptions` (plus `25b3a53` whitespace fix from ticket 02). Data/converter live only in git-ignored `backend/data/asl/`.
