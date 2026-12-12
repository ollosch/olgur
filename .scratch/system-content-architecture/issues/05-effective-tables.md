# 05: Discover and open effective tables

**What to build:** Players discover and open Core and Module tables using the renderer supplied for the effective table, including through bookmarks.

**Blocked by:** None.

**Status:** needs-info

**Planning:** Implementation is paused pending explicit user authorization. The registry and delivery interfaces remain open.

- [ ] With no Module selected, only Core tables are available; with a selection, Core and the selected Module supply the available tables. A separate table browser exposes the effective results.
- [ ] A selected Module's same-slug table replaces the corresponding Core table wherever it is discovered or opened, including through a Bookmark slot; unrelated tables remain available. No separate override marker is specified.
- [ ] The System-scoped resource slug is stable across reimport and independent of the renderer. The effective resource supplies its renderer and may use different content and rendering from Core.
- [ ] Tools and tables share one System registry even though they have separate player-facing browsers. Modules, including Core, declare the resources they provide.
- [ ] Generic table slugs and content come from database JSON; dedicated table registrations have hardcoded slugs. Shipped renderers can be reused by new Modules without a frontend rebuild, including a dedicated table with built-in content that needs no API table-data request.
- [ ] An unavailable renderer produces an informative message and renders no table. Representative navigation, overrides, and rendering are verified.

**Open:** Confirm how real existing bookmarks are preserved; migration of legacy test data was not required by the earlier plan.
