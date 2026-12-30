# Olgur Backend / API Reference

This file is the read-first map for `backend/`. It is meant to save an LLM from scanning the whole Laravel app before it can reason about the current domain model, access rules, and API shape.

## Snapshot
- Olgur is a Laravel 13 JSON API for managing tabletop and wargame reference content.
- Top-level structure: `system -> modules -> Rules / Index entries / Game data / published versions`.
- Naming: prose uses the glossary terms **Index entry**, **Game data**, and **Manifest**. Existing technical keys are documented encodings and are not renamed: `IndexEntry` / `index_entries` / wire kind `index_entry` with content kind and released route/manifest/cache key `index` versus Draft collection route `index-entries`; `GameDatum` / `game_data` / wire kind `game_datum` with route and manifest/cache key `game-data` and frontend `gameData`; and the per-system Manifest response (`GET /api/systems/{system}/manifest`). Importer inputs are called an **import manifest** (`index.json`, `GameImportManifest`), never an unqualified Manifest; local compiler inputs such as a formation roster manifest are qualified explicitly.
- Registration is disabled during the private launch. A small, manually provisioned group is onboarded by administrators, who grant memberships and subscriptions. When `PAYMENTS_STUBBED` (`StubbedPayments::enabled()`) is on, authenticated users can also self-join a System, self-subscribe to a Module, and self-unsubscribe, but can never grant themselves `admin` or `editor`. Invitation-based onboarding is a future capability; public registration can be re-enabled when the system launches publicly.
- Administrators provision user accounts manually. Users establish their own password through the existing password-reset flow; passwords are not distributed by email.
- The Vue frontend uses cookie/session auth against this API.
- All first-class domain models use ULID primary keys and are returned through API resources under a top-level `data` key.

## Core Entities

### User

- Model: `backend/app/Models/User.php`
- Authenticated via Laravel session auth with Sanctum CSRF protection.
- `super_admin` is a global authorization bypass via `Gate::before()` in `backend/app/Providers/AppServiceProvider.php`. It is not mass-assignable through `fill()`/`update()`; set it explicitly with `forceFill()` or direct attribute assignment (as `UserFactory::superAdmin()` does).
- Has many `memberships` and `subscriptions`.

### System

- Model: `backend/app/Models/System.php`
- Top-level game/ruleset container. Contains only modules.
- Fields: `slug`, `name`, `description`, `config`.
- `slug` is a globally unique, creation-only identity: `StoreSystemRequest` requires a unique `alpha_dash` slug (max 255), the `systems` table enforces a unique `slug`, and `UpdateSystemRequest` accepts no `slug` validation and any submitted `slug` is ignored without changing the stored value. Renames are impossible through the update API so media URLs, qualified Rule links, bookmarks, and offline cache keys stay valid.
- `config` is cast to `App\Data\SystemConfig`, not a raw array.
- Has many `modules` ordered by `sort_order` and many `memberships`.
- Helper methods: `isMember(User)`, `isAdmin(User)`, `isPubliclyAvailable()`.
- A System is publicly available iff its core Module has at least one released `ModuleVersion`; `scopePubliclyAvailable()` and `isPubliclyAvailable()` express that single rule, used by discovery, presentation, and public media.

### Module

- Model: `backend/app/Models/Module.php`
- Child container inside a System. Contains all Module content: Rules, Index entries, and Game data (`rules`, `indexEntries`, `gameData` relations).
- Fields: `slug`, `name`, `description`, `config`, `is_core`, `sort_order`.
- `slug` is creation-only through the API and unique per System: `StoreModuleRequest` requires a unique `alpha_dash` slug per System (max 255) and the `modules` table enforces unique `(system_id, slug)`, while `UpdateModuleRequest` accepts no `slug` validation and any submitted `slug` is ignored without changing the stored value. Only the offline import path (`GameImportCoreReconciler` from the import manifest) may update the existing core module's slug; no update API path can change any module slug.
- Has many `subscriptions`, `rules`, `indexEntries`, `gameData`, and `versions`.
- Helper methods: `isSubscriber(User)`, `isEditor(User)`.
- API-created systems auto-create exactly one core module (`is_core`). It cannot be deleted and `is_core` cannot be changed through `UpdateModuleRequest`; the importer can set/update `is_core` from its import manifest. The base `modules` table enforces at most one core module per system via the generated `core_flag` column and unique `(system_id, core_flag)` index.
- Game data lookup: `gameDatumOfType(GameDataType $type): ?GameDatum` returns the Module's row for that type. `GameDataType::singletonMessage()` is the single metadata source for singleton kinds (`sop`, `formation`); each Module holds at most one of each, enforced under the Module-locked Draft mutation seam (`DraftMutation` via `GameDatumAdapter::assertDraftWriteAllowed()`), not by a database constraint.

### Membership

- Model: `backend/app/Models/Membership.php`
- Join table between `users` and `systems`.
- Fields: `admin`, `proofreader`, `config`.
- `admin` means system-level admin rights including membership management. Can create, modify and delete modules and their contents. Any system admin can grant or revoke `admin` and/or `proofreader` on a membership through `PATCH /api/systems/{system}/memberships/{membership}`; the request accepts either or both boolean flags (with at least one present) and the admin membership resource exposes both. Each update writes only the submitted flags: admin/editor role changes never auto-set or auto-clear the stored `proofreader` flag. There is no invite API; memberships are created directly.
- Two membership projections are returned to the API. `AdminMembershipResource` is used by the system admin membership endpoints (`GET`/`POST` `/api/systems/{system}/memberships` and `PATCH` `/api/systems/{system}/memberships/{membership}`): it returns `id`, `system_id`, `user_id`, `user_name`, `user_email`, `admin`, `proofreader`, `created_at`, and `updated_at`, and never includes personal `config`. `MembershipResource` (with `config`) is used by the self endpoints `GET /api/me/memberships` and `PATCH /api/me/memberships/{system}` so the owner keeps their personal memberships config.
- `proofreader` is the per-System `proofreader` flag grantable and revocable by a System admin through the membership API (and member manager) for non-admin members, including **Editor**s, so an Editor can also proofread other subscribed Modules without editing them; its holder is a **Proofreader** (see `GLOSSARY.md`), not a separate account role. Proofreading a target Module requires System membership, a Released snapshot on that Module, the ability to view that Module (a Subscription to it, or System admin), and qualifying as a System admin, an **Editor** of that Module's Subscription, or a holder of the `proofreader` flag. System admins are automatic proofreaders without needing the stored flag and appear as automatic proofreaders in member management instead of an editable proofreader toggle. An Editor of another Module does not qualify on a subscribed target without the flag; explicit grants survive Editor demotion, while a `proofreader`-flagged member without a Subscription still cannot access the Module. The flag grants no Module access, content edit, or Draft content access. Every proofread action is review-only (see `content.proofread`).
- System administrators are co-owners: they may manage the system, its access, and its content. There is no separate non-delegable owner role; `super_admin` is the operational recovery authority.
- `config` stores per-user, per-system runtime state such as bookmarks, reading preferences, number-row quickslot bindings, and the currently-played module selection (`selected_module_id`).
- Membership creation (`POST /api/systems/{system}/memberships`) takes optional `user_id` and, only with `user_id`, optional `admin`; it rejects `config` with `422` and persists the default empty config (`ProvisionMembership` writes `config => []`), subscribing the new member to the Core module via `ProvisionMembership`. A System admin creates a membership for another user with `admin` as submitted; a self-targeted create (omitted or own `user_id`) strips `admin` to `false`, and for non-admins is authorized only when `StubbedPayments::enabled()`. A repeated self-join returns the existing membership when stubbed payments are enabled; any other duplicate returns `409`. Personal config changes use the merge contract `PATCH /api/me/memberships/{system}` (create-then-PATCH). A member can delete their own membership (no stubbed-payments gate), and System admins can delete any membership in their System; deletion atomically removes the user's subscriptions in that System. Membership role edits never rewrite the stored `proofreader` flag, and subscription editor role edits never rewrite membership flags; explicit `proofreader` grants therefore remain after Editor demotion or promotion.
- Membership grants access to a system and lets members browse its module metadata. Subscriptions control module content access; system admins also have access to all module content.

### Subscription

- Model: `backend/app/Models/Subscription.php`
- Join table between `users` and `modules`.
- Field: `editor`.
- `editor` means create, modify and delete access for module content, plus update access to module metadata. Only a system admin can delete a module.
- A membership alone does not grant module content access; the user must also hold a subscription for that module unless they are a system admin.
- Core subscription is automatic on membership creation (`MembershipController::store` passes Core to `ProvisionMembership`) and when subscribing to any expansion (`SubscribeToModule`); `ProvisionMembership` itself subscribes only the modules its caller names. Core subscriptions are never individually revocable; they are removed only atomically with the membership. The core subscription's `editor` flag is the "core editor" marker.
- `POST /api/systems/{system}/modules/{module}/subscriptions` takes optional `user_id` and, only with a supplied `user_id`, optional boolean `editor`. The target must be a System member (`422` otherwise). A System admin subscribing another member persists `editor` atomically on the newly created requested-module subscription; self-service/self-targeted requests always strip `editor` to `false`, and non-admin self-subscribe is authorized only when `StubbedPayments::enabled()`. A repeated self-subscribe returns the existing subscription when stubbed payments are enabled; any other duplicate returns `409`. The auto-subscribed Core subscription stays non-editor, existing subscriptions are preserved (`firstOrCreate` idempotence), and later toggles use `PATCH /api/systems/{system}/modules/{module}/subscriptions/{subscription}` with a required boolean `editor` (System admins only).

### Rule

