# 03: Roster Support type schema and Formation state v3

**What to build:** Extend the runtime Formation roster schema with per-unit Support type and bump the Formation state document to version 3 so the embedded roster snapshot includes it.

**Blocked by:** 02 — Formation roster compiler and regenerated Arracourt roster

**Status:** ready-for-agent

- [ ] Add `FormationSupportType = 'red' | 'limited' | 'standOff'` and `supportType` on roster units/independents (`supportType` null/omitted for non-AV).
- [ ] Validate strictly in the roster parser: every `hasAv: true` unit/independent requires one of the three Support types; reject unknown values and non-null `supportType` on non-AV units; update roster fixtures and parser tests.
- [ ] Include `supportType` in the embedded roster snapshot copy/serialization/load (snapshot remains authoritative).
- [ ] Bump `FORMATION_STATE_VERSION` to 3; reject version-2 and other non-3 documents with the existing unsupported-version tolerant-load warning/empty state (no migration code); update state/store/fixture tests to v3.

## Testing

- Roster parser tests for all valid Support types, rejection cases, and missing/null behavior; state document v3 round-trip and snapshot preservation; version-2 rejection warning; store load/save persists snapshot `supportType`.
- Full frontend unit tests, type-check, lint, and build pass.

## Out of scope

- Data migration/preservation for saved v2 state.
- UI display of Support type (tickets 04–07) and docs updates (ticket 10).
