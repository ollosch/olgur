# 06: Automatically cache Released content

**What to build:** When a signed-in, online player opens a System, its readable Released content is cached automatically on the device for every readable Module, including inactive Modules, so the existing offline reader can browse it after going offline, reloading, or signing out. There is no separate make-available-offline action and no proactive download of other Systems. The local copy belongs to the device, not to an account: signing out, switching accounts, or losing server access never erases, hides, or locks it.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] When a signed-in user opens a System online, the readable Released content of every readable Module in that System, including inactive Modules, is cached automatically on the device; no make-available-offline action is needed.
- [ ] Opening a System does not proactively fetch other accessible Systems or evict their existing local copies.
- [ ] After going offline, reloading, or signing out, a cached System can still be opened and read with the existing offline reader.
- [ ] Content cached by the earlier manual offline action remains readable, and signing out, switching accounts, or losing server access never erases, hides, or locks a device's local copies.
- [ ] A guest who is online can open and read Systems already cached on the device but cannot download new content, update cached content, or make server-backed changes.
- [ ] Offline or signed-out readers cannot make server-backed changes, and no such changes are queued for later.
- [ ] Failed or incomplete downloads and exhausted storage are surfaced visibly without claiming that cached content is missing and without replacing a usable older copy.
- [ ] Cached Systems keep cross-Module Rule links and loads working, and existing cached content is preserved; Rule images continue to load on demand and are not prefetched.
- [ ] Tests cover signing in and out, a cold offline start, Systems or Modules with no Release, failed and partial downloads, and content from inactive Modules.
- [ ] All backend game data is retained; no Tool or standalone table behavior is revived.
