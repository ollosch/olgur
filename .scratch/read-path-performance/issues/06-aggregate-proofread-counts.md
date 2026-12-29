# 06: Aggregate proofread counts in SQL

**What to build:** Replace the PHP grouping of every proofread row in a System with a database aggregation that keeps the status map contract and constant query count.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Update `backend/app/Http/Controllers/ProofreadController.php::status` to query `proofreads` with SQL grouping (`COUNT(DISTINCT user_id)` per entity key plus a current-user `me` aggregate/expression) instead of loading every row and grouping in PHP; preserve `threshold` default/custom behavior and response serialization.
- [ ] Coordinate entity key shape (`entity_id` vs `(entity_type, entity_id)`) and visibility filtering with the separate security `proofread-projection` ticket if it lands first; this ticket owns SQL aggregation/query cost only and must not change authorization/projection semantics independently.
- [ ] Add tests in `backend/tests/Feature/ProofreadControllerTest.php` for distinct-user counts, multiple rows by same user (idempotent unique), `me` true/false per user, empty system, entity types, and a query-count assertion that status cost does not grow with proofread row count.
- [ ] Verify `docker exec olgur-workspace-1 composer test`.
