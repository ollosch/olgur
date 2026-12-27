# 03: TEC local preferences and pure filtering/search helpers

**What to build:** Device-local TEC preference persistence plus pure helpers for visible rows/columns and terrain search, with tests.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Add `frontend/src/lib/terrainChartPreferences.ts` using the existing `frontend/src/lib/storage.ts` safe helpers and key `settings.terrainEffectsChart.preferences`, with defaults `{ pto: false, dto: false, hiddenColumns: ['kindle', 'notes'], hiddenRows: [] }`. Implement parse/normalize/save/load/toggle/reset helpers, filtering unknown column/row IDs, forcing `terrain` visible, and gracefully handling malformed JSON.
- [ ] Add pure chart filtering helpers: given the dataset + preferences, compute visible columns in canonical order, visible rows (B always, F when `dto`, G when `pto`, minus hidden rows), and the single flat table row order sorted alphabetically by terrain label (case-insensitive; tie-break chart order B → F → G then source order), keeping chart id/badge metadata per row.
- [ ] Add pure in-tool search helper: filters rows by terrain label (case-insensitive prefix/contains priority), optionally rule/crossRef/aliases; returns visible matches plus a hint model when hidden F/G rows match but the chart is toggled off. Search does not mutate preferences.
- [ ] Add pure Super Search published-entry helper if useful: map all TEC rows across charts to published entries with chart/rule snippets and disambiguated duplicate labels.
- [ ] Add unit tests for defaults/load-save round trip/normalize/reset/toggles, visible columns/rows with PTO/DTO combinations and hidden IDs, search ranking/clearing/hints, and published-entry mapping.

## Testing

- Vitest pure tests for preferences, visibility computation, and search/hint behavior including malformed storage and unknown IDs.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Vue components/tool surface (ticket 04).
- Super Search module changes (ticket 05).
