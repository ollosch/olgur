# 12: Move the resolver tests home

**What to build:** Deleting the Rule-reference module breaks only its own spec. The store spec proves the wiring — that the store supplies the lookup and surfaces the result — not the resolver policy.

**Why:** ADR-0001 item 2 requires tests to move with an extracted seam, but twenty-four resolution-matrix tests still live in the store spec, so the deletion test fails.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] The duplicated Rule-reference matrix tests in the store spec are removed or reduced to a small wiring check.
- [x] Every precedence case — qualifier, link-context slug, global numbers, ambiguity, missing Module, load failure, and ranges — remains covered exactly once in the resolver spec.
- [x] Tree projections keep their thin tests in the store spec.
- [x] Deleting the Rule-reference module leaves no resolver-policy test passing elsewhere.

## Comments

- Removed the five store-spec blocks that re-proved resolver precedence (`resolveRuleReference`, `resolveRuleRange`, `ruleReferenceState`, `hasRuleReference`, `loaded-module lookups`; 23 matrix tests). `content.spec.ts` now keeps one `Rule-reference wiring` check: the lookup covers loaded Modules outside the active set, and the store surfaces the resolver's target, state, range endpoints, and validation outcome (including a disabled target). The two load-failure tests stay because they prove the store feeds its manifest/Rules failure state into the lookup, which the pure resolver cannot cover.
- Filled the resolver-spec gaps the store spec was covering: a link-context slug taking precedence over the global index, Module-local numbers staying case-sensitive, and the qualifier overriding `moduleId` as well as `moduleSlug`.
- Tree projections (`childrenMap`, `ruleDepths`, `flattenedRulesByModule`, `flatRootRules`) keep their thin tests.
- Deletion check: removing `src/lib/ruleReferences.ts` fails every spec that imports the store (module resolution), so no resolver-policy test can pass outside `ruleReferenceResolver.spec.ts`; the 319 tests that still pass touch no Rule-reference policy.
- Checks: `bunx vitest --run` (826 passed), `bun run type-check`, `bun run lint`. No doc change: `docs/reference/frontend/stores.md` already points at the resolver specs plus the thin store-spec projections.
