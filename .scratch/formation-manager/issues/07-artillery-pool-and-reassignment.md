# 07: Artillery point pool and reassignment

**What to build:** Each side has an unassigned artillery point pool alongside per-formation artillery counts. Points can be unassigned from a formation, assigned from the pool, and moved between formations without loss or duplication; removing a formation returns its points to its side's pool.

**Blocked by:** 03 — Formation markers and detail panel

**Status:** ready-for-agent

- [ ] State documents include a per-side `unassignedArtilleryPoints` pool defaulting to zero and editable with keyboard-free increment/decrement controls.
- [ ] Assigning one point moves it from the side pool to a formation up to the per-formation cap of five; unassigning moves one point from a formation back to the side pool; zero/negative pool values are prevented.
- [ ] Moving a point from one formation to another is possible without loss or duplication, preserving the side total.
- [ ] Removing a formation from play returns its artillery points to its side pool.
- [ ] Pool and formation counts persist through Save/load and tolerate missing fields via defaults.
- [ ] Pure state, store, and surface tests cover assignment, unassignment, direct/indirect movement, caps, formation removal, and persistence; full project checks pass.
