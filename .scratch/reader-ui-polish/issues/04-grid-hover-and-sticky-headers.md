# 04: Add GridBlock hover row/column highlight and sticky headers

**What to build:** In generic `GridBlock` tables (including IFT), highlight the hovered row and column and make the top header row and left header column sticky while scrolling.

**Blocked by:** None

**Status:** resolved

- [x] Track hovered row/column in `GridBlock.vue` (cell/header mouseenter+leave) and apply a subtle row+column highlight distinct from the click-toggle `bg-primary` highlight; clear on leave and keep click highlighting behavior intact.
- [x] Make top header cells sticky at the top and left header-column cells sticky at the left (including corner cell layering/opaque background), restructuring the `Header`/scroll wrapper (`GridBlock` / `TableSurface`) so sticky works across both vertical and horizontal scrolling.
- [x] Add/extend component tests (hover classes on enter/leave, click highlight preserved, sticky classes/structure) and update `docs/reference/frontend.md`/table docs if needed.
- [x] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (GameTable/GridBlock/TableSurface specs).
