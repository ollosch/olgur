# Frontend — Stores

> **LLM REFERENCE — terse by design.** Human tutorial: `docs/developer-guide/` (temporary). If the two disagree, the code wins; correct this file.

This file is the read-first map of every Pinia store in `frontend/src/stores/`. It complements `types.md`, `flows.md`, and `ui-shell.md`.

Pinia 4.0.3 setup stores hold almost all domain and UI state.

## `authStore`

File: `frontend/src/stores/auth.ts`

- Holds the authenticated `user` in memory.
- Calls `/login`, `/register`, `/logout`, `/me`, `/forgot-password`, `/reset-password`, and full verify-email URLs.
- Exposes `loading` and `errors` from its `useApi()` instance.

## `systemStore`

File: `frontend/src/stores/system.ts`

Owns:

- `systems`
- `modulesBySystem`
- `currentSystem`
- `modules` — computed shortcut for the current system's modules

Key behaviors:

- `init()` loads systems (memberships and subscriptions are loaded by `membershipStore`).
- `enterSystem(systemId)` loads the system record and its modules (from the cache when offline).
- `exitSystem()` clears the current system context.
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
- `updateMembership(systemId, config)` — `PATCH /me/memberships/{system}` with the given config object, then stores the response.
- `selectModule(systemId, moduleId | null)` — persists the "currently played" module as `selected_module_id`; `null` clears the selection (browsing becomes Core-only). Drives `contentStore`'s composition model.

## `contentStore`

File: `frontend/src/stores/content.ts`

Owns:

- `rulesByModule`
- `indexEntriesByModule`
- `gameDataByModule`
- `manifestByModule` — version manifest keyed by module ID, loaded on system entry; contains `version_id`, `version_string`, `released_at`, `revision`, and versioned content API URLs
- `viewMode` (`'draft' | 'release'`, default `'draft'`) — whether editable admins/editors read live draft content or the latest released snapshot

Derived state (composition model):

