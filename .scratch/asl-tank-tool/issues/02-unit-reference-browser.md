# 02: Tank Tool Reference tab — unit browser and detail view

**What to build:** A searchable/filterable vehicle and ordnance reference browser with a safe, responsive detail view.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Add `frontend/src/types/asl.ts` and `frontend/src/lib/asl/units.ts` with defensive parsing/normalization helpers for raw vehicle/ordnance game-data records: field labels, HTML stripping for display, `csize`/`am`/`special` normalization helpers (detect overline/underline flags and superscripts without losing base text), and a weapon-profile derivation helper reusable by later tickets.
- [ ] Implement the Reference tab inside the Tank Tool surface (`frontend/src/components/tank/`), using the retired Unit Browser interaction patterns from `048e5f6^:frontend/archive/standalone-tools/` as reference only (no old registry/flags/IndexedDB).
- [ ] Provide debounced name search, All/Vehicles/Ordnance segmented filter, nation selector (only nations present), alphabetical list with result count, and a selected-unit empty state.
- [ ] Show unit detail grouped under Identity, Armor/Target, Armament, Movement, and Notes for vehicles, and Identity, Weapon, and Notes for ordnance; omit empty fields; render `note`/`dagger`/`notes` through the safe rule-content renderer with rule links/acronyms.
- [ ] Responsive layout via component container queries: narrow (docked panel/phone) vertical list → detail with a Back button; wide (full-screen modal on half PC) horizontal two-pane list + detail. Keep the selected list row visible. Use touch-sized controls.
- [ ] Add tests for parsing/normalization helpers and component behavior: search/filter/nation, selection, empty states, notes rendering path, back navigation, and responsive container-query hooks. Use existing test helpers/fixtures.

## Testing

- Pure parser tests for representative vehicle/ordnance records including `csize` spans, empty fields, non-numeric `ma`, unarmored/partial `af`, and `ta`.
- Component tests for list/detail, filters, search, responsive hooks, and safe notes rendering.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Counter artwork/counter preview rendering.
- Kill Matrix and To Hit tabs.
- Bookmarks or persistence.
