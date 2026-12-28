# Handover — Unified Tank Tool Calculator + Searchable Unit Pickers

Date: 2026-12-28
Branch: `dev`
Status: raw user request / handover notes (not yet grilled into a spec or tickets)

## Current Repo State

- The ASL Unit Schema v2 + structured To Hit data spec is **complete**:
  - Spec: `.scratch/asl-unit-schema/spec.md` (`Status: complete`)
  - All 7 tickets under `.scratch/asl-unit-schema/issues/` are `resolved`.
  - Latest commits:
    - `70944a3c feat(asl): add remaining C5/C6 To Hit modifiers`
    - `199b943b fix(asl): preserve raw backup provenance and address review findings`
- Frontend checks were green at handover:
  - `cd frontend && bun run test:unit -- --run` → 123 files / 1877 tests passed
  - `bun run type-check` → passed
  - `bun run lint` → passed
- Backend checks were green at handover:
  - `docker exec olgur-workspace-1 composer test` → 1068 tests passed, 100% coverage/type coverage, PHPStan/Rector clean.
- Local ASL data is normalized/imported (547 vehicles, 248 ordnance, 2 generic tables); To Hit validation report is 591/618 clean = 95.63%.
- Source docs for current architecture:
  - `docs/reference/frontend/asl-tank-tool.md`
  - `docs/reference/table-data.md`
  - `docs/reference/frontend/asl-unit-schema.md`
  - `docs/reference/frontend/asl-unit-sidecar.md`
- Reminder: all PHP/Artisan/Pest commands run through `docker exec olgur-workspace-1`; use `bun`/`bunx` for frontend. Never commit on `main`.

## New User Request

The user tested the completed Tank Tool and likes it, but wants a UX/architecture rethink of the calculator and unit pickers.

### 1. Merge Kill Matrix and To Hit into one calculator tab

User's words:

> "The Kill Matrix and the To Hit Tab are completely separate entities. What if we do it like this."
>
> "There's only one tab. It can calculate pure to kill (AFV vs AFV). It only needs to know the range and ammo type I think. Maybe a bit more, but that's it. This will show the kill probabilities, given you hit. Cool."
>
> "You can add (checkbox?) The To Hit Calculator. In that case, you can toggle all the possible modifiers and see the combined (TH + TK) to kill chance."
>
> "I like the way buttons are grayed out when unavailable."
>
> "The TK helper makes no sense if you don't chose a firer and target ordnance/vehicle. But the TH helper does. Yet, when a vehicle is selected, there's no need to show calibre, barrel, Gun/turret type, weapon type, TH color. It's all in the vehicle data. So we should hide these fields in a collapsible section. These fields belong together anyway."

Working interpretation to confirm in a spec/grilling session:

- Keep **Reference** tab; collapse **Kill Matrix** and **To Hit** into **one calculator tab**.
- Default calculator mode: **pure To Kill vs target AFV, conditioned on a hit**.
  - Inputs needed: firer, target vehicle, range, ammo (plus whatever small set is truly needed for TK/hit location; user said "maybe a bit more, but that's it").
  - Output: kill probabilities **given a hit** — the current "Given hit" per-facing/aspect probabilities — without To Hit DRM/modifier controls.
  - TK controls/results are unavailable until firer and target are chosen; gray out with the existing disabled/reason pattern.
- Add an **"Include To Hit" checkbox/toggle** (exact label/copy TBD):
  - When off: pure TK given hit; no To Hit modifier/condition controls.
  - When on: show To Hit conditions/modifiers and calculate hit probability; show combined per-shot kill probability = `P(hit) × P(kill | hit)`, alongside hit % and kill-given-hit %. Preserve current facing/aspect weighting, Hull Down/turret-only behavior, exception refusal, and Kill Matrix/To Hit consistency.
  - To Hit-only calculation can still work without a target vehicle where the current To Hit tab does (manual profile/target type/size inputs); TK requires firer + target.
- **Weapon/attacker profile fields are grouped in a collapsible section**:
  - Fields: calibre, barrel, gun/turret type (`T/ST/NT`), weapon type/kind (`Gun/MG/LATW`), TH colour, stabilized/capability, and any other derived profile fields.
  - When a vehicle/ordnance is selected, these are derived from unit data and should be hidden in a collapsed section (expandable to override; keep override banner/reset behavior).
  - For a manual profile they must remain visible/editable (or the section opens automatically).
- Preserve:
  - grayed-out/unavailable buttons with disabled reasons;
  - accessibility, touch targets, `aria-pressed`/`aria-selected`, container-query responsive layout;
  - existing calculation correctness, exception guard/refusal, validation-report coverage;
  - session-only store state/reset/persistence expectations (adjust to unified state).

### 2. Replace giant native unit comboboxes with real search-as-you-type pickers

