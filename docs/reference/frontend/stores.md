# Frontend — Stores

> **LLM REFERENCE — terse by design.** Human tutorial: `docs/developer-guide/` (temporary). If the two disagree, the code wins; correct this file.

This file is the read-first map of every Pinia store in `frontend/src/stores/`. It complements `types.md`, `flows.md`, and `ui-shell.md`.

Pinia 4.0.3 setup stores hold almost all domain and UI state.

## `authStore`

File: `frontend/src/stores/auth.ts`

- Holds the authenticated `user` in memory.
- Calls `/login`, `/register`, `/logout`, `/me`, `/forgot-password`, `/reset-password`, and full verify-email URLs.
- Exposes `loading` and `errors` from its `useApi()` instance.
- `clear()` / logout resets account-scoped membership, subscription, and system bootstrap state so the next sign-in refetches instead of reusing the previous account's data. Device-local content and reader data are untouched.

## `systemStore`

File: `frontend/src/stores/system.ts`

Owns:

- `systems`
- `modulesBySystem`
- `currentSystem`
- `modules` — computed shortcut for the current system's modules

Key behaviors:

- `init()` loads systems (memberships and subscriptions are loaded by `membershipStore`).
- `enterSystem(systemId)` loads the system record and its modules (from the cache when offline). An online load reads the device copy too, merges current server Modules over it, and marks Modules the server omits or now denies as `deviceOnlyModuleIds`: their cached Released content stays readable, but they are never fetchable or editable for the current account. `hydrateCachedSystem(systemId)` loads the read-only device projection on its own. Both open their own background session `run`, so a caller never supplies or carries a run context.
- `exitSystem()` clears the current system context.
- `resetAccountState()` clears account-scoped bootstrap state (`initialized` and membership/subscription state), so a new sign-in refetches; device-local cached content is untouched.
- `createSystem` / `deleteSystem` / `updateSystem` / `createModule` / `deleteModule` / `createVersion` — system/module lifecycle actions.
- Holds raw systems/modules only; module composition (the "currently played" set) is derived in `contentStore` from `selected_module_id`, which is persisted by `membershipStore`.

## `membershipStore`

File: `frontend/src/stores/membership.ts`

Owns:

- `membershipsBySystem` — the current user's membership per system (keyed by system id).
- `subscriptions` — flat map of the user's subscriptions keyed by module id.
- `membership` — computed shortcut for the current system's membership.

Key behaviors:

- `fetchMemberships()` / `fetchSubscriptions()` / `refreshMembership(systemId)` load the current user's memberships and subscriptions.
- `updateMembership(systemId, config)` — `PATCH /me/memberships/{system}` with the given config object, then stores the response. `SystemView` uses it as the SOP preference adapter, sending `{ ignored_tags }`; the viewer itself never imports the membership store and accepts the same serializable state through its props/adapter seam.
- `selectModule(systemId, moduleId | null)` — persists the "currently played" module as `selected_module_id`; `null` clears the selection (browsing becomes Core-only). Drives `contentStore`'s composition model and updates the explicit selection in the device `readerContext` copy.
- `resetAccount()` — clears memberships/subscriptions and ends the active reader session when the account changes; an epoch guard discards responses started before the reset.

## `contentStore`

File: `frontend/src/stores/content.ts`

Owns:

- `rulesByModule`
- `indexEntriesByModule`
- `gameDataByModule`
- `manifestByModule` — version manifest keyed by module ID, loaded on system entry; contains `version_id`, `version_string`, `released_at`, `revision`, and versioned content API URLs
- the writable source selection — private to the store (`viewMode`); it changes only through `switchViewMode` and `initializeSourceMode` and is never read by a component. Its public projection is `effectiveViewMode` below.

Derived state (composition model):

