# 03: To Hit table source and generic display

**What to build:** The verified ASL To Hit table authored as one generic Table from the authoritative PDFs, displayed through the generic grid and modifier-list blocks. The source contains the C3 matrix, C4 content, C5/C6 modifier blocks, notes/colours/references, table-level context inputs, and validated picker metadata needed by the later helper. This ticket delivers display and authoring validation only; picking and probability calculation arrive in ticket 04.

**Blocked by:** 02 (`IFT display through the generic grid`)

**Status:** resolved

- [x] A committed To Hit YAML source verified against the authoritative PDFs defines one Table containing C3, C4, C5, and C6 as display blocks in one document; chapter labels are content, not separate tables.
- [x] The generic grid and typed cell representation display the C3 black/red Basic TH# values and the C4 range-band matrix clearly; notes/colours/references and rule tokens render as in ticket 02.
- [x] C5/C6 modifier blocks display their labels, values, notes, and effect context; picker metadata is authored and validated but not yet interactive.
- [x] The source declares the table-level context inputs needed by the picker (at minimum target type, range band/range, TH colour, and any shared inputs needed for C4/C5/C6 values) with typed choices or numeric inputs.
- [x] Picker metadata validates fixed/choice/quantity/context-lookup entries, their integer values, context references, and note references; invalid metadata fails conversion.
- [x] The complete To Hit table opens in the table surface and renders all blocks display-only; chapter section ordering and headings are clear.
- [x] Generic renderer/validator tests cover the new shapes using portable fixtures, and the actual To Hit source is checked against the PDFs; standard backend and frontend checks pass.
- [x] No per-table component or To Hit-specific kind is introduced.
- [x] Interactive controls, totals, and hit probability remain out of scope until ticket 04.

## Comments

Delivered `backend/resources/tables/asl/to-hit.yaml` as one `to-hit` Table with C3 (grid, multi-part black/red cells), C4 (grid with picker-capable rows), C5 and C6 (modifier lists), legend notes/styles, rule links, and table-level contexts (`target-type`, `range-band` with min/max bounds for hex-range mapping, `th-color`, `turret-type`).

Contract additions: optional top-level `contexts` (choice with `value`/`label`/optional `min`/`max`, or number with optional `min`/`max`); optional `picker` metadata (`fixed`, `choice` options, `quantity` per_unit, `context_lookup` requiring a choice context, with `values` on modifier entries and grid-cell lookup on grid rows); grid rows optional `refs`/`style`/`picker`; grid cells support stable-key multi-part objects `{ parts: [{ key, value, style?, refs? }] }`. Compiler validates/canonicalises all of it and fails clearly on invalid metadata. To Hit adaptations: C3 cells key parts `black`/`red` with red presentation styles (Area row red-only); C4 rows use `context_lookup` by `range-band` against their row cells without duplicating values; C5 Case A split into first-hexspine context lookup (`turret-type`) plus additional-hexspine quantity; Case C/C1/C2 use choice variants with total integer contributions; C4 motion-fire (`lower dr ×2`), `bypass-tca-equal`, and `Leadership +x` stay display-only.

Checks: backend `composer lint`, `composer test` (100% coverage/type coverage, PHPStan/Rector/Pint clean), `php artisan tables:compile` (3 tables: ambush, ift, to-hit); frontend `bunx vitest run` (89 files, 1090 tests), `bun run type-check`, `bun run lint`.

Remaining concerns: ticket 04 must interpret choice `min`/`max` to map entered hex range to `range-band`, read C3 cell part keys matching `th-color`, and resolve C4 grid-row `context_lookup` cells by `range-band`; the picker UI/interactivity/totals/probability are intentionally still unbuilt.
