# 02: Reference tab empty-by-default list, filter behaviour, and density

**What to build:** Change the Tank Tool Reference tab so the list is empty until a search query or type/nation filter is entered, make non-empty search ignore filters, replace `All` with a Vehicles/Ordnance toggle-off type filter, and tighten toolbar/list chrome without redesigning unit detail content.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Default Reference view (empty query, no type/nation filter) shows no unit rows and no count, only a prompt to search or choose a filter; empty/no-search/no-filter messages are distinct.
- [x] Type filter becomes a single-select toggle group: `Vehicles` and `Ordnance`, no `All`; clicking the active type clears it; type filter state becomes `vehicle | ordnance | null`.
- [x] A type or nation filter alone shows the filtered browse list sorted alphabetically by name/nation/id.
- [x] A non-empty search (debounced) searches all units by name and ignores active type/nation filters, ranked exact → prefix → contains then alphabetical.
- [x] Clearing the search restores the filtered browse list with the type/nation filters still set.
- [x] Tighten top controls/list padding only; preserve existing counter thumbnails, detail content, metadata disclosure, responsive master/detail layout, and accessibility hooks.
- [x] Update store/filter helper/component tests for default empty, toggle-off, filter-only browse, search-ignores-filters, clear-search restore, and no-results states; verify frontend checks.
