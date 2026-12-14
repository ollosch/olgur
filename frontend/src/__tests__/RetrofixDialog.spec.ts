import { describe, it, expect, beforeEach } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import RetrofixDialog from '@/components/versions/RetrofixDialog.vue'
import DiscardChangesDialog from '@/components/DiscardChangesDialog.vue'
import { useShortcutStore } from '@/stores/shortcut'
import type { Rule } from '@/types/domain'
import { dialogStubs } from './helpers/dialogStubs'

const RetrofixEditorStub = defineComponent({
  name: 'RetrofixEditor',
  props: { dirty: { type: Boolean, default: false } },
  emits: ['update:dirty', 'close'],
  template:
    '<div><button data-test="edit" @click="$emit(\'update:dirty\', true)">Edit</button><button data-test="close" @click="$emit(\'close\')">Close</button></div>',
})

function makeRule(): Rule {
  return {
    id: 'rule1',
    module_id: 'mod1',
    parent_id: null,
    number: '1.1',
    title: 'Rule 1.1',
    content: 'Content',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function mountDialog() {
  return mount(RetrofixDialog, {
    props: { rule: makeRule(), open: true },
    global: {
      stubs: {
        ...dialogStubs(),
        RetrofixEditor: RetrofixEditorStub,
      },
    },
  })
}

describe('RetrofixDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('blocks global shortcuts while open', async () => {
    const shortcutStore = useShortcutStore()
    const wrapper = mountDialog()

    expect(shortcutStore.modalCount).toBe(1)

    await wrapper.setProps({ open: false })
    expect(shortcutStore.modalCount).toBe(0)
  })

  it('closes a clean dialog through the X/Escape path', async () => {
    const wrapper = mountDialog()

    wrapper.findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)
    await flushPromises()

    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })

  it('closes after a successful save from the editor', async () => {
    const wrapper = mountDialog()

    await wrapper.find('[data-test="edit"]').trigger('click')
    await wrapper.find('[data-test="close"]').trigger('click')
    await flushPromises()

    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })

  it('asks for confirmation before closing an edited dialog and closes after discard', async () => {
    const wrapper = mountDialog()

    await wrapper.find('[data-test="edit"]').trigger('click')
    wrapper.findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)
    await flushPromises()

    expect(wrapper.emitted('update:open')).toBeUndefined()
    const confirmation = wrapper.findComponent(DiscardChangesDialog)
    expect(confirmation.props('open')).toBe(true)

    confirmation.vm.$emit('confirm')
    await flushPromises()

    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })
})
