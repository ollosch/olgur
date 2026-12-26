# 06: Formation card and detail layout refinements

**What to build:** Apply the agreed card and detail presentation changes: natural sorting, colour-coded short MSR labels and cycling, compact marker row, equal-width AV/non-AV step lines, formation colour chips, and assigned independents in formation detail.

**Blocked by:** 02 — Roster schema and augmented Arracourt data; 03 — Support rules and formation step totals; 04 — Intrinsic and assigned artillery

**Status:** ready-for-agent

- [ ] Sort in-play formation tiles and the Add Formation picker naturally, case-insensitively by name within each side; keep roster JSON order unchanged.
- [ ] Formation step bars use shared fixed-width step pips globally (short bars shorter, fixed row wrap) and render two lines (`AV` and `Non-AV`) with per-line counts, including assigned in-play independents; update tiles and detail header.
- [ ] Formation colour stripe/chip appears on formation tiles, detail header, and Add Formation picker.
- [ ] Detail markers become one compact row: Fatigue stepper with no visible `Fatigue` label, Prepared Defense, single cycling MSR button, Done. MSR labels/colours are `MSR` green, `MSR1` yellow, `MSR2` red on both cards and detail, cycling Complete → Blocked 1 → Blocked 2 → Complete; accessible labels/tooltips retain full names.
- [ ] Assigned in-play independent units appear in the selected formation's Units list marked `Assigned`, with step controls and unassign control; Support-only lock reflects in the Support UI.
- [ ] Update component/surface tests and fixtures; full frontend checks pass.
