import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import CreateModuleDialog from '@/components/systems/CreateModuleDialog.vue'
import DiscardChangesDialog from '@/components/DiscardChangesDialog.vue'
import { useSystemStore } from '@/stores/system'
import { useShortcutStore } from '@/stores/shortcut'
import { dialogStubs } from './helpers/dialogStubs'
import { makeModule } from './helpers/contentMutationFixtures'

function mountDialog(open = true) {
  return mount(CreateModuleDialog, {
    props: { systemId: 'sys1', open },
    global: { stubs: dialogStubs() },
  })
}

function cancelButton(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.findAll('button').find((button) => button.text().trim() === 'Cancel')
}

describe('CreateModuleDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useSystemStore().modulesBySystem['sys1'] = []
  })

  it('blocks global shortcuts while open', async () => {
    const shortcutStore = useShortcutStore()
    const wrapper = mountDialog()

    expect(shortcutStore.modalCount).toBe(1)

    await wrapper.setProps({ open: false })
    expect(shortcutStore.modalCount).toBe(0)
  })

  it('asks for confirmation before closing a dirty form and closes after discard', async () => {
    const wrapper = mountDialog()

    await wrapper.find('#mod-name').setValue('Expansion')
    await cancelButton(wrapper)!.trigger('click')

    expect(wrapper.emitted('update:open')).toBeUndefined()
    const confirmation = wrapper.findComponent(DiscardChangesDialog)
    expect(confirmation.props('open')).toBe(true)

    confirmation.vm.$emit('confirm')
    await flushPromises()

    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })

  it('closes on a successful create', async () => {
    const systemStore = useSystemStore()
    const createModule = vi
      .spyOn(systemStore, 'createModule')
      .mockResolvedValue({ ok: true, data: makeModule() })

    const wrapper = mountDialog()
    await wrapper.find('#mod-name').setValue('Expansion')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(createModule).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })

  it('keeps the dialog open and feeds field errors back when the create is rejected', async () => {
    const systemStore = useSystemStore()
    vi.spyOn(systemStore, 'createModule').mockResolvedValue({
      ok: false,
      errors: { slug: 'Slug is already taken.' },
    })

    const wrapper = mountDialog()
    await wrapper.find('#mod-name').setValue('Expansion')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Slug is already taken.')
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})
