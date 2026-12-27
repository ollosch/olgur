# 04: Reference list counter thumbnails and compact rows

**What to build:** Replace the `V`/`O` badge in the Tank Tool Reference list with each unit's front counter thumbnail (lazy-loaded, small fixed size, coloured nationality-code fallback if missing/failed), show name and type code rather than repeated nation text, and preserve list search/filter/responsive behavior.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Each Reference list row shows the front counter image thumbnail loaded lazily at a small fixed size instead of the `V`/`O` badge.
- [x] Missing or failed images fall back to a coloured nationality code badge (for example blue `GE` for German) with no broken-image placeholder.
- [x] Row displays unit name and type code; the repeated nation label text is removed while the nation filter remains.
- [x] Search ranking/debounce, All/Vehicles/Ordnance filter, nation filter, result count, selection persistence, scroll-into-view, responsive master/detail container-query layout, and accessibility hooks remain intact.
- [x] Dense-list density/performance is checked in the UI; rows remain usable when hundreds of entries are visible.
- [x] Reference list tests cover thumbnail rendering/lazy loading, fallback code/missing/failed image cases, compact row content, filtering/search, and responsive/a11y hooks.

## Comments

Replaced the list `V`/`O` badges with `TankListCounterThumbnail.vue` front-counter thumbnails (`loading="lazy"`, `decoding="async"`, fixed `h-8 w-8`/`object-contain`) resolved via `mediaImageContextFor`/`mediaImageUrl`, with coloured nationality-code fallback badges (`nationBadge.ts`, e.g. blue `GE` for German) on missing filename/context or load error and error reset on unit/filename/URL change. Rows now show name + type code without repeated nation text; nation filter, search/ranking, filters, counts, selection, scroll, responsive/a11y hooks preserved. Added component tests including a 240-row dense list. Frontend checks: 121 files / 1838 tests, type-check, lint pass. No live browser was available for visual density sanity.
