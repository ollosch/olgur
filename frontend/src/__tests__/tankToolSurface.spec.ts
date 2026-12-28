import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TankToolSurface from '@/components/game-data/TankToolSurface.vue'
import { useTankToolStore } from '@/stores/tankTool'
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

describe('TankToolSurface — shared shell and placeholder tabs', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    installViewportMatchMedia(1600)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders inside the shared tool panel with tank hooks and placeholder tabs', () => {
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
    expect(surface.find('[data-test="tank-tabs"]').attributes('role')).toBe('tablist')

    const tabs = surface.findAll('[role="tab"]')
    expect(tabs.map((tab) => tab.text())).toEqual(['Reference', 'Kill Matrix', 'To Hit'])
    expect(tabs.map((tab) => tab.attributes('data-test'))).toEqual([
      'tank-tab-reference',
      'tank-tab-kill-matrix',
      'tank-tab-to-hit',
    ])
    expect(tabs[0]?.attributes('aria-selected')).toBe('true')
    expect(tabs[1]?.attributes('aria-selected')).toBe('false')

    const panel = surface.find('[data-test="tank-tab-panel"]')
    expect(panel.attributes('data-tab')).toBe('reference')
    expect(panel.text()).toContain('Reference')
  })

  it('merges the title and pin/close controls into one toolbar while keeping the tab row', () => {
    const { wrapper } = mountSurface()
    const surface = wrapper.find('[data-test="tank-surface"]')
    const header = wrapper.find('[data-test="tank-panel-header"]')

    expect(header.exists()).toBe(true)
    expect(header.find('[data-test="tank-panel-title"]').text()).toBe('Tank Tool')
    expect(header.find('[data-test="tank-panel-pin"]').exists()).toBe(true)
    expect(header.find('[data-test="tank-panel-close"]').exists()).toBe(true)
    expect(header.find('[data-test="tank-panel-controls"]').exists()).toBe(true)
    expect(header.find('[data-test="tank-tabs"]').exists()).toBe(false)
    expect(surface.find('[data-test="tank-tabs"]').exists()).toBe(true)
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

  it('switches the active tab through the tank tool session store', async () => {
    const { wrapper } = mountSurface()
    const store = useTankToolStore()

    await wrapper.find('[data-test="tank-tab-kill-matrix"]').trigger('click')

    expect(store.activeTab).toBe('kill-matrix')
    expect(
      wrapper.find('[data-test="tank-tab-kill-matrix"]').attributes('aria-selected'),
    ).toBe('true')
    expect(
      wrapper.find('[data-test="tank-tab-reference"]').attributes('aria-selected'),
    ).toBe('false')
    expect(wrapper.find('[data-test="tank-tab-panel"]').attributes('data-tab')).toBe(
      'kill-matrix',
    )
    expect(wrapper.find('[data-test="tank-tab-panel"]').text()).toContain('Kill Matrix')
    expect(wrapper.find('[data-test="tank-kill-matrix"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-tab-placeholder"]').exists()).toBe(false)

    await wrapper.find('[data-test="tank-tab-to-hit"]').trigger('click')
    expect(store.activeTab).toBe('to-hit')
    expect(wrapper.find('[data-test="tank-tab-panel"]').text()).toContain('To Hit')
    expect(wrapper.find('[data-test="tank-to-hit"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-tab-placeholder"]').exists()).toBe(false)
  })

  it('keeps its active tab across closing and reopening the surface', async () => {
    const { wrapper, open } = mountSurface()
    const store = useTankToolStore()

    await wrapper.find('[data-test="tank-tab-to-hit"]').trigger('click')
    expect(store.activeTab).toBe('to-hit')

    await wrapper.find('[data-test="tank-panel-close"]').trigger('click')
    await nextTick()
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)

    open.value = true
    await nextTick()
    expect(store.activeTab).toBe('to-hit')
    expect(wrapper.find('[data-test="tank-tab-to-hit"]').attributes('aria-selected')).toBe('true')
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

    await modal.find('[data-test="tank-panel-close"]').trigger('click')
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="tank-modal"]').exists()).toBe(false)
  })
})
