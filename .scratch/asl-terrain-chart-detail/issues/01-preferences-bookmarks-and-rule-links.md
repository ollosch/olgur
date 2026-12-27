# 01: TEC bookmark preferences and rule-reference helpers

**What to build:** Replace column/hidden-row preferences with bookmark/PTO/DTO preferences and add pure helpers for bookmark-first ordering, search/list eligibility, and Rule# mapping.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Update `frontend/src/lib/terrainChartPreferences.ts` to `{ pto, dto, bookmarks: string[] }` defaults `{ pto: false, dto: false, bookmarks: [] }`. Remove column/hidden-row fields and helpers. Normalize unknown/duplicate bookmark IDs against the dataset with deterministic order. Provide parse/normalize/toggle PTO/DTO/bookmark/reset helpers and tests (malformed/unknown IDs, dedupe, round trip).
- [ ] Update `frontend/src/lib/terrainChart.ts`: list eligible rows by chart toggles only (no hiddenRows), helpers for bookmark-first ordering and search, published entries unchanged; add pure rule-reference mapping for a row (`D10.` → `D.10`; otherwise `${chartId}.${rule}` without trailing dot) used by the detail Rule# link. Update existing helper tests.
- [ ] Remove old `settings.terrainEffectsChart.preferences` localStorage usage/constants (device/account persistence arrives in ticket 03); keep pure defaults/normalization reusable.
- [ ] Update helper/preference tests for new shape, bookmark-first alphabetical ordering, PTO/DTO filtering, search/hints, published entries, and rule refs.

## Testing

- Vitest pure tests for all helpers; no component/UI work in this ticket.
- No backend changes in this ticket (ticket 03).

## Out of scope

- Membership/backend persistence and Surface/UI wiring (tickets 03/04).
- Railroads data (ticket 02).
