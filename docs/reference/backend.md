# Olgur Backend / API Reference

> **LLM REFERENCE — terse by design.** Human tutorial: `docs/developer-guide/` (temporary). If the two disagree, the code wins; correct this file.

This file is the read-first map for `backend/`. It is meant to save an LLM from scanning the whole Laravel app before it can reason about the current domain model, access rules, and API shape.

## Snapshot
- Olgur is a Laravel 13 JSON API for managing tabletop and wargame reference content.
- Top-level structure: `system -> modules -> rules / index entries / game data / published versions`.
- Registration is disabled during the private launch. A small, manually provisioned group receives administrator-granted memberships and subscriptions. Invitation-based onboarding is a future capability; public registration can be re-enabled when the system launches publicly.
- Administrators provision reviewer accounts manually. Reviewers establish their own password through the existing password-reset flow; passwords are not distributed by email.
- The Vue frontend uses cookie/session auth against this API.
- All first-class domain models use ULID primary keys and are returned through API resources under a top-level `data` key.

## Core Entities

### User

- Model: `backend/app/Models/User.php`
- Authenticated via Laravel session auth with Sanctum CSRF protection.
- `super_admin` is a global authorization bypass via `Gate::before()` in `backend/app/Providers/AppServiceProvider.php`.
- Has many `memberships`, `subscriptions`, and `toolStates`.

### System

- Model: `backend/app/Models/System.php`
- Top-level game/ruleset container. Contains only modules.
- Fields: `slug`, `name`, `description`, `config`.
- `config` is cast to `App\Data\SystemConfig`, not a raw array.
- Has many `modules` ordered by `sort_order` and many `memberships`.
- Helper methods: `isMember(User)`, `isAdmin(User)`.

### Module

- Model: `backend/app/Models/Module.php`
- Child container inside a system. Contains all game data (rules, index, gameData).
- Fields: `slug`, `name`, `description`, `config`, `is_core`, `sort_order`.
- Has many `subscriptions`, `rules`, `indexEntries`, `gameData`, `versions`, and `toolStates`.
- Helper methods: `isSubscriber(User)`, `isEditor(User)`.
- API-created systems auto-create exactly one core module (`is_core`). It cannot be deleted and `is_core` cannot be changed through `UpdateModuleRequest`; the importer can set/update `is_core` from its manifest.
- First-class game-data accessor: `sop(): ?GameDatum` (used by the shared Game data validation definition).

### Membership

- Model: `backend/app/Models/Membership.php`
- Join table between `users` and `systems`.
- Fields: `admin`, `proofreader`, `config`.
- `admin` means system-level admin rights including membership management. Can create, modify and delete modules and their contents. There is no invite API; memberships are created directly.
- `proofreader` marks the member as a proofreader for the system; they may record proofreads against content they can view (see `content.proofread`).
- System administrators are co-owners: they may manage the system, its access, and its content. There is no separate non-delegable owner role; `super_admin` is the operational recovery authority.
- `config` stores per-user, per-system runtime state such as bookmarks, reading preferences, and the currently-played module selection (`selected_module_id`).
- Membership grants access to a system and lets members browse its module metadata. Subscriptions control module content access; system admins also have access to all module content.

### Subscription

- Model: `backend/app/Models/Subscription.php`
- Join table between `users` and `modules`.
- Field: `editor`.
- `editor` means create, modify and delete access for module content, plus update access to module metadata. Only a system admin can delete a module.
- A membership alone does not grant module content access; the user must also hold a subscription for that module unless they are a system admin.
- Core subscription is always automatic: creating a membership or subscribing to any expansion auto-subscribes the user to core. Core subscriptions are never individually revocable; they are removed only atomically with the membership. The core subscription's `editor` flag is the "core editor" marker.

### Rule

- Model: `backend/app/Models/Rule.php`
- Hierarchical rule tree inside a module.
- Fields: `number`, `title`, `content`, `sort_order`, `parent_id`. `title` and `content` are Markdown source.
- Parent and child rules stay inside the same module; shared create/update validation (`App\Http\Requests\Concerns\ValidatesRule` via `App\Services\TreeGuard`) rejects a parent that belongs to another module, is the rule itself, or is one of its descendants.
- DB uniqueness is module-local; cross-module uniqueness is enforced in request validation when required.

### IndexEntry

- Model: `backend/app/Models/IndexEntry.php`
- Hierarchical glossary or index tree inside a module.
- Fields: `term`, `definition`, `notes`, `relations`, `parent_id`. There is no `sort_order`; module listings and child relationships are ordered by `term`.
- Terms are unique per `(module_id, parent_id, term)`, including root entries (`parent_id = null`); the same term is allowed under different parents. Shared create/update validation (`App\Http\Requests\Concerns\ValidatesIndexEntry`) enforces this.
- Parent validation shares `App\Services\TreeGuard` with Rules: a parent must belong to the same module and cannot be the entry itself or one of its descendants.
- `relations` holds cross-references such as `rule_refs` and `see_also`.

### GameDatum

