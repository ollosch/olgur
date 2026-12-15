# Frontend — Domain Types And Permissions

> **LLM REFERENCE — terse by design.** Human tutorial: `docs/developer-guide/` (temporary). If the two disagree, the code wins; correct this file.

This file is the read-first map of the API-facing types and the frontend's authorization vocabulary. It complements `stores.md`, `flows.md`, and `ui-shell.md`.

Source of truth for types: `frontend/src/types/domain.ts`. The generic Sequence of Play content contract (`SopDocument`, node/tree types, `SopPreferenceState`, and session `SopViewerState`) lives in `frontend/src/types/sop.ts`. Every node carries an explicit `type` discriminant (`text`, `group`, `rule`, `links`, `list`), and `SopLine` is `SopNode[]`. `SopPreferenceState` is the serializable viewer input (`hiddenTopics`, `nestedLists` override); the viewer edits it locally and persists it only through a supplied adapter.

## Domain Types Exposed To The Frontend

Main API-facing types:

- `User` includes `super_admin`.
- `SystemConfig` includes `global_rule_numbers`, `sort_rules_by`, `toc_depth`, `proofread_threshold`, and `cover_image`. When `global_rule_numbers` is true, bare `{{L:n}}` links resolve system-wide; otherwise they resolve in the module that owns the content. `proofread_threshold` is the number of distinct proofreaders required before an entity counts as proofread. `sort_rules_by` and `cover_image` are stored but unused by the current UI; `toc_depth` gates TOC vs full rule view.
- `ProofreadEntityType` (`rule` | `index_entry` | `game_datum`) and `ProofreadStatus` (`{ threshold, proofreads: Record<entity_id, { count, me }> }`) describe the proofread counter state.
- `MembershipConfig` includes optional `bookmarks` (`BookmarkEntry[]`, type `rule`, optional `mode` `draft` | `release`, optional `label` / `sublabel` display snapshots), `ignored_tags` (hidden SOP topic slugs), `sop_nested_lists` (`'inline' | 'popup' | null`, the SOP nested-list presentation override), and `selected_module_id` (`string | null`). The server also stores `acronym_popups`; the frontend type omits it. Topic selection is two-state only; there is no bolding preference. `Membership` does not expose `proofreader`. `Module` includes `draft_revision`, used for optimistic concurrency when releasing a version.
- `Rule` has no `depth` property; depth lives separately in `contentStore.ruleDepths` (id → number).
- `GameDatum.type` is one of `sop`, `table`, `ordnance`, `vehicle`. Only `sop` has an active frontend surface: the one responsive Sequence of Play surface, which resolves the selected Module's SOP first and falls back to Core and displays the record `name` (imported from the SOP source JSON `title`). There is no full-page SOP route or deep link; SOP records are not in global search and expose no proofread UI or navigation. `table`, `vehicle`, and `ordnance` records still load as game data but are not browsable, searchable, or proofreadable (the retired Tools and standalone tables are archived under `frontend/archive/standalone-tools/` and `frontend/archive/standalone-tables/`).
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
- Content-authoring controls do not read permission keys plus `readOnly` and the displayed source themselves. They ask one content-store capability read (`canEditContent`, `canDeleteContent`, `canProofread`, `canAmendLatestRelease`, `canPropagateToRelease`, `canPublishRelease`, `canManageModule`, `canLint`); the store combines the permission, read-only state, and source projection once. `canProofread` is the exception: proofreading follows `content.proofread` in either displayed source because the backend authorizes it against the target entity's Module, not Draft read access. System and settings surfaces may read their permission inputs directly (for example `membership.manage` in `SystemHeader`), and read-only-only safety checks (such as `EditRuleDialog`'s offline banner and save guard) are not capability decisions. Read-only source selection and navigation still use the raw reads (`canViewDraft`, `canViewReleased`, `permissionsFor`).

The backend remains the source of truth for actual authorization. The frontend only mirrors or smooths some flows.

## Key Files

- Types: `frontend/src/types/domain.ts`
- Sequence of Play content and viewer state types: `frontend/src/types/sop.ts`
- Authorization and authoring capabilities: `frontend/src/stores/content.ts`
