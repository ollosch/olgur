# 05: Align Index visibility, acronym lookup, and letter browsing

**What to build:** Make Index visibility trim-aware, filter acronym lookups through visible entries, sort letter browsing deterministically, and drive the letter toolbar/empty state from debounced search mode.

**Blocked by:** 02 (Shared search assembly/hydration)

**Status:** ready-for-agent

- [ ] `frontend/src/stores/content.ts` `visibleIndexEntryIds`: `hasContent` uses trim-aware blank checks—`definition.trim() !== ''`, `notes?.trim() !== ''`, and only non-blank trimmed values count in `rule_refs`/`see_also`; preserve upward cascade, broken-reference visibility, and circular-parent guard. Update `frontend/src/__tests__/content.spec.ts` for whitespace-only definition/notes/refs and parent cascade.
- [ ] `frontend/src/composables/useRuleDelegation.ts` (and `SystemView.vue` wiring if needed): `acronymEntries(term)` filters top-level matching entries through `contentStore.visibleIndexEntryIds`; hidden entries never open acronym popups and terms with only hidden/nested entries show the existing `No Index entry found for \`<term>\`` message. Update `composables/__tests__/useRuleDelegation.spec.ts` (and related acronym/link tests) for hidden, visible, duplicate, and nested cases.
- [ ] `frontend/src/components/systems/IndexTab.vue`: make letter browsing deterministic—`availableLetters` from visible top-level entries in stable sorted order, and `letterEntries` sorted deterministically (e.g. trimmed term alphabetical with stable id/module tie-break) instead of API/module order.
- [ ] Align the letter toolbar, displayed mode, and empty-state/no-results conditions with the debounced search state (`isSearchMode`/`debouncedSearch`) rather than immediate `search.trim()`, so typing/filter transitions do not show a transient "No results" or mismatch toolbar vs results. Preserve active letter/expansion reset behavior on query changes. Add Index tab tests with fake timers covering debounce transitions, letter ordering, hidden entries, and empty states.
- [ ] Update `docs/reference/frontend/ui-shell.md` (Index/acronym behavior) and `docs/reference/frontend/stores.md` (`visibleIndexEntryIds` trim-aware/acronym filtering); update `frontend.md` if it restates Index behavior.
- [ ] Verify frontend `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`.
