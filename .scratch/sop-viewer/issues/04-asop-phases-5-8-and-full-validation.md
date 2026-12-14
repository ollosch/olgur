# 04: ASOP phases 5–8 and full validation

**What to build:** The Advancing Fire, Rout, Advance, and Close Combat phases converted from the authoritative ASOP PDF, completing the full ASOP JSON and passing the whole-document validation for correctness and completeness.

**Blocked by:** 03 (ASOP phases 1–4).

**Status:** resolved

- [x] Advancing Fire, Rout, Advance, and Close Combat appear in full with the authoritative PDF wording, one original sentence per line.
- [x] Phase, part, and step structure is preserved, including each step reference and actor badge.
- [x] All conditional text uses the converted legacy tags where valid and TODO where PDF wording or structure is new/changed.
- [x] Brace groups in these phases are structured nested lists with per-item conditions and rule references.
- [x] Shared terms with multiple independently governed rule references preserve one term and separate references.
- [x] Rule citations resolve against the ASL rules data.
- [x] The complete ASOP JSON contains the title, intro/notes, pre-game, and all eight phases with no missing PDF sentences.
- [x] Whole-document validation passes: PDF coverage, topic existence, rule-link resolution, brace-list structure, no stale placeholder text, and a complete TODO report.
- [x] Every remaining TODO is listed for manual review; unresolved tags are never silently guessed.
- [x] The complete JSON is importable new-format SOP content without switching the live app yet.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
- Final ASOP data slice; the next ticket cuts the live app over to this data.

- Resolved. Extended ignored converter `backend/data/asl/asop_converter.py` and regenerated `backend/data/asl/asl_asop_v2.json` with all eight phases. No tracked app files changed; manifest/data are not switched over yet (ticket 05).
- Structure: 5 Advancing Fire 3/9, 6 Rout 3/4, 7 Advance 2/9, 8 Close Combat 4/17. Whole document: 8 phases / 26 parts / 86 steps / 221 phase lines (284 lines including intro and pre-game). Phase 8 duplicate end parts disambiguated as `end-location` and `end-ccph`; 8.22B curly-quote step parsed.
- Validation: taxonomy, PDF coverage, topics, rule links, braces, stale placeholders, shared terms, contract and reduction equivalence all report 0 failures. 620 validated rule links; 26 nested brace lists (0 raw braces); 20 shared-term nodes / 56 conditioned refs; equivalence identical for 284 lines across 105 hidden-topic sets plus TODO-hidden; byte-identical reruns.
- Size: 110,080 bytes compact / 1,291 nodes / 943 condition tags.
- 26 citations remain plain text because chapters F and O/P/R are absent from `asl_rules.json` and `G.12.2.1.2` is absent: `F.1B, F.7-.7C, F11.2, F11.3, F11.4, F11.5, F11.601, F11.6111, F11.701, F11.74, F11.74-.741, F11.76-.77, F11.77, F8.41, G12.211-.212, O1.5, O11.618, O11.6194b, O11.6206, O11.6241, P8.4, P8.617, P9.62164, R9.62161, R9.62162, R9.62163`.
- Remaining TODO review markers (9; new in 5–8 is #9):
  1. `$.pre_game.description[2]` — “Items pertinent only to a DYO scenario are indented.”
  2. `$.pre_game.items[3].lines[0]` — Determine Weather: PDF adds “or” before `O11.618`.
  3. `$.pre_game.items[20].lines[0]` — Record Drop Point: PDF adds “and the single hexgrain direction that will apply to all wings”.
  4. `$.pre_game.items[27].lines[0]` — Employ HIP: PDF `F.7-.7C` replaces legacy `B28.45-.47`.
  5. `$.pre_game.items[48].lines[0]` — Set up Sniper counters: PDF adds “and” before `RB SSR CG8`.
  6. `$.phases[0].parts[0].steps[1].lines[0]` — Rally 1.12A Rain/Falling-Snow wording.
  7. `$.phases[2].parts[3].steps[2].lines[0]` — Movement 3.43A `⅝"`/`½"` (legacy placeholders).
  8. `$.phases[2].parts[4].steps[2].lines[0]` — Movement 3.53B `½" SMOKE (A24.11` (malformed legacy entity).
  9. `$.phases[6].parts[1].steps[5].lines[0]` — Advance 7.26A `⅝"` (legacy placeholder `???TODO`).
- Verified the complete ASOP renders through `SequenceOfPlay`: all 8 phases, 4 markers, 26 nested lists, both phase-8 end parts, 8.22B, 6.12B brace list, 7.22A shared term, 7.26A TODO fraction, search and popup mode.
- Follow-up after code review: the converter no longer inherits the opening-brace condition onto a whole nested list (Rally 1.12A's brace list is no longer gated on `wind`; Movement 3.32A's T-H Hero list is no longer gated on `afv-combat`), absorbs redundant `{any:[...]}` atoms, strips ancestor-enforced atoms from descendants/term refs, and hoists atoms common to every list item. The validator rejects list-level conditions unsupported by every item. Final compact JSON is 97,408 bytes (1,283 nodes); equivalence still holds for 284 lines × 105 hidden-topic sets; all checks report `result: OK`. The dev DB was re-imported with released version `0.3`.
- Follow-up per user review: all citation-shaped references are emitted as best-effort canonical `{{L:…}}` tokens even when the chapter is not yet in `asl_rules.json` (unresolved targets reported, not failures; they resolve at runtime once chapters are added). Qualifying square-bracket item lists (`[Daisy Chain …]`, `[T-H Hero …]`) are structured nested lists with ` [`/`]`; `[EXC: …]` and single-ref brackets stay inline. Final compact JSON is 96,955 bytes with 618 resolved links, 31 unresolved occurrences across 26 targets awaiting rules data, 28 nested lists, and unchanged 9 TODO markers; equivalence still holds. The generated JSON is the one-shot artifact — manual fixes belong in the JSON and re-import does not regenerate it.
- Final naming/cutover: the generated file is the stable `backend/data/asl/asl_asop.json` (96,955 bytes); the old-format legacy file was moved to `asl_asop_legacy.json` for the converter's cross-checks, `index.json` points `sop` at `asl_asop.json`, and the dev DB was re-imported as released version `0.4` (SOP `Advanced Sequence of Play`, 8 phases, 2 bracket lists, F/O/P/R tokens present).
- Final user request: added a synthetic leaf topic `intro` (“Introduction”, ref `Intro`) at the top of the SOP taxonomy and tagged all 7 intro lines with `"intro"` (nested sniper tags preserved), so the intro can be hidden from the topic list like Pre-game sequence. Taxonomy is now 11 groups; equivalence passes across 106 hidden-topic sets including `intro`; compact JSON 97,210 bytes; dev DB re-imported as released version `0.5`.
