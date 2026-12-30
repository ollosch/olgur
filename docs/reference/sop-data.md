# Sequence of Play Data Reference

> **LLM REFERENCE — terse by design.** This guide documents the SOP `sop` Game data source/import contract and the tool-grouped membership preference payload. It complements [backend.md](backend.md) (generic Game data, import, and membership mechanics) and [frontend/ui-shell.md](frontend/ui-shell.md) / [frontend/types.md](frontend/types.md) (SOP viewer and content types).

## SOP Game Data Source And Import

- Every module definition may declare an `sop` game-data file; the key may also be nested under a module `data` object (generic module data-file declaration is in [backend.md](backend.md)).
- SOP source data is a single JSON object and must follow the standard `SopDocument` schema used by the frontend viewer (`frontend/src/tools/sop/types.ts`, summarized in [frontend/types.md](frontend/types.md)); the backend stores it opaquely and the frontend owns viewer parsing.
- The SOP source JSON `title` (trimmed) becomes the imported `game_data.name`; when the title is absent or empty the name falls back to `Sequence of Play`.
- The imported record keeps the known `id` `asop` and slug `sop-asop`.
- A module has at most one `sop` row (declared by `GameDataType::singletonMessage()` and enforced by `App\Rules\UniqueModuleGameDatumType`; see [backend.md](backend.md)).

## Membership SOP Preferences

- Tool-grouped membership config key `sop` has shape `{ hidden_topics: string[] }`: topic slugs the player has hidden.
- `UpdateMembershipConfigRequest` validates `config.sop` as an optional array/object with optional `hidden_topics` array of strings.
- `MembershipConfig::fromArray`/`toArray` normalize missing/invalid values to the safe default `sop.hidden_topics: []` and round-trip all keys.
- `PATCH /api/me/memberships/{system}` merges the submitted subset into stored config, so saving only `sop` preserves `terrain_chart`, `quickslots`, `bookmarks`, and `selected_module_id`; the former top-level `ignored_tags` key is removed pre-production (no migration).
- Frontend `SopPreferenceState` exposes the same data as `{ hiddenTopics }`; viewer save sends `{ sop: { hidden_topics } }` (see [frontend/ui-shell.md](frontend/ui-shell.md)).

## Key Files

- Import: `backend/app/Services/Import/GameImportModuleProcessor.php`, `backend/app/Services/Import/ModuleDataImporter.php`, `backend/app/Models/GameDatum.php`, `backend/app/Rules/UniqueModuleGameDatumType.php`
- Preferences: `backend/app/Data/MembershipConfig.php`, `backend/app/Http/Requests/UpdateMembershipConfigRequest.php`
- Frontend SOP contract/viewer: `frontend/src/tools/sop/types.ts`, `frontend/src/tools/sop/components/SequenceOfPlay.vue`, `frontend/src/tools/sop/lib/sopContent.ts`
