# 01: Reference quick actions stay in Reference and Calculator toggle alignment

**What to build:** Keep set-as-firer/set-as-target quick actions on the Reference view instead of switching to Calculator, and right-align the Calculator toggle in the merged Tank Tool toolbar in both views.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] `TankReferenceQuickActions.vue` stops calling `setActiveView('calculator')` for both firer and target actions; only attacker/target calculator selection changes. Reference stays active, row propagation stays stopped, target stays disabled for ordnance with its reason, and labels/titles remain unchanged.
- [x] Opening/switching to Calculator after a quick action shows the unit as firer/target and the Calculator toggle/state remains as before.
- [x] In `TankToolSurface.vue`, the `Calculator` toggle is right-aligned next to the pin/close controls in Calculator view as it is in Reference view, while remaining reachable and wrapping cleanly at narrow widths.
- [x] Update affected `tankReference.spec.ts`, `tankToolSurface.spec.ts`, and `tankCalculator.spec.ts` expectations for no auto-switch and toolbar alignment.
- [x] Verify frontend `test:unit -- --run`, `type-check`, and `lint`.
