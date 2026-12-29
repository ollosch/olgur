# Content Mutation Architecture

Status: ready-for-agent
Type: spec
Date: 2026-12-29
Source: Architecture review cards (`content-kind-descriptor`, `content-kind-seam`, `locking-order`, `write-seam`, `snapshot-format`, `tree-guard`, `rule-number-integrity`, `index-reparent`, `store-request-fields`, `request-semantics`, `single-row-invariant`, `mutable-slugs`, `core-module-invariant`, `dead-code`, `content-policies`, `edit-dialog-scaffold`, `dialog-errors`, `br-wire-format`) plus settled grilling decisions Q2, Q3, Q4, Q6, and Q10.

## Problem Statement

The architecture review found that content mutation is correct only in the happy path and is described in too many loosely coupled places:

- Content-kind strings (`rule`, `index_entry`, `game_datum`), snapshot field lists, back-edit fields, version payloads, and proofread resolution are repeated across actions, requests, models, and services. Adding a kind or field requires patching many files, and validation can drift from the write/back-edit contract.
- Rule/Index tree operations, mutation snapshots, and version snapshots are duplicated per kind. Tree-parent validation accepts raw table names and runs before the transaction; Rule-number checks and the single SOP/formation invariant also rely on pre-transaction validation, leaving real concurrency holes (cycles, duplicate Rule numbers returning 500, duplicate SOP/formation rows).
- Index `re_parent` deletion rejects valid deletes when the deleted parent and a child share a term.
- Update endpoints disagree: Rule/Index require full payloads while Game data accepts partial updates, and callers cannot rely on one contract. Store membership/subscription payloads require or accept fields the actions discard.
- System and Module slugs are mutable even though media paths, qualified Rule links, bookmarks, and offline cache identifiers depend on them.
- A shipped migration depends on a mutable application repair service, leaving historical repair logic in the live app surface.
- Four identical content policy adapters duplicate pass-through methods; several dead projections/parameters/policy methods remain; duplicate delete requests exist.
- On the frontend, the mutation seam starts only after a successful request, so permission guards, payload construction, response normalization, and live-versus-saved mirroring are repeated in store methods. Rule and Index edit dialogs duplicate form/dialog lifecycle, Index/Delete dialogs swallow read-only and form-level failures, and Rule line-break writes disagree on `<br>` versus newline.

## Solution

- Introduce one backend content-entity descriptor (`ContentEntityType` backed enum) owning kind strings, models, snapshot fields, typed back-edit fields, proofread resolution, release-note validation, and version-read metadata. Use `Rule::enum` in requests and derive actions/services from the descriptor.
- Deepen the content mutation/version seam: internal per-kind adapters consumed by one mutation module and shared tree/version operations, while keeping typed per-kind controllers and requests. Lock System → Module → version rows in a fixed order; all Draft mutations lock the Module (Rule mutations also lock System for global rule-number Systems).
- Make Rule, Index entry, and Game data updates full-replace payloads (Q2); only membership config and subscription state keep partial/merge semantics.
- Enforce invariants under the write seam without new data-preservation code: model-keyed TreeGuard with locked parent recheck, race-safe Rule-number checks returning 422, single SOP/formation via Module row lock + recheck (no DB unique constraint), and Core uniqueness from the base `modules` migration while deleting the historical repair migration/service (Q6).
- Make System and Module slugs immutable after create; remove slug from update requests, frontend payloads/types, and docs.
- Collapse the four content policy adapters into one Gate adapter over `ContentAuthorization`; delete listed dead artifacts and merge the duplicate delete request.
- Widen the frontend content mutation seam to own guard, request building, normalization, and live-versus-saved mirroring; share the Rule/Index edit-dialog lifecycle and Rule-reference/module-label display helpers; show read-only and form errors consistently.
- Canonicalize Rule Markdown line breaks as `\n` on writes, keep read-side tolerance for legacy `<br>` (including renderer safety), never bulk-migrate stored content, and pin the round trip with tests (Q3).

## User Stories

