# 0001 — Extract named seams from the content store

**Status:** Accepted  
**Date:** 2026-12-13

## Context

`frontend/src/stores/content.ts` still bundles five responsibilities: composition/permissions, content kinds, device-copy lifecycle, trees and Rule-reference policy, and editor mutations. It is large, but size alone is not a reason to split it: nearly every reader surface depends on it, and a wholesale split would move the same coupling without reducing it.

Tickets 12–18 resolved the first concrete seams. We need to record the rule for the remaining ones so future work does not either leave them tangled forever or split them speculatively.

## Decision

Keep `content.ts` as the reader-facing composition store. Extract a responsibility only when it is a **named seam** and a concrete trigger fires.

A seam is a natural cut line where one responsibility can move behind a small interface without rewriting its callers. It must have:

- one clear job;
- an interface its callers can use without the internal maps;
- tests that move with the behaviour;
- a deletion test: deleting the extracted module should force the original module to re-own that behaviour, proving the module earns its keep.

Do not split by file length or layer alone.

### Seam inventory and order

1. **Content kinds — extracted (ticket 12).** One source-aware loader plus per-kind adapters for Rules, Index, and game data. The per-Module maps stay in `content.ts`; extract again only if a fourth kind or a non-reader consumer needs its own adapter.
2. **Trees and Rule-reference policy — extracted (tickets 16, 18).** Resolver precedence lives in `lib/ruleReferences.ts`; the sorted forest lives in `lib/ruleTree.ts`. `content.ts` supplies the resolver lookup and projects the tree views.
3. **Editor mutations — extracted (ticket 08).** The write path lives in `frontend/src/lib/contentMutations.ts`: one `locateAndReplace` rule for Rule and Index-entry edits, one `removeRuleSubtree` rule for reparent and recursive deletion, and one seam (`editRule`, `editIndexEntry`, `deleteRule`) that applies the change and mirrors it to the device's saved copy after a successful write. The interface was widened to own the live-versus-saved comparison and the saved-copy mirror: a caller supplies the Module id, the entity id, the edit or delete mode, and the two representations, but never the entity it must find; the seam changes the loaded content only when the reader displays the written source. `content.ts` keeps the permission guard, the API call, and the reader projections (`updateRule`, `updateIndexEntry`, `amendReleasedRule`, `deleteRule`, `fetchLint`, `refreshContent`, `fetchRuleComparison`); ticket 09 moves the remaining caller work. Trigger for another seam: a second write path, bulk reparent/move, batch editing, or a non-reader consumer of the mutation result.
4. **Device-copy lifecycle — later.** Manifests, source availability, source switching, device-copy sync, stale/error state. Trigger: the next storage-backed reader capability that is not content refresh (for example the deferred Rule-image prefetch), or a second consumer of source/copy state. Until then a new seam would only forward to `cacheStore`, `readerSession`, and `readerEntry`.
5. **Composition/permissions — last.** Selected/active/readable Modules, `readOnly`, and permission projections. This is the reader-facing interface, so moving it churns every caller. Trigger: a second composition model (multiple active Modules) or the proposed richer permission model, or a non-reader surface that needs permissions without the content maps. **Handled by widening (ticket 05):** the non-reader authoring surfaces now consume one capability read from this projection (`canEditContent`, `canDeleteContent`, `canProofread`, `canAmendLatestRelease`, `canPropagateToRelease`, `canPublishRelease`, `canManageModule`, `canLint`) instead of hand-combining the permission, read-only state, and displayed source. Ownership did not move and no seam was extracted; the order above is unchanged.

Tickets 13–15 extracted the reader entry and session stores instead of folding that orchestration into `content.ts`; those are separate stores, not additional content seams.

## Consequences

- New reader behaviour should continue to compose through `content.ts` until its seam's trigger fires.
- Extracting a seam must move its tests and pass the deletion test; do not leave duplicate behaviour behind.
- The detailed interface/caller/test/coupling map is maintained in `docs/reference/frontend/stores.md` (“contentStore ownership map”).
- The original ticket set and spec were removed after completion; this ADR and the ownership map are the durable record. The completed commits remain in git history.
