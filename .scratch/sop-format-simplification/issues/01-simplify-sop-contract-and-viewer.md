# 01: Simplify SOP contract, viewer, and content helpers

**What to build:** The shared Sequence of Play viewer and content helpers render the simplified Sequence of Play contract end to end from portable fixtures: explicit node `type`s, line arrays without wrapper objects, structured `rule` and `links` nodes, literal prose with explicit punctuation, per-list delimiter styles (`brace`, `bracket`, `parenthesis`, `none`), optional phase `steps` or `parts`, optional step `number`, optional topic `ref` rendered as a rule link, and removal of phase and part slugs. Existing Sequence of Play surface, filtering, search, nested-list presentation, and membership-preference behaviour remain green.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The content contract matches the approved simplified shape: explicit node `type` discriminants, `SopLine = SopNode[]`, and the `text`, `group`, `rule`, `links`, and `list` node kinds.
- [x] Phases accept either direct `steps` or optional `parts`, never both; phase and part slugs are removed while topic slugs remain.
- [x] `intro`, `pre_game`, phase descriptions, step `number`, step `actor`, phase `marker`, topics, topic `ref`, and presentation settings remain optional.
- [x] The viewer renders structured rule links and link groups through the existing Module-aware rule link seam, including label visibility, `labelSeparator`/`separator` defaults, and hiding separators for invisible references.
- [x] List nodes render all four delimiter styles and the code-owned semicolon separator only between visible items; empty lists hide their delimiters and separators.
- [x] Hidden nodes, lines, steps, parts, and phases disappear as before, including punctuation owned by conditional fragments; no punctuation is inferred from grammar and no full stops are auto-appended.
- [x] Topic refs in the settings popover render as rule links when present; topics without refs still filter normally.
- [x] Phase expansion state, filtering, search, nested-list inline/popup modes, save/reset preferences, and the responsive surface still work.
- [x] Portable-fixture viewer and content tests cover the simplified contract, with existing surface tests green.
- [x] Old contract compatibility and data migration are not implemented; they are intentionally unnecessary.

## Comments

- Approved spec: `.scratch/sop-format-simplification/spec.md`.
- Do not preserve or migrate old data or files; the filesystem is snapshotted hourly.
- Resolved. Simplified `frontend/src/types/sop.ts` to explicit node types and `SopLine = SopNode[]`; updated `sopContent.ts` helpers and viewer components (`SopNodes.vue`, new `SopStepItem.vue`, `SequenceOfPlay.vue`, `SopSettingsPopover.vue`) for rules/links/lists, optional step numbers, phase steps/parts, and position-derived phase keys. Reworked portable-fixture tests in `sop-content.spec.ts`, `sequence-of-play.spec.ts`, `sopSurface.spec.ts`, `SystemView.spec.ts`, and updated frontend reference docs. Verified: `bunx vitest run` (85 files / 1041 tests), `bun run type-check`, `bunx oxlint .`, `bunx eslint . --cache`.
- Code-review follow-up: simplified `SopNodes.vue` helpers to call typed `sopContent` functions directly; added `SopStepItem.vue` to `docs/reference/frontend/ui-shell.md` Key Files.
