import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import CreateModuleDialog from '@/components/systems/CreateModuleDialog.vue'
import { useSystemStore } from '@/stores/system'
import { dialogStubs } from './helpers/dialogStubs'
import { makeModule } from './helpers/fakeContentSource'

function mountDialog(open = true) {
  return mount(CreateModuleDialog, {
    props: { systemId: 'sys1', open },
    global: { stubs: dialogStubs() },
  })
}

describe('CreateModuleDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useSystemStore().modulesBySystem['sys1'] = []
  })

  it('creates a module with the generated slug and closes on success', async () => {
    const systemStore = useSystemStore()
    const createModule = vi
      .spyOn(systemStore, 'createModule')
      .mockResolvedValue({ ok: true, data: makeModule() })

    const wrapper = mountDialog(false)
    await wrapper.setProps({ open: true })
    await flushPromises()
    await wrapper.find('#mod-name').setValue('Expansion')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(createModule).toHaveBeenCalledWith('sys1', {
      name: 'Expansion',
      slug: 'expansion',
      is_core: false,
      description: '',
      config: {},
      sort_order: 0,
    })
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
