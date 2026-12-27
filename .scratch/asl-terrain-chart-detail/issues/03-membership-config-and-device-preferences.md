# 03: Restructure membership config for SOP/TEC tool preferences and device context

**What to build:** Replace `ignored_tags` with nested `sop.hidden_topics`, add `terrain_chart` (`{ pto, dto, bookmarks }`) in the membership `config` object, and wire per-System device working copies and SOP-style adapters.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Backend: restructure `App\Data\MembershipConfig` so top-level `ignored_tags` becomes `sop: { hidden_topics: string[] }` and add `terrain_chart: { pto: bool, dto: bool, bookmarks: string[] }`. Include both in `fromArray`/`toArray` so partial `PATCH /me/memberships/{system}` merges preserve them alongside `bookmarks`/`selected_module_id` (saving only one tool key must not wipe the other); remove old `ignored_tags` handling. Add validation rules in `UpdateMembershipConfigRequest` (`config.sop` array/object, `config.sop.hidden_topics` array of strings; `config.terrain_chart` array/object, `pto`/`dto` boolean, `bookmarks` array of strings). Add/adjust backend tests for round-trip, cross-key merge preservation, and invalid shapes; update existing ignored_tags tests to the new shape.
- [ ] Frontend types: add `sop?: { hidden_topics?: string[] }` and `terrain_chart?: TerrainChartPreferenceState` to `MembershipConfig`; define serializable preference state type. Update existing SOP config reads/writes/tests from `ignored_tags` to `sop.hidden_topics` (`content.ts` session seeding, `SystemView` adapters, fixtures/docs as needed).
- [ ] Frontend `readerContext`: add per-System device working copy field (`terrainChart`/similar) in persisted `reader.context` and active session, with session/saved getters and setter mirroring `hiddenTopics` (including normalization/load defaults).
- [ ] Frontend `SystemView` (or a small adapter composable) supplies TEC preference adapters mirroring SOP: effective state = active session → membership `config.terrain_chart` → device copy; `updatePreferences` writes device/session copy immediately; `savePreferences(state)` calls `membershipStore.updateMembership(systemId, { terrain_chart: state })`, updates device copy on success, returns ok; Save available only when online, signed in, membership present. Signed-out/offline readers use device copy and cannot save.
- [ ] Update tests: backend membership feature tests; frontend readerContext tests; membership store merge/payload tests; SystemView adapter/save/offline behavior tests (can be added alongside UI tests in ticket 04 if wiring requires surface). Do not keep the old localStorage preference key.

## Testing

- Backend `composer test` (or full required backend suite) inside `docker exec olgur-workspace-1 composer test` since PHP changes are required.
- Vitest tests for readerContext and config flow; full frontend checks.

## Out of scope

- Surface UI/detail view (ticket 04); save-game architecture beyond membership config/device copy.
