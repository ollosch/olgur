import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import CreateSystemDialog from '@/components/systems/CreateSystemDialog.vue'
import { useSystemStore } from '@/stores/system'
import { dialogStubs } from './helpers/dialogStubs'
import { makeSystem } from './helpers/fakeContentSource'

function mountDialog(open = true) {
  return mount(CreateSystemDialog, {
    props: { open },
    global: { stubs: dialogStubs() },
  })
}

describe('CreateSystemDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('closes on a successful create', async () => {
    const systemStore = useSystemStore()
    const createSystem = vi
      .spyOn(systemStore, 'createSystem')
      .mockResolvedValue({ ok: true, data: makeSystem() })

    const wrapper = mountDialog()
    await wrapper.find('#sys-name').setValue('My System')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(createSystem).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })

  it('defaults toc_depth to 0 and accepts 0', async () => {
    const systemStore = useSystemStore()
    const createSystem = vi
      .spyOn(systemStore, 'createSystem')
      .mockResolvedValue({ ok: true, data: makeSystem() })

    const wrapper = mountDialog(false)
    await wrapper.setProps({ open: true })
    await flushPromises()

    const tocDepth = wrapper.find('#sys-toc-depth')

    expect((tocDepth.element as HTMLInputElement).value).toBe('0')
    expect(tocDepth.attributes('min')).toBe('0')

    await wrapper.find('#sys-name').setValue('My System')
    await tocDepth.setValue('0')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(createSystem).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({ toc_depth: 0 }),
      }),
    )
  })

  it('maps config field errors and keeps the dialog open when the create is rejected', async () => {
    const systemStore = useSystemStore()
    vi.spyOn(systemStore, 'createSystem').mockResolvedValue({
      ok: false,
      errors: { 'config.toc_depth': 'The toc depth field is too large.' },
    })

    const wrapper = mountDialog()
    await wrapper.find('#sys-name').setValue('My System')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('The toc depth field is too large.')
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})