- `selectedModuleId` — the active reader session's selection first, then the current membership config's `selected_module_id`, then the device-local `readerContext` value. `beginReaderSession()` starts the session from the membership for a signed-in online reader (seeding the device copy only if it has none) or from the device copy for a signed-out/offline reader. Later membership responses do not reset it, so sign-in and reconnect keep the open context.
- `coreModule` — the system's single core module (`is_core`), or undefined if none exists.
- `activeModules` — the browsing/search scope: core first, then the selected module if `selected_module_id` is set (even if unavailable). With no selection the reader is **Core-only**. Core is always first.
- `readableModules` — every module the current user can read in the current source mode, including inactive modules. System entry loads all of them so cross-module Rule links resolve without changing the selection.
- `fetchMissingModules()` tracks missing Rules, Index, and game data independently, so a Module whose Rules loaded but Index/game data failed is retried and never treated as complete.
- `singularModule` — the selected module if set, else core. The Index separately combines Core and selected Module entries; the active SOP resolves the selected module's SOP first and falls back to the core module's SOP.
- `globalRuleNumbers` — the system's `config.global_rule_numbers` flag; drives both link resolution and flat (header-less) tree rendering.
- `rootRulesFor(moduleId)` — that Module's top-level Rules in `sort_order`, read from the one `buildRuleTree()` projection (`rootRulesByModule`), so neither the tree nor the TOCs filter the content maps themselves.
- `flatRootRules` — top-level rules across the active modules, derived from `rootRulesFor`, ordered module-first (core, then non-core by `sort_order`) then by `sort_order`; used only by `global_rule_numbers` systems to render one flat tree.
- `allRules`, `allGameData` — flattened over `activeModules`.
- `activeSop` — the selected Module's SOP game data, falling back to the Core module's SOP, or null when neither has one. It drives toolbar visibility, the surface content/module context, and the displayed record name.
- `allIndexEntries` — core plus the singular module (deduped), so the system index stays visible when an expansion module is selected.
- `allLoadedRules` and `rulesById` cover all loaded Rules, including inactive Modules; `rulesById` backs reading, bookmarks, and history. `moduleById`, `indexEntriesById`, and `indexEntriesByTerm` cover the active reading scope. `indexEntriesByTerm` returns every matching entry (duplicate terms are not collapsed), and the Index labels matching terms with their source Module when the same term appears in more than one Module. The Rule-number and Module-slug maps are internal only, used to build the resolver lookup index.
- `resolveRuleReference(number, { moduleSlug?, moduleId? })`, `ruleReferenceState(ref, { moduleSlug?, moduleId? })`, and `hasRuleReference(ref, moduleId)` are thin projections of one pure resolver (`@/lib/ruleReferences`) over a lookup index built from the store's internal computed maps. The resolver owns the precedence exactly once: a qualifier on the reference wins over the link-context slug; otherwise a bare number resolves system-wide when `globalRuleNumbers` is set and in the owning Module (from the link context) otherwise. The reserved `core` qualifier always resolves to the core Module, whatever its slug. `ruleModuleSlug` maps a qualifier to the slug displayed for a qualified link (`core` → the core Module's actual slug). It returns the target(s) plus the link state, so rendering, navigation, and validation share one result.
- `resolveRuleReference` yields the single target Rule or null. `ruleReferenceState` classifies a rendered link as `active`, `inactive` (readable but unselected module), `unavailable` (does not resolve), `error` (a readable module's rules failed to load), or `ambiguous` (a global number has multiple targets). `hasRuleReference` is true only for `active`/`inactive`, so validation agrees with rendering on ambiguous, unavailable, and failed targets. Global numbers are matched case-insensitively for ambiguity/navigation, mirroring the backend's case handling; the frontend does not claim to reproduce MariaDB's full accent-insensitive collation. The Rule-link render seam (`useRuleContentRenderer` / `RuleContent`) resolves link state with `ruleReferenceState`, so no caller supplies a resolver of its own.
- Ranges resolve both endpoints through that same precedence and aggregate `error > unavailable > ambiguous`. Both endpoints must resolve in the same Module to be navigable, so a cross-Module range is `unavailable`, and a range is `inactive` only when every endpoint is inactive.
- `hasContentLoadFailures` flags content-load failures globally, including a failed manifest (`manifestLoadFailed` exposes that part alone for refresh honesty). `hasGameDataLoadFailure(moduleId)` includes failed Release manifests, so callers can distinguish failure from absence.
- `effectiveViewMode` is the one displayed-source projection: loaders read it, and every authoring gate (Rule edit/delete, Index edit, release propagation, amend) reads it through `usesDraftContent(moduleId)` or `contentModeFor(moduleId)`. Proofreading is the exception: it follows `content.proofread` in either displayed source, because the backend authorizes it against the target entity's Module rather than Draft read access. No component reads the private writable selection, so controls can never disagree with the source on screen. `contentModeFor(moduleId)` names the source (`'draft' | 'release'`), `usesDraftContent(moduleId)` is its boolean form, and `hasReleasedContent(moduleId)` describes released availability; `isRuleAvailable` checks whether a Rule is loaded. `canFetchReleased(moduleId)` additionally requires that the Module is not device-only, separating readable local content from server-fetch permission. In Release mode, Rules, Index entries, and game data for device-only Modules are read only from the device copy: a missing or version-mismatched cached kind reports a load failure instead of falling through to an authenticated fetch. Draft access is independent of the device-only marker: a Module whose server metadata still grants `content.view_draft` fetches Draft content normally even when its Released copy is device-only. A cached Draft kind is always readable, but a missing kind is fetched only while `content.view_draft` is actually granted; otherwise it reports a load failure and never falls through to Released or an unpermitted request.
- `switchViewMode(mode, { openRule? })` is the one source-switch transaction. It checks target availability first, prepares the target from its persistent Draft or Released copy (or, when permitted and online, the network) into a one-shot staging map with a staging failure map, and commits the content maps, the private selected source, the device `readerContext` choice, and the translated open Rule id together at one point. The header label never flips before the maps are ready, so a slow switch keeps rendering the outgoing Rule under the outgoing source. Preparation runs as a session `switch` run, which owns `switching` and supersession. It returns a `SourceSwitchOutcome`: `ok`, `reason` (`switched`, `unchanged`, `unavailable`, `failed`, `busy`, `stale`), the resulting `mode`, the translated `ruleId`, and any per-kind `failures` the committed target carried. `unavailable`, `failed`, `busy`, and `stale` leave the current maps, failures, source, and open Rule untouched; a partially loaded target commits with its failures. The open Rule is translated by stable `id` once, falling back to its number (within its Module, or system-wide when unambiguous) only for older snapshots whose ids differ. Only the selected source is held in reader memory; no second full source is retained. `viewSwitching` exposes the session-owned in-flight state so the rule view can show a loading state instead of "not found".
- `childrenMap` / `ruleDepths` / `rootRulesByModule` / `flattenedRulesByModule` project one precomputed forest from `buildRuleTree()` (`@/lib/ruleTree`) rather than re-walking the content maps; `childrenMap` and `ruleDepths` cover every loaded Module, `rootRulesByModule` supplies each Module's ordered root Rules (the tree and TOC source), and `flattenedRulesByModule` gives each Module's depth-first order for Rule ranges.
- `visibleIndexEntryIds` hides empty index branches unless they or their descendants have content; broken Rule references remain visible as disabled links.
- `canSwitchView` — true when the Draft source is readable, either from server `content.view_draft` or a Draft copy on the device; gates the Draft/Release toggle. `draftSourceAvailable` / `releaseSourceAvailable` drive the individual toggle tabs, so a cached Draft can be offered offline or signed out and an unavailable source is disabled. `releaseViewEmpty` — true on the Release view when no active module has manifest content.
- `draftSessionActive` — records that the current Draft session was opened online. A temporary disconnect keeps it active in memory. Reconnecting only restores connectivity: it checks no versions and fetches no content, so the open reader and editor are untouched. An explicit retry through `readerEntryStore.enter(systemId, { retry: true })` may retry missing content without clearing that Draft session.
- `cachedDraftModuleIds` / `hasCachedDraft` / `canReadDraft` — the Modules with a Draft copy saved on the device. Reading cached Draft never requires current server permission; permission only allows a new download. `draftAccessUnverified` marks a saved Draft shown while the signed-in account cannot verify Draft access.
- `localReader` / `readOnly` — `localReader` marks a signed-out device reader; `readOnly` is true while offline or signed out. Both read either saved source, hide server-backed edits, proofreading, bookmarks, and module changes, and never request downloads. `SystemView` sets `localReader` from auth state and keeps the selected source on sign-out.
- Authoring capabilities — the one projection every authoring control asks. Each read combines the API permission, `readOnly`, and the displayed-source projection (and `canViewDraft`, so a saved Draft the account cannot verify stays read-only) inside the store; surfaces never re-combine them.
  - `canEditContent(moduleId)` — edit Draft Rules or Index entries.
  - `canDeleteContent(moduleId)` — delete Draft content (the backend authorizes deletion with `content.edit`).
  - `canProofread(moduleId)` — mark a Rule or Index entry proofread in either displayed source; only the permission and read-only state matter, not Draft read access. The proofreading UI lists Rules and Index entries only; backend game-datum proofread support remains for the later redesign.
  - `canProofreadAnyModule` — at least one Module grants proofreading (used to decide whether status is worth fetching); `canProofreadSystem` — the system-wide proofread list is offered now.
  - `canAmendLatestRelease(moduleId)` — back-edit the latest Released snapshot from the Released view.
  - `canPropagateToRelease(moduleId)` — apply a Draft correction to the latest Released snapshot while editing Draft.
  - `canPublishRelease(moduleId)` — publish the Draft source as a new Released version (no surface consumes it yet).
  - `canManageModule(moduleId)` — edit Module metadata; source-independent.
  - `canLint` — system-wide broken-link lint (system admin or any Module editor, never read-only).
  - `permissionsFor(moduleId)`, `canViewDraft`, `canViewReleased`, and `canFetchReleased` remain the raw reads behind these capabilities and the content loader; components do not call them to gate authoring.
- `selectedSourceMissing` — the selected Draft/Released source has no readable content on the device. The reader reports it instead of silently showing the other source.
- `offlineSyncError` / `offlineSyncInProgress` / `deviceCopyStale` / `syncOfflineCopy()` — automatic device-copy maintenance and its UI state. `syncOfflineCopy()` runs as a session `sync` run: it builds Released targets from every Module the current server response allows this account to fetch (excluding device-only Modules) and calls `cacheStore.syncSystem()`; it also calls `cacheStore.syncDraftSystem()` for every Module this account may read Draft, including inactive Modules. Local readers skip it entirely. It returns the Released outcome (or `null` on a Released failure) so the caller adopts a refreshed Released copy only after a successful write; a refreshed Draft copy is adopted by `reloadDraftContent()` without switching source. Failures and the saved-copy marker are reported through the run context and surfaced in `SystemView` while any older device copy stays displayed; the saved-copy/stale banner distinguishes a device copy shown before/during its update from fresh content.
- `loadDeviceCopy()` hydrates System/Module metadata, cached manifests, every readable cached Module, and the device's cached Draft availability without network requests. It then restores the last selected source (or prefers Released when both cached sources exist) and loads content for that source only, so a later server response cannot silently flip an already-open Rule. `initializeSourceMode()` applies the same saved-source/availability rule before a first online load. `reloadReleasedContent()` re-reads only Released content from the refreshed cache in place, leaving Draft content and its open editor untouched. `reloadDraftContent()` replaces refreshed Draft records in place when Draft is visible; while Released is selected it only updates the device copy, and the records are read when Draft is selected. `markDeviceCopyStale()` and `hasLoadedContent()` support the local-first entry path. `readerSessionStore` owns the single reader session: `readerEntryStore` opens it per System, and every content operation, System entry, cache sync, source switch, and proofreading call opens its own session `run` internally and uses that run's signal and guarded state methods. No store operation accepts a run context or a session. Nested runs for the same System reuse the session and signal; a quiet background operation resolves to its default when the session belongs to another System.
- `offlineSyncError`, `offlineSyncInProgress`, `deviceCopyStale`, and `viewSwitching` are session-owned state; operations report them only through the run context, so an older session cannot clear or overwrite the active reader's spinner, banners, or error.

Content source and mode switching:

- `effectiveViewMode` is the one displayed-source read. In `draft` mode, only modules with `content.view_draft` or a saved Draft copy are readable and fetch from standard REST endpoints, cache-first from the separate Draft store; in `release` mode, only modules with `content.view_released` are readable and fetch released content from manifest URLs. The writable selection is private and changes only through `switchViewMode` or `initializeSourceMode`; tests choose a source through the saved device choice or the switch transaction, never by writing store internals. The main reader never mixes sources in one mode.
- Every content kind reads through one source-aware read (`readSourceKind`) behind the `loadContentKind` loader, plus a per-kind adapter that supplies its cache kind, Draft endpoint, manifest URL, normalizer, and target map (`contentKindAdapters.rules` / `.index` / `.gameData`). The read owns the precedence exactly once: cached Draft (readable without current server permission), a permitted Draft fetch, the permission-independent device/read-only Released copy (device-only Modules require a matching `version_id`), then a permitted Released fetch via the manifest URL. It returns items or a typed failure (`unavailable` when the source has no manifest content, `missing` when no saved copy exists and this reader may not download one, `failed` when a permitted read fails, `stale` when the run was superseded), so a caller never infers the reason from an empty map. The loader maps that result to the active/staged maps and per-kind failures; `fetchRuleComparison` uses the same read for both sources. Optional `source` and `failures` options let a source switch read the target source and stage its per-kind failures without touching the outgoing reader. `fetchRules`, `fetchIndexEntries`, and `fetchGameData` are thin wrappers, so source switching, refresh, and the back-edit comparison share it. A missing or failed kind is reported for that kind and never falls through to the other source.
- Draft content kinds and the Draft collection URL are declared once in `frontend/src/lib/contentKinds.ts` (`CONTENT_KINDS`, `ContentKind`, `draftCollectionUrl`). The per-kind adapters still name their own Draft and manifest URLs, normalizers, and target maps; the Draft cache sync builds the same collection URLs through `draftCollectionUrl` instead of redeclaring the route.
- Released reads are cache-first and release-aware: `isCurrentRelease` is the one version match (the cached `versionId` equals the manifest `version_id`), shared by the device-only and permitted paths. A match serves IndexedDB; otherwise a permitted read uses the manifest URL. Released reads also null-guard `manifestEntry.content` before fetching.
- `fetchRuleComparison(systemId, moduleId, ruleId, { signal? })` is the one back-edit source read. It runs inside the reader session and combines the session signal with the caller's cancellation signal, then reads Released and Draft through `readSourceKind`, so it applies the reader's device-only, read-only, and permission decisions rather than its own copy of them. It finds the snapshot by stable `rule_id`, retains the snapshot `id` for the amend `entity_id`, normalizes line breaks with `toDisplayContent`, and returns the manifest `revision`. It finds the draft Rule by stable `id`; it never falls back to the displayed Rule. A missing/unreadable Released snapshot or absent stable-id match returns `null` instead of comparing the wrong source.
- Released content is re-keyed by stable draft ids via shared `normalizeRules` / `normalizeIndexEntries` / `normalizeGameData` helpers, which map each snapshot `id` to its `rule_id` / `index_entry_id` / `game_datum_id` and remap `parent_id` from snapshot ids to draft ids — keeping bookmarks, history, proofreads, and the `*ById` lookups consistent across draft/release/offline.
- `refreshContent()` starts a new reader-session generation (aborting and invalidating earlier loads), clears per-module content, then fans out re-fetches via `Promise.allSettled`.

Content mutations:

- Every successful write goes through one mutation seam (`@/lib/contentMutations`): locate the entity by stable id, apply the change, and mirror it to the device's saved copy. Callers pass the Module id, the entity id, and the edit or delete mode; they never hold the entity they mutate.
  - `editRule(systemId, moduleId, ruleId, { live, liveId?, saved }, { source, expectedVersionId? })` — used by `updateRule` (Draft, display-format live value, wire saved value) and `amendReleasedRule` (Released, live when Released is displayed, version-guarded). `liveId` locates the loaded Rule when the written id is a Released snapshot id but the reader keys the Rule by its stable draft id.
  - `editIndexEntry(systemId, moduleId, entryId, { live, saved }, { source })` — used by `updateIndexEntry`.
  - `deleteRule(systemId, moduleId, ruleId, mode, { source, live })` — used by `deleteRule`.
  - `live` is supplied only when the reader displays the written source (`usesDraftContent`): a Draft write never leaks into a displayed Released snapshot. An amendment patches the displayed Released Rule when Released is on screen, and the saved copy in every case, so a source switch shows the change without a refetch.
- Callers build the API body through one helper per entity kind (`@/lib/contentEditPayloads`): `buildRuleUpdateRequest(rule, values)` is shared by `EditRuleDialog` and `useRetrofix.applyDraftFix`, and `buildIndexEntryUpdateRequest(values)` serves `EditIndexEntryDialog`. The dialogs no longer assemble or duplicate the request fields.
- `useParentSelection` + `ParentPicker` own the editing dialogs' parent picker: the composable walks the displayed content once to exclude the edited entity and its subtree and resolves the selected parent; the component owns the shared picker chrome and exposes `selected` / `search` slots for the entity-specific display. Neither dialog walks the tree itself.
- `updateRule()` / `updateIndexEntry()` / `deleteRule()` keep their permission guards and API calls; `deleteRule()` deletes a Draft Rule with `re_parent` (default) or `recursive` mode.
- `reclassifyDraftChange(systemId, moduleId, changeId, classification)` is the one PATCH path for a pending draft change, used by `useDraftReview.setGroupClassification`; the composable no longer calls `useApi().patch` directly.
- `fetchLint()` — load the system's broken-link lint results; `refreshContent()` re-fetches rules/index after a mutation.

### contentStore ownership map

Five responsibilities remain bundled in `frontend/src/stores/content.ts`. Tickets 12 (content kinds), 16 (Rule references), and 18 (Rule tree) removed the first named seams, and tickets 08 and 09 moved the write path into `@/lib/contentMutations` with its callers' payloads and parent picker. The rest stay until their trigger fires; no additional file or layer split is proposed for size alone. The decision and seam order are recorded in [ADR-0001](../../adr/0001-content-store-seams.md).

1. **Composition/permissions.**
   - Interface: `selectedModuleId`, `coreModule`, `activeModules`, `readableModules`, `singularModule`, `beginReaderSession`, `rootRulesFor`, `flatRootRules`, `allRules`, `allLoadedRules`, `rulesById`, `moduleById`, `globalRuleNumbers`, `permissionsFor`, `canViewDraft`, `canViewReleased`, `canFetchReleased`, `readOnly`, `localReader`, `setLocalReader`, and the authoring capabilities `canEditContent`, `canDeleteContent`, `canProofread`, `canProofreadAnyModule`, `canProofreadSystem`, `canAmendLatestRelease`, `canPropagateToRelease`, `canPublishRelease`, `canManageModule`, `canLint`.
   - Callers: `stores/readerEntry.ts`, `views/SystemView.vue`, `stores/proofread.ts`, `stores/bookmarks.ts`, `views/RuleDetailView.vue`, `views/EditModuleView.vue`, `views/SystemDetailView.vue`, `components/systems/SystemHeader.vue`, `RuleDetailChildren`, `IndexEntryResult`, `EditRuleDialog`, tree/search components.
   - Tests: `content.spec.ts` composition and authoring-capability blocks, `membership.spec.ts`, `ruleEditingGating.spec.ts`, `proofread.spec.ts`, `readerEntry.spec.ts`, `SystemView.spec.ts`.
   - Coupling: `systemStore` modules and permission maps, `membershipStore`'s `selected_module_id`, `readerContextStore`'s session/device selection, and device-copy readability (`readOnly`/`canReadDraft`).
   - **Widened (05):** the non-reader surfaces now consume one capability read instead of combining `permissionsFor` with `readOnly` and the source projection. Ownership stayed here; this is the item-5 trigger handled by widening the existing projection, not a new seam. The pass-through `useAuthorization` composable is deleted.
   - Trigger: a second composition model (multiple active Modules) or the proposed richer permission model, or a non-reader surface that needs permissions without the content maps. Order: **last** — it is the reader-facing interface, so moving it churns every caller.
2. **Content kinds.**
   - Interface: `ContentKind`, `ContentMaps`, `ContentLoadFailures`, `LoadOptions`, `ContentKindAdapter`, `contentKindAdapters`, `rulesByModule`, `indexEntriesByModule`, `gameDataByModule`, `fetchRules`, `fetchIndexEntries`, `fetchGameData`, `fetchMissingModules`.
   - Callers: `stores/readerEntry.ts`, `stores/proofread.ts`, `useRetrofix`, `useVersionStatus`, System/Module detail views, Rule/Index search, SOP surface and `SystemView`.
   - Tests: `content-kind-loader.spec.ts`, `content-cache-first.spec.ts`, `content-manifest.spec.ts`, `content.spec.ts`, `content-comparison.spec.ts`, `draft-content-cache.spec.ts`, `automatic-released-cache.spec.ts`, `symmetric-cached-reading.spec.ts`, `cacheStore.spec.ts`. Every content-store, view, and component suite installs the shared fake content source (`src/__tests__/helpers/fakeContentSource.ts`) at `useApi`, `request`, and `cacheStore.getCachedSourceContent`; they seed server/device content, writes, deferred reads, and sync outcomes, then assert the store's outputs, failures, and answering source instead of writing content maps. The view suites are `SystemView.spec.ts`, `sopSurface.spec.ts`, `offline-browsing-context.spec.ts`, `offline-content.spec.ts`, `SystemHeader.spec.ts`, `ruleContent.spec.ts`, `ruleLinkStates.spec.ts`, `globalSearchOverlay.spec.ts`, `bookmarks.spec.ts`, `proofread.spec.ts`, `DeleteRuleDialog.spec.ts`, and the Create/Edit dialog specs. The fake is also the single home for System/Module/Rule/Index/manifest/membership fixtures, request mocks, and route stubs; the duplicate `contentMutationFixtures.ts` is deleted. `cacheStore.spec.ts` stays on the real cache store because it verifies its own persistence seam, not the content store.
   - Coupling: `cacheStore` source records, the reader session signal, device-only Modules, the manifest URLs, and `effectiveViewMode`.
   - **Done (12, 04):** one source-aware loader plus per-kind adapters, both backed by the one saved-source read. The per-Module maps remain here; split again only if a fourth kind or a non-reader consumer needs its own adapter.
3. **Device-copy lifecycle.**
   - Interface: `manifestByModule`, `manifestLoadFailed`, `hasReleasedContent`, `hasContentLoadFailures`, `hasGameDataLoadFailure`, `effectiveViewMode`, `switchViewMode`, `viewSwitching`, `canSwitchView`, `draftSourceAvailable`, `releaseSourceAvailable`, `selectedSourceMissing`, `draftSessionActive`, `cachedDraftModuleIds`, `hasCachedDraft`, `canReadDraft`, `usesDraftContent`, `contentModeFor`, `draftAccessUnverified`, `isUnavailable`, `canReadInCurrentMode`, `isRuleAvailable`, `initializeSourceMode`, `loadDeviceCopy`, `loadCachedManifest`, `fetchManifest`, `reloadReleasedContent`, `syncOfflineCopy`, `offlineSyncError`, `offlineSyncInProgress`, `deviceCopyStale`, `markDeviceCopyStale`, `clearOfflineSyncError`, `hasLoadedContent`, `releaseViewEmpty`, `clear`.
   - Callers: `stores/readerEntry.ts`, `stores/cacheStore.ts`, `stores/bookmarks.ts`, `views/SystemView.vue`, `SystemHeader`, `OfflineBanner`, `RuleDetailChildren`, `useVersionStatus`.
   - Tests: `offline-content.spec.ts`, `offline-browsing-context.spec.ts`, `automatic-released-cache.spec.ts`, `symmetric-cached-reading.spec.ts`, `draft-content-cache.spec.ts`, `source-switch-transaction.spec.ts`, `content-manifest.spec.ts`, `readerEntry.spec.ts`, `cacheStore.spec.ts`.
   - Coupling: IndexedDB via `cacheStore`, `readerContextStore`'s source choice, `readerSession`'s sync/stale state, device-only Modules, the content maps and kind loader, and `readerEntry`'s ordering.
   - Trigger: the next storage-backed reader capability that is not content refresh (for example the deferred Rule-image prefetch) or a second consumer of source/copy state. Then extract a `deviceCopy` seam owning manifest, availability, and sync; today a new seam would only forward to `cacheStore`/`readerSession`/`readerEntry`. Order: **after editor mutations**.
4. **Trees and Rule-reference policy.**
   - Interface: `childrenMap`, `ruleDepths`, `flattenedRulesByModule`, `resolveRuleReference`, `ruleReferenceState`, `ruleModuleSlug`, `hasRuleReference`.
   - Callers: `RuleDetailView`, `LeftPanelContent`, `RuleTreeNode`, `RuleTocView`, `RuleDetailChildren`, `EditRuleDialog`, `DeleteRuleDialog`, `useRuleLinkTargets` (the reader, popup, and search link seam), `IndexEntryResult`, `RuleSearchInput`, `SystemView`. Rule-link rendering goes through the `useRuleContentRenderer`/`RuleContent` seam, which owns the `ruleReferenceState` + Module-context pairing. Rule-link delegation reads DOM targets and resolves them only in `useRuleLinkTargets`.
   - Tests: `ruleTree.spec.ts`, `ruleReferences.spec.ts`, `ruleReferenceResolver.spec.ts`, `ruleLinkStates.spec.ts`, plus the thin tree projections in `content.spec.ts`.
   - Coupling: every loaded Rule for reference lookup; `rulesByModule` for the tree; Module/slug and load-failure lookups for link states.
   - **Done (16, 18):** resolver precedence lives in `@/lib/ruleReferences`, the forest in `@/lib/ruleTree`, and `content.ts` only supplies the resolver lookup and projects the three tree views. Extract further only when a tree or link consumer outside the reader needs the same result.
5. **Editor mutations.**
   - Interface: `updateRule`, `updateIndexEntry`, `amendReleasedRule`, `deleteRule`, `reclassifyDraftChange`, `fetchLint`, `refreshContent`, `fetchRuleComparison`. The write path itself is the extracted seam `createContentMutations` (`@/lib/contentMutations`): `editRule`, `editIndexEntry`, `deleteRule`, plus the pure `locateAndReplace` and `removeRuleSubtree` rules. Request bodies come from `buildRuleUpdateRequest` / `buildIndexEntryUpdateRequest` (`@/lib/contentEditPayloads`), and the parent picker from `useParentSelection` + `ParentPicker`.
   - Callers: `EditRuleDialog`, `EditIndexEntryDialog`, `DeleteRuleDialog`, `useRetrofix`/`RetrofixDialog`, `useDraftReview`, `useBrokenLinks`, `ModuleDetailView`, `SystemDetailView`.
   - Tests: `contentMutations.spec.ts` (the seam and both pure rules), `content-rule-actions.spec.ts`, `content-comparison.spec.ts`, `content-mutation-cache.spec.ts` (live and saved copy agree after a source switch), `EditRuleDialog.spec.ts` / `EditIndexEntryDialog.spec.ts` (the dialogs drive the seam and assert live content plus saved copy), `content.spec.ts` (classification PATCH), `useDraftReview.spec.ts`, `ruleEditingGating.spec.ts`, `DeleteRuleDialog.spec.ts`.
   - Coupling: `readOnly` and Draft permission, the per-Module maps, the saved-copy patch via `cacheStore.updateCachedSourceItems`, and the manifest revision for comparisons.
   - **Done (08, 09):** one mutation path locates the entity by stable id, applies the change, and mirrors it to the saved copy. `locateAndReplace` serves Rule and Index-entry edits; `removeRuleSubtree` is the one removal rule (reparent or recursive) for both the loaded content and the saved copy. Callers pass a Module id, an entity id, and an edit or delete mode instead of the entity. The loaded content only changes when the reader displays the written source, so a Draft write cannot leak into a displayed Released snapshot; a Released amendment updates the displayed Released Rule through the stable-id `liveId`, and the saved copy is always patched after the successful write. Ticket 09 moved the remaining caller work: one Rule payload builder shared by the dialogs and retrofix, a parallel Index builder, the shared parent picker, the dialog seam specs, and `useDraftReview`'s classification write.
   - Trigger: a second write path (bulk reparent/move or batch editing) or another caller updating a Rule in place.

## `cacheStore`

File: `frontend/src/stores/cacheStore.ts`

Backed by IndexedDB via `frontend/src/lib/idb.ts` (see "Content Tiers And Offline Caching" in `flows.md`).

- `cachedSystems` — registry of cached systems (`CachedSystemMeta[]`), loaded on boot. Each entry records `cachedReleases` (Module id → `version_id`), `cachedRevisions` (Module id → `revision`), and `cachedDraftModules` (Module ids with a saved Draft copy); older entries without revisions fall back to the cached manifest, and older Draft records are detected from the `draftContent` store. A Draft-only System has an entry with `cachedDraftModules` and no Released content.
- `pinInProgress`, `bytesUsed`, `quota` — pin state and storage accounting.
- `isCached(systemId)`, `loadRegistry()`, `estimateStorage()`, `pinSystem(systemId)`, `unpinSystem(systemId)`.
- `syncSystem(systemId, targets, signal?)` — automatic Released maintenance used when a signed-in reader opens a system. `targets` lists each released Module the current account may fetch and its manifest `version_id`/`revision`. It pins an uncached system, repairs a device copy missing any target Module/content, refreshes one whose target version or revision changed (`'pinned'`), or returns `'up-to-date'`. Completeness comes from the device copy, not a deduplicated version-label string, so a newly readable Module is cached even when it shares another Module's version label. It never touches other cached systems.
- `syncDraftSystem(systemId, moduleIds, signal?)` — Draft maintenance for every Module the account may read Draft. It fetches Rules, Index, and game data per Module through the shared `draftCollectionUrl` (the same Draft route the reader's adapters use), writes every successful Module to the separate `draftContent` store in one transaction, and returns `'pinned'`, `'partial'`, `'no-content'`, or `'request-failed'`. `partial` means some Modules were written while at least one failed; a failed Module keeps its earlier Draft records, Released records are never touched, and the caller keeps the failure banner visible while adopting the successful copies.
- `recordDraftSystemCopy(systemId, system, modules, draftModuleIds)` — records a Draft-only (or mixed) device copy after a successful refresh: writes reopenable System/Module metadata and merges `cachedDraftModules` into the registry without clearing Released metadata or device-only read rights.
- `getCachedSystem()`, `getCachedSystemMeta()`, `getCachedManifest()`, `getCachedSourceContent(systemId, moduleId, source, kind)` — offline reads. The source-aware accessor returns `{ items, versionId, cachedAt }` and hides the physical Draft/Released stores; Draft and Released records remain separate and are never served as one another.
- `updateCachedSourceItems(systemId, moduleId, source, kind, mutate, { expectedVersionId? })` — patches one saved record in place after a successful mutation so a source switch shows the change without a network refresh. It no-ops when the record is absent, preserves the record envelope, and skips a Released record cached from another version.
- `pinSystem()` returns a `PinOutcome` (`'pinned'`, `'skipped'`, `'request-failed'`, or `'no-content'`) instead of resolving silently. It caches every readable released Module, including inactive Modules. When a different account has narrower access, it merges the current Module metadata over the existing cached Modules, keeps previously cached Modules/readability/content, and only fetches what the current account may read. Content-download/storage/write failures throw and are surfaced by `SystemView`; records are written in one IndexedDB transaction, so a failed refresh leaves the previous device copy intact. It pre-checks storage quota and records a `meta` entry only after success.
- There is no manual “make available offline” action; opening a system signed in and online maintains its copy automatically. `CachedSystemsScreen` still allows removing a device copy.

## `readerContextStore`

File: `frontend/src/stores/readerContext.ts`

Device-local reading context backed by localStorage (`reader.context`), keyed by System id.

- Keeps the saved device context (last selected Module, last selected content source, saved Rule bookmarks, and saved SOP hidden topics) plus the context the current reader session started with.
- A signed-in online session starts from the account membership; a signed-out or offline session starts from the saved device copy. Later membership fetches do not reset the session. An explicit Module selection, source change, bookmark change, or SOP topic change/Reset updates the session and the saved device copy; offline SOP topic selection is restored from this device copy.
- It never performs server requests. Signing out or switching accounts ends the session but leaves the saved device copy; the shared device cache is not account-namespaced.

## `readerSessionStore`

File: `frontend/src/stores/readerSession.ts`

- Owns the one active reader session. Its `AbortController` is the single staleness identity — no handle or id is exported. `open(systemId)` starts a new generation, aborts the previous controller, resets session UI state, and sets `loading`. `end()` aborts and resets without clearing loaded content.
- `run(systemId, mode, operation)` reuses the active session for the System or opens one when needed, and hands the operation a `ReaderRunContext`: the request `AbortSignal`, `isCurrent()`, and guarded `ready` / `markStale` / `clearStale` / `reportSyncError` / `clearSyncError`. The mode decides the one UI flag the run owns while its session stays current (`open` → `loading`, `switch` → `switching`, `sync` → `syncing`, `background` → none). A superseded run resolves to `undefined` instead of returning a late value; deliberate cancellation is dropped while real errors rethrow for a current session. Nested runs for the same System share the session and its one signal.
- Background work never takes over another System's draft reader: if a session for a different System is active, a `background` run resolves to `undefined` without opening a session or resetting UI state. Only `open`, `switch`, or `sync` may replace the active session; all modes start one when none exists.
- The context's guarded methods are the only way to report session UI state. `loading`, `switching`, `syncing`, `stale`, and `syncError` remain readable by the UI but callers cannot write them.
- Opening another System or ending the reader aborts Axios/`useApi`, manifest, cache-sync, source-switch, and proofreading requests. Late requests and late IndexedDB reads are discarded inside the session under the same rule; content loaders use the context's guarded current check only where they must stop mid-flight. Only operations may start a session or replace it; stray background refreshes for a System that is not open are dropped so they can never abort or reset the draft reader.

## `readerEntryStore`

File: `frontend/src/stores/readerEntry.ts`

The one operation that opens a System for reading. `SystemView` calls `enter(systemId)` on mount and on a direct URL System change, and `enter(systemId, { retry: true })` for both explicit Retry buttons; it no longer coordinates system entry, manifest loading, cache sync, source initialization, or proofreading itself.

- Ordering: starts (or reuses, for a retry) the reader session, unloads the previous System's content/history/proofread state only when actually switching Systems, hydrates a complete device copy and shows it before any network work, restores the saved source, and expands the loaded Modules. Its own `run` context is used only for the supersession guard; every store operation is called without a context and opens its own run.
- A first online visit enters the System, fetches the manifest, initializes the source, waits for missing readable Modules, adopts what loaded, and loads proofreading status. Device-copy maintenance (`syncOfflineCopy`) continues in the background without blocking the first read.
- When a device copy was shown, the server refresh runs in the background and adopts only successfully written content (`syncOfflineCopy` then `reloadReleasedContent`, plus the Draft refresh inside `syncOfflineCopy`). A failed refresh keeps the shown copy and its banner.
- Signed-out and offline readers (`contentStore.readOnly`) never download or update content; they use the device copy only, and the reader stays contentless when there is none.
- Retry reuses the open session and loaded reader, so an open Draft session, its editor, and unsaved input survive. It retries missing content and the device-copy refresh from the current failed state without duplicating the sequence.
- `enter()` resolves with no result once the reader is readable: it exposes no status. The view derives loading, the signed-out/offline limits, every failure banner, and the stale-copy notice from the content and System state the entry leaves behind. Only the newest entry operation and the active session may still write session state, so a superseded System can never report over the open one. A failed Module-metadata load leaves an opened System with no Modules, and a first visit with no copy leaves no opened System.
- Reconnect alone never retries: no polling, no version checks, no content fetches.

## `proofreadStore`

File: `frontend/src/stores/proofread.ts`

- `statusMap` — per-entity `{ count, me }` proofread counts; `threshold` — the system's proofread threshold.
- `canProofread` — true when online and at least one module grants `content.proofread`; delegates to `contentStore.canProofreadAnyModule` so the permission/read-only conjunction lives in one place.
- `fetchStatus(systemId)`, `record(entityType, entityId)`, `remove(entityType, entityId)`; `remove()` re-fetches status from the server after a successful delete (server-authoritative).
- `needsProofreading` derives the "needs proofreading" list from Rules and Index entries only. SOP, retired table, vehicle, and ordnance game data are not listed and expose no proofread UI or navigation; backend game-datum proofread support remains for the later redesign. `countFor()`, `isDone()`, `hasMarked()` derive the per-entity proofread state.
- UI: `frontend/src/components/systems/ProofreadToggle.vue` (per-entity mark/remove button) and `frontend/src/components/systems/ProofreadDialog.vue` (needs-proofreading list opened from the System ▾ menu).

## Smaller Supporting Stores

- `bookmarks.ts`: persists Rule bookmarks (`rule`) into membership config via `PATCH /me/memberships/{system}`. Each entry carries a `mode` (`draft` | `release`), derived from the target module's real source at creation, plus display (`label`, `sublabel`) snapshots. `resolvedBookmarks` is one list ordered by rule number and marks Draft entries. `BookmarksTab` opens an entry through `switchViewMode(entry.mode, { openRule })` and navigates with the outcome's translated `ruleId` only when `ok`; it never sets source state or checks availability itself. `isBookmarked` / `addBookmark` / `removeBookmark` are mode-aware. The active reader session's list is shown first, then the current membership, then the device `readerContext` copy. A read-only reader sees earlier bookmarks but cannot add or remove them, and entries from the other source or with missing cached content stay visible and disabled rather than switching sources. A mutation uses the current account's server bookmark list (never a stale membership or the device list) and updates the session/device copy explicitly only after success.
- `history.ts`: in-memory per-system recent rule history in one newest-first list, with per-mode caps of 20 and a Draft marker; cleared on system exit. `HistoryTab` opens an entry through the same switch outcome and navigates only after it commits.
- `appSettings.ts`: localStorage-backed acronym popup toggle, theme hue, sidebar pin state, and SOP-panel pin state.
- `leftPanel.ts`, `shortcut.ts`: UI shell state — left-panel tab, module/rule expansion, focus, session-local panel open state, the remembered `panelWidth` shared by the docked panel and overlay, and the remembered Tree `treeScrollTop` shared by both surfaces; a pinned panel (`appSettings.sidebarPinned`) starts open on mount/reload; the hovering overlay's pin control pins it, while closing a pinned panel from the top-bar toggle unpins it (reopening is docked on wide screens or hovering on narrow ones). `openToTab()` opens the panel to the requested tab, `toggleTab()` closes the panel when that tab is already open and visible (otherwise opens/switches to it), and `closeOverlay()` dismisses only the narrow-screen overlay after navigation. `highlightRule()` flashes a tree node for 2 seconds after "Show in tree", resetting the timer on repeated triggers. `shortcut.ts` also owns the Super-Search overlay flag. `modalCount` counts every open dialog (the shared dialog mechanics increments it via `useModalShortcutGuard`, including a discard confirmation on top of a form dialog), and `shortcutsBlocked` is true while any dialog or the search overlay is open. Only the visible panel surface consumes a Tree focus request (the hidden docked copy ignores it while the panel is closed or the overlay is open).
- `gameDataPanel.ts`: in-memory per-SOP viewer state (`searchQuery`, `expandedSections`, `expandedGroups`, `scrollTop`) keyed by SOP id, so search/phase expansion, topic-group expansion in the settings popover, and the SOP scroll offset survive closing and reopening the surface in the same session but reset on reload. `SopSurface` supplies it to `SequenceOfPlay` through the optional `SopViewerState` prop. The store also owns the session-local SOP surface open state (`sopOpen`, `toggleSop()`) and the derived `sopModalOpen` flag used to let the global `s` shortcut close its own full-screen modal; a pinned panel (`appSettings.sopPanelPinned`) starts open when `SystemView` mounts, while closing it does not clear the pin preference.
- `interaction.ts`: shared popup state (rule/range/acronym) plus the one Rule-link navigation registration — `registerNavigation({ navigateRule, navigateRange })` returns a disposer, and `navigateRule`/`navigateRange` hide the popup before invoking the registered outcome. Link reading and resolution stay in `useRuleLinkTargets`; see "Rule Popup System" in `ui-shell.md`.
- `memberManagement.ts`: member management dialog state.

Retired standalone Tool stores (`toolModal`, `unitBrowser`, `unitSelection`, `formationManager`) are archived in `frontend/archive/standalone-tools/src/stores/`. Retired table helpers, feature flag, and toolbar overflow code are archived in `frontend/archive/standalone-tables/`.

## Key Files

- Boot and auth state: `frontend/src/stores/auth.ts`
- System/module lifecycle: `frontend/src/stores/system.ts`
- Membership and reader state: `frontend/src/stores/membership.ts`
- Device reader context: `frontend/src/stores/readerContext.ts`
- Composition and content: `frontend/src/stores/content.ts`
- Rule tree forest: `frontend/src/lib/ruleTree.ts`; Rule-reference policy: `frontend/src/lib/ruleReferences.ts`
- Content mutation path: `frontend/src/lib/contentMutations.ts`; update bodies: `frontend/src/lib/contentEditPayloads.ts`
- Editing parent picker: `frontend/src/composables/useParentSelection.ts`, `frontend/src/components/systems/ParentPicker.vue`
- Reader entry operation: `frontend/src/stores/readerEntry.ts`
- Reader session identity: `frontend/src/stores/readerSession.ts`
- Offline cache: `frontend/src/stores/cacheStore.ts`, `frontend/src/lib/idb.ts`
- Proofread: `frontend/src/stores/proofread.ts`
- Bookmarks/history: `frontend/src/stores/bookmarks.ts`, `frontend/src/stores/history.ts`
- Modal/UI state: `frontend/src/stores/gameDataPanel.ts`, `frontend/src/components/game-data/SopSurface.vue`
- Popups and interaction: `frontend/src/stores/interaction.ts`
