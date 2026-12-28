# 05: Reference unit quick actions (set as firer / set as target)

**What to build:** Add compact icon quick-action buttons to every Reference unit row and the unit detail header to set that unit as calculator firer or target and open the Calculator view.

**Blocked by:** 04 (Unified Tank Tool calculator)

**Status:** resolved

- [x] Each Reference unit row and the unit detail header show two icon buttons: set as firer and set as target, with descriptive `aria-label`/title and touch-friendly targets.
- [x] Set as firer updates unified calculator attacker selection; set as target updates target vehicle selection; both open the Calculator view.
- [x] Target button is disabled on ordnance units with an accessible reason (vehicles only); firer remains available for every unit.
- [x] Clicking quick-action buttons does not trigger row selection or navigation side effects.
- [x] Tests cover firer/target selection, opening Calculator, ordnance target disable, aria labels, and no row-selection side effect; verify frontend checks.
