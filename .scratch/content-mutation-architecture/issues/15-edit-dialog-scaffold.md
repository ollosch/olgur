# 15: Share the Rule and Index edit-dialog lifecycle and display helpers

**What to build:** Extract one shared content edit-dialog lifecycle/scaffold for Rule and Index dialogs and share Rule-reference/module-label display helpers used by Index results and the Rule popup, keeping entity-specific fields in each dialog.

**Blocked by:** 14

**Status:** ready-for-agent

- [ ] Add `frontend/src/composables/useContentEditDialog.ts` (or equivalent shared scaffold) owning vee-validate form setup/reset-on-open, dirty tracking and `useDialogMechanics` discard flow, submit runner, read-only guard, disabled submit state, and mapping of field errors plus `errors.form`/`errors.base` to displayable form errors. It must allow `EditRuleDialog` to keep its Rule-specific comparison/release-propagation flow via a caller callback; `EditRuleDialog` and `EditIndexEntryDialog` keep their entity-specific fields, ParentPicker, search inputs, tags, and discard confirmation.
- [ ] Add a shared dialog feedback component (e.g. `frontend/src/components/systems/ContentDialogFeedback.vue`) for the read-only/offline notice and non-field form error banner, reusable by Rule/Index edit and Rule delete dialogs; refactor `EditRuleDialog.vue` and `EditIndexEntryDialog.vue` to use it (keeping existing read-only copy/behavior).
- [ ] Add shared display helpers: `ruleReferenceContent(ref: string): string` in `frontend/src/lib/ruleReferences.ts` using `displayRuleReference(ref)` consistently (module prefixes stripped from displayed label; stored navigation ref unchanged), and an Index module-label helper (e.g. `indexEntryModuleLabel(entry, entries, moduleById)` in `frontend/src/lib/indexEntryDisplay.ts`) for duplicate terms across Modules. Replace local `ruleRefContent`/`moduleLabel` helpers in `frontend/src/components/systems/IndexEntryResult.vue` and `frontend/src/components/RulePopupOverlay.vue`; both surfaces must render the same label form for the same stored ref.
- [ ] Invariants: one dialog lifecycle for Rule/Index callers so read-only/error handling cannot drift; entity-specific fields and Rule propagation remain local; Rule-reference label rendering agrees between Index results and Rule popup; module labels agree for duplicate terms.
- [ ] Tests: update `frontend/src/__tests__/EditRuleDialog.spec.ts` and `EditIndexEntryDialog.spec.ts` for shared lifecycle/reset/discard/read-only behavior; add/extend `ruleReferences.spec.ts` (or `ruleContent.spec.ts`) for `ruleReferenceContent` label agreement and `contentLabels`/new helper tests for module labels (duplicate terms in different Modules, single Module no label); update `ruleContent.spec.ts`/`globalSearch` if popup markup changes; run related component specs.
- [ ] Update `docs/reference/frontend/stores.md`/`flows.md` edit dialog/write sections if they describe dialog lifecycle or Rule-ref rendering.
- [ ] Verify with frontend `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`.
