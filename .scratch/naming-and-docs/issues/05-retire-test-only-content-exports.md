# 05: Remove or wire test-only contentStore exports

**What to build:** Retire the test-only public exports from `frontend/src/stores/content.ts` or wire them to real callers, updating tests and the ownership map without disturbing feature work.

**Blocked by:** 04, and content-mutation-architecture work landing (coordinate to avoid conflicting edits in `content.ts`).

**Status:** resolved

- [x] Confirm with grep that `isRuleAvailable`, `hasRuleReference`, and `allGameData` still have no application caller under `frontend/src` outside `__tests__`; if any has gained a real caller from feature work, keep it and document that caller instead of deleting it. Otherwise remove the exports (and internal helpers if genuinely unused) from `frontend/src/stores/content.ts`.
- [x] Update affected tests (`frontend/src/__tests__/content.spec.ts`, `bookmarks.spec.ts`, and any other grep hits) to use existing canonical projections (`rulesById.has`, `ruleReferenceState`/resolver, active content maps/projections) rather than the removed convenience exports; keep behavior coverage intact.
- [x] Update `docs/reference/frontend/stores.md` ownership-map interface lists and couplings to remove deleted exports or document retained/wired ones; keep ticket 04's re-evaluation consistent.
- [x] Verify no remaining references in source or docs, then run `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`; run `docker exec olgur-workspace-1 composer test` only if backend files change (none expected).

## Comments

Implemented and verified: removed test-only exports isRuleAvailable, hasRuleReference, and allGameData from content.ts; tests now use rulesById.has and ruleReferenceState; ownership map interface lists match all 98 store exports. Frontend unit tests, type-check, and lint pass. No backend files changed.
