# Table Data Reference

> **LLM REFERENCE — terse by design.** This guide documents the generic `table` Game data payload, optional context/picker metadata, the ASL table-source compilation/import contract (`ambush.yaml`, `ift.yaml`), and the tracked TypeScript To Hit data module. It complements [backend.md](backend.md) (generic Game data and import mechanics), [frontend.md](frontend.md), [frontend/ui-shell.md](frontend/ui-shell.md), and [frontend/asl-tank-tool.md](frontend/asl-tank-tool.md) (Table and Tank Tool surfaces).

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
- The frontend generic Table surface is reference-only and ignores/does not render any context or picker metadata; generic Table rendering (`GameTable`/`ModifierListBlock`/`GridBlock`/`TableNoteRefs`/`tableStyles`) is unchanged.
- The ASL Tank Tool owns unified To Hit and To Kill calculation from its tracked TypeScript module (`frontend/src/data/asl/toHitTable.ts`) and engines, not from a generic Table or a `to-hit` GameDatum row (see [frontend/asl-tank-tool.md](frontend/asl-tank-tool.md)).
- ASL systems use system-wide rule numbering (`global_rule_numbers: true`), which also applies to their rule/table links and rulespace.

## ASL Generic Table Sources And Compilation

- Tracked generic table source YAML lives in `backend/resources/tables/asl/*.yaml`: only `ambush.yaml` (A11.4 Ambush modifier list) and `ift.yaml` (A7 Infantry Fire Table grid plus separate notes, IFT FP Modifiers and IFT DRM modifier lists), both verified against the authoritative PDFs.
- `to-hit.yaml` and its imported `GameDatum` table were removed. The C3–C6 To Hit table is system-tool code in tracked TypeScript (`frontend/src/data/asl/toHitTable.ts`), not a generic Table.
- `App\Services\TableSourceCompiler` and `php artisan tables:compile [source] [--output=data/asl/asl_tables.json]` check only the YAML source envelope (mapping, allowed top-level keys, required `slug`/`name`/`title`/`blocks`, kebab-case slug, non-empty name, duplicate slug rejection).
- The compiler compiles source files/directories into canonical table JSON rows (`{ slug, name, content }` sorted by slug, stable key order, pretty-printed with trailing newline) at the ignored import artifact `backend/data/asl/asl_tables.json`. Default command output: `Compiled 2 table(s)` with slugs `['ambush', 'ift']`.
- `backend/data/asl/index.json` points its `tables` key at `asl_tables.json`. The generated JSON is not hand-edited.

## Tracked TypeScript To Hit Data (`frontend/src/data/asl/toHitTable.ts`)

Provenance: transcribed from `backend/data/asl/PDF/chapter_c_tables.pdf` (page 2, C3–C6 + legend), previously held in the removed `to-hit.yaml`. The module is imported directly by `frontend/src/lib/asl/tankToHit.ts` and the Tank Tool; it has no `GameDatum`/DB import path.

Shape overview:
- `TO_HIT_TABLE: ToHitTableData` with `meta`, `notes`, `c3`, `c4`, `entries`.
- `meta: ToHitRuleMeta`: rule citations (`basicThRuleRef` C.3.3, `areaTargetTypeRuleRef` C.3.3, `capturedRuleRef` C.5.8, `buttonedUpRuleRef` C.5.9, `deliberateImmobilizationNoteRuleRef` C.5.7.2) and structured limits (`caseGMaxRange: 6`, `caseNMinCaliberMm: 20`, `pointBlankOneHexRange: 1`, `pointBlankTwoHexRange: 2`).
- `notes`: map of table-note id → text (e.g. `na-area`, `latw`, `na-sw`, `na-non-mortar-sw`, `hull-hit`, `atr-mg-black`, `aerial`).
- `c3`: `rangeBands` (`columnId`, display `label`, numeric `min`/`max` — 0-6 through >54, final `max: null`) and `rows` keyed `vehicle` / `infantry` / `area`, each with `label`, `cells` (`{ black: number | null, red: number | null }` per band), `ruleRefs`, `noteRefs`.
- `c4`: same `rangeBands`; `triggers` (`ToHitC4TriggerRule`: `barrel` for `short`/`long`/`extraLong` guns with `minRangeExclusive: 12`, `ammo` for APCR/APDS and SMOKE, `maxCaliber` for ≤57mm/≤40mm); ordered `rows` with `id`, `label`, `values` (one integer per band), `ruleRefs`, `noteRefs`.
- `entries`: typed `ToHitTableEntry` union for C5/C6 cases, each with stable `id`, `source: 'C5' | 'C6'`, `caseId` (lettered case id, or `null` for the printed “other” C5/C6 modifiers), display `label`/`valueText` (display-only, never parsed), `ruleRefs`, `noteRefs`, and structured semantics:
  - `fixed` (`amount`, optional `perUnit`, `detail`, `noteText`, `detailRuleRef`),
  - `twoTier` (`values: { first, second }`, `alternateDetail`),
  - `caseAFirstHexspine` (`gunTypeValues { t, st, nt }`, `terrainMultiplier`, `terrainDetail`),
  - `caseAAdditionalHexspine` (`perHexspine`, `terrainMultiplier`, `terrainDetail`),
  - `caseCBoundingFirer` (`baseCaseEntryId`, `stabilizedIncrement`, `gunTypeIncrements { t, st, nt }`),
  - `subcase` (`baseCase`, `increment`),
  - `caseC4MotionFire` (`stabilizedIncrement`, `stabilizedDetail`, `unstabilized: { mode: 'doubleLowerDr', drm, detail, warning }`),
  - `caseLPointBlank` (`oneHex` / `twoHex` `{ amount, detail }`),
  - `caseNAcquired` (`levels { '-1', '-2' }`, `minCaliberMm`),
  - `casePTargetSize` (`bounds { min, max }`),
  - `inputDriven` (`input: 'tem' | 'hindrance'`).
