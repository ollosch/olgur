# Frontend — Boot, Auth, Data Flow, And Offline

This file is the read-first map of how the app boots, how auth and errors flow, how content is loaded and versioned, and how offline caching works. It complements `stores.md`, `types.md`, and `ui-shell.md`.

Prose uses the glossary terms **Index entry**, **Game data**, and **Manifest**. Existing keys keep their documented technical encodings: content kind `index` / Draft collection route `/index-entries` (`indexEntriesByModule`) for Index entries, `game-data`/`gameData` (`gameDataByModule`) for Game data, and `manifestByModule` for the per-system Manifest. Importer and compiler inputs are not the Manifest; the importer input is an import manifest and local inputs are qualified (for example a formation roster manifest).

## Boot And Auth Flow

Main entrypoint: `frontend/src/main.ts`

Current boot order:

- Create app.
- Install Pinia.
- Install router.
- Register `globalErrorHandler` (`app.config.errorHandler`) and wire `setupUnhandledRejectionHandler()`.
- Initialize app settings.
- Mount app.
- `authStore.bootstrap()` (async, fire-and-forget; escaped failures forward to `globalErrorHandler`).
- `registerSW({ immediate: true })` registers the PWA service worker with `onNeedRefresh` / `onOfflineReady` toast prompts.

`authStore.bootstrap()` (in `frontend/src/stores/auth.ts`) runs:

- `fetchCsrfCookie()` — GETs the shared validated `CSRF_COOKIE_URL` from `frontend/src/lib/apiConfig.ts`; a `network` failure flips the app into offline mode.
- `fetchUser()` — a `network` failure also flips into offline mode; an `auth` failure just leaves the user logged out; any other (server) error shows an error toast and retries `fetchUser()` once before giving up.
- On offline, `useOnline().online.value = false`.
- `cacheStore.loadRegistry()` — loads the cached-system registry so the router guard can admit pinned systems while offline.
- If authenticated and online, `useSystemStore().init()`.
- `authStore.initialized = true` (always, even if an earlier step threw).

Important implications:

- Auth state lives only in memory in `authStore.user`.
- `VITE_API_BASE_URL` and `VITE_COOKIE_URL` resolve once in `frontend/src/lib/apiConfig.ts`: trailing slashes are trimmed from the API base, HTTP requests and media URLs share `API_BASE_URL`, and `CSRF_COOKIE_URL` must be an absolute `http`/`https` URL. Production builds fail clearly on missing, malformed, or mixed-content config; dev/test use documented localhost fallbacks.
- Router guards depend on `authStore.user`.
- The `beforeEach` guard waits for `authStore.initialized` before applying the shared access decision (`frontend/src/router/accessDecision.ts`), so the initial navigation always sees the real auth state.
- A network failure during bootstrap leaves `user` null but does NOT redirect to login; the app boots offline and may serve cached content.
- After login, `LoginView` passes the `redirect` query through `redirectAfterLogin` (`frontend/src/lib/sessionNavigation.ts`), which accepts only a string starting with a single leading `/` (not `//`, schemes, backslashes, whitespace, or control characters) and otherwise navigates to `{ name: 'home' }`. No unsanitized redirect query value reaches `router.push`.

## HTTP And Error Handling

### Axios Client

File: `frontend/src/lib/http.ts`

- `baseURL` is the shared normalized `API_BASE_URL` from `frontend/src/lib/apiConfig.ts` (no local fallback)
- `withCredentials: true`
- `withXSRFToken: true`
- JSON API requests only
- Normalizes failures into `ApiError` variants such as `auth`, `forbidden`, `conflict`, `validation`, and `network`

### `useApi()`

File: `frontend/src/composables/useApi.ts`

- Tracks `loading` with a concurrent request counter so it only flips false once the last in-flight request settles.
- Returns `null` on validation errors and stores flattened field errors.
- Re-throws non-validation errors for global handling.

### Global Error Handler

File: `frontend/src/lib/globalErrorHandler.ts`

- `auth`: clears user and redirects to `login`, except `Already authenticated.` which redirects to `home`
- `forbidden`: toast only
- `conflict`: toast only
- `network`: flips the app offline (`useOnline().online = false`) and shows a toast
- `validation`: first-message toast if it ever bubbles up

