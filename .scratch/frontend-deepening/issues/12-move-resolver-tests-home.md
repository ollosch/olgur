# 12: Move the resolver tests home

**What to build:** Deleting the Rule-reference module breaks only its own spec. The store spec proves the wiring — that the store supplies the lookup and surfaces the result — not the resolver policy.

**Why:** ADR-0001 item 2 requires tests to move with an extracted seam, but twenty-four resolution-matrix tests still live in the store spec, so the deletion test fails.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The duplicated Rule-reference matrix tests in the store spec are removed or reduced to a small wiring check.
- [ ] Every precedence case — qualifier, link-context slug, global numbers, ambiguity, missing Module, load failure, and ranges — remains covered exactly once in the resolver spec.
- [ ] Tree projections keep their thin tests in the store spec.
- [ ] Deleting the Rule-reference module leaves no resolver-policy test passing elsewhere.
