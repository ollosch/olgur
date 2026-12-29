import { computed, onUnmounted, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useForm } from 'vee-validate'
import type { ResponseErrors } from '@/lib/http'
import { useDialogMechanics } from '@/composables/useDialogMechanics'

/** What a content edit write reports back to the shared dialog lifecycle. */
export type ContentEditSubmitResult =
  | { ok: true }
  | { ok: false; errors: ResponseErrors }

export interface ContentEditDialogOptions<TValues extends Record<string, unknown>> {
  /** The dialog's controlled open value. */
  open: MaybeRefOrGetter<boolean>
  /** Forwards the dialog's `update:open` value to the owner. */
  emitOpen: (open: boolean) => void
  /** Whether the reader is offline or signed out, so saves must be blocked. */
  readOnly: MaybeRefOrGetter<boolean>
  /** The stored entity values the form resets to every time it opens. */
  initialValues: () => TValues
  /**
   * Optional map from a server error key to a form field, such as
   * `relations.rule_refs` to `rule_refs`.
   */
  fieldAliases?: Readonly<Record<string, keyof TValues & string>>
  /** Runs the entity-specific write; the scaffold owns errors and closing. */
  submit: (values: TValues) => Promise<ContentEditSubmitResult>
  /** Runs after the form resets each time the dialog opens. */
  onOpen?: () => void
  /** Runs when the dialog closes or unmounts. */
  onClose?: () => void
}

/**
 * The shared Rule/Index edit-dialog lifecycle. It owns the vee-validate form,
 * reset-on-open, dirty/discard confirmation through `useDialogMechanics`, the
 * read-only guard and disabled submit state, the submit runner, and mapping
 * field errors plus non-field (`form`/`base`) errors into displayable errors.
 * Callers keep their entity-specific fields and write flow in `submit`.
 */
export function useContentEditDialog<TValues extends Record<string, unknown>>(
  options: ContentEditDialogOptions<TValues>,
) {
  const fieldKeys = new Set<string>(Object.keys(options.initialValues()))
  const formErrors = ref<string[]>([])

  const { defineField, handleSubmit, errors, setErrors, setFieldValue, resetForm, meta } =
    useForm<TValues>()

  const { confirmOpen, submitting, onOpenChange, onCancel, onConfirmDiscard, runSubmit } =
    useDialogMechanics({
      open: options.open,
      dirty: () => meta.value.dirty,
      emitOpen: options.emitOpen,
    })

  const readOnly = computed((): boolean => toValue(options.readOnly))
  const submitDisabled = computed((): boolean => submitting.value || readOnly.value)

  function fieldForError(key: string): string {
    const aliases = options.fieldAliases
    if (aliases) {
      const exact = aliases[key]
      if (exact) return exact
      for (const [prefix, field] of Object.entries(aliases)) {
        if (key.startsWith(`${prefix}.`)) return field
      }
    }
    return key
  }

  function applyErrors(serverErrors: ResponseErrors): void {
    const fieldErrors: Partial<Record<keyof TValues, string>> = {}
    const nextFormErrors: string[] = []

    for (const [key, message] of Object.entries(serverErrors)) {
      if (!message) continue
      const field = fieldForError(key)
      if (fieldKeys.has(field)) fieldErrors[field as keyof TValues] = message
      else nextFormErrors.push(message)
    }

    setErrors(fieldErrors)
    formErrors.value = nextFormErrors
  }

  type ResetValues = NonNullable<NonNullable<Parameters<typeof resetForm>[0]>['values']>

  watch(
    () => toValue(options.open),
    (open) => {
      if (open) {
        resetForm({ values: options.initialValues() as unknown as ResetValues })
        formErrors.value = []
        options.onOpen?.()
      } else {
        options.onClose?.()
      }
    },
    { immediate: true },
  )

  onUnmounted(() => options.onClose?.())

  const onSubmit = handleSubmit(async (values) => {
    if (readOnly.value) return

    await runSubmit(async () => {
      formErrors.value = []
      const result = await options.submit(values as TValues)
      if (!result.ok) {
        applyErrors(result.errors)
        return false
      }
      return true
    })
  })

  return {
    defineField,
    errors,
    setFieldValue,
    meta,
    confirmOpen,
    submitting,
    submitDisabled,
    readOnly,
    formErrors,
    onSubmit,
    onOpenChange,
    onCancel,
    onConfirmDiscard,
  }
}