- Model: `backend/app/Models/Rule.php`
- Hierarchical rule tree inside a module.
- Fields: `number`, `title`, `content`, `sort_order`, `parent_id`. `title` and `content` are Markdown source; `content` uses canonical Markdown newlines (`\n`) and underscore emphasis (`_…_`/`__…__`). The backend stores content as supplied; the frontend normalizes `\r\n`/`\r` to `\n` on write, and the backend does not rewrite content.
- Create and update payloads are full-replace: `parent_id` must be present (explicitly `null` for a root Rule) and `number`, `title`, `content`, and `sort_order` are required. Omitted fields return `422` and are never merged from stored state.
- Shared create/update validation (`App\Http\Requests\Concerns\ValidatesRule`) bounds DB-aligned columns: `number` and `title` max 255 characters, `content` max 65535 characters.
- Shared create/update validation also rejects a range in `content` whose endpoints resolve in the same Module in inverted document order, attaching a clear `422` error to `content` (for example `Rule range "1.4-1.2" is reversed: 1.4 comes after 1.2 in document order.`). `App\Services\RuleReferenceValidator` uses `App\Services\RuleOrderIndex` to build the shared PHP contract resolver from the system's Modules and Rules, applying the submitted Rule number, parent, and sort order prospectively for create/update; global-number and module-local resolution both follow the shared contract. Unresolved endpoints, cross-Module ranges, orphan endpoints, labels, trimmed/case-equivalent references, and forward/equal ranges remain saveable and are left to lint. Failed validation writes nothing.
- Parent and child rules stay inside the same module; shared create/update validation (`App\Http\Requests\Concerns\ValidatesRule` via `App\Services\TreeGuard`) keys the check by `ContentEntityType::Rule` (no raw table strings), resolves the model from the descriptor scoped to the module, and rejects a parent that belongs to another module, is the rule itself, or is one of its descendants with the ordinary `422` `parent_id` validation error. The same invariant is rechecked under the Module lock by `RuleAdapter::assertDraftWriteAllowed()` inside `DraftMutation` before create/update, so stale request validation cannot commit a cycle.
- DB uniqueness is module-local; cross-module uniqueness is enforced in request validation when required.

### IndexEntry

- Model: `backend/app/Models/IndexEntry.php` (`index_entries` table).
- Hierarchical **Index entry** tree (glossary) inside a Module. The model, table, wire kind `index_entry`, and technical `index` content kind / released route-manifest-cache key (`/versions/{version}/index`, `content.index`, `versions.index`) are existing encodings; the Draft collection route is `/index-entries` (`apiResource('systems.modules.index-entries', ...)`). Prose and new identifiers use **Index entry**, not "index" alone.
- Fields: `term`, `definition`, `notes`, `relations`, `parent_id`. There is no `sort_order`; module listings and child relationships are ordered by `term`.
- Create and update payloads are full-replace: `parent_id` must be present (explicitly `null` for a root entry) and `term`, `definition`, `notes`, `relations.rule_refs`, and `relations.see_also` are required. Omitted fields return `422` and are never merged from stored state; the term collision check uses the submitted `parent_id` with no fallback to the stored parent.
- Terms are unique per `(module_id, parent_id, term)`, including root entries (`parent_id = null`); the same term is allowed under different parents. Shared create/update validation (`App\Http\Requests\Concerns\ValidatesIndexEntry`) enforces this.
- Shared create/update validation also bounds DB-aligned columns: `term` max 255 characters, `definition` and `notes` max 65535 characters; `relations.rule_refs` and `relations.see_also` accept at most 500 items, each string max 255 characters.
- Shared create/update validation also rejects a reversed same-Module range in any `relations.rule_refs` entry through `App\Services\RuleReferenceValidator`, attaching the error to the offending `relations.rule_refs.{index}` key (the edit dialog shows it under Rule References). Resolution follows the shared contract and owning Module context for both global-number and module-local systems; unresolved, cross-Module, orphan, labeled, trimmed/case-equivalent, and forward/equal references remain saveable, and failed validation writes nothing.
- Parent validation shares the model-keyed `App\Services\TreeGuard` with Rules (`ContentEntityType::IndexEntry`; no raw table strings): a parent must belong to the same module and cannot be the entry itself or one of its descendants. The invariant is rechecked under the Module lock by `IndexEntryAdapter::assertDraftWriteAllowed()` inside `DraftMutation` before create/update; a failure throws the ordinary `parent_id` `ValidationException` (`422`).
- `relations` holds cross-references such as `rule_refs` and `see_also`.

### GameDatum

- Model: `backend/app/Models/GameDatum.php` (`game_data` table).
- Structured **Game data** attached to a Module: content other than Rules and Index entries. The model, table, wire kind `game_datum`, route/manifest/cache key `game-data` (`/game-data`, `content.game-data`), and frontend `gameData` maps/adapters are existing encodings; prose and new identifiers use **Game data**, not "Game item" or "asset".
- Enum types: `sop`, `table`, `ordnance`, `vehicle`, `formation`. The backend stores data only and knows nothing about tools; active frontend Game data surfaces are documented in [frontend.md](frontend.md). `ordnance` and `vehicle` records are retained as data.
- Fields: `type`, `slug`, `name`, `content`.
- Create and update payloads are full-replace: `type`, `slug`, `name`, and `content` are all required. Omitted fields return `422` and are never merged from stored state; `slug` remains editable on update, and slug uniqueness ignores the updated row and checks the submitted `type`.
- Shared create/update validation (`App\Http\Requests\Concerns\ValidatesGameDatum`) bounds `slug` and `name` to max 255 characters and keeps `content` as an array.
- `slug` is unique per `module_id + type`.
- A module has at most one `sop` row and at most one `formation` row. `App\Enums\GameDataType::singletonMessage()` declares the singleton kinds and their conflict messages. Early validation uses `App\Rules\UniqueModuleGameDatumType` in both create and update validation (`App\Http\Requests\Concerns\ValidatesGameDatum`) for ordinary `422` responses. The invariant is enforced authoritatively inside `DraftMutation` after the Module row lock: `GameDatumAdapter::assertDraftWriteAllowed()` rechecks the same `singletonMessage()` and that no other row in the Module has the resulting singleton type (excluding the updated row), throwing a `ValidationException` on `type` with the same message. This applies to creates and updates (including changing another type into a singleton) and closes the concurrent duplicate window. Update allows keeping the existing singleton row. No database unique constraint or index enforces this invariant.
- Basic Table `content` is `{ title, notes, buckets, blocks }`; its full schema (notes, buckets, modifier contributions, grid/modifier-list blocks), local JSON table folder, and import validation are documented in [table-data.md](table-data.md).
- Server-side validation enforces the complete Basic Table schema on JSON import; retired `contexts` and `picker` metadata is rejected. The ASL Basic Tables (`ambush`, `ift`, `to-hit`, `to-kill`) are stored as Game data records; the Tank Tool keeps its independent static To Kill data and has no To Hit process per ADR-0003.
- `ordnance`/`vehicle` records store the canonical normalized unit schema documented in [frontend/asl-unit-schema.md](frontend/asl-unit-schema.md); raw/dropped/curation provenance lives only in the local sidecar report documented in [frontend/asl-unit-sidecar.md](frontend/asl-unit-sidecar.md).

### Proofread

- Model: `backend/app/Models/Proofread.php`
- Records that a user has proofread a **Released** content entity in a system; drives the per-entity proofread counter.
- Fields: `user_id`, `system_id`, `entity_type`, `entity_id` (ULID `id` primary key, plus timestamps).
- `entity_type` is a `ContentEntityType` value (`backend/app/Enums/ContentEntityType.php`), the single content-kind descriptor that owns the wire strings `rule`, `index_entry`, and `game_datum` and each kind's stable snapshot id column (`stableIdColumn()`: `rule_id`, `index_entry_id`, `game_datum_id`). `entity_id` is the stable content entity id, not a released snapshot row id; the pair is polymorphic — there is no foreign key on `entity_id`.
- Unique on `(user_id, entity_type, entity_id)`, so a user's proofread of an entity is idempotent (`firstOrCreate`). Counts are distinct users per entity.
- Proofreadable targets are validated against each Module's latest Released `ModuleVersion` snapshot by `App\Services\ProofreadTargets`: every released `Rule` (including parent/container Rules) is valid independently, only root released Index entries (`IndexEntryVersion.parent_id === null`) are valid, and released `GameDatum` records of type `table`, `vehicle`, or `ordnance` are valid (SOP and Formation are not proofreadable). Draft-only entities, entities absent from the latest released snapshot, child Index entries, SOP/Formation records, and out-of-System entities are rejected with a `422` `entity_id` validation error.
- Marks attach to stable content entity ids, so they survive Draft edits, Back-edits, Module revisions, and new Module releases; nothing resets marks automatically. The only reset is the manual System-admin per-Module endpoint (`DELETE /api/systems/{system}/modules/{module}/proofreads`), which clears marks for that Module's content entities across its Draft tables and all Release snapshots.
- Rows cascade-delete with their user or system.

### ToolState

- Model: `backend/app/Models/ToolState.php`
- Shared `tool_states` table for user-owned tool documents: ULID `id`, `user_id` and `module_id` foreign keys with cascade delete, `tool` string tool id, `name` label, JSON `content`, timestamps, and a non-unique index on `(user_id, module_id, tool)`. The table is list-capable for future named slots/tools; there is no uniqueness constraint on the tuple.
- Each state stores `user_id` and `module_id`; `content` is cast to an array. The model exposes no inverse `user`/`module` relations.
- Only one tool-specific state endpoint pair is exposed today (Formation Manager, routes in API Shape); its tool id, payload/resource contract, online-only persistence, and per-user scoping are documented in [frontend/formation-manager.md](frontend/formation-manager.md). There are no list, delete, export, multi-slot, or generic tool-state endpoints yet.
- Authorization lives in `ToolStatePolicy` (`view`/`update`): reading or saving requires system admin or module subscriber access to the module's content; `super_admin` bypasses through the global gate hook. Endpoints only query by the authenticated user, so another user's row cannot be read or changed by id. Scoped route bindings reject mismatched system/module pairs, and deleting the user or module cascades the row.

