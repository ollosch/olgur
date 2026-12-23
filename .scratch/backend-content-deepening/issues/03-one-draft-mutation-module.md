# 03: One draft-mutation module

**What to build:** Rule, Index-entry, and Game-data create, update, and delete share one draft-mutation module that owns the transaction, before/after snapshot, classification, revision bump, and Draft change recording. Controllers delegate to it; Rule deletion modes move behind the same interface.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] One draft-mutation module owns Draft change recording, before/after snapshots, classification, transaction handling, and revision bumps for create, update, and delete of Rules, Index entries, and Game data.
- [x] Rule, Index-entry, and Game-data controllers authorize, validate, and delegate; they no longer open transactions or coordinate snapshot helpers directly.
- [x] Rule deletion keeps its re-parent default and recursive mode, and every affected node has the correct Draft change records.
- [x] Index-entry and Game-data deletes record Draft changes consistently with Rule deletes.
- [x] Failed writes roll back content and Draft change records together.
- [x] Existing HTTP feature tests pass with updated assertions where record structure moved behind the module.
- [x] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.

## Comments

- Resolved. Added `App\Actions\DraftMutation` as the single owner of Draft content create/update/delete transactions, before/after snapshots, classification, revision bumps, and Draft change recording for Rules, Index entries, and Game data. Removed `RecordDraftChange` and `DeleteRule`; Rule create/update still serialize cross-module rule-number checks through `RuleNumberIntegrity` inside the mutation transaction. `RuleController`, `IndexEntryController`, and `GameDatumController` now authorize, validate, and delegate. Rule deletion keeps `re_parent` default and `recursive` modes with complete Draft history. Added delete Draft-change tests for Index entries and Game data plus rollback tests for created/updated content when Draft change recording fails. Updated `docs/reference/backend.md`.
