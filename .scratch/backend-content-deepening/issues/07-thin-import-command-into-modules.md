# 07: Thin `import:game` command into callable import modules

**What to build:** The `import:game` command becomes a thin argument-and-reporting adapter. Manifest parsing, module/content orchestration, core reconciliation, user provisioning, version publishing, and the comment-tolerant JSON reader move into callable import modules. `ImportCounter` is left untouched for now.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `import:game` retains its CLI options, output behavior, transaction boundaries, and rule-number integrity guarantees.
- [ ] Manifest parsing, content loops, core-module reconciliation, provisioning, version publishing, and the comment-tolerant JSON reader live in callable import modules rather than the console command.
- [ ] Import orchestration can be exercised through the command and its callable module without requiring console argument handling for coverage.
- [ ] Comment-bearing JSON manifests with line comments, block comments, and trailing commas still import.
- [ ] `ImportCounter` behavior is unchanged and explicitly left alone.
- [ ] Importer feature tests pass through the command or callable import module, as appropriate.
- [ ] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.
