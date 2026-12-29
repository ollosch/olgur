# 06: Record client-only Super Search scope decision

**What to build:** Document the launch decision that Super Search is client-only over content already loaded/downloaded for the active scope, explicitly noting the limitation and marking a server-side search seam as a future out-of-scope option.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Record the decision in `docs/reference/frontend.md` and `docs/reference/frontend/ui-shell.md`: Super Search is client-only for launch; it searches only loaded/downloaded content in the active scope (Core-only with no selected Module, otherwise Core + selected Module) filtered by active-Module/visible-Index projections; it cannot search inactive/unsubscribed Modules, released snapshots not downloaded, other unloaded Modules, or across Systems. No backend endpoint/index/route is added now; a server-side search interface over released/draft scope with permission parity is a future option/out of scope.
- [ ] Optionally add the explicit scope note to the `frontend/src/lib/search.ts` module docblock; do not add backend routes/controllers/tables/API client or change existing search filtering semantics.
- [ ] Confirm existing search tests cover active-scope and visible-Index filtering (`search.spec.ts`, `globalSearchOverlay.spec.ts`, `globalSearchOverlaySnippetScope.spec.ts`, `content.spec.ts`); add/open a focused assertion only if the scope behavior is not already covered.
- [ ] Verify frontend `bun run test:unit -- --run`, `bun run type-check`, `bun run lint` (docs-only changes still run checks when a source docblock/test is touched).
