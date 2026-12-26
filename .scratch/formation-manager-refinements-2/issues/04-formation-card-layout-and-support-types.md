# 04: Formation card layout and Support type line

**What to build:** Compact the Formation card and replace the Support count badge with Support-type text, moving the folder action to the top-left.

**Blocked by:** 03 — Roster Support type schema and Formation state v3

**Status:** ready-for-agent

- [ ] Line 2 shows separate labeled counts `AV steps/starting · Non-AV steps/starting` instead of an overall step total.
- [ ] Step-bar lines keep only the two pip rows (`AV` first, `Non-AV` second); remove visible `AV`/`Non-AV` labels and counts while retaining descriptive aria labels.
- [ ] Status line keeps Fatigue, PD, Artillery, MSR, Done pills (honoring display visibility preferences) on one nowrap row with horizontal-scroll overflow fallback; Artillery shows only total sum (remove `intrinsic+assigned` split); remove `Support N` badge.
- [ ] Add Support-type line below status pills showing distinct types of in-Support units, comma-separated in canonical order `Red, Limited, Stand-Off`; hide when Support is empty; include Support unit names in title/aria-label.
- [ ] Remove bottom folder row and do not display folder name on the card; add a 28px top-left folder icon button below the colour stripe that opens the folder dialog without selecting the card; keep accessible label/title. Keep the existing auto-fill card grid unchanged.

## Testing

- Surface/component tests for new line-2 counts, label-free pip lines, nowrap status row/Artillery total, Support-type ordering/dedupe/hidden-when-empty/title, folder button non-selection and folder name absence, display preferences still hiding pills.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Detail view changes, header/folder summaries, Support rules/eligibility, card grid/responsive tiers.