- C5/C6 “other” entries (`caseId: null`, `source` C5 for firer modifiers, C6 for target modifiers): C5 `overstacked` (fixed +1, `perUnit`, A.5.1.2, note `latw`), `encircled` (fixed +1, A.7.7, `latw`), `cx` (fixed +1, A.4.5.1), `spotted-fire` (fixed +2, C.9.3.1), `bypass-tca-change` (fixed +1, D.2.3.2.1), `bypass-tca-equal` (`caseAFirstHexspine` with Case A `gunTypeValues { t:1, st:2, nt:3 }`, `terrainMultiplier: 2`/`terrainDetail`, ruleRefs D.2.3.2.1 + C.5.1; engine uses T/ST/NT first-hexspine value, doubles for firer in woods/building/rubble, and excludes it when Case N applies), `stun` (fixed +1, `perUnit`, D.5.3.4/G.12.1.1.1/G.14.3.3, label includes KGP SSR12), `firer-in-ocean-heavy-surf` (fixed +1, G.13.4.4.5, `latw`), `leadership` (fixed −1 base one-leader DRM with `detail` explaining `+x`/A.7.5.3.1); C6 `vs-overstacked-personnel` (fixed −1, `perUnit`, A.5.1.3.1, notes `aerial`/`latw`), `vs-motorcyclist` (fixed −1, D.15.5, `aerial`/`latw`), `vs-cavalry` (fixed −2, A.13.5, `aerial`/`latw`), `aerial-upper-cliff-cave` (fixed +1 per level, `perUnit`, G.11.8.6, note `aerial`, `detail` states +1 per level above Base/Crest Level), `vs-wading-vehicle` (fixed +2, G.13.4.2.2, `aerial`/`latw`), `target-in-ocean-heavy-surf` (fixed +1, G.13.4.4.5, `latw`). Engine applies C5 other entries after Case I and before Case J and C6 other entries after Case R, both with `origin: 'manual'` and `caseId: null`.
- Engine values and citations come from these structured fields; display labels/value text are presentation-only. Missing structured range bands, C3/C4 rows, C4 cells, or entries produce clear unavailable warnings; there is no display-prose parser and no fallback rule-ref map.

## Table Import Contract

- `ModuleDataImporter::importTables()` requires each table row's `content` to be an array before inserting and throws `DomainException` (`Invalid table "<slug>": content must be an array.`) otherwise, so `import:game` rolls back the transaction instead of storing an invalid row.
- It trusts the nested table JSON and rule-token syntax while the generic table schema is unsettled; server-side table-content validation is removed until that schema is fixed.
- Table JSON may contain multiple modules' tables. The ASL core module imports the two compiled generic tables; `import:game data/asl --fresh --no-interaction` reports 547 vehicles, 248 ordnance, and 2 tables.

## Tests And Commands

- Compiler/import backend: `backend/tests/Feature/TableSourceCompilerTest.php` (committed Ambush/IFT compile to canonical JSON, directory sorting, optional context/picker canonicalization, invalid source errors, nested table JSON accepted without content validation, `tables:compile` default writes 2 tables `ambush`/`ift` and custom output), `backend/tests/Feature/Commands/ImportGameTest.php` (game import/tables behavior).
- Frontend: `frontend/src/__tests__/tankToHit.spec.ts` (structured TS range bands/C3/C4/C5/C6 data, display-prose mutation isolation, missing structured data errors, no fallback rule refs), `tableSurface.spec.ts` (Ambush/IFT generic reference tables render grids/modifier lists/notes/rule links without helper/picker UI), `gameTable.spec.ts` / `gridTable.spec.ts` (generic rendering).
- Commands: `docker exec olgur-workspace-1 php artisan tables:compile` (expects `Compiled 2 table(s)`), `docker exec olgur-workspace-1 php artisan import:game data/asl --fresh --no-interaction` (expects 547 vehicles, 248 ordnance, 2 tables).

## Key Files

- Schema/compiler: `backend/app/Services/TableSourceCompiler.php`, `backend/app/Console/Commands/CompileTables.php`, `backend/app/Services/ModuleDataImporter.php`, `backend/app/Models/GameDatum.php`
- Generic ASL sources: `backend/resources/tables/asl/ambush.yaml`, `backend/resources/tables/asl/ift.yaml`
- Tracked To Hit data: `frontend/src/data/asl/toHitTable.ts` (engine consumer `frontend/src/lib/asl/tankToHit.ts`)
- Import artifact: `backend/data/asl/asl_tables.json`, `backend/data/asl/index.json`
- Frontend table surface/types: `frontend/src/types/table.ts`, `frontend/src/components/game-data/GameTable.vue`, `ModifierListBlock.vue`, `GridBlock.vue`, `TableNoteRefs.vue`, `frontend/src/lib/tableStyles.ts`
- Tests: `backend/tests/Feature/TableSourceCompilerTest.php`, `backend/tests/Feature/Commands/ImportGameTest.php`, `frontend/src/__tests__/tankToHit.spec.ts`, `frontend/src/__tests__/tableSurface.spec.ts`, `frontend/src/__tests__/gameTable.spec.ts`, `frontend/src/__tests__/gridTable.spec.ts`
