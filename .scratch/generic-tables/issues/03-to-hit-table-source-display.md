# 03: To Hit table source and generic display

**What to build:** The verified ASL To Hit table authored as one generic Table from the authoritative PDFs, displayed through the generic grid and modifier-list blocks. The source contains the C3 matrix, C4 content, C5/C6 modifier blocks, notes/colours/references, table-level context inputs, and validated picker metadata needed by the later helper. This ticket delivers display and authoring validation only; picking and probability calculation arrive in ticket 04.

**Blocked by:** 02 (`IFT display through the generic grid`)

**Status:** ready-for-agent

- [ ] A committed To Hit YAML source verified against the authoritative PDFs defines one Table containing C3, C4, C5, and C6 as display blocks in one document; chapter labels are content, not separate tables.
- [ ] The generic grid and typed cell representation display the C3 black/red Basic TH# values and the C4 range-band matrix clearly; notes/colours/references and rule tokens render as in ticket 02.
- [ ] C5/C6 modifier blocks display their labels, values, notes, and effect context; picker metadata is authored and validated but not yet interactive.
- [ ] The source declares the table-level context inputs needed by the picker (at minimum target type, range band/range, TH colour, and any shared inputs needed for C4/C5/C6 values) with typed choices or numeric inputs.
- [ ] Picker metadata validates fixed/choice/quantity/context-lookup entries, their integer values, context references, and note references; invalid metadata fails conversion.
- [ ] The complete To Hit table opens in the table surface and renders all blocks display-only; chapter section ordering and headings are clear.
- [ ] Generic renderer/validator tests cover the new shapes using portable fixtures, and the actual To Hit source is checked against the PDFs; standard backend and frontend checks pass.
- [ ] No per-table component or To Hit-specific kind is introduced.
- [ ] Interactive controls, totals, and hit probability remain out of scope until ticket 04.
