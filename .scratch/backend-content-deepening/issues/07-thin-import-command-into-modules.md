# 07: Thin `import:game` command into callable import modules

**What to build:** The `import:game` command becomes a thin argument-and-reporting adapter. Manifest parsing, module/content orchestration, core reconciliation, user provisioning, version publishing, and the comment-tolerant JSON reader move into callable import modules. `ImportCounter` is left untouched for now.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] `import:game` retains its CLI options, output behavior, transaction boundaries, and rule-number integrity guarantees.
- [x] Manifest parsing, content loops, core-module reconciliation, provisioning, version publishing, and the comment-tolerant JSON reader live in callable import modules rather than the console command.
- [x] Import orchestration can be exercised through the command and its callable module without requiring console argument handling for coverage.
- [x] Comment-bearing JSON manifests with line comments, block comments, and trailing commas still import.
- [x] `ImportCounter` behavior is unchanged and explicitly left alone.
- [x] Importer feature tests pass through the command or callable import module, as appropriate.
- [x] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.

## Comments

- Resolved. `ImportGame` is now a thin CLI adapter mapping options to `GameImportOptions` and delegating to `GameImporter` with an `ImportReporter` (`ConsoleImportReporter` preserves output channels). Extracted callable modules: `GameImportManifestLoader`, `GameImportModuleProcessor`, `GameImportCoreReconciler`, `GameImportUserProvisioner`, `GameImportVersionPublisher`, `JsonFileReader`, plus typed `GameImportManifest`/`GameImportModule` data objects. Preserved CLI options, order, transaction/locking boundaries, output messages, and rule-number integrity verification. Added direct callable orchestration tests and comment/trailing-comma coverage; `ImportCounter` and `ModuleDataImporter` were left untouched. Updated `docs/reference/backend.md`.
