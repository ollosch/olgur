import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useResizablePanel, type ResizablePanelOptions } from '@/composables/useResizablePanel'

function mountPanel(options: ResizablePanelOptions) {
  let panel!: ReturnType<typeof useResizablePanel>
  const Harness = defineComponent({
    setup() {
      panel = useResizablePanel(options)
      return () => h('div')
    },
  })
  const wrapper = mount(Harness)
  return { wrapper, panel }
}

function pointerEvent(clientX: number): PointerEvent {
  return { clientX } as PointerEvent
}

function movePointer(clientX: number): void {
  document.dispatchEvent(new MouseEvent('pointermove', { clientX }))
}

function releasePointer(clientX: number): void {
  document.dispatchEvent(new MouseEvent('pointerup', { clientX }))
}

function setViewportWidth(width: number): void {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  })
  window.dispatchEvent(new Event('resize'))
}

describe('useResizablePanel', () => {
  beforeEach(() => {
    localStorage.clear()
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  })

  afterEach(() => {
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
    setViewportWidth(1024)
  })

  it('restores the document cursor and text selection styles when unmounted mid-drag', () => {
    const { wrapper, panel } = mountPanel({
      storageKey: 'panel-left-width',
      defaultSize: 288,
      min: 200,
      max: 480,
      direction: 'horizontal',
    })

    panel.startResize(pointerEvent(500))
    movePointer(520)

    expect(panel.isDragging.value).toBe(true)
    expect(document.body.style.cursor).toBe('ew-resize')
    expect(document.body.style.userSelect).toBe('none')

    wrapper.unmount()

    expect(panel.isDragging.value).toBe(false)
    expect(document.body.style.cursor).toBe('')
    expect(document.body.style.userSelect).toBe('')
  })

  it('ends the drag and restores document styles when the pointer is cancelled', () => {
    const { wrapper, panel } = mountPanel({
      storageKey: 'panel-left-width',
      defaultSize: 288,
      min: 200,
      max: 480,
      direction: 'horizontal',
    })

    panel.startResize(pointerEvent(400))
    movePointer(430)

    expect(panel.isDragging.value).toBe(true)
    expect(document.body.style.cursor).toBe('ew-resize')

    document.dispatchEvent(new MouseEvent('pointercancel'))

    expect(panel.isDragging.value).toBe(false)
    expect(document.body.style.cursor).toBe('')
    expect(document.body.style.userSelect).toBe('')

    movePointer(600)
    expect(panel.size.value).toBe(318)

    wrapper.unmount()
  })

  it('persists the dragged width on release and reloads it for a new panel', () => {
    const first = mountPanel({
      storageKey: 'panel-left-width',
      defaultSize: 288,
      min: 200,
      max: 480,
      direction: 'horizontal',
    })

    first.panel.startResize(pointerEvent(300))
    movePointer(360)
    releasePointer(360)

    expect(first.panel.size.value).toBe(348)
    expect(localStorage.getItem('panel-left-width')).toBe('348')

    first.wrapper.unmount()

    const second = mountPanel({
      storageKey: 'panel-left-width',
      defaultSize: 288,
      min: 200,
      max: 480,
      direction: 'horizontal',
    })

    expect(second.panel.size.value).toBe(348)
    second.wrapper.unmount()
  })

  it('clamps to viewport-relative bounds, shares the size, and drags from the displayed width', () => {
    setViewportWidth(320)
    const sharedSize = ref(480)

    const { wrapper, panel } = mountPanel({
      storageKey: 'panel-left-width',
      size: sharedSize,
      defaultSize: 288,
      min: () => Math.min(200, Math.round(window.innerWidth * 0.25)),
      max: () => Math.min(480, Math.round(window.innerWidth * 0.35)),
      direction: 'horizontal',
    })

    expect(panel.size.value).toBe(480)
    expect(panel.displaySize.value).toBe(112)

    panel.startResize(pointerEvent(500))
    movePointer(480)
    releasePointer(480)

    // The drag began at the displayed 112px, not the logical 480px.
    expect(panel.size.value).toBe(92)
    expect(sharedSize.value).toBe(92)
    expect(localStorage.getItem('panel-left-width')).toBe('92')

    setViewportWidth(1600)
    expect(panel.displaySize.value).toBe(200)

    sharedSize.value = 480
    expect(panel.displaySize.value).toBe(480)

    setViewportWidth(320)
    expect(panel.displaySize.value).toBe(112)

    wrapper.unmount()
  })

  it('grows a right-anchored panel when dragged left and keeps the opposite panel width', () => {
    localStorage.setItem('panel-left-width', '275')

    const { wrapper, panel } = mountPanel({
      storageKey: 'panel-right-width',
      defaultSize: 384,
      min: 240,
      max: 720,
      direction: 'horizontal',
      inverted: true,
    })

    expect(panel.size.value).toBe(384)

    panel.startResize(pointerEvent(800))
    movePointer(740)
    releasePointer(740)

    expect(panel.size.value).toBe(444)
    expect(localStorage.getItem('panel-right-width')).toBe('444')
    expect(localStorage.getItem('panel-left-width')).toBe('275')

    wrapper.unmount()
  })
})
