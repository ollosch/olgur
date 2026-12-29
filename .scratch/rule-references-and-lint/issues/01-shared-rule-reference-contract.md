# 01: Shared rule-reference contract with PHP/TS parity fixtures

**What to build:** Establish one executable rule-reference contract (parse, normalize, resolve, lint classification) with shared fixtures run by both PHP and TypeScript suites, and align both implementations on case folding, trimming, labels, qualifiers, and same-Module range rules.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Add `backend/tests/fixtures/rule-reference-contract.json` covering parse/normalize, resolution, range, ignored-chapter, and lint vectors from the spec; both PHP and TS suites load this same file rather than duplicating cases.
- [ ] Refactor `backend/app/Services/RuleReferenceParser.php` (and a shared PHP resolver/contract service) to trim reference/slug/endpoints/label, strip `#label` from resolution metadata, apply whole-range prefixes to bare endpoints and preserve explicit endpoint qualifiers, case-fold Rule-number lookups for module-local and global resolution, and enforce same-Module/order range semantics. Keep `RuleReferenceParser::extractReferences`/`parseReference` call sites consistent.
- [ ] Update `frontend/src/lib/ruleReferences.ts` (`parseRuleReference`, `parseRuleRange`, `displayRuleReference`, resolver) to the same contract: trimming, labels ignored for resolution, `core` qualifier, prefix propagation, case-folded Rule-number lookup, and same-Module range validation. Extend `RuleReferenceLookup` with document-order lookup (for example `ruleOrderInModule(moduleId, ruleId)`).
- [ ] Update `frontend/src/stores/content.ts` to build case-folded module Rule-number maps and supply Module document order from `flattenedRulesByModule` (matching `lib/ruleTree.ts` depth-first `sort_order` traversal) to the resolver; `resolveRuleReference`/`resolveRuleRange`/`ruleReferenceState`/`hasRuleReference` agree with the contract, including unavailable cross-Module/reversed/orphan ranges.
- [ ] Update `frontend/src/lib/renderContent.ts` token parsing/label handling to use the shared parsing rules (labels, qualifiers, ranges) while preserving existing HTML attributes, default display labels, and sanitization.
- [ ] Update `backend/app/Services/BrokenLinkLinter.php` to consume the shared PHP contract for case/trim/label/range resolution and configure ignored chapters through an explicit argument/default (do not keep an ASL-only hardcoded policy in a way that blocks ticket 02; ticket 02 moves the config).
- [ ] Add parity tests `backend/tests/Unit/RuleReferenceContractTest.php` and `frontend/src/__tests__/ruleReferenceContract.spec.ts`; update existing `RuleReferenceParserTest.php`, `ruleReferences.spec.ts`, `ruleReferenceResolver.spec.ts`, `ruleLinkStates.spec.ts`, and `renderContent.spec.ts` expectations for the aligned semantics.
- [ ] Update docs describing rule-reference behavior in `docs/reference/frontend/ui-shell.md`, `docs/reference/frontend/stores.md`, and `docs/reference/frontend.md` (shared contract/parity, case/trim/label, same-Module ranges).
- [ ] Verify backend `docker exec olgur-workspace-1 composer test` and frontend `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`.
