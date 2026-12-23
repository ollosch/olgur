# 03: Remove unused generated UI-kit files

**What to build:** Delete unimported generated UI-kit modules and their barrel exports so no dead files or exports remain in the UI-kit surface.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Remove unimported generated UI-kit modules: unused Card submodules (Action, Footer), unused Field submodules (Content, Error, Legend, Separator, Set, Title), unused Dialog scroll content, unused Dropdown menu submodules (checkbox item, group, radio group/item, shortcut, sub, sub-content, sub-trigger), unused Sheet submodules (close, description, footer, header, title, trigger), unused TagsInput input, and unused Select submodules (group, label, separator).
- [x] Remove their barrel exports with no remaining imports or exports referencing deleted files.
- [x] No live UI-kit module or runtime behavior changes.
- [x] Frontend tests, type-check, and lint pass.

## Comments

- Deleted 27 unimported generated UI-kit modules across card, field, dialog, dropdown-menu, sheet, tags-input, and select, and removed their barrel exports.
- Removed the stale `SheetTrigger` mock entry from `SystemHeader.spec.ts`; no other references remained.
- Verified with `bunx vitest run` (93 files / 1109 tests), `bun run type-check`, and `bun run lint`.
