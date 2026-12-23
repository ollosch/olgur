# 03: Remove unused generated UI-kit files

**What to build:** Delete unimported generated UI-kit modules and their barrel exports so no dead files or exports remain in the UI-kit surface.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Remove unimported generated UI-kit modules: unused Card submodules (Action, Footer), unused Field submodules (Content, Error, Legend, Separator, Set, Title), unused Dialog scroll content, unused Dropdown menu submodules (checkbox item, group, radio group/item, shortcut, sub, sub-content, sub-trigger), unused Sheet submodules (close, description, footer, header, title, trigger), unused TagsInput input, and unused Select submodules (group, label, separator).
- [ ] Remove their barrel exports with no remaining imports or exports referencing deleted files.
- [ ] No live UI-kit module or runtime behavior changes.
- [ ] Frontend tests, type-check, and lint pass.
