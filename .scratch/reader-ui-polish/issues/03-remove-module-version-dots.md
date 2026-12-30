# 03: Remove colored draft/released dots after module names

**What to build:** Remove the colored version status dot from module-name displays.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Remove the colored dot indicator from `VersionStatusBadge.vue` and its usages after module names (left tree module headers in `LeftPanelContent.vue`, `RuleTocRow.vue`, module detail views). Keep textual version details only where `ModuleDetailView` shows module status; if the badge component has no remaining use, delete it and its imports/stubs.
- [ ] Update/replace affected specs and stubs (`LeftPanel`, `RuleTocRow`, `ModuleDetailView`, `SystemView`, `offline-browsing-context`, etc.) and any docs describing the dots.
- [ ] Run `bun run type-check`, `bun run lint`, and Vitest unit suite.