1. As a maintainer, I want one content-kind descriptor so that adding a kind or editable snapshot field changes one contract instead of a dozen string matches.
2. As a maintainer, I want Rule and Index tree deletion, re-parenting, and version snapshotting to share one implementation so that fixes cannot land in only one kind.
3. As an editor, I want concurrent tree moves, Rule-number creates, and SOP/formation creates to be rejected with normal validation errors instead of producing cycles, duplicates, or 500s.
4. As an editor, I want deleting an Index entry whose child shares its term to succeed unless a real collision exists.
5. As an API consumer, I want Rule, Index entry, and Game data updates to be full-replace payloads so that missing fields fail validation instead of being merged from old state.
6. As an admin, I want membership/subscription create payloads to match what is persisted or documented as a follow-up PATCH, with editor grants honored for admins and stripped for self-service.
7. As a maintainer, I want System and Module slugs to be create-only identities so that renames cannot break media URLs, qualified Rule links, bookmarks, or offline cache keys.
8. As a maintainer, I want the live application surface free of the historical Core repair service while a fresh database still enforces one Core per System.
9. As an editor, I want every content write to pass through one frontend mutation seam that owns permission guards, payload construction, response normalization, and live/saved updates.
10. As an editor, I want Rule and Index edit/delete dialogs to share lifecycle behavior and to show read-only and form-level errors instead of failing silently.
11. As a proofreader, I want Rule content loaded from legacy `<br>` data to display with newlines and save back as canonical Markdown newlines without a bulk migration.
12. As a maintainer, I want four shallow content policy adapters reduced to one Gate adapter with `ContentAuthorization` still authoritative.
13. As a developer, I want the backend and frontend docs to describe the actual contracts, locking, request semantics, immutable slugs, and dialog/write behavior.

## Implementation Decisions

### Content-kind descriptor (Q10)

- Add `backend/app/Enums/ContentEntityType.php` as a backed string enum with cases:
  - `Rule = 'rule'`
  - `IndexEntry = 'index_entry'`
  - `GameDatum = 'game_datum'`
- The enum is the descriptor registry. It owns and exposes:
  - `modelClass(): class-string<Rule|IndexEntry|GameDatum>`
  - `versionModelClass(): class-string<RuleVersion|IndexEntryVersion|GameDatumVersion>`
  - `isTree(): bool` (`true` for Rule and IndexEntry, `false` for GameDatum)
  - `resolve(string $id): Rule|IndexEntry|GameDatum|null` using `modelClass()`
  - `draftSnapshot(Model $entity): array<string, mixed>` for the exact existing per-kind Draft change snapshot field lists
  - `backEditFields(): array<string, 'string'|'array'>`:
    - Rule: `['content' => 'string']`
    - IndexEntry: `['definition' => 'string', 'notes' => 'string']`
    - GameDatum: `['content' => 'array']`
  - `releasedContent(ModuleVersion $version): array<int, array<string, mixed>>` (or `versionRecordPayload(Model $record, ModuleVersion $version)` plus the per-kind query/order rule) for released snapshot reads
  - `label(): string` for validation/display messages.
- Use `Rule::enum(ContentEntityType::class)` for `AmendModuleVersionRequest.entity_type`, `StoreModuleVersionRequest.release_notes.*.entity_type`, and `ResolvesProofreadEntity.entity_type`; remove string `Rule::in([...])` lists and `Proofread::ENTITY_TYPES` string tables. `Proofread::resolveEntity()` takes `ContentEntityType` and delegates to the descriptor. Cast `ModuleDraftChange.entity_type` and `ModuleVersionReleaseNote.entity_type` to `ContentEntityType` (wire resources emit `->value`; existing string wire values stay unchanged).
- `ApplyModuleVersionBackEdit` takes `ContentEntityType`, queries the descriptor's version model, accepts only `backEditFields()` keys with their declared types, and updates only those fields from the descriptor. `AmendModuleVersionRequest` rejects unknown fields and validates field types from the descriptor.
- `DraftMutation` snapshots, `SnapshotModuleVersion` inserts/reads, `ModuleVersionContent` released reads, and `ProofreadController`/`ResolvesProofreadEntity` use the descriptor; no remaining loose `'rule' | 'index_entry' | 'game_datum'` kind tables outside the descriptor, migrations, test fixtures, and the frontend collection route map (`frontend/src/lib/contentKinds.ts` remains a frontend route/material map, not a second backend kind registry).

### Content-kind seam and locking order (Q10)

