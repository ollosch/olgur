# 05: Super Search tool-published results seam and TEC terrain navigation

**What to build:** Extend Super Search so tools can publish searchable result groups, register TEC terrain rows, and open the TEC tool on a highlighted, scrolled row.

**Blocked by:** 03, 04

**Status:** ready-for-agent

- [ ] Extend `frontend/src/lib/search.ts` with the generic tool-published results contract: optional published groups in `SearchInput` (provider id/label, entries with id/label/aliases/snippet/target), a generic tool-entry target/toolId+entryId, ranking on label+aliases using existing exact/prefix/contains rules, scoped result cap/show-all expansion, and published groups returned after built-in groups under their provider label with collision-safe group identity. Preserve existing rule/index/table/sop/tool behavior and ordering.
- [ ] Update `SearchGroup`/`SearchResult`/`SearchResultKind`/overlay plumbing as needed so groups can carry provider id/label keys and `expandedKinds` can expand each published group independently. Update `GlobalSearchOverlay.vue` to render published groups with the existing result-list/separator/show-all UX and dispatch tool-entry selection.
- [ ] Add the TEC tool-name entry (`Terrain Effects Chart`, aliases `Terrain`, `TEC`, `Terrain Chart`) in `GlobalSearchOverlay.vue` (ordinary Tools group entry opening the tool). Keep Tank Tool names as provided by the Tank spec.
- [ ] Publish TEC terrain entries (from ticket 03 helper) when the ASL TEC tool is available: group id `terrain`, label `Terrain`, entry label = terrain label, snippet identifies chart/rule (e.g. `B · 13. · Woods`); duplicate terrain names across charts disambiguated in snippet/order. Entries cover B/F/G rows regardless of current PTO/DTO/row preferences, ordered alphabetically by label (then chart/rule). Cell contents/notes are not searched.
- [ ] Selection flow: close overlay, open TEC tool with target row id; TEC surface clears in-tool search, ensures the owning chart and target row are shown via transient override (without modifying saved preferences), applies a clear row highlight, and scrolls the row into view after DOM update (mockable `scrollIntoView({ block: 'center' })`). Highlight clears on search/filter/settings change or another selection; transient reveal resets appropriately.
- [ ] Tests: published group ranking/pagination/scoping and collision safety; overlay rendering/selection of terrain entries; tool-name entries; TEC transient reveal of hidden PTO/DTO/row prefs without storage mutation; highlight/scroll call; clearing behaviour.

## Testing

- Pure search module tests plus GlobalSearchOverlay and TEC surface component tests for published results, selection, transient reveal, highlight, and scroll.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Publishing Tank Tool unit rows (generic seam should make future use straightforward).
- Route/deep-link URLs for terrain rows.
- Editing TEC data or preferences via Super Search.
