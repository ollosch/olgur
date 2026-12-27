# 07: Retire the legacy interactive To Hit helper/picker

**What to build:** After the Tank Tool To Hit engine and UI are working, pull any remaining needed values/behaviour and remove the old interactive To Hit helper/picker from the generic Table surface.

**Blocked by:** 03, 05

**Status:** ready-for-agent

- [ ] Confirm the Tank Tool engine/UI consumes the `to-hit` table blocks/notes correctly without the old picker metadata; copy any still-useful pure behavior (range-band lookup/probability constants) into the Tank Tool modules or shared `twoD6.ts` before deleting.
- [ ] Remove the `to-hit` special-case helper from `GameTable.vue` (`TableHelperSummary` and `lib/toHitHelper.ts` + tests) and remove `contexts`/`picker` metadata from `backend/resources/tables/asl/to-hit.yaml` (recompile `asl_tables.json` locally; keep the table's grid/modifier-list content and notes intact as a plain reference table).
- [ ] Retire the frontend interactive table picker path that is no longer used by any table: remove or simplify `TableContextControls`, `TablePickerControl`, `BlockPickerTotal`, `lib/tablePicker.ts`, picker state/metadata types in `types/table.ts`, picker rendering in `GameTable`/`GridBlock`/`ModifierListBlock`, and their tests/docs. Keep the generic block renderer and `TableSurface` working for plain reference tables (IFT, Ambush, To Hit).
- [ ] Do NOT delete `backend/resources/tables/asl/` or the table compiler in this ticket: IFT, Ambush, and To Hit reference tables still compile from it. Leave backend compiler support for contexts/picker untouched unless a later ticket explicit removes it; if frontend types remove picker fields, keep backend output compatible/ignored by the frontend.
- [ ] Update affected tests and `docs/reference/frontend.md`/`ui-shell.md`/`types.md`/`stores.md` to remove the old helper/picker descriptions and state that the generic Table surface is reference-only while the Tank Tool owns To Hit calculation.
- [ ] Run full frontend checks and report behavior/remaining concerns. Confirm no regression to reference Tables (open/search/display, rule links, notes, styles).

## Testing

- Frontend tests for plain reference Table rendering (IFT, Ambush, To Hit) after helper/picker removal; remove obsolete helper/picker tests; add/adjust tests confirming `to-hit` table still opens/renders as reference.
- Full frontend checks pass.

## Out of scope

- Deleting `backend/resources/tables/asl/` sources or the IFT/Ambush/To Hit reference tables.
- Removing the backend table compiler/import pipeline or backend picker/context schema support.
- Tank Tool calculation changes.
