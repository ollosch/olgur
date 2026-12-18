# Generic tables and modifier picker — tentative spec

Status: tentative
Type: spec
Date: 2026-12-18
Source: design grilling over the ASL table content, the IFT/TH/Ambush tables, and the later needs of BCS tables and the AFV helper

> **Source authority:** `backend/data/asl/PDFs/` is the only authoritative source for table content, supplemented by the rules where needed. `backend/data/asl/asl_tables.json` is an unverified generated draft and must not be assumed correct.

> **Tentative.** This captures the problem, the proof-of-concept direction, and settled decisions. It records placeholders for later steps that still need decisions. It is not ready for implementation and has no tickets yet.

## Problem Statement

Table content is staged in `backend/data/asl/asl_tables.json` as a union of bespoke content shapes (`ift`, `cct`, `modifier_list`, `leader_creation`, `to_hit`, `to_kill`, `destruction`), with most semantics, headings, colour handling, notes parsing, and layout living in code rather than data.

This has several problems:

- Authoring 80 KB of JSON by hand is onerous and error-prone.
- The importer stores `content` verbatim; malformed rows, columns, markers, or rule links fail silently at runtime.
- Adding a table shape means adding a bespoke component and dispatch branch rather than composing generic blocks.
- Display strings carry ad hoc semantics (`[T: +1/+1/+1]`, `sup2`, colour tokens, `star_vehicle`, notes parsed by `:` and `/`) that cannot be reused by interactive helpers.
- There is no active table surface in the frontend.

At the same time, the project needs a small class of interactive helpers — not a rules engine. For example, the ASL To Hit table needs a proof-of-concept modifier picker and hit-probability calculation, and BCS SNAFU/Combat tables will later need a similar modifier-total picker. The ASL AFV kill helper is a later, separate kind of helper and is explicitly postponed.

## Solution

Introduce one generic, composed **Table** format and one reusable **Modifier Picker** capability.

A Table is passive content composed of ordered generic blocks (for the proof of concept: grid and modifier list). Tables are authored as compact YAML source files, compiled and validated into canonical JSON by a committed converter/validator, and imported into `game_data` with a lightweight structural validation at import time.

The frontend renders blocks generically: grids support multi-row headers, spans, notes, presentational colours, rule links, and row/column highlighting; modifier lists can be display-only or opt into picker metadata with table-level context inputs and declarative integer contributions. The picker only sums entries the player selects, shows the total, and performs simple table lookups/arithmetic. It never rolls dice, resolves table results, enforces rules legality, or infers nationality/date availability.

The proof of concept delivers:

- Generic Table schema, converter/validator, and importer structural validation.
- Committed YAML sources for **IFT**, **To Hit (TH)**, and **Ambush**.
- Generic frontend rendering for grids, notes, modifier lists, and rule tokens.
- Inline Modifier Picker with context inputs and a visible total.
- A To Hit helper that shows Basic TH#, C4 total, Modified TH#, C5/C6 DRM total, and raw 2d6 hit probability.
- IFT and Ambush remain display-only for this proof of concept; IFT is the next table to receive interactive treatment.

## User Stories

