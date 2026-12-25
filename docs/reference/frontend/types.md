# Frontend — Domain Types And Permissions

> **LLM REFERENCE — terse by design.** Human tutorial: `docs/developer-guide/` (temporary). If the two disagree, the code wins; correct this file.

This file is the read-first map of the API-facing types and the frontend's authorization vocabulary. It complements `stores.md`, `flows.md`, and `ui-shell.md`.

Source of truth for types: `frontend/src/types/domain.ts`. The generic Sequence of Play content contract (`SopDocument`, node/tree types, `SopPreferenceState`, and session `SopViewerState`) lives in `frontend/src/types/sop.ts`. Every node carries an explicit `type` discriminant (`text`, `group`, `rule`, `links`, `list`), and `SopLine` is `SopNode[]`. `SopPreferenceState` is the serializable viewer input (`hiddenTopics`); the viewer edits it locally and persists it only through a supplied adapter.

## Domain Types Exposed To The Frontend

Main API-facing types:

- `User` includes `super_admin`.
- `SystemConfig` includes `global_rule_numbers`, `toc_depth`, `proofread_threshold`, and `cover_image`. When `global_rule_numbers` is true, bare `{{L:n}}` links resolve system-wide; otherwise they resolve in the module that owns the content. `proofread_threshold` is the number of distinct proofreaders required before an entity counts as proofread. `cover_image` is a display-only presentation image URL; `toc_depth` gates TOC vs full rule view.
- `ProofreadEntityType` (`rule` | `index_entry` | `game_datum`) and `ProofreadStatus` (`{ threshold, proofreads: Record<entity_id, { count, me }> }`) describe the proofread counter state.
- `MembershipConfig` includes optional `bookmarks` (`BookmarkEntry[]`, type `rule`, optional `mode` `draft` | `release`, optional `label` / `sublabel` display snapshots), `ignored_tags` (hidden SOP topic slugs), and `selected_module_id` (`string | null`). Topic selection is two-state (visible/hidden). `Membership` does not expose `proofreader`. `Module` includes `draft_revision`, used for optimistic concurrency when releasing a version.
- `Rule` has no `depth` property; depth lives separately in `contentStore.ruleDepths` (id → number).
- `GameDatum.type` is one of `sop`, `table`, `ordnance`, `vehicle`, `formation`. `sop` has the responsive Sequence of Play surface (selected Module first, Core fallback, record `name` from the SOP source JSON `title`). `table` has a minimal responsive Table surface opened from the toolbar Tables picker modal and sharing the one tool panel/modal with SOP and the Formation Manager (one tool open at a time). `formation` carries a normalized roster record (`id`, `name`, `sides` with `formations`/`independents` and unit `id`/`name`/`steps`) parsed by `frontend/src/lib/formationRoster.ts`; malformed content is ignored and hides the Formation Manager toolbar entry. Its state types live in `frontend/src/types/formation.ts` (version 1 state document, formation/unit/independent state, fatigue/MSR unions, and artillery cap constant). `vehicle` and `ordnance` records load as game data but remain data only. Neither SOP, tables, nor Formation Manager rosters have full-page routes or deep links; Formation Manager is not in global search, and only SOP/tables have existing surfaces.

