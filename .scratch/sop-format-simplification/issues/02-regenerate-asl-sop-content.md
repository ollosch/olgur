# 02: ASL converter and regenerated Advanced Sequence of Play content

**What to build:** The ignored ASL converter emits the simplified Sequence of Play contract, validates it, and regenerates the ASL Advanced Sequence of Play content. The regenerated content uses extracted structured `rule` and `links` nodes with no text token syntax, delimiter-styled lists including genuine parenthesized lists, step `number`, no phase or part slugs, no `Intro` or `Pre` topic refs, normalized label punctuation, the reviewed PDF-only TODO cleared, and literal text reported for citations without rules data. The result remains readable and filterable through the shared viewer.

**Blocked by:** 01 (Simplified SOP contract, viewer, and content helpers)

**Status:** ready-for-agent

- [ ] The converter emits the simplified contract and regenerates the ASL Sequence of Play content from the authoritative PDF and legacy topic taxonomy.
- [ ] Embedded rule tokens become structured `rule` nodes; shared terms become `links` nodes with label/separator fields; text nodes contain literal prose only.
- [ ] Brace, bracket, and genuine parenthesized lists become `list` nodes with explicit delimiter styles; conditional running sequences use delimiterless separator-only lists; prose parentheses remain literal.
- [ ] Phases use either `steps` or `parts` as appropriate, phase and part slugs are removed, and step references are stored as optional `number`.
- [ ] `Intro` and `Pre` topic refs are removed while their filter topics remain; remaining topic refs resolve to real rule numbers where data exists.
- [ ] Label punctuation is normalized where legacy wording is inconsistent, including `Offboard:` becoming the standard comma separator.
- [ ] The reviewed DYO indentation sentence is unconditional and its TODO is cleared; remaining TODO markers are reported.
- [ ] Citations without matching rules data remain literal text and are reported by validation rather than emitted as disabled links.
- [ ] The validator checks node types, delimiter selection, phase steps/parts exclusivity, topic existence, rule-link resolution, absence of stale token syntax, and remaining TODO markers.
- [ ] The regenerated ASL content preserves authoritative wording, topic filtering, actor badges, markers, intro/pre-game content, phase descriptions, indentation, and nested-list behaviour.
- [ ] The converter remains a local data-generation and validation gate, not a runtime or CI dependency.
- [ ] Old data compatibility and migration are not implemented; regenerate or discard freely.

## Comments

- Approved spec: `.scratch/sop-format-simplification/spec.md`.
- Do not preserve or migrate old data or files; the filesystem is snapshotted hourly.
