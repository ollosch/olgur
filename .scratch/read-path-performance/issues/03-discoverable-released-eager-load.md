# 03: Filter Discoverable version eager-load to released versions in SQL

**What to build:** Stop Discoverable systems from loading unreleased Module versions and filtering them in PHP.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Update `backend/app/Http/Controllers/DiscoverableSystemsController.php` to eager-load `modules.versions` filtered with `whereNotNull('released_at')` in the query; keep the existing publicly-available core-release query and system ordering.
- [ ] Update `backend/app/Http/Resources/DiscoverableSystemResource.php` and/or `Module::latestReleasedVersion()` to use the filtered released versions consistently, so `release_summary.released_module_count` and `released_modules` still list only Modules with a released version and keep declarations/redaction intact.
- [ ] Add/update tests in `backend/tests/Feature/DiscoverableSystemsTest.php` proving unreleased versions are excluded (including systems with only unreleased expansion versions), response shape stays redacted, and query-count/eager-load assertions show unreleased versions are not loaded.
- [ ] Verify `docker exec olgur-workspace-1 composer test`.
