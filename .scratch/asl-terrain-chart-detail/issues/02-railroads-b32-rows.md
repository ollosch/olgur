# 02: Add B32 Railroad Movement Costs rows to the TEC dataset

**What to build:** Extract the B32 Railroad Movement Costs Chart from `backend/data/asl/PDF/railroads_smoke_oritinal_DR_kindling.pdf` into the B chart rows and legend.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Using the official PDF (canonical; HTML helper only), replace the single merged B rule 32 Railroads row in `frontend/src/data/asl/terrainEffectsChart.ts` with four rows: GLRR, EmRR, ElRR, SuRR. Keep rule `32.`, chart B, shared fields from the old Railroads row (example `Overlays`, LOS/Hindrance values, TEM `FFMO: -1*`, kindle, fortifiable, notes), and each type's printed primary + bracketed alternate movement values across all eight movement columns (multi-line `\n` preserved exactly).
- [ ] Preserve printed row markers: `GLRR`, `EmRR (D)`, `ElRR (D O)`, `SuRR (D S)` (or equivalent printed label including markers) and stable `b-railroads-glrr`/`-emrr`/`-elrr`/`-surr` IDs.
- [ ] Add the B32 chart's legend/footnote lines not already in B (e.g. B1, h1, O, p, S, crossing-RR-hexside notes) to the B chart legend/notes; update provenance comment with the new PDF source and the four-row replacement.
- [ ] Update dataset tests: B count changes from 49 to 52, row order/IDs, all 16 cells present, Railroads spot checks for each type/both lines/markers/legend lines, and existing spot checks stay green.

## Testing

- Vitest dataset validation tests; full frontend checks.

## Out of scope

- UI/list/detail rendering, rule links, preferences, backend changes.
- Extracting other tables from the new PDF page (smoke/kindling/DR summaries remain out of scope).
