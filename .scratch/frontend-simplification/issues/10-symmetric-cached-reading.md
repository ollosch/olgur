# 10: Read cached Live and Released content symmetrically

**What to build:** Cached Live content is as readable as cached Released content. A signed-out or cold-offline reader can restore and open either source already on the device. Server permissions decide only what may be downloaded or written next; they never hide, erase, or lock an existing device copy. Draft remains read-only while signed out or offline, and no server-backed change is queued.

**Blocked by:** 09: Cache Live content locally (complete; its cold-offline restriction is superseded here)

**Status:** resolved

- [x] A cold-offline or signed-out reader opens the last selected content source when its cached copy exists, and can switch between cached Draft and Released sources. With no saved source preference, prefer Released when both copies exist; otherwise use the only cached source.
- [x] Cached Live content is readable without server permission to view Live; a denied or unavailable server response leaves the cached copy visible and marked as a saved copy rather than hiding or replacing it. The same read policy applies to cached Released content.
- [x] The Draft/Released control reflects locally available sources even while signed out or offline; online permissions may additionally expose a source that can still be downloaded.
- [x] Server permissions gate new downloads, content updates, and server-backed writes only. Draft editing, back-editing, proofreading, bookmarks, and other writes remain available only while signed in and online, with no queued retry.
- [x] A Live-only System with cached Live content has a device registry entry and can be opened from the cached-systems screen without Released content.
- [x] Switching source never silently changes the source or Module of an open reader. Missing content is loaded only when signed in and online; otherwise the reader reports the missing source without falling through to a different one.
- [x] The open Rule, selected Module, reader context, and any open editor input survive source changes, sign-in/out, disconnect, and reconnect.
- [x] Background content checks still happen only when a System is loaded or reopened, never from polling or reconnect alone. Signed-out and offline readers request no downloads or updates.
- [x] Existing Draft and Released copies are preserved across the change; no account-specific cache namespaces are introduced.
- [x] Interaction tests cover cold-offline and signed-out Draft reading, source switching, revoked Live permission, a Live-only System, missing source content, no queued writes, and preserved reader/editor state.

## Comments

The device `readerContext` copy now also remembers the last selected source per System. On a cold start the reader restores it; with no saved preference it chooses Released when both sources are cached, otherwise the only cached source. Live copies are detected from the existing `liveContent` records, so caches written by ticket 09 keep working. Switching source while signed out or offline reads the cached target in place and persists the choice. A missing saved source stays selected and reports that it is unavailable instead of falling through to the other source; new content is requested only while signed in and online.

Reading a cached Live source no longer requires current server `content.view_live`: Draft is available whenever a Live copy exists, including while signed out or offline, and an open in-memory Live session still survives a temporary disconnect. When a signed-in account's server permissions no longer verify Live access, the saved Draft stays readable and read-only, a saved-copy/access-unverified banner appears, no Live refresh is requested, and rule/Index mutations refuse to write. A missing Live kind is reported as a load failure instead of falling through to Released or to an unpermitted network download: cached reads are always allowed, while a Live request requires `content.view_live`. A partial Live refresh (`syncLiveSystem` returns `partial` when some Modules succeed and others fail) still adopts the successful copies and keeps the failure banner visible rather than clearing it as a full success. The source toggle now reflects local availability (a cached Draft can expose it while offline or signed out) and disables a source that is not available; online Live permission can still expose a source that may be downloaded.

Live refreshes now also register a Live-only System: the cache registry records `cachedLiveModules`, the System metadata is written for cold offline opening, and the cached-systems screen labels it “Live copy” without inventing a Released version. Released refreshes preserve the Live registry, and the Live path never rewrites Released records or permissions. Duplicate in-memory source stashes and sequence guards are intentionally unchanged here; ticket 11 removes them.

Tests cover cold-offline/signed-out Draft reading and source switching through the mounted SystemView, missing-source reporting, revoked Live permission with no download or queued write, Live-only registry and cached-systems display, source-toggle availability, reader-context restoration, and an open Draft editor's unsaved input through a source switch. Existing tests were updated only where the superseded cold-offline Released-only expectation changed (and for localStorage isolation now that the device remembers the source).
