# Tank Tool Calculator Refinements

Status: ready-for-agent
Type: spec
Date: 2026-12-29
Source: Grilling session settling Tank Tool Reference/Calculator flow, Calculator layout and controls, Firing status and Attack conditions layout, To Hit/To Kill result presentation, threshold rows, and future-work notes.

## Problem Statement

After using the unified Tank Tool Calculator, several UX problems and domain-display issues remain:

- Selecting a Reference row's set-as-firer/set-as-target quick action switches directly to Calculator, interrupting browsing. The Calculator toggle jumps to the left in Calculator view while sitting on the right in Reference view.
- The Calculator scrolls as one long page instead of letting the left controls and right output scroll independently. The right output repeats a redundant summary (`attacker vs target · hexes · ammo · Hit`) and duplicates To Hit/To Kill information across the Final To Hit card, the selected-facing details, and the per-facing cards.
- The Final To Hit card uses a non-rules term "Final TH#" and the opaque `Roll 2d6 ≤ N` line; the ASL procedure is `2d6 + Total DRM ≤ Modified TH#`, and DRMs modify the roll while C4 modifies the Modified TH#. The breakdown is hidden behind a full-width text row instead of an info control in the formula box.
- Each facing card carries coloured result threshold chips and an `Any aspect` button; the result chips duplicate the thresholds list, and Any aspect adds complexity without a clear use. The details aside repeats probabilities/TK values and the To Hit block, while threshold rows show overlapping aggregate Eliminated + Burning Wreck/Eliminated(not burning) probabilities, "Included in Eliminated" annotations, and non-applicable rows.
- The left panel has clutter (Attack heading, Ammo heading, Allow unavailable ammo, number spinners, same-hex toggle duplicating range 0), confusing Firing status choices (`Normal`, long labels, separate Motion Fire status, `> 3 MP`, caption text), cramped firer/target controls, a boolean Leadership toggle that cannot express a leader's actual DRM, and an unexplained Target Immobilized control.
- HE vs vehicles, Area Target Type (ATT) vs vehicles, and LATW rules/tables are not implemented and need to be recorded as future work rather than designed here.

## Solution

- Keep Reference quick actions on the current Reference view: they update calculator selections without switching views. Right-align the Calculator toggle in both views.
- Give the Calculator independent left/right column scrolling at the wide layout; keep one stacked scroll below 720px. Remove the output summary, Attack heading, Ammo heading, Allow unavailable ammo control/state, and native number spinners. Default Range to 6 hexes. Remove "In target's hex" and derive Case E from range 0.
- Rework Firing status into `AFPh`, `BFF`, and layered `Motion Fire` toggles with the `2.5–3 MP` / `≤ 2 MP` chips (none = >3 MP). Reorganize Firer/Target controls into compact rows with short visual labels and full accessible names, numeric CA-change and Leadership DRM fields, toggle-off Acquired crosshair icons, Hazardous Movement in Other target modifiers, no Target Immobilized, and clearer Hull Down/TEM wording.
- Redesign the Final To Hit card around the rules formula `2d6 +/− Total DRM ≤ Modified TH# TH`, Hit probability, an info icon expanding the inline Calculation Breakdown, and a two-column TH info block; remove Final TH# everywhere and fold the duplicate details To Hit block into the breakdown.
- Simplify facing cards to Front/Side/Rear × hull/turret tiles (remove Any aspect and result chips, keep probability tint). Trim the selected-facing details aside to heading + Result thresholds + To Kill + warnings. Make threshold rows aspect-applicable, disjoint (sum 100%), ordered Burning Wreck, Eliminated, Immobilize/Automatic Shock, Possible Shock, Dud, No Effect, with swapped Burning/Eliminated colours, no Included-in-Eliminated annotations, and 0% rows kept without "No DR values". Move Legend & assumptions to the bottom.
- Update Tank Tool/shared docs, remove the `Any aspect` glossary term, and add HE vs vehicles, ATT vs vehicles, and LATW specs to `.scratch/next-features.md`.

## User Stories

