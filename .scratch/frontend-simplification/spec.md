# Frontend simplification and local-first content

**Status:** ready-for-agent — original tickets 01–11 are complete; architecture follow-up tickets 12–18 are active.

## Direction

Start from the current frontend, not a historical checkout. Remove the existing Tool and standalone table implementation vigorously, including unused code and integrations; do not merely hide it. Preserve the current backend as the foundation. Targeted backend changes may be considered where justified, but a backend rollback or general redesign is not intended.

Preserve the current Tool and table components in an inactive folder for future reference, along with useful supporting code where needed. They are dead reference code: they must not be part of the active frontend and do not need working imports or compatibility support. The future Tool and table architecture is a separate discussion; do not rebuild it as part of this work.

Remove Tool/table-specific discovery, search, bookmarks, shortcuts, flags, state, and other dead frontend code. Retain the navigation and shortcuts for the remaining reader features.

## Keep

- The complete authentication system, the main Rule reading area, and the left panel's Tree, Index, Rule bookmarks, and history.
- Systems, Modules, Memberships, Subscriptions, search, Rule and Index editing, proofreading, broken-link checking, releases, and versioning.
- Game data and its backend: it includes the SOP and data for Tools and tables. In this phase, the SOP button will show only a placeholder; existing SOP search and direct-link viewer behavior remains unchanged. Tool and standalone table features remain inactive.
- The behavior delivered by system-content issues 01–02: cross-Module Rule links and Module-specific Index entries. Preserve issue 03's Core SOP fallback implementation and data, although the SOP button's viewer is temporarily replaced by a placeholder.
- Existing embedded HTML tables in Rule content. Their known rendering issue is deferred; do not remove or convert that content as part of this refactor.

## Layout

- Keep the main Rule area and left-panel contents as they are for now. On smaller screens, a button opens the unpinned left panel as a sliding overlay over the Rule area. Pinning it docks the panel and pushes the Rule area aside.
- The SOP button opens a placeholder in a right panel on screens wider than 1500px; at 1500px or less the unpinned panel opens a full-screen modal. On smaller screens, pinning the right panel docks it and pushes the Rule area aside. SOP format and viewer work are separate.
- On large screens, open panels dock and push the Rule area aside without an extra pin action. Panels can be resized, with width and pin preferences remembered on the device. Exact sizes and the left-panel responsive threshold are provisional and will be refined through use.

## Content caching and offline

- Automatically maintain a persistent local copy of content for each opened System, including every readable Module, and load the in-memory reader from that copy. Refresh it in the background while signed in and online; there is no separate “make available offline” button.
- Live content and Released content use the same caching approach while remaining distinct data sources.
- Local copies belong to the device. Previously downloaded content, whether Live or Released, can be read by anyone using it, whether signed in or out, online or offline. Logging out, changing accounts, or losing server access must not erase local copies or lock readable content. Server permissions govern new downloads, updates, and changes, not access to existing local content.
- While signed out, even when online, use the same capabilities as offline: no new downloads, content updates, or server-backed changes. Rule and Index editing and other server-backed changes require a signed-in, online session. Do not introduce an offline write queue. Preserve an already-open editor's unsaved input in memory through a temporary disconnect.
- Restore the last selected Module and content source, and show previously saved Rule bookmarks read-only when using the signed-out or offline reader.
- Earlier Live and Released copies are equally readable from the device. A cold offline or signed-out reader can open either cached source. An open Live session also remains in memory through a temporary disconnect.
- Future Tools may keep their own state locally and synchronize it later. Tool-state storage and synchronization are not part of this refactor.

## Architecture follow-up

The reader architecture review produced tickets 12–18. Start with 12 (one content-kind loader), then 13 (reader entry as one operation). The remaining tickets may be reordered where their blockers allow. The review's honest finding: ticket 11 removed duplicated in-memory sources but did not make `content.ts` meaningfully smaller, and a wholesale split remains speculative. Extract named seams only.

## Deferred and open

- This feature's issue list is the single active list for the remaining work from both plans. System-content issue 12 is carried forward as issue 03 and is authorized; the original files remain as historical records, not additional active tickets.
- The full SOP viewer, its filtering, and the SOP JSON format and converter are deferred to a separate discussion. System-content issue 04 is not part of the active list.
- Proofreading authorization from system-content issue 13 is deferred and is not part of the active list.
- The old Tool/table registry, override, formation-content, and numbered-slot proposals in system-content issues 05–07 and 11 are superseded; those issues have been removed. Do not implement the old proposals.
- Existing backend records and ignored source data are not to be deleted without a separate decision. Do not retain obsolete frontend state or add compatibility or migration code for retired Tool/table bookmarks or scenario data.
- Automatically prefetching Rule images for offline use is a [later discussion](../next-features.md#to-be-discussed-later); preserve existing on-demand image caching for now.
