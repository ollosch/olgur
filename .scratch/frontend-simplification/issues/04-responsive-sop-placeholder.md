# 04: Open a responsive SOP placeholder

**What to build:** Clicking the SOP toolbar button opens a schema-agnostic placeholder on the correct surface for the viewport. Above 1500px it opens in a right panel that pushes the Rules aside; at 1500px or less it opens as a full-screen modal. Opening, closing, and resizing the viewport keep the placeholder on the right surface with the correct open state. Existing SOP search results and direct SOP links keep opening the current SOP viewer unchanged.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The SOP toolbar button opens a schema-agnostic placeholder in a right panel on viewports wider than 1500px, and the panel pushes the Rule area aside rather than overlaying it.
- [x] At 1500px or narrower the same button opens the placeholder as a full-screen modal; the pinned override for small screens is added later in issue 05.
- [x] Opening and closing the placeholder leaves the reader's selected Module, selected Rule, left-panel state, and reading position intact.
- [x] Resizing across the 1500px threshold while the placeholder is open moves it to the correct surface without losing its open state, and only one surface is shown.
- [x] Existing SOP search results and direct SOP links continue to open the current SOP viewer unchanged.
- [x] The existing SOP data, SOP viewer, and Core-module Sequence of Play fallback implementation are preserved for a later issue; the placeholder does not define or depend on an SOP content format, fidelity, filtering, converters, or Tool/table hosting.
- [x] Behavioral tests cover opening and closing from the toolbar, the large-screen panel, the small-screen modal, and resizing across the threshold with the placeholder open.

## Comments

The responsive placeholder preserves the existing SOP viewer and reader state. Frontend tests, type checking, lint, formatting checks, and an isolated production build passed.
