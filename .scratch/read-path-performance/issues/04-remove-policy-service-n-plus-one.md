# 04: Remove N+1 queries in SystemPolicy lint and RuleNumberIntegrity conflicts

**What to build:** Replace per-Module editor/latest-version queries in lint authorization and rule-number conflict checks with single-query lookups.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Update `backend/app/Policies/SystemPolicy.php::lint` to use the existing single-query editor check (`System::hasEditorSubscription($user)` or equivalent) instead of loading every Module and calling `isEditor()` per Module; keep the same admin/editor authorization outcome. Do not change lint report scoping owned by the separate `lint-scope` ticket.
- [ ] Update `backend/app/Services/RuleNumberIntegrity.php::conflictsWithLatestReleases` to resolve sibling Modules' latest released version IDs in one query/join instead of calling `latestReleasedVersion()` per Module, preserving the global-number guard, collation-aware chunked SQL comparison, SQLite chunking, and returned unique conflicts.
- [ ] Coordinate with the security `lint-scope` / `rule-number-integrity` work; this ticket owns query batching only.
- [ ] Add query-count regression tests in `backend/tests/Feature/SystemLintTest.php` and `backend/tests/Feature/RuleNumberIntegrityTest.php`: outcomes unchanged across admin/editor/non-editor and local/global numbers, and query counts stay flat as sibling Module counts grow.
- [ ] Verify `docker exec olgur-workspace-1 composer test`.
