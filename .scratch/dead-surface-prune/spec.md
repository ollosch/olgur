# Prune dead interface surface — spec

Status: complete
Type: spec
Date: 2026-12-23
Source: architecture review 2026-12-21, candidate #10

## Problem Statement

Backend and frontend interfaces expose verified dead surface: a registered version-detail route has no controller action, two configuration keys are stored or accepted without a real reader, several model helpers exist only for tests, frontend modules export unused hooks and test-only helpers, store members are written but never read, and a single-entry table-helper registry adds indirection with no leverage. Unused generated UI-kit files and placeholder scaffolding also remain. This widens the interface beyond the implementation, misleads callers about available behavior, and forces tests to cover code no user can reach.

## Solution

Remove every verified dead item from the architecture review's dead-surface audit and update affected callers, tests, and reference documentation. Keep deliberately live or postponed behavior untouched: ordnance and vehicle Game data, proofread game-data support and proofread UI, archived reference content, the payments stub and self-service discovery subsystem, registration/auth gating, and the `ImportCounter` experiment. No new abstraction or seam is introduced by pruning.

## User Stories

1. As a maintainer, I want every registered version route to map to a real controller action, so the route table no longer promises a version-detail operation that does not exist.
2. As a System admin, I want the System creation and edit surfaces to stop offering a “sort rules by” selector that changes nothing, so configuration reflects real behavior.
3. As a System admin, I want the server and client types not to carry the unused `sort_rules_by` setting, so configuration validation and serialization stay honest.
4. As a player, I want the server-side Membership configuration not to carry an unused `acronym_popups` duplicate while my device-local acronym setting keeps working, so one setting has one owner.
5. As a maintainer, I want model helpers used only by tests (Module table/game-data lookup helpers, System public-availability helper, and the transitive released-version helper) removed, so the model interface contains only production behavior.
6. As a maintainer, I want placeholder console and test scaffolding removed, so the repository has no dead example surface.
7. As a maintainer, I want the unused `provideRuleRenderContext` arm removed from the rule renderer, so its interface exposes only the context path real renderers use.
8. As a maintainer, I want the unused `onOnline` callback registry removed from the online composable, so reconnect callbacks are not advertised when no production caller exists.
9. As a maintainer, I want unused or test-only IndexedDB helper exports removed from production modules, moving any test-only setup helpers into test support where they remain necessary.
10. As a maintainer, I want the unused `'proofread'` panel-tab value removed, so panel-tab types match real tabs while live proofreading UI remains untouched.
11. As a maintainer, I want unconsumed `versionString` and `revision` returns removed from the version-status composable interface while keeping the computed display badge working.
12. As a maintainer, I want the write-only `presentations` cache member removed from the System store, so state is not stored for a reader that never exists.
13. As a maintainer, I want the test-only `canPublishRelease` capability removed from the content store, so the content store exposes only capabilities with a real surface.
14. As a player, I want the To Hit table helper to keep working while its single-entry registry indirection is removed and the table calls the To Hit calculator directly.
15. As a maintainer, I want unimported generated UI-kit files and their barrel exports removed, so dead files do not clutter the module surface.
16. As a maintainer, I want tests that only exercised deleted dead helpers removed and remaining tests updated, so the suite verifies live behavior only.
17. As a maintainer, I want reference documentation updated wherever a removed route, config field, store member, or helper was documented.
18. As a player, I want no behavior change to any live screen or route after pruning, so cleanup is invisible in use.
19. As a maintainer, I want deliberately preserved data and postponed features left untouched, so pruning does not cut into work in progress.
20. As a maintainer, I want each deletion justified by a repo-wide usage check, so only genuinely uncalled surface is removed.

## Implementation Decisions

### Backend dead surface

- Remove `show` from the version resource route; the version controller has no show action and no frontend caller. Do not implement a new version-detail endpoint in this spec.
- Remove `sort_rules_by` from the typed System configuration, System creation validation, System update preservation, serialization, frontend System create/edit forms, frontend domain types, and backend/frontend tests and reference docs. Ordering continues to use `sort_order` everywhere.
- Remove `acronym_popups` from the server-side Membership configuration, membership config update validation, and backend tests. The device-local acronym preference remains owned by the frontend app-settings store.
- Remove test-only model helpers: Module `tables()` and `resolveGameDatum()`, System `isPubliclyAvailable()`, and Module `hasReleasedVersion()` when unused in production. Keep `Module::sop()` because request validation uses it, and keep the production publicly-available query scope used by discovery.
- Remove the default `inspire` console route and the placeholder `ExampleTest`.
- Do not remove preserved items: `StubbedPayments`, `ModuleConfig`, ordnance/vehicle Game data, proofread game-data backend support, registration/auth gating, discoverable/presentation routes, or `ImportCounter`.

