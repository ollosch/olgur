# 02: ASL converter and regenerated Advanced Sequence of Play content

**What to build:** The ignored ASL converter emits the simplified Sequence of Play contract, validates it, and regenerates the ASL Advanced Sequence of Play content. The regenerated content uses extracted structured `rule` and `links` nodes with no text token syntax, delimiter-styled lists including genuine parenthesized lists, step `number`, no phase or part slugs, no `Intro` or `Pre` topic refs, normalized label punctuation, the reviewed PDF-only TODO cleared, and literal text reported for citations without rules data. The result remains readable and filterable through the shared viewer.

**Blocked by:** 01 (Simplified SOP contract, viewer, and content helpers)

**Status:** resolved

- [x] The converter emits the simplified contract and regenerates the ASL Sequence of Play content from the authoritative PDF and legacy topic taxonomy.
- [x] Embedded rule tokens become structured `rule` nodes; shared terms become `links` nodes with label/separator fields; text nodes contain literal prose only.
- [x] Brace, bracket, and genuine parenthesized lists become `list` nodes with explicit delimiter styles; conditional running sequences use delimiterless separator-only lists; prose parentheses remain literal.
- [x] Phases use either `steps` or `parts` as appropriate, phase and part slugs are removed, and step references are stored as optional `number`.
- [x] `Intro` and `Pre` topic refs are removed while their filter topics remain; remaining topic refs resolve to real rule numbers where data exists.
- [x] Label punctuation is normalized where legacy wording is inconsistent, including `Offboard:` becoming the standard comma separator.
- [x] The reviewed DYO indentation sentence is unconditional and its TODO is cleared; remaining TODO markers are reported.
- [x] Citations without matching rules data remain literal text and are reported by validation rather than emitted as disabled links.
- [x] The validator checks node types, delimiter selection, phase steps/parts exclusivity, topic existence, rule-link resolution, absence of stale token syntax, and remaining TODO markers.
- [x] The regenerated ASL content preserves authoritative wording, topic filtering, actor badges, markers, intro/pre-game content, phase descriptions, indentation, and nested-list behaviour.
- [x] The converter remains a local data-generation and validation gate, not a runtime or CI dependency.
- [x] Old data compatibility and migration are not implemented; regenerate or discard freely.

## Comments

- Approved spec: `.scratch/sop-format-simplification/spec.md`.
- Do not preserve or migrate old data or files; the filesystem is snapshotted hourly.
- Resolved. Updated git-ignored `backend/data/asl/asop_converter.py` to emit and validate the simplified contract and regenerated `backend/data/asl/asl_asop.json`. Validation `result: OK` with zero failures across taxonomy, PDF coverage, topic conditions, rule links, structure, stale placeholders, shared terms, and content contract checks; regeneration is deterministic. Output: 8 phases (all using `parts`), 112 lists (26 brace, 2 bracket, 83 parenthesis, 1 none), 676 validated rule links, 20 links nodes. 31 unresolved citations across 26 targets remain literal text and are reported; 11 unresolved topic refs await missing rules data; 8 TODO review markers remain reported. No tracked app files changed (data folder is intentionally git-ignored).
- Code-review follow-up: fixed conditional punctuation ownership in the converter and regenerated `asl_asop.json` (clause punctuation now lives with its conditional fragment; added balanced/boundary-clean validation across 242 hidden-topic sets). Kept all topic refs, including 11 awaiting missing rules chapters, as informational notes. `result: OK` with zero failures.
