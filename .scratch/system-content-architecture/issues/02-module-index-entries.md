# 02: Import and browse Module Index entries

**What to build:** Maintainers can import Index entries for individual Modules, and players can browse the appropriate entries for their current selection.

**Blocked by:** None.

**Status:** resolved

- [x] Representative Core and non-Core Module Index entries can be imported, released, and browsed with their Rule links intact; reimport preserves Module scope.
- [x] With no Module selected, the Index shows Core entries; otherwise it shows Core plus the selected Module's entries. Matching paths remain separate, with Module labels when needed; no path merge is performed.
- [x] Acronym popups show all matching entries in the active Index rather than silently choosing one. Viewing a Rule from an inactive Module does not add that Module's Index to the lookup.
- [x] Each entry retains its source Module for local Rule links. Broken or unreadable Rule references follow issue 01's disabled, non-hoverable behavior rather than being silently lost.
- [x] Import, browsing, duplicate terms, popup references, and active scope are verified with representative content; migration of legacy test data is not required.

## Comments

Module manifests may declare an `index` file alongside the existing system-level Core index. Fresh imports replace the affected Module's Index; malformed Index files roll back the import, and missing shared-Core sources preserve the existing Core Index. No production data was changed.
