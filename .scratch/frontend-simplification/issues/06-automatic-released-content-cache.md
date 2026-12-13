# 06: Automatically cache Released content

**What to build:** When a signed-in, online player opens a System, its readable Released content is cached automatically on the device for every readable Module, including inactive Modules, so the existing offline reader can browse it after going offline, reloading, or signing out. There is no separate make-available-offline action and no proactive download of other Systems. The local copy belongs to the device, not to an account: signing out, switching accounts, or losing server access never erases, hides, or locks it.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] When a signed-in user opens a System online, the readable Released content of every readable Module in that System, including inactive Modules, is cached automatically on the device; no make-available-offline action is needed.
- [x] Opening a System does not proactively fetch other accessible Systems or evict their existing local copies.
- [x] After going offline, reloading, or signing out, a cached System can still be opened and read with the existing offline reader.
- [x] Content cached by the earlier manual offline action remains readable, and signing out, switching accounts, or losing server access never erases, hides, or locks a device's local copies.
- [x] A guest who is online can open and read Systems already cached on the device but cannot download new content, update cached content, or make server-backed changes.
- [x] Offline or signed-out readers cannot make server-backed changes, and no such changes are queued for later.
- [x] Failed or incomplete downloads and exhausted storage are surfaced visibly without claiming that cached content is missing and without replacing a usable older copy.
- [x] Cached Systems keep cross-Module Rule links and loads working, and existing cached content is preserved; Rule images continue to load on demand and are not prefetched.
- [x] Tests cover signing in and out, a cold offline start, Systems or Modules with no Release, failed and partial downloads, and content from inactive Modules.
- [x] All backend game data is retained; no Tool or standalone table behavior is revived.

## Comments

Opening a System while signed in and online now maintains its device copy through `cacheStore.syncSystem`: a target list of readable released Modules and their manifest versions decides whether a Module is missing or stale, so a newly readable Module is cached even when it shares another Module's version label. Uncached Systems are cached; other Systems are untouched. The manual make-available-offline control was removed; cache writes are one IndexedDB transaction, so failed or partial refreshes leave the older copy readable and show a retryable banner instead. Cache metadata is merged across accounts: a later account with narrower access keeps previously cached Modules readable and their content intact while refreshing only what it may fetch, so signing out or switching accounts cannot hide them. Signed-out readers are treated as device-local, can open cached Systems and read cached Released content (including inactive Modules and cross-Module links) without any server request, and are read-only. Rule images remain on-demand. Online local-first fallback when the current account is denied the whole System remains ticket 08's scope; this ticket preserves the device copy and signed-out/offline readability. Frontend tests, type checking, lint, formatting, and an isolated production build passed.
