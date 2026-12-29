# Offline module selection and local-first state — tentative spec

Status: tentative
Type: spec
Workstream: 8 (eighth workstream spec)
Date: 2026-12-15
Source: discussion on offline Module selection and local-first Tool state, with a review of `readerContext`, `membershipStore`, `contentStore`, and the offline cache

> **Tentative.** This captures the problem, the current direction, and the decisions still to make. It is not ready for implementation and has no tickets yet.

> **Grilling required before tickets.** Its open questions are to be grilled and resolved before implementation tickets are created. This is its own workstream spec in the plan, not a launch blocker.

## Problem Statement

When the app is offline, a reader cannot change the active Module even when that Module's content is already cached on the device. The same likely applies to future Tool configuration and state: each Tool would otherwise need its own offline handling, storage key, and server-sync logic.

Today the frontend has two different persistence patterns:

- **Local reading context:** `readerContextStore` persists `selectedModuleId`, `sourceMode`, bookmarks, and SOP `hiddenTopics` per System in localStorage. SOP topic toggles update this local copy immediately, so they work offline; Save persists the account preference to the server only when online.
- **Server-backed membership config:** `membershipStore.selectModule()` sends `PATCH /me/memberships/{system}` and only updates `readerContext` after success. The System ▾ module selector is hidden while `contentStore.readOnly` is true, which includes offline and signed-out readers.
- **Content cache:** released and Draft content live in IndexedDB (`olgur-offline`) and already support local-first reading. Content writes and subscriptions are deliberately server-backed; there is no offline write queue.

This creates an inconsistent offline experience: cached content is readable, and the last Module selection is restored, but changing the selection is treated as a server-only action. It also means the eventual Tool/table architecture has no shared answer for “where does this state live, and how does it sync?”

## Goals

- Allow a reader to change the active Module offline when the target Module's content is available on the device, and show that Module's cached content immediately.
- Persist that selection across reloads and make it survive a later server refresh that still carries the older membership value.
- Establish one coherent, extensible model for account-scoped preferences and future Tool state: local-first writes with asynchronous server synchronization.
- Keep the existing offline reading guarantees: no automatic content checks on reconnect, no disruption to an open Draft session or unsaved editor input, and clear distinction between local, pending, and server-confirmed state.
- Keep server-authoritative actions server-authoritative: content authoring, subscriptions, payments, and access grants are not made offline.

## Non-goals

- Offline editing of Rules, Index entries, game data, Drafts, releases, or proofreading.
- Offline subscriptions, unsubscriptions, memberships, payments, or permission changes.
- Building the Tool/table or Scenario/Save-game architecture now. This spec only defines the state seam those features can use later.
- Syncing ephemeral UI state such as open panels, expanded tree nodes, search queries, or the currently open Rule.
- Data-preservation or migration code for pre-production device data.

## State Classes

Not every piece of local state should use the same pipeline. The first architectural decision is to classify state by ownership and authority.

| Class | Examples | Device persistence? | Server sync? | Authority |
|---|---|---|---|---|
| Ephemeral UI | open panel, expanded nodes, search query, current tab | No (memory only) | No | Session |
| Device preference | source mode, panel width, pinned panels, reader context for signed-out use | Yes | No | Device |
| Account preference | selected Module, hidden SOP topics, bookmarks, small future Tool preferences | Yes | Yes | Local change plus server reconciliation |
| Account domain state | future Tool/Scenario state that may be edited across devices | Yes, likely IndexedDB | Yes, with conflict rules | Per-resource contract |
| Shared content | Draft and Released Rules, Index, game data | Yes, IndexedDB | Refresh/download only | Server |
| Content writes | Rule/Index edits, releases, back-edits, proofreading | No pending writes | Explicit online action | Server |
| Access and billing | subscriptions, memberships, permissions | Read-only cached projection | No | Server |

## Tentative Direction

### Module selection offline

A minimal version can reuse the existing `readerContext` mechanism:

