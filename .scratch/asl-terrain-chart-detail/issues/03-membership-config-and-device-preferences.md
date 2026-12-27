# 03: Store TEC preferences in membership config and device reader context

**What to build:** Persist `{ pto, dto, bookmarks }` alongside SOP `ignored_tags` in the membership `config` object, with a per-System device working copy and SOP-style adapters.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Backend: extend `App\Data\MembershipConfig` with `terrainChart` serialized as config key `terrain_chart` (`pto: bool`, `dto: bool`, `bookmarks: string[]`), include it in `fromArray`/`toArray` so partial `PATCH /me/memberships/{system}` merges preserve it alongside `bookmarks`/`ignored_tags`/`selected_module_id`; add validation rules in `UpdateMembershipConfigRequest` (`config.terrain_chart` array/object, `pto`/`dto` boolean, `bookmarks` array of strings). Add/adjust backend tests for merge/round-trip and invalid shapes.
- [ ] Frontend types: add `terrain_chart?: TerrainChartPreferenceState` (or equivalent) to `MembershipConfig`; define serializable preference state type.
- [ ] Frontend `readerContext`: add per-System device working copy field (`terrainChart`/similar) in persisted `reader.context` and active session, with session/saved getters and setter mirroring `hiddenTopics` (including normalization/load defaults).
- [ ] Frontend `SystemView` (or a small adapter composable) supplies TEC preference adapters mirroring SOP: effective state = active session → membership `config.terrain_chart` → device copy; `updatePreferences` writes device/session copy immediately; `savePreferences(state)` calls `membershipStore.updateMembership(systemId, { terrain_chart: state })`, updates device copy on success, returns ok; Save available only when online, signed in, membership present. Signed-out/offline readers use device copy and cannot save.
- [ ] Update tests: backend membership feature tests; frontend readerContext tests; membership store merge/payload tests; SystemView adapter/save/offline behavior tests (can be added alongside UI tests in ticket 04 if wiring requires surface). Do not keep the old localStorage preference key.

## Testing

- Backend `composer test` (or full required backend suite) inside `docker exec olgur-workspace-1 composer test` since PHP changes are required.
- Vitest tests for readerContext and config flow; full frontend checks.

## Out of scope

- Surface UI/detail view (ticket 04); save-game architecture beyond membership config/device copy.
