# Basic Tables And Slim Tank Tool

Status: ready-for-agent
Type: spec
Date: 2026-12-30
Source: ADR-0003 and owner direction on Basic Tables, Modifier buckets, literal/manual contributions, and local JSON table data.

## Problem Statement

The generic Table surface is passive reference content. It cannot express the selectable additive or multiplicative modifiers readers use at the table, so To Hit and To Kill are absent from the Table picker, Ambush/IFT DRM rows and IFT FP modifiers cannot be toggled and combined, and the Tank Tool owns a separate static To Kill data module. The former Tank Tool To Hit process has already been removed per ADR-0003; there is no To Hit process to maintain or revive.

There should be only one Table class: the Basic Table. A Table is Game data rendered by the generic Table surface; a table whose logic does not fit the Basic Table model must be a Tool instead of a special table class.

The YAML table-source compiler exists only to make hand-authoring compact. With the model reduced to plain notes, grids, modifier lists, buckets, and simple contributions, that custom authoring pipeline is no longer justified. Tables should be ordinary local JSON data, validated on import, like the rest of ASL Game data.

## Solution

Make the Basic Table the only Table model. A Basic Table is stored as Game data, rendered by the generic Table surface, and may declare named Modifier buckets whose totals appear on the Table. Each bucket is either additive (signed integer amounts summed from 0) or multiplicative (positive rational factors multiplied from 1). Modifier entries are either literal (fixed contribution) or manual (the reader supplies a signed integer through a number input). Literal Modifiers toggle on and off; manual Modifiers contribute their entered integer; the reader sees bucket totals and a clear action. There is no cross-referencing, column resolution, dependent visibility, auto-selection, conditional logic, or rules evaluation.

Author the ASL To Hit and To Kill tables as Basic Tables from the authoritative Chapter C PDF. They appear in the Table picker alongside other active Tables, with reference grids, notes, rule links, literal Modifier rows, and manual-value Modifier rows where the printed table provides them.

Remove the YAML table format and compilation pipeline. Author one JSON file per table in the local, gitignored ASL data folder; import loads the whole tables folder, validates every table, and reports invalid schemas.

Keep the ASL Tank Tool unchanged as the slim vehicle/ordnance reference browser plus given-hit To Kill calculator. It keeps its independent static To Kill data module and does not resolve TK data from the Basic To Kill Table.

Keep the ASL IFT as a Basic Table stored in Game data and rendered by the generic Table surface, preserving its current matrix, notes, FP modifiers, DRM list, rule links, highlighting, and table-picker presence. Adapt its standalone integer DRM rows to literal additive Modifiers and its standalone ×1/2, ×1/3, ×2, and ×3 FP rows to literal multiplicative Modifiers; compound, conditional, and column-shift rows remain passive reference content.

## User Stories