User's words:

> "Also, a combobox with 700 unit entries sucks!!! We need real search as you type boxes."

Requirements to settle:

- Attacker and target unit pickers in the Tank Tool must be real search-as-you-type controls, not a native `<select>` with ~700 options.
- Likely match name, nation/type code, maybe id; show result count, ranked results (exact → prefix → contains, then alphabetical), keyboard navigation, clear selection, empty/no-results state, touch-friendly rows, and proper combobox/listbox ARIA.
- Reuse/extract the existing search/ranking behavior from `TankReferenceTab.vue` (debounced search, ranking, filters) if sensible, but preserve picker-specific filtering/disabled semantics (e.g., usable direct-fire attackers, non-mortar restrictions, target vehicle only, ammo availability).
- Keep selected unit visible/represented even if the list is filtered/closed.

## Relevant Code Pointers

- Shell/tabs: `frontend/src/components/game-data/TankToolSurface.vue`
- Current separate tabs:
  - `frontend/src/components/tank/TankToHitTab.vue`
  - `frontend/src/components/tank/TankKillMatrixTab.vue`
  - `frontend/src/components/tank/TankReferenceTab.vue` (existing searchable list reference)
  - `frontend/src/components/tank/TankAttackConditionsControls.vue`
- Store: `frontend/src/stores/tankTool.ts` (`TankToolTab`, `createTankAttackConditions`, toHit/killMatrix state & reset)
- Engines/data:
  - `frontend/src/lib/asl/tankToHit.ts`
  - `frontend/src/lib/asl/toKill.ts`
  - `frontend/src/lib/asl/toHitExceptions.ts`
  - `frontend/src/lib/asl/tankUi.ts`
  - `frontend/src/data/asl/toHitTable.ts`
  - `frontend/src/types/asl.ts`
- Tests:
  - `frontend/src/__tests__/tankToHitTab.spec.ts`
  - `frontend/src/__tests__/tankKillMatrixTab.spec.ts`
  - `frontend/src/__tests__/tankToHit.spec.ts`
  - `frontend/src/__tests__/toKill.spec.ts`
  - `frontend/src/__tests__/tankReference.spec.ts`
  - `frontend/src/__tests__/tankTool.spec.ts`
  - `frontend/src/__tests__/tankToolSurface.spec.ts`

## Decisions / Questions To Resolve In The Next Session

1. **Tab naming/layout**: keep `Reference` + one combined calculator tab (name: `Calculator`? `Tank`? `To Kill`?); what happens to old `kill-matrix`/`to-hit` tab ids in tests/store/direct links?
2. **Pure TK inputs**: verify the minimum set beyond firer/target/range/ammo. Current Kill Matrix also has `hullDown` condition and target facing/aspect output. Decide whether Hull Down / turret-only hit-location belongs in TK base mode (it is hit-location, not To Hit DRM) or is only under "Include To Hit". Also clarify "target ordnance/vehicle": current Kill Matrix targets are vehicles only; confirm whether ordnance counters should become selectable targets or the user simply meant vehicle/ordnance firer vs vehicle target.
3. **To Hit without target**: confirm manual profile + target type/size (and no selected target vehicle) still computes To Hit-only; what results render when To Hit is on but no target is selected (To Hit card only vs requiring target)?
4. **Collapsible profile behavior**: exact fields in the group; collapsed by default when a unit is selected; expanded/visible for manual profile; overrides/reset interaction with unit picker changes.
5. **Search-as-you-type scope**: attacker/target pickers only, or also any other unit selectors; ranking fields; debounce vs immediate; whether to extract shared search helper from `TankReferenceTab`.
6. **Results copy/layout**: when To Hit off, avoid saying "per-shot" if it is actually conditional-on-hit; when on, show hit %, kill-given-hit %, combined kill %. Keep facing zones/tiles/details or redesign.
7. **Store/testing/docs**: unified state vs preserving old keys; reset defaults; update `docs/reference/frontend/asl-tank-tool.md` and relevant component/store tests; ensure full frontend/backend checks pass.

## Suggested Next Session Start

1. Read this file, `docs/reference/frontend/asl-tank-tool.md`, and the current `TankToHitTab.vue` / `TankKillMatrixTab.vue` / `TankToolSurface.vue` / `tankTool.ts`.
2. Grill/settle the open questions above with the user, then create a new spec + tickets under `.scratch/tank-tool-unified-calculator/` following `.scratch/asl-unit-schema/` conventions (`docs/agents/issue-tracker.md`).
3. Implement ticket-by-ticket with tests, commit atomically on `dev`, then run:
   - `cd frontend && bun run test:unit -- --run && bun run type-check && bun run lint`
   - `docker exec olgur-workspace-1 composer test` (if any backend/schema-adjacent changes; no re-import needed for frontend-only changes)
