# 05: Shared metadata edit form and join flow

**What to build:** System and Module metadata edit screens use one shared form contract for validation, errors, image preview, and back navigation, and the simulated-join flow is shared between System presentation and Module detail.

**Blocked by:** 04 — Non-reader System entry module

**Status:** resolved

- [x] One shared System/Module metadata edit form module owns form state, validation, error mapping, image preview, and back navigation.
- [x] System edit and Module edit screens differ only by their fields and save operation; duplicated form markup and logic are removed.
- [x] The simulated-join flow has one shared implementation used by System presentation and Module detail.
- [x] Existing edit, validation, image-preview, back-navigation, and join behavior is preserved.
- [x] View tests cover the shared form contract, validation/error behavior, and join flow across both entry points.
- [x] Frontend tests, type-check, and lint pass.

## Comments

- Resolved. Added shared `MetadataEditForm.vue` + `metadataForm.ts` owning form state, vee-validate errors, image preview, toasts, and Back/Cancel/post-save navigation; System and Module edit views now supply only labels/entity naming and their save operation. Added shared `useSimulatedJoin` + `SimulatedJoinDialog.vue` used by System presentation and Module detail, preserving their refresh differences and modal-shortcut guarding. Added component and view tests for both contracts; updated `ui-shell.md`, `stores.md`, and `flows.md`.
