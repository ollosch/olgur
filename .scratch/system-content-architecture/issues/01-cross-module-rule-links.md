# 01: Open cross-Module Rule links

**What to build:** Players can follow an accessible Rule link into another Module without changing their selected Module or altering their browsing scope. All readable Module content is loaded before entering the reader.

**Blocked by:** None.

**Status:** resolved

- [x] Opening a System waits for content readable in the current mode from every accessible Module, including inactive Modules; a load failure is not presented as an unavailable Rule.
- [x] With no Module selected, Rule browsing and search are Core-only; otherwise they include Core and the one selected Module.
- [x] An accessible inactive Rule, its children, and supported ranges open without changing selection. Inactive links are visually distinct; broken or unreadable links are visibly disabled and cannot be clicked or hovered, including for a popup.
- [x] Global-number links are bare and resolve System-wide; local-number bare links resolve in the source Module and Module-qualified links target the named Module. Selection does not change the target.
- [x] Rule bookmarks and representative inline, Index, popup, and search links follow the same availability and selection rules. Tests cover global and local numbers, ranges, and inaccessible targets.

## Comments

Imports, releases, and Live Rule writes enforce global Rule-number uniqueness; the reader disables ambiguous loaded links. A temporary disconnect preserves the current Draft and open editor in memory until a save can be retried.

The frontend's global-number matching handles case variants but does not reproduce all accent-insensitive database collation rules for malformed legacy content. The current ASL source and existing global-number database records contain no non-ASCII Rule numbers. Live API enforcement and proofreading authorization remain in issues 12 and 13.
