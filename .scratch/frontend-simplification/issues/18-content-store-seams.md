# 18: Map and extract the content store's remaining seams

**What to build:** Name the five responsibilities still bundled in `frontend/src/stores/content.ts` — composition/permissions, content kinds, device-copy lifecycle, trees and Rule-reference policy, and editor mutations — and define the interface, test surface, callers, and extraction order for each. Extract one seam at a time; do not perform a wholesale file split.

**Why:** `content.ts` is 1,901 lines and 86 exports. Deleting it fails the deletion test because it earns its keep, but every reader change crosses all five responsibilities and 14 spec files hit the same interface. The architecture review found the first two seams already have concrete tickets: content kinds (12) and Rule references (16).

**Files:** `frontend/src/stores/content.ts`, its callers, `frontend/src/lib/ruleReferences.ts`, `frontend/src/stores/readerSession.ts`, `docs/reference/frontend/stores.md`, `.scratch/next-features.md`.

**Blocked by:** 12: Load content kinds through one source-aware loader; 16: Use one Rule-reference resolver

**Status:** ready-for-agent

**Recommendation:** Worth exploring; a wholesale split is speculative

- [ ] The five responsibilities are named with their current interface, callers, test coverage, and coupling points.
- [ ] Each seam has a concrete extraction trigger and order; no layer split or file split is proposed merely for line-count reduction.
- [ ] The first extracted seam after 12 and 16 is chosen because it enables a real change or removes a tested duplication, not because the file is long.
- [ ] The remaining store keeps a small reader-facing interface while machinery moves behind explicit seams.
- [ ] Tests move with the behavior and the deletion test is applied to each extracted module.
- [ ] `docs/reference/frontend/stores.md` and the next-features note reflect the final ownership map.