- `selectedModuleId` — the `selected_module_id` from the current membership config, or `null`.
- `coreModule` — the system's single core module (`is_core`), or undefined if none exists.
- `activeModules` — the browsing/search scope: core first, then the selected module if `selected_module_id` is set (even if unavailable). With no selection the reader is **Core-only**. Core is always first.
- `readableModules` — every module the current user can read in the current source mode, including inactive modules. System entry loads all of them so cross-module Rule links resolve without changing the selection.
- `fetchMissingModules()` tracks missing Rules, Index, and game data independently, so a Module whose Rules loaded but Index/game data failed is retried and never treated as complete.
- `singularModule` — the ONE module for singular game-data surfaces: the selected module if set, else core. The Index separately combines Core and selected Module entries.
- `globalRuleNumbers` — the system's `config.global_rule_numbers` flag; drives both link resolution and flat (header-less) tree rendering.
- `flatRootRules` — top-level rules across the active modules, ordered module-first (core, then non-core by `sort_order`) then by `sort_order`; used only by `global_rule_numbers` systems to render one flat tree.
- `allRules`, `allGameData` — flattened over `activeModules`.
- `allIndexEntries` — core plus the singular module (deduped), so the system index stays visible when an expansion module is selected. `singularGameData` — from `singularModule` only; `SopModal` independently falls back to Core.
- `allLoadedRules`, `rulesById`, `rulesByNumber`, and `rulesByModuleNumber` cover all loaded Rules, including inactive Modules. `moduleBySlug` covers System metadata; `moduleById`, `gameDataById`, `indexEntriesById`, and `indexEntriesByTerm` cover the active reading scope. `indexEntriesByTerm` returns every matching entry (duplicate terms are not collapsed), and the Index labels matching terms with their source Module when the same term appears in more than one Module.
- `resolveRuleReference(number, { moduleSlug?, moduleId? })` resolves bare links in the owning module (or system-wide when `globalRuleNumbers`) and qualified `slug:number` / `{{L:slug:n}}` links in the named module. `hasRuleReference` checks both endpoints of a range.
- `ruleReferenceState(ref, { moduleSlug?, moduleId? })` classifies a rendered link as `active`, `inactive` (readable but unselected module), `unavailable` (does not resolve), `error` (a readable module's rules failed to load), or `ambiguous` (a global number has multiple targets). Global numbers are matched case-insensitively for ambiguity/navigation, mirroring the backend's case handling; the frontend does not claim to reproduce MariaDB's full accent-insensitive collation. `renderContent` uses it for link styling and disablement.
- `hasContentLoadFailures` flags content-load failures globally. `hasGameDataLoadFailure(moduleId)` includes failed Release manifests, so `SopModal` distinguishes failure from absence and warns when showing cached content.
- `usesLiveContent(moduleId)`, `contentModeFor(moduleId)`, `effectiveViewMode`, `hasReleasedContent(moduleId)`, `isRuleAvailable` / `isGameDatumAvailable` / `isBookmarkTargetAvailable` decide whether the current source is live draft or released and whether a bookmark target is resolvable.
- `switchViewMode(mode)` is the UI-facing async mode switch: it sets `viewMode`, restores the cached source, and loads missing content for all readable modules. `setViewMode(mode)` only sets the flag and is used by tests. Both sources are cached per system session; release cache entries are invalidated when the manifest version/revision changes, and `refreshContent` or system exit clears both caches. `viewSwitching` exposes the in-flight state so the rule view can show a loading state instead of "not found".
- `childrenMap` / `ruleDepths` compute `rule.depth` client-side; `flattenedRulesByModule` provides depth-first order per module.
- `visibleIndexEntryIds` hides empty index branches unless they or their descendants have content; broken Rule references remain visible as disabled links.
- `canSwitchView` — true when any System module has `content.view_live`; gates the Draft/Release toggle. Ordinary subscribers stay in Release mode. `releaseViewEmpty` — true on the Release view when no active module has manifest content.
- `liveSessionActive` — records that the current Draft/Live session was opened online. A temporary disconnect keeps it active in memory; a cold offline entry without one falls back to Released cache. `SystemView.reconnect()` retries missing content without clearing that Live session, preserving open editor state.

Content source and mode switching:

- `setViewMode(mode)` flips between draft and release. In `draft` mode, only modules with `content.view_live` are readable and fetch from the standard REST endpoints; in `release` mode, only modules with `content.view_released` are readable and fetch released content from manifest URLs. The main reader never mixes sources in one mode.
- Released reads are cache-first and version-aware: the cached `version_id` is compared against the manifest's current `version_id`, serving IndexedDB on a match and the network otherwise. Released reads also null-guard `manifestEntry.content` before fetching.
- Released content is re-keyed by stable live ids via shared `normalizeRules` / `normalizeIndexEntries` / `normalizeGameData` helpers, which map each snapshot `id` to its `rule_id` / `index_entry_id` / `game_datum_id` and remap `parent_id` from snapshot ids to live ids — keeping bookmarks, history, proofreads, and the `*ById` lookups consistent across draft/release/offline.
- `refreshContent()` clears per-module content, bumps a monotonic `refreshSeq` token (discarding in-flight fetches from an earlier mode), then fans out re-fetches via `Promise.allSettled`.

Rule editor operations:

- `deleteRule()` — delete a rule with `re_parent` (default) or `recursive` mode.
- `fetchLint()` — load the system's broken-link lint results; `refreshContent()` re-fetches rules/index after a mutation.

## `cacheStore`

File: `frontend/src/stores/cacheStore.ts`

Backed by IndexedDB via `frontend/src/lib/idb.ts` (see "Content Tiers And Offline Caching" in `flows.md`).

- `cachedSystems` — registry of pinned systems (`CachedSystemMeta[]`), loaded on boot.
- `pinInProgress`, `bytesUsed`, `quota` — pin state and storage accounting.
- `isCached(systemId)`, `loadRegistry()`, `estimateStorage()`, `pinSystem(systemId)`, `unpinSystem(systemId)`.
- `getCachedSystem()`, `getCachedManifest()`, `getCachedContent()` — offline reads.
- `pinSystem()` returns a `PinOutcome` (`'pinned'`, `'skipped'`, `'request-failed'`, or `'no-content'`) instead of resolving silently. Content-download/storage/write failures throw and toast in `PinSystemControl`; write failures roll back records already written. It pre-checks storage quota and records a `meta` entry only after success.

## `proofreadStore`

File: `frontend/src/stores/proofread.ts`

- `statusMap` — per-entity `{ count, me }` proofread counts; `threshold` — the system's proofread threshold.
- `canProofread` — true when online and at least one module grants `content.proofread`.
- `fetchStatus(systemId)`, `record(entityType, entityId)`, `remove(entityType, entityId)`; `remove()` re-fetches status from the server after a successful delete (server-authoritative).
- `countFor()`, `isDone()`, `hasMarked()`, `needsProofreading` — derive the per-entity proofread state and the "needs proofreading" list.
- UI: `frontend/src/components/systems/ProofreadToggle.vue` (per-entity mark/remove button) and `frontend/src/components/systems/ProofreadDialog.vue` (needs-proofreading list opened from the System ▾ menu).

## `formationManagerStore`

File: `frontend/src/stores/formationManager.ts`

Local-first state for the BCS Formation Manager. Scenarios are persisted in IndexedDB (`scenarios` + the `scenarioMeta` last-opened key), so the tool works fully offline and supports JSON export/import. It holds the saved scenario library, the open scenario, and the selected formation shown in the detail panel.

- `createNewScenario(name, activeIds)` snapshots the bundled Arracourt formation charts; selected formations start `in_game`, all others start `reserve`.
- Mutations cover unit steps (0 minimum, no maximum), Prepared Defense, complete MSR, a Done toggle (with a toolbar Clear Done action), multiple support units picked from free Independent units first, then the formation's own units (with their step controls; a unit already supporting another formation cannot be reassigned), artillery points (0–5), fatigue (Fresh/0–4), and formation status transitions between `reserve`, `in_game`, and `dead_pool`.
- A unit with 0 steps is dead; when every unit in a formation reaches 0 steps, the formation moves to the Dead Pool automatically. Rebuilding a destroyed formation restores its units to starting steps.
- Every mutation debounces an IndexedDB write; `flushSave()` forces it immediately. Dead Pool rebuilds keep current unit steps and state unless the formation was destroyed (all units at 0), in which case rebuilding restores starting steps.
- `exportScenario(id)` and `importScenario(contents)` move scenarios as `.formation.json` files; an import whose id already exists receives a new id.

## Smaller Supporting Stores

- `bookmarks.ts`: persists polymorphic bookmarks (`rule` | `table` | `unit`) into membership config via `PATCH /me/memberships/{system}`. Each entry carries a `mode` (`draft` | `release`), derived from the target module's real source at creation, plus display (`label`, `sublabel`) snapshots. `resolvedBookmarks` is one list ordered by rule number/name and marks Draft entries; `availableBookmarks` feeds the toolbar with the current source only. Entries from the other mode are clickable and switch the view first. `isBookmarked` / `addBookmark` / `removeBookmark` are type- and mode-aware.
- `history.ts`: in-memory per-system recent rule history in one newest-first list, with per-mode caps of 20 and a Draft marker; cleared on system exit.
- `appSettings.ts`: localStorage-backed acronym popup toggle, theme hue, and sidebar pin state.
- `leftPanel.ts`, `shortcut.ts`: UI shell state — left-panel tab, module/rule expansion, focus; `shortcut.ts` also owns the Super-Search overlay flag.
- `gameDataModal.ts`: full-screen game-data modal state — `sopOpen`, `tableBrowserOpen`, `selectedTableId`; `openSop`/`closeSop`, `openTableBrowser`/`closeTableBrowser`, `selectTable(id)`.
- `toolModal.ts`: full-screen tool modal state — `isOpen`, `activeToolId`; `open(toolId)`/`close()`.
- `gameDataPanel.ts`: per-record game-data UI state (active SOP/table id, SOP expand/collapse + search) so it survives a modal close/reopen.
- `unitBrowser.ts`: Unit Data browser search/filter/selection state, so it survives the tool modal closing.
- `unitSelection.ts`: temporary handoff when global search opens a vehicle or ordnance entry in the tool modal (`UnitDataTab` consumes the pending unit on mount).
- `interaction.ts`: shared popup state (rule/range/acronym) and navigation handlers; see "Rule Popup System" in `ui-shell.md`.
- `memberManagement.ts`: member management dialog state.

## Key Files

- Boot and auth state: `frontend/src/stores/auth.ts`
- System/module lifecycle: `frontend/src/stores/system.ts`
- Membership and reader state: `frontend/src/stores/membership.ts`
- Composition and content: `frontend/src/stores/content.ts`
- Offline cache: `frontend/src/stores/cacheStore.ts`, `frontend/src/lib/idb.ts`
- Proofread: `frontend/src/stores/proofread.ts`
- Bookmarks/history: `frontend/src/stores/bookmarks.ts`, `frontend/src/stores/history.ts`
- Modal/UI state: `frontend/src/stores/gameDataModal.ts`, `frontend/src/stores/toolModal.ts`, `frontend/src/stores/gameDataPanel.ts`, `frontend/src/stores/unitBrowser.ts`
- Popups and interaction: `frontend/src/stores/interaction.ts`