- Keep typed per-kind controller methods and per-kind validation traits/requests; do not add a generic content controller.
- Put kind-specific behavior behind internal adapters under `backend/app/Services/Content/` (for example `ContentEntityAdapter` contract + `RuleAdapter`, `IndexEntryAdapter`, `GameDatumAdapter`) consumed by `DraftMutation`, `SnapshotModuleVersion`, `ApplyModuleVersionBackEdit`, and `ModuleVersionContent`. Adapters own draft snapshot/version payload fields, tree child/parent operations, and kind-specific delete/re-parent behavior; the descriptor owns the metadata/fields.
- Extract one shared tree mutation implementation for Rule and Index (recursive delete, `re_parent` delete, child re-parent, collision checks, and per-affected-node Draft change recording) so the deletion rule is written once and used by both kinds.
- `DraftMutation` remains the deep mutation module for public typed operations (create/update/delete Rule, Index entry, Game data): transaction, locking, before/after snapshots, classification, revision bump, and Draft change record.
- Locking order for all content/mutation/version writes is fixed: **System row → Module row → version rows**.
  - Rule draft mutations acquire the System row lock only when the System has `global_rule_numbers = true`, then the Module row lock (System → Module).
  - Index entry and Game data draft mutations lock the Module row.
  - Publish and back-edit lock the System row, then the Module row, then the latest/target version row(s).
  - Every Draft mutation kind locks its Module row and holds it through validation rechecks, write, snapshot recording, and revision bump.
- Latest released version selection is deterministic everywhere: order by `released_at` descending, then `created_at` descending, then `id` descending (centralize or share the rule between `Module::latestReleasedVersion()`, `ModuleVersionController`, `SystemManifestController`, `ApplyModuleVersionBackEdit`, and any list queries). `Module::latestReleasedVersion()`'s eager-loaded comparator must match SQL ordering.
- Shared tree snapshot work is owned by `SnapshotModuleVersion` via one helper driven by the descriptor/adapters; parent remaps are chunked and parameter-bound (no unbounded raw `CASE`/`IN` string building); large trees (ASL Core scale) must snapshot correctly.
- `PendingSemanticGroups::forModule()` orders changes explicitly by `changed_at, id` before grouping so release-note order is database-independent.
- Keep `content-tool-concerns`/ADR-0001 revisit and `next-features` deferrals (rule picker, eager Index mounts, deepening content-kind alone) out of this spec.

### Update request semantics (Q2)

- Rule, Index entry, and Game data updates are ALL full-replace content payloads. Every editable field must be present (or explicitly nullable-present for `parent_id`); omitted fields are 422 and are never merged from existing state. Only membership config (`PATCH /me/memberships/{system}` merge) and subscription state (`PATCH .../subscriptions/{subscription}` `editor`) keep partial/merge semantics.
- Update the shared validation traits and both Store/Update requests:
  - `ValidatesGameDatum`: remove `$presence = sometimes` update fallback and existing-type merge; `type`, `slug`, `name`, and `content` are required/validated identically on create and update (subject only to uniqueness ignore for the updated row and singleton checks). `slug` remains a GameDatum field; only System/Module slugs become immutable.
  - `ValidatesRule`: keep required `number`/`sort_order`, `present` `title`/`content`, and require `parent_id` key (`present`, `nullable`, `string`) so full payloads always send it.
  - `ValidatesIndexEntry`: require `parent_id` key (`present`, `nullable`, `string`) and remove the update fallback to `$ignored?->parent_id`; term collision validation uses the submitted `parent_id`. Required `term`, `definition`, `notes`, `relations.rule_refs`, `relations.see_also` stay present.
- Frontend payload builders (`frontend/src/lib/contentEditPayloads.ts`) and all callers (`EditRuleDialog.vue`, `EditIndexEntryDialog.vue`, `useRetrofix.ts`, store/seam) always send complete update bodies; no caller relies on partial payloads. Update `frontend/src/types/domain.ts` request types if needed so they reflect full-replace payloads.
- Update docs: `docs/reference/backend.md` Draft Content Writes/GameDatum/Rule/IndexEntry sections state full-replace update semantics; frontend docs describing payload builders/edits match.

### Line-break wire format (Q3)

