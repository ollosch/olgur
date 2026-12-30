# Per-Module Incremental Released Content Sync

Status: ready-for-agent
Type: spec
Date: 2026-12-30
Source: Owner grilling session on 2026-12-30 (question Q4).

## Problem Statement

When a System opens or refreshes while signed in and online, `syncOfflineCopy()` checks Released content through `cacheStore.syncSystem()`. If every readable Module matches its cached Manifest version and revision, nothing is downloaded. But if **one** Module has a new release or Back-edit revision, `syncSystem()` calls `pinSystem()`, which re-downloads all three content kinds (`rules`, `index`, `game-data`) for **every** readable Module and rewrites the device copy records. The Manifest endpoint already provides `version_id` and `revision` per Module, so unchanged Modules should not be downloaded again.

Draft content is not part of the released Manifest contract; Draft refresh behavior stays as it is for now.

## Solution

Make Released device-copy synchronization per Module: always fetch the lightweight System/Module/Manifest metadata needed to detect releases and revisions, then fetch content only for Modules that are missing or whose `version_id` or `revision` changed since the cached copy. Reuse cached content records and Manifest entries for unchanged Modules, write only changed/new records, and adopt only the changed Modules into the in-memory Released view.

## Implementation Decisions

- Manifest metadata requests still happen on System load/reopen so the app can detect a new release or Back-edit revision; "download nothing" means no content payload requests for unchanged Modules.
- Compare each readable Module's Manifest `version_id` and `revision` against the device-copy metadata (and verify required content records exist). A missing Module, changed version, or changed revision is a rewrite target; everything else is reused untouched.
- Only changed/new Modules fetch `rules`, `index`, and `game-data`. Unchanged Modules keep their existing `releasedContent` and `manifests` IndexedDB records.
- Update the System metadata (`cachedReleases`, `cachedRevisions`, `meta`, modules list) without dropping unchanged Modules' records; preserve existing device-only Module behavior (cached copies for modules no longer viewable remain readable) and keep Draft records untouched.
- Failure handling keeps the saved copy: if metadata or a changed Module fails, leave previously cached records in place, report the sync failure as today, and do not partially overwrite unchanged Modules. A partial per-module result should behave like the existing refresh failure/partial path.
- In-memory adoption refreshes only the Modules whose content changed (or that were missing), not every readable Module.
- Draft refresh (`syncDraftSystem`) is unchanged: draft-readable Modules are still fetched as today.
- Backend Manifest format and endpoints do not change.

## Testing Decisions

- `cacheStore` tests: unchanged system refresh makes metadata requests only and zero content requests; one Module with a new version or revision fetches only that Module's three content endpoints; a new Module downloads only itself; removed/unviewable Modules keep their cached copy; a failed changed-Module fetch leaves the existing copy intact.
- `content`/reader tests: synchronization adopts changed Modules only and keeps unchanged content/object identity; existing offline-local-first, source-switch, and automatic released cache specs stay green.
- Run frontend type-check, lint, and Vitest suite; run `docker exec olgur-workspace-1 composer test` if any PHP file changes (none expected).

## Out of Scope

- Delta/change-feed endpoints, per-entity diffs, content hashes, server Manifest changes, ETag/If-None-Match, gzip, or CDN caching.
- Draft content incremental sync or revision gating.
- Periodic polling or version checks beyond existing System load/reopen and Retry.

## Further Notes

- Owner explicitly rejected a delta manifest as too granular. The requirement is only to avoid re-downloading already-downloaded unchanged Modules; new releases/revisions download on System load.
