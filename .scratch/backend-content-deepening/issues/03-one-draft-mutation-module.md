# 03: One draft-mutation module

**What to build:** Rule, Index-entry, and Game-data create, update, and delete share one draft-mutation module that owns the transaction, before/after snapshot, classification, revision bump, and Draft change recording. Controllers delegate to it; Rule deletion modes move behind the same interface.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] One draft-mutation module owns Draft change recording, before/after snapshots, classification, transaction handling, and revision bumps for create, update, and delete of Rules, Index entries, and Game data.
- [ ] Rule, Index-entry, and Game-data controllers authorize, validate, and delegate; they no longer open transactions or coordinate snapshot helpers directly.
- [ ] Rule deletion keeps its re-parent default and recursive mode, and every affected node has the correct Draft change records.
- [ ] Index-entry and Game-data deletes record Draft changes consistently with Rule deletes.
- [ ] Failed writes roll back content and Draft change records together.
- [ ] Existing HTTP feature tests pass with updated assertions where record structure moved behind the module.
- [ ] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.
