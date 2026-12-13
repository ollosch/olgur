import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import SopPlaceholder from '@/components/game-data/SopPlaceholder.vue'
import { useAppSettingsStore } from '@/stores/appSettings'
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
    localStorage.clear()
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

describe('SopPlaceholder — pinning and resizing', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('pins a small-screen modal into a docked panel and unpins back to full-screen', async () => {
    installViewportMatchMedia(1200)
    const wrapper = mountPlaceholder()
    const appSettings = useAppSettingsStore()
    const store = openPlaceholder()
    await nextTick()

    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(false)
    expect(appSettings.sopPanelPinned).toBe(false)

    await wrapper.find('[data-test="sop-placeholder-pin"]').trigger('click')
    await nextTick()

    expect(appSettings.sopPanelPinned).toBe(true)
    expect(localStorage.getItem('settings.sopPanelPinned')).toBe('true')
    expect(store.isOpen).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(false)

    await wrapper.find('[data-test="sop-placeholder-pin"]').trigger('click')
    await nextTick()

    expect(appSettings.sopPanelPinned).toBe(false)
    expect(store.isOpen).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(false)
  })

  it('applies the remembered pin preference the next time the placeholder opens', async () => {
    installViewportMatchMedia(1200)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mountPlaceholder(pinia)
    const store = useSopPlaceholderStore()

    store.openPlaceholder()
    await nextTick()
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(true)

    store.closePlaceholder()
    await nextTick()
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(false)

    store.openPlaceholder()
    await nextTick()
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(false)
  })

  it('leaves a wide-screen panel docked without a pin and keeps the pin preference for later', async () => {
    const viewport = installViewportMatchMedia(1600)
    const wrapper = mountPlaceholder()
    const appSettings = useAppSettingsStore()
    const store = openPlaceholder()
    await nextTick()

    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(true)

    await wrapper.find('[data-test="sop-placeholder-pin"]').trigger('click')
    await nextTick()

    expect(appSettings.sopPanelPinned).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(true)
    expect(store.isOpen).toBe(true)

    viewport.setWidth(1200)
    await nextTick()

    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(false)
  })

  it('does not block global shortcuts for a pinned small-screen panel', async () => {
    installViewportMatchMedia(1200)
    const wrapper = mountPlaceholder()
    const shortcutStore = useShortcutStore()
    useAppSettingsStore().sopPanelPinned = true

    const store = openPlaceholder()
    await nextTick()

    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(true)
    expect(shortcutStore.modalCount).toBe(0)

    await wrapper.find('[data-test="sop-placeholder-pin"]').trigger('click')
    await nextTick()

    expect(store.isOpen).toBe(true)
    expect(wrapper.find('[data-test="sop-placeholder-modal"]').exists()).toBe(true)
    expect(shortcutStore.modalCount).toBe(1)

    wrapper.unmount()
  })

  it('resizes the docked panel and remembers its width independently', async () => {
    installViewportMatchMedia(1600)
    localStorage.setItem('panel-left-width', '300')
    const wrapper = mountPlaceholder()
    openPlaceholder()
    await nextTick()

    const panel = wrapper.find('[data-test="sop-placeholder-panel"]')
    expect((panel.element as HTMLElement).style.width).toBe('384px')

    const handle = wrapper.find('[data-test="sop-placeholder-resize"]')
    expect(handle.classes()).toContain('touch-none')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 900 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 840 }))
    await nextTick()

    expect((panel.element as HTMLElement).style.width).toBe('444px')

    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 840 }))

    expect(localStorage.getItem('panel-right-width')).toBe('444')
    expect(localStorage.getItem('panel-left-width')).toBe('300')

    wrapper.unmount()

    const reopened = mountPlaceholder()
    openPlaceholder()
    await nextTick()
    expect(
      (reopened.find('[data-test="sop-placeholder-panel"]').element as HTMLElement).style.width,
    ).toBe('444px')
  })

  it('clamps a remembered width on a narrow viewport and drags from the displayed width', async () => {
    installViewportMatchMedia(320)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    localStorage.setItem('panel-right-width', '500')
    const wrapper = mountPlaceholder()
    openPlaceholder()
    await nextTick()

    const panel = wrapper.find('[data-test="sop-placeholder-panel"]')
    expect((panel.element as HTMLElement).style.width).toBe('112px')

    const handle = wrapper.find('[data-test="sop-placeholder-resize"]')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 200 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 220 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 220 }))
    await nextTick()

    expect((panel.element as HTMLElement).style.width).toBe('92px')
    expect(localStorage.getItem('panel-right-width')).toBe('92')
  })
})
