# 13: Keep the Core-module constraint in the base schema and remove the repair service

**What to build:** Remove the historical Core-module repair service and migration, and move the generated `core_flag` column plus unique `(system_id, core_flag)` constraint into the base `modules` migration so a fresh database enforces one Core per System without data-preservation code.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Delete `backend/app/Services/CoreModuleInvariant.php` and `backend/database/migrations/2026_11_27_000000_enforce_single_core_module.php`. Write no data-preservation/repair code.
- [ ] Update `backend/database/migrations/2026_04_07_114408_create_modules_table.php::up()` to define the generated numeric flag `core_flag` (`tinyInteger('core_flag')->virtualAs('NULLIF(is_core, 0)')`, keeping the MariaDB-compatible numeric generated type/comment) and the unique constraint `['system_id', 'core_flag']` in the base table creation so non-core rows remain unconstrained and a system can have at most one core. Remove the old migration's down/up behavior entirely; update any schema expectations/docs that referenced the historical migration.
- [ ] Replace `backend/tests/Feature/CoreModuleInvariantTest.php` repair tests with schema-invariant tests (in `ModuleTest.php` or a focused new test file): second core module for a system throws `QueryException`, many non-core modules allowed, different systems may each have one core; no tests for deleted repair methods. Keep coverage/type coverage at 100%.
- [ ] Rebuild the dev DB as part of applying this ticket (`docker exec olgur-workspace-1 php artisan migrate:fresh --force`, re-importing ASL data with `docker exec olgur-workspace-1 php artisan import:game data/asl --fresh --no-interaction` if needed); do not write data-preservation migrations for existing dev data.
- [ ] Update `docs/reference/backend.md` System/Module/core sections if they mention the historical repair or constraint source, to state the base schema enforces one Core per System.
- [ ] Verify with `docker exec olgur-workspace-1 composer test`.