### ModuleVersion And Snapshot Tables

- Models: `backend/app/Models/ModuleVersion.php`, `RuleVersion.php`, `IndexEntryVersion.php`, `GameDatumVersion.php`
- `ModuleVersion` is a released snapshot of ONE module. System admins and that module's editors may publish it.
- Publishing copies draft Rules, Index entries, and Game data (tables `rules`, `index_entries`, `game_data`) into version tables. Rule and Index entry snapshots preserve tree structure through remapped parent IDs; Game data snapshots stay flat.
- Latest released version selection is deterministic everywhere: `released_at` descending, then `created_at` descending, then `id` descending. `ModuleVersion::latestReleaseOrderColumns()` centralizes the ordering columns used by `ModuleVersion::scopeOrderedByLatestRelease()`, `ModuleVersion::compareLatestRelease()`, and `RuleNumberIntegrity::conflictsWithLatestReleases()`, so SQL ordering cannot drift. `Module::latestReleasedVersionRecord()` is a bounded one-of-many relation (released versions only) used by `Module::latestReleasedVersion()`, `SystemManifestController`, and `DiscoverableSystemsController`; the accessor still accepts eager-loaded `versions` collections and falls back to the bounded query when no relation is loaded.
- Only a module's latest released snapshot may receive constrained back-edits for typo-level corrections; the backend enforces this invariant. System admins and that module's editors may amend it. Each request updates one snapshot record atomically and includes the expected snapshot `revision`; a conflict requires the editor to reload before retrying. Publishing immediately makes the new snapshot the sole back-edit target and all earlier snapshots non-editable. Back-edits may change reader-facing text or content data in existing snapshot records, but never their tree structure, identifiers, or references. They create no amendment history or public changelog for now; each increments the snapshot's opaque `revision` cache revision. The frontend's optional draft port is a separate explicit update.
- `AmendModuleVersionRequest` validates `content` from the `ContentEntityType` descriptor's `backEditFields()` before `ApplyModuleVersionBackEdit`: `rule` accepts only a `content` string (max 65535 characters), `index_entry` accepts only `definition` and/or `notes` strings (max 65535 characters, at least one present), and `game_datum` accepts only a `content` array. Unknown keys, non-strings, and wrong shapes return `422`. `ApplyModuleVersionBackEdit` locks in the fixed content-write order **System row → Module row → version rows**, rechecks that the target is the latest released version (using the deterministic latest-release ordering) and that its `revision` still matches, then applies only descriptor-declared fields with matching types through the kind adapter (`ContentAdapterRegistry`). Stale revisions and non-latest versions keep returning `409`.
- `StoreModuleVersionRequest` validates `release_notes.*.entity_type` with `Rule::enum(ContentEntityType::class)` and bounds publish metadata to DB columns: `version_string` max 255 characters, `notes` max 65535 characters, and each `release_notes.*.note` max 65535 characters. `ModuleDraftChange.entity_type` and `ModuleVersionReleaseNote.entity_type` are cast to `ContentEntityType`; API resources emit their string `->value` so the wire format stays unchanged. `ModuleVersionContent` reads released snapshots through the kind adapters (`backend/app/Services/Content/`), which use the descriptor's released payload metadata.
- Snapshot records use fresh ULIDs and preserve tree structure through remapped parent IDs. `SnapshotModuleVersion` drives one shared tree snapshot helper for Rule and Index entry through their `TreeContentAdapter` contract: one draft-id-to-snapshot-id map pass, 500-row chunked inserts, and parent remaps updated in 500-row chunks with bound `CASE` parameters (no unbounded raw `CASE`/`IN` SQL), so ASL Core-scale trees snapshot safely. Game data snapshots stay flat through their adapter.
- Draft editing creates an append-only, editor-only draft change log for Rules, Index entries, and Game data. Each entry captures the affected record, before and after values, author, timestamp, and an editor-selected `semantic` or `typo` classification. All Draft content create, update, and delete writes go through `backend/app/Actions/DraftMutation.php`, which owns the transaction, before/after snapshots, classification, revision bump, and draft change record; FormRequests authorize before validation, and controllers validate and delegate. Editors may reclassify changes before publishing. Publishing retains the entries as editor-only provenance linked to the resulting version; subsequent draft changes form the next draft cycle. Module metadata is outside this workflow for now. Modules expose `draft_revision`; `GET .../draft-changes` is paginated ordered `changed_at, id` (default `per_page` 100, max 500). `?pending=1` returns only unpublished changes, and the response includes the module's current `draft_revision` as a sibling of `data`/`links`/`meta` for the review UI.
- Publishing creates the snapshot from all draft changes since the prior release. Semantic draft changes are grouped per affected Rule, Index entry, or Game data record in explicit `changed_at` then `id` order (`PendingSemanticGroups`), so release-note coverage and generated release-note order are deterministic independent of database row order. The **client submits** one release note per semantic group; the backend rejects the publish unless the submitted groups exactly cover the pending semantic groups, and stores the notes verbatim. Typo changes are released but excluded from required notes.
- A publish containing only typo-classified changes may have no public release notes.
- Publishing uses optimistic concurrency: the publisher submits the draft revision they reviewed, and the backend rejects the publish when later draft changes have advanced that revision.
- The main reader uses one source at a time. In Draft mode, the frontend loads Draft content only for modules where the permission map grants `content.view_draft`; in Release mode it loads only the latest released snapshots. An Editor reads Draft content for every Module they subscribe to in the same System (Core is auto-subscribed), while mutation permissions remain scoped to Modules they edit. A module without a snapshot is unavailable to non-editors in Release mode.
- Released-content endpoints use Laravel caching keyed by module-version ID, its `revision`, and content kind (`version-content:{versionId}:{revision}:{kind}`) with a 24-hour TTL through `App\Services\ModuleVersionContentCache`, caching the full ordered snapshot payload and returning it as a complete bare JSON array (no pagination envelope). The Manifest includes `?rev=<revision>` on released-content URLs, so a back-edit's revision increment bypasses stale browser and server cache entries without changing `version_string`. After a back-edit transaction commits, `ApplyModuleVersionBackEdit` forgets the superseded revision's `rules`, `index`, and `game-data` keys; rolled-back amendments leave the current keys in place, and older published versions expire by TTL.
- The versioned content endpoint paths are `/versions/{version}/rules`, `/versions/{version}/index`, and `/versions/{version}/game-data`; `index` and `game-data` are technical kind keys for Index entry and Game data content. Their implementation reads snapshot tables and returns the complete snapshot as a bare JSON array: Rules ordered `sort_order, id`, Index entries ordered `term, id`, and Game data ordered `type, slug, id`.

### Tools