`setupUnhandledRejectionHandler()` (wired in `main.ts`) routes unhandled promise rejections that are `ApiError`s into `globalErrorHandler`.

## System Session Flow

Main shell: `frontend/src/views/SystemView.vue`

When a system is opened:

- `readerEntryStore.enter(systemId)` is the one entry operation. It starts the reader session, unloads a previously open System when actually switching, shows a complete device copy before any network work (local-first), restores the saved content source, and expands the loaded Modules. `SystemView` calls it on mount, on a direct URL System change, and for both explicit Retry buttons (with `{ retry: true }`).
- On a first online visit, the operation enters the System, fetches the Manifest, initializes the source, waits for Rules, Index entries, and Game data from **every readable module** (including inactive ones) so cross-module Rule links resolve, then loads the per-entity Released-content proofreading status (there is no proofread list/dialog state to populate). A failed module load is shown as a load error, not as unavailable content.
- When a device copy was shown, the server refresh runs in the background and adopts only successfully written content. A failed refresh keeps the shown copy and its failure banner. The entry returns nothing; the reader chrome derives the shown copy, its refresh, and every failure from the content and session state.
- Active modules are expanded in the left panel.
- The shell stays mounted while child routes change between Rule detail and Game data detail.

While inside a system:

- Opening a rule records it in `historyStore`, tagged with the content source (`draft` or `release`) it was read from.
- Only the selected source is held in reader memory. Toggling Draft/Release is one transaction: `switchViewMode` prepares the target from its persistent Draft or Released copy (or, when permitted and online, the network) into a one-shot staging map and failure map, then commits the maps, the selected source, the device choice, and the translated open Rule id together. The outgoing source keeps rendering until that commit, so a slow switch never shows the old Rule under the new label. A refused, failed, busy, or stale switch leaves the reader intact; callers navigate only from an `ok` outcome. Nothing from the outgoing source is retained. Reconnect only restores connectivity and does not check versions, refresh content, or disturb a Draft session. Explicit System load/reopen and `readerEntryStore.enter(..., { retry: true })` may check or retry content; retry reuses the open session so a Draft editor keeps its unsaved input.
- A single reader session (`readerSessionStore`) owns the open System; its `AbortController` is the only staleness identity. `open()` starts a generation, `run(systemId, mode, operation)` hands the operation the session's run context, and `end()` aborts it. Every store operation (`enterSystem`, Manifest/content loads, cache sync, source switch, proofreading) opens its own run internally; callers never pass a context. A background run for a System other than the open one is dropped without starting a session or resetting UI state, so a stray refresh can never abort or reset the draft reader. Opening another System or leaving the reader aborts the previous System's Axios/`useApi`, Manifest, cache-sync, source-switch, and proofreading requests, and every late content or IndexedDB result is discarded inside the session. Deliberate cancellation is typed as `cancelled` and never becomes a content-load failure or an error toast.
- The selected rule drives left-panel highlighting and focus behavior.

Non-reader surfaces (`SystemDetailView`, `ModuleDetailView`, `EditSystemView`, `EditModuleView`) use `nonReaderEntryStore` instead of the reader entry:

- `enter(systemId, options)` cancels a conflicting reader session before `systemStore.enterSystem(systemId)` when the current System differs (Module detail also when the current System has no loaded Modules), then loads memberships, subscriptions, and the Manifest in parallel as requested. Edit views reload an already-current System without cancelling its reader session.
- Module detail loads memberships and subscriptions before deciding access: members enter the System and load the Manifest; non-members fetch only `fetchPresentation` and never load System metadata or the Manifest.
- System presentation and Module detail share the simulated-join flow (`useSimulatedJoin` + `SimulatedJoinDialog`). Both call `membershipStore.joinSystem` and show the same simulated-payment dialog and toasts; Module detail runs its existing `load()` refresh after a successful join, while System presentation reflects the new membership through the store.

## Content Tiers And Offline Caching

Content splits into two separately cached sources:

