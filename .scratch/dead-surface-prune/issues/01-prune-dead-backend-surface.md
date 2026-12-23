# 01: Prune dead backend surface

**What to build:** Remove verified dead backend interface surface and its frontend mirrors: the phantom version-detail route, the dead `sort_rules_by` setting, the unused server-side `acronym_popups` membership setting, test-only model helpers, and placeholder scaffolding. Tests and reference docs are updated; preserved features stay untouched.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The version resource route no longer registers `show`, which has no controller action or caller.
- [x] `sort_rules_by` is removed from the typed System config, create validation, update preservation/serialization, backend tests, frontend create/edit System forms, frontend domain types, and reference docs; rule ordering remains `sort_order`.
- [x] Server-side `acronym_popups` is removed from Membership config, update validation, and backend tests; the device-local acronym preference still works.
- [x] Test-only model helpers (`Module` table/game-data lookups, `System` public-availability helper, and the transitive released-version helper) are removed with tests that only exercised them; `Module` SOP accessor and production discovery scope remain.
- [x] The default `inspire` console route and placeholder example test are removed.
- [x] Preserved behavior is untouched: payments stub, ordnance/vehicle Game data, proofread game-data backend support, auth/registration gating, discoverable/presentation routes, and `ImportCounter`.
- [x] Backend tests, coverage/type-coverage, static analysis, Pint, and Rector pass; frontend tests, type-check, and lint pass for the mirrored form/type removals.

## Comments

- Removed `versions.show`, `sort_rules_by` (backend config/validation/preservation, frontend type/forms/tests, reference docs), server-side `acronym_popups`, test-only Module/System helpers, the `inspire` console route, and `ExampleTest`.
- `Module::sop()` and `System::scopePubliclyAvailable()` kept for production callers.
- Verified with `composer test` (916 passed, 100% coverage/type coverage, PHPStan/Pint/Rector clean), `bun run type-check`, `bunx vitest run` (93 files / 1114 tests), and `bun run lint`.
