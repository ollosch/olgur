# 05: Fix acronym popup "See rule" / "See rules" copy

**What to build:** Use singular "See rule:" for a single rule reference and "See rules:" for multiple, while keeping only root-level visible Index entries in acronym popups.

**Blocked by:** None

**Status:** resolved

- [x] Update `RulePopupOverlay.vue` acronym branch to render `See rule:` when `entry.relations.rule_refs.length === 1` and `See rules:` when greater than one; keep root-only/top-level visible entry filtering unchanged (no parent path, no nested entries).
- [x] Add/adjust component/delegation tests: single ref singular copy, multiple refs plural copy, nested entries excluded from acronym lookup.
- [x] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (`useRuleDelegation`, rule popup tests).

## Comments

Resolved: acronym popup rule-reference label now uses `See rule:` for one `rule_refs` entry and `See rules:` for multiple; root-only/top-level visible entry filtering unchanged. Added singular/plural component tests; existing delegation tests cover nested exclusion. Frontend type-check, lint, and Vitest (134 files, 1902 tests) passed.
