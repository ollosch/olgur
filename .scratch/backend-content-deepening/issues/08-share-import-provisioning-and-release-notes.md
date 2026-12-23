# 08: Share import provisioning and release-note grouping

**What to build:** Imported Systems reuse the same user-provisioning and core-subscription path as non-import operations, and pending semantic-group keys are computed by one shared helper used by both import publishing and release-note coverage validation.

**Blocked by:** 07 — Thin `import:game` command into callable import modules

**Status:** resolved

- [x] Import provisioning uses the shared provisioning action for system-admin status, memberships, and module/core subscriptions.
- [x] Non-import provisioning paths use the same action and preserve their existing behavior.
- [x] One helper computes pending semantic-group keys and is used by both import version publishing and release-note coverage validation.
- [x] Existing import and manual publish tests continue to pass, with added tests proving provisioning and release-note grouping parity.
- [x] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.

## Comments

- Resolved. Added `App\Actions\ProvisionSystemAccess` as the shared provisioning action (membership creation/admin promotion plus module/core subscription through `SubscribeToModule`, with `executeForAllModules()` for import). `SubscribeToModule::execute()` gained an optional `$editor` flag and preserves idempotent `firstOrCreate` behavior and core auto-subscription. System creation, membership creation, module creation, and `import:game --user` now use the shared action. Added `App\Services\PendingSemanticGroups::forModule()` as the single source of pending semantic draft-change groups, used by both `PublishModuleVersion` release-note coverage validation and `GameImportVersionPublisher` note generation. Added import provisioning/core-order and release-note grouping tests plus manual publish grouping parity coverage. Updated `docs/reference/backend.md`.