- **Released content** — snapshot-based per module-version, served as complete arrays from versioned Manifest URLs (`manifestByModule[moduleId].content.{rules,index,game-data}`). The latest snapshot can be back-edited; a back-edit bumps `revision` and changes the Manifest `?rev` URL. IndexedDB caches are keyed by system/module/kind and validated by `version_id` plus `revision`, so a same-version Back-edit is refreshed. This is what players read and what the offline cache pins.
- **Draft content** — drafts served as complete arrays from the standard module endpoints. Draft copies are kept in a separate IndexedDB object store (`draftContent`) and are never mixed with, served as, or written over Released records. Every Module the account may read Draft is cached, including inactive Modules. Draft has no version marker: a successful System-load refresh replaces that Module's Draft copy, and a failure keeps the earlier one. A saved Draft copy is readable exactly like a saved Released copy, with or without current server Draft permission; a Draft-only System also gets a registry entry (`cachedDraftModules`) so it can be opened cold from the cached-systems screen.
- Bookmarks, memberships, permissions, proofreads, comments, and other personalized/social data remain online-backed and are not persisted as content. A Draft session can remain in memory through a temporary disconnect.

### Cache Layer

- Store: `frontend/src/stores/cacheStore.ts`
- IndexedDB helpers: `frontend/src/lib/idb.ts` — a single database `olgur-offline` with object stores `systems`, `manifests`, `releasedContent`, `draftContent`, and `meta`. `idb.ts` creates the current stores on a fresh database, resets its cached connection promise on error so later calls retry a fresh open, and discards/recreates an incompatible database (for example an older schema version) instead of migrating it. The current schema requires complete cache metadata; older copies are discarded and the next sync downloads them again.

`pinSystem(systemId)` and `syncSystem(systemId)` both fetch the System, Modules, and Manifest metadata on every refresh. They compare each readable Module's Manifest `version_id` and `revision` with the device-copy metadata and verify its cached Manifest/content records exist, then fetch and write the three content kinds (`rules`, `index`, `game-data`) only for Modules that are missing or changed; unchanged Modules keep their cached `manifests`/`releasedContent` records. `pinSystem` writes the System/Modules and `meta` registry entry and returns a `PinOutcome`: `'pinned'` when viewable Modules are cached, `'skipped'` when a pin is already running, `'request-failed'` when the metadata fetch fails, and `'no-content'` when no viewable module has released content. `syncSystem(systemId)` is the automatic entry point: it returns `'pinned'` when any Module content was written, `'up-to-date'` when metadata refreshed but no content changed, or the matching failure/no-content outcome. It compares each Module rather than a deduplicated version-label string, so a newly readable Module is cached even when it shares another Module's version label. Opening a System while signed in and online runs it in the background; signed-out and offline readers skip it. Both merge current Module metadata over the existing cached Modules and keep previously cached Modules/readability/content when the current account has narrower access, preserving device-only Modules and Draft records. Content-download/storage/write failures leave the older copy intact because all records are written in one IndexedDB transaction, and surface in a `SystemView` banner instead of being reported as missing content. `syncDraftSystem(systemId, moduleIds)` is the Draft counterpart: it requests every Module the account may read Draft, writes successful Modules to `draftContent` in one transaction, and returns `'pinned'`, `'partial'`, `'no-content'`, or `'request-failed'`. `partial` means some Modules were written while at least one failed. A failed Module keeps its earlier Draft records; Released records are never touched; a partial refresh keeps the visible failure banner instead of reporting full success. After a successful refresh, `recordDraftSystemCopy()` writes reopenable System/Module metadata and the `cachedDraftModules` registry ids, so a Draft-only System can be opened after a cold restart. `CachedSystemMeta` requires `cachedReleases`, `cachedRevisions`, and `cachedDraftModules` (empty maps/arrays for sources a System does not cache); incomplete metadata is discarded rather than repaired, matching the schema-upgrade discard rule. Released pinning and Draft syncing both collect Rules, Index entries, and Game data through one internal per-kind collector while keeping their separate record stores. `unpinSystem(systemId)` removes everything under the `systemId:` key prefix from all content stores.

Media images (`${API_BASE_URL}/images/...`, using the same base as HTTP requests) are cached offline via a workbox `runtimeCaching` `CacheFirst` rule (`media-images`, max 500 entries, 30 days) in `frontend/vite.config.ts`.

### Offline Boot And Data-Source Fallback

