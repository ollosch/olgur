# Table Data Reference

> **LLM REFERENCE — terse by design.** This guide documents the generic `table` Game data payload, optional context/picker metadata, and the ASL table-source compilation and import contract. It complements [backend.md](backend.md) (generic Game data and import mechanics), [frontend.md](frontend.md) and [frontend/asl-tank-tool.md](frontend/asl-tank-tool.md) (Table and Tank Tool surfaces).

## Generic Table Content Schema

A `table` Game datum stores `content` as `{ title, notes, blocks }` with optional top-level `contexts`:

- `notes` have stable `id` and optional `marker` / `text` / `style`.
- Ordered `blocks` have stable `id`, `kind`, and `title`.
- Block kind `modifier_list`: ordered `columns` with `field: value | label` and `label`, plus `entries` with `id`, `label`, `value`, optional `refs` / `style` / `picker`.
- Block kind `grid`: `columns` as ordered column ids; sparse `header` rows with a row-header `label` that may be an empty string for a blank corner; `cells` with `col` / `value` / optional `span` / `style` / `refs`; and `rows` with stable `id` / `label` / positional `cells` aligned to `columns`, plus optional `refs` / `style` / `picker`.
- Grid cells are scalars, `{ value, style?, refs? }` objects, or multi-part `{ parts: [{ key, value, style?, refs? }] }` objects with unique stable keys (e.g. C3 `black` / `red` Basic TH# values).
- Header spans must stay in bounds, in column order, and non-overlapping.
- Note references use `refs` by note id; styles are presentation-only; display strings may contain `{{L:…}}` / `{{A:…}}` tokens.

Table-level `contexts` are picker inputs:

- `{ id, label, type: 'choice', choices: [{ value, label, min?, max? }] }` or `{ id, label, type: 'number', min?, max? }`.
- Choice values are stable kebab-case ids. Optional `min`/`max` bounds let a numeric entry map to a range band (e.g. the To Hit `range-band` context).
- When any choice defines bounds, every choice must define `min`, non-final choices must define `max`, and bounded ranges must be ascending, contiguous, and non-overlapping (only the final choice may omit `max` for an open-ended range).

Picker metadata is opt-in on modifier entries and grid rows:

- `{ type: 'fixed', value: int }`
- `{ type: 'choice', options: [{ id, label, value: int }] }`
- `{ type: 'quantity', per_unit: int }`
- `{ type: 'context_lookup', context, values? }`

Context lookups reference a choice context. Modifier entries supply `values` mapping every choice value to an integer, while a grid row omits `values` and reads the integer cell in the column named by each context choice (C4 rows use `range-band` without duplicating values).

## Backend And Frontend Contract

- The backend compiler retains support for the optional context and picker fields (used by synthetic fixtures/tests and available for future tables), but the committed ASL table sources are plain reference tables.
- Server-side table-content validation is removed until the generic table schema is settled.
- The frontend generic Table surface is reference-only and ignores/does not render any context or picker metadata.
- The ASL Tank Tool owns To Hit calculation from its tracked TypeScript module (`frontend/src/data/asl/toHitTable.ts`), not from a generic Table (see [frontend/asl-tank-tool.md](frontend/asl-tank-tool.md)).
- ASL systems use system-wide rule numbering (`global_rule_numbers: true`), which also applies to their rule/table links and rulespace.

## ASL Table Sources And Compilation

- Tracked table source YAML lives in `backend/resources/tables/asl/*.yaml`: `ambush.yaml` and `ift.yaml`, both verified against the authoritative PDFs.
- IFT includes the grid matrix, notes, and separate IFT FP Modifiers / IFT DRM modifier lists.
- The C3–C6 To Hit table lives in tracked TypeScript (`frontend/src/data/asl/toHitTable.ts`) with structured engine values, display labels/notes, and rule citations; `to-hit.yaml` and its imported GameDatum table were removed. The compiler still supports optional contexts/picker metadata.
- `App\Services\TableSourceCompiler` and `php artisan tables:compile [source] [--output=data/asl/asl_tables.json]` check only the YAML source envelope (mapping, allowed top-level keys, required `slug`/`name`/`title`/`blocks`, kebab-case slug, non-empty name).
- The compiler compiles source files/directories into canonical table JSON rows (`{ slug, name, content }` sorted by slug, stable key order, pretty-printed with trailing newline) at the ignored import artifact `backend/data/asl/asl_tables.json`.
- `backend/data/asl/index.json` points its `tables` key there. The generated JSON is not hand-edited.

## Table Import Contract

- `ModuleDataImporter::importTables()` requires each table row's `content` to be an array before inserting and throws `DomainException` (`Invalid table "<slug>": content must be an array.`) otherwise, so `import:game` rolls back the transaction instead of storing an invalid row.
- It trusts the nested table JSON and rule-token syntax while the generic table schema is unsettled; server-side table-content validation is removed until that schema is fixed.
- Table JSON may contain multiple modules' tables.

## Key Files

- Schema/compiler: `backend/app/Services/TableSourceCompiler.php`, `backend/app/Console/Commands/CompileTables.php`, `backend/app/Services/ModuleDataImporter.php`, `backend/app/Models/GameDatum.php`
- ASL sources: `backend/resources/tables/asl/ambush.yaml`, `backend/resources/tables/asl/ift.yaml`
- To Hit static data: `frontend/src/data/asl/toHitTable.ts`
- Import artifact: `backend/data/asl/asl_tables.json`, `backend/data/asl/index.json`
- Frontend table surface/types: `frontend/src/types/table.ts`, `frontend/src/components/game-data/GameTable.vue`, `frontend/src/components/game-data/ModifierListBlock.vue`, `frontend/src/components/game-data/GridBlock.vue`, `frontend/src/lib/tableStyles.ts`
