import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import CreateSystemDialog from '@/components/systems/CreateSystemDialog.vue'
import DiscardChangesDialog from '@/components/DiscardChangesDialog.vue'
import { useSystemStore } from '@/stores/system'
import { useShortcutStore } from '@/stores/shortcut'
import { dialogStubs } from './helpers/dialogStubs'
import { makeSystem } from './helpers/fakeContentSource'

function mountDialog(open = true) {
  return mount(CreateSystemDialog, {
    props: { open },
    global: { stubs: dialogStubs() },
  })
}

function cancelButton(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.findAll('button').find((button) => button.text().trim() === 'Cancel')
}

describe('CreateSystemDialog', () => {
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

  it('asks for confirmation before closing a dirty form and closes after discard', async () => {
    const wrapper = mountDialog()

    await wrapper.find('#sys-name').setValue('My System')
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

  it('keeps the dialog open and feeds field errors back when the create is rejected', async () => {
    const systemStore = useSystemStore()
    vi.spyOn(systemStore, 'createSystem').mockResolvedValue({
      ok: false,
      errors: { slug: 'Slug is already taken.' },
    })

    const wrapper = mountDialog()
    await wrapper.find('#sys-name').setValue('My System')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Slug is already taken.')
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})