- `authStore.bootstrap()` detects a `network` failure during CSRF/session fetch and sets `useOnline().online = false` instead of redirecting to login.
- `systemStore.enterSystem()` and `contentStore.fetchManifest()` / `fetchRules()` / `fetchIndexEntries()` / `fetchGameData()` each open their own background session run and use its signal and the cached source the reader selected for a cold offline entry. A preserved Draft session never fills missing content from the released cache, and a missing selected source is reported instead of silently switching.
- A signed-in online entry is local-first for both sources: the reader-entry operation has `contentStore.loadDeviceCopy()` hydrate the cached System, Manifest entries, cached Draft availability, and every readable cached Module before the server is contacted, so a complete device copy renders without waiting for the network. It restores the device's last selected source; with no saved choice, Released is preferred when both sources are cached, otherwise the only cached source is used. The background entry refresh merges server metadata with the device copy and marks denied or absent Modules device-only: their cached Released content stays readable, but cached read flags never authorize new fetches or edits (`canFetchReleased` is false). A server Manifest entry for a device-only Module is replaced by the cached Manifest entry. Draft access is checked independently: a Module whose server metadata still grants `content.view_draft` is refreshed through the Draft endpoints even when its Released copy is device-only, and a Draft read never falls back to the cached Released record. A saved Draft copy stays readable after Draft permission is revoked, with a saved-copy/access-unverified banner and no refresh or write. Only after a successful cache refresh does `reloadReleasedContent()` replace Released content in place; a failed/incomplete refresh leaves the open content and saved copy in place. The reader shows a saved-copy/stale banner during an update, a retryable failure banner on failure, and reports a missing/incomplete readable Module as a load failure rather than an unavailable link. There is no periodic version polling; checks run only while a System is loaded.
- A signed-out guest is treated as device-local even when online: the router admits cached systems (and the cached-systems landing page), `contentStore.readOnly` blocks server-backed changes, and new content is never requested. Signing out, switching accounts, or losing server access never removes the device copy. The reader keeps the selected source, so a cached Draft remains readable while signed out. The Draft/Released control reflects locally available sources, and a source with no saved copy is disabled rather than silently substituted. The reader restores the last selected Module and shows earlier Rule bookmarks read-only from the device `readerContext` copy; unavailable or other-source bookmarks stay listed but disabled, and no bookmark change is queued. A later membership fetch (for example after signing in) does not reset the open session or overwrite the device copy.
- A temporary disconnect preserves an existing Draft reader and open editor input in memory. Reconnecting checks no versions and fetches no content, so the Draft session and unsaved form state survive and can be retried. A cold offline entry with a cached Draft copy opens that copy even without a preserved session. The UI states that unsaved input is not persisted until reconnect. Reconnect and sign-in keep the restored Module selection, source, bookmark list, and device copy in place, even if a later membership response differs. In-flight Draft responses are discarded after a disconnect or sign-out, and a failed or unavailable save is never reported as successful.

- The main reader uses one source at a time. In Draft mode it serves Draft content only for modules with `content.view_draft` or a Draft copy saved on the device; in Release mode it serves only versioned released snapshots. An Editor may read Draft content for every Module they subscribe to in the same System, but mutation permissions remain scoped to Modules they edit. Ordinary subscribers without a cached Draft stay in Release mode.
- Every content write takes one path (`@/lib/contentMutations`): the seam owns the `readOnly`/permission guard, request body construction, HTTP write, response normalization, and live-versus-saved mirroring for Rule create, Rule update, Released Rule amendment, Index entry update, and Rule delete. The content store supplies the loaded maps, saved-copy patch, HTTP helpers (`post`/`put`/`patch`/`del`), guards, and Manifest refresh, and its write methods are thin forwarders that keep the same `ApiResult`/form-error shapes. A failed request never changes live content or patches a saved copy. The loaded content changes only when the reader displays the written source, so a Draft create/edit/delete never changes a displayed Released snapshot, while the next source switch shows the write from the saved copy.
- Rule content writes use canonical Markdown (`\n` newlines and `_…_`/`__…__` emphasis): `lib/contentText.ts` normalizes outgoing Rule content (`\r\n`/`\r` → `\n`) for create/update/amend bodies, and live/saved mirrors use the same canonical form. Reads return stored content directly without read-side markup conversion.
- Rule and Index entry edit dialogs share one lifecycle (`useContentEditDialog`): vee-validate form state resets from stored values on every open, dirty closes ask for discard confirmation through `useDialogMechanics`, read-only/offline disables Save and shows the shared notice, and field plus non-field (`form`/`base`) errors render through `ContentDialogFeedback`; failed writes keep the dialog open. `CreateRuleDialog` uses that lifecycle with number, title, Markdown content, and parent fields, defaults the parent from its caller, computes sibling `sort_order` at submit, emits the created Rule, and has no release-propagation or classification UI. `EditRuleDialog` keeps its Rule-specific comparison/release-propagation callback, including mapping amendment content errors to the content field while surface-level `form`/`base` errors stay in the banner, and both dialogs keep their entity-specific fields and pickers. `DeleteRuleDialog` uses the same feedback component: read-only/offline disables Delete and shows the shared notice, and a failed delete surfaces `form`/`base` and any other returned error in the banner while keeping the dialog open without emitting `deleted`. Index entry results and the Rule popup share `ruleReferenceContent` and `indexEntryModuleLabel`, so a stored qualified Rule ref renders the same stripped label on both surfaces and duplicate Index entry terms get the same Module label.

