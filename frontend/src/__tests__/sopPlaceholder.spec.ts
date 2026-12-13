import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import SopPlaceholder from '@/components/game-data/SopPlaceholder.vue'
import { useSopPlaceholderStore } from '@/stores/sopPlaceholder'
import { useShortcutStore } from '@/stores/shortcut'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'

function mountPlaceholder(pinia = createPinia()) {
  setActivePinia(pinia)
  return mount(SopPlaceholder, {
    global: {
      plugins: [pinia],
      stubs: { ...dialogStubs() },
    },
  })
}

function openPlaceholder() {
  const store = useSopPlaceholderStore()
  store.openPlaceholder()
  return store
}

describe('SopPlaceholder — responsive surfaces', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens as a right panel above 1500px with no viewer data dependency', async () => {
    installViewportMatchMedia(1600)
    const wrapper = mountPlaceholder()

    openPlaceholder()
    await nextTick()

    const panel = wrapper.find('[data-test="sop-placeholder-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.element.tagName).toBe('ASIDE')
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Sequence of Play')
  })

  it.each([
    [1500, 'sop-placeholder-modal'],
    [1500.5, 'sop-placeholder-panel'],
    [1501, 'sop-placeholder-panel'],
  ])('uses the docked panel only strictly above 1500px at %spx', async (width, surface) => {
    const viewport = installViewportMatchMedia(width)
    const wrapper = mountPlaceholder()

    openPlaceholder()
    await nextTick()

    expect(viewport.queries).toContain('(width > 1500px)')
    expect(wrapper.find(`[data-test="${surface}"]`).exists()).toBe(true)

    const other =
      surface === 'sop-placeholder-panel' ? 'sop-placeholder-modal' : 'sop-placeholder-panel'
    expect(wrapper.find(`[data-test="${other}"]`).exists()).toBe(false)
  })

  it('closes the docked panel from its control', async () => {
    installViewportMatchMedia(1600)
    const wrapper = mountPlaceholder()
    const store = openPlaceholder()
    await nextTick()

    await wrapper.find('[data-test="sop-placeholder-close"]').trigger('click')

    expect(store.isOpen).toBe(false)
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(false)
  })

  it('closes the small-screen modal from its control', async () => {
    installViewportMatchMedia(1200)
    const wrapper = mountPlaceholder()
    const store = openPlaceholder()
    await nextTick()

    await wrapper.find('[data-test="sop-placeholder-close"]').trigger('click')

    expect(store.isOpen).toBe(false)
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(false)
  })

  it('closes when the small-screen dialog reports update:open=false', async () => {
    installViewportMatchMedia(1200)
    const wrapper = mountPlaceholder()
    const store = openPlaceholder()
    await nextTick()

    wrapper.findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)
    await nextTick()

    expect(store.isOpen).toBe(false)
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(false)
  })

  it('moves an open placeholder between surfaces when resizing across the threshold', async () => {
    const viewport = installViewportMatchMedia(1600)
    const wrapper = mountPlaceholder()
    const store = openPlaceholder()
    await nextTick()

    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(true)

    viewport.setWidth(1200)
    await nextTick()

    expect(store.isOpen).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(false)

    viewport.setWidth(1600)
    await nextTick()

    expect(store.isOpen).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(false)
  })

  it('blocks global shortcuts only while the small-screen modal surface is open', async () => {
    const viewport = installViewportMatchMedia(1200)
    const wrapper = mountPlaceholder()
    const shortcutStore = useShortcutStore()
    const store = openPlaceholder()
    await nextTick()

    expect(shortcutStore.modalCount).toBe(1)

    viewport.setWidth(1600)
    await nextTick()

    expect(shortcutStore.modalCount).toBe(0)

    store.closePlaceholder()
    await nextTick()

    expect(shortcutStore.modalCount).toBe(0)
    wrapper.unmount()
  })

  it('counts an initially open small-screen modal across remounts', async () => {
    installViewportMatchMedia(1200)
    const pinia = createPinia()
    setActivePinia(pinia)
    const shortcutStore = useShortcutStore()
    const store = useSopPlaceholderStore()
    store.openPlaceholder()

    const first = mountPlaceholder(pinia)
    await nextTick()

    expect(shortcutStore.modalCount).toBe(1)

    first.unmount()
    expect(shortcutStore.modalCount).toBe(0)
    expect(store.isOpen).toBe(true)

    const second = mountPlaceholder(pinia)
    await nextTick()

    expect(shortcutStore.modalCount).toBe(1)
    expect(second.find('[data-test="sop-placeholder-modal"]').exists()).toBe(true)

    second.unmount()
    expect(shortcutStore.modalCount).toBe(0)
  })
})
