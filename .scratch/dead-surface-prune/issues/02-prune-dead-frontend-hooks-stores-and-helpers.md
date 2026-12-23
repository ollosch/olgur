# 02: Prune dead frontend hooks, stores, and helpers

**What to build:** Remove verified dead frontend interface surface: unused render-context and online hooks, dead IndexedDB exports, the unused panel-tab value, unconsumed version-status fields, write-only System-store state, test-only capabilities/helper exports, and the single-entry table-helper registry. Live behavior and tests move to the real interfaces.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Unused `provideRuleRenderContext` and its injection key are removed from the rule-content renderer interface.
- [ ] `onOnline` and its callback registry are removed from the online composable; related tests are updated or removed.
- [ ] `idbClear` is removed from production exports; `closeIdb` and `idbPut` leave the public production interface unless required, in which case they live in test support instead.
- [ ] The unused `'proofread'` panel-tab value is removed while live proofreading UI remains.
- [ ] Unconsumed `versionString` and `revision` fields are removed from the version-status composable return while its existing display fields keep working.
- [ ] Write-only `presentations` cache state is removed from the System store.
- [ ] Test-only `canPublishRelease` is removed from the content store and its tests adjusted; the release dialog keeps its own gating.
- [ ] The single-entry table-helper registry and slug lookup are removed; the Game table calls the To Hit helper directly with unchanged calculation behavior, and generic helper indirection is simplified or removed.
- [ ] Verified test-only helper exports such as `isRuleRangeReference` are removed or moved out of production interfaces and tests updated.
- [ ] Tests for removed code are removed or updated; frontend tests, type-check, lint, and reference docs pass/updated.
