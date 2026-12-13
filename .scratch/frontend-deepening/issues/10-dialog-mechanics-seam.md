# 10: Dialog mechanics seam

**What to build:** Closing a dialog — Escape, X, Cancel, or a successful submit — behaves the same in every dialog, and global shortcuts never fire behind a modal.

**Why:** Six dialogs copy the same close, discard, and shortcut contract; shortcut blocking is opt-in at fifteen sites and two dialogs already render without it; the submit-to-error path is copied seven times.

**Blocked by:** 05: Authoring capabilities. (Cleared.)

**Status:** resolved

## Interface

`frontend/src/composables/useDialogMechanics.ts` — one composable over the two existing primitives (`useModalShortcutGuard`, `useUnsavedChangesGuard`):

```ts
useDialogMechanics({ open, dirty, emitOpen })
  -> { confirmOpen, submitting, close, onOpenChange, onCancel, onConfirmDiscard, runSubmit }
```

- `onOpenChange(open)` is the guarded `@update:open` handler used by Escape and the X. A close request on a dirty form opens `confirmOpen` instead of emitting.
- `onCancel()` is the guarded Cancel path and shares the same dirty check.
- `onConfirmDiscard()` resets the confirmation and closes.
- `runSubmit(attempt)` runs exactly one attempt: `submitting` is true while it is in flight and drives the submit button; `attempt` resolves `true` to close and `false` to stay open. A rejected promise still resets `submitting`.
- `useModalShortcutGuard` keeps counting the confirmation surface: `DiscardChangesDialog` stays the single confirmation component and remains mounted once per dialog. No wrapper component is introduced, so dialog layout, `DialogContent` classes, portal/focus behaviour, and copy are untouched.

Deletion test: deleting the composable forces every dialog to re-own shortcut counting, the dirty check, the close triad, and submit loading/close-on-success.

## Consumers

| Dialog | Dirty source | Submit |
|---|---|---|
| `components/systems/EditRuleDialog.vue` | vee-validate `meta.dirty` | `contentStore.updateRule` + optional released amendment |
| `components/systems/EditIndexEntryDialog.vue` | vee-validate `meta.dirty` | `contentStore.updateIndexEntry` |
| `components/systems/ReleaseVersionDialog.vue` | vee-validate `meta.dirty` | `systemStore.createVersion`, conflict reload, release-note validation |
| `components/systems/CreateModuleDialog.vue` | vee-validate `meta.dirty` | `systemStore.createModule` |
| `components/systems/CreateSystemDialog.vue` | vee-validate `meta.dirty` | `systemStore.createSystem` |
| `components/versions/RetrofixDialog.vue` | `RetrofixEditor` `update:dirty` | editor owns its save actions; only open/close/dirty mechanics are shared |

The copied `onOpenChange` / `onCancel` / `onConfirmDiscard` triads and the direct `useModalShortcutGuard` / `useUnsavedChangesGuard` wiring are deleted. Submit loading moves from the stores' shared `loading` to the dialog's own `submitting`; the submit button keeps the dialog-specific disabled prerequisites (for example Release requires complete release notes) and adds `submitting`.

## Missing shortcut guards

Two view-level dialog hosts render three `Dialog` mounts without a guard:

- `views/SystemPresentationView.vue` — the simulated-payment Join dialog.
- `views/ModuleDetailView.vue` — the simulated-payment Join dialog and the subscription action dialog.

Both views get one `useModalShortcutGuard` over their combined open state. `GlobalSearchOverlay` already blocks via `shortcutStore.overlayOpen`, and `SopPlaceholder`, `DiscardChangesDialog`, and the delete/proofread/broken-link/member dialogs already call the guard; their close behaviour is unchanged.

## Tests

- New `dialogMechanics.spec.ts` pins the shared interface: shortcut counting on open and unmount, clean Cancel/X close, dirty confirmation and discard, one in-flight submit, loading state, and close-on-success only.
- New `CreateSystemDialog.spec.ts`, `CreateModuleDialog.spec.ts`, `RetrofixDialog.spec.ts` pin guard/open/close/dirty/submit for the consumers that had no spec.
- `EditRuleDialog.spec.ts`, `EditIndexEntryDialog.spec.ts`, `ReleaseVersionDialog.spec.ts` gain guard and dirty-discard coverage; Release's existing conflict/reload and release-note tests stay.
- `SystemPresentationView.spec.ts` / `ModuleDetailView.spec.ts` assert `shortcutStore.modalCount` while the view dialogs are open and 0 after they close.

These are written before the refactor and must stay green through it.

## Acceptance

- [x] One dialog interface owns shortcut guarding, discard confirmation, cancel/escape/X handling, submit loading, and close-on-success.
- [x] All six authoring dialogs use it; their copied close triads are deleted.
- [x] Global shortcuts are blocked behind every modal, including the two that currently omit the guard.
- [x] Submit failures still feed field errors back to the form.
- [x] Release-conflict reload and release-note validation keep their current behaviour.
- [x] Component tests pin open, close, dirty, and submit outcomes through the shared interface.
