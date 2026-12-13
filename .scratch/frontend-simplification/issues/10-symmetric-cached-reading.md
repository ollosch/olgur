# 10: Read cached Live and Released content symmetrically

**What to build:** Cached Live content is as readable as cached Released content. A signed-out or cold-offline reader can restore and open either source already on the device. Server permissions decide only what may be downloaded or written next; they never hide, erase, or lock an existing device copy. Draft remains read-only while signed out or offline, and no server-backed change is queued.

**Blocked by:** 09: Cache Live content locally (complete; its cold-offline restriction is superseded here)

**Status:** ready-for-agent

- [ ] A cold-offline or signed-out reader opens the last selected content source when its cached copy exists, and can switch between cached Draft and Released sources. With no saved source preference, prefer Released when both copies exist; otherwise use the only cached source.
- [ ] Cached Live content is readable without server permission to view Live; a denied or unavailable server response leaves the cached copy visible and marked as a saved copy rather than hiding or replacing it. The same read policy applies to cached Released content.
- [ ] The Draft/Released control reflects locally available sources even while signed out or offline; online permissions may additionally expose a source that can still be downloaded.
- [ ] Server permissions gate new downloads, content updates, and server-backed writes only. Draft editing, back-editing, proofreading, bookmarks, and other writes remain available only while signed in and online, with no queued retry.
- [ ] A Live-only System with cached Live content has a device registry entry and can be opened from the cached-systems screen without Released content.
- [ ] Switching source never silently changes the source or Module of an open reader. Missing content is loaded only when signed in and online; otherwise the reader reports the missing source without falling through to a different one.
- [ ] The open Rule, selected Module, reader context, and any open editor input survive source changes, sign-in/out, disconnect, and reconnect.
- [ ] Background content checks still happen only when a System is loaded or reopened, never from polling or reconnect alone. Signed-out and offline readers request no downloads or updates.
- [ ] Existing Draft and Released copies are preserved across the change; no account-specific cache namespaces are introduced.
- [ ] Interaction tests cover cold-offline and signed-out Draft reading, source switching, revoked Live permission, a Live-only System, missing source content, no queued writes, and preserved reader/editor state.
