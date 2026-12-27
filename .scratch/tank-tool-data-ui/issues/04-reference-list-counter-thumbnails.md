# 04: Reference list counter thumbnails and compact rows

**What to build:** Replace the `V`/`O` badge in the Tank Tool Reference list with each unit's front counter thumbnail (lazy-loaded, small fixed size, coloured nationality-code fallback if missing/failed), show name and type code rather than repeated nation text, and preserve list search/filter/responsive behavior.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Each Reference list row shows the front counter image thumbnail loaded lazily at a small fixed size instead of the `V`/`O` badge.
- [ ] Missing or failed images fall back to a coloured nationality code badge (for example blue `GE` for German) with no broken-image placeholder.
- [ ] Row displays unit name and type code; the repeated nation label text is removed while the nation filter remains.
- [ ] Search ranking/debounce, All/Vehicles/Ordnance filter, nation filter, result count, selection persistence, scroll-into-view, responsive master/detail container-query layout, and accessibility hooks remain intact.
- [ ] Dense-list density/performance is checked in the UI; rows remain usable when hundreds of entries are visible.
- [ ] Reference list tests cover thumbnail rendering/lazy loading, fallback code/missing/failed image cases, compact row content, filtering/search, and responsive/a11y hooks.
