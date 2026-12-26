# 02: Formation roster compiler and regenerated Arracourt roster

**What to build:** Add a reusable backend Artisan command that compiles the lean Formation roster from a game's raw counter archive and roster manifest, and use it to regenerate the Arracourt roster including `supportType`.

**Blocked by:** 01 — Counter extraction guide and Arracourt counter archive

**Status:** ready-for-agent

- [ ] Add backend compiler service and Artisan command `formations:compile` (default Arracourt manifest/output, optional manifest argument and `--output=`), analogous to `tables:compile`.
- [ ] Read the manifest (`id`, `name`, `counterArchive`, sides/formations `id`/`name`/`color`) and raw archive (`sources`, `counters`); join counters by `formationId`; build formation `units` from `kind: "unit"`, side `independents` from `formationId: null`; preserve archive order for units and manifest order for sides/formations.
- [ ] Derive roster fields: `steps` from front (fail if back exists with different steps); `hasAv` true if either side has AV; `supportOnly` true when a Support-labelled side exists and no regular side; `static` true if either side is Static; `supportType` from the Support-labelled side AV type, else front AV type, else back AV type, normalizing `light` to `limited` (`red|limited|standOff`, required when `hasAv`); formation `intrinsicArtillery` from `<formationId>-hq` front value (missing = 0); exclude HQ/Combat Trains from tracked units.
- [ ] Fail loudly with clear errors on missing/invalid manifest or archive, duplicate IDs, unknown/mismatched side or formation references, missing formation HQ, invalid AV/support data, or front/back step mismatch.
- [ ] Regenerate `backend/data/bcs/arracourt_formations.json` from the archive/manifest and confirm existing formation colours/names/artillery and unit membership are preserved plus valid `supportType` for all AV units/independents.

## Testing

- Add Pest unit/feature tests with checked-in fixture manifest/archive (not gitignored data) covering successful compilation output, ordering, all derived fields including Light→Limited Support type, default paths/options, and each failure case.
- Run `docker exec olgur-workspace-1 composer test`; 100% coverage/type coverage, Pint, Rector, and PHPStan must pass.
- Update backend docs/reference in ticket 10; report generated roster summary (counts and Support type distribution).

## Out of scope

- Runtime reading/importing of the raw archive.
- Promoting HQs, Combat Trains, combat values, or Breakthrough into the runtime roster.
- Markers; extracting future games.