1. As an ASL player, I want set-as-firer/set-as-target quick actions to stay in Reference, so that I can keep browsing without being thrown into Calculator.
2. As an ASL player, I want the Calculator toggle on the right in both Tank Tool views, so that its position is stable.
3. As an ASL player, I want the Calculator controls and results to scroll independently at wide widths, so that I can inspect results without losing my place in the controls.
4. As an ASL player, I want redundant headers/summaries (Attack, Ammo, who-vs-who) removed, so that the calculator is cleaner.
5. As an ASL player, I want number inputs without native spinner arrows, so that steppers and numeric fields look consistent.
6. As an ASL player, I want Range to default to 6 hexes, no "Allow unavailable ammo" control, and no "In target's hex" toggle (range 0 expresses it), so that inputs match how I think about a shot.
7. As an ASL player, I want Firing status as toggles `AFPh`, `BFF`, and layered `Motion Fire` with only the two restricted-aim MP chips, so that firing status matches the ASL cases without clutter.
8. As an ASL player, I want Firer and Target controls grouped into logical rows with compact labels and accessible full names, so that common modifiers are easy to find.
9. As an ASL player, I want CA change as a 0-based hexspine stepper and Leadership as a numeric DRM field, so that I can enter the actual modifier.
10. As an ASL player, I want acquired -1/-2 as toggleable crosshair icons and Hazardous Movement under Other target modifiers, so that the target block is compact.
11. As an ASL player, I want Target Immobilized removed and the Hull Down/TEM conflict explained clearly, so that I only see modifiers I can use.
12. As an ASL player, I want the Final To Hit result to use the rules formula with Modified TH#, Total DRM, Hit probability, info-icon breakdown, and two-column TH info, so that I do not have to unlearn a fake "Final TH#".
13. As an ASL player, I want only Front/Side/Rear hull/turret result cards with probability tint, so that result cards stay focused and uncluttered.
14. As an ASL player, I want selected-facing details to show Result thresholds then To Kill plus warnings, so that duplicate probability data is gone.
15. As an ASL player, I want threshold rows to be disjoint (summing to 100%), ordered by outcome progression, colour-coded with Burning Wreck red and Eliminated orange, omit non-applicable rows, keep 0% rows without "No DR values", and omit "Included in Eliminated", so that the thresholds read clearly.
16. As an ASL player, I want Legend & assumptions at the very bottom, so that primary results come first.
17. As a maintainer, I want docs/glossary/next-features updated and tests covering the new behaviour, so that the changes remain discoverable and verifiable.

## Implementation Decisions

### Reference quick actions and toolbar

- `TankReferenceQuickActions` no longer calls `setActiveView('calculator')`; it only sets attacker/target. Reference stays active; opening Calculator later shows the updated selection. Keep `.stop` propagation, target-disabled-for-ordnance, labels, and no row-selection side effects.
- In `TankToolSurface`, the `Calculator` toggle is right-aligned in both Reference and Calculator views (next to the pin/close controls), while Reference controls fill the remaining space in Reference view.

### Calculator layout and core cleanup

