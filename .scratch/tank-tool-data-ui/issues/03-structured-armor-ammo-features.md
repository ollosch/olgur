# 03: Structured armor, ammunition, close-defense, and feature display

**What to build:** Replace raw text formatting in the Reference detail with structured game-like presentation: an Armor grid (Front/Side/Rear × Hull/Turret) with AF badges, one structured row/chip per ammunition type with depletion number and availability dates/theater, and readable structured stats/chips for close defense/smoke dispensers and features.

**Blocked by:** 01: Clean normalized unit schema with structured notes and exceptions

**Status:** ready-for-agent

- [ ] Armor renders as a 3×2 grid (Front/Side/Rear columns × Hull/Turret rows) of AF badges, clearly distinguishing unarmored/partial cells and showing unsupported/issue state when applicable.
- [ ] Ammunition renders one structured row/chip per ammo type with type, prominent depletion number, and dates/theater; multiple depletion schedules appear separately; unknown tokens are flagged subtly; no raw `|`-separated display leaks.
- [ ] Close defense/smoke dispensers and features render as structured readable stats/chips/labels rather than comma-separated raw strings, including corrected usage/date display (`sN 7 from 1944`, not `74`).
- [ ] Absent optional fields are omitted and meaningful zero values (armor 0, size 0/Average) remain visible.
- [ ] Markup-containing labels still use the safe RuleContent renderer.
- [ ] Existing screen-reader labels, touch targets, container-query responsiveness, and test hooks remain intact.
- [ ] Reference/unit formatting tests cover armor grid states, ammo schedules/chips/unknown tokens, close defense/features formatting, zero vs absent values, and responsive markup.
