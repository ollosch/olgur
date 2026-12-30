# 05: Basic Table documentation and terminology cleanup

**What to build:** The domain vocabulary, ADR, and reference documentation describe Basic Tables as the only Table class, remove Complex Tables, document additive/multiplicative buckets with literal/manual Modifiers, describe the local per-table JSON import and validation flow, record the four expected table slugs, and describe the Tank Tool's independent To Kill data. Verification guidance matches the finished behavior.

**Blocked by:** 01 (Basic Table JSON import and validation), 02 (Basic Table Modifier totals and controls), 03 (To Hit Basic Table), 04 (To Kill Basic Table and Tank Tool independence)

**Status:** ready-for-agent

- [ ] Glossary uses Basic Table as the canonical term, avoids Semi-smart/smart table, and removes the Complex Table class in favor of tables that do not fit Basic Tables becoming Tools.
- [ ] ADR-0003 records the single Basic Table model, the passive IFT as a Basic Table, and the Tank Tool's independent To Kill data.
- [ ] Reference docs describe Basic Tables, additive/multiplicative buckets, literal/manual Modifiers, hidden multiplicative identity 1, Clear/reset, session-local state, and preserved grid/note/rule-link behavior.
- [ ] Reference docs describe the local gitignored per-table JSON folder, folder import with schema validation and error reporting, and removal of the YAML format/compiler/compile command.
- [ ] Documentation lists the four expected Basic Table slugs and updated import/verification counts.
- [ ] Documentation removes claims that the To Kill Table is the Tank Tool's canonical source, that the IFT is complex, that To Hit is only planned, or that table YAML compilation exists.
- [ ] Full frontend unit tests, type-check, lint, backend full suite, and local ASL import verification pass with the updated 4-table count.
