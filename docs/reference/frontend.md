# Olgur Frontend Reference

> **LLM REFERENCE — terse by design.** Human tutorial: `docs/developer-guide/` (temporary). If the two disagree, the code wins; correct this file.

This file is the entry point into the read-first documentation for `frontend/`. It is designed for LLMs that need the current SPA structure, state flow, and non-obvious UI behavior without scanning every Vue component first.

The documentation is split across this index and four focused maps in `docs/reference/frontend/`. Read the relevant map for the area you are about to change; do not read all of them at once.

## Snapshot

- Vue 3.5.42 SPA with TypeScript 5.9.3 and Vite 8.2.2.
- Cookie/session auth against the Laravel API. No bearer tokens.
- Main logged-in experience is a persistent reading workspace for one system at a time.
- Primary shell: left navigation panel, center content, and a top toolbar that opens the real Sequence of Play surface — a docked right panel strictly above 1500px or whenever pinned, and a full-screen modal at 1500px or narrower only when unpinned. The SOP button is hidden when neither the selected Module nor Core provides an SOP; the selected Module's SOP takes precedence over Core. Both reader panels are resizable with remembered widths and pin preferences. SOP and the minimal generic Table surface share one right-panel/modal tool surface (one tool open at a time; opening a Table replaces SOP and vice versa); a Tables toolbar button opens a searchable modal picker of active Tables.
- Pinia 4.0.3 setup stores hold almost all domain and UI state.

## Stack

- Framework: `vue@^3.5.42`
- Router: `vue-router@^5`
- State: `pinia@^4`
- HTTP: `axios@^1`
- Forms: `vee-validate@^4`
- Styling: Tailwind CSS 4
- Headless UI: `reka-ui`
- Toasts: `vue-sonner`
- Tests: Vitest 4

Important environment variables:

| Variable | Meaning |
|---|---|
| `VITE_API_BASE_URL` | Axios base URL, defaults to `http://localhost/api` in `src/lib/http.ts` |
| `VITE_COOKIE_URL` | CSRF cookie endpoint used before auth mutations |
| `VITE_APP_DEBUG` | Enables extra `console.error` output in the global error handler |

## Document Map

| File | Covers |
|---|---|
| `docs/reference/frontend/types.md` | Domain types exposed to the frontend, and the authorization/permission vocabulary. |
| `docs/reference/frontend/stores.md` | Every Pinia store — auth, system, membership, content composition, reader entry and session, cache, proofread, bookmarks, modal/UI state. |
| `docs/reference/frontend/flows.md` | Boot and auth flow, HTTP and error handling, system session flow, content tiers and offline caching, connectivity, PWA, and the versioning workflow. |
| `docs/reference/frontend/ui-shell.md` | Route map and guards, root shell, left panel, top toolbar, responsive modals and panels, search/popups/content rendering, forms, and theming. |

## Current Non-Obvious Truths

