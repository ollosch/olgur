# 03: Shared searchable unit picker component

**What to build:** Add a reusable search-as-you-type `TankUnitPicker` combobox component used by independent Attacker and Target controls in the unified calculator. It searches unit names only, ranks exact/prefix/contains then alphabetical, and preserves selected values and accessibility.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Immediate (no debounce), case-insensitive, trimmed search matching unit name only; rank exact → prefix → contains → alphabetical by name/nation/id.
- [x] Independent picker controls share the component (not one shared search box).
- [x] Rows show counter thumbnail, name, and nation/type metadata for disambiguation; metadata is not searchable.
- [x] Closed control always shows the selected unit name, even when that unit is absent from the current option list (passed explicitly by parent).
- [x] Clear button, empty/no-results state, result count, optional null/manual option, disabled state with reason, and touch-friendly rows.
- [x] Keyboard navigation (ArrowUp/ArrowDown/Enter/Escape/Tab), outside-click close, combobox/listbox/option ARIA (`aria-expanded`, `aria-controls`, `aria-activedescendant`, `aria-selected`).
- [x] Component tests cover ranking, name-only matching, metadata display, keyboard selection, clear, manual/null option, selected-when-filtered-out, disabled/reason, empty state, outside-click close, and ARIA; verify frontend checks.
