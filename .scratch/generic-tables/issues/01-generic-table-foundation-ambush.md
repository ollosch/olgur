# 01: Generic Table foundation with end-to-end Ambush table

**What to build:** One committed YAML source for the Ambush table and a complete generic Table path from validated authoring source through `game_data` into a minimal reachable table surface. The generic Table content contract supports a title, top-level notes, and ordered blocks; the first blocks are a display-only modifier list and the grid shape needed by later tables. The Ambush content is verified against the authoritative PDFs, not the unverified generated JSON.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] A generic Table content contract exists with a display title, top-level notes, and ordered blocks; notes have stable IDs and optional marker/text/style, and cells/entries reference notes by ID rather than embedding markers.
- [ ] The first block kinds (`modifier_list` and `grid`) have stable IDs and self-describing shapes; no table-specific `kind` or per-table renderer is introduced.
- [ ] A committed compact YAML source for Ambush is authored from the authoritative PDFs and contains its title, entries, notes (if any), and display value; it does not rely on `asl_tables.json`.
- [ ] A committed converter/validator compiles the YAML source to canonical table JSON, validates IDs, note references, rule tokens, and block structure, and fails clearly on invalid input.
- [ ] Generated table JSON remains an import artifact and is not hand-edited.
- [ ] The importer structurally validates generic Table content before storing it and rejects malformed content; valid Ambush content imports into `game_data`.
- [ ] A generic frontend modifier-list renderer displays title, column labels, entry labels/values, note markers/references, presentational styles, and rule tokens via the existing rule-link renderer.
- [ ] A minimal reachable table surface lets a user open the imported Ambush table end to end; final table navigation/search/bookmark architecture remains out of scope.
- [ ] Backend and frontend tests cover the converter/validator, import acceptance and rejection, rule-link/note rendering, and opening Ambush through the minimal surface.
- [ ] Final placement of the table surface, picker behavior, interactive tables, and other block kinds are not decided or implemented here.
- [ ] Standard backend and frontend checks pass.
