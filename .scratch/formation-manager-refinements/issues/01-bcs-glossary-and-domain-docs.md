# 01: BCS glossary and domain docs

**What to build:** Keep BCS-specific vocabulary out of the Olgur core glossary by adding a per-System glossary at `docs/glossary/bcs.md`, and update the domain-doc instructions so agents read the root glossary plus the active System's glossary.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Create `docs/glossary/bcs.md` with BCS Formation Manager terms: Formation roster, Formation state, Formation, Support, Support-only, Intrinsic artillery, Arty Point pool, Formation colour, Folder, MSR, Prepared Defense, Fatigue. Definitions are vocabulary-focused, without implementation details.
- [ ] Leave root `GLOSSARY.md` for Olgur-wide terms; do not add BCS-only vocabulary there.
- [ ] Update `docs/agents/domain.md` to point agents to `docs/glossary/<system>.md` for System-specific terms, creating ASL's glossary lazily when needed.
- [ ] Report the documentation changes and confirm no unrelated docs were modified.