- Canonical Markdown line breaks are `\n`. Writes send and mirror `\n`; never convert newlines to `<br>` on write. Do not bulk-migrate stored content; the owner converts legacy `<br>` during proofreading.
- Add one shared frontend normalizer (e.g. `frontend/src/lib/contentText.ts` or equivalent shared helper) used at the read/normalization boundary:
  - Read normalization converts legacy `<br>` variants (`<br>`, `<br/>`, `<br />`, case-insensitive) to `\n` and canonicalizes `\r\n`/`\r` to `\n` for Rule content ingestion (Draft, Released, cached/saved copies, comparison, and direct rendering tolerance).
  - All in-memory Rule `content` is editor/display newline form; `EditRuleDialog` edits `\n` directly (remove per-dialog `<br>` replacement) and saving writes `\n`.
  - `contentEditPayloads.ts` normalizes outgoing Rule content to canonical newlines (legacy `<br>` input is normalized to newline; CRLF to LF) so request bodies and `updateRule`/`amendReleasedRule` saved-copy mirrors use one representation.
  - `renderContent.ts` tolerates legacy `<br>` if handed raw content (normalize before Markdown rendering) while Markdown `breaks: true` renders `\n` line breaks; raw HTML remains escaped/disabled.
  - Saved Draft/Released copies mirror canonical `\n` after writes; existing legacy saved data is tolerated by read normalization without migration.
- Add round-trip tests: legacy `<br>` load → editor displays newlines → save request contains `\n` (not `<br>`) → response/saved copies mirror `\n`; amend path sends/mirrors `\n`; renderer renders both legacy `<br>` and newline content consistently. Update existing tests pinning `<br>` wire output/saved copies.

### Structural invariants

- **TreeGuard**: key by content model/content entity type rather than raw table string (`rules`/`index_entries` never passed by callers). `ValidTreeParent`, `ValidatesRule`, and `ValidatesIndexEntry` pass the content type/model. `DraftMutation` re-runs the parent invariant (same module, not self, not descendant) under the Module lock before create/update (and create/re-parent safety) so two concurrent moves cannot create a cycle. Tests cover model-keyed parent validation, cross-module/self/descendant rejection, and locked recheck.
- **Rule-number integrity**: remove the dead `$ignore` parameter from `RuleNumberIntegrity::hasCrossModuleDuplicate()` (query already excludes the current Module) and update callers. Do not take the System lock for local-number Systems (`global_rule_numbers = false`); take it only for global-number Systems before the Module lock. Check same-Module uniqueness under the Module lock as well as request validation, and translate any unique-constraint collision to a 422 `ValidationException` on `number` with the same shape as ordinary duplicate validation (never 500). Update `RuleNumberIntegrityTest` and controller tests for local/global duplicates and direct action collision behavior.
- **Index re-parent collision**: the collision query must exclude both the child being re-parented and the Index entry being deleted. Add regression test where a parent and child share a term: `re_parent` delete succeeds when no third collision exists; genuine collision still returns 422.
- **Single SOP/formation invariant**: NO database unique constraint (owner declined). Keep early `UniqueModuleSop`/`UniqueModuleFormation` validation for 422s; enforce authoritatively inside `DraftMutation` after the Module row lock: if the resulting type is `sop` or `formation`, recheck for another row of that type in the Module (excluding the updated entity) and throw the same field validation error. Tests cover create/update duplicates directly through the action and controllers, plus existing update-keeping row behavior.
- **Core-module invariant (Q6)**: delete `backend/app/Services/CoreModuleInvariant.php` and `backend/database/migrations/2026_11_27_000000_enforce_single_core_module.php`; move the generated `core_flag` column (`tinyInteger('core_flag')->virtualAs('NULLIF(is_core, 0)')`) and unique `(system_id, core_flag)` constraint into the base `backend/database/migrations/2026_04_07_114408_create_modules_table.php` migration so a fresh DB still enforces one Core per System. Write no data-preservation/repair code; replace repair tests with schema-invariant tests (one core allowed, second throws, multiple non-core allowed). Rebuild the dev DB as part of applying the ticket (`migrate:fresh`/re-import as needed).

### Identity, requests, policies, and cleanup

- **System/Module slugs immutable after create**: remove `slug` from `UpdateSystemRequest`/`UpdateModuleRequest` validation and write payloads; remove `slug` from frontend `UpdateSystemRequest`/`UpdateModuleRequest` types, `systemStore.updateSystem` payload construction, and `EditModuleView`/`EditSystemView` save payloads. Create requests keep slug. Supplying a slug on update does not change the stored slug. Update backend/frontend docs (fields and MetadataEditForm payload rules) to say slugs are creation-only; no alias/rewrite seam in this spec.
- **Membership/Subscription create contracts**: choose one contract per discarded field and keep self-service grants stripped:
  - `StoreMembershipRequest` no longer requires or accepts `config`; membership creation writes the default empty config, and config changes use `PATCH /me/memberships/{system}` (document create-then-PATCH). Remove the ignored `config` from `MembershipController::store` and frontend `joinSystem` payload; update docs/tests.
  - `StoreSubscriptionRequest` keeps `editor` for admin-supplied `user_id` and passes it through `SubscriptionController::store` → `SubscribeToModule::execute($subscriber, $module, $editor)` so admins can grant editor atomically; self-service/subscribe-self always strips editor (no editor grant), and existing behavior/docs match. Update `ProvisionMembership`/`SubscribeToModule` docs and tests accordingly.
