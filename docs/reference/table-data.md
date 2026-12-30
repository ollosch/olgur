# Table Data Reference

> **LLM REFERENCE — terse by design.** This guide documents the Basic Table `table` Game data payload, the ASL local JSON table folder/import contract (`ambush.json`, `ift.json`, `to-hit.json`, `to-kill.json`), the Table surface, and Basic Table verification. It complements [backend.md](backend.md) (generic Game data and import mechanics), [frontend.md](frontend.md), [frontend/ui-shell.md](frontend/ui-shell.md), and [frontend/asl-tank-tool.md](frontend/asl-tank-tool.md) (Table and Tank Tool surfaces).

## Basic Table Content Schema

A **Basic Table** is the only Table class. A `table` Game datum stores `content` as `{ title, notes, buckets, blocks }` with those exact keys:

- `title` is a non-empty display string.
- `notes` have stable `id` and optional `marker` / `text` / `style`; a note defines marker or text.
- `buckets` are ordered `{ id, label, type }` declarations with unique kebab-case ids, non-empty labels, and `type: additive | multiplicative`. Bucket order is the display order of totals. Additive totals sum signed integers from 0; multiplicative totals multiply positive rational factors from 1.
- Ordered `blocks` have stable `id`, `kind`, and `title`.
- Block kind `modifier_list`: ordered `columns` with `field: value | label` and `label` (both fields once, exactly two columns), plus `entries` with `id`, `label`, `value`, optional `refs` / `style`, and optional contribution fields.
- Modifier contributions are optional and mutually exclusive:
  - passive entry: no `bucket`, `amount`, `manual`, or `factor`.
  - literal additive Modifier: `bucket` referencing an additive bucket plus integer `amount`.
  - manual additive Modifier: `bucket` referencing an additive bucket plus `manual: true`.
  - literal multiplicative Modifier: `bucket` referencing a multiplicative bucket plus `factor: { numerator, denominator }` with both positive integers and denominator greater than zero.
  - `bucket` is required whenever any contribution field is present and forbidden otherwise; contribution fields must match the referenced bucket type. Range/step-list `values` and legacy `contexts` / `picker` / `choice` / `quantity` / `options` / `per_unit` metadata are rejected.
