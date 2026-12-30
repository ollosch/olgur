import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import { useContentEditDialog } from '@/composables/useContentEditDialog'
import type { ContentEditSubmitResult } from '@/composables/useContentEditDialog'
import ContentDialogFeedback from '@/components/systems/ContentDialogFeedback.vue'

interface Values {
  term: string
  rule_refs: string[]
  [key: string]: unknown
}

function mountHarness(
  submit: (values: Values) => Promise<ContentEditSubmitResult> = async () => ({ ok: true }),
) {
  const open = ref(true)
  const readOnly = ref(false)
  const initial = ref<Values>({ term: 'Stored', rule_refs: ['A.1'] })

  const Harness = defineComponent({
    components: { ContentDialogFeedback },
    setup() {
      const dialog = useContentEditDialog<Values>({
        open: () => open.value,
        emitOpen: (value) => {
          open.value = value
        },
        readOnly: () => readOnly.value,
        initialValues: () => initial.value,
        fieldAliases: { 'relations.rule_refs': 'rule_refs' },
        submit,
      })

      const [term] = dialog.defineField('term')
      return { ...dialog, term }
    },
    template: `
      <div>
        <form @submit.prevent="onSubmit">
          <input id="term" v-model="term" />
          <p data-test="term-error">{{ errors.term }}</p>
          <p data-test="rule-refs-error">{{ errors.rule_refs }}</p>
          <button type="submit" :disabled="submitDisabled">Save</button>
        </form>
        <ContentDialogFeedback :read-only="readOnly" :form-errors="formErrors" />
      </div>
    `,
  })

  return { wrapper: mount(Harness), open, readOnly, initial }
}

describe('useContentEditDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('maps field, aliased nested, and non-field errors from the write', async () => {
    const submit = vi.fn(
      async (): Promise<ContentEditSubmitResult> => ({
        ok: false,
        errors: {
          term: 'Term is required.',
          'relations.rule_refs.1': 'Rule range "1.2-1.1" is reversed.',
          form: 'Could not save the entry.',
          base: 'The draft changed.',
        },
      }),
    )
    const { wrapper, open } = mountHarness(submit)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(submit).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-test="term-error"]').text()).toBe('Term is required.')
    expect(wrapper.find('[data-test="rule-refs-error"]').text()).toBe(
      'Rule range "1.2-1.1" is reversed.',
    )
    const banner = wrapper.find('[data-test="dialog-form-error"]')
    expect(banner.text()).toContain('Could not save the entry.')
    expect(banner.text()).toContain('The draft changed.')
    expect(open.value).toBe(true)
  })

  it('shows the read-only notice, disables save, and blocks writes while offline or signed out', async () => {
    const submit = vi.fn(async (): Promise<ContentEditSubmitResult> => ({ ok: true }))
    const { wrapper, readOnly } = mountHarness(submit)

    readOnly.value = true
    await nextTick()

    expect(wrapper.text()).toContain(
      'You are offline or signed out. Your changes are kept in this window and have not been saved. Reconnect, then save.',
    )
    const save = wrapper.find('button[type="submit"]')
    expect(save.attributes('disabled')).toBeDefined()

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(submit).not.toHaveBeenCalled()
  })

  it('resets the form to the stored values each time it opens', async () => {
    const { wrapper, open } = mountHarness()

    expect((wrapper.find('#term').element as HTMLInputElement).value).toBe('Stored')

    await wrapper.find('#term').setValue('Unsaved')
    open.value = false
    await nextTick()
    open.value = true
    await nextTick()

    expect((wrapper.find('#term').element as HTMLInputElement).value).toBe('Stored')
  })
})