### Connectivity Signal

Composable: `frontend/src/composables/useOnline.ts`

- Module-level reactive `online` ref (seeded from `navigator.onLine`, updated by `online`/`offline` window events) and a derived `offline` computed.
- `probe()` performs a HEAD request to the shared validated `CSRF_COOKIE_URL` from `frontend/src/lib/apiConfig.ts` (not a `/` fallback) to re-check connectivity and is run on the window `online` event before flipping online.
- `setOnline(value)` sets the connectivity flag.
- Reconnect does not run callbacks or refresh content: `SystemView` deliberately preserves an already-open reader without checking or refreshing content.
- `OfflineBanner.vue` distinguishes a preserved in-memory Draft from cold offline browsing of a saved Draft or Released copy.

### PWA Shell

Configured via `vite-plugin-pwa` in `frontend/vite.config.ts` and registered in `main.ts` via `registerSW({ immediate: true })` (`virtual:pwa-register`).

- `registerType: 'autoUpdate'`, standalone display mode, PWA web app manifest name "Olgur", and workbox glob precaching of static assets.

## Versioning Workflow

### Draft Review And Release

The Version action on a system card is shown only for Modules whose `version.publish` permission is true and opens `ReleaseVersionDialog`, which loads pending draft changes from `GET .../draft-changes?pending=1`. That endpoint is paginated; `useDraftReview` uses the shared pagination helper (`frontend/src/lib/pagination.ts`) to follow every page and assemble the complete pending-change array, preserving the `pending=1` query string and the `draft_revision` sibling from the envelope. The helper validates each envelope, normalizes absolute Laravel `links.next` URLs to API-relative paths under `API_BASE_URL` (stripping origins and the configured base path prefix), and fails clearly with `PaginationError` instead of truncating when `MAX_PAGINATION_PAGES` (1000) is exceeded or the assembled count does not match `meta.total`. Draft/Released Rules, Index entries, and Game data remain complete-array responses, so reader maps and IndexedDB records always hold the full content without page-following. The dialog shows pending changes grouped per entity, lets the editor reclassify each group as semantic or typo, requires one release note per semantic group, and publishes with the reviewed `draft_revision`. The dialog's `canRelease` also requires the Module's `version.publish` capability (read through `systemStore.canPublishVersionFor`); when that capability is false the dialog does not load the review, Release stays disabled, and form submission is refused, even with notes complete. Reclassification goes through `contentStore.reclassifyDraftChange` (one PATCH per change) rather than a composable-owned request. A 409 means the draft changed after review; the dialog reloads the review. A 422 means the submitted notes do not cover exactly the pending semantic groups.

### Content Loading Strategy

`contentStore` projects the displayed source as `effectiveViewMode` (`'draft' | 'release'`) and exposes a `canSwitchView` flag (true when Draft is readable from server `content.view_draft` or from a Draft copy saved on the device, i.e. `draftSourceAvailable` for any System module; a preserved in-memory Draft session also keeps Draft readable through a temporary disconnect). The writable source selection is private to the store and changes only through `switchViewMode` or `initializeSourceMode`; every authoring gate and loader reads the projection, so the controls always match the source on screen:

