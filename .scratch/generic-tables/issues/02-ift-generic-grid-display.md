# 02: IFT display through the generic grid

**What to build:** The verified Infantry Fire Table authored from the authoritative PDFs and rendered as a display-only generic Table. The generic grid block supports multi-row sparse headers with spans, positional row cell arrays aligned to columns, typed cell values, note references, presentational colours/styles, rule links, row/column highlighting, and responsive horizontal scrolling. IFT modifiers that change FP and modifiers that change the DR are kept separate in the authored data and rendering.

**Blocked by:** 01 (`Generic Table foundation with end-to-end Ambush table`)

**Status:** ready-for-agent

- [ ] The generic grid block renders columns, multiple sparse header rows with row labels and `span` groups, positional row cells, row labels, and typed cell values; the IFT `A-P Minefields` header grouping renders with its span.
- [ ] Grid cells, headers, and modifier entries can reference notes by ID; note markers/text render through the existing popup/content path, and note/entry styles are presentational only.
- [ ] Rule tokens in labels, notes, and modifier text render as rule links; grid row/column highlighting works by stable row and column IDs.
- [ ] The converter/validator validates grid column/row IDs, cell-array length against columns, header column references and span bounds, note references, and rule tokens.
- [ ] A committed IFT YAML source verified against the authoritative PDFs contains all matrix cells, all annotation/header rows and spans, notes, and modifiers.
- [ ] IFT FP-modifying modifiers and DR-modifying modifiers are represented and rendered separately; they are not flattened into one undifferentiated list.
- [ ] The IFT renders completely in the table surface, including the matrix, notes, and both modifier groups; it remains display-only.
- [ ] IFT authoring and rendering tests use portable fixtures for generic behavior and verify the real IFT content shape; standard backend and frontend checks pass.
- [ ] No IFT-specific Vue component is added, and the content is not copied from `asl_tables.json` without PDF verification.
- [ ] IFT picker behavior and any numeric calculation remain out of scope.
