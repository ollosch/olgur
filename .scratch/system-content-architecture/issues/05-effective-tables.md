# 05: Discover and open effective tables

**What to build:** Players discover and open Core and Module tables using the renderer supplied for the effective table, including through bookmarks.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] With no Module selected, Core tables remain available and Module-specific tables are not shown; with a selection, the selected Module's tables are available alongside Core tables.
- [ ] A selected Module's intentional table override replaces the corresponding Core table wherever it is discovered or opened, including via a bookmark; unrelated tables remain available.
- [ ] Table identity is stable across content reimport and separate from the renderer identity; a replacement may supply its own content and renderer.
- [ ] Built-in renderers and shipped dedicated tables can be registered and used by Module declarations without rebuilding the frontend for each new Module. Generic tables obtain their content from the API; a dedicated hardcoded table renders its built-in content without calling the API for table data.
- [ ] System tables and Tools use one shared System registry; Modules, including Core, declare the resources they provide. Tool and table are semantic distinctions rather than separate registries.
- [ ] An unavailable renderer produces an informative message and renders no table; no migration of test-data bookmarks is required.
- [ ] Real navigation, selection, bookmark resolution, and representative rendering are verified.