- Block kind `grid`: `columns` as ordered column ids; sparse `header` rows with a row-header `label` that may be an empty string for a blank corner; `cells` with `col` / `value` / optional `span` / `style` / `refs`; and `rows` with stable `id` / `label` / positional `cells` aligned to `columns`, plus optional `refs` / `style`.
- Grid cells are scalars, `{ value, style?, refs? }` objects, or multi-part `{ parts: [{ key, value, style?, refs? }] }` objects with unique stable keys (e.g. C3 `black` / `red` Basic TH# values).
- Header spans must stay in bounds, in column order, and non-overlapping.
- Note references use `refs` by note id; referenced note ids must exist. Styles use the supported presentation style names. Display strings may contain `{{L:…}}` / `{{A:…}}` tokens.
- Ids are unique where required: block ids, note ids, and grid row ids; grid column ids within a grid; modifier entry ids across the whole Table. Unknown keys are rejected at every level (`envelope`, content, notes, buckets, blocks, entries, factor, columns, grid header/rows/cells/parts).
- Display strings are guidance only. Contribution comes only from `amount`, `manual` input, or `factor`, never from parsing labels or display values.

## Table Surface Behavior

- The frontend generic Table surface uses `GameTable`/`ModifierListBlock`/`GridBlock`/`TableNoteRefs`/`tableStyles`/`tableModifiers` (see [frontend.md](frontend.md) and [frontend/types.md](frontend/types.md)). No per-table Vue component exists.
- Literal additive Modifiers render as toggle buttons that add `amount` to their bucket when selected and remove it when toggled off. Literal multiplicative Modifiers render as toggle buttons that multiply the bucket by `factor` and divide it out when toggled off. Selected toggles expose `aria-pressed` and visible selected styling, with accessible names containing the entry label and contribution.
- Manual additive Modifiers render a signed-integer number input tied to the entry label and bucket. The input starts empty (contributing 0); empty, zero, or invalid input contributes 0; a non-zero integer contributes immediately to the additive bucket. The display value remains guidance only.
- Passive entries without contribution fields remain plain reference rows. Grid headers, cells, parts, rows, notes, styles, and rule links remain non-interactive reference content, with click-to-highlight grid row/column behavior preserved.
- When a Table declares buckets, a table-level summary above its blocks shows each bucket's total in declared order. Additive totals show their signed sum including 0; multiplicative totals show only when the product is not 1, hiding the identity 1 and using exact reduced rational notation such as `×2` or `×1/2`.
- A Clear action clears every selected literal Modifier, empties manual inputs, resets additive totals to 0, and resets multiplicative totals to identity 1 (hidden).
- Total changes are announced through a polite `aria-live` region. Modifier selection and manual input state is session-local component state, not persisted; it resets on Clear, when the displayed Table changes, when the System changes, on unmount, or when the Table content changes.
- Basic Tables have no cross-referencing, column resolution, conditional visibility, auto-selection, or rules evaluation. Retired `contexts`/`picker` metadata stays rejected.
- The ASL Tank Tool owns given-hit To Kill calculation from its independent static data (`tools/tank/lib/toKill.ts` and `tools/tank/lib/toKillTables.ts`), not from the Basic To Kill Table or a `to-hit` Game data record (see [frontend/asl-tank-tool.md](frontend/asl-tank-tool.md)). The Basic To Kill Table and Tank Tool static data are maintained independently from the same Chapter C PDF.
- ASL systems use system-wide rule numbering (`global_rule_numbers: true`), which also applies to their rule/table links and rulespace.

## Backend And Frontend Contract

- The backend validates the complete Basic Table schema during JSON import: envelope exact keys `slug`, `name`, `content`; kebab-case `slug` unique within the folder; non-empty `name`; and the full content schema above. Invalid schemas fail import with the file path, table slug, and field path, and roll back the import.

## ASL Local Table Data

- Table source files live in the local, gitignored ASL data folder under `backend/data/asl/tables/`: one pretty-printed JSON file per table, each containing one `{ slug, name, content }` object. The four expected Basic Table slugs are `ambush`, `ift`, `to-hit`, and `to-kill`, with current local files `ambush.json`, `ift.json`, `to-hit.json`, and `to-kill.json`:
  - `ambush.json` — A11.4 Ambush modifier list with an additive `drm` bucket and literal/manual additive Modifiers.
  - `ift.json` — A7 Infantry Fire Table matrix grid, notes, IFT FP modifiers with a multiplicative `fp` bucket (literal ×1/2, ×1/3, ×2, and ×3 rows; compound/conditional rows passive), and IFT DRM with an additive `drm` bucket.
  - `to-hit.json` — C3 base/range grids, C4/C5/C6 modifiers, notes, and rule links from Chapter C, with literal and manual-value additive Modifiers where printed; grid cells stay passive and the table computes no base or modified TH#, probability, condition, exclusion, or exception.
  - `to-kill.json` — C7 AP/APCR/APDS/HEAT listings, Case D charts, unarmored values, notes, and rule links from Chapter C, with selectable additive Modifiers where printed and no connection to the Tank Tool engine.
- Table source files are not committed to git; the local `backend/data/asl/index.json` points its core module `tables` key at the `tables` folder.
- The YAML table format, compiler, compilation command, production guard, and their tests are removed. Tables are authored directly as local JSON, with no comments, custom DSL, or design tool.

## Table Import Contract

- `import:game` and `GameImporter::execute()` refuse to run in production, reporting an error and failing before loading the import manifest or writing to the database; there is no override flag.
- `GameImportModuleProcessor` delegates table folders to `App\Services\Import\TableJsonLoader` and `App\Services\TableContentValidator`. Import reads every `*.json` file directly inside the declared tables folder (non-recursively) in sorted filename order and creates one Game data row per file, preserving authored content.
- A missing folder, an empty folder with no direct JSON table files, a malformed/invalid table schema, or duplicate table slugs across the folder throws a `DomainException`; `import:game` reports the error and rolls back the whole transaction. Schema errors include the file path, table slug, and field path.
- `ModuleDataImporter::importTables()` inserts the validated rows with the record's own `slug` and `name`; it does not alter authored content.
- Table JSON files in a folder belong to one module's tables folder; the ASL core module imports the local tables folder; `import:game data/asl --fresh --no-interaction` reports 547 vehicles, 248 ordnance, and 4 tables (`ambush`, `ift`, `to-hit`, `to-kill`) with the current local files.
- There is no table editor UI and no Draft Game data mutation schema validation; JSON import is the validation seam.

## Tests And Commands

- Backend: `backend/tests/Feature/Commands/TableImportTest.php` (temporary folders for sorted one-row-per-file import, non-recursive loading, missing/empty folder errors, duplicate slugs, invalid envelope/content/buckets/modifier/grid schemas, contribution rules, clear errors, and rollback), `backend/tests/Feature/Commands/ImportGameTest.php` (game import/table folder behavior), `backend/tests/Feature/Commands/ProductionGuardTest.php` (production refusal).
- Frontend: `tableSurface.spec.ts` (Basic Tables render grids/modifier lists/notes/rule links and Basic Table totals/controls), `tableModifiers.spec.ts` (additive/multiplicative totals, manual inputs, format/reduce helpers), `toHitTable.spec.ts` / `toKillTable.spec.ts` (`to-hit` / `to-kill` picker/search availability and generic Modifier presentation with placeholder fixtures), `gameTable.spec.ts` / `gridTable.spec.ts` (generic rendering and grid highlighting), `tablePicker.spec.ts` (active Basic Table search/selection).
- Frontend verification (from `frontend/`): `bunx vitest run`, `bun run type-check`, `bunx oxlint .`, `bunx eslint . --cache`.
- Backend verification: `docker exec olgur-workspace-1 composer test` (100% coverage, 100% type coverage, Pint, Rector, PHPStan).
- Local ASL import verification: `docker exec olgur-workspace-1 php artisan import:game data/asl --fresh --no-interaction` (expects 547 vehicles, 248 ordnance, 4 tables with the current local files).

## Key Files

- Validation/import: `backend/app/Services/TableContentValidator.php`, `backend/app/Services/Import/TableJsonLoader.php`, `backend/app/Services/Import/ModuleDataImporter.php`, `backend/app/Services/Import/GameImportModuleProcessor.php`, `backend/app/Models/GameDatum.php`
- Local ASL sources: `backend/data/asl/tables/ambush.json`, `backend/data/asl/tables/ift.json`, `backend/data/asl/tables/to-hit.json`, `backend/data/asl/tables/to-kill.json`, `backend/data/asl/index.json`
- Frontend table surface/types: `frontend/src/tools/table/types.ts`, `frontend/src/tools/table/components/GameTable.vue`, `ModifierListBlock.vue`, `GridBlock.vue`, `TableNoteRefs.vue`, `TableSurface.vue`, `frontend/src/tools/table/lib/tableModifiers.ts`, `frontend/src/tools/table/lib/tableStyles.ts`
- Tests: `backend/tests/Feature/Commands/TableImportTest.php`, `backend/tests/Feature/Commands/ImportGameTest.php`, `backend/tests/Feature/Commands/ProductionGuardTest.php`, `frontend/src/__tests__/tableSurface.spec.ts`, `tableModifiers.spec.ts`, `toHitTable.spec.ts`, `toKillTable.spec.ts`, `gameTable.spec.ts`, `gridTable.spec.ts`, `tablePicker.spec.ts`
