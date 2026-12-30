# 02: Refuse mutating import/compile commands in production

**What to build:** Block `import:game`, `formations:compile`, `tables:compile`, and programmatic `GameImporter::execute()` when the app environment is production.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Add an early production guard at the start of `ImportGame::handle()`, `CompileFormations::handle()`, and `CompileTables::handle()`: if `app()->isProduction()`, print a clear error and return failure before reading/writing files or touching the database. Leave read-only lint commands unaffected.
- [ ] Add the same production refusal at the start of `GameImporter::execute()` before manifest loading/transaction so programmatic callers cannot bypass the command guard; no override flag.
- [ ] Add tests using an overridden production environment (restored afterwards) asserting each command fails/refuses and writes nothing, `GameImporter::execute()` refuses without DB writes, and local/testing behavior remains unchanged.
- [ ] Update docs where import/compile commands are documented (`docs/reference/backend.md`, `docs/reference/bcs-counter-extraction.md` if relevant) to state they refuse in production.
- [ ] Run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.
