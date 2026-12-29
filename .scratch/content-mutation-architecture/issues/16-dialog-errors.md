# 16: Stop swallowing read-only and form errors in Index and Delete dialogs

**What to build:** Make Rule edit, Index edit, and Rule delete dialogs consistently guard read-only/offline state and show non-field/form errors so failed writes or deletes never look like saved no-ops.

**Blocked by:** 15

**Status:** ready-for-agent

- [ ] `frontend/src/components/systems/EditIndexEntryDialog.vue`: early return when `contentStore.readOnly`; disable submit when read-only or submitting; use the shared `ContentDialogFeedback` component for the read-only notice and visible `errors.form`/`errors.base` banner; ensure `setErrors`/submit mapping preserves form-level errors from the store/seam instead of only rendering field errors. Failed saves leave the dialog open with a visible error.
- [ ] `frontend/src/components/systems/DeleteRuleDialog.vue`: early return when `contentStore.readOnly`; disable Delete when read-only/submitting; capture and display `result.errors.form`/`base` (and any other returned error message) in a visible banner; failed delete stays open with an error and does not emit `deleted`. Guard holds even if called while offline/readOnly.
- [ ] `frontend/src/components/systems/EditRuleDialog.vue`: use the shared feedback banner for read-only and non-field form errors (including `updateRule`/`amendReleasedRule` `errors.form`/`base` in addition to field errors); preserve the existing offline read-only copy, disabled submit, and release-propagation error mapping.
- [ ] Invariants: all three dialogs share read-only guard, disabled action, and visible non-field error treatment; failed writes never close/mark success; offline/read-only failure messages match across dialogs; backend/store form errors (`{'form': ...}` from readOnly guard, 409/422 base errors) are surfaced, not dropped.
- [ ] Tests: extend `frontend/src/__tests__/EditIndexEntryDialog.spec.ts` (readOnly disables submit and shows notice, form error shows banner and keeps dialog open, field errors still show), `DeleteRuleDialog.spec.ts` (readOnly disabled/no delete request, form/base error banner/stays open/no `deleted` event), and `EditRuleDialog.spec.ts` (form-level update/amend error banner, readOnly guard/disabled submit); update `content-rule-actions.spec.ts` if form error shape is asserted.
- [ ] Update `docs/reference/frontend/flows.md`/`stores.md` dialog/error behavior notes if present.
- [ ] Verify with frontend `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`.