The backend knows nothing about tools beyond storing user-owned tool state documents in the shared `tool_states` table: there is no module tool registry, no tool-declaration validation, and no `tools` field on modules. Active frontend Game data/tool surfaces are documented in [frontend.md](frontend.md); `ordnance` and `vehicle` records are stored as Game data. System-specific Game data payloads and authoring pipelines are linked from [System Data Guides](#system-data-guides).

## Slug Rules

- **System slug:** globally unique and creation-only. The `systems` table has a unique `slug`; `StoreSystemRequest` requires a unique `alpha_dash` slug (max 255); `UpdateSystemRequest` ignores any submitted slug.
- **Module slug:** unique per System and creation-only through the API. The `modules` table has a unique `(system_id, slug)` constraint; `StoreModuleRequest` requires a unique `alpha_dash` slug (max 255) scoped to the route System. Only the import path (`GameImportCoreReconciler` reading the import manifest) may update the existing core module's slug in place, and only when no other module already uses the new slug; non-core modules are matched by `(system_id, slug)` on import and their existing slug is not changed.
- **Game data slug:** unique per Module + type. The `game_data` table has a unique `(module_id, type, slug)` constraint; `ValidatesGameDatum` checks uniqueness scoped to the Module and the submitted `type`, ignoring the updated row.
- **System resource slug / Module override:** Game data records of the same type in different Modules may share a slug within a System. The frontend resolves the active browsing scope by slug (the internal `activeGameDataBySlug()` helper in `frontend/src/stores/content.ts`) so the selected Module's record overrides the Core module's record under the same slug; this is the **Module override** rule used by `activeTables`, `activeVehicles`, and `activeOrdnance`.
- **Importer-generated Game data slugs:** `ModuleDataImporter::importGameData()` writes `<type>-<id>` slugs (for example `sop-asop`, `vehicle-<id>`); imported Tables use the table record's own `slug` (`importTables`).

## System Config

Source of truth: `backend/app/Data/SystemConfig.php`

Stored in `systems.config` and serialized to the API as a plain object.

| Key | Type | Meaning |
|---|---|---|
| `global_rule_numbers` | `boolean` | Whether rule numbers are unique system-wide (`true`) or module-local (`false`) |
| `toc_depth` | `int` | Table-of-contents display depth (default `0`). `RuleDetailView` shows the child-title TOC view when the selected Rule's depth is `<= toc_depth` (root depth `0`), so `0` shows one level of child titles and `1` shows two; deeper Rules show full content. |
| `proofread_threshold` | `int` | Number of distinct proofreaders required before an entity is considered proofread (default `3`) |
| `cover_image` | `string \| null` | Optional presentation image URL (display only) |
| `collapse_examples` | `boolean` | Whether example blocks in rendered rule content are collapsed behind a disclosure (default `false`) |
| `show_images` | `boolean` | Whether rule image tokens render as images (default `true`) |

### Important Notes

- `SystemConfig::hasGlobalRuleNumbers()` is the only place that derives cross-module rule-number uniqueness. When `true`, bare `{{L:n}}` links resolve system-wide and all entitled modules merge into one rulespace; when `false`, numbers are module-local and bare links resolve in the module that owns the content.
- API-created systems create exactly one core module with the system. It cannot be deleted and `is_core` cannot be changed through the update request. The importer can set/update `is_core`.

## Config Write Semantics

- System and Module configuration each have one whole-object validation and write contract shared by their Store and Update requests: `App\Http\Requests\Concerns\ValidatesSystemConfig` and `ValidatesModuleConfig`. Controllers persist only the request's validated payload (`systemPayload()` / `modulePayload()`); they never copy raw `config` input or restore immutable fields by hand. Both payload helpers omit `slug` when given the stored model on update, while create payloads keep the validated slug, so a submitted slug can never change an existing System or Module identity.
- System config validates every typed key from the System Config table above on create and update: `global_rule_numbers` boolean, `toc_depth` integer >= 0, `proofread_threshold` integer >= 1, `cover_image` nullable `http`/`https` URL string (no other schemes), `collapse_examples` boolean, and `show_images` boolean. Unknown keys and malformed config payloads are rejected. Omitted keys are allowed and normalised to `SystemConfig::fromArray()` defaults (`global_rule_numbers: false`, `toc_depth: 0`, `cover_image: null`, `proofread_threshold: 3`, `collapse_examples: false`, `show_images: true`), so every write persists the complete typed object.
- `global_rule_numbers` is immutable after creation. An update request may supply it and its type is validated, but the write contract always replaces it with the stored value; updates silently preserve the immutable value instead of rejecting the config. Other System config keys are mutable and written as a whole object, so omitted keys take typed defaults rather than their previous values.
- Module config accepts an arbitrary JSON object whose keys are retained; malformed payloads (non-objects, lists when non-empty, missing config) and an invalid `cover_image` URL are rejected. `cover_image` is validated as a nullable `http`/`https` URL string (no other schemes) when present on both create and update. The validated write payload carries the complete config object, preserving arbitrary keys.

## Membership Config

Current shape in `memberships.config` (typed by `App\Data\MembershipConfig`):

| Key | Type | Meaning |
|---|---|---|
| `bookmarks` | `{ type: 'rule', id: string, mode: 'draft' \| 'release', label: string, sublabel: string \| null }[]` | Rule bookmarks stored per system with their source mode and display labels |
| `quickslots` | `{ [digit: '0'..'9']: { type: 'tool' \| 'table', target: string } }` | Per-system number-row quickslot bindings to a Tool id or stable Table slug (at most 10 entries, `target` max 255 chars) |
| `selected_module_id` | `string \| null` | The single module currently being played, or `null` for Core-only browsing |
| tool-grouped keys (`sop`, `terrain_chart`) | tool-specific preference objects | Stored per system and merged/round-tripped as part of the config; payload shapes are documented in the system data guides (see [sop-data.md](sop-data.md) and [frontend/asl-terrain-chart.md](frontend/asl-terrain-chart.md)) |

Important current behavior:

- Membership creation writes the default empty config; `POST /api/systems/{system}/memberships` does not accept `config` (`422` validation error if supplied). Config changes only through the self `PATCH /api/me/memberships/{system}` merge contract (create-then-PATCH).
- `PATCH /api/me/memberships/{system}` merges the submitted subset into the stored config (`array_merge`); omitted keys are preserved, so saving only one tool-grouped key preserves the other tool keys, `bookmarks`, `quickslots`, and `selected_module_id`. `quickslots` itself is replaced as a whole object when submitted, so clearing binds uses `{}`. The former top-level `ignored_tags` key is removed pre-production (no migration).
- `UpdateMembershipConfigRequest` validates the submitted keys: `selected_module_id` is a nullable string (max 26) that must reference a Module in the route System to which the authenticated user is subscribed (`422` otherwise); each bookmark requires `type: 'rule'`, a string `id`, `mode: 'draft' \| 'release'`, a string `label`, and a nullable string `sublabel`. `config.bookmarks`, `config.sop.hidden_topics`, and `config.terrain_chart.bookmarks` accept at most 500 items each, alongside the existing per-item bounds. `config.quickslots` accepts at most 10 entries keyed only by single digits `0`–`9`, each requiring `type: 'tool' \| 'table'` and a non-empty string `target` (max 255); invalid shapes or keys return `422`. Tool-grouped keys are validated per their guide; `MembershipConfig::fromArray`/`toArray` normalize missing/invalid keys to safe defaults (invalid quickslot entries are dropped) and round-trip all keys. `MembershipConfig::toJsonArray()` (used by JSON storage and `MembershipResource`) encodes `quickslots` as a JSON object even for digit keys `0`–`n`, while `toArray()` keeps the natural PHP array shape.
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

- Owns membership and subscription setup shared by system creation, membership creation, module creation, and game import user provisioning. Each caller explicitly names the modules to subscribe the user to; subscription provisioning does not auto-subscribe core.
- `execute()` ensures the membership (creating new memberships with `config => []`), promotes an existing membership to system admin when requested, and subscribes the user to the given modules with optional editor access.
- `executeForAllModules()` ensures membership and subscribes the user to every module in the system, including the core module, subscribing core before expansions.
- Existing memberships and subscriptions are preserved (`firstOrCreate`); admin promotion and new editor subscriptions apply when requested.

### Module Creation

- Controller: `backend/app/Http/Controllers/ModuleController.php`
- Only system admins can create modules.
- Creator provisioning uses `ProvisionMembership`, ensuring membership and subscribing the creator as an editor to the new module only; expansion creation does not create a core subscription.

### Granting A Module Subscription

Action: `backend/app/Actions/SubscribeToModule.php`

- A System admin grants subscriptions to members of their System (`SubscriptionPolicy::manage`/`create`). When `StubbedPayments::enabled()` is on, a non-admin authenticated user may also self-subscribe to a Module, provided they are already a System member (`422` otherwise); self-service requests never grant `editor`.
- `StoreSubscriptionRequest` accepts optional `user_id` and, only with a supplied `user_id`, optional boolean `editor`.
- Removing a membership (by a System admin or the member themselves; `MembershipPolicy::delete`) atomically revokes all of that user's subscriptions in the System and deletes its membership-scoped configuration, including bookmarks.
- Core auto-subscription remains: subscribing to any expansion auto-subscribes the user to the Core module if one exists, and membership creation passes Core to `ProvisionMembership`; that auto-subscribed Core subscription stays non-editor.
- `SubscriptionController::store` computes `$editor` only when the subscriber is not the caller (`! $isSelf && (bool) ($validated['editor'] ?? false)`); self-service/self-subscribe requests always strip `editor` to `false`, while a System admin subscribing another member may grant `editor: true`.
- `SubscribeToModule::execute(User $user, Module $module, bool $editor = false)` persists `$editor` on the requested module's newly created subscription and keeps `firstOrCreate` idempotence, so existing subscriptions (and their editor flag) are preserved.
- Subscription editor changes use `PATCH /api/systems/{system}/modules/{module}/subscriptions/{subscription}` with a required boolean `editor` (`UpdateSubscriptionRequest`), authorized for System admins via `SubscriptionPolicy::update`/`manage`.

### Unsubscribing From A Module

Action: `backend/app/Actions/UnsubscribeFromModule.php`

- `UnsubscribeFromModule::execute(User $user, Module $module)` deletes that user's `Subscription` record. A System admin may unsubscribe any user (`SubscriptionPolicy::delete` via `manage`); when `StubbedPayments::enabled()` is on, a subscriber may unsubscribe themselves, through either `DELETE /api/systems/{system}/modules/{module}/subscriptions/{subscription}` or the self route `DELETE /api/systems/{system}/modules/{module}/subscriptions` (`SubscriptionController::destroyOwn`). Non-admin self-unsubscribe is denied when stubbed payments are off.
- Core subscriptions are never individually revocable (the action throws a `422` `ValidationException` on `module_id`); they are removed only atomically with the membership.
- Prunes the membership's `selected_module_id` (sets it to `null`) when the removed module was the selected one, so a stored selection never points at a module the user no longer holds.

### Module Entitlement

There is no runtime module activation. "Entitled to read" is purely subscription (or admin/editor): a subscriber reads every module they are subscribed to. The stored `selected_module_id` preference does not change entitlement — it only scopes the frontend's composed reading view (core always first, plus the selected module). Which module is on screen is otherwise navigation state (URL/route).

### Rule Number Uniqueness

Sources: `backend/app/Http/Requests/Concerns/ValidatesRule.php`, `backend/app/Http/Controllers/RuleController.php`, `backend/app/Services/RuleNumberIntegrity.php`, `backend/app/Services/Content/ContentWriteLocks.php`

- DB constraint: unique per module.
- Additional validation: unique across sibling modules in the same system only when `SystemConfig::hasGlobalRuleNumbers()` returns true. `global_rule_numbers` systems require system-wide uniqueness; otherwise numbers are unique only within each module.
- Imports import inside one transaction and verify the actual final Rules state before commit; a duplicate rolls the whole transaction back without partial writes. Changed input between parse and insert therefore cannot bypass the guard.
- Imports and releases serialize through the System row lock. The import's first read is a locking read so MariaDB `REPEATABLE-READ` cannot validate a stale pre-lock snapshot.
- Releases validate the proposed draft Rule numbers against other Modules' latest released snapshots under the same System lock.
- Draft Rule create/update acquire the System row lock only for `global_rule_numbers = true` Systems, then the Module row lock (System → Module); local-number Systems lock only the Module row. Cross-module duplicates are rechecked under the System lock for global-number Systems, and same-Module duplicates are rechecked under the Module lock excluding the updated Rule, both using the Rule-number collation.
- Any remaining `(number, module_id)` unique-index race from a concurrent same-Module writer is translated into a `ValidationException` on `number` with the same `422` field-error shape as ordinary request validation instead of a `500`.
- Comparisons use the Rule-number collation (`utf8mb4_unicode_ci` on MariaDB, `NOCASE` on the SQLite test connection), matching HTTP uniqueness behavior for case variants.

### Draft Content Writes

Action: `backend/app/Actions/DraftMutation.php`

- `App\Enums\ContentEntityType` remains the metadata/field descriptor for content-kind strings, models, stable released snapshot id columns (`stableIdColumn()`), Draft snapshot fields (`draftSnapshot()`), typed back-edit fields (`backEditFields()`), release-note validation, and released-version payload/read metadata (`releasedContent()`). Kind-specific behavior lives behind internal adapters under `backend/app/Services/Content/`: `ContentEntityAdapter` contract plus `RuleAdapter`, `IndexEntryAdapter`, and `GameDatumAdapter`, with `TreeContentAdapter` adding child/parent operations for Rule and Index entry and `ContentAdapterRegistry` resolving adapters by kind. Adapters own draft snapshots, version snapshot payloads, tree child/parent operations, kind-specific draft invariant hooks (`assertDraftWriteAllowed`), delete/re-parent behavior, and back-edit application. Adding a kind changes the descriptor plus one adapter (and its typed controller/request), not loose string tables.
- Owns create, update, and delete of Rules, Index entries, and Game data, including the transaction, locking, before/after snapshots, classification, revision bump, and Draft change recording. All content writes use the fixed locking order **System row → Module row → version rows**: every `DraftMutation` path locks the Module row for the transaction and holds it through validation rechecks, write, snapshot recording (`DraftChangeRecorder`), and revision bump; Rule mutations lock the System row first only when the System has `global_rule_numbers = true`; Index entry and Game data mutations lock the Module row only. `DraftMutation` records the change kind through `ContentEntityType` and takes before/after snapshots through the kind adapter, so Draft change payloads cannot drift from the kind definition.
- Rule create/update recheck cross-Module duplicates under the System lock for global-number Systems and same-Module duplicates under the Module lock (excluding the updated Rule, using the Rule-number collation). Any remaining `(number, module_id)` unique-constraint race is translated into a `ValidationException` on `number` with the ordinary `422` field-error shape instead of a `500`.
- Tree kinds (`Rule`, `IndexEntry`) re-run the parent invariant inside the locked `DraftMutation` transaction after the Module lock is acquired, before create/update (`RuleAdapter`/`IndexEntryAdapter::assertDraftWriteAllowed()` via `TreeGuard`). `TreeGuard` is keyed by `ContentEntityType` and queries the descriptor's model scoped to the module; cross-module, self, and descendant parents throw `ValidationException` on `parent_id` with the normal validation message. Request validation still returns the ordinary `422`, and validation plus write share one Module-locked transaction so concurrent moves cannot create a cycle.
- FormRequests authorize before validation for every endpoint whose route resolves one, and controllers keep `Gate::authorize()` only for actions without a FormRequest; they do not open transactions or coordinate snapshot helpers. `RuleController`, `IndexEntryController`, and `GameDatumController` stay explicit typed per-resource controllers over the typed `DraftMutation` methods; there is no generic content controller, and per-kind validation traits/requests remain explicit.
- Each content kind has one shared validation definition used by both Store and Update requests (`App\Http\Requests\Concerns\ValidatesRule`, `ValidatesIndexEntry`, `ValidatesGameDatum`); create and update require the same complete content fields and differ only in the updated entity ignored by uniqueness/tree/collision checks and singleton checks. Rule, Index entry, and Game data updates are full-replace on the existing resource update routes (`PUT`/`PATCH`): every editable field must be present (`parent_id` explicitly `null` when root), omitted fields return `422` instead of preserving old values, and stored state is never merged into the payload. Only membership config (`PATCH /api/me/memberships/{system}` merge) and subscription state (`PATCH .../subscriptions/{subscription}` `editor`) keep partial/merge semantics. Validation enforces DB-aligned column lengths and array bounds (Rule `number`/`title` 255, `content` 65535; Index entry `term` 255, `definition`/`notes` 65535, relation lists 500 items of 255 characters; Game data `slug`/`name` 255) so oversize payloads return `422` before database errors.
- Controllers persist only the validated payload (`draftPayload()`, which excludes `classification`) and pass the validated classification separately; they never read raw request input or merge classification into content attributes.
- Pending semantic draft-change grouping for publishing is ordered `changed_at, id` so release-note coverage and order do not depend on database row order; snapshots are inserted in chunks and tree parent remaps run in bounded, bound-parameter chunks.
- Failed writes roll back the content mutation and its Draft change records together.

### Deleting A Rule Or Index Entry

Endpoints: `DELETE /api/systems/{system}/modules/{module}/rules/{rule}` and `DELETE /api/systems/{system}/modules/{module}/index-entries/{indexEntry}` (optional body `{ mode?, classification? }`)

- Actions: `backend/app/Actions/DraftMutation.php` (`deleteRule`, `deleteIndexEntry`) keep typed public operations, lock their Module scope (Rule mutations also lock the System row first for global-number Systems), and delegate the tree algorithm to the shared `backend/app/Services/Content/ContentTreeMutation.php`. `mode` is `re_parent` (default) or `recursive` (`App\Enums\TreeDeletionMode`).
- The shared tree implementation is driven by `TreeContentAdapter` (`RuleAdapter` / `IndexEntryAdapter`): `re_parent` moves direct children's `parent_id` to the deleted node's parent after the adapter's target-parent collision check (Index entry term collisions exclude both the deleted entry and the moving child, so a child sharing the deleted entry's term succeeds when no other sibling occupies the target slot; genuine third-entry collisions still return `422` on `parent_id` before any mutation, including at the root); the deleted entry's own slot is vacated before moving its children so database uniqueness holds, while its recorded delete snapshot keeps the original fields. `recursive` deletes the whole subtree explicitly rather than relying on the database cascade. Both modes run inside the same Module-locked `DraftMutation` transaction, so re-parented children stay safe under the lock.
- Records a Draft change and advances the module draft revision for every affected node through `DraftChangeRecorder`, including re-parented children and every recursively deleted entry.

