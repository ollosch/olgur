# 02: TEC F (DTO/Desert) and G (PTO) chart extraction

**What to build:** Extract the canonical F Desert/DTO and G PTO charts from the official PDFs into the TEC dataset, including legends and chart notes.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Extract **F. Desert Terrain Chart** from `backend/data/asl/PDF/tec_dto.pdf`: all 17 PDF rows (including `f-candelabra-trees` row 13.7 and corrected Broken Ground truck value), 16 columns, canonical printed labels/values, `crossRef`s (e.g. B9.6/B9.7/B14.7/B14.8/B12.7), flags, legend/notes lines, in PDF rule-number order.
- [ ] Extract **G. PTO Terrain Chart** from `backend/data/asl/PDF/tec_pto.pdf`: all 22 rows (Bamboo through Tetrahedron), 16 columns, printed cell text/multi-line variants, flags, legend lines, and the G.1 PTO conversion narrative as chart notes/legend text (display-only; no conversion behavior).
- [ ] Use stable `f-*`/`g-*` row IDs and chart `kind: 'dto'` / `'pto'`, titles from the PDFs. Preserve source comments/provenance in the data module. Do not derive PTO conversions or drop/merge rows.
- [ ] Add tests: F row count 17 and G row count 22, unique IDs, all cells present, chart kinds/titles/legends, spot checks for `f-candelabra-trees`, Broken Ground Truck `8 Br`, G Paddy/Beach/Jungle/Hut/Reef rows and markers.

## Testing

- Vitest pure tests validating F/G schema completeness, row counts, IDs, flags, and representative values/legends.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- PTO conversion behavior (only store/display narrative text).
- HTML-only rows not present in the official PDFs.
- UI/preferences/Super Search.