1. As a reader, I want tables rendered from generic content rather than a bespoke component per table, so that new tables do not require new Vue components.
2. As a reader, I want multi-row column headers with spans, so tables such as the IFT can keep their printed groupings.
3. As a reader, I want note markers and colours preserved as presentation, so tables feel familiar without colours carrying hidden semantics.
4. As a reader, I want rule references in table text to open the existing rule popups, so tables remain connected to the rules.
5. As a reader, I want row/column highlighting in grids, so I can track the cross-referenced cell.
6. As a reader, I want the IFT to display all cells, headers, notes, and modifiers correctly, since it is used all the time.
7. As a reader, I want IFT modifiers that change FP kept visually separate from modifiers that change the DR, so the two kinds of effect are not confused.
8. As a reader, I want the Ambush table to render as a simple static modifier list, so I can read it without any interactive mode.
9. As a player with a bad memory, I want to select applicable To Hit modifier rows and see their total, so I do not have to add DRMs mentally.
10. As a player, I want the To Hit helper to show Basic TH#, C4 total, Modified TH#, DRM total, and final hit probability, so I can sanity-check the result.
11. As a player, I want parameterized modifiers to use shared context inputs (such as turret type or range band), so I set a condition once instead of choosing a variant on every row.
12. As a player, I want the picker to stay a helper and not enforce rules legality, so I remain responsible for the game rules.
13. As a player, I want picker selections to reset when I close the table in the proof of concept, so stale selections do not surprise me.
14. As a maintainer, I want a compact YAML authoring format with row arrays and sparse header cells, so matrices are readable and editable.
15. As a maintainer, I want one committed source file per table plus a converter/validator, so generated JSON is reproducible and not hand-edited.
16. As a maintainer, I want the converter to validate IDs, cell counts, note references, context references, picker metadata, and rule links, so errors are caught before import.
17. As a maintainer, I want the backend importer to reject structurally malformed Table content, so bad data cannot silently enter `game_data`.
18. As a maintainer, I want tool-enabling metadata stored in the table source, so display and helpers share one source of truth.
19. As a maintainer, I want generated JSON to remain an import artifact while YAML sources and converters are committed, so authoring history is versioned.
20. As a maintainer, I want colour/style tokens treated as presentation only, so any meaning comes from explicit note references and metadata.
21. As a future tool author, I want stable table/block/entry IDs, so later Tools such as the AFV kill helper can reference table data safely.
22. As a BCS player, I want future SNAFU/Combat modifier tables to reuse the same picker without bespoke code, so cross-System helpers stay consistent.

## Settled Decisions

### Domain vocabulary

Use `GLOSSARY.md`:

- **Table**: a Module's reference table stored as Game data and opened as a System resource. A Table is content.
- **Tool**: an interactive capability; selections and calculations around a Table belong to a Tool or helper layer.
- **Modifier**: a selectable entry in a Table whose label and value contribute to a total shown by a Tool.
- **System resource**: a table or Tool a player can open in a System.

### Table vs Tool boundary

Tables are passive content. Interactive behavior — selectors, formulas, probability calculations, and state — belongs to a Tool or helper layer that references `(table slug, block ID, entry ID)`.

A reusable **Modifier Picker** capability works on any table block with picker metadata. Table/System-specific calculator layers may sit on top of it. The first proof-of-concept calculator is the ASL To Hit helper.

### Table content envelope and blocks

- Each Table is stored once as a `game_data` row of `type = 'table'` in its Module; the source YAML compiles to `{ slug, name, content }`.
- `content` is one Table document with a display `title`, top-level `notes`, and ordered `blocks`.
- A Table screen may contain multiple blocks. For example, `to-hit` is one Table containing C3 grid, C4 content, C5 and C6 modifier blocks. Chapter references (C3, C4, C5, C6) are printed labels, not separate tables.
- Proof-of-concept block kinds are `grid` and `modifier_list`. Tabs/sections and other block kinds are later placeholders.
- Blocks have stable IDs. Grid columns, rows, notes, and picker entries have stable IDs where referenced.

### Grid block

- `columns` is an ordered list of stable column IDs.
- `header` is a list of header rows. Each header row has a row-header `label` and sparse `cells` referencing `col`, with optional `span`, presentation style, and note references.
- `rows` is an ordered list of rows with `id`, `label`, and a positional `cells` array aligned with `columns`. The validator checks array length.
- Cell values are typed scalars (string/number) or small objects (e.g., value plus optional style, note refs, span). Complex cell shapes are added only when needed.
- Header rows support row/column grouping via `span`. Example: IFT `A-P Minefields` spans `fp6`–`fp12` with `span: 3`.
- Grids support row/column ID highlighting and rule-link rendering in labels/text.
- No compatibility with prior table content shapes is required.

### Notes, markers, and colours

- Notes are table-level entries with stable `id`, optional `marker`, `text`, and optional presentational `style`.
- Cells, headers, and modifier entries reference notes by ID (e.g., `refs: [dagger]`); marker symbols are not embedded in value strings.
- Colours are preserved for familiarity, but are presentation only and carry no semantic meaning. Example: the orange AP TK entry `44F` references the orange note `F`; both stay orange in the UI, while the data link is by note ID.
- Note text and values may use rule tokens (`{{L:...}}`) rendered through the existing rule-content renderer.

