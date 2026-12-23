import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h, ref, type Ref } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useLeftPanelResize, type LeftPanelSurface } from '@/composables/useLeftPanelResize'
import { useLeftPanelStore } from '@/stores/leftPanel'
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
    expect(panel.displaySize.value).toBe(112)

    panel.startResize({ clientX: 500 } as PointerEvent)
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 480 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 480 }))

    expect(panel.size.value).toBe(92)
    expect(store.panelWidth).toBe(92)
    expect(localStorage.getItem('panel-left-width')).toBe('92')

    surface.value = 'overlay'
    await wrapper.vm.$nextTick()
    expect(panel.displaySize.value).toBe(200)

    wrapper.unmount()
  })
})
