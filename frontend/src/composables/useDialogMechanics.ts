import { ref, type MaybeRefOrGetter } from 'vue'
import { useModalShortcutGuard } from './useModalShortcutGuard'
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard'

interface DialogMechanicsOptions {
  /** The dialog's controlled open value; guards global shortcuts while true. */
  open: MaybeRefOrGetter<boolean>
  /** True while the form has changes that would be lost on close. */
  dirty?: MaybeRefOrGetter<boolean>
  /** Forwards the dialog's `update:open` value to the owner. */
  emitOpen: (open: boolean) => void
}

/**
 * One contract for form/authoring dialogs: block global shortcuts while open,
 * ask for discard confirmation before closing a dirty dialog, and run one
 * submit attempt that owns its loading state and closes on success.
 *
 * Escape and the X button arrive through `onOpenChange(false)`; Cancel uses
 * `onCancel()`. Both share the same dirty check. A failed or rejected submit
 * leaves the dialog open so the form can render field errors.
 */
export function useDialogMechanics(options: DialogMechanicsOptions) {
  useModalShortcutGuard(options.open)

  const { confirmOpen, requestClose } = useUnsavedChangesGuard(options.dirty ?? false)
  const submitting = ref(false)

  function close(): void {
    options.emitOpen(false)
  }

  /** Guarded `@update:open`; a close request asks for confirmation first. */
  function onOpenChange(open: boolean): void {
    if (!open && !requestClose()) return
    options.emitOpen(open)
  }

  /** Guarded Cancel; closes only when there is nothing to discard. */
  function onCancel(): void {
    if (requestClose()) close()
  }

  function onConfirmDiscard(): void {
    confirmOpen.value = false
    close()
  }

  /**
   * Runs one submit attempt. `attempt` resolves true when the write committed
   * and the dialog may close; false keeps the dialog open with its errors.
   */
  async function runSubmit(attempt: () => Promise<boolean>): Promise<void> {
    if (submitting.value) return

    submitting.value = true
    try {
      if (await attempt()) close()
    } finally {
      submitting.value = false
    }
  }

  return {
    confirmOpen,
    submitting,
    close,
    onOpenChange,
    onCancel,
    onConfirmDiscard,
    runSubmit,
  }
}
