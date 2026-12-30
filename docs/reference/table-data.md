# Table Data Reference

> **LLM REFERENCE — terse by design.** This guide documents the Basic Table `table` Game data payload, the ASL local JSON table folder/import contract (`ambush.json`, `ift.json`), and the Table surface. It complements [backend.md](backend.md) (generic Game data and import mechanics), [frontend.md](frontend.md), [frontend/ui-shell.md](frontend/ui-shell.md), and [frontend/asl-tank-tool.md](frontend/asl-tank-tool.md) (Table and Tank Tool surfaces).

## Basic Table Content Schema

A `table` Game datum stores `content` as `{ title, notes, buckets, blocks }` with those exact keys:

- `title` is a non-empty display string.
- `notes` have stable `id` and optional `marker` / `text` / `style`; a note defines marker or text.
- `buckets` are ordered `{ id, label, type }` declarations with unique kebab-case ids, non-empty labels, and `type: additive | multiplicative`. Bucket order is the display order of totals.
- Ordered `blocks` have stable `id`, `kind`, and `title`.
- Block kind `modifier_list`: ordered `columns` with `field: value | label` and `label` (both fields once, exactly two columns), plus `entries` with `id`, `label`, `value`, optional `refs` / `style`, and optional contribution fields.
- Modifier contributions are optional and mutually exclusive:
  - passive entry: no `bucket`, `amount`, `manual`, or `factor`.
  - literal additive Modifier: `bucket` referencing an additive bucket plus integer `amount`.
  - manual additive Modifier: `bucket` referencing an additive bucket plus `manual: true`.
  - literal multiplicative Modifier: `bucket` referencing a multiplicative bucket plus `factor: { numerator, denominator }` with both positive integers.
  - `bucket` is required whenever any contribution field is present and forbidden otherwise; contribution fields must match the referenced bucket type. Range/step-list `values` and legacy `contexts` / `picker` / `choice` / `quantity` / `options` / `per_unit` metadata are rejected.
- Block kind `grid`: `columns` as ordered column ids; sparse `header` rows with a row-header `label` that may be an empty string for a blank corner; `cells` with `col` / `value` / optional `span` / `style` / `refs`; and `rows` with stable `id` / `label` / positional `cells` aligned to `columns`, plus optional `refs` / `style`.
- Grid cells are scalars, `{ value, style?, refs? }` objects, or multi-part `{ parts: [{ key, value, style?, refs? }] }` objects with unique stable keys (e.g. C3 `black` / `red` Basic TH# values in generic fixtures).
- Header spans must stay in bounds, in column order, and non-overlapping.
- Note references use `refs` by note id; referenced note ids must exist. Styles use the supported presentation style names. Display strings may contain `{{L:…}}` / `{{A:…}}` tokens.
- Ids are unique where required: block ids, note ids, and grid row ids; grid column ids within a grid; modifier entry ids across the whole Table. Unknown keys are rejected at every level (`envelope`, content, notes, buckets, blocks, entries, factor, columns, grid header/rows/cells/parts).

## Backend And Frontend Contract

- The backend validates the complete Basic Table schema during JSON import: envelope exact keys `slug`, `name`, `content`; kebab-case `slug`; non-empty `name`; and the full content schema above. Invalid schemas fail import with the file path, table slug, and field path, and roll back the import.
- The frontend generic Table surface uses `GameTable`/`ModifierListBlock`/`GridBlock`/`TableNoteRefs`/`tableStyles` (see [frontend.md](frontend.md) and [frontend/types.md](frontend/types.md)).
- The ASL Tank Tool owns given-hit To Kill calculation from `tools/tank/lib/toKill.ts` and `tools/tank/lib/toKillTables.ts`, not from a generic Table or a `to-hit` GameDatum row (see [frontend/asl-tank-tool.md](frontend/asl-tank-tool.md)).
- ASL systems use system-wide rule numbering (`global_rule_numbers: true`), which also applies to their rule/table links and rulespace.

## ASL Local Table Data

- Table source files live in the local, gitignored ASL data folder under `backend/data/asl/tables/`: one pretty-printed JSON file per table, each containing one `{ slug, name, content }` object. Current local files are `ambush.json` (A11.4 Ambush modifier list plus additive `drm` bucket) and `ift.json` (A7 Infantry Fire Table grid, notes, IFT FP modifiers with multiplicative `fp` bucket, and IFT DRM with additive `drm` bucket).
- Table source files are not committed to git; the Basic Table slugs expected for ASL are `ambush`, `ift`, `to-hit`, and `to-kill` as their local files are authored.
- `backend/data/asl/index.json` points its core module `tables` key at the `tables` folder.

## Table Import Contract

- `import:game` and `GameImporter::execute()` refuse to run in production, reporting an error and failing before loading the import manifest or writing to the database; there is no override flag.
- `GameImportModuleProcessor` delegates table folders to `App\Services\Import\TableJsonLoader` and `App\Services\TableContentValidator`. Import reads every `*.json` file directly inside the declared tables folder (non-recursively) in sorted filename order and creates one Game data row per file, preserving authored content.
- A missing folder, an empty folder with no direct JSON table files, a malformed/invalid table schema, or duplicate table slugs across the folder throws a `DomainException`; `import:game` reports the error and rolls back the whole transaction. Schema errors include the file path, table slug, and field path.
- `ModuleDataImporter::importTables()` inserts the validated rows with the record's own `slug` and `name`; it does not alter authored content.
- Table JSON files in a folder belong to one module's tables folder; the ASL core module imports the local tables folder; `import:game data/asl --fresh --no-interaction` reports 547 vehicles, 248 ordnance, and 2 tables with the current local files.

## Tests And Commands

- Backend: `backend/tests/Feature/Commands/TableImportTest.php` (temporary folders for sorted one-row-per-file import, non-recursive loading, missing/empty folder errors, duplicate slugs, invalid envelope/content/buckets/modifier/grid schemas, contribution rules, clear errors, and rollback), `backend/tests/Feature/Commands/ImportGameTest.php` (game import/table folder behavior), `backend/tests/Feature/Commands/ProductionGuardTest.php` (production refusal).
- Frontend: `tableSurface.spec.ts` (Ambush/IFT generic reference tables render grids/modifier lists/notes/rule links), `gameTable.spec.ts` / `gridTable.spec.ts` (generic rendering).
- Commands: `docker exec olgur-workspace-1 php artisan import:game data/asl --fresh --no-interaction` (expects 547 vehicles, 248 ordnance, 2 tables with the current local files).

## Key Files

- Validation/import: `backend/app/Services/TableContentValidator.php`, `backend/app/Services/Import/TableJsonLoader.php`, `backend/app/Services/Import/ModuleDataImporter.php`, `backend/app/Services/Import/GameImportModuleProcessor.php`, `backend/app/Models/GameDatum.php`
- Local ASL sources: `backend/data/asl/tables/ambush.json`, `backend/data/asl/tables/ift.json`, `backend/data/asl/index.json`
- Frontend table surface/types: `frontend/src/tools/table/types.ts`, `frontend/src/tools/table/components/GameTable.vue`, `ModifierListBlock.vue`, `GridBlock.vue`, `TableNoteRefs.vue`, `frontend/src/tools/table/lib/tableStyles.ts`
- Tests: `backend/tests/Feature/Commands/TableImportTest.php`, `backend/tests/Feature/Commands/ImportGameTest.php`, `backend/tests/Feature/Commands/ProductionGuardTest.php`, `frontend/src/__tests__/tableSurface.spec.ts`, `frontend/src/__tests__/gameTable.spec.ts`, `frontend/src/__tests__/gridTable.spec.ts`