### Frontend dead surface

- Remove the unused `provideRuleRenderContext` export and its injection key from the rule-content renderer module.
- Remove `onOnline` and its callback registry from the online composable; update or remove the corresponding tests.
- Remove `idbClear` from production exports and remove `closeIdb`/`idbPut` from the public production interface unless they are required as test-support helpers; if tests need IndexedDB setup, keep them in test support instead.
- Remove the unused `'proofread'` value from the panel-tab union.
- Remove unconsumed `versionString` and `revision` fields from the version-status composable return while preserving the internal computations and existing `displayVersion`/`hasReleasedVersion`/`releasedAt` outputs.
- Remove the write-only `presentations` cache member from the System store; callers that need presentation data use the existing returned result/local state.
- Remove the test-only `canPublishRelease` capability from the content store and delete or adjust its tests; the release dialog keeps its own release gating.
- Remove the single-entry table-helper registry and slug lookup; the Game table calls the To Hit helper directly. Keep the table calculation behavior and tests, and simplify/remove generic helper types that exist only for the registry.
- Remove dead helper exports that tests use exclusively (`isRuleRangeReference` and similar verified test-only exports), updating tests to exercise live behavior.
- Remove unimported generated UI-kit files and their barrel exports: unused Card submodules (Action, Footer), unused Field submodules (Content, Error, Legend, Separator, Set, Title), unused Dialog scroll content, unused Dropdown menu submodules (checkbox item, group, radio group/item, shortcut, sub, sub-content, sub-trigger), unused Sheet submodules (close, description, footer, header, title, trigger), unused TagsInput input, and unused Select submodules (group, label, separator).
- Do not remove live proofread UI, `StubbedPayments`/self-service UI, archived frontend reference code, or any module with a real production caller.

### Documentation and verification

- Verify every deletion with a repo-wide search across backend, frontend, tests, config, and scripts before removing it. Any item with a genuine caller stays or is surfaced for a separate decision.
- Update backend and frontend reference documentation wherever removed routes, config keys, store members, or helper interfaces were documented.
- No data migration or compatibility code is added.

## Testing Decisions

- Good tests verify live external behavior; there are no tests for deleted code. Existing feature, policy, store, view, and component suites remain the verification surface.
- Backend tests that only cover removed config keys, phantom routes, or test-only model helpers are removed or rewritten around the live behavior they supported. Ensure existing controller, policy, and configuration coverage still meets the 100% coverage and type-coverage requirements after deletion.
- Frontend tests covering removed hooks, store members, single-entry registry behavior, and unused UI files are removed or moved to the live module interface they exercised; all existing live behavior tests remain green.
- Prior art is the existing test suites and their coverage gates. Required checks: backend full test suite (coverage, type coverage, PHPStan, Pint, Rector) and frontend tests, type-check, and lint.

## Out of Scope

- Removing or rewriting deliberately preserved features: ordnance/vehicle data or viewer, proofreading (backend or live UI), payments stub, discoverable/presentation subsystem, registration/auth gating, archived frontend reference code, `ImportCounter`.
- Removing table-content validation (handled by the backend content deepening spec).
- Adding new features, new abstractions, or implementing version history UI.
- Authoring chrome separation (candidate #17, postponed).
- Data migration, content cleanup, or acronym data fixes.

## Further Notes

- Domain vocabulary follows `GLOSSARY.md`; architectural vocabulary follows the codebase-design skill.
- This spec is the mechanical cleanup bundle from architecture review candidate #10. If a new dead item is found during the work, include it only after confirming zero production callers and no conflict with deliberate preservation notes.
- Follow-up after completion: `frontend/archive/` (retired standalone tables/tools reference code) was removed by user decision and its Vitest/ESLint exclusions were removed.
