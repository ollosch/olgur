import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

import SimulatedJoinDialog from '@/components/systems/SimulatedJoinDialog.vue'
import { dialogStubs } from './helpers/dialogStubs'
import { useShortcutStore } from '@/stores/shortcut'

function mountDialog(overrides: Record<string, unknown> = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(SimulatedJoinDialog, {
    props: {
      open: false,
      joining: false,
      systemName: 'Public Game',
      dialogTest: 'payment-dialog',
      confirmTest: 'confirm-payment',
      ...overrides,
    },
    global: { plugins: [pinia], stubs: dialogStubs() },
  })
}

describe('SimulatedJoinDialog', () => {
  it('renders the simulated payment copy and guards shortcuts while open', async () => {
    const wrapper = mountDialog()
    const shortcutStore = useShortcutStore()

    expect(shortcutStore.modalCount).toBe(0)
    expect(wrapper.find('[data-test="payment-dialog"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Simulated payment')
    expect(wrapper.text()).toContain('Public Game')
    expect(wrapper.find('[data-test="confirm-payment"]').exists()).toBe(true)

    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(shortcutStore.modalCount).toBe(1)

    await wrapper.setProps({ open: false })
    await flushPromises()
    expect(shortcutStore.modalCount).toBe(0)
  })

  it('emits close on Cancel and confirm on Confirm payment', async () => {
    const wrapper = mountDialog({ open: true })
    const buttons = wrapper.find('[data-test="payment-dialog"]').findAll('button')

    const cancel = buttons.find((button) => button.text() === 'Cancel')
    await cancel!.trigger('click')
    expect(wrapper.emitted('update:open')?.[0]).toEqual([false])

    await wrapper.find('[data-test="confirm-payment"]').trigger('click')
    expect(wrapper.emitted('confirm')).toHaveLength(1)
  })

  it('disables both actions while joining', () => {
    const wrapper = mountDialog({ open: true, joining: true })
    const buttons = wrapper.find('[data-test="payment-dialog"]').findAll('button')

    expect(buttons).toHaveLength(2)
    expect(buttons.every((button) => button.attributes('disabled') !== undefined)).toBe(true)
  })
})
