# 03: Firing status toggles and compact Firer layout with numeric Leadership

**What to build:** Replace the firing-status buttons with `AFPh`/`BFF`/layered `Motion Fire` toggles and the MP caption/choices, and reorganize Firer controls into compact rows with CA-change and Leadership numeric inputs.

**Blocked by:** 02 (Calculator core cleanup and spinner styling)

**Status:** ready-for-agent

- [ ] Firing status has no `Normal` button; all off means normal. `AFPh` toggles Case B (`afph-stationary`); `BFF` toggles Case C (`bounding-fire`); `AFPh` and `BFF` are mutually exclusive; clicking an active toggle turns it off back to normal.
- [ ] `Motion Fire` is a toggle layered on BFF: it toggles `bounding-fire` ↔ `motion-fire`, is disabled/unavailable while BFF is off, and turning BFF off clears Motion Fire. Area Target Type still disables BFF/Motion Fire with the existing Area reason note; AFPh remains available.
- [ ] While BFF (including Motion Fire) is active, show only `2.5–3 MP` and `≤ 2 MP` chips together on one row with no "MP spent in continuous LOS" caption; clicking an active chip clears it back to >3 MP (internal default `gt3`); `> 3 MP` button is removed.
- [ ] Firer controls render in flex-wrap rows:
  - Row 1: visual labels `BU`, `Pinned`, `Intensive`, `Spotted` (full names Buttoned Up, Pinned, Intensive Fire, Spotted Fire in `title`/`aria-label`).
  - Row 2: plain `CA change` label + 0-based hexspine stepper/input (0 = unchanged, ≥1 = hexspines, syncs `caChanged`/`caHexspines`) + `In woods/building/rubble`.
  - Row 3: `CX` + `Ldr` numeric Leadership DRM input/stepper (default 0 = none; integer applied directly).
  - Row 4: `Non-Qualified`, `Captured`, `Delib. Immobilization`.
- [ ] Short visual labels keep full names in `title`/`aria-label` and Calculation Breakdown rows; preserve disabled reasons/tooltips for Pinned, Intensive, CA change, Case G, and requires-Buttoned-Up.
- [ ] Move Spotted Fire out of `Other firer modifiers` into Row 1; move CX and Leadership out as well. `Other firer modifiers` keeps Overstacked, Encircled, Bypass TCA change, Bypass TCA equals side facing, Stun, Firer in ocean heavy surf, with active-count badge reflecting only those remaining toggles.
- [ ] `AslAttackConditions.leadership` becomes a number (default 0). Update store defaults, `toKill.ts` default matrix conditions, and `tankToHit.ts` so a non-zero integer applies the C5 leadership row with that entered DRM (e.g. -1, -2, +1) and 0 omits the row. Update `tankToHit.spec.ts`, fixture builders, `tankTool.spec.ts`, and controls tests.
- [ ] Verify frontend `test:unit -- --run`, `type-check`, and `lint`.
