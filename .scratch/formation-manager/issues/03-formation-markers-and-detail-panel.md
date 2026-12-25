# 03: Formation markers and detail panel

**What to build:** The Formation Manager presents formations as touch-friendly tiles with step totals and status, and clicking a formation swaps the opposite side panel to its detail view. The detail view tracks the formation markers: Fatigue, Prepared Defense, three-state MSR, Done, and per-formation artillery count, with Clear Done available for all formations.

**Blocked by:** 02 — Save and load Formation Manager state in one server slot

**Status:** ready-for-agent

- [ ] Formation tiles show formation name, current/starting step totals, and visible status indicators such as Fatigue, Prepared Defense, artillery points, MSR, Done, and Support presence.
- [ ] Selecting a formation shows its detail in the opposite side panel; closing detail returns to the side list; Done formations are visibly dimmed and Clear Done asks for confirmation before clearing all Done flags.
- [ ] Detail controls allow changing Fatigue among Fresh and Fat-0 through Fat-4, toggling Prepared Defense, setting MSR to Complete/Blocked Level 1/Blocked Level 2, toggling Done, and changing the per-formation artillery count up to its cap, all using keyboard-free controls/pickers.
- [ ] State changes mark the document unsaved and are included in Save/load round trips with existing values used as defaults when loading older partial state.
- [ ] The formation detail/tile behavior reuses the retired manager's interaction patterns where compatible.
- [ ] Pure state, store, and surface tests cover each marker, Clear Done confirmation, persistence round-trips, and responsive rendering; full project checks pass.