1. Allow the selector while offline for Modules whose content is locally readable. Modules with no usable cached content remain unavailable with a clear reason.
2. Apply the selection to the reader session and device `readerContext` immediately. The already-derived `selectedModuleId`, `activeModules`, and cached content loaders handle the display side.
3. Let the reader session treat a pending local selection as authoritative over an older membership response. A stale membership fetch on reconnect or reopen must not reset the open selection.
4. If sync is enabled for this preference, keep a pending marker and flush it when the account is known and online. On rejection (for example, the Module was unsubscribed or access was revoked), surface the failure and define whether the selection stays device-local or falls back to Core.
5. Signed-out or cold-offline readers still get the device-local selection. Whether that later becomes an account preference depends on the offline-identity decision below.

### General local-first state model

Future Tools should not write directly to arbitrary localStorage keys and invent separate sync loops. Provide one logical local-state seam with:

- **Scoped records:** state is named by owner and scope, for example account + System + preference key, or account + System + Tool id + state key.
- **Local read/write:** reads are synchronous from the app's point of view (or use one consistent async store API); writes save locally first and return a local outcome.
- **Sync metadata:** each syncable record or pending mutation can be reported as local-only, pending, synced, or failed. Locally saved is never reported as server-saved.
- **Pending changes:** changes that should survive reload and sync later are persisted locally, not only held in memory. Repeated changes to the same key should coalesce rather than grow an unbounded operation log.
- **Async flush:** sync runs in the background when an account is known and the app is online, and may also run on explicit retry. It must be separate from content refresh and must not reset the active reader, Draft session, or unsaved form state.
- **Conflict policy per record type:** simple preferences can use last-local-intent-wins, but conflict-sensitive Tool state needs a version or revision contract rather than silently overwriting another device's changes.
- **Server validation:** the server remains authoritative. A synchronized local value is a request, not a grant of permission or access.

### Storage choice

- Keep small reading preferences and the existing `reader.context` in localStorage initially.
- Use IndexedDB for larger structured Tool state, collections, transactions, or state that needs to be read alongside cached content.
- Expose one local-state interface so callers do not care which physical store backs a given scope; avoid adding new ad hoc `localStorage` keys per Tool.

### Server shape

- Small membership-backed preferences (`selected_module_id`, `ignored_tags`, and possibly bookmarks) can remain fields in membership config, patched per key rather than sending the whole config from an offline queue.
- Larger Tool/Scenario state should not grow indefinitely inside `membership.config`. Give it a separate per-user/per-System resource with its own validation and revision when the Tool architecture lands.
- Synchronization needs enough server information to avoid silently clobbering newer changes: per-key partial updates at minimum for simple preferences, and an explicit revision/ETag contract for conflict-sensitive state.

## Tentative User Stories

1. As an offline reader, I want to switch to another Module whose content is cached, so that I can use the content I downloaded.
2. As an offline reader, I want my Module selection to survive closing and reopening the app, so that I do not have to reselect it.
3. As a signed-out reader, I want the active Module selection to remain available on this device without requiring an account.
4. As a signed-in reader, I want an offline Module selection to sync when I reconnect, so that my account preference matches my latest choice.
5. As a reader, I want a stale membership response not to reset a pending local selection before it has synced.
6. As a reader, I want to see when a preference is saved only on this device, waiting to sync, or failed to sync, so that I am not misled about server persistence.
7. As a reader, I want reconnect sync to leave my open Rule, Draft session, and unsaved editor input alone.
8. As a reader, I want the selector to disable Modules with no usable cached content offline, so that I cannot select an empty surface.
9. As a reader, I want the Module selector to keep working while online and to reconcile local pending state with the server silently when possible.
10. As a future Tool user, I want Tool preferences/state to persist locally first and sync later through the same model, so that offline behavior is consistent across Tools.
11. As a maintainer, I want content writes and subscription actions to stay server-only, so that offline sync does not weaken authorization or conflict handling.
12. As a maintainer, I want one local-state seam instead of one storage-and-sync implementation per Tool.

## Edge Cases and Risks