- `authStore.user` is not persisted anywhere; reloads always re-bootstrap from `/me`.
- The active set (`activeModules`) scopes Rules, game data, search, and the Index to Core plus the selected Module. Index paths stay separate, and acronym popups show all matching active entries. `contentStore.activeSop` resolves the selected Module's SOP first and falls back to the Core module's SOP (null when neither has one); `SystemHeader` renders the SOP toolbar button only when `hasSop` is true. The real responsive surface renders the record through `SequenceOfPlay`, displays the game-data record `name` (imported from the SOP source JSON `title`), and remembers per-SOP search/expansion/scroll state in the in-memory `gameDataPanel` store for the session only. The reader stays mounted with its selection and scroll position.
- Active game-data surfaces are the responsive Sequence of Play and the minimal generic Table surface, both hosted by the one shared `ToolSurface` right-panel/modal shell. Only one tool is open at a time: opening a Table replaces an open SOP (`gameDataPanel.openTable` closes SOP) and opening SOP replaces an open Table (`toggleSop` clears the open table id), never two side-by-side panels. Tables resolve by slug across active Modules (`contentStore.activeTables`, selected Module overrides Core) and are searchable in the top-toolbar Tables picker modal (filter by name or slug); selecting one opens it in the shared tool surface and renders `GameTable` with generic `modifier_list` blocks (`ModifierListBlock`: title, column labels, entries, note markers via `TableNoteRefs`, presentation styles, and rule links through the Module-aware renderer) and generic `grid` blocks (`GridBlock`: multi-row sparse headers with row labels and `colspan` spans, stable column/row IDs, positional typed cells including multi-part `{ parts: [{ key, value, style?, refs? }] }` cells, row-level note refs/styles, note markers via `TableNoteRefs`, presentation styles, rule links, click-to-highlight row labels and columns across header cells/fillers and body cells, and responsive horizontal scrolling). The committed IFT source renders through these generic blocks, with the matrix, notes, IFT FP Modifiers, and IFT DRM kept separate and display-only; Ambush renders as a modifier list. Tables with contexts or picker metadata render generic interactive controls: `TableContextControls` renders choice enums and numeric inputs (bounded choice contexts such as `range-band` render a hex-range number input mapped to the matching choice), `TablePickerControl` renders inline manual toggles and `choice`/`quantity` controls plus signed contributions for picker-capable modifier entries and grid rows, and each picker-capable block shows its own signed selected total; entries/rows without picker metadata remain display-only. Picker state is ephemeral local `GameTable` state (`TablePickerState` from the pure `lib/tablePicker.ts` module), resets when the table closes, reopens, or switches records, and never persists in a store or storage. The committed To Hit source renders as one Table document with C3/C4 range-band grids and C5/C6 modifier lists plus a generic `TableHelperSummary` computed directly by the To Hit calculator in `lib/toHitHelper.ts` (with shared `lib/twoD6.ts` distribution/probability): it shows Basic TH#, C4 total, Modified TH#, C5/C6 DRM total, and raw `P(2d6 + DRM ≤ Modified TH#)` hit probability, with unavailable `—` states when a selected C3 combination has no part (e.g. Area with black). No per-table Vue components exist; final table navigation/bookmarks/proofreads remain out of scope (the toolbar Tables picker modal provides search). Vehicle and ordnance rows still arrive as game data and remain data only. Neither SOP nor tables have full-page routes, global-search results, proofreads, or proofread UI.
- All rendered text is strict Markdown (`markdown-it` with `html: false`) and sanitized with DOMPurify in `renderContent.ts`; raw HTML tags are escaped and displayed as literal text. Titles/labels use inline mode; rule content and index definitions use block mode.
- Bookmarks and history show one ordered list. Each entry records the source (`mode`) it was created from; Draft entries are badged so draft and released items are never confused. Bookmarks are creatable from draft content as well as released content. The content store exposes `usesDraftContent`, `contentModeFor`, `effectiveViewMode`, `hasReleasedContent`, and availability helpers for this. A device-local `readerContext` copy keeps the last selected Module, last selected content source, and bookmark list for signed-out and cold-offline readers; earlier bookmarks show read-only there, and entries from the other source or with missing cached content stay visible but disabled. An active reader session keeps its Module, source, and bookmark list when a membership response arrives after sign-in or reconnect; only explicit player actions update them.
- Both draft and released content are cached for the lifetime of the system session. Toggling Draft/Release restores the target source instead of re-fetching it; released cache entries are invalidated automatically when the module's manifest version/revision changes. An explicit System exit clears both in-memory caches; reconnect alone changes nothing. When released snapshots lack draft rule ids, switching modes re-resolves the open rule by its stable rule number and updates the route.
- Opening a System while signed in and online hydrates its device copy first, including inactive Modules, so a complete local copy renders before the network. The device's last selected source is restored; with no saved choice, Released is preferred when both sources are cached and otherwise the only cached source is used. The background refresh merges server metadata, marks denied/absent Modules device-only so their cached content stays readable without granting fetches or edits, and detects both new versions and same-version Back-edit revisions before adopting the refreshed copy. Device-only Modules never fall through to authenticated content fetches in Release; a missing or mismatched cached kind is a load failure, not an unavailable link. A failed or incomplete refresh leaves the saved copy and open content in place; a stale/saved-copy banner and a retryable failure banner report the state. There is no periodic version polling, and reconnect does not check versions; checks run on explicit System load/reopen and the failure Retry. Delayed responses from a System the reader has left are discarded. Signed-out and offline readers read either cached source, cannot request downloads or server-backed changes, and can still open Systems already cached on the device; they also restore the System's last selected Module and source and show earlier Rule bookmarks read-only. Opening one system never evicts another system's copy.
- Draft content is cached on the device too, in records separate from Released content, for every Module the account may read Draft including inactive Modules. A cached Draft copy is readable exactly like a cached Released copy; server Draft permission is needed only to download or update it. The source toggle reflects locally available sources, so a saved Draft can be opened and switched to while offline or signed out. Draft remains read-only without a verified signed-in Draft session; a revoked Draft permission leaves the saved copy visible with a saved-copy/access-unverified banner and never triggers a refresh or write. A missing selected source is reported rather than silently replaced by the other source; a missing Draft kind is never downloaded without `content.view_draft`. A Draft-only System gets its own device registry entry and cached-systems entry, and a partial Draft refresh keeps the failure banner visible while adopting the copies that succeeded. An already-open in-memory Draft session and its unsaved editor input survive a temporary disconnect, with no queued writes and no automatic retry.
- Offline routing is a whitelist: only `home` and cached-system routes are reachable. A signed-out guest online may also reach those device-local routes. Guest/auth/account screens are not reachable offline.
- The Release dialog reviews pending draft changes, requires a note per semantic group, and publishes with the reviewed `draft_revision`. Back-editing the latest released snapshot works in both Draft and Release modes via the wrench action.

