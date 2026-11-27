# 01: Core module invariant

**What to build:** Every system has exactly one core module. Enforce it at the database level, backfill existing zero-core systems, and make the importer synthesize an empty core when a manifest declares none (importing the system index into it) while failing cleanly on more than one core. Establish that a system is publicly available only when its core has a released version, and drop the frontend's fallback to the first module.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] A system cannot hold two core modules; the API and importer reject a second core cleanly.
- [x] Importing a manifest with no core creates one empty core and imports the system index into it.
- [x] Importing a manifest with duplicate cores fails without partial writes.
- [x] Existing zero-core systems are backfilled with an empty core.
- [x] A reusable query/helper answers whether a system is publicly available (core has a released version).
- [x] Frontend content composition no longer falls back to the first module when no core is flagged.
- [x] Tests cover the invariant, synthesis, hard failure, backfill, and public-availability gate.

## Comments

Implemented in `a5f436b` on `tickets/frontend-menu-restructure`. Adds the one-core DB constraint, importer synthesis/hard-failure paths, backfill/reconciliation, public-availability helper, and removes the frontend first-module fallback.
