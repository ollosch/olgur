# Rule References And Lint Contract

Status: ready-for-agent
Type: spec
Date: 2026-12-29
Source: Architecture review cards `reference-contract`, `plain-text-decoder`, `reversed-ranges`, and the closed `markdown-external-media` policy note.

## Problem Statement

- The broken-link linter hardcodes ASL chapters `F/O/P/Q/R/S/T` as ignored, so a generic lint service carries system-specific content policy and silently skips chapters in other Systems.
- Rule references are parsed and resolved independently in PHP (`RuleReferenceParser`, `BrokenLinkLinter`), TypeScript resolution (`lib/ruleReferences.ts`, `stores/content.ts`), and TypeScript token rendering (`lib/renderContent.ts`). They disagree on case folding, whitespace trimming, `#label` handling, prefix propagation across range endpoints, cross-Module ranges, and range order.
- Reversed ranges such as `1.4-1.2` resolve as active/navigable on the frontend because only same-Module membership is checked. Clicking one navigates to an error screen; popups fall back to an unordered `[from, to]` slice. Saving a Rule or Index entry with an inverted same-Module range is accepted.
- `plainRuleContentText` calls `String.fromCodePoint` for any numeric HTML entity. Imported content containing an out-of-range code point throws `RangeError`, crashing display paths such as the Table picker and computed labels instead of showing text literally.
- The `markdown-external-media` card was discussed and closed by the owner (see Closed Policy Note below); no implementation work is needed for it.

## Solution

- Move ignored lint chapters into System configuration (`lint_ignored_chapters`, default empty) and pass them to the pure linter; the linter becomes system-agnostic.
- Define one rule-reference contract (parse, normalize, resolve, range shape/order) implemented by thin PHP and TypeScript adapters and verified by one shared parity fixture consumed by both test suites. Align case folding of Rule numbers, trimming, label stripping, qualifier handling, and same-Module/order range rules.
- Validate reversed same-Module ranges on backend saves for Rule `content` tokens and Index `relations.rule_refs`, and add a broken-link report reason. The frontend resolver classifies reversed/orphan ranges as `unavailable`, rendering disabled links and navigating none; the popup uses an ordered slice only. Unresolved links remain saveable and lint-reported as before.
- Guard numeric entity decoding in `plainRuleContentText` to valid Unicode scalar values and leave invalid entities literal. Audit and normalize imported source JSON content for numeric/invalid entities as proofreading/content cleanup; do not add a new Markdown entity feature.
- Keep external Markdown links and `{{I:…}}` behavior as-is; record the closed policy decision only.

## User Stories

1. As a System admin of any game system, I want ignored broken-link chapters to be configured per System (empty by default), so that lint policy is not hardcoded to ASL and other Systems can opt into their own ignored chapters.
2. As an ASL System admin, I want to configure `F,O,P,Q,R,S,T` for my System if desired, so that legacy incomplete chapters stay quiet without leaking ASL policy into generic code.
3. As a maintainer, I want one executable rule-reference contract with shared PHP/TS fixtures, so that rendering, popups, navigation, save validation, and broken-link lint cannot drift.
4. As a reader, I want references with extra whitespace, different Rule-number casing, or a `#Label` to resolve the same in every surface, so that equivalent authored references behave consistently.
5. As a reader, I want a range with endpoints in different Modules or in reverse document order to be disabled with an unavailable popup instead of opening an error view, so that broken ranges are never offered as navigable links.
6. As a content editor, I want saving a Rule or Index entry with a reversed same-Module range to fail with a clear validation error, so that inverted ranges do not enter content.
7. As a content editor, I want unresolved references to remain saveable and reported by lint, so that I can link forward to content not yet written.
8. As an editor/admin, I want the broken-link report to identify a reversed range with a specific reason, so that I can fix it directly.
9. As a reader using pickers/labels, I want malformed numeric HTML entities in imported content to show literally instead of crashing the UI.
10. As a content maintainer, I want imported asl/BCS/etc. source JSON audited and normalized for invalid or numeric entities, so that malformed entities do not remain latent data defects.
11. As an owner, I want the external-Markdown policy to remain unchanged and documented as closed, so that no speculative security feature is added.

## Implementation Decisions

### Shared rule-reference contract and parity fixtures

