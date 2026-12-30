# 05: Fix acronym popup "See rule" / "See rules" copy

**What to build:** Use singular "See rule:" for a single rule reference and "See rules:" for multiple, while keeping only root-level visible Index entries in acronym popups.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Update `RulePopupOverlay.vue` acronym branch to render `See rule:` when `entry.relations.rule_refs.length === 1` and `See rules:` when greater than one; keep root-only/top-level visible entry filtering unchanged (no parent path, no nested entries).
- [ ] Add/adjust component/delegation tests: single ref singular copy, multiple refs plural copy, nested entries excluded from acronym lookup.
- [ ] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (`useRuleDelegation`, rule popup tests).
