# 04: Intrinsic and assigned artillery

**What to build:** Split artillery into fixed intrinsic points from the roster formation/HQ and editable assigned generic points, while the side pool holds unassigned generic points.

**Blocked by:** 02 — Roster schema and augmented Arracourt data

**Status:** ready-for-agent

- [ ] State tracks assigned generic artillery separately (`assignedArtilleryPoints` or equivalent) and no longer stores intrinsic artillery as editable state. Intrinsic comes from the roster snapshot; usable total = intrinsic + assigned.
- [ ] Side pool remains the unassigned generic pool with +/- controls.
- [ ] Remove the five-point per-formation cap; assign/unassign/move operate on assigned points only; removing a formation returns only its assigned points to the side pool while intrinsic stays with the formation concept.
- [ ] Update the detail view, artillery move dialog, formation tile/side totals and serialization/load so intrinsic and assigned are readable separately and only assigned is editable. Keep existing layout work for ticket 06.
- [ ] Update pure state, store, and surface tests; full frontend checks pass.
