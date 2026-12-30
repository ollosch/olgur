# Table Data Reference

> **LLM REFERENCE — terse by design.** This guide documents the generic `table` Game data payload, optional context/picker metadata, and the ASL table-source compilation/import contract (`ambush.yaml`, `ift.yaml`). It complements [backend.md](backend.md) (generic Game data and import mechanics), [frontend.md](frontend.md), [frontend/ui-shell.md](frontend/ui-shell.md), and [frontend/asl-tank-tool.md](frontend/asl-tank-tool.md) (Table and Tank Tool surfaces).

## Generic Table Content Schema

A `table` Game datum stores `content` as `{ title, notes, blocks }` with optional top-level `contexts`:

- `notes` have stable `id` and optional `marker` / `text` / `style`.
- Ordered `blocks` have stable `id`, `kind`, and `title`.
- Block kind `modifier_list`: ordered `columns` with `field: value | label` and `label`, plus `entries` with `id`, `label`, `value`, optional `refs` / `style` / `picker`.
- Block kind `grid`: `columns` as ordered column ids; sparse `header` rows with a row-header `label` that may be an empty string for a blank corner; `cells` with `col` / `value` / optional `span` / `style` / `refs`; and `rows` with stable `id` / `label` / positional `cells` aligned to `columns`, plus optional `refs` / `style` / `picker`.
- Grid cells are scalars, `{ value, style?, refs? }` objects, or multi-part `{ parts: [{ key, value, style?, refs? }] }` objects with unique stable keys (e.g. C3 `black` / `red` Basic TH# values in generic fixtures).
- Header spans must stay in bounds, in column order, and non-overlapping.
- Note references use `refs` by note id; styles are presentation-only; display strings may contain `{{L:…}}` / `{{A:…}}` tokens.

Table-level `contexts` are optional picker schema:

- `{ id, label, type: 'choice', choices: [{ value, label, min?, max? }] }` or `{ id, label, type: 'number', min?, max? }`.
- Choice values are stable kebab-case ids. Optional `min`/`max` bounds let a numeric entry map to a range band.
- When any choice defines bounds, every choice must define `min`, non-final choices must define `max`, and bounded ranges must be ascending, contiguous, and non-overlapping (only the final choice may omit `max` for an open-ended range).

Picker metadata is opt-in on modifier entries and grid rows:

- `{ type: 'fixed', value: int }`
- `{ type: 'choice', options: [{ id, label, value: int }] }`
- `{ type: 'quantity', per_unit: int }`
- `{ type: 'context_lookup', context, values? }`

Context lookups reference a choice context. Modifier entries supply `values` mapping every choice value to an integer, while a grid row omits `values` and reads the integer cell in the column named by each context choice.

## Backend And Frontend Contract

- The backend compiler retains support for the optional context and picker fields (used by synthetic fixtures/tests and available for future tables), but the committed ASL table sources (`ambush.yaml`, `ift.yaml`) are plain reference tables with no contexts/pickers.
- Server-side table-content validation is removed until the generic table schema is settled: `importTables()` only requires each row's `content` to be an array.
- The frontend generic Table surface is reference-only and ignores/does not render any context or picker metadata; generic Table rendering (`GameTable`/`ModifierListBlock`/`GridBlock`/`TableNoteRefs`/`tableStyles`) ignores context/picker metadata.
- The ASL Tank Tool owns given-hit To Kill calculation from `tools/tank/lib/toKill.ts` and `tools/tank/lib/toKillTables.ts`, not from a generic Table or a `to-hit` GameDatum row (see [frontend/asl-tank-tool.md](frontend/asl-tank-tool.md)).
- ASL systems use system-wide rule numbering (`global_rule_numbers: true`), which also applies to their rule/table links and rulespace.

## ASL Generic Table Sources And Compilation

- Tracked generic table source YAML lives in `backend/resources/tables/asl/*.yaml`: only `ambush.yaml` (A11.4 Ambush modifier list) and `ift.yaml` (A7 Infantry Fire Table grid plus separate notes, IFT FP Modifiers and IFT DRM modifier lists), both verified against the authoritative PDFs.
- `to-hit.yaml` and its imported `GameDatum` table were removed, and the former tracked TypeScript To Hit data/engine were removed from the Tank Tool per ADR-0003. The To Hit table is not a generic Table yet; it is planned as a basic semi-smart Table in the table-model work.
- `App\Services\TableSourceCompiler` and `php artisan tables:compile [source] [--output=data/asl/asl_tables.json]` check only the YAML source envelope (mapping, allowed top-level keys, required `slug`/`name`/`title`/`blocks`, kebab-case slug, non-empty name, duplicate slug rejection). `tables:compile` refuses to run when the application environment is `production`: it prints an error and exits non-zero before reading sources or writing output; there is no override flag.
- The compiler compiles source files/directories into canonical table JSON rows (`{ slug, name, content }` sorted by slug, stable key order, pretty-printed with trailing newline) at the ignored import artifact `backend/data/asl/asl_tables.json`. Default command output: `Compiled 2 table(s)` with slugs `['ambush', 'ift']`.
- `backend/data/asl/index.json` points its `tables` key at `asl_tables.json`. The generated JSON is not hand-edited.

## Table Import Contract

- `import:game` and `GameImporter::execute()` refuse to run in production, reporting an error and failing before loading the import manifest or writing to the database; there is no override flag.
- `ModuleDataImporter::importTables()` requires each table row's `content` to be an array before inserting and throws `DomainException` (`Invalid table "<slug>": content must be an array.`) otherwise, so `import:game` rolls back the transaction instead of storing an invalid row.
- It trusts the nested table JSON and rule-token syntax while the generic table schema is unsettled; server-side table-content validation is removed until that schema is fixed.
- Table JSON may contain multiple modules' tables. The ASL core module imports the two compiled generic tables; `import:game data/asl --fresh --no-interaction` reports 547 vehicles, 248 ordnance, and 2 tables.

## Tests And Commands

- Compiler/import backend: `backend/tests/Feature/TableSourceCompilerTest.php` (committed Ambush/IFT compile to canonical JSON, directory sorting, optional context/picker canonicalization, invalid source errors, nested table JSON accepted without content validation, `tables:compile` default writes 2 tables `ambush`/`ift` and custom output), `backend/tests/Feature/Commands/ImportGameTest.php` (game import/tables behavior).
- Frontend: `tableSurface.spec.ts` (Ambush/IFT generic reference tables render grids/modifier lists/notes/rule links without helper/picker UI), `gameTable.spec.ts` / `gridTable.spec.ts` (generic rendering).
- Commands: `docker exec olgur-workspace-1 php artisan tables:compile` (expects `Compiled 2 table(s)`), `docker exec olgur-workspace-1 php artisan import:game data/asl --fresh --no-interaction` (expects 547 vehicles, 248 ordnance, 2 tables).

## Key Files

- Schema/compiler: `backend/app/Services/TableSourceCompiler.php`, `backend/app/Console/Commands/CompileTables.php`, `backend/app/Services/Import/ModuleDataImporter.php`, `backend/app/Models/GameDatum.php`
- Generic ASL sources: `backend/resources/tables/asl/ambush.yaml`, `backend/resources/tables/asl/ift.yaml`
- Import artifact: `backend/data/asl/asl_tables.json`, `backend/data/asl/index.json`
- Frontend table surface/types: `frontend/src/tools/table/types.ts`, `frontend/src/tools/table/components/GameTable.vue`, `ModifierListBlock.vue`, `GridBlock.vue`, `TableNoteRefs.vue`, `frontend/src/tools/table/lib/tableStyles.ts`
- Tests: `backend/tests/Feature/TableSourceCompilerTest.php`, `backend/tests/Feature/Commands/ImportGameTest.php`, `frontend/src/__tests__/tableSurface.spec.ts`, `frontend/src/__tests__/gameTable.spec.ts`, `frontend/src/__tests__/gridTable.spec.ts`
