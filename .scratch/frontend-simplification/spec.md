# Frontend simplification and local-first content

**Status:** needs-info — Tool and standalone-table cleanup is authorized; layout and local-first details remain a discussion draft.

## Direction

Start from the current frontend, not a historical checkout. Remove the existing Tool and standalone table implementation vigorously, including unused code and integrations; do not merely hide it. Preserve the current backend as the foundation. Targeted backend changes may be considered where justified, but a backend rollback or general redesign is not intended.

Preserve the current Tool and table components in an inactive folder for future reference, along with useful supporting code where needed. They are dead reference code: they must not be part of the active frontend and do not need working imports or compatibility support. The future Tool and table architecture is a separate discussion; do not rebuild it as part of this work.

Remove Tool/table-specific discovery, search, bookmarks, shortcuts, flags, state, and other dead frontend code. Retain the navigation and shortcuts for the remaining reader features.

## Keep

- The complete authentication system, the main Rule reading area, and the left panel's Tree, Index, Rule bookmarks, and history.
- Systems, Modules, Memberships, Subscriptions, search, Rule and Index editing, proofreading, broken-link checking, releases, and versioning.
- Game data and its backend: it includes the SOP and data for Tools and tables. The SOP remains active; Tool and standalone table features do not.
- The behavior delivered by system-content issues 01–03: cross-Module Rule links, Module-specific Index entries, and Core SOP fallback.
- Existing embedded HTML tables in Rule content. Their known rendering issue is deferred; do not remove or convert that content as part of this refactor.

## Layout

- Keep the main Rule area and left-panel contents as they are for now. On smaller screens the left panel is opened over the Rule area.
- Show SOP, and eventually Tools and tables, in the right panel on screens wider than 1500px; use a full-screen modal on smaller screens.
- Panels can be resized, with width and pin preferences remembered on the device. When the screen is sufficiently wide, keeping a panel visible should not require an extra pin action. Exact pinning and resizing behavior and responsive thresholds are provisional and will be refined through use.

## Content caching and offline

- Automatically maintain a persistent local copy of content and load the in-memory reader from that copy. Refresh the local copy in the background when online; there is no separate “make available offline” button.
- Live content and Released content use the same caching approach while remaining distinct data sources.
- Rule and Index editing and other server-backed changes are online only. Do not introduce an offline write queue. Preserve an already-open editor's unsaved input in memory through a temporary disconnect.
- The initial cold offline reading target is previously accessible cached Released content; access is rechecked when connectivity returns. An existing Live session remains in memory through a temporary disconnect.
- Future Tools may keep their own state locally and synchronize it later. Tool-state storage and synchronization are not part of this refactor.

## Deferred and open

- The old Tool/table registry, override, formation-content, and numbered-slot proposals in issues 05–07 and 11 are superseded; those issues have been removed. Do not implement the old proposals.
- Existing backend records and ignored source data are not to be deleted without a separate decision. Do not retain obsolete frontend state or add compatibility or migration code for retired Tool/table bookmarks or scenario data.
- Cold-offline access to Live content is a [later discussion](../next-features.md#to-be-discussed-later), not a prerequisite for this refactor.
- Deferred issues are recorded in [Bugs to tackle later](../bugs-to-tackle-later.md).