- One shared fixture file, `backend/tests/fixtures/rule-reference-contract.json`, is the executable contract. Both `backend/tests/Unit/RuleReferenceContractTest.php` (plus existing parser/linter tests) and `frontend/src/__tests__/ruleReferenceContract.spec.ts` (reading the same file from disk) run its vectors. Do not duplicate fixture data in each language.
- Fixture sections cover:
  - **parse/normalize:** bare numbers, module-qualified refs, reserved `core`, `#Label` suffixes (including empty label and surrounding whitespace), leading/trailing whitespace, case variants, hyphenated module slugs (must not look like ranges), ranges with/without a whole-range prefix, ranges with per-endpoint prefixes, malformed/empty refs.
  - **resolve:** module-local vs global number precedence, `core` qualifier, case-folded Rule-number lookup in both global and module-local lookups, ambiguous global numbers, unknown slug/number, inactive/error modules, cross-Module ranges, reversed ranges, orphan endpoints, and error/unavailable precedence.
  - **lint expectations:** which parsed refs are ignored by chapter, which resolve, and which produce `unknown_number`, `unknown_slug`, `reversed_range`, or `invalid_range`.
- Contract semantics (identical in PHP and TS):
  - Trim the whole reference, the slug, each number/endpoint, and the label. A `#` label is metadata only: it is stripped before resolution and does not affect module/range parsing; an empty trimmed label is treated as absent. Rendering still uses the authored label.
  - A qualifier is the text before the first colon; the number/range is the text after it. Slugs are compared after trimming; the reserved `core` qualifier resolves to the System's core Module. Module slugs remain exact (trimmed) matches; `core` is the reserved literal qualifier.
  - Rule-number lookup is case-folded consistently everywhere: normalization trims and lowercase-folds Rule numbers for module-local and global lookups in both PHP and TS (`globalRuleNumberKey` behavior generalized to the contract). Rule numbers keep their authored casing for display and storage.
  - A range splits on `-` in the number portion only after the optional qualifier. A whole-range qualifier applies to endpoints that have no explicit qualifier; an explicit endpoint qualifier overrides it. Endpoints are trimmed. A range is resolved through the same single-reference precedence as a single reference, with the resolver's existing state precedence (`error` > `unavailable` > `ambiguous` > inactive/active).
  - Same-Module range rule: both endpoints must resolve to Rules in the same Module. Cross-Module ranges are `unavailable` (carrying resolved endpoints for diagnostics only; never navigable).
  - Order rule: within the owning Module, document order is the reader's Rule-tree depth-first order (roots and siblings by `sort_order`, children under their parent; same traversal as `frontend/src/lib/ruleTree.ts`). A range is reversed when both endpoints resolve in the same Module and the `from` traversal index is greater than the `to` index. Endpoints that cannot be placed in that Module's traversal (orphans/unreachable nodes) make the range unavailable because order cannot be established.
  - Unresolved references (unknown number/slug) remain unresolved/unavailable; they stay saveable and lint-reported.
- PHP adapter:
  - Refactor `backend/app/Services/RuleReferenceParser.php` into the contract parser adapter (create a focused `RuleReferenceContract`/resolver service if useful; keep `RuleReferenceParser::extractReferences`/`parseReference` API or update call sites explicitly).
  - Add a shared PHP reference resolver/validator used by `BrokenLinkLinter` and backend save validation so file/rule-number lookup, case folding, range endpoints, and order are computed once. The pure linter receives already-loaded module rules with order information (module arrays include rule tree data or a precomputed order map) and must not query the database.
- TypeScript adapter:
  - `frontend/src/lib/ruleReferences.ts` owns the contract parsing/formatting/display helpers and resolution over `RuleReferenceLookup`. Extend `RuleReferenceLookup` with module document-order lookup (for example `ruleOrderInModule(moduleId, ruleId): number | undefined`) supplied by `stores/content.ts` from `flattenedRulesByModule`.
  - `stores/content.ts`: build module Rule-number lookups case-folded to match the contract; populate document order; `resolveRuleReference` returns `{ state: 'unavailable', range: ... }` for reversed/orphan/cross-Module ranges, while `resolveRuleRange`/navigation still return null for any state other than `active`/`inactive`. `hasRuleReference` therefore returns false for reversed/orphan ranges.
  - `frontend/src/lib/renderContent.ts`: token rendering uses the shared parser/label handling for `{{L:…}}` keys (labels, qualifiers, ranges) while preserving existing rendered attributes and default display labels.
- Rename/keep shared helper names in line with existing modules; update all callers (`RuleReferenceParser`, `BrokenLinkLinter`, `renderContent.ts`, `stores/content.ts`, `composables/useRuleLinkTargets.ts`, `composables/useRuleDelegation.ts`, `RuleDetailView.vue`).

### System-configurable ignored lint chapters

