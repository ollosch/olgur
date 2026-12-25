# 06: Independent units and reassignment

**What to build:** Each side's independent units are held in the manager, can be moved into play, and can be assigned to formations or moved between formations without losing steps. Assignment is exclusive, Support follows assignment rules, and removing a formation unassigns its independent units.

**Blocked by:** 05 — Waiting-arrival units

**Status:** ready-for-agent

- [ ] Each side's roster independent units are held in state as waiting, unassigned, at roster steps; the UI shows independent units separately from formations with unassigned and assigned groups and keyboard-free move-in/move-to-waiting actions.
- [ ] An in-play independent unit can be assigned to any in-play formation on its side, moved directly from one formation to another, or unassigned, preserving its steps and never being assigned to two formations.
- [ ] Moving, unassigning, or sending an independent unit to waiting clears any Support reference to it from the old formation; independent units waiting or unassigned are not eligible for formation Support.
- [ ] Formation Support choices include independent units currently assigned to that formation, and Support step display/editing uses the same independent unit state.
- [ ] Removing a formation from play sets its assigned independent units back to unassigned while preserving their steps.
- [ ] Independent assignment state saves/loads with tolerant unknown-reference handling; pure state, store, and surface tests cover assignment exclusivity, moves, Support clearing, formation removal, and persistence; full project checks pass.