- **Stale membership overwrites local state:** `beginReaderSession()` and `selectedModuleId` currently prefer membership for a signed-in online session. Pending local state must win until confirmed or deliberately discarded.
- **Server rejection:** offline selection may target a Module that was unsubscribed or had its access revoked while offline. The sync result must be visible and must not pretend the server accepted it.
- **Offline identity:** on a cold offline boot, `authStore.user` is not available. Account-scoped pending changes need ownership rules so one account's queued state cannot sync into another account.
- **Account switch and sign-out:** synced preferences are account-scoped while the content/cache is intentionally device-shared. Pending account changes must be isolated from a different account's session.
- **Multiple devices and tabs:** two devices can change the same preference. Simple keys can use last-intent-wins, but Tool state may need revisions, merges, or an explicit conflict UI. Multiple tabs need a clear local write/merge rule.
- **Reconnect policy:** the existing reader deliberately does not refresh content on reconnect. State flushing is an intentional new background action and must not trigger a content refresh or abort an open Draft session.
- **Storage failure:** localStorage writes can fail silently today; IndexedDB can fail quota or transactionally. A syncable state must not claim persistence when the local write failed.
- **Explicit vs automatic persistence:** SOP topics currently update locally immediately but save to the server only through explicit Save. Module selection currently has no discrete Save button; its offline model must choose whether reconnect auto-syncs or retains some explicit confirmation.
- **Local-only validity:** selecting a cached Module offline is a device read choice even if the account later rejects syncing that preference. Decide whether a rejected value is kept as device-local or reverted.

## Open Questions

1. Should Module selection sync automatically on reconnect, or follow the SOP “local now, explicit Save for account” pattern?
2. Is selected Module an account preference, a device preference, or device-first with best-effort account sync?
3. What is the conflict rule for simple preferences when two devices change the same key offline? Is per-key last-local-intent-wins acceptable?
4. What server revision/ETag mechanism is needed before conflict-sensitive Tool state can sync?
5. How should offline changes be attributed when the app boots offline with no authenticated user? Should account sync wait until the same known account signs in, and what happens on a different account?
6. When sync is rejected by the server, should the local value remain as a device-local selection, revert to the previous value, or prompt the reader?
7. Which small preferences stay in `membership.config`, and when does new Tool state get its own resource? **Note:** the new-resource question gets its own workstream spec in the plan, not a launch blocker.
8. Does the local-state seam start inside `readerContextStore`/`membershipStore`, or does it become its own store/module before Tools arrive?
9. What is the storage threshold between localStorage and IndexedDB, and who owns schema/versioning?
10. Should the pending/sync status be visible inline in the selector/menu, in a banner, or only on failure?

## Tentative Implementation Path

1. **Decide state ownership and Module-selection sync semantics.** Record the decision, likely as an ADR if it commits the frontend to a local-first preference model.
2. **Make Module selection work offline using the existing device context.** Allow locally readable Modules, apply local selection immediately, preserve it over stale membership, and cover reload/offline tests.
3. **Add pending sync for Module selection if selected as account-level.** Mark dirty, flush when identity and connectivity allow, handle rejection and visible status.
4. **Extract a small syncable-preference seam for membership-backed preferences.** Use Module selection and SOP/ignored-tag preferences to establish the pattern without generalizing to content writes.
5. **Define the Tool-state contract when Tools arrive.** Use the local-state seam and IndexedDB for larger state, with its own resource and revision/conflict contract.

## Success Criteria

- An offline reader can change the active Module when cached content is available, and the content updates immediately without a network request.
- The offline selection survives reload and is not reset by a stale membership response.
- The app never reports a locally saved or pending preference as server-saved.
- Reconnect sync does not disturb the open reader, Draft session, or unsaved editor input.
- Content writes, subscriptions, and permission grants are never queued or applied offline.
- Future Tools can persist and sync their state through one documented seam instead of new ad hoc localStorage and sync code.
- Failures, unavailable Modules, and server rejections have defined, visible behaviour.
