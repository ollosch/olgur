# 06: Facing cards without Any aspect/result chips, trimmed details, disjoint thresholds, and legend at bottom

**What to build:** Simplify the To Kill facing cards and details aside, make threshold rows applicable/disjoint/ordered with swapped colors, and move Legend & assumptions to the bottom.

**Blocked by:** 05 (To Hit card/details cleanup)

**Status:** ready-for-agent

- [ ] Facing cards keep the three Front/Side/Rear zones with hull/turret tiles, headline percentage, `TK# n (given-hit %)` line, selection, probability tint bands (`data-probability-band`), and probability legend. Remove all `Any aspect` buttons (`kill-matrix-any-*`), any-aspect selection state/types/helpers, any-aspect details view/copy (`details-any*`), and any-aspect aria/legend text. Remove result threshold chips from tiles (`kill-matrix-tile-band`), short band labels, and the threshold-band legend (`kill-matrix-band-legend`).
- [ ] Trim selected-facing details aside to: small facing/aspect heading (remove the attacker-vs-target line), Result thresholds, To Kill section moved below thresholds (Basic TK#, Modified TK#, Final TK#, Case A, Case D, AF used / `None (unarmored)`), and warnings. Remove the top `Per shot` / `Given hit` / `Hit probability` / `Final TK#` summary rows; keep unavailable-cell block and empty-detail prompt.
- [ ] Result thresholds render only rows with `applies: true`, omitting the aggregate `Eliminated` row and in the order: Burning Wreck, Eliminated (the `eliminatedNotBurning` band relabelled `Eliminated`), Immobilize (hull) or Automatic Shock (turret) for the selected aspect, Possible Shock, Dud, No Effect. Rows are disjoint and sum to 100%.
- [ ] Keep applicable threshold rows with 0% probability, but do not render `No DR values`; show the probability and omit the DR range text when there are no DR values. Remove all `Included in Eliminated` annotations.
- [ ] Exchange the Burning Wreck and Eliminated colours (Burning Wreck red, Eliminated orange) in both threshold row classes and pattern CSS; preserve `data-band-color` semantics and stripe styling for applicable rows.
- [ ] Move `Legend & assumptions` to the very bottom of the output column (after the details aside) for available results; keep it collapsed by default. Update legend copy to remove Any aspect/neutral weighting and band-legend items, keep probability legend, headline explanation (Eliminated excludes Dud and includes Burning Wreck), direct-fire/exception note, TH-conditions note, and Hull Down note.
- [ ] Update `tankCalculator.spec.ts` (cards, arcs/aria, details, thresholds, legend position/content, removed hooks) and any affected fixtures.
- [ ] Verify frontend `test:unit -- --run`, `type-check`, and `lint`.
