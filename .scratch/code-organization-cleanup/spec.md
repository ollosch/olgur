# Tool-Owned Frontend Files And Import Service Folder

Status: ready-for-agent
Type: spec
Date: 2026-12-30
Source: Owner grilling session on 2026-12-30 (questions Q3 and Q5).

## Problem Statement

Tool code is scattered across type-based folders. `lib/asl/` exists for one tool, while other tool libs (`terrainChart`, `formation*`, `table*`, `sop*`), tool stores (`formationManager`, `terrainChart`, `tankTool`), and components (`components/tank`, `components/formations`, mixed `components/game-data`) live beside core files. It is hard to tell what belongs to a Tool and what belongs to Olgur core.

On the backend, the import pipeline is a cluster of `Services/*Import*` files mixed with unrelated domain services. The owner wants the import service files grouped in a subfolder; otherwise the Services layer is acceptable as-is and no broad refactor is wanted.

## Solution

Give every frontend Tool one colocated folder under `frontend/src/tools/<tool>/` with its own `components/`, `lib/`, `store/` (and tool-specific `types.ts`/`data/` where needed). Keep the shared tool shell and the tool registry in core. Tools own their own Pinia session stores; there is no runtime "tool store access" API and core never imports tool internals except through the approved seams.

Group the backend import pipeline services into `backend/app/Services/Import/` with namespace `App\Services\Import`. Otherwise leave the Services layer as-is.

## Implementation Decisions

### Frontend tool layout

Target shape:

```
frontend/src/tools/
  shell/             ToolSurface, ToolSurfaceHeader, toolSurface.ts
  sop/               components, lib, store (tool-specific session state; shared open state stays core)
  table/             components, lib (GameTable, GridBlock, ModifierListBlock, TablePicker, TableSurface, table libs; open state stays core gameDataPanel)
  formation-manager/ components, lib, store
  terrain-chart/     components, lib, data, store
  tank/              components, lib, store
```

- ASL-specific helpers stay inside the tool that uses them (`terrain-chart`, `tank`); `tools/asl` is not created because ASL is a System, not a Tool. Only genuinely cross-tool ASL helpers may stay in `lib/asl/`.
- Core owns: `lib/search.ts`, `lib/searchProviders.ts`, `lib/searchResults.ts`, `composables/useSearchToolRegistry.ts`, `stores/gameDataPanel.ts` (open flags, selected table, shared shell state), and all non-tool stores/libs/components (`systems/`, reader, auth, cache, bookmarks, history, etc.).
- Each Tool keeps its own Pinia store under its tool folder (`tools/formation-manager/store/`, `tools/terrain-chart/store/`, `tools/tank/store/`). No core store is added just to broker tool state.
- Core interacts with tools only through the search provider registry, `gameDataPanel` open actions, and the tool surface components mounted by `SystemView`. Existing provider/action seams are kept; no runtime capability/plugin system is introduced.
- Move `components/game-data` tool surfaces out to their owning tool folders; keep only shared shell pieces in `tools/shell/`. Update all imports, Vitest specs/stubs, and `docs/reference/frontend.md` / focused reference path lists.
- No behavior change: pure file/structure move.

### Backend import services

Move the import pipeline into `backend/app/Services/Import/` (`App\Services\Import`):

- `GameImporter`, `GameImportCoreReconciler`, `GameImportManifestLoader`, `GameImportModuleProcessor`, `GameImportUserProvisioner`, `GameImportVersionPublisher`, `ImportReporter`, `ConsoleImportReporter`, `ModuleDataImporter`, `JsonFileReader`.
- Keep `App\Data\GameImport*` value objects where they are.
- Update all imports in `app/`, `tests/`, and references in `docs/reference/backend.md`.
- No behavior change.

## Testing Decisions

- Frontend: `bun run type-check`, `bun run lint`, and Vitest unit suite cover moved imports/specs; verify no core file imports tool-private modules beyond the allowed seams.
- Backend: `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.

## Out of Scope

- Refactoring the rest of `backend/app/Services` or moving pure helpers to `Support`.
- A plugin system, runtime tool registration, or cross-tool store access API.
- Changing any Tool behavior.

## Further Notes

- Q5 owner decision: leave Services as-is apart from the Import subfolder; avoid adding new single-use wrapper services.
- Q6 shared live Formation Manager sessions were dropped for now; no architecture work is included here.