- `backend/app/Data/SystemConfig.php`: add `lintIgnoredChapters` (`lint_ignored_chapters` in stored JSON/API), `list<string>`, default `[]`. Add accessor `lintIgnoredChapters(): array` (or `ignoredLintChapters()`—one name used consistently). Normalize items to trimmed uppercase single chapter letters, drop duplicates/empties.
- `backend/app/Http/Requests/Concerns/ValidatesSystemConfig.php`: allow key in the whole-object `array:` list; validate `config.lint_ignored_chapters` as an array of single-letter strings (for example each item `string`, `size:1`, `regex:/^[A-Za-z]$/`); omitted key normalizes to `[]`. Existing whole-object defaults/write semantics apply.
- `backend/app/Services/BrokenLinkLinter.php`: remove `IGNORED_CHAPTERS` constant. `lint` takes the configured ignored chapters as an explicit argument (default `[]`); matching is against the normalized leading chapter of the parsed reference/range endpoint per the shared contract. No ASL-specific chapter list remains in code.
- `backend/app/Actions/ScanBrokenLinks.php`: pass `$system->config?->lintIgnoredChapters() ?? []` into the linter. `SystemLintController`, `lint:broken-links` command, and API response shape otherwise stay the same.
- Frontend type/config handling: add `lint_ignored_chapters: string[]` to `SystemConfig` in `frontend/src/types/domain.ts`; include the default `[]` in config fallbacks (`EditSystemView.vue`, test fixtures/helpers including `fakeContentSource.ts`) and preserve/round-trip the value in `EditSystemView`'s save payload so editing other config does not drop it. Expose a minimal config field or keep API-managed—if a UI input is added it must save normalized uppercase comma/array values; no separate admin UI redesign is required.
- Docs: update `docs/reference/backend.md` System Config table/notes and Broken-Link Lint section; update any frontend docs that enumerate `SystemConfig` fields.

### Reversed ranges: save validation, lint reason, frontend defense

- Add broken-link reasons in `backend/app/Enums/BrokenReferenceReason.php`: `ReversedRange = 'reversed_range'` and `InvalidRange = 'invalid_range'` (for same-Module contract violations whose endpoints resolve but cannot form a valid same-Module ordered range: cross-Module or orphan endpoints). Update `frontend/src/types/domain.ts` `BrokenReference['reason']` union accordingly; `BrokenLinksDialog.vue` and `useBrokenLinks` display the reason string without new bespoke UI.
- Backend save validation:
  - Create a reusable validation service (for example `App\Services\RuleReferenceValidator` + `RuleOrderIndex`) that loads the system's Modules and Rules, builds the depth-first document order per Module using the same contract traversal as the reader, applies submitted Rule changes prospectively for Rule updates/creates, and validates each reference's range. It uses the shared PHP contract parser/resolver—no separate parsing logic in the validator.
  - Inject/use it from `StoreRuleRequest` and `UpdateRuleRequest` (`ValidatesRule`/Laravel `after` validation) to reject a Rule `content` containing a range whose endpoints resolve in the same Module in inverted document order, attaching a clear validation error to `content` (for example: `Rule range "1.4-1.2" is reversed: 1.4 comes after 1.2 in document order.`). Unresolved endpoints, cross-Module ranges, orphan endpoints, and labels remain saveable; do not reject them on save.
  - Inject/use it from `StoreIndexEntryRequest` and `UpdateIndexEntryRequest` (`ValidatesIndexEntry`) to reject an inverted same-Module range in `relations.rule_refs` entries, attaching the error to the offending `relations.rule_refs.{index}` (and showing under `rule_refs` in `EditIndexEntryDialog.vue`). Same saveability exceptions as Rule content.
  - Validation must account for `global_rule_numbers` resolution across system Modules and for module-local resolution; the service owns that lookup. Existing imports/actions may still persist legacy data without this API validation; lint reports it.
  - Keep `DraftMutation` write behavior otherwise unchanged (no hidden second validation rule set); the shared service is reusable if an action needs the same check later.
- Broken-link lint: `BrokenLinkLinter` uses the shared contract's range resolution. Report `reversed_range` for inverted same-Module ranges and `invalid_range` for unresolved-order/cross-Module range shapes; report existing `unknown_number`/`unknown_slug` for unresolved endpoints. Reversed range is reported for both Rule `{{L:…}}` tokens and Index `relations.rule_refs`, with existing `kind`/`location`/`reference` fields.
- Frontend defense:
  - Resolver classifies reversed and orphan ranges as `unavailable` (never `active`/`inactive`), so rendered links carry `data-rule-state="unavailable"` and `data-rule-disabled` and clicks do not navigate. Popup hover/tap shows the existing unavailable message.
  - `useRuleDelegation.rangePopupRules` must return an ordered slice only when both endpoints belong to the Module traversal and `fromIndex <= toIndex`; no unordered `[from, to]` fallback. Orphan/reversed ranges resolve to no navigation target and never show a range popup.
  - `RuleDetailView` keeps its defensive range error screen for direct `?to=` URLs; normal links no longer lead there.