1. As a reader, I want every Basic Table to use one consistent Table surface, so that learning one table interaction teaches me all of them.
2. As a reader, I want selectable literal Modifiers in a Basic Table, so that I can enable the ones that apply to my current situation.
3. As a reader, I want toggling a literal additive Modifier to immediately add or remove its integer value from the bucket total, so that I do not have to re-add the list by hand.
4. As a reader, I want toggling a literal multiplicative Modifier to multiply or divide out its factor in the bucket total, so that I do not have to combine FP modifiers by hand.
5. As a reader, I want a multi-value or variable Modifier to accept my own signed integer through a number input, so that I can enter the applicable value without the table encoding a choice or condition.
6. As a reader, I want a manual Modifier's entered value to contribute immediately to its additive bucket, so that mixed literal and manual modifiers sum together.
7. As a reader, I want separate named buckets with additive or multiplicative behavior when a table tracks different quantities, so that unrelated totals do not get mixed together.
8. As a reader, I want to clear all selected Modifiers and manual inputs in a table, so that I can quickly reset and start a new calculation.
9. As a reader, I want non-numeric and purely descriptive entries to remain passive reference content rather than fake selectable Modifiers, so that the table does not imply arithmetic it cannot perform.
10. As a reader, I want the generic Table renderer to never auto-select, conditionally hide, resolve, or cross-reference entries, so that the displayed total always reflects only what I explicitly chose.
11. As a reader, I want rule links, note markers, captions, styles, and grid highlighting to keep working in Basic Tables, so that interactive tables retain the reference quality of current Tables.
12. As a reader, I want my Modifier selections and manual values to be session-local and to reset when the displayed Table or System changes, so that stale selections never leak into another table.
13. As a keyboard and screen-reader user, I want Modifier toggles and manual number inputs to expose pressed state, accessible names, and announced total changes, so that I can use Basic Tables without a pointer.
14. As a table author, I want to declare buckets, fixed amounts or factors, manual-value markers, bucket assignments, and citations as ordinary JSON table data, so that adding a Basic Table requires no bespoke frontend component or custom compiler.
15. As a table author, I want import validation to report invalid schemas such as unknown buckets, duplicate ids, conflicting contribution fields, non-integer additive amounts, invalid rational factors, or legacy context/picker fields, so that broken table data fails before it reaches Game data.
16. As a table author, I want unsupported conditional, choice, quantity, and per-unit declarations dumbed down into plain reference rows, literal Modifier rows, or manual-value Modifier rows, so that authored tables fit the Basic Table model without extending it.
17. As a reader, I want the To Hit Table to show the Chapter C base/range tables, modifiers, notes, and rule citations with literal and manual-value Modifier rows where appropriate, so that I can sum the relevant TH#/DRM entries myself.
18. As a reader, I want the To Hit Table to make no assumptions about gun, ammo, range, target, exceptions, or final probability, so that it is a trustworthy mnemonic rather than a rules authority.
19. As a reader, I want the To Kill Table to show the Chapter C TK listings, Case D charts, unarmored values, notes, and rule citations in the Table surface, with selectable additive Modifiers where the printed table provides them.
20. As a reader, I want TH and TK to be found, selected, and searched like other active Tables, so that the Table picker remains the single entry point for Basic Tables.
21. As a reader, I want the IFT to remain available from the Table picker with the same matrix, notes, FP modifiers, DRM list, rule links, and highlighting, so that keeping it as a Basic Table is not a regression.
22. As a reader, I want selectable integer DRM and standalone FP factor rows in Ambush and IFT, so that the shared Basic Table modifier behavior applies to existing tables too.
23. As a Tank Tool user, I want the slim reference and given-hit calculator flows unchanged, so that authoring the Basic To Kill Table does not disturb the independent Tank Tool.
24. As a maintainer, I want the Tank Tool to keep its independent static To Kill data module, so that Basic Table authoring and Tank Tool calculation can evolve separately from the same PDF.
25. As a maintainer, I want the glossary, ADR, and reference documentation to describe Basic Tables, the removal of complex tables, the passive IFT, the independent Tank Tool TK data, and the new table counts accurately, so that future work follows the recorded decision.
26. As a maintainer, I want automated tests to cover Basic Table validation, additive/multiplicative/manual behavior, folder import, Ambush/IFT/TH/TK availability, and unchanged Tank Tool behavior, so that regressions are caught without coupling the tool to Table data.

## Implementation Decisions

### Table model and terminology

- There is only one Table class: the **Basic Table**. Remove the Complex Table concept from ADR-0003, the glossary, and reference docs. Tables whose logic does not fit Basic Tables become Tools.
- Rename the domain term to **Basic Table**; avoid “Semi-smart table” and “smart table”.
- Basic Tables are database-backed Game data and use the generic Table surface. They support reference blocks plus Modifier bucket selection, manual values, and additive/multiplicative bucket totals only.
- Tools remain separate from Tables. The Tank Tool keeps its independent static To Kill data and does not read the Basic To Kill Table.

### Local JSON table data and import

- Table files live in the local, gitignored ASL data folder under a `tables` directory, one pretty-printed JSON file per table. Each file contains one `{ slug, name, content }` object. Table source files are not committed to git.
- Expected Basic Table slugs are `ambush`, `ift`, `to-hit`, and `to-kill`.
- Remove the YAML table sources, the YAML table compiler, the table compilation command, its production guard and tests, and all documentation or verification references to YAML compilation.
- The local ASL import manifest points its `tables` key at the `tables` folder. Import loads every `*.json` file directly inside that folder in sorted filename order, non-recursively, and creates one Game data row per file.
- Import validates the complete Basic Table schema for every file and reports invalid schemas clearly, throwing a domain error and rolling back the import. Duplicate slugs within the folder are rejected.
- There is no table editor UI and no Draft Game data mutation schema validation; JSON import is the validation seam.
- Validation covers:
  - envelope: kebab-case slug unique in the folder, non-empty name, exact keys `slug`, `name`, `content`
  - content: exact keys `title`, `notes`, `buckets`, `blocks`; `title` is a string; the rest are arrays
  - notes: unique ids, optional `marker`, `text`, and `style` strings
  - buckets: unique kebab-case ids, non-empty labels, required `type` of `additive` or `multiplicative`
  - blocks: unique ids, `kind` of `grid` or `modifier_list`, existing grid structure (columns, sparse header rows, cells, multi-part cells, spans, styles, refs) and modifier-list columns/entries; unknown keys rejected at every level
  - ids: modifier entry ids unique across the whole Table; block ids, note ids, and grid row ids unique; grid column ids unique within a grid
  - refs: referenced note ids exist; styles match the supported style names used by the frontend
  - contributions and bucket types as defined below

### Basic Table content contract

