# 01: TEC data schema and canonical base (B) chart extraction

**What to build:** The tracked TEC static dataset schema and the canonical B Terrain Chart extracted from the official PDF, with validation tests.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Create `frontend/src/types/terrainChart.ts` (or matching types) and `frontend/src/data/asl/terrainEffectsChart.ts` (or JSON + typed loader) implementing the spec schema: version, 16 column definitions/groups/defaults, chart objects, row `id`/`rule`/`label`/`crossRef`/`flags`/`cells`, legends/notes.
- [ ] Extract the canonical **B. Terrain Chart** from `backend/data/asl/PDF/tec.pdf` (official source; HTML only as helper): 49 PDF top-level rows in rule-number PDF order, all 16 columns, printed cell text with multi-line/bracket/brace values preserved, concealment/rallyDrm flags, legend/notes lines. Use stable `b-*` row IDs and `b-` prefix conventions.
- [ ] Avoid silently merging HTML-only/PDF-only rows; record any known HTML↔PDF differences in a short comment or data provenance note so review can spot edition changes.
- [ ] Add schema/data validation tests: 16 columns and IDs, unique row IDs per chart, every B row has cells for every column, required fields, flag/legend presence, row count 49, and spot checks for representative rows (Open Ground, Brush, Railroads, Prepared Fire Zone, Debris, Entrenchment, Wreck, Vineyard values).

## Testing

- Vitest pure tests validating schema shape, 16 columns, B row count/ordering/IDs, cell completeness, and representative canonical cell values/flags.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- F and G chart extraction (ticket 02).
- UI, preferences, and Super Search integration.
- Converting to backend game data.