### Broken-Link Lint

- Service: `backend/app/Services/BrokenLinkLinter.php` (pure, deterministic, no DB access), backed by the shared `RuleReferenceParser` and `RuleReferenceResolver` contract verified by `backend/tests/fixtures/rule-reference-contract.json`. `ScanBrokenLinks` loads the Module/Rule metadata (including tree parent/sort and order) so the pure linter never queries the database.
- Reports dangling or invalid references: bare `{{L:n}}`, qualified `{{L:slug:n}}`, ranges, and `index_entries.relations.rule_refs` (Index entry `relations.rule_refs`; `index_entries` is the Index entry table) that do not resolve or form an invalid same-Module range. Index entry refs support an optional `slug:` prefix (e.g. `o:O.5.1`) and are parsed with the same helper as rule-content tokens. Trimming, `#label` stripping, reserved `core:` qualifier resolution (always the core module, regardless of its slug), case-folded Rule-number lookup, range prefix propagation, and same-Module depth-first document order follow the shared contract. Reasons are `unknown_number`/`unknown_slug` for unresolved endpoints, `reversed_range` for inverted same-Module ranges, and `invalid_range` for cross-Module or orphan/unorderable range shapes; no chapters are suppressed.
- Exposed via `GET /api/systems/{system}/lint` (authorized for a system admin, super admin, or module editor in the system) and the `php artisan lint:broken-links {system}` command. Editor lint is Module-scoped: system admins and super admins see all system Modules, while other editors see only broken references from Modules they may view (Modules they subscribe to / `ContentAuthorization::viewDraft`-visible). Hidden Modules are not scanned, though their slugs and rule numbers still resolve references from visible Modules.
- Not yet wired as a non-blocking warning into publish.
  
### Published Versions

Actions: `backend/app/Actions/PublishModuleVersion.php`, `backend/app/Actions/SnapshotModuleVersion.php`

- `PublishModuleVersion` runs the full draft-review workflow — it takes content-write locks in the fixed order **System row → Module row → version rows** (`ContentWriteLocks`), aborts on a stale draft revision (`409`), validates release-note coverage, and checks global Rule-number conflicts against other Modules' latest releases — then creates one `module_versions` row inside a DB transaction.
- `ApplyModuleVersionBackEdit` locks System then Module then the target/latest version row(s) (`ContentWriteLocks::lockSystemThenModule()` followed by locked version reads), rechecks latest released version and `revision` to preserve `409` conflicts, and applies only descriptor-declared fields with matching types through the kind adapter.
- `App\Services\PendingSemanticGroups` computes pending semantic draft-change groups keyed by `entity_type:entity_id`, ordered explicitly by `changed_at` then `id`; both `PublishModuleVersion` coverage validation and `GameImportVersionPublisher` release-note generation use it so import and UI releases group and order notes identically.
- `SnapshotModuleVersion` holds the shared snapshot drive: for each content kind it asks the adapter for draft records and version payload fields (`backend/app/Services/Content/`), inserts into the descriptor's version models (`RuleVersion` / `IndexEntryVersion` / `GameDatumVersion`, chunked inserts), stamps each snapshot row with the original draft id (`rule_id` / `index_entry_id` / `game_datum_id`), and remaps tree `parent_id` from draft ids to fresh snapshot ids through one shared tree helper using chunked, parameter-bound parent updates. `PublishModuleVersion` delegates to it.
- There is no `ReleaseModuleVersion` action. `GameImportVersionPublisher` calls `PublishModuleVersion` with the module's current `draft_revision` and its pending semantic draft changes as release notes, so the imported draft state can be released in one step.

