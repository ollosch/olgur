# 09: Cache Live content locally

**What to build:** Signed-in players who may read Live content get the same persistent local-first opening and background refresh used for Released content, covering every readable Module including inactive Modules, while Live and Released copies remain separate data sources. Signed out or offline, only normal offline capabilities remain: no server updates or server-backed writes. Cold-offline Live access stays deferred, so a cold offline start uses the Released copy, while an already-open in-memory Live session survives a temporary disconnect.

**Blocked by:** 08: Refresh Released content locally first

**Status:** ready-for-agent

- [ ] Signed-in users who can read Live content get the same local-first opening and background refresh for Live content that Released content uses, and Live and Released copies remain separate data sources.
- [ ] Live caching covers every readable Module, including inactive Modules, for users whose roles permit Live reading.
- [ ] Signed out or after a cold offline start, the reader uses cached Released content. An already-open Live session remains readable through a temporary disconnect, but cannot re-fetch or update content or perform server-backed edits while offline.
- [ ] After a cold offline start the reader uses the persisted Released copy; an already-open in-memory Live session survives a temporary disconnect and reconnect.
- [ ] An open editor's unsaved input is preserved through a disconnect, the data source is not silently switched, and a failed or unavailable save is never reported as successful.
- [ ] There is no offline write queue or automatic synchronization of unsaved edits; saves are retried only by explicit player action when authenticated and online.
- [ ] Signing out, switching accounts, or losing server access does not erase the device's local Live or Released copies. Previously downloaded Released content remains readable without login.
- [ ] Tests cover Live and Released source separation, Live background update and refresh failure, disconnect and reconnect, unsaved editor input, absence of false save success, and cold-offline fallback to Released content.
