import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TankToolSurface from '@/tools/tank/components/TankToolSurface.vue'
import { useTankToolStore } from '@/tools/tank/store/tankTool'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'

function mountSurface(options: { open?: boolean } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const open = ref(options.open ?? true)
  const wrapper = mount(
    defineComponent({
      components: { TankToolSurface },
      setup: () => ({ open }),
      template: `<TankToolSurface :open="open" @close="open = false" />`,
    }),
    {
      global: {
        plugins: [pinia],
        stubs: { ...dialogStubs() },
      },
    },
  )
  return { wrapper, open, pinia }
}

describe('TankToolSurface — shared shell and Reference/Calculator views', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    installViewportMatchMedia(1600)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders inside the shared tool panel with default Reference view and no legacy tab row', () => {
    const { wrapper } = mountSurface()
    const surfacePanel = wrapper.find('[data-test="tank-panel"]')

    expect(surfacePanel.exists()).toBe(true)
    expect(surfacePanel.attributes('data-tool')).toBe('tank')
    expect(surfacePanel.attributes('data-tool-surface')).toBe('panel')
    expect(surfacePanel.find('[data-test="tank-panel-title"]').text()).toBe('Tank Tool')

    const surface = surfacePanel.find('[data-test="tank-surface"]')
    expect(surface.exists()).toBe(true)
    expect(surface.classes()).toEqual(
      expect.arrayContaining(['flex', 'min-h-0', 'flex-1', 'flex-col', 'overflow-hidden']),
    )
    expect(surface.find('[data-test="tank-tabs"]').exists()).toBe(false)
    expect(surface.find('[role="tablist"]').exists()).toBe(false)
    expect(surface.find('[data-test="tank-tab-reference"]').exists()).toBe(false)
    expect(surface.find('[data-test="tank-tab-kill-matrix"]').exists()).toBe(false)
    expect(surface.find('[data-test="tank-tab-to-hit"]').exists()).toBe(false)

    const panel = surface.find('[data-test="tank-view-panel"]')
    expect(panel.attributes('data-view')).toBe('reference')
    expect(surface.find('[data-test="tank-reference"]').exists()).toBe(true)
    expect(surface.find('[data-test="tank-calculator"]').exists()).toBe(false)
    expect(surface.find('[data-test="tank-reference-controls"]').exists()).toBe(true)
  })

  it('integrates title, Reference controls, Calculator toggle, and pin/close in one toolbar row', () => {
    const { wrapper } = mountSurface()
    const surface = wrapper.find('[data-test="tank-surface"]')
    const header = wrapper.find('[data-test="tank-panel-header"]')

    expect(header.exists()).toBe(true)
    expect(header.find('[data-test="tank-panel-title"]').text()).toBe('Tank Tool')
    expect(header.find('[data-test="tank-panel-pin"]').exists()).toBe(true)
    expect(header.find('[data-test="tank-panel-close"]').exists()).toBe(true)
    expect(header.find('[data-test="tank-panel-controls"]').exists()).toBe(true)
    expect(header.find('[data-test="tank-calculator-toggle"]').exists()).toBe(true)
    expect(header.find('[data-test="tank-calculator-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(header.find('[data-test="tank-calculator-toggle"]').classes()).toContain('ml-auto')
    expect(header.find('[data-test="tank-reference-controls"]').classes()).toContain('flex-1')
    expect(header.find('[data-test="tank-reference-controls"]').exists()).toBe(true)
    expect(header.find('[data-test="tank-reference-search"]').exists()).toBe(true)
    expect(header.find('[data-test="tank-tabs"]').exists()).toBe(false)
    expect(surface.find('[data-test="tank-tabs"]').exists()).toBe(false)
    expect(header.classes()).toContain('flex-wrap')
    expect(header.find('[data-test="tank-panel-title"]').classes()).toContain('truncate')
    expect(header.find('[data-test="tank-panel-controls"]').classes()).toContain('shrink-0')
    expect(wrapper.findAll('[data-test="tank-panel-header"]')).toHaveLength(1)
  })

  it('keeps the title accessible and pin/close reachable at a narrow docked width', () => {
    installViewportMatchMedia(280)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    const { wrapper } = mountSurface()
    const header = wrapper.find('[data-test="tank-panel-header"]')

    expect(header.exists()).toBe(true)
    expect(header.find('[data-test="tank-panel-title"]').text()).toBe('Tank Tool')
    expect(header.find('[data-test="tank-panel-title"]').classes()).toContain('truncate')
    expect(header.find('[data-test="tank-panel-controls"]').classes()).toContain('shrink-0')
    for (const control of ['tank-panel-pin', 'tank-panel-close']) {
      expect(header.find(`[data-test="${control}"]`).classes()).toEqual(
        expect.arrayContaining(['h-6', 'w-6']),
      )
    }
  })

  it('toggles Calculator and Reference views with one toolbar toggle and preserves both states', async () => {
    const { wrapper } = mountSurface()
    const store = useTankToolStore()
    const surface = wrapper.find('[data-test="tank-surface"]')
    const toggle = () => surface.find('[data-test="tank-calculator-toggle"]')

    store.reference.searchQuery = 'panther'
    store.reference.typeFilter = 'vehicle'
    store.calculator.attackerId = 'v-panther'
    store.calculator.range = 7

    await toggle().trigger('click')
    await nextTick()

    expect(store.activeView).toBe('calculator')
    expect(toggle().attributes('aria-pressed')).toBe('true')
    expect(toggle().classes()).toContain('ml-auto')
    expect(surface.find('[data-test="tank-view-panel"]').attributes('data-view')).toBe(
      'calculator',
    )
    expect(surface.find('[data-test="tank-calculator"]').exists()).toBe(true)
    expect(surface.find('[data-test="tank-reference"]').exists()).toBe(false)
    expect(surface.find('[data-test="tank-reference-controls"]').exists()).toBe(false)

    await toggle().trigger('click')
    await nextTick()
    expect(store.activeView).toBe('reference')
    expect(toggle().attributes('aria-pressed')).toBe('false')
    expect(surface.find('[data-test="tank-reference"]').exists()).toBe(true)
    expect(surface.find('[data-test="tank-reference-controls"]').exists()).toBe(true)
    expect(surface.find('[data-test="tank-calculator"]').exists()).toBe(false)
    expect(store.reference.searchQuery).toBe('panther')
    expect(store.reference.typeFilter).toBe('vehicle')
    expect(store.calculator.attackerId).toBe('v-panther')
    expect(store.calculator.range).toBe(7)
  })

  it('keeps its active view across closing and reopening the surface', async () => {
    const { wrapper, open } = mountSurface()
    const store = useTankToolStore()

    await wrapper.find('[data-test="tank-calculator-toggle"]').trigger('click')
    await nextTick()
    expect(store.activeView).toBe('calculator')

    await wrapper.find('[data-test="tank-panel-close"]').trigger('click')
    await nextTick()
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)

    open.value = true
    await nextTick()
    expect(store.activeView).toBe('calculator')
    expect(wrapper.find('[data-test="tank-calculator"]').exists()).toBe(true)
    expect(
      wrapper.find('[data-test="tank-calculator-toggle"]').attributes('aria-pressed'),
    ).toBe('true')
  })

  it('returns to Reference when the store resets while Calculator is active', async () => {
    const { wrapper } = mountSurface()
    const store = useTankToolStore()

    await wrapper.find('[data-test="tank-calculator-toggle"]').trigger('click')
    await nextTick()
    expect(store.activeView).toBe('calculator')

    store.reset()
    await nextTick()
    expect(store.activeView).toBe('reference')
    expect(wrapper.find('[data-test="tank-reference"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-calculator"]').exists()).toBe(false)
  })

  it('renders inside the shared tool modal on narrow viewports and emits close', async () => {
    installViewportMatchMedia(1200)
    const { wrapper, open } = mountSurface()
    const modal = wrapper.find('[data-test="tank-modal"]')

    expect(modal.exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)
    expect(modal.attributes('data-tool')).toBe('tank')
    expect(modal.attributes('data-tool-surface')).toBe('modal')
    expect(modal.find('[data-test="tank-panel-title"]').text()).toBe('Tank Tool')
    expect(wrapper.findComponent({ name: 'DialogDescription' }).text()).toBe('Tank Tool')
    expect(modal.find('[data-test="tank-calculator-toggle"]').exists()).toBe(true)

    await modal.find('[data-test="tank-panel-close"]').trigger('click')
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="tank-modal"]').exists()).toBe(false)
  })
})