- **Content policies**: create one `backend/app/Policies/ContentPolicy.php` adapter mapped via `Gate::policy()` in `AppServiceProvider` to `Rule`, `IndexEntry`, `GameDatum`, and `ModuleDraftChange`. Methods delegate to `ContentAuthorization`: `viewAny`/`view` → `viewDraft`; `create`/`update`/`delete` → `edit`; `ModuleDraftChangeController::index` uses a dedicated adapter ability (`viewDraftChanges` or equivalent) that delegates to `edit` so draft-change review remains editor/admin-only. Delete `RulePolicy`, `IndexEntryPolicy`, `GameDatumPolicy`, and `ModuleDraftChangePolicy`; `ContentAuthorization` stays the source of truth; `PermissionMap` output/tests unchanged; `super_admin` bypass remains only in `Gate::before()`.
- **Dead code**: remove unused `RuleController` `with('module')` eager load; remove unroutable `ProofreadPolicy::view` and its test; simplify `PermissionMap::allModulePermissions(bool)` (only called with true) to a parameterless all-true projection; remove redundant `$validated['notes'] ?? ''` in `ModuleVersionController` (notes is `present`/`string`); remove `ModuleVersionContentController::assertVersionBelongsToModule` duplicating `scopeBindings()` (retain 404 behavior via route scoped binding; keep tests); merge `DeleteRuleRequest` and `DeleteIndexEntryRequest` into one shared delete request (keeping typed controller methods) and delete the two old request files.

### Frontend write seam, dialogs, and newline

- **Whole-write seam**: widen `frontend/src/lib/contentMutations.ts` (with deps supplied by `stores/content.ts`) to own the complete content write path for Rule/Index: permission/read-only guard, payload construction via `contentEditPayloads.ts`, HTTP request (`put`/`patch`/`del`) for update/amend/delete, response normalization, and live-vs-saved mirroring/mutation-cache patching. Cover `updateRule`, `amendReleasedRule`, `updateIndexEntry`, and `deleteRule` (and keep Rule deletion subtree behavior). Store methods become thin projections returning the same `ApiResult` shapes; remove duplicated guards/normalization/mirroring from `content.ts`. Dialogs and `useRetrofix` stop building requests or duplicating live decisions; they call store/seam operations with domain values.
- **Shared edit-dialog lifecycle**: extract `frontend/src/composables/useContentEditDialog.ts` (vee-validate form, reset on open, dirty/discard via `useDialogMechanics`, submit runner, read-only guard, field/form error mapping) and a shared feedback/error banner component (e.g. `frontend/src/components/systems/ContentDialogFeedback.vue`) used by `EditRuleDialog.vue`, `EditIndexEntryDialog.vue`, and `DeleteRuleDialog.vue`. Keep entity-specific fields and Rule release-propagation behavior in `EditRuleDialog`. Extract shared `ruleReferenceContent(ref)` (using `displayRuleReference` consistently) in `frontend/src/lib/ruleReferences.ts` and a shared Index module-label helper (e.g. `frontend/src/lib/indexEntryDisplay.ts`) used by `IndexEntryResult.vue` and `RulePopupOverlay.vue`, deleting duplicated local helpers.
- **Dialog errors**: all three dialogs guard read-only/offline early, disable submit/delete while read-only/submitting, and display the read-only notice plus a visible form-level error banner for `errors.form`/`errors.base` (and field errors where applicable). Edit Index and Delete Rule must never leave a failed write looking like a no-op; dialogs stay open on failure. Edit Rule must display non-field form errors too, not only field errors.
- **Line-break wire format**: implement Q3 in `frontend/src/lib/contentText.ts` (shared normalizer), `stores/content.ts`/mutation seam normalization, `lib/contentEditPayloads.ts`, `EditRuleDialog.vue`, and `lib/renderContent.ts` as described above; update tests that currently pin `<br>` saved-copy/wire behavior.

## Testing Decisions

