# 08: Add query-count guardrails and finalize read-path docs

**What to build:** Lock in the read-path performance contracts with cross-cutting query-count regression coverage and complete the reference documentation updates.

**Blocked by:** 01, 02, 03, 04, 05, 06, 07

**Status:** ready-for-agent

- [ ] Add a focused backend query-count regression suite (for example `backend/tests/Feature/ReadPathCostTest.php`) that seeds small vs large Systems/Modules and asserts flat query counts for System/Module listings, manifest, Discoverable, lint policy, rule-number conflicts, proofread status, and version content cache read/back-edit flows. Use query counts/row counts as the benchmark guardrail instead of timing assertions.
- [ ] Verify the pagination, permission-map, cache-TTL/forget, and proofread-aggregation contracts are documented in `docs/reference/backend.md`, and that affected frontend reference maps (`docs/reference/frontend/stores.md`, `flows.md`, `types.md`) describe the full-page reader load behavior accurately.
- [ ] Run the full backend suite `docker exec olgur-workspace-1 composer test` and, if any frontend files changed in this ticket, `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`.
