# 03: Support rules and formation step totals

**What to build:** Make Support follow AV eligibility and Support-only rules, prevent independent Static assignment, and include assigned independent units in formation totals and AV/non-AV splits.

**Blocked by:** 02 — Roster schema and augmented Arracourt data

**Status:** ready-for-agent

- [ ] Support candidates are only in-play AV (`hasAv`) intrinsic units and in-play AV independent units already assigned to that formation. Unassigned, waiting, non-AV, and static-independent units are excluded.
- [ ] Independent Static units cannot be assigned to a formation.
- [ ] Support-only units automatically enter Support when their formation is added or when they move into play / are assigned; they cannot be removed or cleared from Support while in play. Independent Support-only units can still be reassigned between formations with Support following them, and waiting Support-only units are not in Support.
- [ ] Formation step totals include in-play intrinsic units plus in-play assigned independent units; waiting units are excluded. Provide AV and non-AV per-line current/starting totals and an overall total, classifying units by their `hasAv` flag.
- [ ] Update store transitions and existing tests/fixtures; support-only locking and assignment guards are covered by pure state and store tests.
- [ ] Full frontend checks pass; report behaviour and remaining concerns.