- A Basic Table's content is `{ title, notes, buckets, blocks }`, all required. `buckets` is an ordered array of `{ id, label, type }`; bucket order is the display order of totals.
- Bucket types are `additive` (signed integer contributions summed from 0) and `multiplicative` (positive rational factors multiplied from 1).
- A modifier-list entry keeps its existing `id`, `label`, `value` (display string or scalar), optional `style`, and optional `refs`. Contribution fields are optional and mutually exclusive:
  - literal additive Modifier: `bucket` (additive bucket id) plus integer `amount`
  - manual additive Modifier: `bucket` (additive bucket id) plus `manual: true`
  - literal multiplicative Modifier: `bucket` (multiplicative bucket id) plus `factor` as `{ numerator, denominator }`, both positive integers with denominator greater than zero
  - passive entry: none of `bucket`, `amount`, `manual`, or `factor`
- `bucket` is required whenever any contribution field is present and forbidden otherwise. Contribution fields are mutually exclusive and must match the bucket type: `amount` and `manual` only on additive buckets; `factor` only on multiplicative buckets. `manual` must be boolean true. `amount` must be an integer. Factors are reduced for calculation and display.
- Range or step-list Modifiers (`values: [...]`) are deferred and not part of the schema.
- Literal additive entries render as toggle buttons: clicking adds the amount to the bucket and clicking again removes it.
- Literal multiplicative entries render as toggle buttons: clicking multiplies the bucket by the factor and clicking again divides it out.
- Manual entries render as a signed-integer number input alongside the entry label and display value. The input starts empty and contributes 0; a non-zero integer contributes immediately to the additive bucket; empty, zero, or invalid input contributes 0. Display value remains guidance only and is never parsed.
- Passive entries without contribution fields remain plain reference rows. Only modifier-list entries participate; grid headers, cells, parts, and rows remain passive reference content.
- Display strings remain display-only. Numeric contribution comes only from `amount`, manual input, or `factor`, never from parsing labels or display values.
- Bucket totals appear in a table-level summary above the blocks when the Table declares buckets:
  - additive totals show their signed sum, including 0
  - multiplicative totals show only when the product is not 1; product 1 is hidden; display uses exact reduced rational notation such as `×2` or `×1/2`
  - total changes are announced through `aria-live`
- Literal entries expose `aria-pressed` toggles with accessible names containing the entry label and contribution. Manual entries expose accessible named number inputs tied to their entry label and bucket. Selected literal entries show visible selected styling.
- A clear/reset action clears every selected literal entry, empties every manual input, resets additive totals to 0, and resets multiplicative totals to 1 (hidden) for the open Table.
- Selection state is session-local and not persisted. Changing the displayed Table, switching Systems, unmounting, or clearing selections resets it.
- Retired `contexts`/`picker` metadata stays rejected. No triggers, conditional visibility, automatic selection, cross-reference lookup, column resolution, or rules evaluation are added.
- Do not represent old To Hit YAML `contexts` or per-entry `picker` declarations (`context_lookup`, `choice`, `quantity`, `options`, `values`, `per_unit`, and similar). Dumb them down instead: standalone signed integers use `amount`, standalone multiplicative factors use `factor`, multi-valued or per-unit rows use `manual: true` on an additive bucket, and descriptive rows stay passive.

### Ambush, IFT, TH, and TK content

- Author Ambush, IFT, To Hit, and To Kill as the four local JSON table files.
- Ambush declares an additive DRM bucket for its fixed numeric entries; variable `+x` entries stay passive or manual per author judgment.
- IFT declares an additive DRM bucket for its fixed numeric DRM-list entries and a multiplicative FP bucket for standalone ×1/2, ×1/3, ×2, and ×3 FP rows. Compound or conditional rows that are not standalone factors (such as `FRU & +1`, column-shift descriptions, or the Critical Hit row that excludes other FP modifiers) remain passive.
- Author To Hit and To Kill from the authoritative Chapter C PDF. The removed historical To Hit YAML and the Tank Tool's static To Kill module are not authoritative sources.
- The To Hit table includes C3 base TH#/range grids, C4/C5/C6 modifier content, notes, and rule citations. Grid cells stay passive. Standalone signed-integer modifiers become literal additive Modifiers; multi-valued rows such as TH Case A (`T +1 / ST +2 / NT +3`) become manual-value additive Modifiers, keeping the printed options in display value. The table computes no base or modified TH#, probability, aspect weighting, colour requirement, condition, exclusion, or exception.
- The To Kill table includes Chapter C AP/APCR/APDS/HEAT listings, Case D charts, unarmored values, notes, and rule citations. Chart cells stay passive; printed standalone signed-integer modifiers become literal or manual additive Modifiers where values vary. The table has no connection to the Tank Tool engine.
- The Basic To Kill Table and the Tank Tool's static data are maintained independently from the same PDF. Do not add a structured tool-data payload to Table content or make the Tank Tool consume Table content.

