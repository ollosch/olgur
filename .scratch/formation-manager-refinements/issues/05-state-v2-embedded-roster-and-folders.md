# 05: Formation state v2 with embedded roster and folders

**What to build:** Bump the Formation state document to version 2 with an authoritative embedded full roster snapshot, per-side folders with formation assignment, and folder summary helpers. Drop old version-1 state with a tolerant-load warning (no migration).

**Blocked by:** 03 — Support rules and formation step totals; 04 — Intrinsic and assigned artillery

**Status:** ready-for-agent

- [ ] Version 2 document embeds a full roster snapshot (id/name, sides, formations with colour/intrinsicArtillery, units/independents with steps and hasAv/supportOnly/static). Loading a saved state uses the embedded snapshot as authoritative; current single-slot UI still opens from an active module and saves the snapshot. No standalone loader.
- [ ] State includes per-side folders: flat list with unique non-empty names and ordering, plus folder assignment on each selected formation state. Support create/rename/delete (delete moves formations to Unfiled), assign/unassign, empty folders persist, removing a formation drops membership.
- [ ] Provide pure helpers for folder assignment and folder summary counts (formation count, unit count, AV and non-AV step totals current/starting), including Unfiled.
- [ ] Serialization/loading/version handling: version 2 round-trip; version 1 or malformed state rejected/discarded with warning; missing optional fields default; unknown folder/formation references handled tolerantly.
- [ ] Store actions for folder operations and document updates; update tests/fixtures. UI folder rendering is ticket 07.
- [ ] Full frontend checks pass; report behaviour and concerns.