### Modifier list block and IFT separation

- `modifier_list` blocks have a title, column labels, and entries with `label`, `value`, optional note references, and optional picker metadata.
- For IFT, modifiers that change FP and modifiers that change the DR must be kept separate in the authored data and rendering (e.g., distinct FP Modifier and DR Modifier lists/groups). They must not be flattened into a single undifferentiated list. Finer effect semantics for future IFT interaction are a placeholder.
- IFT and Ambush are display-only in the proof of concept.

### Modifier Picker model

- Picker metadata is opt-in per modifier entry. Entries without it remain display-only.
- Tables may declare small shared **context inputs** (`choice` enum or `number`; boolean is a two-value choice).
- A picker entry contributes an integer using one of:
  - **fixed**: fixed integer;
  - **choice**: author-defined variants with integer values;
  - **quantity**: user-entered integer multiplied by a per-unit value;
  - **context lookup**: value looked up by a table-level context input (e.g., Case A by `turret_type`, C4 rows by `range_band`).
- Selection is a manual toggle; the picker shows the sum of selected entries' contributions. It does not auto-enable/disable entries, enforce conflicts, or adjudicate rules. Any optional naive conflict hint is out of scope unless essentially free.
- Complex paper entries that do not fit are either adapted by the author into simpler selectable variants/inputs or left display-only. Paper and screen may differ; no text parsing at runtime.
- Picker controls render inline in modifier blocks with a visible total. Picker state is ephemeral in the proof of concept (reset on close/reopen).

### To Hit proof of concept

1. User selects target type (`Vehicle`, `Infantry`, `Area`), enters range in hexes (mapped to the matching range band), and selects black or red Basic TH#. The tool does not infer nationality.
2. Basic TH# comes from the C3 grid.
3. User selects applicable C4 gun/ammo entries; values are looked up by the active range-band context rather than duplicated.
4. User selects applicable C5/C6 entries via the picker using fixed/choice/quantity/context lookup values where needed.
5. Tool shows Basic TH#, C4 total, Modified TH#, C5/C6 DRM total, and hit probability `P(2d6 + DRM ≤ Modified TH#)` as a percentage.
6. No critical hits, multiple hits, improbable hits, ROF, nationality, availability, or legality rules.

### Authoring source and validation

- Each table has a committed, human-readable YAML source containing display content, notes/styles, picker metadata, and context inputs.
- A committed converter/validator compiles source to canonical JSON and validates IDs, cell array lengths, header spans, note refs, context refs, picker metadata, and rule references.
- Generated JSON remains an import artifact and is not hand-edited.
- The backend importer performs lightweight structural validation of the generic Table envelope/blocks and rejects malformed content; it does not know Tool semantics.
- `asl_tables.json` is an unverified draft and not an authoritative source; table content must be verified against the PDFs in `backend/data/asl/PDFs/`, including FP/DR modifier classifications.
- Table content must be extracted from the authoritative PDFs (pdftk and other PDF tooling are available); the extraction/transcription workflow is a placeholder to settle in the authoring ticket.

### Non-goals and standing constraints

- **Not a rules engine:** no rules legality enforcement, no automatic case selection, no nationality/date availability filtering, no rules-exception handling.
- **No dice:** no Tool rolls dice, and no Tool resolves/highlights table results. BCS SNAFU/Combat will also only total selected modifiers.
- **No formulas/expressions** in table content; only the small declarative picker model.
- **No arbitrary HTML** in table content; notes and text use existing rule-token rendering.
- **No data-preservation/migration code** for pre-production content.
- To Kill table remains display-only for now; the AFV kill helper is postponed.

## Placeholders — Later Steps Needing Decisions

### P1 — IFT interaction (next table after PoC)

IFT is next after the proof of concept. Open decisions:

- How FP multipliers, FP column shifts, and DR modifications are selected and totalled (there may not be a single numeric total).
- Which IFT entries modify FP vs DR must be derived from the authoritative PDFs, not from `asl_tables.json`.
- Whether FP and DR modifiers remain two picker groups/blocks in the UI and how they combine into an outcome.
- Which IFT entries need context inputs or special handling.
- Whether IFT lookup (DR x FP column) is shown interactively or remains a reference table.

