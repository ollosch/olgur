# 08: Enforce the single SOP/formation invariant under the write seam

**What to build:** Enforce the one-SOP/one-formation-per-Module invariant with a Module row lock + recheck inside `DraftMutation`, without adding a database unique constraint.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Do NOT add a database unique constraint/index for singleton game-data types (owner declined); leave `backend/database/migrations/2026_04_07_142850_create_game_data_table.php` schema unchanged for this.
- [ ] Keep early validation in `backend/app/Rules/UniqueModuleSop.php` and `backend/app/Rules/UniqueModuleFormation.php` for ordinary 422 responses from `ValidatesGameDatum`/requests.
- [ ] In `backend/app/Actions/DraftMutation.php`, after locking the Module row for create/update Game data, recheck the authoritative invariant: if the resulting `type` is `sop` or `formation`, ensure no other GameDatum row in the Module has that same type (excluding the updated row); on conflict throw `ValidationException` on `type` with the existing singleton message. This applies to create and update (including changing a non-singleton row into a singleton type) and closes the concurrent duplicate window.
- [ ] Update `backend/app/Models/Module.php` docblocks (`sop()`, `formation()`) to say the invariant is enforced under the Module-locked Draft mutation seam, not just pre-transaction validation.
- [ ] Invariants: a Module can hold at most one `sop` and one `formation` in committed database state; concurrent/action-level duplicates fail with the same validation response; existing update-keeping-same-row behavior still succeeds.
- [ ] Tests: extend `backend/tests/Feature/GameDatumControllerTest.php` (duplicate store/update 422, keeping existing row allowed, another Module allowed) and add action-level tests (direct `DraftMutation` create/duplicate update throws `ValidationException`, not a DB error) in `GameDatumTest.php`/new `SingleGameDatumInvariantTest.php`. Update `backend/tests/Feature/GameDatumVersionTest.php` if needed.
- [ ] Update `docs/reference/backend.md` GameDatum section (`sop`/`formation` singleton enforcement under the locked Draft mutation seam, no DB unique constraint) and Module accessor notes.
- [ ] Verify with `docker exec olgur-workspace-1 composer test`.
