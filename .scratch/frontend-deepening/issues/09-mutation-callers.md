# 09: Mutation callers

**What to build:** Every writer — Rule edit, Index edit, delete, released amend, retrofix, and draft-change classification — goes through the mutation seam. The two editing dialogs are tested at that seam instead of through internal content maps.

**Why:** Two newer writers bypassed the seam, and the editing dialogs duplicate payload construction and subtree walks.

**Blocked by:** 08: Mutation seam core.

**Status:** resolved

## Approach

Ticket 08 left the write path in `frontend/src/lib/contentMutations.ts` and the store writers taking ids. The remaining caller work is the request payloads, the parent exclusion walk, and the one writer that still talks to `useApi` directly.

**One update payload per entity kind.** Add `frontend/src/lib/contentEditPayloads.ts`:

- `buildRuleUpdateRequest(rule: Pick<Rule, 'sort_order'>, values: RuleEditValues): UpdateRuleRequest` — takes the collected `number`, `title`, `content`, `parent_id` and the stored `sort_order`, and normalizes `parent_id ?? null`. Used by `EditRuleDialog` (form values) and `useRetrofix.applyDraftFix` (compared draft Rule with the edited content).
- `buildIndexEntryUpdateRequest(values: IndexEntryEditValues): UpdateIndexEntryRequest` — the parallel builder, normalizing `rule_refs`/`see_also` to arrays and `parent_id ?? null`. Used by `EditIndexEntryDialog`.

The dialogs and retrofix keep calling `contentStore.updateRule` / `updateIndexEntry` with ids; they only stop re-assembling the request body.

**One parent picker.** Split the duplicated picker into a composable plus a presentational component:

- `frontend/src/composables/useParentSelection.ts` — generic over `T extends { id: string }`. It owns the descendant walk (`collectSubtreeIds` over a caller-supplied `childrenOf`) and the selected-parent lookup, so a dialog supplies only its entity id, the current `parent_id`, its content-map accessors, and a setter. Returns `excludedIds`, `selectedParent`, `selectParent`, `clearParent`.
- `frontend/src/components/systems/ParentPicker.vue` — the shared Field, label, selected-parent row, clear button, error line, and optional hint. Entity-specific display (`RuleContent` versus the term) and search input (`RuleSearchInput` versus `IndexEntrySearchInput`) come through `selected` and `search` slots. The dialogs no longer walk the tree or own the picker chrome.

**Classification goes through the store.** Add `reclassifyDraftChange(systemId, moduleId, changeId, classification)` to `contentStore`, next to the other writers. `useDraftReview.setGroupClassification` fans out over that action instead of calling `useApi().patch` itself, keeping the same all-or-nothing state update and the same first-error message.

**Specs at the seam.** Two characterization specs are written against the current dialogs first, then kept green through the extraction:

- `EditRuleDialog.spec.ts` — submitting an edited Rule drives `contentStore.updateRule` and the real seam: the PUT carries the full request body, the live `rulesById` projection shows display formatting, the saved Draft copy read through `cacheStore.getCachedSourceContent` keeps wire formatting, the parent picker excludes the Rule and its descendants, the selected parent can be cleared back to the search, and a validation failure renders the field error and keeps the dialog open.
- `EditIndexEntryDialog.spec.ts` — the parallel assertions for the Index payload, live entry, saved Draft copy, descendant exclusion, and validation failure.

Both specs seed the saved Draft copy through IndexedDB and load it through the store, so they observe content through `rulesById` / `indexEntriesById` and the saved copy through `cacheStore`, never by writing or reading the per-Module content maps directly.

`content-mutation-cache.spec.ts` drops its last direct `rulesByModule` reads and asserts through the public projections. `content.spec.ts` pins that `reclassifyDraftChange` is the one PATCH path, and `useDraftReview.spec.ts` observes the store action instead of a raw request.

**Out of scope:** the seam itself, the store split, PHP changes, and any new user-facing behaviour.

## Result

- [x] Draft-change classification writes through the seam, not a raw request.
- [x] Retrofix and the edit dialogs share one update payload.
- [x] The dialogs stop walking the tree themselves; the parent picker is shared between Rule and Index editing.
- [x] The Rule and Index editing dialogs gain specs that drive the seam and assert the resulting content and saved copy.
- [x] No component writes a content map directly.
- [x] The mutation-cache spec no longer fetches the entity from an internal map.

## Comments

- Deletion tests: deleting `lib/contentEditPayloads.ts` forces `EditRuleDialog`, `EditIndexEntryDialog`, and `useRetrofix` to rebuild their request bodies separately; deleting `composables/useParentSelection.ts` + `components/systems/ParentPicker.vue` forces both dialogs to re-own the subtree walk, the selected-parent lookup, the clear row, and the error/hint markup; deleting `reclassifyDraftChange` forces `useDraftReview` to re-implement the raw draft-changes PATCH.
- Behaviour kept: the Rule PUT still sends `number`, `title`, display-format `content`, `parent_id`, and the stored `sort_order`; the Index PUT still sends `term`, `definition`, `notes`, `parent_id`, and normalized `relations`. Parent exclusion still covers the edited entity and its whole subtree, the selected parent still renders through the display's own lookup, validation still maps `errors` onto form fields, and the release-propagation checkbox, conflict handling, and toasts are untouched.
- Classification failure handling is unchanged from the raw call: a validation failure returns the first message, and a thrown request error is caught as before.
- Specs: `EditRuleDialog.spec.ts` (submit payload plus live/saved formatting, descendant exclusion, selected-parent clear, validation failure), `EditIndexEntryDialog.spec.ts` (parallel submit/live/saved, descendant exclusion, validation failure), `content.spec.ts` (classification PATCH pass-through and failure), `useDraftReview.spec.ts` (store action fan-out), `useRetrofix.spec.ts` (exact shared Rule payload), and `content-mutation-cache.spec.ts` (public projections only). No component writes a content map.
- Docs updated: `docs/reference/frontend/stores.md` (mutation callers, payload builders, parent picker, classification action, ownership map item 5, key files), `flows.md` (reclassification path), `ui-shell.md` (editing dialog/parent-picker files).
- Checks: `bunx vitest --run` (901 passed), `bun run type-check`, `bun run lint`.