- Backend: use `docker exec olgur-workspace-1 composer test` after PHP changes (it runs type-coverage, coverage, lint, PHPStan; 100% required). Add/adjust Pest tests for descriptor/validation/proofread/release notes; tree guard model key + action recheck; Rule number local/global/race; Index re-parent regression; single SOP/formation action/controller duplicates; slug immutability; membership/subscription create contracts; content policy single adapter and draft-change ability; dead-code removals; snapshot large-tree/parent remap and deterministic PendingSemanticGroups/latest release ordering; core schema invariant.
- Frontend: run `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint` after frontend changes. Add/adjust Vitest specs for `contentMutations` whole-write guard/request/normalization/mirror paths (including failure no-mirror/no-live), store thin projections and retrofix callers, edit/delete dialog read-only/form errors and shared lifecycle, Rule/Index shared helpers, slug-free update payloads, full-replace payload builders, and newline round-trip/render tests. Update affected docs assertions only where tests exist.
- Documentation changes are part of the relevant tickets, not a separate deferred task: update `docs/reference/backend.md`, `docs/reference/frontend.md`, `docs/reference/frontend/stores.md`, `docs/reference/frontend/flows.md`, `docs/reference/frontend/types.md`, and `docs/reference/frontend/ui-shell.md` where behavior/contracts change. Do not modify `.scratch/next-features.md` from this spec.

## Out of Scope

- Reversed rule ranges and rule reference lint policy (handled by the separate `rule-references-and-lint` spec; Q4).
- `content-tool-concerns` / ADR-0001 revisit and `.scratch/next-features.md` deferrals (rule picker, eager Index mounts, deepening content-kind alone) — owned by naming/next-features/other specs, do not duplicate here.
- Any new database unique constraint for single SOP/formation (owner declined); no generic content controller; no slug alias/rewrite flow; no data-preservation or historical repair migration; no bulk conversion/migration of stored legacy `<br>` content (owner converts during proofreading).
- Unrelated gameplay/content features, server search scope, read-path batching/caching, device copy privacy, redirect validation, and table/tank/formation behavior unless a listed ticket explicitly touches the shared seam.

## Ticket Map (No Card Dropped)

| Ticket | Card id | Scope |
| --- | --- | --- |
| 01 | `content-kind-descriptor` | One `ContentEntityType` descriptor + enum validation/proofread/back-edit/snapshot/read wiring |
| 02 | `request-semantics` | Full-replace Rule/Index/Game-data updates + builders/docs |
| 03 | `content-kind-seam`, `locking-order` | Internal adapters, shared tree ops, deep mutation/version module, locking order |
| 04 | `tree-guard` | Model-keyed TreeGuard + locked parent recheck |
| 05 | `rule-number-integrity` | Dead parameter, local-number lock skip, race 422 |
| 06 | `snapshot-format` | Shared chunked/bound tree snapshot, deterministic PendingSemanticGroups and latest-release ordering |
| 07 | `index-reparent` | Exclude deleted Index entry from re-parent collision |
| 08 | `single-row-invariant` | Module-lock SOP/formation recheck (no DB unique) |
| 09 | `content-policies` | One ContentPolicy Gate adapter for four models |
| 10 | `dead-code` | Remove dead projections/method/policy method/duplicate delete request |
| 11 | `store-request-fields` | Membership/Subscription create payload contracts |
| 12 | `mutable-slugs` | Immutable System/Module slugs in API/frontend/docs |
| 13 | `core-module-invariant` | Remove repair service/migration; constraint in base migration; rebuild dev DB |
| 14 | `write-seam` | Widen frontend mutation seam to whole write |
| 15 | `edit-dialog-scaffold` | Shared edit-dialog lifecycle + rule-ref/module-label helpers |
| 16 | `dialog-errors` | Read-only/form errors in Rule/Index/Delete dialogs |
| 17 | `br-wire-format` | Canonical newline writes, read `<br>` tolerance, round-trip tests |

## Further Notes

- Settled decisions: Q10 do backend content-kind seam AND frontend whole-write seam + shared edit-dialog lifecycle together now; Q2 all content-kind updates full-replace with only membership/subscription partial semantics; Q6 remove CoreModuleInvariant and historical migration, move constraint into base migration, rebuild dev DB; Q4 reversed ranges belong to another spec; Q3 canonical newline wire with read-side `<br>` tolerance and no bulk migration.
- Keep controller methods typed per kind; keep `ContentAuthorization` as the single authorization source; no data-preservation code before production.
- Existing specs `.scratch/tank-tool-*` and other `.scratch/` work remain untouched.
