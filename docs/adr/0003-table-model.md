# 0003 — Semi-smart tables are the default; complex tables and tools are explicit exceptions

**Status:** Accepted  
**Date:** 2026-12-30

## Context

Olgur's table surfaces serve at-table reference. Most ASL tables are looked up and their modifiers are summed by hand. Earlier Tank Tool work built a full interactive To Hit process, including Attack Conditions, case exclusions, unit-exception classification, a validation report, and combined per-shot kill output. In practice the To Hit process is a modifier checklist ending in one addition; the expensive logic lives in edge cases such as special dice, unmodeled unit exceptions, and Chapter H interactions. A result withheld or wrong in those cases has little at-table value. Treating each table as a candidate rules engine creates bespoke code, inconsistent behaviour, and a maintenance burden that does not earn its keep.

## Decision

Tables have exactly two classes:

1. **Semi-smart tables (basic table model).** The default for **all** tables. They are stored in the database as **Game data** and rendered by one generic table surface. A semi-smart table supports reference data and additive logic only: selectable modifiers whose values contribute to buckets/totals and are summed for the reader. It has no cross-referencing, column resolution, conditional logic, auto-applied cases, or exclusions.
2. **Complex tables.** A table whose logic exceeds additive bucket/modifier summing gets its own code and data module. The ASL IFT is the reference example: FP modifiers change which FP column applies, plus DRM handling, so it cannot be represented as a basic semi-smart table.

If a table cannot be represented in the basic additive model, it is a complex table, not a special case in the generic renderer.

Tools are separate from table classes and earn their place only where they compress a real manual workflow. The ASL TEC tool and the slim ASL Tank Tool are data browsers with narrow, inspectable calculation seams; they are not rules engines. The full To Hit process is removed from the Tank Tool following this decision: TH and TK are semi-smart tables. The Tank Tool keeps vehicle/ordnance lookup and the narrow TK ratio composition; it does not own To Hit conditions, exception adjudication, validation reporting, or combined per-shot kill output.

## Consequences

- New tables default to database-backed semi-smart definitions. A dedicated component or code path exists only when the table is classified as complex.
- The generic table schema and renderer stay declarative: rows, groups, values, citations, and additive totals. They must not grow triggers, auto-selection, or conditional rules.
- Complex tables own their logic locally; do not extract a generic rules engine or introduce a third "slightly special" table class.
- The Tank Tool's To Hit engine, Attack Conditions controls, exception guard, validation report, and combined per-shot matrix plumbing are removed; its TK ratio calculator and reference browser remain.
- Tools remain pimped data browsers: selection, lookup, and bounded arithmetic over structured data, with every displayed value traceable to data or an explicit calculation step.