### Tank Tool

- No Tank Tool behavior or code changes are required. It is already the slim reference browser plus given-hit To Kill calculator, with no To Hit process.
- Keep its independent static To Kill data module as its source.
- Do not add a “TK Table unavailable” Tank Tool state, Table integration tests, or data migration from the Basic To Kill Table.

### Documentation and cleanup

- Update ADR-0003 and the glossary to record the single Basic Table class, remove Complex Tables, and state that tables not fitting Basic Tables become Tools.
- Update reference documentation, table counts, and verification commands to retire YAML compilation, describe the local per-table JSON folder and import validation, and document additive/multiplicative buckets, literal/manual Modifiers, and the Tank Tool's independent TK data.
- Remove documentation claims that the TK Table is the Tank Tool's canonical source, that the IFT is complex, or that the To Hit Table is still merely planned or not authored.

## Testing Decisions

- Test external behavior at existing seams rather than implementation details.
- **Backend import seam**: drive the game import command/feature with a temporary data directory containing a `tables` folder of one-table-per-file JSON. Assert that valid files import one Game data table row per file in sorted filename order, that invalid schemas and duplicate slugs fail the import, report errors clearly, and roll back, and that committed code/documentation no longer exposes table YAML compilation. Prior art: existing game import feature tests.
- **Backend validation coverage through import**: accept notes/grids/modifier lists, multiple additive and multiplicative buckets, literal factors, and manual additive contributions; reject unknown keys at every level, malformed content/blocks/rows/cells, duplicate ids/slugs, unknown or wrong-type buckets, missing buckets, conflicting contribution fields, non-integer additive amounts, zero/negative rational factors, non-true manual, manual on multiplicative buckets, missing note refs, unsupported styles, and legacy context/picker/choice/quantity fields.
- **Frontend Table surface seam**: render passive, literal additive, literal multiplicative, and manual entries through the Table surface. Assert additive toggle add/remove, multiplicative toggle multiply/divide with reduced rational notation and hidden `×1`, manual signed-integer entry/update/clear and empty/invalid handling, mixed additive/manual sums, multiple buckets, clear/reset resetting inputs and multiplicative identity, non-selectable entries, preserved rule links/notes/styles/grid highlighting, lifecycle reset on Table/System change, and accessible pressed state, input labels, and live total announcements. Prior art: existing Table surface, GameTable, and grid tests.
- **Existing picker/search seam**: table picker/search tests confirm the four Basic Tables appear and remain selectable, and IFT still renders its preserved generic matrix, notes, modifiers, links, and highlighting. Prior art: existing table picker/search tests.
- **Existing Tank Tool seam**: existing calculator tests remain green; add or adjust an assertion that the calculator works without any active TK Table and still uses the tracked static To Kill data module. Prior art: existing Tank Tool calculator/data tests.
- Full verification: frontend unit tests, type-check, lint, backend full test suite, and local ASL game-data import with the 4-table count using local table files that are not in git.

## Out of Scope

- Range or step-list Modifiers (`values: [...]`) and plus/minus stepping; deferred for later consideration.
- Moving the Tank Tool's To Kill data into the Basic To Kill Table or adding structured tool-data fields to Table content.
- Any Tank Tool behavior changes beyond keeping existing tests passing; no To Hit process, exception guard, validation report, or combined per-shot output.
- Adding context, picker, choice, quantity, per-unit, conditional, or automatic-selection declarations to the Basic Table model.
- Retaining or replacing the YAML authoring or compile pipeline; table sources are direct JSON.
- Complex Tables or any second table class; tables that do not fit Basic Tables must be Tools.
- Any rules evaluation for IFT FP modifiers or DRM, or IFT FP-column resolution.
- HE/Flame/ATT/LATW To Kill procedures, Critical Hits, or other Chapter C/H edge-case logic.
- Bulk migration of future ASL tables beyond Ambush, IFT, To Hit, and To Kill; future tables default to Basic Tables.
- Persisting Modifier selections, save games, scenarios, bookmarks, or server-side tool state.
- Table editor, authoring, or proofreading UI, and Draft content mutation schema validation.
- Changes to the TEC tool, SOP Viewer, Formation Manager, or other existing tools.

## Further Notes

- The PDF is the absolute source of truth for table content. If the Basic To Kill Table and the Tank Tool's static data disagree, both are corrected separately from the PDF.
- The full To Hit process was already removed from the Tank Tool and must not return.
- Direct JSON is intentionally plain: no comments, no custom DSL, no design tool. Table files remain local and gitignored; validation runs on import and tests.
- No data-preservation migration is required before production for stored table content; adapt local table files and fixtures directly and re-import.
- Existing IFT proofreading continues to target its Game data record because the IFT remains a Basic Table.