### Importing External Data

Command: `backend/app/Console/Commands/ImportGame.php` (thin argument/reporting adapter over `backend/app/Services/Import/GameImporter.php`)

- `import:game` and `GameImporter::execute()` refuse to run when `app()->isProduction()`: they report an error and return failure before loading the import manifest, opening a transaction, touching the database, or writing files. The mutating compiler command `formations:compile` applies the same production refusal before reading sources or writing output; there is no `--force` or environment override. Read-only `lint:broken-links` remains available in production.
- Imports a system from a directory containing an **import manifest** (`index.json`). Import-manifest loading lives in `GameImportManifestLoader` (returning `App\Data\GameImportManifest` and `App\Data\GameImportModule`); the manifest requires non-empty system `slug`/`name` and per-module `slug`/`name`. Module/content loops live in `GameImportModuleProcessor`, core reconciliation in `GameImportCoreReconciler`, user provisioning in `GameImportUserProvisioner`, and version publishing in `GameImportVersionPublisher`. `GameImporter` owns the transaction, System lock, import order, and global-number verification. The import manifest is not the per-system **Manifest** response.
- Can create or update the system and its modules. On the offline import path, renaming the declared core slug updates the system's existing core module in place unless another module already uses that slug; the API update endpoints never change System or Module slugs.
- The import manifest accepts an optional system-level `toc_depth` integer >= 0 (omitted defaults to `0`; a negative or non-integer value fails manifest loading). `GameImporter` writes it into `SystemConfig.toc_depth` on create and updates `toc_depth` on an existing System while preserving unrelated SystemConfig fields and the immutable `global_rule_numbers`.
- Imports rules per module. In a global-number System it validates the resulting Rules under the System row lock before committing: `--fresh` replacements supersede old numbers, non-fresh imports append to them, and any duplicate rolls back the whole import.
- Every module definition in the import manifest may declare its own `index` file (Index entry source); it is imported into that module (also when the module has no rules file), and `--fresh` clears only the affected module's Index entries. The core module carries the shared Index entry tree.
- Declared Index entry JSON that cannot be parsed fails the import transaction instead of becoming an empty replacement. A missing declared Index entry file warns and leaves any existing entries untouched.
- Every module definition may declare `vehicles`, `ordnance`, `sop`, `formations`, and `tables` sources; the Game data file keys may also be nested under a module `data` object. `tables` points at a folder of per-table JSON files loaded non-recursively in sorted filename order (one Game data row per file); the other keys are JSON files. They are imported into that module, so non-core modules can add data or supply their own SOP/tables/formation rosters. Other module data kinds are not handled yet.
- Game data JSON records import as `<type>-<id>` slugs with `name` from the record `name`; SOP is the single-object special case `sop-asop` documented in [sop-data.md](sop-data.md). Imported Tables use the record's own `slug` instead of `<type>-<id>`; table folder/validation/import details are in [table-data.md](table-data.md), and formation roster payload/compiler/import details are in [bcs-counter-extraction.md](bcs-counter-extraction.md).
- The former YAML table format, compiler, compilation command, production guard, and their tests are removed; Basic Table sources are the local per-table JSON folder validated on import.
- System-specific authoring pipelines (table local JSON authoring, formation roster compilation, media extraction) produce JSON/media artifacts consumed by the importer or served by the media endpoint; see [System Data Guides](#system-data-guides).
- Can optionally grant an existing user system-admin status and editor subscriptions to all modules through `ProvisionMembership::executeForAllModules()`.
- `GameImportVersionPublisher` handles `--create-version[=VALUE]`: it releases every module in the system after import by calling `PublishModuleVersion` (with `released_at`, `released_by` = the `--user`, and `version_string` = VALUE, or `"0.1"` when the option is passed without a value), carrying one release note per pending semantic group from `PendingSemanticGroups` into the release. Requires a valid `--user`; warns and skips version creation otherwise.
- `JsonFileReader` tolerates line comments, block comments, and trailing commas left behind by commented-out lines, while leaving comment markers inside JSON strings untouched.

## Trusted Proxies

- `TRUSTED_PROXIES` is a comma-separated list of proxy IP addresses or CIDR ranges (whitespace trimmed). An empty value trusts no proxy; wildcard and invalid entries are ignored, and there is no wildcard default.
- `App\Support\TrustedProxies::parse()` feeds `config/trustedproxy.php` (`config('trustedproxy.proxies')`). `backend/bootstrap/app.php` keeps the `X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Port`, `X-Forwarded-Proto`, and `X-Forwarded-Prefix` headers enabled for the `TrustProxies` middleware, which honors them only when `REMOTE_ADDR` matches the configured list.
- With no matched proxy, forwarded headers are ignored: the client IP used by login/password-reset throttling stays the actual peer address, and request scheme, host, and generated URLs use the direct request values. Trusted forwarded proto/host only affect URL and scheme generation.
- Production Compose forwards `TRUSTED_PROXIES` from the root `.env` (empty default); the concrete Traefik IP/CIDR is supplied by the operator later. See the production runtime environment contract in `.scratch/deployment-readiness/spec.md`. `backend/.env.example` documents `TRUSTED_PROXIES=` for local development.

## Auth And Authorization

### Auth Shape

- Routes live in `backend/routes/auth.php`.
- Login, register, logout, forgot-password, reset-password use standard Laravel session auth.
- Verification routes use `auth:sanctum` plus signed and throttled middleware.
- The main API group in `backend/routes/web.php` uses `auth` middleware. All protected system, content, and management routes additionally require the `verified` middleware: unverified accounts receive `403` until they verify their email, while unauthenticated requests remain `401` JSON.
- Unverified accounts may still use the account routes (`/api/me`, `PATCH /api/me`, `/api/me/memberships`, `/api/me/subscriptions`, `PATCH /api/me/memberships/{system}`) and the verification routes (`GET /api/verify-email/{id}/{hash}` and `POST /api/email/verification-notification`).
- Registration sends the initial verification notification. Changing email through `PATCH /api/me` requires `current_password`, clears `email_verified_at`, and resends the verification notification to the new address; name-only or same-email updates preserve verification.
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
| Membership | list: system admin | create: system admin, or self-join when `StubbedPayments::enabled()`; update: system admin; delete: system admin or the member themselves |
| Subscription | list module subscriptions: system admin or module editor | create: system admin, or self-subscribe when `StubbedPayments::enabled()` (self-target keeps `editor` `false`); update: system admin; delete: system admin, or self-unsubscribe when `StubbedPayments::enabled()` |
| ModuleVersion | released content: module subscriber or system admin (version must be released) | publish/amend: system admin or module editor |
| Proofread | list: System admin, any Module editor in the System, or **Proofreader** (`proofreader` flag), status map filtered to viewable Modules | create: System admin, Editor of the target Module, or **Proofreader** who can view the target Module (subscribed Module, or System admin) and the target is valid Released content; delete: only the caller's own mark, and only while they still qualify to proofread that Module; per-Module reset: System admin only (super_admin bypasses through the global Gate hook) |

Important policy files:

- `backend/app/Policies/SystemPolicy.php`
- `backend/app/Policies/ModulePolicy.php`
- `backend/app/Policies/ContentPolicy.php`
- `backend/app/Policies/MembershipPolicy.php`
- `backend/app/Policies/SubscriptionPolicy.php`
- `backend/app/Policies/ModuleVersionPolicy.php`
- `backend/app/Policies/ProofreadPolicy.php`
- `backend/app/Policies/ToolStatePolicy.php`

Public entitlement seam for read surfaces:

- `GET /api/systems/{id}/presentation` is available to any authenticated user. Non-members receive `404` unless the System is publicly available and see only Modules with a released version; members keep membership-gated metadata for all Modules, including unreleased Module metadata.
- Released content endpoints (`GET /api/systems/{id}/modules/{module}/versions/{version}/rules`, `/index`, `/game-data`) require a system admin or module subscriber (`403` otherwise) and a released version.

Authorization checks run once per write request: when a route resolves a FormRequest, its `authorize()` is the single authorization point and runs before validation, so unauthorized requests with malformed payloads receive `403` rather than `422`. Controllers keep `Gate::authorize()` only for actions that have no FormRequest. Proofread create/delete FormRequests authorize `ProofreadPolicy::create()`/`delete()` against the target entity's Module resolved from the latest Released snapshot; the Draft model module is only a fallback so unauthorized Draft-only targets keep receiving `403` before validation while authorized callers receive `422`. The per-Module reset route authorizes `ProofreadPolicy::reset()` (System admin membership only), denies Module editors, plain members, and non-members, and scopes `{module}` to `{system}` through the route `scopeBindings()` group. `super_admin` bypass remains in the global `Gate::before()` hook and policies remain the sole home of authorization business logic.

Shared content-authorization decisions for Draft reads and content edits (Rules, Index entries, Game data, and Draft changes) live in `backend/app/Services/ContentAuthorization.php` as the single authority. One `backend/app/Policies/ContentPolicy.php` Gate adapter is mapped to `Rule`, `IndexEntry`, `GameDatum`, and `ModuleDraftChange`: `viewAny`/`view` delegate to `viewDraft`, `create`/`update`/`delete` and the dedicated `viewDraftChanges` ability delegate to `edit`, so draft-change review remains editor/system-admin-only. The current-user permission map exposed to the frontend is computed by `backend/app/Services/PermissionMap.php`; `PermissionMap::module()` projects those shared content decisions plus the `ModulePolicy` and `ModuleVersionPolicy` outcomes, while super_admins get all module permissions. `PermissionMap::module()` sets `content.proofread` from `ProofreadPolicy::canProofreadModule()`, the same per-Module decision used by proofread create/delete: membership, a Released snapshot on the Module, Module visibility (Subscription or System admin), and qualification as a System admin, Editor of that Module's Subscription, or a member with the `proofreader` flag (a **Proofreader**). Modules without a Released snapshot get `false` for every caller (super_admins keep the projected bypass); editors of other Modules and plain subscribers get `false`; a **Proofreader** without a Subscription gets `false`. Backend policies remain the authoritative enforcement.

Permission-map batching:

- `PermissionMap` exposes batched `systemMaps(User, Collection<System>)` and `moduleMaps(User, System, Collection<Module>)` entry points backed by `App\Services\PermissionInputs`, which resolves current-user memberships, per-Module subscriptions/editor flags, released-version presence, and system editor state once per listing request.
- `SystemController::index` and `ModuleController::index` pass the precomputed maps to `SystemResource` and `ModuleResource`; `ModuleResource` also receives the known System and never resolves `Module::system()` per row. Single-resource responses compute the same maps once through `PermissionMap::system()` / `module()`, and the batched maps must match single-item policy output for every role.

## API Shape

Route file: `backend/routes/web.php`

All application routes live under `/api`. Nested resources use `Route::scopeBindings()`.

### Me Endpoints

- `GET /api/me`
- `PATCH /api/me`
- `GET /api/me/memberships` — self `MembershipResource`, including personal `config`
- `GET /api/me/subscriptions`
- `PATCH /api/me/memberships/{system}` — self `MembershipResource`, including the merged personal `config`

### System And Module Endpoints

- `apiResource('systems', ...)` — create requires a unique `alpha_dash` `slug`; system updates (`PUT`/`PATCH`) accept `name`, `description`, and `config` only. `slug` is create-only and any submitted `slug` is ignored without changing the stored value.
- `apiResource('systems.memberships', ...)` except `show` — admin `AdminMembershipResource` listing/mutation projection without personal `config` (the list eager-loads `user` for `user_name`/`user_email`). Create accepts optional `user_id` and, only with `user_id`, optional `admin`, and rejects `config` (default empty config; personal config changes use `PATCH /api/me/memberships/{system}`). A self-targeted create is available only with `StubbedPayments::enabled()` for non-admins and strips `admin` to `false`; update requires at least one of `admin`/`proofreader` and toggles those flags only.
- `apiResource('systems.modules', ...)` except `show` — create requires a unique `alpha_dash` `slug` within the System; module updates (`PUT`/`PATCH`) accept `name`, `description`, `config`, and `sort_order` only. `slug` is create-only and any submitted `slug` is ignored without changing the stored value.
- `GET /api/systems/{system}/manifest` — the system **Manifest** (`SystemManifestController`); its `content` keys `rules`, `index`, and `game-data` are technical keys for Rules, Index entries, and Game data
- `GET /api/systems/{system}/lint`

### Content Endpoints

- `apiResource('systems.modules.rules', ...)` except `show`
- `apiResource('systems.modules.index-entries', ...)` except `show` — Draft collection route for Index entries; released Index entry snapshots use `/versions/{version}/index`.
- `apiResource('systems.modules.game-data', ...)` except `show` — Draft collection route for Game data; released Game data snapshots use `/versions/{version}/game-data`.
- `apiResource('systems.modules.subscriptions', ...)` except `show` — create accepts optional `user_id` and, with a supplied `user_id`, optional boolean `editor`; the target must be a System member (`422` otherwise), a System admin creating for another member persists `editor`, self-service/self-targeted creates strip `editor` to `false`, and the auto-subscribed Core subscription stays non-editor. Update requires boolean `editor` and is System-admin only. The separate `DELETE /api/systems/{system}/modules/{module}/subscriptions` (`subscriptions.self.destroy`, `SubscriptionController::destroyOwn`) unsubscribes the authenticated user from the module when authorized.
- `GET /api/systems/{system}/modules/{module}/formation-manager-state`
- `PUT /api/systems/{system}/modules/{module}/formation-manager-state`

### Paginated Listings

Only Draft change logs return the standard Laravel paginated envelope: `data`, `links` (`first`, `last`, `prev`, `next`), and `meta` (`current_page`, `last_page`, `per_page`, `total`). Every ordering ends in the unique `id` tie-breaker so pages cannot skip or duplicate rows. `per_page` is optional; when present it must be a positive integer (non-integer, array, zero, or negative values return `422`), and values above the endpoint maximum are clamped to that maximum. Unknown query parameters are ignored, and pagination links preserve the request query string.

| Endpoint | Order | Default `per_page` | Maximum |
|---|---|---|---|
| `GET .../draft-changes` (`?pending=1` filters to unpublished changes) | `changed_at, id` (ascending) | 100 | 500 |

Draft content listings (`GET .../rules`, `GET .../index-entries`, `GET .../game-data`) and Released content endpoints (`GET .../versions/{version}/rules`, `/index` for Index entries, `/game-data` for Game data) intentionally return complete arrays rather than paginated envelopes. Draft listings return the normal resource collection grouped under `data`; Released snapshots return a bare JSON array at the root with no `data`/`links`/`meta` envelope. The reader requires complete content for link resolution, search, editing, and offline caching, so these endpoints must not truncate their results to a page.

### Version Endpoints

- `POST /api/systems/{system}/modules/{module}/versions`
- `PATCH /api/systems/{system}/modules/{module}/versions/{version}/amend`
- `GET /api/systems/{system}/modules/{module}/versions/{version}/rules`
- `GET /api/systems/{system}/modules/{module}/versions/{version}/index`
- `GET /api/systems/{system}/modules/{module}/versions/{version}/game-data`
- `GET /api/systems/{system}/modules/{module}/draft-changes`
- `PATCH /api/systems/{system}/modules/{module}/draft-changes/{draftChange}`

### Proofread Endpoints

- `GET /api/systems/{system}/proofreads` — returns `{ data: { threshold, proofreads } }`, the system's proofread status map. Authorized for System admins, any Module editor in the System (`System::hasEditorSubscription()`), or members with the per-System `proofreader` flag (`ProofreadPolicy::viewAny`). `App\Services\ProofreadStatus` aggregates marks in SQL (`GROUP BY entity_type, entity_id` with `COUNT(DISTINCT user_id)` and a current-user `me` expression, constant query count as rows/users grow) and includes only marks whose target is valid in the latest Released snapshot of a Module the caller can view (all Modules for System admins/super admins, subscribed Modules for other callers): any released Rule, root released Index entry only (`parent_id === null`), or released Table, Vehicle, or Ordnance Game data record (SOP and Formation marks are omitted). Entity modules resolve from the latest Released snapshots via `App\Services\ProofreadTargets`, not Draft models; missing, child-Index, Draft-only, and out-of-system marks are omitted. `proofreads` is keyed by composite `"{entity_type}:{entity_id}"` with `{ count, me }` values, and `me` matches both `entity_type` and `entity_id`.
- `POST /api/systems/{system}/proofreads` — body `{ entity_type, entity_id }`; validates the target as a valid Released target in the System and records the current user's mark (idempotent, keyed to the stable content entity id) when the target Module has a Released snapshot, and the caller can view the Module and qualifies to proofread it (System admin, Editor of that Module, or `proofreader` flag). Returns the updated filtered status map wrapped in `data` with `201`. Draft-only, child-Index, absent-from-latest-release, and out-of-system targets return `422` with an `entity_id` error after authorization.
- `DELETE /api/systems/{system}/proofreads/{entity_type}/{entity_id}` — validates the target with the same Released-only rules and removes the current user's own mark (`204`) when they still qualify to proofread that Module; returns `404` when the caller has no mark. `entity_type`/`entity_id` are carried in the route, not the body.
- `DELETE /api/systems/{system}/modules/{module}/proofreads` — System-admin-only manual reset for one Module (`ProofreadPolicy::reset`, with global `super_admin` bypass); Module editors, plain members, and non-members receive `403`. `{module}` is scoped to `{system}` via route `scopeBindings()`, so unknown or mismatched Systems/Modules return `404`. `App\Services\ProofreadReset` clears every mark for that Module's Rule, Index entry, and Game data stable content ids collected from the Module's current Draft tables and all of its Release snapshots (so older marks for content no longer in the latest snapshot are cleared too), scoped by `system_id` and leaving other Modules' marks untouched. Returns `204` with no content. No Draft edit, Back-edit, revision, or release resets marks automatically; this endpoint is the only way marks clear in bulk.

### Media Endpoints

- `GET /api/images/{system}/{module}/{category}/{filename}` — public, unauthenticated endpoint implemented by `App\Http\Controllers\MediaController` (registered outside the `auth` route group). Resolves the System by `system` slug and the Module by `module` slug within that System; a missing System, Module, or file returns `404`. `system` and `module` must match `[A-Za-z0-9_-]+`; `category` must be `rules`, `units`, or `tables`; `filename` must match `^[\w.\-]+\.png$` case-insensitively. Unauthenticated requests succeed only when the System is publicly available and the owning Module has a released version; authenticated requests may access existing media. Serves the local disk path `images/{system}/{module}/{category}/{filename}` under `backend/storage/app/private/` with `Content-Type: image/png` and `X-Content-Type-Options: nosniff`. Publicly available released media uses public immutable cache headers (`Cache-Control: public, max-age=31536000, immutable`); authenticated-only responses are not publicly cached (`Cache-Control: private, no-store`).
- Rule `{{I:key}}` images and unit counter images derive URLs from the owning content's System and Module slugs (frontend `mediaImageUrl()` in `frontend/src/lib/renderContent.ts`) rather than any hardcoded system path.
- Local extracted media assets, untracked extraction scripts, local manifests, logs, color-managed rendering requirements, deployment copy notes, and re-extraction commands are documented in [media-image-extraction.md](media-image-extraction.md).

## Read-Path Cost Contracts

These read paths are guarded by `backend/tests/Feature/ReadPathCostTest.php`, which asserts flat query counts across small and large fixtures instead of wall-clock timing:

- System/Module listings compute permission maps once per request through `PermissionMap::systemMaps()` / `moduleMaps()` and `PermissionInputs`; resources serialise the supplied maps with no per-row System lookups. `PermissionInputs::forModules()` selects `distinct` released `module_id`s so its query rows scale with Modules rather than releases, and its membership lookup/map construction is shared with `forSystems()`.
- `SystemManifestController` eager-loads `Module::latestReleasedVersionRecord()` in one bounded one-of-many query and selects each Module's latest released version deterministically (`released_at desc, created_at desc, id desc`).
- `DiscoverableSystemsController` eager-loads `modules.latestReleasedVersionRecord()` (released versions only in SQL, bounded to one latest row per Module) instead of loading and PHP-filtering every version.
- `SystemPolicy::lint` uses the single-query editor check (`System::hasEditorSubscription()`) and `RuleNumberIntegrity::conflictsWithLatestReleases` resolves all sibling latest-release version IDs in one ranked query before its collation-aware chunked comparison.
- `ProofreadStatus::forSystem()` uses SQL aggregation plus batched latest-released target resolution (`ProofreadTargets::validTargetModuleIds()`, one query per entity type plus eager-loaded latest released versions) with constant query cost as rows/users/modules grow.
- Released version content is cached for 24 hours by `ModuleVersionContentCache` under `version-content:{versionId}:{revision}:{kind}`; cache hits avoid snapshot queries, and a successful back-edit forgets all three superseded-revision keys. Back-edit query counts stay flat as content rows or Modules grow.
- Only Draft changes listings are paginated; Rules, Index entries, and Game data content endpoints return complete arrays (see Paginated Listings).

## Architectural Conventions

- Controllers are intentionally thin.
- Business rules live in actions, form requests, and policies.
- API serialization lives in `backend/app/Http/Resources`.
- All domain models are `final` and use `HasUlids`.
- `SystemConfig` is the typed source of truth for `systems.config`.
- Tree structures exist in both draft and versioned forms for Rules and Index entries.
- There are no custom app jobs, events, or listeners defining core domain behavior right now.

## Current Non-Obvious Truths

- `SystemManifestController` returns the Manifest's latest released snapshot metadata and cached versioned API URLs for Rules, Index entries, and Game data.
- The public-availability seam is the single rule `System::isPubliclyAvailable()` / `System::scopePubliclyAvailable()` (core Module has a released `ModuleVersion`). Discovery lists publicly available Systems; non-member presentation requires it and returns only released Modules; unauthenticated media requires it plus a released owning Module.
- The reader is entirely Draft or entirely Released by mode. Draft reads Draft records for modules granted `content.view_draft`; Release reads the latest snapshots. Publishing, draft history, public release notes, and constrained latest-snapshot back-edits follow the versioning workflow above.
- There is no version-detail route (`GET .../versions/{version}`). Usable versioned content reads are the dedicated Rules, Index entry (`index`), and Game data (`game-data`) endpoints.
- `content.view_draft` is a read projection: an Editor in a System may read Draft content for every Module they subscribe to there, including Core, but `content.edit`, `module.update`, `version.publish`, and `version.amend_latest` remain scoped to Modules they edit. A plain subscriber or a member holding only the `proofreader` flag (**Proofreader**) gets no Draft projection, because proofreading is review-only and applies only to Released content; System admins can proofread every Module in the System, an Editor can proofread the Modules they edit, and a **Proofreader** can proofread subscribed Modules (the flag is implicit for System admins and Editors without being stored). System admins retain all module permissions without a subscription. A module without a released snapshot is unavailable in Release mode. The API returns computed current-user permissions per module for frontend action gating; backend policies enforce the same Draft-read rule authoritatively through `ContentPolicy` / `ContentAuthorization`.

## System Data Guides

- [table-data.md](table-data.md) — Basic Table content schema, ASL local JSON table folder (`tables/*.json`), import validation, and table import contract.
- [sop-data.md](sop-data.md) — SOP source import contract and membership `sop` preference payload.
- [bcs-counter-extraction.md](bcs-counter-extraction.md) — BCS raw counter archive, roster manifest, `formations:compile`, and compiled `formation` Game data import.
- [media-image-extraction.md](media-image-extraction.md) — local ASL/BCS/ZOC-Bond image extraction pipelines, local manifests, re-extraction commands, and deployment copy notes.
- ASL unit data: [frontend/asl-unit-schema.md](frontend/asl-unit-schema.md) (canonical normalized vehicle/ordnance schema, ammo grammar, source-correction workflow, counts/re-import) and [frontend/asl-unit-sidecar.md](frontend/asl-unit-sidecar.md) (local LLM sidecar report contract, raw/dropped/curation inspection).
- Frontend Game data guides: [formation-manager.md](frontend/formation-manager.md) (roster validation and state persistence), [asl-terrain-chart.md](frontend/asl-terrain-chart.md) (`terrain_chart` preferences/dataset), [asl-tank-tool.md](frontend/asl-tank-tool.md), [asl-unit-schema.md](frontend/asl-unit-schema.md), [asl-unit-sidecar.md](frontend/asl-unit-sidecar.md), and [frontend.md](frontend.md) (active surfaces/tools).

## Read These Files First

- Systems and config: `backend/app/Models/System.php`, `backend/app/Data/SystemConfig.php`, `backend/app/Http/Requests/Concerns/ValidatesSystemConfig.php`, `backend/app/Http/Requests/StoreSystemRequest.php`, `backend/app/Http/Requests/UpdateSystemRequest.php`, `backend/app/Data/ModuleConfig.php`, `backend/app/Http/Requests/Concerns/ValidatesModuleConfig.php`
- Modules and subscriptions: `backend/app/Models/Module.php`, `backend/app/Actions/ProvisionMembership.php`, `backend/app/Actions/SubscribeToModule.php`, `backend/app/Actions/UnsubscribeFromModule.php`, `backend/app/Http/Controllers/ModuleController.php`
- Rules and numbering: `backend/app/Models/Rule.php`, `backend/app/Http/Requests/StoreRuleRequest.php`, `backend/app/Http/Controllers/RuleController.php`, `backend/app/Actions/DraftMutation.php`, `backend/app/Services/RuleReferenceParser.php`, `backend/app/Services/RuleReferenceResolver.php`
- Index entry and Game data: `backend/app/Models/IndexEntry.php`, `backend/app/Models/GameDatum.php`, `backend/app/Http/Controllers/IndexEntryController.php`, `backend/app/Http/Controllers/GameDatumController.php`
- Broken-link lint: `backend/app/Services/BrokenLinkLinter.php`, `backend/app/Actions/ScanBrokenLinks.php`, `backend/app/Http/Controllers/SystemLintController.php`, `backend/app/Console/Commands/LintBrokenLinks.php`
- Versions and export: `backend/app/Actions/PublishModuleVersion.php`, `backend/app/Actions/SnapshotModuleVersion.php`, `backend/app/Actions/ApplyModuleVersionBackEdit.php`, `backend/app/Services/PendingSemanticGroups.php`, `backend/app/Services/ModuleVersionContent.php`, `backend/app/Http/Controllers/ModuleVersionController.php`, `backend/app/Http/Controllers/ModuleVersionContentController.php`, `backend/app/Http/Controllers/SystemManifestController.php`
- Auth and current user: `backend/routes/auth.php`, `backend/app/Http/Controllers/MeController.php`, `backend/app/Providers/AppServiceProvider.php`
- Media images: `backend/app/Http/Controllers/MediaController.php`, `backend/tests/Feature/MediaControllerTest.php`, `frontend/src/lib/renderContent.ts` (`mediaImageUrl`)
- Proofreads: `backend/app/Models/Proofread.php`, `backend/app/Http/Controllers/ProofreadController.php`, `backend/app/Http/Requests/StoreProofreadRequest.php`, `backend/app/Http/Requests/DeleteProofreadRequest.php`, `backend/app/Http/Requests/Concerns/ResolvesProofreadEntity.php`, `backend/app/Policies/ProofreadPolicy.php`, `backend/app/Services/ProofreadTargets.php`, `backend/app/Services/ProofreadStatus.php`, `backend/app/Services/ProofreadReset.php`
- Tool states: `backend/app/Models/ToolState.php`, `backend/database/migrations/2026_12_25_185533_create_tool_states_table.php`, `backend/app/Http/Controllers/FormationManagerStateController.php`, `backend/app/Http/Requests/UpdateFormationManagerStateRequest.php`, `backend/app/Http/Resources/ToolStateResource.php`, `backend/app/Policies/ToolStatePolicy.php`
- Import pipeline: `backend/app/Console/Commands/ImportGame.php` (thin adapter), `backend/app/Services/Import/GameImporter.php`, `backend/app/Services/Import/GameImportManifestLoader.php`, `backend/app/Services/Import/GameImportModuleProcessor.php`, `backend/app/Services/Import/GameImportCoreReconciler.php`, `backend/app/Services/Import/GameImportUserProvisioner.php`, `backend/app/Services/Import/GameImportVersionPublisher.php`, `backend/app/Services/Import/JsonFileReader.php`, `backend/app/Services/Import/ImportReporter.php`, `backend/app/Services/Import/ConsoleImportReporter.php`, `backend/app/Services/Import/ModuleDataImporter.php`
- System data guides and their source/compiler files: see [System Data Guides](#system-data-guides).
