# 02: Calculator layout, core cleanup, spinners, range default, and same-hex removal

**What to build:** Make the Calculator columns scroll independently at wide widths, remove redundant output/left-panel chrome and unavailable-ammo override state, hide native number spinners, default Range to 6, and remove the redundant In-target's-hex condition in favour of range 0.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] At `@min-[720px]/tank-calculator`, the left controls column and right output column each own vertical scrolling inside the panel height; the outer layout is `overflow-hidden` at wide widths. Below 720px, keep a single outer stacked scroll with output above controls.
- [x] Remove the output summary (`tank-calculator-summary`: attacker vs target, range, ammo, Hit/Given hit). Keep warnings visible.
- [x] Remove the `Attack` heading in the core controls card and the visible `Ammo` heading (keep the ammo group's `aria-label="Ammo"`).
- [x] Remove `Allow unavailable ammo` (`tank-calculator-ammo-override`) and remove `ammoOverride` from `TankCalculatorState`, store defaults/reset/actions, `TankCalculator.vue`, docs references left to ticket 07, and tests. Unavailable ammo remains disabled (with existing reasons) unless it is the current selection.
- [x] Hide native number-input spinner arrows on all Tank Tool numeric inputs (`Range`, `Caliber`, `Target size`, `CA hexspines`, `TEM`, `Hindrance`) via CSS while keeping `type="number"` and existing input/stepper behavior.
- [x] Default `range` to `6` in `createCalculatorState()` and reset; update store/calculator tests that assumed 0.
- [x] Remove `In target's hex` (`condition-same-hex`) from `TankAttackConditionsControls.vue` and remove the `sameHex` condition field from `AslAttackConditions`, store defaults, `enforceAreaConditions`, `toKill.ts` default matrix conditions, and `tankToHit.ts` engine handling. Case E applies when range is 0; remove any warning/logic for `sameHex` and derive same-hex UI/preconditions (Bore-sighted, FFNAM/FFMO disabled reasons, etc.) from `range === 0`.
- [x] Update affected `tankCalculator.spec.ts`, `tankTool.spec.ts`, `tankToHit.spec.ts`, `toKill.spec.ts` and other condition fixtures/tests.
- [x] Verify frontend `test:unit -- --run`, `type-check`, and `lint`.
