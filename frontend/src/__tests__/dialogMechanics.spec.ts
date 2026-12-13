import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, type PropType } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import { useDialogMechanics } from '@/composables/useDialogMechanics'
import DiscardChangesDialog from '@/components/DiscardChangesDialog.vue'
import { useShortcutStore } from '@/stores/shortcut'
import { dialogStubs } from './helpers/dialogStubs'

/**
 * The shared dialog contract: shortcut blocking while open, a discard
 * confirmation before a dirty dialog closes, and one submit path that owns
 * loading and close-on-success. Consumers wire their own form and fields; this
 * harness proves the mechanics they all share.
 */
const Harness = defineComponent({
  components: { DiscardChangesDialog },
  props: {
    open: { type: Boolean, default: false },
    dirty: { type: Boolean, default: false },
    attempt: { type: Function as PropType<() => Promise<boolean>>, required: true },
  },
  emits: ['update:open'],
  setup(props, { emit }) {
    const mechanics = useDialogMechanics({
      open: () => props.open,
      dirty: () => props.dirty,
      emitOpen: (open) => emit('update:open', open),
    })

    return { ...mechanics }
  },
  template: `
    <div>
      <button data-test="cancel" @click="onCancel">Cancel</button>
      <button data-test="x" @click="onOpenChange(false)">Close</button>
      <button data-test="submit" :disabled="submitting" @click="runSubmit(attempt)">Submit</button>
      <DiscardChangesDialog
        :open="confirmOpen"
        @update:open="confirmOpen = $event"
        @confirm="onConfirmDiscard"
      />
    </div>
  `,
})

function mountHarness(options: {
  open?: boolean
  dirty?: boolean
  attempt?: () => Promise<boolean>
}) {
  return mount(Harness, {
    props: {
      open: options.open ?? true,
      dirty: options.dirty ?? false,
      attempt: options.attempt ?? (() => Promise.resolve(true)),
    },
    global: { stubs: dialogStubs() },
  })
}

describe('useDialogMechanics', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('blocks global shortcuts while open, including when mounted open', async () => {
    const shortcutStore = useShortcutStore()
    const wrapper = mountHarness({ open: false })
    expect(shortcutStore.modalCount).toBe(0)

    await wrapper.setProps({ open: true })
    expect(shortcutStore.modalCount).toBe(1)

    await wrapper.setProps({ open: false })
    expect(shortcutStore.modalCount).toBe(0)

    await wrapper.setProps({ open: true })
    wrapper.unmount()
    expect(shortcutStore.modalCount).toBe(0)
  })

  it('closes a clean dialog straight away through Cancel and the X/Escape path', async () => {
    const wrapper = mountHarness({ dirty: false })

    await wrapper.find('[data-test="cancel"]').trigger('click')
    await wrapper.find('[data-test="x"]').trigger('click')
    await flushPromises()

    expect(wrapper.emitted('update:open')).toEqual([[false], [false]])
    expect(wrapper.findComponent(DiscardChangesDialog).props('open')).toBe(false)
  })

  it('asks for confirmation before closing a dirty dialog and closes after discard', async () => {
    const wrapper = mountHarness({ dirty: true })

    await wrapper.find('[data-test="cancel"]').trigger('click')
    await wrapper.find('[data-test="x"]').trigger('click')
    await flushPromises()

    expect(wrapper.emitted('update:open')).toBeUndefined()
    const confirmation = wrapper.findComponent(DiscardChangesDialog)
    expect(confirmation.props('open')).toBe(true)

    confirmation.vm.$emit('confirm')
    await flushPromises()

    expect(wrapper.emitted('update:open')).toEqual([[false]])
    expect(confirmation.props('open')).toBe(false)
  })

  it('blocks shortcuts for a dirty dialog while the confirmation is open', async () => {
    const shortcutStore = useShortcutStore()
    const wrapper = mountHarness({ dirty: true })

    const cancel = wrapper.findAll('button').find((button) => button.text() === 'Cancel')
    await cancel!.trigger('click')
    await flushPromises()

    expect(shortcutStore.modalCount).toBe(2)
  })

  it('keeps the dialog open on a failed submit and closes once the submit succeeds', async () => {
    let resolveAttempt: ((value: boolean) => void) | undefined
    const attempt = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveAttempt = resolve
        }),
    )
    const wrapper = mountHarness({ attempt })

    await wrapper.find('[data-test="submit"]').trigger('click')
    await flushPromises()

    expect(attempt).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-test="submit"]').attributes('disabled')).toBeDefined()

    resolveAttempt?.(false)
    await flushPromises()

    expect(wrapper.emitted('update:open')).toBeUndefined()
    expect(wrapper.find('[data-test="submit"]').attributes('disabled')).toBeUndefined()

    const success = vi.fn().mockResolvedValue(true)
    await wrapper.setProps({ attempt: success })
    await wrapper.find('[data-test="submit"]').trigger('click')
    await flushPromises()

    expect(success).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('update:open')).toEqual([[false]])
  })

  it('ignores a second submit while the first attempt is running', async () => {
    let resolveAttempt: ((value: boolean) => void) | undefined
    const attempt = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveAttempt = resolve
        }),
    )
    const wrapper = mountHarness({ attempt })

    await wrapper.find('[data-test="submit"]').trigger('click')
    await wrapper.find('[data-test="submit"]').trigger('click')
    await flushPromises()

    expect(attempt).toHaveBeenCalledTimes(1)

    resolveAttempt?.(true)
    await flushPromises()
  })
})