- The header's Draft/Release control (`SystemHeader.vue`) appears when `canSwitchView` is true and matches locally available sources: `draftSourceAvailable` and `releaseSourceAvailable` enable or disable each tab independently, so an unavailable source is disabled rather than silently substituted. In Draft, readers with `content.view_draft` read Draft content for subscribed Modules (Editors) or every Module (System admins), from the device's Draft copy first and the server when no copy exists. Release uses the latest accessible snapshots from the Manifest's versioned content URLs. There is no per-Module fallback between sources in the main reader.
- **Signed-out or offline readers** with a Draft copy saved on the device also have `canSwitchView` true and can toggle between the cached sources; the control still enables only a source available on the device.
- **Players and other readers without `content.view_draft` and without a cached Draft copy** have no toggle (`canSwitchView` false) and always read the latest released snapshot from the Manifest content URLs.
- A genuine system switch clears reader memory and resets the selection through `contentStore.clear()`; the displayed source then follows the saved device choice or, with none, the available source. A local-first entry restores the device's saved source; with no saved choice it prefers Released when both sources are cached and otherwise uses the only cached source. Opening a System signed in and online maintains its device copy automatically through `contentStore.syncOfflineCopy()`; there is no manual “make available offline” toggle. Signed-out and offline readers read whichever source is cached, defaulting to Released when both are present. A selected source with no readable copy is reported as missing instead of silently showing the other source.

### RetrofixEditor

Component: `frontend/src/components/versions/RetrofixEditor.vue`
Composable: `frontend/src/composables/useRetrofix.ts`

Used when a designer applies a post-release editorial amendment to the latest released version without publishing a new version. The back-edit action is offered only while the Released source is displayed (the amendment targets the released snapshot); full draft editing is restricted to Draft.

- Reads both sources through `contentStore.fetchRuleComparison()`: the Released snapshot and the current draft Rule both go through the same source-aware read the reader uses (saved copy first, permitted network second, with the same device-only and read-only rules), so a back-edit cannot disagree with the reader about the saved text. Both reads return stored Rule content directly (canonical Markdown newlines stay newlines) and use the reader session's signal plus the editor's cancellation signal.
- The snapshot is matched by stable `rule_id` and its snapshot `id` is kept for the amend endpoint; the draft Rule is matched by stable `id`. The displayed reader Rule is never used as a fallback, and a missing/unreadable Released snapshot reports a load failure.
- If the relevant reader-facing fields in the released record and draft record are equal before the amendment, the editor is explicitly asked whether to port the correction to the draft. This prevents the correction being overwritten by the next publish.
- If they have diverged, both are shown side by side so the designer can decide whether to apply the same fix to the draft. If no draft Rule is available, the editor shows the Released text alone with a muted note instead of a warning banner. The layout is chosen from the comparison loaded on open and stays fixed: when a dual editor's two sides become identical, both panels stay open and a muted message reports the equality, so editing either side cannot collapse the editor.
- A successful save closes the editor and updates the displayed Released Rule immediately; the saved Released copy is patched at the same time, so the reader never needs a source switch to see the amendment.
- Porting a correction to the Draft passes the Rule values and stored `sort_order` to `contentStore.updateRule`; the mutation seam builds the full-replace Rule body (`number`, `title`, `content`, `parent_id`, `sort_order`) through `buildRuleUpdateRequest`, never a partial content-only patch. The Rule and Index entry edit dialogs pass values through the store/seam to the same builders, and the back-edit amendment body comes from `buildRuleAmendRequest`. Both Rule write paths normalize `\r\n`/`\r` to canonical `\n`, and their live/saved mirrors store canonical `\n`.
- Closing the editor cancels both comparison reads; late responses are dropped and cannot mutate the editor.
- The designer's choice is always explicit; no automatic back-propagation occurs.

## Key Files

- Boot and auth: `frontend/src/main.ts`, `frontend/src/stores/auth.ts`, `frontend/src/lib/http.ts`, `frontend/src/lib/globalErrorHandler.ts`, `frontend/src/composables/useApi.ts`
- System session flow: `frontend/src/views/SystemView.vue`, `frontend/src/stores/readerEntry.ts`, `frontend/src/stores/nonReaderEntry.ts`, `frontend/src/stores/system.ts`, `frontend/src/stores/content.ts`, `frontend/src/stores/membership.ts`
- Offline cache and connectivity: `frontend/src/stores/cacheStore.ts`, `frontend/src/lib/idb.ts`, `frontend/src/composables/useOnline.ts`, `frontend/vite.config.ts`
- Versioning: `frontend/src/components/versions/RetrofixEditor.vue`, `frontend/src/composables/useRetrofix.ts`
