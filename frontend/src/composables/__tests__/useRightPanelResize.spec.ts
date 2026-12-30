import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h, ref, type Ref } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useLeftPanelResize } from '@/composables/useLeftPanelResize'
import { useRightPanelResize } from '@/composables/useRightPanelResize'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { installViewportMatchMedia } from '@/__tests__/helpers/responsiveMedia'

function mountResizers(docked: Ref<boolean>) {
  const leftStore = useLeftPanelStore()
  const gameDataPanel = useGameDataPanelStore()
  let left!: ReturnType<typeof useLeftPanelResize>
  let right!: ReturnType<typeof useRightPanelResize>

  const Harness = defineComponent({
    setup() {
      left = useLeftPanelResize(() => leftStore.surface)
      right = useRightPanelResize(() => docked.value)
      return () => h('div')
    },
  })
  const wrapper = mount(Harness)
  return { wrapper, left, right, leftStore, gameDataPanel }
}

describe('useRightPanelResize', () => {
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

  it('clamps left/right/center widths on viewport resize and shares the remembered widths', async () => {
    const viewport = installViewportMatchMedia(1200)
    localStorage.setItem('settings.leftPanelPinned', 'true')
    localStorage.setItem('settings.rightPanelPinned', 'true')
    localStorage.setItem('panel-left-width', '480')
    localStorage.setItem('panel-right-width', '800')
    setActivePinia(createPinia())
    const docked = ref(true)
    const { wrapper, left, right, gameDataPanel } = mountResizers(docked)
    gameDataPanel.openSop()
    await wrapper.vm.$nextTick()

    expect(left.displaySize.value).toBe(480)
    expect(right.displaySize.value).toBe(620)

    viewport.setWidth(800)
    await wrapper.vm.$nextTick()
    expect(left.displaySize.value).toBe(480)
    expect(right.displaySize.value).toBe(220)

    viewport.setWidth(400)
    await wrapper.vm.$nextTick()
    expect(left.displaySize.value).toBe(150)
    expect(right.displaySize.value).toBe(150)
    expect(left.displaySize.value + right.displaySize.value + 100).toBe(400)

    viewport.setWidth(320)
    await wrapper.vm.$nextTick()
    expect(left.displaySize.value).toBe(110)
    expect(right.displaySize.value).toBe(110)
    expect(left.displaySize.value + right.displaySize.value + 100).toBe(320)

    viewport.setWidth(1200)
    await wrapper.vm.$nextTick()
    expect(left.displaySize.value).toBe(480)
    expect(right.displaySize.value).toBe(620)
    wrapper.unmount()
  })

  it('does not constrain the left panel when the right tool is a full-screen modal', async () => {
    installViewportMatchMedia(600)
    localStorage.setItem('settings.leftPanelPinned', 'true')
    localStorage.setItem('settings.rightPanelPinned', 'false')
    localStorage.setItem('panel-left-width', '480')
    localStorage.setItem('panel-right-width', '800')
    setActivePinia(createPinia())
    const docked = ref(false)
    const { wrapper, left, right, gameDataPanel } = mountResizers(docked)

    expect(left.displaySize.value).toBe(480)

    gameDataPanel.openSop()
    expect(gameDataPanel.rightPanelSurface).toBe('modal')
    docked.value = gameDataPanel.rightPanelDocked
    await wrapper.vm.$nextTick()
    expect(left.displaySize.value).toBe(480)
    expect(right.displaySize.value).toBe(500)

    gameDataPanel.toggleRightPanelPinned()
    expect(gameDataPanel.rightPanelSurface).toBe('panel')
    docked.value = gameDataPanel.rightPanelDocked
    await wrapper.vm.$nextTick()
    expect(left.displaySize.value).toBe(350)
    expect(right.displaySize.value).toBe(150)
    wrapper.unmount()
  })

  it('does not constrain the right panel when the left panel is a hover overlay', async () => {
    installViewportMatchMedia(600)
    localStorage.setItem('settings.rightPanelPinned', 'true')
    localStorage.setItem('panel-left-width', '480')
    localStorage.setItem('panel-right-width', '800')
    setActivePinia(createPinia())
    const docked = ref(true)
    const { wrapper, left, right, leftStore, gameDataPanel } = mountResizers(docked)
    gameDataPanel.openSop()
    await wrapper.vm.$nextTick()

    leftStore.openToTab('tree')
    expect(leftStore.visibility).toBe('hover')
    await wrapper.vm.$nextTick()
    expect(left.displaySize.value).toBe(480)
    expect(right.displaySize.value).toBe(500)

    leftStore.togglePin()
    expect(leftStore.visibility).toBe('side')
    await wrapper.vm.$nextTick()
    expect(left.displaySize.value).toBe(350)
    expect(right.displaySize.value).toBe(150)
    wrapper.unmount()
  })
})
