# 16: Use one Rule-reference resolver

**What to build:** Consolidate Rule-reference precedence into one resolver that returns the resolved target and link state. `resolveRuleReference`, `ruleReferenceState`, `hasRuleReference`, and `hasSingleRuleReference` become thin projections of that result, and callers stop re-deriving policy from exported lookup maps.

**Why:** The same precedence — qualifier, global number, owning Module, ambiguity, and load failure — is implemented four times, once per answer shape. The lookup maps behind it are public, so rendering and validation can drift.

**Files:** `frontend/src/stores/content.ts`, `frontend/src/lib/ruleReferences.ts`, `frontend/src/lib/renderContent.ts`, `frontend/src/composables/useRuleDelegation.ts`, `content.spec.ts`, `ruleLinkStates.spec.ts`.

**Blocked by:** 12: Load content kinds through one source-aware loader

**Status:** ready-for-agent

**Recommendation:** Worth exploring

- [ ] One resolver owns qualifier, global-number, owning-Module, ambiguity, and load-failure precedence.
- [ ] It returns the target and link state needed by rendering, navigation, and validation; existing answer-shaped helpers become projections.
- [ ] Rendering and validation use the same resolution result and agree on ambiguity and unavailable states.
- [ ] The five lookup maps no longer leak the policy to callers unless a caller genuinely needs the map for another purpose.
- [ ] One test matrix covers the precedence; per-entry-point duplicate tests are reduced to projection checks.
- [ ] Cross-Module links, inactive Modules, global Rule numbers, ranges, and broken-link states keep their current behavior.
