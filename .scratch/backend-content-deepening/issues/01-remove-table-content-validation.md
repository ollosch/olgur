# 01: Remove nested table-content validation

**What to build:** Table source compilation keeps only its YAML envelope checks and table import trusts nested table JSON while the generic table schema is unsettled. The nested table-content validator and its tests are removed; server-side validation is noted as returning when the generic table schema is fixed.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The nested table-content validator and its dedicated tests are deleted.
- [ ] Table source compilation rejects only invalid YAML envelopes: non-mapping input, unknown top-level keys, missing `slug`/`name`/`title`/`blocks`, invalid slug format, and empty name.
- [ ] Table import requires a `content` array on each row but does not validate the nested table shape or rule-token syntax inside it.
- [ ] The committed Ambush, IFT, and To Hit table sources still compile and import successfully.
- [ ] Table compiler and import tests are updated to cover envelope checks, canonical output, and acceptance of nested table JSON without the deleted validator.
- [ ] Backend reference documentation records that server-side table-content validation is removed until the generic table schema is settled.
- [ ] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.
