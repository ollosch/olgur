# 05: Final To Hit card formula, info-icon breakdown, and TH info columns

**What to build:** Redesign the To Hit result card around `2d6 +/− Total DRM ≤ Modified TH# TH`, move the Calculation Breakdown behind an info icon inline, show two-column TH info, remove all Final TH# UI, and fold the duplicate details To Hit section into the breakdown.

**Blocked by:** 02 (Calculator layout/core cleanup)

**Status:** ready-for-agent

- [ ] Remove the "Final To Hit" heading and top Range band chip from the To Hit result card.
- [ ] Formula box renders `2d6 + N ≤ M TH` (positive or zero DRM, e.g. `2d6 + 0 ≤ 8 TH`, `2d6 + 2 ≤ 8 TH`) or `2d6 − N ≤ M TH` (negative DRM), where N is the signed `drmTotal` and M is `modifiedTh`. Never use `finalTh` in the UI.
- [ ] Keep `Hit probability` (`result-probability`) in the formula box.
- [ ] Place an info icon button at the bottom-right inside the formula box (`data-test="tank-to-hit-breakdown-toggle"`, aria-label `Calculation breakdown`, `aria-expanded`/`aria-controls`). Clicking toggles an inline `tank-to-hit-breakdown` panel directly under the formula box containing the applied rows (source/Case badges, Auto/Manual origin, rule links, details) and the unmodeled-rules note. Remove the full-width "Calculation breakdown" text disclosure row.
- [ ] Below the formula box show TH info in two columns:
  - Left: `Basic TH#`, `Gun/ammo mod.`, `Modified TH#`.
  - Right: `TH colour`, `<Ammo> (Ammo)` (e.g. `AP (Ammo)`), `Range` (range band label e.g. `0–6`).
- [ ] Remove the `Total DRM` and `Final TH#` dl rows and any "Final TH#" label/text from the Calculator UI.
- [ ] Remove the duplicate To Hit section and its applied-row list from the selected-cell details aside (and from the Any-aspect details while it still exists), since that information now lives in the Calculation Breakdown; preserve unique To Hit hooks only where still meaningful and update affected tests.
- [ ] Keep special-dice note (`result-special-dice-note`), result notes, warnings, requires-colour/unavailable cards, and existing result availability behavior.
- [ ] Update `tankCalculator.spec.ts` and any doc/test references to Final TH# in the UI.
- [ ] Verify frontend `test:unit -- --run`, `type-check`, and `lint`.
