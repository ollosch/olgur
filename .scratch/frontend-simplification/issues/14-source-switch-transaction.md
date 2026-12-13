# 14: Make a source switch a transaction

**What to build:** Turn Draft/Released switching into one operation that checks availability, prepares the target source, swaps content and the open Rule identity together, and returns an outcome. The selected source must not flip before the target maps are ready.

**Why:** `switchViewMode` returns nothing, silently refuses unavailable sources, and sets `viewMode` before the staging maps swap. The header re-resolves the open Rule afterwards, while bookmarks and history can navigate against the old frame. A slow switch can render an outgoing Rule under the incoming source.

**Files:** `frontend/src/stores/content.ts` (`switchViewMode`), `frontend/src/components/systems/SystemHeader.vue`, `frontend/src/components/systems/HistoryTab.vue`, `frontend/src/components/systems/BookmarksTab.vue`, `frontend/src/views/RuleDetailView.vue`.

**Blocked by:** 13: Make reader entry one operation

**Status:** ready-for-agent

**Recommendation:** Worth exploring

- [ ] The switch prepares the target into the existing one-shot staging map without presenting it as selected.
- [ ] Content maps, the selected source, and the open Rule identity commit together at one explicit point.
- [ ] An unavailable target returns a reason and leaves the current source and Rule untouched.
- [ ] Bookmark and history navigation consume the switch outcome instead of re-checking source state or navigating optimistically.
- [ ] The open Rule is translated by stable id once; no outgoing-source frame is rendered under the new source label.
- [ ] The staging map remains one-shot; no second in-memory source cache is retained.
- [ ] Tests cover slow/failed/unavailable switches and open-Rule identity continuity from header, bookmark, and history entry points.
