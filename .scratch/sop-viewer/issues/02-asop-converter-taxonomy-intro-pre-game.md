# 02: ASOP converter, taxonomy, intro, and pre-game

**What to build:** A converter/validator in the ignored ASL data folder plus an intermediate ASOP JSON containing the complete legacy topic taxonomy and the authoritative intro and pre-game content in the new Sequence of Play format. The data is not yet switched into the live app.

**Blocked by:** 01 (generic SOP format and viewer content).

**Status:** resolved

- [x] The converter reads the legacy ASOP settings/HTML for topic groups, labels, refs, AND/OR intent, and original tag assignments.
- [x] The topic taxonomy is preserved exactly: all legacy groups and topics, including groups with no subtopics as leaf topics.
- [x] Nested legacy spans become AND groups; combined legacy special classes become OR groups.
- [x] The authoritative PDF supplies the text for the title, any intro/notes, and the full pre-game sequence.
- [x] Every brace group in the converted intro/pre-game content is a structured nested list with per-item conditions and rule references.
- [x] Shared terms with multiple independently conditioned rule references are represented without duplicating the term.
- [x] DYO-only pre-game items remain indented and are conditioned by the Design-your-own topic.
- [x] Rule citations become canonical rule links validated against the ASL rules data.
- [x] New or changed PDF passages are marked with TODO in their conditions instead of being assigned guessed tags.
- [x] The validator checks intro/pre-game PDF coverage, topic existence, rule-link resolution, brace-list structure, leftover placeholder text, and TODO reporting.
- [x] The intermediate JSON is valid new-format content; phase content may remain scaffolded for later tickets.
- [x] The converter is repeatable and its validation output identifies every unresolved TODO.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
- This is the first of three ASOP data slices; phases 1–4 and 5–8 follow.

- Resolved. Converter/validator: `backend/data/asl/asop_converter.py`; output: `backend/data/asl/asl_asop_v2.json` (both git-ignored). Existing `asl_asop.json` untouched; `phases` remains empty for tickets 03–04.
- Validation: taxonomy 10 groups / 101 subtopics with counts 0/19/16/11/16/16/5/13/0/5; 7 intro + 4 description sentences; 52 pre-game items (34 base, 18 DYO); 3 nested brace lists; 137 validated rule links (124 distinct, 14 ranges); 2 shared-term nodes; 0 failures for taxonomy, PDF coverage, topic conditions, rule links, brace/structure, stale placeholders, shared terms, or contract shape. Reruns are byte-identical.
- Group A label follows the legacy settings wording (`Infantry & basic game rules`); the previous JSON used title case. Settings is authoritative.
- 18 citations remain plain text because chapters F and O/P/R are absent from `asl_rules.json` (`F11.*`, `F.7-.7C`, `O11.*`, `P8.*`, `P9.62164`, `R9.6216*`). Emitting links would produce disabled links; add them when those chapters exist.
- TODO review markers (5, unresolved by design):
  - `$.pre_game.description[2]` — new PDF sentence “Items pertinent only to a DYO scenario are indented.”
  - `$.pre_game.items[3]` — PDF adds “or” before `O11.618`.
  - `$.pre_game.items[20]` — new PDF clause “and the single hexgrain direction that will apply to all wings”.
  - `$.pre_game.items[27]` — PDF citation `F.7-.7C` replaces legacy `B28.45-.47` for Known mines.
  - `$.pre_game.items[48]` — PDF adds “and” before `RB SSR CG8`.
- Integration check against the real converted file exposed and fixed a ticket-01 defect (commit `25b3a53`): condition-tagged whitespace nodes were dropped, producing `B.10.2.1.1,C.13.3.1.1` and `C.1.8-…or`; visible tagged spaces now render while blank-only lines still disappear.
