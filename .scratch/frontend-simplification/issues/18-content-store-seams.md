# 18: Map and extract the content store's remaining seams

**What to build:** Name the five responsibilities still bundled in `frontend/src/stores/content.ts` — composition/permissions, content kinds, device-copy lifecycle, trees and Rule-reference policy, and editor mutations — and define the interface, test surface, callers, and extraction order for each. Extract one seam at a time; do not perform a wholesale file split.

**Why:** `content.ts` is 1,901 lines and 86 exports. Deleting it fails the deletion test because it earns its keep, but every reader change crosses all five responsibilities and 14 spec files hit the same interface. The architecture review found the first two seams already have concrete tickets: content kinds (12) and Rule references (16).

**Files:** `frontend/src/stores/content.ts`, its callers, `frontend/src/lib/ruleReferences.ts`, `frontend/src/stores/readerSession.ts`, `docs/reference/frontend/stores.md`, `.scratch/next-features.md`.

**Blocked by:** 12: Load content kinds through one source-aware loader; 16: Use one Rule-reference resolver

**Status:** resolved

**Recommendation:** Worth exploring; a wholesale split is speculative

- [x] The five responsibilities are named with their current interface, callers, test coverage, and coupling points.
- [x] Each seam has a concrete extraction trigger and order; no layer split or file split is proposed merely for line-count reduction.
- [x] The first extracted seam after 12 and 16 is chosen because it enables a real change or removes a tested duplication, not because the file is long.
- [x] The remaining store keeps a small reader-facing interface while machinery moves behind explicit seams.
- [x] Tests move with the behavior and the deletion test is applied to each extracted module.
- [x] `docs/reference/frontend/stores.md` and the next-features note reflect the final ownership map.


## Comments

The Rule tree is now one pure module, `frontend/src/lib/ruleTree.ts`. `buildRuleTree(rulesByModule)` returns the sorted `childrenMap`, `ruleDepths`, and per-Module depth-first `flattenedRulesByModule`; `content.ts` keeps its three store-facing exports as projections of that one computed forest, so it no longer owns traversal or ordering. This removed the three separate walks (`childrenMap` grouping/sorting, the depth recursion, and the per-Module flatten recursion) and the store keeps only thin projection checks. New `ruleTree.spec.ts` covers grouping/sorting, empty input, roots/children, depths (including unreachable orphans), per-Module depth-first order, and multiple Modules.

The five responsibilities and their boundaries are documented as a `contentStore ownership map` in `docs/reference/frontend/stores.md`: composition/permissions, content kinds, device-copy lifecycle, trees and Rule-reference policy, and editor mutations, each with interface, callers, tests, coupling, trigger, and order. Content kinds (12), Rule references (16), and this tree seam are recorded as done. Editor mutations is the next seam (a second write path or bulk reparent), then device-copy lifecycle (a storage-backed reader capability such as the deferred Rule-image prefetch), with composition/permissions last (multiple active Modules or a richer permission model). No wholesale or line-count file split is proposed.

Frontend tests (843), type checking, oxlint, eslint, and formatting pass.

