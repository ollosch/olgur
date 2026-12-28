# 08: Replace Table search modal with inline header table picker

**What to build:** Remove the `TablePickerDialog` modal and move table search/selection into the merged Table surface toolbar as an inline search-as-you-type picker, matching the header-search pattern used by the other tools.

**Blocked by:** 01 (merged tool toolbar), 03 (shared searchable unit picker)

**Status:** ready-for-agent

- [ ] Remove the table picker modal (`TablePickerDialog`) and its modal-only session state/trigger flow.
- [ ] Clicking the Tables toolbar icon opens the Table surface directly using the session-remembered last selected table, or the first active table when none was selected; toggling/closing behaviour matches the other shared tools. Session switching/close semantics remain consistent.
- [ ] The merged Table toolbar hosts an independent search-as-you-type table picker (immediate, no debounce, case-insensitive, trimmed), matching active table names/slugs and ranking exact → prefix → contains, then alphabetical/stable.
- [ ] The picker has an anchored dropdown listbox, result count, clear action, no-results state, keyboard navigation (open/arrows/Enter/Escape/Tab), outside-click close, touch-friendly rows, and combobox/listbox/option ARIA (`aria-expanded`, `aria-controls`, `aria-activedescendant`, `aria-selected`).
- [ ] Each result identifies the table clearly (safe `RuleContent`/title presentation where needed); selecting a result switches the displayed table without closing the surface, and the currently selected table remains visible/represented when the picker is closed.
- [ ] Reuse the existing search-as-you-type patterns (`TankUnitPicker` combobox behaviour / `RuleSearchInput` conventions) and extract a shared generic primitive only if it keeps the implementation clearly simpler without changing existing picker behaviour.
- [ ] Preserve the merged toolbar layout, narrow-width wrapping/reachability, and existing Table panel hooks/tests.
- [ ] Update affected Table/SystemHeader/SystemView/store tests and verify frontend `test:unit -- --run`, `type-check`, and `lint`.
