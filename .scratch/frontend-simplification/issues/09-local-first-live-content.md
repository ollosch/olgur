# 09: Cache Live content locally

**What to build:** Signed-in players who may read Live content get the same persistent local-first opening and background refresh used for Released content, covering every readable Module including inactive Modules, while Live and Released copies remain separate data sources. Signed out or offline, only normal offline capabilities remain: no server updates or server-backed writes. Cold-offline Live access stays deferred, so a cold offline start uses the Released copy, while an already-open in-memory Live session survives a temporary disconnect.

**Blocked by:** 08: Refresh Released content locally first

**Status:** resolved

- [x] Signed-in users who can read Live content get the same local-first opening and background refresh for Live content that Released content uses, and Live and Released copies remain separate data sources.
- [x] Live caching covers every readable Module, including inactive Modules, for users whose roles permit Live reading.
- [x] Signed out or after a cold offline start, the reader uses cached Released content. An already-open Live session remains readable through a temporary disconnect, but cannot re-fetch or update content or perform server-backed edits while offline.
- [x] After a cold offline start the reader uses the persisted Released copy; an already-open in-memory Live session survives a temporary disconnect and reconnect.
- [x] An open editor's unsaved input is preserved through a disconnect, the data source is not silently switched, and a failed or unavailable save is never reported as successful.
- [x] There is no offline write queue or automatic synchronization of unsaved edits; saves are retried only by explicit player action when authenticated and online.
- [x] Signing out, switching accounts, or losing server access does not erase the device's local Live or Released copies. Previously downloaded Released content remains readable without login.
- [x] Tests cover Live and Released source separation, Live background update and refresh failure, disconnect and reconnect, unsaved editor input, absence of false save success, and cold-offline fallback to Released content.

## Comments

Live now has its own IndexedDB object store (`liveContent`, added in an `olgur-offline` version bump so existing Released records are untouched). `cacheStore.syncLiveSystem()` refreshes Rules, Index, and game data for every Module the account may read Live, including inactive Modules; each successful Module is written in one transaction while a failed Module keeps its earlier copy, and Released records are never read or written by the Live path. `contentStore.syncOfflineCopy()` runs the Live refresh alongside the Released refresh on explicit System load/reopen and the failure Retry only — never on reconnect or a timer. A refreshed Live copy is stashed for Draft or applied to an already-open Draft reader in place, so a Released reader is never switched.

Draft reads are now cache-first from the Live store and are independent of `systemStore.isDeviceOnlyModule`: a Module whose Released copy is device-only but whose server metadata still grants `content.view_live` fetches Live normally, while a device-only Released read still never requests the server. The separate store and the branch order keep Released records out of Draft, and a cold offline start or signed-out reader never opens the Live store. In-flight Live responses are discarded after a disconnect or sign-out, and server-backed edits are refused with a failure result while read-only, so no save is queued or reported as successful. Signing out of an open Live session falls back to the device's Released copy.

Tests cover both stores through real IndexedDB (Live writes do not touch Released, a previous database version keeps its Released copy, failed refreshes and failed writes preserve the earlier Live copy, explicit removal clears both), local-first Live reads with a stalled network, inactive-Module caching, device-only Live-versus-Released separation, background update and failure, cold-offline Released fallback, no refresh for signed-out/offline readers, an inactive Module Rule opening from cache, an open Live editor through disconnect/reconnect, and a failed save that keeps the editor open. The full frontend suite (701 tests), type checking, lint, changed-file formatting, and a production build passed.

**Superseded in part:** tickets 10–11 replace the cold-offline Released-only restriction and the duplicated in-memory source caches with symmetric cached reading and one active source.
