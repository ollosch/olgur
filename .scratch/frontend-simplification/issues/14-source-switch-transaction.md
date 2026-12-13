# 14: Make a source switch a transaction

**What to build:** Turn Draft/Released switching into one operation that checks availability, prepares the target source, swaps content and the open Rule identity together, and returns an outcome. The selected source must not flip before the target maps are ready.

**Why:** `switchViewMode` returns nothing, silently refuses unavailable sources, and sets `viewMode` before the staging maps swap. The header re-resolves the open Rule afterwards, while bookmarks and history can navigate against the old frame. A slow switch can render an outgoing Rule under the incoming source.

**Files:** `frontend/src/stores/content.ts` (`switchViewMode`), `frontend/src/components/systems/SystemHeader.vue`, `frontend/src/components/systems/HistoryTab.vue`, `frontend/src/components/systems/BookmarksTab.vue`, `frontend/src/views/RuleDetailView.vue`.

**Blocked by:** 13: Make reader entry one operation

**Status:** resolved

**Recommendation:** Worth exploring

- [x] The switch prepares the target into the existing one-shot staging map without presenting it as selected.
- [x] Content maps, the selected source, and the open Rule identity commit together at one explicit point.
- [x] An unavailable target returns a reason and leaves the current source and Rule untouched.
- [x] Bookmark and history navigation consume the switch outcome instead of re-checking source state or navigating optimistically.
- [x] The open Rule is translated by stable id once; no outgoing-source frame is rendered under the new source label.
- [x] The staging map remains one-shot; no second in-memory source cache is retained.
- [x] Tests cover slow/failed/unavailable switches and open-Rule identity continuity from header, bookmark, and history entry points.

## Comments

`switchViewMode(mode, { openRule? })` is now one transaction returning a `SourceSwitchOutcome` (`ok`, `reason`, `mode`, `ruleId`, `failures`). Reasons are `switched`, `unchanged`, `unavailable`, `failed`, `busy`, and `stale`. Availability is checked first; the target is prepared into a one-shot `ContentMaps` plus a staging `ContentLoadFailures` map through the existing content-kind loader (now with optional `source` and `failures` options, precedence unchanged). The commit point replaces the active maps, failure map, `viewMode`, and persisted device source together. An empty but successfully loaded source still commits; only a target with nothing loaded and at least one kind failure is `failed`. A translated Rule id is computed once from the committed maps: stable `id` first, then number within its Module (or system-wide when unambiguous) for older snapshots.

`SystemHeader.vue` awaits the outcome, keeps the outgoing label while the target loads, replaces the route with the returned id (or opens the system TOC when the open Rule has no counterpart), and no longer re-resolves by number. `BookmarksTab.vue` and `HistoryTab.vue` always call the switch, navigate only from an `ok` outcome using the translated id, and never set source state or check availability themselves. `RuleDetailView.vue` needed no change: the existing `viewSwitching` loading indicator remains, and atomic commit means an outgoing Rule is never shown under the new label.

`source-switch-transaction.spec.ts` covers slow atomic commit, unavailable, completely failed, empty-success, partial with per-kind failures, busy, stale, number fallback, unchanged, and bookmark/history navigation (including a slow bookmark that must not navigate early and a refused switch that must stay put). `SystemHeader.spec.ts` covers the slow label flip, navigation from the outcome without re-resolution, the TOC fallback, and no navigation on refusal. Frontend tests (803), type checking, oxlint, eslint, and formatting pass.
