# 02: Move backend import pipeline services into a subfolder

**What to build:** Group the backend import pipeline services in `backend/app/Services/Import/` with namespace `App\Services\Import`, updating imports and docs with no behavior change.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Move `GameImporter`, `GameImportCoreReconciler`, `GameImportManifestLoader`, `GameImportModuleProcessor`, `GameImportUserProvisioner`, `GameImportVersionPublisher`, `ImportReporter`, `ConsoleImportReporter`, `ModuleDataImporter`, and `JsonFileReader` from `backend/app/Services/` to `backend/app/Services/Import/`.
- [ ] Update namespace declarations and all imports in `app/`, `tests/`, and `docs/reference/backend.md`; keep `App\Data\GameImport*` value objects in place.
- [ ] Update any path references in command/service error messages or docs if they name service class paths.
- [ ] Run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.