## Read These Files First

- Boot and auth: `frontend/src/main.ts`, `frontend/src/stores/auth.ts`, `frontend/src/lib/http.ts`, `frontend/src/lib/globalErrorHandler.ts`, `frontend/src/composables/useApi.ts`
- Routing: `frontend/src/router/index.ts`, `frontend/src/router/auth.ts`
- System session flow: `frontend/src/views/SystemView.vue`, `frontend/src/stores/readerEntry.ts`, `frontend/src/stores/readerSession.ts`, `frontend/src/stores/system.ts`, `frontend/src/stores/content.ts`, `frontend/src/stores/membership.ts`
- Domain types: `frontend/src/types/domain.ts`
- Search and popup behavior: `frontend/src/components/GlobalSearchOverlay.vue`, `frontend/src/composables/useRuleDelegation.ts`, `frontend/src/components/RulePopupOverlay.vue`, `frontend/src/stores/interaction.ts`, `frontend/src/lib/renderContent.ts`, `frontend/src/lib/ruleReferences.ts`
- Bookmarks and history: `frontend/src/stores/bookmarks.ts`, `frontend/src/stores/history.ts`, `frontend/src/stores/readerContext.ts`
- Versioning and draft review: `frontend/src/components/systems/ReleaseVersionDialog.vue`, `frontend/src/composables/useDraftReview.ts`, `frontend/src/composables/useRetrofix.ts`, `frontend/src/components/versions/RetrofixDialog.vue`
- Settings and theming: `frontend/src/stores/appSettings.ts`, `frontend/src/views/AppSettingsView.vue`
- Offline cache and connectivity: `frontend/src/stores/cacheStore.ts`, `frontend/src/lib/idb.ts`, `frontend/src/composables/useOnline.ts`, `frontend/src/stores/proofread.ts`, `frontend/vite.config.ts`
- UI shell and guards: `frontend/src/components/systems/SystemHeader.vue`, `frontend/src/composables/useModalShortcutGuard.ts`
- Game data surfaces: `frontend/src/components/game-data/ToolSurface.vue`, `frontend/src/components/game-data/SopSurface.vue`, `frontend/src/components/game-data/SequenceOfPlay.vue`, `frontend/src/components/game-data/SopSettingsPopover.vue`, `frontend/src/components/game-data/SopNodes.vue`, `frontend/src/components/game-data/SopStepItem.vue`, `frontend/src/components/game-data/TablePickerDialog.vue`, `frontend/src/components/game-data/TableSurface.vue`, `frontend/src/components/game-data/GameTable.vue`, `frontend/src/components/game-data/ModifierListBlock.vue`, `frontend/src/components/game-data/GridBlock.vue`, `frontend/src/components/game-data/TableContextControls.vue`, `frontend/src/components/game-data/TablePickerControl.vue`, `frontend/src/components/game-data/TableHelperSummary.vue`, `frontend/src/components/game-data/TableNoteRefs.vue`, `frontend/src/components/game-data/BlockPickerTotal.vue`, `frontend/src/lib/sopContent.ts`, `frontend/src/lib/tableStyles.ts`, `frontend/src/lib/tablePicker.ts`, `frontend/src/lib/toHitHelper.ts`, `frontend/src/lib/twoD6.ts`, `frontend/src/types/sop.ts`, `frontend/src/types/table.ts`, `frontend/src/stores/gameDataPanel.ts`
- Rule editing and lint: `frontend/src/components/systems/DeleteRuleDialog.vue`, `frontend/src/components/systems/BrokenLinksDialog.vue`, `frontend/src/composables/useBrokenLinks.ts`
