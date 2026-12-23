# 06: Whole-object System and Module config validation

**What to build:** System and Module configuration writes validate the whole typed config object, enforce immutable fields in the write contract, and remove the controller pattern of copying raw config and restoring immutable keys by hand.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] System and Module config creation and update validate the complete typed config object rather than a subset of keys.
- [x] Immutable System fields are enforced by the validation/write contract and cannot be changed through update requests.
- [x] Controllers persist the validated config payload and do not copy raw input or manually restore immutable fields.
- [x] Invalid partial or malformed config payloads are rejected and existing valid config behavior is preserved.
- [x] Tests cover whole-object validation, immutable-key rejection/preservation, and controller behavior for System and Module config.
- [x] Reference documentation describing config write semantics is updated if behavior or validation visibility changes.
- [x] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.

## Comments

- Resolved. Added shared whole-object config validation/write contracts `App\Http\Requests\Concerns\ValidatesSystemConfig` and `ValidatesModuleConfig`, used by Store and Update requests. System config validates all typed keys (`global_rule_numbers`, `toc_depth`, `cover_image`, `proofread_threshold`), rejects unknown/malformed keys, normalizes omitted keys to `SystemConfig` defaults, and always writes the complete typed object; `systemPayload($system)` enforces the immutable stored `global_rule_numbers` (type-validated but silently preserved on update, matching prior behavior). Module config validates an object payload, rejects malformed payloads, validates `cover_image` when present, and preserves arbitrary keys. `SystemController` and `ModuleController` now persist only `systemPayload()` / `modulePayload()`; removed raw config copying, manual immutable restore, and `validatedWithCompleteConfig()`. Added System/Module controller tests and updated `docs/reference/backend.md`.
