import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h, ref, type Ref } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useLeftPanelResize, type LeftPanelSurface } from '@/composables/useLeftPanelResize'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { installViewportMatchMedia } from '@/__tests__/helpers/responsiveMedia'

function mountResize(surface: Ref<LeftPanelSurface>) {
  let panel!: ReturnType<typeof useLeftPanelResize>
  const Harness = defineComponent({
    setup() {
      panel = useLeftPanelResize(surface)
      return () => h('div')
    },
  })
  const wrapper = mount(Harness)
  return { wrapper, panel }
}

describe('useLeftPanelResize', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  })

  afterEach(() => {
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('re-clamps the shared width to the active surface bounds and persists drags', async () => {
    installViewportMatchMedia(320)
    localStorage.setItem('panel-left-width', '480')
    const surface = ref<LeftPanelSurface>('overlay')
    const store = useLeftPanelStore()
    const { wrapper, panel } = mountResize(surface)

    expect(panel.displaySize.value).toBe(288)

    surface.value = 'docked'
    await wrapper.vm.$nextTick()
    expect(panel.displaySize.value).toBe(220)

    panel.startResize({ clientX: 500 } as PointerEvent)
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 480 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 480 }))

    expect(panel.size.value).toBe(200)
    expect(store.panelWidth).toBe(200)
    expect(localStorage.getItem('panel-left-width')).toBe('200')

    surface.value = 'overlay'
    await wrapper.vm.$nextTick()
    expect(panel.displaySize.value).toBe(200)

    wrapper.unmount()
  })

  it('clamps the docked left panel against the docked right panel and re-clamps on viewport resize', async () => {
    const viewport = installViewportMatchMedia(600)
    localStorage.setItem('settings.leftPanelPinned', 'true')
    localStorage.setItem('settings.rightPanelPinned', 'true')
    localStorage.setItem('panel-left-width', '480')
    const surface = ref<LeftPanelSurface>('docked')
    const gameDataPanel = useGameDataPanelStore()
    gameDataPanel.openSop()
    const { wrapper, panel } = mountResize(surface)
    await wrapper.vm.$nextTick()

    // 600 - 100 center = 500 available; the right panel reserves its 150px minimum.
    expect(panel.displaySize.value).toBe(350)

    gameDataPanel.sopOpen = false
    await wrapper.vm.$nextTick()
    expect(panel.displaySize.value).toBe(480)

    gameDataPanel.openSop()
    viewport.setWidth(700)
    await wrapper.vm.$nextTick()
    expect(panel.displaySize.value).toBe(450)

    surface.value = 'overlay'
    await wrapper.vm.$nextTick()
    expect(panel.displaySize.value).toBe(480)

    wrapper.unmount()
  })
})
