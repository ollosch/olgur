import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'

const releasedContent = ref('')
const draftContent = ref('')
const errors = ref<Record<string, string> | null>(null)
const hasDraft = ref(true)
const isDiverged = ref(false)
const isLoading = ref(false)
const expectedRevision = ref(0)
const loadReleasedContent = vi.fn(async () => {})
const applyAmendment = vi.fn(async () => {})
const applyDraftFix = vi.fn(async () => {})
const cancel = vi.fn()

vi.mock('@/composables/useRetrofix', () => ({
  useRetrofix: () => ({
    releasedContent,
    draftContent,
    hasDraft,
    isDiverged,
    isLoading,
    errors,
    expectedRevision,
    loadReleasedContent,
    applyAmendment,
    applyDraftFix,
    cancel,
  }),
}))

import RetrofixEditor from '@/components/versions/RetrofixEditor.vue'
import type { Rule } from '@/types/domain'

const rule: Rule = {
  id: 'rule1',
  module_id: 'mod1',
  parent_id: null,
  number: '1.1',
  title: 'Rule 1.1',
  content: 'old',
  sort_order: 0,
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
}

function mountEditor() {
  return mount(RetrofixEditor, {
    props: {
      systemId: 'sys1',
      moduleId: 'mod1',
      versionId: 'v1',
      versionString: '1.0',
      rule,
    },
  })
}

describe('RetrofixEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    releasedContent.value = 'old'
    draftContent.value = 'old'
    errors.value = null
    hasDraft.value = true
    isDiverged.value = false
    isLoading.value = false
    expectedRevision.value = 0
  })

  it('asks the dialog to close after a successful save', async () => {
    const wrapper = mountEditor()
    await flushPromises()

    releasedContent.value = 'new'
    await flushPromises()

    const save = wrapper.findAll('button').find((button) => button.text() === 'Save')
    await save!.trigger('click')
    await flushPromises()

    expect(applyAmendment).toHaveBeenCalledOnce()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('stays open when the amendment reports an error', async () => {
    applyAmendment.mockImplementationOnce(async () => {
      errors.value = { content: 'Conflict.' }
    })

    const wrapper = mountEditor()
    await flushPromises()

    releasedContent.value = 'new'
    await flushPromises()

    const save = wrapper.findAll('button').find((button) => button.text() === 'Save')
    await save!.trigger('click')
    await flushPromises()

    expect(wrapper.emitted('close')).toBeUndefined()
    expect(wrapper.text()).toContain('Conflict.')
  })
})