- At `@min-[720px]/tank-calculator`, the Calculator's left controls column and right output column each own vertical scrolling inside the panel height; the outer layout does not scroll at wide widths. Below 720px, keep one outer stacked scroll with output above controls.
- Remove the output summary (`tank-calculator-summary`), the `Attack` section heading, and the visible `Ammo` heading (keep the ammo group's accessible label).
- Remove `Allow unavailable ammo` and all `ammoOverride` state/actions/reset/tests. Unavailable ammo chips stay disabled with reasons unless they are the current selection.
- Hide native number-input spinners on all Tank Tool numeric inputs (Range, Caliber, Target size, CA hexspines, TEM, Hindrance, Leadership) with CSS (`appearance: textfield` and WebKit inner/outer spin button appearance none) while keeping `type="number"`.
- Default calculator Range is 6 hexes in session state and after reset.
- Remove the `In target's hex` control and the `sameHex` condition field/state/engine handling. Case E applies when range is 0; UI disabled reasons for Bore-sighted/FFNAM/FFMO and Area conditions use range 0 instead of `sameHex`.

### Firing status and Firer layout

- Firing status is a set of toggles; no `Normal` button. All off = normal (no firing-status DRM).
  - `AFPh` = Case B (`afph-stationary`), toggle off returns to normal.
  - `BFF` = Case C (`bounding-fire`), toggle off returns to normal and clears Motion Fire; AFPh and BFF are mutually exclusive.
  - `Motion Fire` = Case C⁴ layered on BFF: enabled only while BFF is active (`bounding-fire` ↔ `motion-fire`); clicking it toggles between them; turning BFF off clears it.
  - Area Target Type still disables BFF and Motion Fire and shows the existing Area reason note; AFPh remains available.
- While BFF (including Motion Fire) is active, show `2.5–3 MP` and `≤ 2 MP` chips together on one row with no "MP spent in continuous LOS" caption; neither active means >3 MP (Case C). Clicking an active MP chip clears it back to >3 MP. Remove the `> 3 MP` chip; keep `gt3` as the internal default.
- Firer rows (flex-wrap):
  - Row 1: `BU`, `Pinned`, `Intensive`, `Spotted` (Buttoned Up, Intensive Fire, Spotted Fire; Spotted Fire moves out of Other firer modifiers).
  - Row 2: `CA change` plain label + 0-based hexspine stepper/input (0 = no change; ≥1 = hexspines; syncs `caChanged`) + `In woods/building/rubble`.
  - Row 3: `CX` + `Ldr` numeric Leadership DRM field (default 0 = none; integer applied directly, e.g. -2).
  - Row 4: `Non-Qualified`, `Captured`, `Delib. Immobilization`.
  - Short visual labels keep full names in `title`/`aria-label` and Calculation Breakdown rows.
- `Other firer modifiers` keeps Overstacked, Encircled, Bypass TCA change, Bypass TCA equals side facing, Stun, Firer in ocean heavy surf; its active count excludes the moved core controls.
- Leadership condition becomes a number (`leadership: number`, default 0); engine applies the entered DRM as the C5 leadership row when non-zero and omits it at 0; update default matrix conditions/store/types/tests.

### Target conditions

- Target rows (flex-wrap):
  - Row 1: `Moving`, then vehicle MP chips `≤3`, `≤1` (visible only while Moving; clicking active clears; labels/order flipped). Moving-infantry FFNAM/FFMO stay conditional on Moving + Infantry.
  - Row 1 also: Acquired `-1` and `-2` crosshair icon toggle buttons (icon + value; aria/title `Acquired -1`/`Acquired -2`); clicking the active one clears to `none`; existing disqualification reasons preserved; no `None` button.
  - Row 2: `TEM`, `Hindrance` steppers.
  - Row 3: `Concealed`, `Bore-Sighted`.
- Move `Hazardous Movement` into `Other target modifiers` (counted in that group's active badge); preserve its clearing of Moving/DFF/FFNAM/FFMO/MP and target-Moving exclusion.
- Remove Target Immobilized completely: control, condition type/state/defaults, Case G precondition/type and tests.
- Clarify Hull Down/TEM mutual exclusion copy (D.4.2) in both disabled reasons when the other is active, e.g. `Hull Down and TEM cannot both apply — clear TEM to use Hull Down` / `... clear Hull Down to use TEM`.

### Final To Hit card and breakdown

- Remove the "Final To Hit" heading and top range chip.
- Formula box shows `2d6 + N ≤ M TH` for positive/zero DRM, `2d6 − N ≤ M TH` for negative DRM, where N is the signed Total DRM (`formatSigned` displayed cleanly) and M is `modifiedTh` (never a "Final TH#"). Keep Hit probability (`result-probability`).
- Put an info icon button bottom-right inside the formula box (`data-test="tank-to-hit-breakdown-toggle"`, aria-label "Calculation breakdown", `aria-expanded`/`aria-controls`). It toggles an inline breakdown panel directly under the formula box containing the applied rows (source/Case badges, Auto/Manual origin, rule links, detail) and unmodeled-rules note; remove the full-width "Calculation breakdown" text row.
- Below the formula box show two TH info columns:
  - Left: Basic TH#, Gun/ammo mod., Modified TH#.
  - Right: TH colour, `<Ammo> (Ammo)` (e.g. `AP (Ammo)`), Range (range band label, e.g. `0–6`).
- Remove all "Final TH#" UI rows/labels, including in the details aside; remove the duplicate details To Hit section/rows (moved into the Calculation Breakdown). Keep special-dice note, result notes, and warnings.
- The engine may retain its internal `finalTh` derived roll threshold; do not expose it as a UI term.

### Facing cards, details aside, thresholds, and legend

- Facing cards keep three Front/Side/Rear zones with hull and turret tiles, probability tint bands, `data-probability-band`, and existing selection behavior. Remove the three `Any aspect` buttons, any-aspect selection/details view, related copy/aria, and remove result threshold chips from tiles plus the threshold-band legend. Keep the probability legend. Engine `anyAspect` calculations may remain internal; UI no longer presents them.
- Selected-facing details aside: keep a small facing/aspect heading (no attacker-vs-target line, no top Per shot/Given hit/Hit probability/Final TK# rows), then Result thresholds, then To Kill (Basic TK#, Modified TK#, Final TK#, Case A, Case D, AF used/None (unarmored)) under thresholds, then warnings. Unavailable cell block and empty-detail prompt remain.
- Threshold rows are built only from applicable rows in this order: Burning Wreck (red), Eliminated (orange; the non-burning band relabelled `Eliminated`), Immobilize (hull) or Automatic Shock (turret) for the selected aspect, Possible Shock, Dud, No Effect. Omit `applies: false` rows. The rows are disjoint and sum to 100%. Keep rows with 0% probability, but do not render `No DR values` (show the probability; omit the DR range text when empty). Remove all `Included in Eliminated` annotations. Swap the Burning Wreck/Eliminated colours and pattern classes.
- Move `Legend & assumptions` to the very bottom of the output column (after details aside) for available results. Update legend copy to remove Any aspect/neutral-weighting text and the threshold-band legend; keep probability legend, headline explanation (Eliminated excludes Dud and includes Burning Wreck), direct-fire/exception note, TH-conditions note, and Hull Down note.

### Docs, glossary, and future work

- Update `docs/reference/frontend/asl-tank-tool.md` and affected shared docs (`docs/reference/frontend.md`, `docs/reference/frontend/ui-shell.md`, `docs/reference/frontend/stores.md` where they describe changed behavior/state) to match.
- Remove `Any aspect` from `GLOSSARY.md`.
- Add to `.scratch/next-features.md` under Next Features: HE vs vehicles (HE To Kill procedure), ATT (Area Target Type) vs vehicles (C.1.5.5 IFT resolution), and LATW rules spec (own To Hit tables/backblast).

## Testing Decisions

- Update component/store/engine tests for every changed behaviour and removed state field (`ammoOverride`, `sameHex`, `targetImmobilized`, boolean `leadership`) using existing fixtures and hooks, renaming hooks only where the old name encodes removed terms (e.g. Final TH#/Any aspect).
- Cover quick actions staying in Reference; Calculator toggle right alignment; independent scroll classes/layout; hidden spinners; Range default/reset 6; firing status toggles/layering/MP toggle-off/Area; firer/target rows/labels/numeric CA/leadership/acquired toggles; removed controls; Hull Down/TEM copy; formula/TH info/info-icon breakdown; removed Any aspect/chips; details trim/order; threshold filtering/order/colours/0% rows/no annotations; legend placement/content; docs/next-features presence where testable.
- Run frontend `test:unit -- --run`, `type-check`, and `lint` for each ticket. This feature is frontend/docs-only; no PHP changes or backend test run required unless backend files change.

## Out of Scope

- Implementing HE vs vehicles, ATT vs vehicles, or LATW rules/tables in this pass (record only in `.scratch/next-features.md`).
- Changing To Hit/To Kill calculation math beyond numeric Leadership DRM and removing `sameHex`/`targetImmobilized` conditions; no Critical Hit, multiple hits, or other deferred rules.
- Redesigning Reference tab/detail content, search, pickers, or adding bookmarks/favourites.
- Backend/API/schema/content import changes or changes to other game systems.
- Removing internal engine `anyAspect`/`finalTh` data structures unless required by a ticket; they may remain internal implementation details.

## Further Notes

- All grilling questions for this pass are settled; no further interview is needed for implementation.
- No ADR is needed for these reversible UI/domain-label decisions; the key domain correction is that ASL has Basic TH#, Modified TH#, and roll DRMs, not "Final TH#", and `Any aspect` is removed from the glossary.
- The previous unified-calculator spec/tickets live in `.scratch/tank-tool-unified-calculator/` and remain the historical baseline.