### P2 — AFV kill helper (postponed)

The AFV helper is explicitly postponed. Known direction, not yet specified:

- Ultimately selects attacker, defender, range/distance, and facing, then shows kill probabilities per ammunition type, given a hit. Elimination-only is the starting simplicity target.
- Still needs decisions on exact attacker input (weapon vs vehicle armament), what “facing” includes (target facing and hit aspect/hull vs turret), probability formula edge cases, and display scope.
- Depends on the future ASL vehicle/ordnance viewer and bookmark integration.
- Canonical machine-readable lookup fields on tables/ordnance/vehicles are desirable later; no ordnance/vehicle normalization is in this PoC. Availability never belongs to the helper.

### P3 — Remaining ASL tables migration

- `cct`, `leader-creation`, `to-kill`, `destruction`, and any other ASL tables are migrated after the PoC shape is validated.
- Additional block shapes may be required: tabs/sections, complex cell values (e.g., black/red pairs, hull/turret objects), per-tab notes.
- Colour/annotation conventions for TK/Destruction notes need mapping to generic note references.

### P4 — BCS tables

- BCS SNAFU and Combat tables later use the generic Modifier Picker; no dice/result lookup.
- Their content source, context inputs, and adaptation still need authoring/design.

### P5 — Table surface and navigation

- The active frontend has no table surface. The final placement (modal, docked panel, route, toolbar/search/bookmark integration) is not yet decided.
- The proof-of-concept needs a minimal reachable surface; this is an open implementation decision, not settled UI architecture.

### P6 — Picker state persistence

- Proof-of-concept selection state is ephemeral.
- Later persistence (per table/Tool/session/Scenario/Save game, membership/local-first/offline interaction) is not decided; coordinate with the offline local-state and future Scenario/Tool work.

### P7 — Authoring layout and tooling details

- Exact committed source directory (cannot live under gitignored `/backend/data`), converter language/location, generated-JSON path, and command/build integration are implementation-ticket decisions.
- PDF extraction/transcription workflow (manual reading, pdftk, PDF-to-text/layout tools, cross-checking) is undecided; only PDFs in `backend/data/asl/PDFs/` are authoritative.
- Validation of rule-token existence against each Module's rules should be decided when wiring the converter.

### P8 — Styling and note vocabulary

- Named presentation styles (colours/weights) and note grouping are presentational; whether Systems need extensible style tokens beyond current colours is open.
- Optional naive conflict/NA hints in the picker are not required and remain open only if essentially free to add.

## Proposed Delivery Outline (draft, not yet ticketed)

**Phase 1 — proof-of-concept vertical slice**

1. Authoring format + converter/validator and committed YAML sources for IFT, TH, Ambush (including FP/DR separation for IFT).
2. Backend Table structural validation in the importer plus tests, without changing the generic storage model.
3. Frontend generic Table renderer for grid/modifier-list/notes/styles/rule tokens/highlighting.
4. Modifier Picker context/value model + inline controls/total.
5. ASL To Hit helper (C3/C4/C5/C6 calculation and probability) + adapted TH source.
6. Minimal reachable PoC surface (see P5).

**Later phases (placeholders):** IFT interaction (P1), remaining ASL tables (P3), BCS tables (P4), AFV helper + vehicle/ordnance viewer (P2), persistence (P6).

## Success Criteria for the Proof of Concept

- IFT, TH, and Ambush are authored as YAML from verified authoritative sources, compiled/validated to JSON, imported, and rendered by generic blocks only.
- IFT renders all cells, annotation header rows including the `A-P Minefields` span, notes, colours if present, rule links, row/column highlight, and keeps FP-modifying and DR-modifying modifiers separate; it remains display-only.
- Ambush renders as a simple static modifier list.
- TH renders its table blocks and supports context inputs, picker selection, intermediate totals, and raw 2d6 hit probability with no rules-engine behavior.
- Converter/validator fails on invalid IDs, array lengths, note/context references, picker metadata, and broken rule tokens; importer rejects structurally malformed Table content.
- No per-table Vue components are added.
- Frontend and backend checks pass under the repository's standard commands.
