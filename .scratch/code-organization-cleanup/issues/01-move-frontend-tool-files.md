# 01: Move frontend tool files into colocated tool folders

**What to build:** Reorganize tool-owned frontend components, libs, and stores into `frontend/src/tools/<tool>/` with `components/`, `lib/`, and `store/` subfolders, keeping the shared tool shell and core seams in place. Pure move, no behavior change.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Create `frontend/src/tools/` layout from the spec: `shell`, `sop`, `table`, `formation-manager`, `terrain-chart`, `tank`.
- [ ] Move tool-owned files: tank components/libs/store (including `lib/asl/*` used only by tank), terrain chart components/libs/data/preferences/store, Formation Manager components/libs/store, SOP components/libs, Table components/libs; move tool-specific types alongside their tool.
- [ ] Keep core files in place: `lib/search*.ts`, `composables/useSearchToolRegistry.ts`, `stores/gameDataPanel.ts`, and shared shell components under `tools/shell/`.
- [ ] Update all imports across `src/`, tests, and stubs; update `docs/reference/frontend.md` and the focused reference file lists to the new paths.
- [ ] Confirm tool stores are owned by their tool folder and no core file imports a tool store privately except through `useSearchToolRegistry` / `gameDataPanel` / tool surface mounting.
- [ ] Run `bun run type-check`, `bun run lint`, and the frontend unit tests (no behavior changes expected).