The generic Table content contract lives in `frontend/src/types/table.ts`: `TableDocument` is `{ title, notes, contexts?, blocks }`; `TableNote` has stable `id` and optional `marker` / `text` / `style`; `TableContextInput` is a typed `choice` enum (options with stable `value`/`label` and optional numeric `min` / `max` bounds for range-band mapping) or `number` input (optional `min` / `max`); ordered `TableBlock`s are `TableModifierListBlock` (`columns` with `field: 'label' | 'value'` and `label`; `entries` with `id`, `label`, `value`, optional `refs` / `style` / `picker`) and `TableGridBlock` (`columns` ids, sparse `header` rows with a row-header `label` that may be an empty string, `cells` with `col` / `value` / optional `span` / `style` / `refs`, positional `rows` with stable `id`, `label`, `cells`, and optional `refs` / `style` / `picker`). Grid cells are scalars, `{ value, style?, refs? }`, or multi-part `{ parts: [{ key, value, style?, refs? }] }` objects with stable keys (e.g. C3 `black` / `red`). `TablePickerMetadata` is `{ type: 'fixed', value }`, `{ type: 'choice', options }`, `{ type: 'quantity', per_unit }`, or `{ type: 'context_lookup', context, values? }`; grid-row lookups omit `values` and read the matching column cell. The same file types the ephemeral runtime state and helper summary: `TablePickerState`/`TablePickerItemState` (`contexts` map plus per-block/item selection, choice option, and quantity, all reset on close/reopen/switch) and `TableHelperMetric`/`TableHelperResult` (generic summary metrics). Note references are note ids; styles map to presentation classes in `frontend/src/lib/tableStyles.ts`; rule tokens (`{{L:…}}`, `{{A:…}}`) render through `RuleContent`. `GameTable.vue` renders both block kinds generically through `ModifierListBlock.vue` and `GridBlock.vue` (shared note-marker component: `TableNoteRefs.vue`), plus generic `TableContextControls.vue` (choice/number/range-mapped inputs; blank or unmatched range input clears the active choice), inline `TablePickerControl.vue` controls, and `TableHelperSummary.vue`. The grid supports multi-row headers with `colspan` spans, multi-part cells, row/header/cell/part note markers and styles, rule links, click-to-toggle row/column highlighting by stable row and column IDs (column highlighting covers all header rows/fillers and body cells), grid-row picker toggles, and horizontal scrolling. Pure picker evaluation/state lives in `lib/tablePicker.ts`; the 2d6 distribution/probability in `lib/twoD6.ts`; `GameTable` calls the To Hit helper directly from `lib/toHitHelper.ts` when the table slug is `to-hit`. No table-specific Vue component exists.
- `Rule`, `IndexEntry`, and `GameDatum` carry an optional stable reference to their original draft entity — `rule_id`, `index_entry_id`, `game_datum_id` respectively — populated on released (snapshot) records so released content can be re-keyed to the draft ids.
- `RuleDeletionMode` (`re_parent` | `recursive`) and `BrokenReference` describe the rule deletion operation and lint results.
- `ModuleDraftChange` matches the API: `change_type` (`create` | `update` | `delete`), `classification` (`semantic` | `typo`), and nullable `content_before` / `content_after` snapshots.
- `CreateVersionPayload` carries `version_string`, `notes`, `expected_draft_revision`, and `release_notes` (`{ entity_type, entity_id, note }[]`).
- `ManifestEntry.version_id`, `version_string`, `released_at`, and `content` are nullable in practice: unreleased modules return null (and revision 0).

## Authorization And UI Responsibilities

### Frontend Authorization Helper

File: `frontend/src/stores/content.ts` (the capability reads)

The API supplies a computed current-user permission map for each module. The frontend uses these named permissions only to gate actions and choose each module's content source; it must not derive permissions from `super_admin`, membership `admin`, or subscription `editor` flags.

- Backend policies resolve permissions from the existing role facts and remain authoritative for every request.
- No role or permission database tables are needed.
- Permission vocabulary: `system.manage`, `membership.manage`, `module.create`, `module.update`, `module.delete`, `content.view_draft`, `content.view_released`, `content.edit`, `content.proofread`, `version.publish`, `version.amend_latest`, `subscription.manage`.
- `content.view_draft` projects read access to Draft content. An Editor in a System may read Draft content for every Module they subscribe to there (Core is auto-subscribed), but `content.edit`, `module.update`, `version.publish`, and `version.amend_latest` remain true only for Modules they edit. Ordinary subscribers receive no Draft projection.
- Module permission maps may be absent/null (e.g. before a module's permissions load); the content store's raw permission reads null-guard `module.permissions` rather than assuming the object exists.
- Content-authoring controls do not read permission keys plus `readOnly` and the displayed source themselves. They ask one content-store capability read (`canEditContent`, `canDeleteContent`, `canProofread`, `canAmendLatestRelease`, `canPropagateToRelease`, `canManageModule`, `canLint`); the store combines the permission, read-only state, and source projection once. `canProofread` is the exception: proofreading follows `content.proofread` in either displayed source because the backend authorizes it against the target entity's Module, not Draft read access. System and settings surfaces may read their permission inputs directly (for example `membership.manage` in `SystemHeader`), and read-only-only safety checks (such as `EditRuleDialog`'s offline banner and save guard) are not capability decisions. Read-only source selection and navigation still use the raw reads (`canViewDraft`, `canViewReleased`, `permissionsFor`).

The backend remains the source of truth for actual authorization. The frontend only mirrors or smooths some flows.

## Key Files

- Types: `frontend/src/types/domain.ts`
- Sequence of Play content and viewer state types: `frontend/src/types/sop.ts`
- Formation roster and state types: `frontend/src/types/formation.ts` (pure parsing/state in `frontend/src/lib/formationRoster.ts` and `frontend/src/lib/formationState.ts`)
- Generic Table content and picker/helper types: `frontend/src/types/table.ts` (rendered by `GameTable.vue`, `ModifierListBlock.vue`, `GridBlock.vue`, `TableContextControls.vue`, `TablePickerControl.vue`, `TableHelperSummary.vue`, `TableNoteRefs.vue`, `BlockPickerTotal.vue`; pure picker/helper logic in `lib/tablePicker.ts`, `lib/toHitHelper.ts`, `lib/twoD6.ts`)
- Authorization and authoring capabilities: `frontend/src/stores/content.ts`
