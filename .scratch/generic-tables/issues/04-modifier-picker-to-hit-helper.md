# 04: Modifier Picker and To Hit probability helper

**What to build:** Inline picker controls on picker-capable modifier entries plus the To Hit helper. The user sets table-level context inputs, toggles applicable C4/C5/C6 entries, enters quantities where needed, and sees the running totals and raw 2d6 hit probability. Selection state is ephemeral. The helper is arithmetic/lookup only: it does not roll dice, enforce rules legality, infer nationality/availability, or special-case critical hits, multiple hits, improbable hits, or ROF.

**Blocked by:** 03 (`To Hit table source and generic display`)

**Status:** resolved

- [x] Modifier entries with picker metadata render inline controls; entries without it remain display-only and unchanged.
- [x] Table-level context inputs support choice enums and numbers; entries support fixed, choice, quantity (count × per-unit), and context-lookup integer contributions.
- [x] Selecting/toggling entries updates a visible integer total using signed formatting; changing a context input updates dependent entry values and the total.
- [x] Picker selection/context state resets when the table is closed/reopened; no persistence or synchronization is added.
- [x] The To Hit helper maps an entered hex range to the correct range band, uses the selected target type and red/black choice, and looks up the C3 Basic TH#.
- [x] C4 rows contribute by the active range band, C5/C6 entries contribute via picker metadata, and the helper displays Basic TH#, C4 total, Modified TH#, C5/C6 DRM total, and hit probability `P(2d6 + DRM ≤ Modified TH#)` as a percentage.
- [x] Probability calculations handle target numbers naturally outside the 2d6 range and match a shared 2d6 distribution function; unit tests cover picker evaluation, totals, range-band mapping, and probability.
- [x] The interactive To Hit table works end to end in the table surface from the committed YAML/imported content; standard backend and frontend checks pass.
- [x] No rules-engine behavior, dice rolling, result lookup, availability filtering, or IFT/AFV interactivity is added.

## Comments

Delivered generic interactive table picker state/evaluation in `frontend/src/lib/tablePicker.ts` (`TablePickerState` in `types/table.ts`): table-level choice/range/number context defaults and bounded-choice number mapping (`range-band` maps e.g. 8 → `range-7-12`, 55+ → `range-over-54`), `fixed`/`choice`/`quantity`/`context_lookup` contributions (modifier `values[activeChoice]` or grid-row integer cell by active choice column), signed formatting, per-block totals, and selection mutators. `TableContextControls.vue` renders generic context inputs (enums as selects, number and bounded-range contexts as numeric inputs); `TablePickerControl.vue` renders inline manual toggles and choice/quantity controls plus signed contributions on picker-capable modifier entries and C4 grid rows; entries/rows without metadata remain untouched. Ambush and IFT stay display-only with no controls.

Added generic `TableHelperSummary.vue` over a slug-registered `TableHelperDefinition` (`lib/tableHelpers.ts`); the `to-hit` calculator (`lib/toHitHelper.ts`) looks up C3 Basic TH# by selected target-type row, th-color part key, and active range-band column (unavailable `—` state for combinations with no part such as Area + black), sums C4 grid-row picker selections and C5/C6 selected modifier entries, and displays Basic TH#, C4 total, Modified TH#, C5/C6 DRM total, and `P(2d6 + DRM ≤ Modified TH#)` from the shared `lib/twoD6.ts` distribution (`target < 2` → `0%`, `target ≥ 12` → `100%`, one-decimal percentage formatting). No dice rolling, result lookup, rules legality, availability, or special-hit handling was added, and no per-table Vue component exists.

Picker state is ephemeral local `GameTable` state; `TableSurface` keys `GameTable` by table record id and the slot unmounts on close, so close/reopen, table switch, and reopening reset all contexts/selections/quantities with no store, IndexedDB, or localStorage persistence.

Tests: pure unit specs `tablePicker.spec.ts`, `twoD6.spec.ts`, `toHitHelper.spec.ts`; generic controls component spec `tablePickerControls.spec.ts`; `tableSurface.spec.ts` covers reset on close/reopen/switch and end-to-end interactive To Hit from the committed fixture `frontend/src/__tests__/fixtures/to-hit-table.json` (range mapping, C4/C5/C6 toggles, quantity/choice/context lookup, all intermediate totals/probability, Area/black unavailable state, reset after reopen). Docs updated in `docs/reference/frontend.md` and `frontend/{types,stores,ui-shell}.md`.

Checks: `docker exec olgur-workspace-1 php artisan tables:compile` (3 tables; artifact unchanged); frontend `bunx vitest run` (93 files, 1113 tests), `bun run type-check`, `bun run lint`. No backend PHP changes, so the PHP suite was not rerun.

Portability follow-up: `frontend/src/__tests__/tableSurface.spec.ts` now loads a committed fixture `frontend/src/__tests__/fixtures/to-hit-table.json` (the canonical compiled `{ slug, name, content }` for the committed To Hit YAML) instead of reading the gitignored `backend/data/asl/asl_tables.json` artifact, so tests pass from a clean checkout without compiling tables first. Added a backend compiler test in `backend/tests/Feature/TableSourceCompilerTest.php` asserting the committed `to-hit.yaml` compiles canonically to exactly that fixture JSON. Re-ran frontend checks (`bunx vitest run`, `bun run type-check`, `bun run lint`) and backend checks (`composer lint`, `composer test`).

Remaining concerns: none in ticket scope; probability is the raw arithmetic formula with no rules exceptions, and later persistence/BCS tables can reuse the generic picker/helper seams.

Review fixes: `TableContentValidator` now requires bounded choice ranges to be fully bounded, ascending, contiguous, and non-overlapping (only the final choice may be open-ended), with unit and compiler tests; `TableContextControls` clears the active choice when range input is blank/unmatched so resolved labels and dependent picker/helper metrics become unavailable rather than stale; removed unused `sumBlockPicker` and `TableHelperDefinition.id`; extracted the shared block selected-total footer to `BlockPickerTotal.vue`; updated stale docs and helper tests. Re-ran backend (`composer lint`, `composer test`) and frontend (`bunx vitest run`, `bun run type-check`, `bun run lint`) checks.
