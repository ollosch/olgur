# 04: Align Index-entry tree contract

**What to build:** Index-entry tree rules match the database schema and share their structure with Rules: terms are unique per parent, both trees reject self/descendant parents, children order by term, and Index-entry deletion supports re-parent and recursive modes with Draft change records for every affected entry.

**Blocked by:** 03 — One draft-mutation module

**Status:** resolved

- [x] Index-entry term uniqueness is enforced per `(module_id, parent_id, term)`, so the same term is allowed under different parents and rejected under the same parent.
- [x] Rule and Index-entry requests reject a parent that belongs to another Module, is the record itself, or is a descendant of the record.
- [x] Index-entry child ordering uses term consistently; no `sort_order` column is added and the missing-column ordering bug is removed.
- [x] Index-entry deletion accepts the same `re_parent` default and `recursive` modes as Rule deletion and records a Draft change for every affected entry.
- [x] Index-entry deletion no longer depends on the database cascade to delete children silently.
- [x] Tests cover duplicate terms under same versus different parents, parent cycles for both Rules and Index entries, term ordering, and both deletion modes with complete Draft history.
- [x] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.

## Comments

- Resolved. Added shared `App\Services\TreeGuard` + `App\Rules\ValidTreeParent` (used by Rule and Index-entry Store/Update requests) rejecting missing, cross-module, self, and descendant parents. Index-entry uniqueness is now per `(module_id, parent_id, term)` in validation and the migration (generated `parent_key` coalesces NULL parent for root uniqueness on MariaDB/SQLite). Ordering for `Module::indexEntries()`, `IndexEntry::children()`, and `IndexEntryVersion::children()` is by `term`; no `sort_order` column was added. Generalized `RuleDeletionMode` to `TreeDeletionMode` (same API values), added `DeleteIndexEntryRequest`, and made `DraftMutation::deleteIndexEntry()` support `re_parent` default and `recursive` modes with explicit child handling and a Draft change/revision bump for every affected entry. Added `IndexEntryDeleteTest` and extended Rule/Index validation tests. Updated `docs/reference/backend.md`.
