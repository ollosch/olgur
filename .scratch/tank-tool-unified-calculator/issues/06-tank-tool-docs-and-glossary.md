# 06: Update Tank Tool, shared shell, store docs and glossary

**What to build:** Update reference documentation and the glossary to match the merged tool toolbars, Reference list behaviour/quick actions, unified Tank Tool calculator/pickers/results/conditions, and deferred bookmarks.

**Blocked by:** 01 (merged tool toolbar), 02 (Reference list behaviour), 03 (searchable unit picker), 04 (unified calculator), 05 (Reference quick actions)

**Status:** resolved

- [x] Update `docs/reference/frontend/asl-tank-tool.md` for merged Tank toolbar, Reference/Calculator toggle, uniform calculator state, Reference search/filter/empty/quick-action behaviour, searchable pickers, pure To Kill and Include To Hit modes, card anatomy, collapsible profile, conditions simplification, and deferred bookmarks.
- [x] Update shared docs affected by `ToolSurface` merged toolbars and Tank Tool view/store changes (for example `ui-shell.md`, `stores.md`).
- [x] Add resolved domain terms to `GLOSSARY.md` (`Tank Tool`, `Given hit`, `Per shot`, `Any aspect`) without implementation details.
- [ ] Update verification checklist references to the new/updated tests and mark the spec complete when every ticket is resolved.
- [x] Verify documentation names/hooks match implementation and frontend checks remain green.
