# 08: Mutation seam core

**What to build:** Editing or deleting content by id goes through one mutation path that locates the entity, applies the change, and mirrors it to the saved copy. Live and saved-copy deletion apply the same rule.

**Why:** Locate-and-replace was written in four places, and deletion had two semantics — an in-place live mutation and a pure saved-copy filter — that diverge after a source switch.

**Blocked by:** 04: One saved-source read.

**Status:** resolved

## Approach

The seam lives in `frontend/src/lib/contentMutations.ts` and is created with the content store's loaded maps and saved-copy patch:

- `createContentMutations(deps)` returns the write path: `editRule(systemId, moduleId, ruleId, edit, source)`, `editIndexEntry(systemId, moduleId, entryId, edit, source)`, and `deleteRule(systemId, moduleId, ruleId, mode, options)`. The caller supplies a Module id, an entity id, and a patch or delete mode; it never holds the entity it mutates.
- An `EntityEdit` carries the two representations a change can need: `live` (the value the reader shows, display formatting) and `saved` (the value the device copy keeps, wire formatting). `live` is supplied only when the reader displays the written source, so the seam is the one place the live-versus-saved comparison happens.
- `MutationSource` names the written source and the optional Released `expectedVersionId` guard; `deleteRule` adds `live` because its change is one rule, not two representations.
- Two pure rules back the seam: `locateAndReplace(items, entityId, change)` is the one locate-and-replace for Rule and Index-entry updates (replacement entity or patch), and `removeRuleSubtree(rules, ruleId, mode)` is the one removal rule. Both are applied to the loaded content and to the saved copy, so deletion no longer has an in-place live implementation beside a pure saved-copy filter.
- The store wires `patchSavedCopy` to `patchCachedSource` → `cacheStore.updateCachedSourceItems`, so the saved-copy patch happens inside the seam after the successful write and still no-ops on a missing copy or a Released copy from another version.
- `content.ts` keeps the permission guards, the API calls, and the reader projections. `updateRule`, `updateIndexEntry`, and `deleteRule` now take `(systemId, moduleId, entityId, …)`; `amendReleasedRule` uses the same `editRule` with a saved-only Rule patch and the version guard.

Duplication found in the code:

- `updateRule` and `updateIndexEntry` each located the old entity through a global lookup (`rulesById` / `indexEntriesById`) and mutated the list by index; `indexEntriesById` only covers the active reading scope, so an entry outside it could be patched in the saved copy but not in the loaded content. Both now go through `locateAndReplace` on the Module's own list by stable id.
- `deleteRule` filtered the live list with `descendantIds`/`childrenMap` and mutated children in place, while `removeCachedRules` re-implemented the same removal as a pure filter. One `removeRuleSubtree` now serves both copies.
- The divergent behaviour was the live mirror: `updateRule` gated its live replacement on the displayed source while `deleteRule` (and `updateIndexEntry`) always changed the loaded content. A Draft delete invoked while Release was displayed removed the Rule from the Released snapshot on screen while the saved Draft copy was the one actually written; switching sources restored a different result from the one just shown. Now every write uses the same rule: the loaded content changes only when the reader displays the written source, and the saved copy of that source is always patched. A displayed Released snapshot is never changed by a Draft write.
- The saved copy now re-parents children to the parent recorded on the deleted Rule in that copy, instead of to the caller's possibly older object; both copies apply the same list-derived rule.
- `descendantIds` and `removeCachedRules` are deleted from `content.ts`.

## Result

- [x] The mutation interface takes a Module, an entity id, and a patch or delete mode; no caller must hold the entity.
- [x] One locate-and-replace implementation serves Rule and Index-entry updates.
- [x] One subtree-removal implementation is shared by reparent and recursive delete.
- [x] One pure removal function serves both the in-memory content and the saved copy.
- [x] The saved-copy patch happens inside the seam after a successful write.
- [x] Reparent, recursive delete, released-Rule amend, and Draft-only edit gating keep their current behaviour.
- [x] A regression test proves the live and saved-copy results agree after a source switch.
- [x] ADR-0001 item 3 is marked extracted and its interface widened to the comparison and saved-copy mirror.

## Comments

- Deletion test: deleting `lib/contentMutations.ts` forces `content.ts` to re-own the locate-and-replace rule, the subtree removal, the live-versus-written-source comparison, and the saved-copy mirror in four writers (`updateRule`, `updateIndexEntry`, `amendReleasedRule`, `deleteRule`) — the duplication and the delete divergence come straight back.
- Behaviour kept: `re_parent` moves direct children to the deleted Rule's parent, `recursive` removes the whole subtree, `amendReleasedRule` updates only a Released copy cached from the amended version, and a Draft edit still never appears in a displayed Released snapshot. The one change is that Index-entry edits and Rule deletions now obey the same displayed-source gate as Rule edits instead of always touching the loaded content; every authoring surface already requires the Draft source, so Draft outcomes are unchanged.
- Tests: `contentMutations.spec.ts` owns both pure rules and the seam's live-versus-saved mirroring; `content-mutation-cache.spec.ts` adds a recursive-delete live/saved agreement regression after a source switch and pins that a Draft delete from the Release view leaves the displayed Released Rule in place; `content-rule-actions.spec.ts`, `DeleteRuleDialog.spec.ts`, `useRetrofix.spec.ts`, and `symmetric-cached-reading.spec.ts` use the new caller shape.
- Callers deliberately left to ticket 09: the payload builders in `EditRuleDialog`/`EditIndexEntryDialog`/`useRetrofix`, the shared parent picker, the dialog specs, and `useDraftReview`'s reclassification write.
- Docs updated: `docs/reference/frontend/stores.md` (mutation interface, ownership map item 5, key files), `docs/reference/frontend/flows.md` (one write path), ADR-0001 item 3.
- Checks: `bunx vitest --run` (892 passed), `bun run type-check`, `bun run lint`.
