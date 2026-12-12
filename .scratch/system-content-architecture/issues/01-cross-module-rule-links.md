# 01: Open cross-Module Rule links

**What to build:** Players can follow an accessible Rule link into another Module without changing their selected Module or altering their browsing scope. All readable Module content is loaded before entering the reader.

**Blocked by:** None.

**Status:** needs-info

**Planning:** Implementation is paused pending explicit user authorization. Existing uncommitted Rule-link work must be inspected and preserved, not treated as complete or overwritten.

- [ ] Opening a System waits for content readable in the current mode from every accessible Module, including inactive Modules; a load failure is not presented as an unavailable Rule.
- [ ] With no Module selected, Rule browsing and search are Core-only; otherwise they include Core and the one selected Module.
- [ ] An accessible inactive Rule, its children, and supported ranges open without changing selection. Inactive links are visually distinct; broken or unreadable links are visibly disabled and cannot be clicked or hovered, including for a popup.
- [ ] Global-number links are bare and resolve System-wide; local-number bare links resolve in the source Module and Module-qualified links target the named Module. Selection does not change the target.
- [ ] Rule bookmarks and representative inline, Index, popup, and search links follow the same availability and selection rules. Tests cover global and local numbers, ranges, and inaccessible targets.

**Open:** Global Rule-number uniqueness is not currently guaranteed across imports and independently released Modules; its enforcement needs design before relying on ambiguous data.
