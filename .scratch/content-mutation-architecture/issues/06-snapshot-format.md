# 06: Share the tree snapshot pass and make release-note order deterministic

**What to build:** Replace the duplicated Rule/Index snapshot passes with one shared, descriptor/adapter-driven tree snapshot helper using chunked/bound parent updates; make `PendingSemanticGroups` and latest-release ordering deterministic.

**Blocked by:** 01, 03

**Status:** ready-for-agent

- [ ] `backend/app/Actions/SnapshotModuleVersion.php`: extract one tree-snapshot helper (shared by Rule and Index) driven by the descriptor/adapters from tickets 01/03: one ID-map pass, chunked inserts, and parent remapping. Remove the duplicated `publishRules`/`publishIndex` algorithms and the unbounded raw `CASE`/`IN` SQL in `bulkUpdateParents`; chunk parent updates (e.g. chunk size 500) with bound parameters or bound per-row/chunk updates so large ASL Core trees never build giant statements. Game data snapshot stays flat through its adapter.
- [ ] `backend/app/Services/PendingSemanticGroups.php`: add explicit ordering `orderBy('changed_at')->orderBy('id')` before selecting changes so pending semantic groups (and release-note order) are deterministic independent of database order; update its docblock/comments.
- [ ] Deterministic latest-release selection: centralize/apply ordering by `released_at` desc, `created_at` desc, `id` desc in `backend/app/Models/Module.php::latestReleasedVersion()` (including its eager-loaded comparator), `backend/app/Http/Controllers/ModuleVersionController.php`, `backend/app/Http/Controllers/SystemManifestController.php`, and `backend/app/Actions/ApplyModuleVersionBackEdit.php` (and any other latest-release query). Keep publish/back-edit locking order from ticket 03.
- [ ] Invariants: one tree snapshot algorithm for Rules and Index; parent remaps work for large trees with bounded SQL; release-note order and latest-release selection are deterministic for equal timestamps.
- [ ] Tests: update `backend/tests/Feature/RuleVersionTest.php`, `IndexEntryVersionTest.php`, `GameDatumVersionTest.php` and add a large-tree snapshot test (at least >1,000 Rules and Index entries with parent/child chains) asserting all version rows and remapped parent ids; add a `PendingSemanticGroups`/publish test with equal `changed_at` values and distinct ids asserting `changed_at, id` order and release-note coverage/order; add tie-break tests for equal `released_at` (different `created_at`/ids) in `ModuleVersionTest.php`, `ModuleVersionControllerTest.php`, `SystemManifestControllerTest.php`, and `ModuleVersionBackEditTest.php`.
- [ ] Update `docs/reference/backend.md` Module Versions/Back-edits, publishing/release notes, and Draft Content Writes notes for deterministic ordering and chunked snapshot behavior.
- [ ] Verify with `docker exec olgur-workspace-1 composer test`.
