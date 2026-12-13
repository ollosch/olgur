# 06: Rule-link render seam

**What to build:** Rendering content that contains Rule links needs only the content and the Module that owns it. A link is always styled and scoped correctly, because the caller can no longer omit half of the contract.

**Why:** Correct rendering currently needs a resolver option and a matching container attribute supplied by hand; a caller that supplies neither still renders a link, but with the wrong state and scope.

**Blocked by:** None (can start immediately).

**Status:** resolved

## Approach

`renderContent` stays the low-level Markdown/token primitive. The render seam sits above it in `composables/useRuleContentRenderer.ts`:

- `useRuleContentRenderer().render(content, moduleId?, options?)` returns `{ html, ruleContext }`. It always resolves link state from `contentStore.ruleReferenceState`; the caller cannot pass a resolver. `moduleId` is the single input used both to resolve bare links and as the returned context.
- `components/RuleContent.vue` is the template adapter: it calls `render` and binds both `v-html` and `data-rule-context` on one root element, so a template caller cannot pair them wrongly either.
- Omitting `moduleId` (no provider) renders plain Markdown for labels and titles and resolves any Rule link without a Module context instead of defaulting to `active`.
- `provideRuleRenderContext` remains only for the injected SOP blocks; the GameDataView container still binds the same `gameDatum.module_id` it provides.

Surfaces migrated: `SystemView`, `RuleTreeNode`, `RuleTocView`, `RuleDetailChildren`, `IndexEntryResult` (term, parent term, definition, notes, Rule refs), `RuleSearchInput`, `RulePopupOverlay` (rule/range titles and content, acronym definitions and refs), `GlobalSearchOverlay`, `EditRuleDialog` (parent title), `HistoryTab`, `ProofreadDialog`, `BookmarksTab`, `SopViewer`/`SopListBlock` (function form).

History and bookmarks store only the Rule id; they resolve the owning Module at render time from `contentStore.rulesById.get(id)?.module_id`. Proofreading entries already carry `moduleId`.

## Result

- [x] One interface takes content plus the owning Module id and returns sanitized HTML.
- [x] The interface emits the context the delegation layer reads; callers cannot supply a mismatched resolver.
- [x] Link state — active, inactive, unavailable, error, ambiguous — is resolved inside that interface.
- [x] Bookmark, history, and proofread surfaces render Rule links with the correct Module context.
- [x] Plain Markdown rendering without a Module context still works for labels and titles.
- [x] Strict Markdown and sanitizer guarantees are unchanged.
- [x] Renderer tests go through the new interface.

## Comments

- Deletion test: deleting `useRuleContentRenderer` forces every surface to re-import `renderContent`, fetch `ruleReferenceState` from the store, pair it with a Module context, and bind the container attribute by hand — the exact duplication this ticket removes.
- Tests: `ruleContent.spec.ts` owns the resolver matrix (active, inactive, unavailable, error, ambiguous), the emitted context, Module-less plain rendering, the sanitizer, and the History/Bookmark/Proofread surfaces. `renderContent.spec.ts` keeps the Markdown, token, and security guarantees.
- Delegation still reads `[data-rule-context]`; moving it is ticket 07.
- ADR-0001 is unchanged: this seam is above the content store and does not alter the extract-a-content-store-seam order.
- Docs updated: `docs/reference/frontend/ui-shell.md`, `docs/reference/frontend/stores.md`.
- Checks: `bunx vitest --run` (865 passed), `bun run type-check`, `bun run lint`.
