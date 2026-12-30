# 02: Basic Table Modifier totals and controls

**What to build:** The generic Table surface renders additive and multiplicative Modifier buckets with live totals and reader controls: literal Modifiers toggle in and out, manual Modifiers accept a reader-supplied signed integer, and Clear resets the open Table. Ambush and IFT become interactive end-to-end through the shared Table surface without any per-table component.

**Blocked by:** 01 (Basic Table JSON import and validation)

**Status:** ready-for-agent

- [ ] A Table declaring additive buckets shows each bucket's signed sum, including zero, in a table-level summary above its blocks.
- [ ] A Table declaring multiplicative buckets shows each bucket's reduced rational product only when it is not 1; identity 1 is hidden.
- [ ] Literal additive Modifier rows render as accessible toggle buttons; toggling adds or removes the signed integer amount from its additive bucket total.
- [ ] Literal multiplicative Modifier rows render as accessible toggle buttons; toggling multiplies by or divides out the exact rational factor from its multiplicative bucket total.
- [ ] Manual Modifier rows render a signed-integer number input; a non-zero integer contributes immediately to its additive bucket, while empty, zero, or invalid input contributes zero.
- [ ] Passive entries without contribution fields remain plain reference rows; grid headers, cells, parts, and rows remain passive.
- [ ] Clear/reset clears every literal toggle, empties every manual input, resets additive totals to zero, and resets multiplicative totals to hidden identity 1.
- [ ] Modifier selection and manual values are session-local and reset when the displayed Table changes, the System changes, or the surface unmounts.
- [ ] Literal toggles expose pressed state, descriptive accessible names, and visible selected styling; manual inputs have accessible names tied to the entry and bucket; total changes are announced through a live region.
- [ ] Existing notes, note markers, rule links, styles, captions, and grid highlighting keep working.
- [ ] Automated Table surface tests cover additive/multiplicative/manual behavior, multiple buckets, clear/reset, passive entries, lifecycle reset, accessibility, and preserved grid/note behavior; Ambush DRM and IFT DRM/FP are interactable end-to-end.
