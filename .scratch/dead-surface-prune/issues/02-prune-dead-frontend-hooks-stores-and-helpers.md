# 02: Prune dead frontend hooks, stores, and helpers

**What to build:** Remove verified dead frontend interface surface: unused render-context and online hooks, dead IndexedDB exports, the unused panel-tab value, unconsumed version-status fields, write-only System-store state, test-only capabilities/helper exports, and the single-entry table-helper registry. Live behavior and tests move to the real interfaces.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Unused `provideRuleRenderContext` and its injection key are removed from the rule-content renderer interface.
- [x] `onOnline` and its callback registry are removed from the online composable; related tests are updated or removed.
- [x] `idbClear` is removed from production exports; `closeIdb` and `idbPut` leave the public production interface unless required, in which case they live in test support instead.
- [x] The unused `'proofread'` panel-tab value is removed while live proofreading UI remains.
- [x] Unconsumed `versionString` and `revision` fields are removed from the version-status composable return while its existing display fields keep working.
- [x] Write-only `presentations` cache state is removed from the System store.
- [x] Test-only `canPublishRelease` is removed from the content store and its tests adjusted; the release dialog keeps its own gating.
- [x] The single-entry table-helper registry and slug lookup are removed; the Game table calls the To Hit helper directly with unchanged calculation behavior, and generic helper indirection is simplified or removed.
- [x] Verified test-only helper exports such as `isRuleRangeReference` are removed or moved out of production interfaces and tests updated.
- [x] Tests for removed code are removed or updated; frontend tests, type-check, lint, and reference docs pass/updated.

## Comments

- Removed `provideRuleRenderContext` and its injection key/fallback path; renderer context now comes only from the explicit Module id.
- Removed `onOnline` callback registry, `idbClear`, `closeIdb`, and production `idbPut`; test IndexedDB setup lives in `frontend/src/__tests__/helpers/idbTestSupport.ts`, with `idb.ts` closing its cached connection on `versionchange`.
- Removed the `'proofread'` panel tab, `versionString`/`revision` return fields, System-store `presentations` cache, `canPublishRelease`, `lib/tableHelpers.ts` and `TableHelperDefinition`; `GameTable` calls `toHitHelper` directly for slug `to-hit`.
- Removed `isRuleRangeReference`; repo-wide checks found no other test-only helper export without a production caller (other test-imported helpers are used by production code or part of exported interfaces).
- Updated reference docs under `docs/reference/` for removed table helper registry, capability, and reconnect callback documentation.
- Verified with `bunx vitest run` (93 files / 1109 tests), `bun run type-check`, and `bun run lint`.
