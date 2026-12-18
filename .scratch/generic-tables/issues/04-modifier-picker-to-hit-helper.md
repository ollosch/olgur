# 04: Modifier Picker and To Hit probability helper

**What to build:** Inline picker controls on picker-capable modifier entries plus the To Hit helper. The user sets table-level context inputs, toggles applicable C4/C5/C6 entries, enters quantities where needed, and sees the running totals and raw 2d6 hit probability. Selection state is ephemeral. The helper is arithmetic/lookup only: it does not roll dice, enforce rules legality, infer nationality/availability, or special-case critical hits, multiple hits, improbable hits, or ROF.

**Blocked by:** 03 (`To Hit table source and generic display`)

**Status:** ready-for-agent

- [ ] Modifier entries with picker metadata render inline controls; entries without it remain display-only and unchanged.
- [ ] Table-level context inputs support choice enums and numbers; entries support fixed, choice, quantity (count × per-unit), and context-lookup integer contributions.
- [ ] Selecting/toggling entries updates a visible integer total using signed formatting; changing a context input updates dependent entry values and the total.
- [ ] Picker selection/context state resets when the table is closed/reopened; no persistence or synchronization is added.
- [ ] The To Hit helper maps an entered hex range to the correct range band, uses the selected target type and red/black choice, and looks up the C3 Basic TH#.
- [ ] C4 rows contribute by the active range band, C5/C6 entries contribute via picker metadata, and the helper displays Basic TH#, C4 total, Modified TH#, C5/C6 DRM total, and hit probability `P(2d6 + DRM ≤ Modified TH#)` as a percentage.
- [ ] Probability calculations handle target numbers naturally outside the 2d6 range and match a shared 2d6 distribution function; unit tests cover picker evaluation, totals, range-band mapping, and probability.
- [ ] The interactive To Hit table works end to end in the table surface from the committed YAML/imported content; standard backend and frontend checks pass.
- [ ] No rules-engine behavior, dice rolling, result lookup, availability filtering, or IFT/AFV interactivity is added.