- Tests:
  - Backend unit tests for shared contract vectors and `BrokenLinkLinter` (configured chapters, case/trim/label/ranges, reversed rule and index refs, cross-Module/orphan/invalid, unresolved still reported).
  - Backend feature tests for store/update Rule and Index entry validation: reversed same-Module rejected with message, valid forward range accepted, unresolved/cross-Module/label/trim/case accepted, global and module-local systems, update/relative order cases, and no write on failed validation.
  - Frontend resolver/delegation/rendering tests for reversed and orphan ranges (state unavailable, disabled render, no resolution/navigation, popup unavailable message, no unordered slice), plus parity fixture run.

### Plain-text numeric entity guard and content cleanup

- `frontend/src/lib/renderContent.ts`: in `decodePlainEntities`, validate each decoded numeric code point before `String.fromCodePoint`. Decode only valid Unicode scalar values (`0 <= code <= 0x10FFFF`, excluding surrogate range `0xD800–0xDFFF`; reject `NaN`/non-finite/negative parsed values). Invalid numeric entities remain the original `&#…;`/`&#x…;` text, never throw. Named entities stay as today.
- Keep the guard local to `plainRuleContentText`/its decoder; no new Markdown entity feature or parser change. Valid entities continue to decode as before.
- Add `renderContent.spec.ts` coverage for out-of-range decimal/hex (`&#1114112;`, `&#x110000;`), surrogate (`&#xD800;`, `&#55296;`), huge-digit strings, zero/control handling as defined, valid numeric entities, named entities, and `plainRuleContentText` via `TablePicker`/label path not throwing.
- Imported source content audit/normalization (proofreading/content cleanup ticket): scan imported source JSONs under `backend/data/**/*.json` (Rules, Index, SOP/game data content where text is imported, including ASL rule/index/SOP files and other Systems) for numeric HTML entities and invalid entity/code-point patterns. Normalize valid numeric entities to literal characters where safe and replace invalid/out-of-range entities with intended literal text; report disputed/ambiguous cases for proofreading rather than inventing content. Do not modify tool-managed manifests/backups unless they are imported sources; do not add runtime conversion/migration code. Record the audit result (counts/affected files) in the ticket's completion notes/commit message.

### Closed policy note: external Markdown links and remote media

- Card `markdown-external-media` is closed with no action: `{{I:…}}` already builds an in-app media URL from the owning System/Module context, and external Markdown links are permitted per the owner. Do not restrict remote image hosts, proxy media, strip external Markdown links, or add new `rel` requirements in this pass. No ticket is created for this note; docs may record that the policy is explicit/accepted if relevant.

## Testing Decisions

- Shared contract fixtures are the primary drift test; every contract vector runs in both PHP and TS suites.
- Prefer existing Pest feature/unit tests and Vitest suites: `backend/tests/Unit/RuleReferenceParserTest.php`, `BrokenLinkLinterTest.php`, new `RuleReferenceContractTest.php`, `backend/tests/Feature/RuleControllerTest.php`, `IndexEntryControllerTest.php`, `SystemControllerTest.php`, `SystemLintTest.php`; frontend `ruleReferences.spec.ts`, `ruleReferenceResolver.spec.ts`, `ruleLinkStates.spec.ts`, `useRuleDelegation.spec.ts`, `renderContent.spec.ts`, `EditSystemView.spec.ts`, `BrokenLinksDialog.spec.ts`, `content.spec.ts`.
- Backend tests run with `docker exec olgur-workspace-1 composer test`; frontend checks run with `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`. Any ticket touching both layers runs both sets.
- Coverage/type-coverage/PHPStan/Pint/Rector stay at repository requirements.

## Out of Scope

- Redesigning the broken-link report UI beyond showing the new reason value and validation errors in existing dialogs.
- Changing Rule/Index write validation for unresolved (non-reversed) references; they remain saveable and lint-reported.
- Adding a new Markdown entity-decoding feature, Markdown renderer rewrite, or runtime data migration for entities.
- Implementing any restriction/proxy for external Markdown links/images (closed policy note).
- Changing Rule-tree traversal semantics or range popup presentation beyond preventing unordered slices for invalid ranges.
- Modifying `.scratch/next-features.md` or unrelated rule-picker/search work.

## Further Notes

- The architecture review cards live in `/tmp/opencode/architecture-review-20261229-122601.html` (`reference-contract`, `plain-text-decoder`, `reversed-ranges`, closed `markdown-external-media`); all three actionable cards are mapped to tickets 01–04.
- Existing `RuleDetailView` range validation uses the same depth-first document order; backend and resolver order logic should mirror `frontend/src/lib/ruleTree.ts` traversal exactly and be covered by parity vectors.
- No ADR is required: this tightens an existing shared contract and moves a lint policy into existing System configuration.
