# 04: Target conditions layout, acquired icons, Hazardous Movement move, remove Target Immobilized, and TEM wording

**What to build:** Reorganize Target controls into compact rows, turn Acquired into toggleable -1/-2 crosshair icons, move Hazardous Movement into Other target modifiers, remove Target Immobilized everywhere, and clarify the Hull Down/TEM exclusion copy.

**Blocked by:** 03 (shared attack-conditions component layout/state changes)

**Status:** ready-for-agent

- [ ] Target controls render in flex-wrap rows:
  - Row 1: `Moving`, then (while Moving) vehicle MP chips in order `≤3`, `≤1` with active-toggle-off behavior, plus conditional moving-infantry FFNAM/FFMO; then Acquired `-1`/`-2` crosshair icon toggle buttons (Crosshair icon + `-1`/`-2`, aria/title `Acquired -1`/`Acquired -2`, `aria-pressed`). Clicking the active acquired icon clears to `none`; no `None` button; existing acquired disabled reasons are preserved.
  - Row 2: `TEM` and `Hindrance` steppers.
  - Row 3: `Concealed` and `Bore-Sighted`.
- [ ] Move `Hazardous Movement` into the collapsed `Other target modifiers` panel and count it in that group's active badge; keep its clearing of Moving/DFF/FFNAM/FFMO/target MP and the Target Moving exclusion reason.
- [ ] Remove Target Immobilized completely: button/reason/handler in `TankAttackConditionsControls.vue`, `targetImmobilized` field from `AslAttackConditions`, store defaults, `toKill.ts` default matrix conditions, `caseGPreconditionReason` input type/check/message in `tankToHit.ts`, and affected tests.
- [ ] Replace the Hull Down/TEM mutual-exclusion copy with clear wording in both directions (e.g. `Hull Down and TEM cannot both apply — clear TEM to use Hull Down` when TEM disables Hull Down; corresponding clear-Hull-Down wording when HD disables TEM), keeping existing disabled-reason hooks and Area reasons.
- [ ] Update affected `tankCalculator.spec.ts`, `tankToHit.spec.ts`, `toKill.spec.ts`, `tankTool.spec.ts`, and condition fixtures/tests.
- [ ] Verify frontend `test:unit -- --run`, `type-check`, and `lint`.
