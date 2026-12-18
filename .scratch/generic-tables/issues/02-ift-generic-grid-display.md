# 02: IFT display through the generic grid

**What to build:** The verified Infantry Fire Table authored from the authoritative PDFs and rendered as a display-only generic Table. The generic grid block supports multi-row sparse headers with spans, positional row cell arrays aligned to columns, typed cell values, note references, presentational colours/styles, rule links, row/column highlighting, and responsive horizontal scrolling. IFT modifiers that change FP and modifiers that change the DR are kept separate in the authored data and rendering.

**Blocked by:** 01 (`Generic Table foundation with end-to-end Ambush table`)

**Status:** resolved

- [x] The generic grid block renders columns, multiple sparse header rows with row labels and `span` groups, positional row cells, row labels, and typed cell values; the IFT `A-P Minefields` header grouping renders with its span.
- [x] Grid cells, headers, and modifier entries can reference notes by ID; note markers/text render through the existing popup/content path, and note/entry styles are presentational only.
- [x] Rule tokens in labels, notes, and modifier text render as rule links; grid row/column highlighting works by stable row and column IDs.
- [x] The converter/validator validates grid column/row IDs, cell-array length against columns, header column references and span bounds, note references, and rule tokens.
- [x] A committed IFT YAML source verified against the authoritative PDFs contains all matrix cells, all annotation/header rows and spans, notes, and modifiers.
- [x] IFT FP-modifying modifiers and DR-modifying modifiers are represented and rendered separately; they are not flattened into one undifferentiated list.
- [x] The IFT renders completely in the table surface, including the matrix, notes, and both modifier groups; it remains display-only.
- [x] IFT authoring and rendering tests use portable fixtures for generic behavior and verify the real IFT content shape; standard backend and frontend checks pass.
- [x] No IFT-specific Vue component is added, and the content is not copied from `asl_tables.json` without PDF verification.
- [x] IFT picker behavior and any numeric calculation remain out of scope.

## Comments

Delivered generic grid rendering and the verified IFT source.

- Authored committed `backend/resources/tables/asl/ift.yaml` from the authoritative page 1 PDF: 11 FP columns (`fp1`–`fp36`), 5 sparse header rows (including the unlabeled annotation rows and `A-P Minefields` span `3` from `fp6` through `fp12`), all 16 DR rows/cells, 23 table notes (marker notes, footnote letters `a`–`f`, asterisk exceptions, canister note), and separate `fp-modifiers` (32 entries) and `drm` (30 entries) modifier list blocks. Matrix note markers are note refs by ID; rule references use existing `asl_rules.json` rule numbers with printed labels; marker/footnote styles are presentation-only. `Set DC`, `Defender’s TEM`, and `Thrown DC` special annotations are preserved in the modifier data.
- Extended `TableContentValidator` to allow a blank grid header row label for unlabeled corner cells; existing validation already covered column/row IDs, cell lengths, header column refs/order/span bounds/overlap, note refs, and rule tokens.
- Added generic `GridBlock.vue` and shared `TableNoteRefs.vue`; `GameTable.vue` now renders both `grid` and `modifier_list` blocks through generic components. Grid supports sparse multi-row headers with row labels and `colspan` spans, typed scalar/object cells, note markers in headers/cells/entries, rule-link rendering with module context, click-to-toggle row/column highlighting by stable row/column IDs, and `overflow-x-auto` scrolling. Notes list preserves marker colors while note text stays content-colored. No IFT-specific Vue component was added.
- Tables picker can find IFT by name (`Infantry`) and opens it in the shared table surface (tested end to end with SystemView); Ambush remains supported and the compiled artifact lists `ambush` + `ift`.
- Checks run and passing: backend `composer lint`, `composer test` (100% coverage/type coverage, Pint/Rector/PHPStan clean); frontend `bunx vitest run` (89 files, 1087 tests), `bun run type-check`, `bun run lint`; `php artisan tables:compile` regenerated ignored `backend/data/asl/asl_tables.json` with 2 tables. Branch remains `dev`; no git write commands were run; changes are uncommitted for review.

Remaining concerns:

- Modifier list sub-bullet conditions are represented as separate flat entries that repeat the parent value (e.g. `×1/2` / `-2`) so all printed conditions and footnote refs remain visible with the current flat `modifier_list` schema. A future schema extension could group sub-bullets under a parent row for picker metadata.
- Footnote letters and asterisk marker positions are modeled as entry-level `refs` (markers rendered after labels rather than attached to individual value/token positions); semantics and note text are present, but exact inline placement is approximate.
- `F7.4` / `F11.6` rule references parse validly but those F-chapter rules are absent from the current `asl_rules.json` fixture, so they render as unavailable links until those rules exist.
- IFT remains display-only; picker metadata, FP/DR interaction, and numeric calculations are still out of scope for ticket 04.

Review fix: `GridBlock.vue` now lays out sparse header cells by column id, inserting empty `aria-hidden` filler `th` cells for unoccupied columns (leading, between, covered, and trailing) so header cells stay aligned with their referenced columns while honoring `colspan` spans. Added a portable generic fixture test for gaps/trailing fillers and IFT end-to-end assertions for the annotation-row alignment and `A-P Minefields` span; frontend checks rerun.

Review fix 2: column highlighting now marks all header rows' cells/fillers whose column coverage includes the active column (including spanned header cells) via `data-grid-col-selected` and highlight classes, alongside body cells; portable grid tests assert header/filler highlight and unhighlight. Shared block selected-total footer extracted to `BlockPickerTotal.vue`; unused `sumBlockPicker` export removed; stale docs corrected.