- Model: `backend/app/Models/GameDatum.php`
- Structured non-rule content attached to a module.
- Enum types: `sop`, `table`, `ordnance`, `vehicle`, `formation`. The backend stores data only and knows nothing about tools. The frontend has active surfaces for `sop` (responsive Sequence of Play), `table` (minimal Table surface rendered from generic blocks), and `formation` (Formation Manager lean roster compiled from the raw BCS counter archive, parsed/validated by the frontend); `ordnance` and `vehicle` records are retained as data.
- Fields: `type`, `slug`, `name`, `content`.
- `slug` is unique per `module_id + type`.
- A module has at most one `sop` row, enforced by the shared `App\Rules\UniqueModuleSop` rule used by both create and update validation (`App\Http\Requests\Concerns\ValidatesGameDatum`). Update allows keeping the existing SOP record.
- Generic Table `content` is `{ title, notes, blocks }` with optional top-level `contexts`: `notes` have stable `id` and optional `marker` / `text` / `style`; ordered `blocks` have stable `id`, `kind`, and `title`; block kinds are `modifier_list` (ordered `columns` with `field: value | label` and `label`, plus `entries` with `id`, `label`, `value`, optional `refs` / `style` / `picker`) and `grid` (`columns` as ordered column ids, sparse `header` rows with a row-header `label` that may be an empty string for a blank corner, `cells` with `col` / `value` / optional `span` / `style` / `refs`, and `rows` with stable `id` / `label` / positional `cells` aligned to `columns`, plus optional `refs` / `style` / `picker`). Grid cells are scalars, `{ value, style?, refs? }` objects, or multi-part `{ parts: [{ key, value, style?, refs? }] }` objects with unique stable keys (e.g. C3 `black` / `red` Basic TH# values); header spans must stay in bounds, in column order, and non-overlapping. Note references use `refs` by note id; styles are presentation-only; display strings may contain `{{L:…}}` / `{{A:…}}` tokens.
- Table-level `contexts` are picker inputs: `{ id, label, type: 'choice', choices: [{ value, label, min?, max? }] }` or `{ id, label, type: 'number', min?, max? }`; choice values are stable kebab-case ids, and optional `min`/`max` bounds let a numeric entry map to a range band (e.g. the To Hit `range-band` context). When any choice defines bounds, every choice must define `min`, non-final choices must define `max`, and bounded ranges must be ascending, contiguous, and non-overlapping (only the final choice may omit `max` for an open-ended range). Picker metadata is opt-in on modifier entries and grid rows: `{ type: 'fixed', value: int }`, `{ type: 'choice', options: [{ id, label, value: int }] }`, `{ type: 'quantity', per_unit: int }`, or `{ type: 'context_lookup', context, values? }`. Context lookups reference a choice context; modifier entries supply `values` mapping every choice value to an integer, while a grid row omits `values` and reads the integer cell in the column named by each context choice (C4 rows use `range-band` without duplicating values). The backend compiler retains support for these optional context and picker fields (used by synthetic fixtures/tests and available for future tables), but the committed ASL table sources are plain reference tables. Server-side table-content validation is removed until the generic table schema is settled; the frontend generic Table surface is reference-only and ignores/does not render any context or picker metadata, while the ASL Tank Tool owns To Hit calculation from the `to-hit` table content.

### Proofread

- Model: `backend/app/Models/Proofread.php`
- Records that a user has proofread a content entity in a system; drives the per-entity proofread counter.
- Fields: `user_id`, `system_id`, `entity_type`, `entity_id` (ULID `id` primary key, plus timestamps).
- `entity_type` is one of `rule`, `index_entry`, `game_datum` (`Proofread::ENTITY_TYPES`); `entity_id` is the ULID of the target entity. The pair is polymorphic — there is no foreign key on `entity_id`.
- Unique on `(user_id, entity_type, entity_id)`, so a user's proofread of an entity is idempotent (`firstOrCreate`).
- `resolveEntity(entityType, entityId)` resolves the target to a `Rule`, `IndexEntry`, or `GameDatum`.
- Rows cascade-delete with their user or system.

### ToolState

- Model: `backend/app/Models/ToolState.php`
- Shared `tool_states` table for user-owned tool documents: ULID `id`, `user_id` and `module_id` foreign keys with cascade delete, `tool` string tool id, `name` label, JSON `content`, timestamps, and a non-unique index on `(user_id, module_id, tool)`. The table is list-capable for future named slots/tools; there is no uniqueness constraint on the tuple.
- `User` and `Module` expose `hasMany(ToolState::class)` (`toolStates`); a state belongs to one `user` and one `module`. `content` is cast to an array.
- The Formation Manager uses tool id `formation-manager` with default name `Formation Manager`. Scope is one state for the current user, module, and tool; the system is implied by the module. There are no list, delete, export, multi-slot, or generic tool-state endpoints yet; other tool rows never leak into Formation Manager reads/writes.
- Only the Formation Manager state endpoints are exposed, and persistence is online-only (no offline copy or write queue):
  - `GET /api/systems/{system}/modules/{module}/formation-manager-state` — the current user's saved state resource, or `{ data: null }`.
  - `PUT /api/systems/{system}/modules/{module}/formation-manager-state` — accepts `{ name?: string, content: object }`; validates missing/malformed content and invalid names; creates or updates the current user's single row, overwriting `content` and optionally `name` while preserving the row `id`; omitting `name` keeps an existing name and uses `Formation Manager` on creation. Returns the state resource (`id`, `name`, `content`, `created_at`, `updated_at`).
- Authorization lives in `ToolStatePolicy` (`view`/`update`): reading or saving requires system admin or module subscriber access to the module's content; `super_admin` bypasses through the global gate hook. Endpoints only query by the authenticated user, so another user's row cannot be read or changed by id. Scoped route bindings reject mismatched system/module pairs, and deleting the user or module cascades the row.

### ModuleVersion And Snapshot Tables

- Models: `backend/app/Models/ModuleVersion.php`, `RuleVersion.php`, `IndexEntryVersion.php`, `GameDatumVersion.php`
- `ModuleVersion` is a released snapshot of ONE module. System admins and that module's editors may publish it.
- Publishing copies draft `rules`, `index_entries`, and `game_data` into version tables. Rule snapshots copy `number`/`title`/`content`/`sort_order` and remap parents.
- Only a module's latest released snapshot may receive constrained back-edits for typo-level corrections; the backend enforces this invariant. System admins and that module's editors may amend it. Each request updates one snapshot record atomically and includes the expected snapshot `revision`; a conflict requires the editor to reload before retrying. Publishing immediately makes the new snapshot the sole back-edit target and all earlier snapshots non-editable. Back-edits may change reader-facing text or content data in existing snapshot records, but never their tree structure, identifiers, or references. They create no amendment history or public changelog for now; each increments the snapshot's opaque `revision` cache revision. The frontend's optional draft port is a separate explicit update.
- Snapshot records use fresh ULIDs and preserve tree structure through remapped parent IDs.
- Draft editing creates an append-only, editor-only draft change log for rules, index entries, and game data. Each entry captures the affected record, before and after values, author, timestamp, and an editor-selected `semantic` or `typo` classification. All Draft content create, update, and delete writes go through `backend/app/Actions/DraftMutation.php`, which owns the transaction, before/after snapshots, classification, revision bump, and draft change record; controllers authorize, validate, and delegate. Editors may reclassify changes before publishing. Publishing retains the entries as editor-only provenance linked to the resulting version; subsequent draft changes form the next draft cycle. Module metadata is outside this workflow for now. Modules expose `draft_revision`; `GET .../draft-changes?pending=1` returns only unpublished changes and includes the module's current `draft_revision` as a sibling of `data` for the review UI.
- Publishing creates the snapshot from all draft changes since the prior release. Semantic draft changes are grouped per affected rule, index entry, or game datum. The **client submits** one release note per semantic group; the backend rejects the publish unless the submitted groups exactly cover the pending semantic groups, and stores the notes verbatim. Typo changes are released but excluded from required notes.
- A publish containing only typo-classified changes may have no public release notes.
- Publishing uses optimistic concurrency: the publisher submits the draft revision they reviewed, and the backend rejects the publish when later draft changes have advanced that revision.
- The main reader uses one source at a time. In Draft mode, the frontend loads Draft content only for modules where the permission map grants `content.view_draft`; in Release mode it loads only the latest released snapshots. An Editor reads Draft content for every Module they subscribe to in the same System (Core is auto-subscribed), while mutation permissions remain scoped to Modules they edit. A module without a snapshot is unavailable to non-editors in Release mode.
- Released-content endpoints use Laravel caching keyed by module-version ID, its `revision`, and content kind. The manifest includes `?rev=<revision>` on released-content URLs, so a back-edit's revision increment bypasses stale browser and server cache entries without changing `version_string`.
- The versioned content endpoint paths are `/versions/{version}/rules`, `/versions/{version}/index`, and `/versions/{version}/game-data`; their implementation reads snapshot tables.

### Tools

The backend knows nothing about tools beyond storing user-owned tool state documents in the shared `tool_states` table: there is no module tool registry, no tool-declaration validation, and no `tools` field on modules. The frontend has three active game-data surfaces: the responsive Sequence of Play, the minimal generic Table surface, and the Formation Manager (roster Game data opened from a toolbar entry when an active roster exists, with explicit server save/load through the Formation Manager state endpoints above); `ordnance` and `vehicle` records are stored as game data.

## System Config

Source of truth: `backend/app/Data/SystemConfig.php`

Stored in `systems.config` and serialized to the API as a plain object.

| Key | Type | Meaning |
|---|---|---|
| `global_rule_numbers` | `boolean` | Whether rule numbers are unique system-wide (`true`, e.g. ASL) or module-local (`false`, e.g. BCS) |
| `toc_depth` | `int` | Table-of-contents depth hint |
| `proofread_threshold` | `int` | Number of distinct proofreaders required before an entity is considered proofread (default `3`) |
| `cover_image` | `string \| null` | Optional presentation image URL (display only) |

### Important Notes

- `SystemConfig::hasGlobalRuleNumbers()` is the only place that derives cross-module rule-number uniqueness. When `true`, bare `{{L:n}}` links resolve system-wide and all entitled modules merge into one rulespace; when `false`, numbers are module-local and bare links resolve in the module that owns the content.
- API-created systems create exactly one core module with the system. It cannot be deleted and `is_core` cannot be changed through the update request. The importer can set/update `is_core`.

## Config Write Semantics

- System and Module configuration each have one whole-object validation and write contract shared by their Store and Update requests: `App\Http\Requests\Concerns\ValidatesSystemConfig` and `ValidatesModuleConfig`. Controllers persist only the request's validated payload (`systemPayload()` / `modulePayload()`); they never copy raw `config` input or restore immutable fields by hand.
- System config validates every typed key from the System Config table above on create and update: `global_rule_numbers` boolean, `toc_depth` integer >= 1, `proofread_threshold` integer >= 1, and `cover_image` nullable URL string. Unknown keys and malformed config payloads are rejected. Omitted keys are allowed and normalised to `SystemConfig::fromArray()` defaults (`global_rule_numbers: false`, `toc_depth: 1`, `cover_image: null`, `proofread_threshold: 3`), so every write persists the complete typed object.
- `global_rule_numbers` is immutable after creation. An update request may supply it and its type is validated, but the write contract always replaces it with the stored value; updates silently preserve the immutable value instead of rejecting the config. Other System config keys are mutable and written as a whole object, so omitted keys take typed defaults rather than their previous values.
- Module config accepts an arbitrary JSON object whose keys are retained; malformed payloads (non-objects, lists when non-empty, missing config) and an invalid `cover_image` URL are rejected. `cover_image` is validated as a nullable URL string when present on both create and update. The validated write payload carries the complete config object, preserving arbitrary keys.

## Membership Config

Current shape in `memberships.config` (typed by `App\Data\MembershipConfig`):

| Key | Type | Meaning |
|---|---|---|
| `bookmarks` | `{ type: 'rule' \| 'table' \| 'unit', id: string, mode?: 'draft' \| 'release', label?: string, sublabel?: string \| null }[]` | Polymorphic frontend bookmarks stored per system; `mode` and display labels are optional for backwards compatibility |
| `sop` | `{ hidden_topics: string[] }` | Tool-grouped SOP preferences: topic slugs the player has hidden |
| `terrain_chart` | `{ pto: boolean, dto: boolean, bookmarks: string[] }` | Tool-grouped Terrain Effects Chart preferences: PTO/DTO chart toggles and bookmarked terrain row IDs |
| `selected_module_id` | `string \| null` | The single module currently being played, or `null` for Core-only browsing |

Important current behavior:

- `PATCH /api/me/memberships/{system}` merges the submitted subset into the stored config (`array_merge`); omitted keys are preserved, so saving only `terrain_chart` preserves `sop`/`bookmarks`/`selected_module_id` and saving only `sop` preserves `terrain_chart` and the rest. The former top-level `ignored_tags` key is removed pre-production (no migration).
- `UpdateMembershipConfigRequest` validates the submitted keys: `selected_module_id` is a nullable string (max 26), each bookmark `type` must be one of `rule`, `table`, `unit`, `mode` must be `draft` or `release`, and optional `label` / `sublabel` strings are preserved for display. `config.sop` is an optional array/object with optional `hidden_topics` array of strings; `config.terrain_chart` is an optional array/object with optional boolean `pto`/`dto` and optional `bookmarks` array of strings. `MembershipConfig::fromArray`/`toArray` normalize missing/invalid keys to safe defaults (`sop.hidden_topics: []`, `terrain_chart: { pto: false, dto: false, bookmarks: [] }`) and round-trip all keys.
- `selected_module_id` is a frontend display preference, not an entitlement: a subscriber is still entitled to read every module they are subscribed to. The selection only scopes which modules contribute to the composed reading view (core always first, plus the selected module; `null` means Core-only). The backend stores it and nulls it when that module's subscription is revoked.

## Current Business Rules

### System Creation

- Controller: `backend/app/Http/Controllers/SystemController.php`
- Any authenticated user can create a system.
- Creator gets an admin membership automatically.
- Every system auto-creates exactly one core module named `Core` with slug `core` and `sort_order = 0`.
- Creator is auto-subscribed to that auto-created core module as an editor through `ProvisionMembership`.

### Provisioning Membership

Action: `backend/app/Actions/ProvisionMembership.php`

- Owns membership and subscription setup shared by system creation, membership creation, module creation, and `import:game --user`. Each caller explicitly names the modules to subscribe the user to; subscription provisioning does not auto-subscribe core.
- `execute()` ensures the membership, promotes an existing membership to system admin when requested, and subscribes the user to the given modules with optional editor access.
- `executeForAllModules()` ensures membership and subscribes the user to every module in the system, including the core module, subscribing core before expansions.
- Existing memberships and subscriptions are preserved (`firstOrCreate`); admin promotion and new editor subscriptions apply when requested.

### Module Creation

- Controller: `backend/app/Http/Controllers/ModuleController.php`
- Only system admins can create modules.
- Creator provisioning uses `ProvisionMembership`, ensuring membership and subscribing the creator as an editor to the new module only; expansion creation does not create a core subscription.

### Granting A Module Subscription

Action: `backend/app/Actions/SubscribeToModule.php`

- A system administrator grants subscriptions to members. Subscriptions are durable entitlements, later grantable by payment integration; users cannot self-subscribe or remove their own subscriptions.
- Removing a membership atomically revokes all of that user's subscriptions in the system and deletes its membership-scoped configuration, including bookmarks.
- Core is always automatic: subscribing to any expansion (or creating a membership) auto-subscribes the user to the core module if one exists.
- Optional `$editor` grants editor access on newly created subscriptions. Uses `firstOrCreate`, so the action is effectively idempotent and preserves existing subscriptions.

### Unsubscribing From A Module

Action: `backend/app/Actions/UnsubscribeFromModule.php`

- Deletes the `Subscription` record only when an administrator or future payment integration revokes the entitlement.
- Core subscriptions are never individually revocable; they are removed only atomically with the membership.
- Prunes the membership's `selected_module_id` (sets it to `null`) when the removed module was the selected one, so a stored selection never points at a module the user no longer holds.

### Module Entitlement

There is no runtime module activation. "Entitled to read" is purely subscription (or admin/editor): a subscriber reads every module they are subscribed to. The stored `selected_module_id` preference does not change entitlement — it only scopes the frontend's composed reading view (core always first, plus the selected module). Which module is on screen is otherwise navigation state (URL/route).

### Rule Number Uniqueness

Sources: `backend/app/Http/Requests/Concerns/ValidatesRule.php`, `backend/app/Http/Controllers/RuleController.php`, `backend/app/Services/RuleNumberIntegrity.php`

- DB constraint: unique per module.
- Additional validation: unique across sibling modules in the same system only when `SystemConfig::hasGlobalRuleNumbers()` returns true. `global_rule_numbers` systems (e.g. ASL) require system-wide uniqueness; otherwise numbers are unique only within each module.
- Imports import inside one transaction and verify the actual final Rules state before commit; a duplicate rolls the whole transaction back without partial writes. Changed input between parse and insert therefore cannot bypass the guard.
- Imports, releases, and draft Rule create/update serialize through the System row lock. The import's first read is a locking read so MariaDB `REPEATABLE-READ` cannot validate a stale pre-lock snapshot.
- Releases validate the proposed draft Rule numbers against other Modules' latest released snapshots under the same System lock.
- Draft Rule create/update re-check cross-module duplicates under that lock.
- Comparisons use the Rule-number collation (`utf8mb4_unicode_ci` on MariaDB, `NOCASE` on the SQLite test connection), matching HTTP uniqueness behavior for case variants.

### Draft Content Writes

Action: `backend/app/Actions/DraftMutation.php`

- Owns create, update, and delete of Rules, Index entries, and Game data, including the transaction, before/after snapshots, classification, revision bump, and Draft change recording.
- Controllers authorize, validate, and delegate; they do not open transactions or coordinate snapshot helpers.
- Each content kind has one shared validation definition used by both Store and Update requests (`App\Http\Requests\Concerns\ValidatesRule`, `ValidatesIndexEntry`, `ValidatesGameDatum`); only update-only optionality (Game data) and the ignored entity differ.
- Controllers persist only the validated payload (`draftPayload()`, which excludes `classification`) and pass the validated classification separately; they never read raw request input or merge classification into content attributes.
- Failed writes roll back the content mutation and its Draft change records together.

### Deleting A Rule Or Index Entry

Endpoints: `DELETE /api/systems/{system}/modules/{module}/rules/{rule}` and `DELETE /api/systems/{system}/modules/{module}/index-entries/{indexEntry}` (optional body `{ mode?, classification? }`)

- Actions: `backend/app/Actions/DraftMutation.php` (`deleteRule`, `deleteIndexEntry`). `mode` is `re_parent` (default) or `recursive` (`App\Enums\TreeDeletionMode`).
- `re_parent` moves direct children's `parent_id` to the deleted node's parent; `recursive` deletes the whole subtree explicitly rather than relying on the database cascade.
- Records a Draft change and advances the module draft revision for every affected node, including re-parented children and every recursively deleted entry.

### Broken-Link Lint

- Service: `backend/app/Services/BrokenLinkLinter.php` (pure, deterministic, no DB access).
- Reports dangling references: bare `{{L:n}}`, qualified `{{L:slug:n}}`, ranges, and `index_entries.relations.rule_refs` that do not resolve. Index refs support an optional `slug:` prefix (e.g. `o:O.5.1`) and are parsed with the same helper as rule-content tokens. The reserved `core:` qualifier always resolves to the core module, regardless of its slug.
- Exposed via `GET /api/systems/{system}/lint` (authorized for system admin or any module editor) and the `php artisan lint:broken-links {system}` command.
- Not yet wired as a non-blocking warning into publish.
  
### Published Versions

Actions: `backend/app/Actions/PublishModuleVersion.php`, `backend/app/Actions/SnapshotModuleVersion.php`

- `PublishModuleVersion` runs the full draft-review workflow — it locks the System and module, aborts on a stale draft revision (`409`), validates release-note coverage, and checks global Rule-number conflicts against other Modules' latest releases — then creates one `module_versions` row inside a DB transaction.
- `App\Services\PendingSemanticGroups` computes pending semantic draft-change groups keyed by `entity_type:entity_id`; both `PublishModuleVersion` coverage validation and `GameImportVersionPublisher` release-note generation use it so import and UI releases group identically.
- `SnapshotModuleVersion` holds the shared snapshot logic: it copies draft rules, index entries, and game data into `RuleVersion` / `IndexEntryVersion` / `GameDatumVersion` (chunked inserts), stamping each snapshot row with the original draft id (`rule_id` / `index_entry_id` / `game_datum_id`) and remapping `parent_id` from draft ids to fresh snapshot ids. `PublishModuleVersion` delegates to it.
- There is no `ReleaseModuleVersion` action. `GameImportVersionPublisher` calls `PublishModuleVersion` with the module's current `draft_revision` and its pending semantic draft changes as release notes, so the imported draft state can be released in one step.

### Importing External Data

Command: `backend/app/Console/Commands/ImportGame.php` (thin argument/reporting adapter over `backend/app/Services/GameImporter.php`)

- Imports a system from a directory containing `index.json`. Manifest loading lives in `GameImportManifestLoader` (returning `App\Data\GameImportManifest` and `App\Data\GameImportModule`), module/content loops in `GameImportModuleProcessor`, core reconciliation in `GameImportCoreReconciler`, user provisioning in `GameImportUserProvisioner`, and version publishing in `GameImportVersionPublisher`. `GameImporter` owns the transaction, System lock, import order, and global-number verification.
- Can create or update the system and its modules. Renaming the declared core slug updates the system's existing core module in place unless another module already uses that slug.
- Imports rules per module. In a global-number System it validates the resulting Rules under the System row lock before committing: `--fresh` replacements supersede old numbers, non-fresh imports append to them, and any duplicate rolls back the whole import.
- Every module definition may declare its own `index` file; it is imported into that module (also when the module has no rules file), and `--fresh` clears only the affected module's index entries. The core module carries the shared index.
- Declared Index JSON that cannot be parsed fails the import transaction instead of becoming an empty replacement. A missing declared Index file warns and leaves any existing entries untouched.
- Every module definition may declare `vehicles`, `ordnance`, `sop`, `formations`, and `tables` files; the game-data file keys may also be nested under a module `data` object. They are imported into that module, so non-core modules can add data or supply their own SOP/tables/formation rosters. Other module data kinds are not handled yet. SOP source data must follow the standard SOP schema used by the frontend viewer. The SOP source JSON `title` becomes the imported `game_data.name`; when the title is absent or empty the name falls back to `Sequence of Play`. The imported record keeps the known `id` `asop` and slug `sop-asop`. `formations` imports a list of roster records through the generic `formation` Game data path: each record needs `id`/`name` and becomes slug `formation-<id>`; each roster contains ordered `sides` with `id`, `name`, `formations` and `independents`. Each formation carries `id`, `name`, counter-bar `color` (`#rrggbb`), fixed `intrinsicArtillery` (non-negative integer), and `units`; each unit and independent carries `id`, `name`, `steps`, `hasAv`, `supportOnly`, `static`, and — for AV units only — `supportType` (`red` | `limited` | `standOff`; non-AV units omit it). HQs, Combat Trains, printed combat values, and Breakthrough flags are not part of the runtime roster. The backend stores the roster opaquely; the frontend owns roster validation.
- Table source YAML lives in tracked `backend/resources/tables/asl/*.yaml` (`ambush.yaml`, `ift.yaml`, and `to-hit.yaml`, all verified against the authoritative PDFs; IFT includes the grid matrix, notes, and separate IFT FP Modifiers / IFT DRM modifier lists; `to-hit.yaml` is a plain reference Table document with C3/C4 grids, C5/C6 modifier lists, legend notes/styles, and multi-part C3 cells, with no contexts or picker metadata; the compiler still supports optional contexts/picker metadata). `App\Services\TableSourceCompiler` + `php artisan tables:compile [source] [--output=data/asl/asl_tables.json]` check only the YAML source envelope (mapping, allowed top-level keys, required `slug`/`name`/`title`/`blocks`, kebab-case slug, non-empty name) and compile source files/directories into canonical table JSON rows (`{ slug, name, content }` sorted by slug, stable key order, pretty-printed with trailing newline) at the ignored import artifact `backend/data/asl/asl_tables.json`; `backend/data/asl/index.json` points its `tables` key there. The generated JSON is not hand-edited.
- `ModuleDataImporter::importTables()` requires each table row's `content` to be an array before inserting and throws `DomainException` (`Invalid table "<slug>": content must be an array.`) otherwise, so `import:game` rolls back the transaction instead of storing an invalid row. It trusts the nested table JSON and rule-token syntax while the generic table schema is unsettled; server-side table-content validation is removed until that schema is fixed. Table JSON may contain multiple modules' tables.
- BCS raw counter archive and roster compilation: authoring data lives locally and gitignored under `backend/data/bcs/Counters/<game>_counters.json` with a per-game roster manifest `backend/data/bcs/Counters/<game>_roster_manifest.json` (manifest `id`/`name`, `counterArchive` resolved relative to the manifest directory, and sides with formations `id`/`name`/`color`). The raw archive is authoring-only — not imported by Laravel, not read by the frontend, and has no runtime parser. It covers `unit`, `hq`, and `combat-trains` counters (no markers) with `id`/`kind`/`sheetId`/`sideId`/`formationId`/`name` and front/back side objects holding printed combat values, raw `av.type` (including `light`), and per-side `breakthrough`; only the compiled lean roster (`backend/data/bcs/<game>_formations.json`, e.g. Arracourt via the BCS `index.json` `formations` key) is imported as `formation` Game data. `App\Services\FormationRosterCompiler` + `php artisan formations:compile [manifest] [--output=data/bcs/arracourt_formations.json]` (run through the workspace container) reads the manifest + archive (paths relative to the backend root unless absolute), writes canonical pretty-printed JSON with trailing newline as a list of roster records preserving manifest order for sides/formations and archive order for units/independents, and prints a `Compiled <name> (<n> units, <m> formations) to <outputPath>.` summary. Defaults are manifest `data/bcs/Counters/arracourt_roster_manifest.json` and output `data/bcs/arracourt_formations.json`. The compiler joins counters by `formationId`, builds formation `units` from `kind: "unit"` counters and side `independents` from `formationId: null` unit counters, excludes HQ/Combat Trains from tracked units, and derives `steps` from front (validating matching back steps when present), `hasAv` if either side has AV, `supportOnly` when a Support-labelled side exists with no regular face, `static` if either side is static, `supportType` from the Support-labelled side AV else front else back (normalizing raw `light` to `limited`; required and validated for AV units), and formation `intrinsicArtillery` from the formation HQ front (missing value = 0). It fails loudly with a `DomainException`/non-zero exit on missing, unparseable, or invalid manifest/archive data (including `rosterId` mismatch, duplicate source/counter/side/formation/HQ IDs, unknown/mismatched side/formation references, missing formation HQ, missing required envelope/counter fields, invalid colour/steps/AV values or unknown AV types, Support-labelled sides without AV, malformed unit flags, and front/back step mismatch); raw-only side fields beyond the compilation-relevant ones are preserved in the archive but not read or validated by the compiler. The full extraction workflow and counter conventions live in `docs/reference/bcs-counter-extraction.md`; compiler tests use tracked fixtures under `backend/tests/Fixtures/formations/`, not the gitignored data.
- Can optionally grant an existing user system-admin status and editor subscriptions to all modules through `ProvisionMembership::executeForAllModules()`.
- `GameImportVersionPublisher` handles `--create-version[=VALUE]`: it releases every module in the system after import by calling `PublishModuleVersion` (with `released_at`, `released_by` = the `--user`, and `version_string` = VALUE, or `"0.1"` when the option is passed without a value), carrying one release note per pending semantic group from `PendingSemanticGroups` into the release. Requires a valid `--user`; warns and skips version creation otherwise.
- `JsonFileReader` tolerates line comments, block comments, and trailing commas left behind by commented-out lines, while leaving comment markers inside JSON strings untouched.

## Auth And Authorization

### Auth Shape

- Routes live in `backend/routes/auth.php`.
- Login, register, logout, forgot-password, reset-password use standard Laravel session auth.
- Verification routes use `auth:sanctum` plus signed and throttled middleware.
- The main API group in `backend/routes/web.php` uses `auth` middleware.
- Unauthenticated routes are the public media endpoint `GET /api/images/{system}/{module}/{category}/{filename}` plus the guest auth routes (login/register/forgot/reset). Verification routes use `auth:sanctum` with signed/throttled middleware; the main API group uses `auth`.

### Authorization Summary

`super_admin` bypasses all checks globally. Do not duplicate that logic inside policies.

| Resource | View | Mutate |
|---|---|---|
| System | any system member | create: any authenticated user; update/delete: system admin |
| Module | any system member | create/delete: system admin; update: system admin or module editor |
| Rule | system admin, or a subscriber who is an Editor in that System | module editor or system admin |
| IndexEntry | system admin, or a subscriber who is an Editor in that System | module editor or system admin |
| GameDatum | system admin, or a subscriber who is an Editor in that System | module editor or system admin |
| ToolState | own state when system admin or module subscriber | own state save when system admin or module subscriber |
| Membership | list: system admin | create/update: system admin; delete: system admin or the member themselves |
| Subscription | list module subscriptions: system admin or module editor | create/update/delete: system admin; future payment integration may grant or revoke entitlements |
| ModuleVersion | list: any authenticated user; released content: module subscriber or system admin (version must be released) | publish/amend: system admin or module editor |
| Proofread | list: system admin or proofreader | create: system admin or proofreader (who can view the target entity's module); delete: the owner, who must also be a proofreader/admin and able to view the entity's module |

Important policy files:

- `backend/app/Policies/SystemPolicy.php`
- `backend/app/Policies/ModulePolicy.php`
- `backend/app/Policies/RulePolicy.php`
- `backend/app/Policies/IndexEntryPolicy.php`
- `backend/app/Policies/GameDatumPolicy.php`
- `backend/app/Policies/MembershipPolicy.php`
- `backend/app/Policies/SubscriptionPolicy.php`
- `backend/app/Policies/ModuleVersionPolicy.php`
- `backend/app/Policies/ProofreadPolicy.php`
- `backend/app/Policies/ToolStatePolicy.php`

Shared content-authorization decisions for Draft reads and content edits (Rules, Index entries, Game data, and Draft changes) live in `backend/app/Services/ContentAuthorization.php`. The content policies are thin adapters to that module, and `ModulePolicy::viewDraft()` delegates to it. The current-user permission map exposed to the frontend is computed by `backend/app/Services/PermissionMap.php`; `PermissionMap::module()` projects those shared content decisions plus the `ModulePolicy` and `ProofreadPolicy` outcomes, while super_admins get all module permissions. Proofreading behavior is unchanged, and backend policies remain the authoritative enforcement.

## API Shape

Route file: `backend/routes/web.php`

All application routes live under `/api`. Nested resources use `Route::scopeBindings()`.

### Me Endpoints

- `GET /api/me`
- `PATCH /api/me`
- `GET /api/me/memberships`
- `GET /api/me/subscriptions`
- `PATCH /api/me/memberships/{system}`

### System And Module Endpoints

- `apiResource('systems', ...)`
- `apiResource('systems.memberships', ...)` except `show`
- `apiResource('systems.modules', ...)`
- `GET /api/systems/{system}/manifest`
- `GET /api/systems/{system}/lint`

### Content Endpoints

- `apiResource('systems.modules.rules', ...)`
- `apiResource('systems.modules.index-entries', ...)`
- `apiResource('systems.modules.game-data', ...)`
- `apiResource('systems.modules.subscriptions', ...)` except `show`
- `GET /api/systems/{system}/modules/{module}/formation-manager-state`
- `PUT /api/systems/{system}/modules/{module}/formation-manager-state`

### Version Endpoints

- `GET /api/systems/{system}/modules/{module}/versions`
- `POST /api/systems/{system}/modules/{module}/versions`
- `PATCH /api/systems/{system}/modules/{module}/versions/{version}/amend`
- `GET /api/systems/{system}/modules/{module}/versions/{version}/rules`
- `GET /api/systems/{system}/modules/{module}/versions/{version}/index`
- `GET /api/systems/{system}/modules/{module}/versions/{version}/game-data`
- `GET /api/systems/{system}/modules/{module}/draft-changes`
- `PATCH /api/systems/{system}/modules/{module}/draft-changes/{draftChange}`

### Proofread Endpoints

- `GET /api/systems/{system}/proofreads` — returns `{ threshold, proofreads }`, the system's proofread status map (authorized for system admin or proofreader).
- `POST /api/systems/{system}/proofreads` — body `{ entity_type, entity_id }`; records the current user's proofread of an entity (idempotent). Returns the updated status map with `201`.
- `DELETE /api/systems/{system}/proofreads/{entity_type}/{entity_id}` — removes the current user's own proofread of an entity (`204`). `entity_type`/`entity_id` are carried in the route, not the body.

### Media Endpoints

- `GET /api/images/{system}/{module}/{category}/{filename}` — public, unauthenticated endpoint implemented by `App\Http\Controllers\MediaController` (registered outside the `auth` route group). `system` and `module` must match `[A-Za-z0-9_-]+`; `category` must be `rules`, `units`, or `tables`; `filename` must match `^[\w.\-]+\.png$` case-insensitively. Invalid path segments or a missing file return `404`. Serves the local disk path `images/{system}/{module}/{category}/{filename}` under `backend/storage/app/private/` with `Content-Type: image/png` and public immutable cache headers (`Cache-Control: public, max-age=31536000, immutable`).
- Rule `{{I:key}}` images and unit counter images derive URLs from the owning content's System and Module slugs (frontend `mediaImageUrl()` in `frontend/src/lib/renderContent.ts`) rather than any hardcoded system path.

## Local Media Images And Extraction

- Extracted PNGs, extraction scripts, manifests, and logs are local-only and untracked: `/backend/data` is gitignored in the root `.gitignore`, and `backend/storage/app/private/.gitignore` ignores `images/`. Nothing extracted is committed; deployment is a manual copy of the local `backend/storage/app/private/images/{system}/{module}/{category}/` tree to the server's storage so System/Module slugs and categories match.
- ASL Rule images: `backend/data/asl/extract_rule_images.py` (source `backend/data/asl/PDF/eASLRB.pdf`) writes 300 dpi RGBA tightly cropped rule illustrations to `backend/storage/app/private/images/asl/{core,k,w}/rules/`. Local manifests/logs: `backend/data/asl/rule_images_manifest[_<tag>].json|.jsonl`, `rule_images_warnings[_<tag>].log`, `rule_images_errors[_<tag>].log`, `rule_images_checkpoint.txt`, and `.rule_cache/`. Token-referenced images use the exact `{{I:key}}` key as filename; unreferenced illustrations use rule-number-based names with `_n` suffixes, or page-based provisional names (logged).
- Color-managed ASL rendering requirement: ASL rasterization uses Poppler `pdftocairo` with lcms2 ICC via shared `backend/data/asl/pdf_render.py`, not the lcms-less Debian `mutool` build (its DeviceCMYK → RGB conversion produces naive primaries instead of the printed palette). `mutool` remains the trace-geometry source for ASL rule extraction (`mutool draw -F trace`, `mutool show`, outline parsing), with `pdftotext` for text boxes. Both ASL Rule and unit counter extraction use `pdf_render.py`; BCS uses `pdftocairo`, while ZOC-Bond Rules/Tables use `mutool`/`pdfimages` (the ASL ICC requirement does not currently apply to those pipelines).
- ASL unit counters: `backend/data/asl/extract_unit_counters.py` writes fronts to `backend/storage/app/private/images/asl/core/units/{slug}.png` and backs to `{slug}_back.png`; local files are `backend/data/asl/unit_counters_manifest.json`, `unit_counters_warnings.log`, `unit_counters_errors.log`, and `slug_collisions.log`. Counters are rendered color-managed at 375 dpi (some Chapter H thumbnails are printed scaled) and normalized/resampled to canonical 300 dpi sizes: 5/8" → 188px artwork and 1/2" → 150px artwork, plus 4px transparent padding and a uniform overlaid 2px black border. Counter artwork is composited over white so transparent/undrawn counter faces (common on white backs) become opaque white, while printed colored fills are preserved and only the outer 4px padding stays transparent. `counter_image` stores the front filename only (`{slug}.png`, nullable); back-side `{slug}_back.png` is a local asset not stored in normalized or Game data. Local authoring conversion is `backend/data/asl/normalize_asl_units.py`.
- BCS Rule images: `backend/data/bcs/extract_rule_images.py` reads the Rules PDFs in `backend/data/bcs/PDF/` and writes 300 dpi RGBA crops to `backend/storage/app/private/images/bcs/{module}/rules/` for modules `bcs`, `arracourt`, `danger-forward`, `inflection-point`, `inflection-point-chir`, `inflection-point-kalach`, `last-blitzkrieg`, and `panzers-last-stand`. Local manifest/logs: `backend/data/bcs/bcs_rule_images_manifest.json`/`.jsonl`, `bcs_rule_images_warnings.log`, `bcs_rule_images_errors.log`. Cover art, publisher logos, and non-Rules PDFs (Tables/Loss Charts/Axis/Soviet Books/Playbooks) are excluded.
- ZOC-Bond images: `backend/data/zoc-bond/extract_zbs_images.py` (Rules) and `extract_zbs_tables.py` (Tables, importing shared `zbs_trace_util.py`) read PDFs in `backend/data/zoc-bond/PDF/` and write 300 dpi RGBA crops to `backend/storage/app/private/images/zbs/{module}/rules/` and `/tables/` for modules `holland-44`, `normandy-44`, `north_africa_41`, and provisional `ardennes-44`. Local manifests/logs: `backend/data/zoc-bond/rules_manifest.json`, `rules_extraction.log`, `rules_warnings.log`, `rules_errors.log`; `tables_manifest.json`, `tables_extraction.log`, `tables_warnings.log`, `tables_errors.log`; `extraction_checkpoint.log`; and `.cache/`. Normandy Tables has no extractable discrete images and is logged as such.

### Re-extraction

Run from the repo root with the local PDFs present under each `backend/data/<system>/PDF/`, Python (`PIL`, `numpy`, `scipy`, `lxml`), Poppler utilities (`pdftocairo`, `pdftotext`, `pdfimages`), and `mutool`. All scripts clear/replace their own output PNGs before rendering and verify output/manifest 1:1, exiting non-zero on errors; scripts, inputs, manifests, logs, and images remain gitignored. Copy the `backend/storage/app/private/images/` tree manually to deploy.

- ASL Rule images (two batches then merge; use `--dry-run` first if desired):
  - `python3 backend/data/asl/extract_rule_images.py --dry-run --chapters A`
  - `python3 backend/data/asl/extract_rule_images.py --chapters A,B,C --manifest-tag ABC`
  - `python3 backend/data/asl/extract_rule_images.py --chapters D,E,G,H,J,K,F,W --manifest-tag DEGHJKFW`
  - `python3 backend/data/asl/extract_rule_images.py --merge --tags ABC,DEGHJKFW`
  The merged manifest/logs without a tag are the final `rule_images_manifest.json|.jsonl` and `rule_images_warnings.log` / `rule_images_errors.log`; the merge validates active token coverage and output/manifest consistency.
- ASL unit counters: `python3 backend/data/asl/normalize_asl_units.py` (if regenerating normalized records from the pre-normalization backups; assigns nationality-prefixed slugs/collisions and preserves existing `counter_image`) then `python3 backend/data/asl/extract_unit_counters.py`. The extractor also relies on the local ticket-03 detection checkpoints (`backend/data/asl/ticket03_work/headings7.json` and `comps2.json`); it re-renders fronts and backs, updates `counter_image` in `asl_vehicles.json`/`asl_ordnance.json`, and writes `unit_counters_manifest.json`/logs. Re-import when normalized content must reach the database: `docker exec olgur-workspace-1 php artisan import:game data/asl --fresh --no-interaction`.
- BCS: `python3 backend/data/bcs/extract_rule_images.py` processes all eight Rules PDFs and writes/validates `bcs_rule_images_manifest.json|.jsonl` plus warning/error logs.
- ZOC-Bond: `python3 backend/data/zoc-bond/extract_zbs_images.py` (Rules; writes/validates `rules_manifest.json` and rules logs) then `python3 backend/data/zoc-bond/extract_zbs_tables.py` (Tables; writes/validates `tables_manifest.json` and tables logs). Run Rules and Tables separately; Tables does not modify Rules outputs.
- Post-run checks: inspect `*_errors.log` (should be empty/no errors) and `*_warnings.log`; confirm every output directory matches its manifest (scripts enforce this); spot-check ASL palette against `backend/data/asl/colors/C.6.1.7_screenshot.png` (e.g. `C.6.1.7.png`) and unit-counter interior alpha (only the 4px outer padding should be transparent; counters/backs opaque white or printed color). `git status` must remain clean of extracted assets/scripts/manifests/logs.

## Architectural Conventions

- Controllers are intentionally thin.
- Business rules live in actions, form requests, and policies.
- API serialization lives in `backend/app/Http/Resources`.
- All domain models are `final` and use `HasUlids`.
- `SystemConfig` is the typed source of truth for `systems.config`.
- Tree structures exist in both draft and versioned forms for rules and index entries.
- There are no custom app jobs, events, or listeners defining core domain behavior right now.

## Current Non-Obvious Truths

- `SystemManifestController` returns the latest released snapshot metadata and cached versioned API URLs for rules, index entries, and game data.
- The reader is entirely Draft or entirely Released by mode. Draft reads Draft records for modules granted `content.view_draft`; Release reads the latest snapshots. Publishing, draft history, public release notes, and constrained latest-snapshot back-edits follow the versioning workflow above.
- There is no version-detail route (`GET .../versions/{version}`). Usable versioned content reads are the dedicated rules, index, and game-data endpoints.
- `content.view_draft` is a read projection: an Editor in a System may read Draft content for every Module they subscribe to there, including Core, but `content.edit`, `module.update`, `version.publish`, and `version.amend_latest` remain scoped to Modules they edit. Ordinary subscribers and proofreaders get no Draft projection. System admins retain all module permissions without a subscription. A module without a released snapshot is unavailable in Release mode. The API returns computed current-user permissions per module for frontend action gating; backend policies enforce the same Draft-read rule authoritatively through `ModulePolicy::viewDraft()`.

## Read These Files First

- Systems and config: `backend/app/Models/System.php`, `backend/app/Data/SystemConfig.php`, `backend/app/Http/Requests/Concerns/ValidatesSystemConfig.php`, `backend/app/Http/Requests/StoreSystemRequest.php`, `backend/app/Http/Requests/UpdateSystemRequest.php`, `backend/app/Data/ModuleConfig.php`, `backend/app/Http/Requests/Concerns/ValidatesModuleConfig.php`
- Modules and subscriptions: `backend/app/Models/Module.php`, `backend/app/Actions/ProvisionMembership.php`, `backend/app/Actions/SubscribeToModule.php`, `backend/app/Actions/UnsubscribeFromModule.php`, `backend/app/Http/Controllers/ModuleController.php`
- Rules and numbering: `backend/app/Models/Rule.php`, `backend/app/Http/Requests/StoreRuleRequest.php`, `backend/app/Http/Controllers/RuleController.php`, `backend/app/Actions/DraftMutation.php`, `backend/app/Services/RuleReferenceParser.php`
- Index and game data: `backend/app/Models/IndexEntry.php`, `backend/app/Models/GameDatum.php`, `backend/app/Http/Controllers/IndexEntryController.php`, `backend/app/Http/Controllers/GameDatumController.php`
- Broken-link lint: `backend/app/Services/BrokenLinkLinter.php`, `backend/app/Actions/ScanBrokenLinks.php`, `backend/app/Http/Controllers/SystemLintController.php`, `backend/app/Console/Commands/LintBrokenLinks.php`
- Versions and export: `backend/app/Actions/PublishModuleVersion.php`, `backend/app/Actions/SnapshotModuleVersion.php`, `backend/app/Actions/ApplyModuleVersionBackEdit.php`, `backend/app/Services/PendingSemanticGroups.php`, `backend/app/Services/ModuleVersionContent.php`, `backend/app/Http/Controllers/ModuleVersionController.php`, `backend/app/Http/Controllers/ModuleVersionContentController.php`, `backend/app/Http/Controllers/SystemManifestController.php`
- Auth and current user: `backend/routes/auth.php`, `backend/app/Http/Controllers/MeController.php`, `backend/app/Providers/AppServiceProvider.php`
- Media images: `backend/app/Http/Controllers/MediaController.php`, `backend/tests/Feature/MediaControllerTest.php`, `frontend/src/lib/renderContent.ts` (`mediaImageUrl`)
- Proofreads: `backend/app/Models/Proofread.php`, `backend/app/Http/Controllers/ProofreadController.php`, `backend/app/Http/Requests/StoreProofreadRequest.php`, `backend/app/Http/Requests/DeleteProofreadRequest.php`, `backend/app/Policies/ProofreadPolicy.php`
- Tool states: `backend/app/Models/ToolState.php`, `backend/database/migrations/2026_12_25_185533_create_tool_states_table.php`, `backend/app/Http/Controllers/FormationManagerStateController.php`, `backend/app/Http/Requests/UpdateFormationManagerStateRequest.php`, `backend/app/Http/Resources/ToolStateResource.php`, `backend/app/Policies/ToolStatePolicy.php`
- Import pipeline: `backend/app/Console/Commands/ImportGame.php` (thin adapter), `backend/app/Services/GameImporter.php`, `backend/app/Services/GameImportManifestLoader.php`, `backend/app/Services/GameImportModuleProcessor.php`, `backend/app/Services/GameImportCoreReconciler.php`, `backend/app/Services/GameImportUserProvisioner.php`, `backend/app/Services/GameImportVersionPublisher.php`, `backend/app/Services/JsonFileReader.php`, `backend/app/Services/ImportReporter.php`, `backend/app/Services/ConsoleImportReporter.php`, `backend/app/Services/ModuleDataImporter.php`
- Generic tables: `backend/resources/tables/asl/ambush.yaml`, `backend/resources/tables/asl/ift.yaml`, `backend/resources/tables/asl/to-hit.yaml`, `backend/app/Console/Commands/CompileTables.php`, `backend/app/Services/TableSourceCompiler.php`
- BCS counter extraction and Formation roster compiler: `docs/reference/bcs-counter-extraction.md`, `backend/app/Console/Commands/CompileFormations.php`, `backend/app/Services/FormationRosterCompiler.php`, `backend/tests/Feature/FormationRosterCompilerTest.php`, `backend/tests/Fixtures/formations/`
