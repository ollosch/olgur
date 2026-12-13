# 16: Use one Rule-reference resolver

**What to build:** Consolidate Rule-reference precedence into one resolver that returns the resolved target and link state. `resolveRuleReference`, `ruleReferenceState`, `hasRuleReference`, and `hasSingleRuleReference` become thin projections of that result, and callers stop re-deriving policy from exported lookup maps.

**Why:** The same precedence — qualifier, global number, owning Module, ambiguity, and load failure — is implemented four times, once per answer shape. The lookup maps behind it are public, so rendering and validation can drift.

**Files:** `frontend/src/stores/content.ts`, `frontend/src/lib/ruleReferences.ts`, `frontend/src/lib/renderContent.ts`, `frontend/src/composables/useRuleDelegation.ts`, `content.spec.ts`, `ruleLinkStates.spec.ts`.

**Blocked by:** 12: Load content kinds through one source-aware loader

**Status:** resolved

**Recommendation:** Worth exploring

- [x] One resolver owns qualifier, global-number, owning-Module, ambiguity, and load-failure precedence.
- [x] It returns the target and link state needed by rendering, navigation, and validation; existing answer-shaped helpers become projections.
- [x] Rendering and validation use the same resolution result and agree on ambiguity and unavailable states.
- [x] The five lookup maps no longer leak the policy to callers unless a caller genuinely needs the map for another purpose.
- [x] One test matrix covers the precedence; per-entry-point duplicate tests are reduced to projection checks.
- [x] Cross-Module links, inactive Modules, global Rule numbers, ranges, and broken-link states keep their current behavior.


## Comments

Rule-reference precedence now lives in one pure resolver in `frontend/src/lib/ruleReferences.ts`: `resolveRuleReference(ref, context, lookup)` returns `{ state, rule, range }`. The lookup is a small predicate interface (`moduleBySlug`, `ruleInModule`, `ruleByGlobalNumberKey`, `isAmbiguousGlobalNumberKey`, `isActiveModule`, `hasRuleLoadFailure`, `hasReadableRuleLoadFailure`, `globalRuleNumbers`) built privately from the content store's computed maps, so the maps no longer leak the policy. The resolver owns qualifier-over-context, global-number mode, owning-Module fallback, ambiguity, load-failure-vs-absence, and range aggregation (`error > unavailable > ambiguous`, one Module, inactive only when every endpoint is inactive). Case folding moved next to the resolver.

`contentStore.resolveRuleReference`, `ruleReferenceState`, and `hasRuleReference` are thin projections of that one result; validation now accepts only `active`/`inactive`, so rendering and validation agree on ambiguity, unavailable targets, and cross-Module ranges. `rulesByNumber`, `moduleBySlug`, and `rulesByModuleNumber` were removed from the public store return; `rulesById` and `moduleById` remain for genuine navigation/UI use.

A new `ruleReferenceResolver.spec.ts` matrix covers qualified links, global numbers, owning-Module fallbacks, ambiguity/case folding, missing modules/entries, load failure vs absence, ranges (including cross-Module and mixed states), inactive Modules, and global-number systems. `content.spec.ts` map assertions became resolver/behavior projections, including projection agreement on ambiguous and cross-Module range targets. Frontend tests (836), type checking, oxlint, eslint, and formatting pass.
