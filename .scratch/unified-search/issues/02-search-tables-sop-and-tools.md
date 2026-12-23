# 02: Search Tables, Sequence of Play, and tool names

**What to build:** The unified search module and search surfaces include active Table names/slugs, the active Sequence of Play title/name, and current tool-surface names, with selecting each result performing its existing navigation action.

**Blocked by:** 01 — Unified Rule and Index search across surfaces

**Status:** ready-for-agent

- [ ] Search includes active Table names and slugs, resolved across active Modules with selected-Module overrides, and selecting a result opens that Table in the shared tool surface.
- [ ] Search includes the active Sequence of Play title/name and selecting it opens the Sequence of Play surface.
- [ ] Search includes current tool-surface names such as Tables and Sequence of Play, and selecting a tool result performs the same action as its toolbar entry.
- [ ] Results are grouped by kind in a fixed order with empty groups omitted; ranking and paging use the shared search-module policy.
- [ ] Inactive Modules and Game data without a search surface (for example ordnance and vehicles) remain excluded.
- [ ] The result shape remains generic for future tool-contributed entries; no tool-indexing registry or schema is introduced.
- [ ] Tests cover Table/SOP/tool-name matching, selected-Module override, grouping, caps, and selection navigation.
- [ ] Frontend tests, type-check, and lint pass.
