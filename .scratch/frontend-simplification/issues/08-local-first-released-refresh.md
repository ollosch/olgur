# 08: Refresh Released content locally first

**What to build:** The reader opens from its persistent Released local copy and refreshes that copy in the background only while the player is online and signed in, using server permissions solely to decide which new content may be fetched. Changed releases and Back-edits are detected by accounting for both version and revision. A refresh failure or newly denied access never clears, hides, or locks the existing device copy; the reader shows a clear loading, stale, or failure state, and already-open reading content is retained where practical.

**Blocked by:** 06: Automatically cache Released content

**Status:** ready-for-agent

- [ ] When a complete Released local copy exists, the reader opens from it without waiting for network content, including the cached Modules needed for cross-Module Rule links. On a first signed-in, online visit without a copy, required content is loaded and failures are reported.
- [ ] While online and signed in, the local copy refreshes in the background; while signed out or offline, no content update is requested. Do not poll for new versions. Only check for a new version and refresh when a system is loaded.
- [ ] A newly released version and a Back-edit that bumps only the revision are both detected and applied, using the server only to obtain new data.
- [ ] A refresh failure, an incomplete fetch, or newly denied access leaves the existing device copy readable and does not erase, hide, or lock it.
- [ ] The reader shows clear loading, stale, and refresh-failure states, and an incomplete fetch of a readable Module is not presented as a broken or unavailable Rule link.
- [ ] Content the player is already reading stays open through a refresh where practical, without silently switching its data source or Module.
- [ ] Server access rules decide only which new content may be fetched or updated, not whether the existing local copy may be read.
- [ ] Tests cover a background update, a Back-edit within the same version, a failed refresh, newly denied access, signed-out behavior, and separation of the Released source per Module.
