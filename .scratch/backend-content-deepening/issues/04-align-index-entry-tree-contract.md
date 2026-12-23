# 04: Align Index-entry tree contract

**What to build:** Index-entry tree rules match the database schema and share their structure with Rules: terms are unique per parent, both trees reject self/descendant parents, children order by term, and Index-entry deletion supports re-parent and recursive modes with Draft change records for every affected entry.

**Blocked by:** 03 — One draft-mutation module

**Status:** ready-for-agent

- [ ] Index-entry term uniqueness is enforced per `(module_id, parent_id, term)`, so the same term is allowed under different parents and rejected under the same parent.
- [ ] Rule and Index-entry requests reject a parent that belongs to another Module, is the record itself, or is a descendant of the record.
- [ ] Index-entry child ordering uses term consistently; no `sort_order` column is added and the missing-column ordering bug is removed.
- [ ] Index-entry deletion accepts the same `re_parent` default and `recursive` modes as Rule deletion and records a Draft change for every affected entry.
- [ ] Index-entry deletion no longer depends on the database cascade to delete children silently.
- [ ] Tests cover duplicate terms under same versus different parents, parent cycles for both Rules and Index entries, term ordering, and both deletion modes with complete Draft history.
- [ ] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.
