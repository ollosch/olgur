import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import ToolSurface from '@/tools/shell/ToolSurface.vue'
import { useLeftPanelStore } from '@/stores/leftPanel'
import {
  CENTER_MIN_WIDTH,
  PANEL_MIN_WIDTH,
  resolveLeftOverlayBounds,
  resolvePanelWidths,
} from '@/lib/panelWidths'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'

function mountTool(pinia: Pinia, tool: 'sop' | 'table', title: string) {
  setActivePinia(pinia)
  return mount(
    defineComponent({
      components: { ToolSurface },
      setup: () => ({ tool, title }),
      template: `<ToolSurface :open="true" :tool="tool" :title="title"><div /></ToolSurface>`,
    }),
    {
      global: {
        plugins: [pinia],
        stubs: { ...dialogStubs() },
      },
    },
  )
}

function dragHandle(handle: Element, fromX: number, toX: number): void {
  handle.dispatchEvent(new MouseEvent('pointerdown', { clientX: fromX }))
  document.dispatchEvent(new MouseEvent('pointermove', { clientX: toX }))
  document.dispatchEvent(new MouseEvent('pointerup', { clientX: toX }))
}

describe('shared panel width clamping', () => {
  it('uses 150px panel minimums and a 100px center minimum for docked panels', () => {
    expect(PANEL_MIN_WIDTH).toBe(150)
    expect(CENTER_MIN_WIDTH).toBe(100)

    const wide = resolvePanelWidths({
      viewportWidth: 1280,
      leftWidth: 480,
      leftDocked: true,
      rightDocked: true,
    })
    expect(wide.left).toEqual({ min: 150, max: 480 })
    expect(wide.right).toEqual({ min: 150, max: 700 })
    expect(480 + wide.right.max + 100).toBe(1280)

    const exact = resolvePanelWidths({
      viewportWidth: 400,
      leftWidth: 480,
      leftDocked: true,
      rightDocked: true,
    })
    expect(exact.left).toEqual({ min: 150, max: 150 })
    expect(exact.right).toEqual({ min: 150, max: 150 })

    const narrow = resolvePanelWidths({
      viewportWidth: 320,
      leftWidth: 480,
      leftDocked: true,
      rightDocked: true,
    })
    expect(narrow.left).toEqual({ min: 110, max: 110 })
    expect(narrow.right).toEqual({ min: 110, max: 110 })
    expect(narrow.left.max + narrow.right.max + 100).toBe(320)
  })

  it('clamps a single docked panel against the viewport and center minimum', () => {
    const oneLeft = resolvePanelWidths({
      viewportWidth: 320,
      leftWidth: 480,
      leftDocked: true,
      rightDocked: false,
    })
    expect(oneLeft.left).toEqual({ min: 150, max: 220 })
    expect(oneLeft.right).toEqual({ min: 150, max: 220 })

    const tiny = resolvePanelWidths({
      viewportWidth: 200,
      leftWidth: 480,
      leftDocked: true,
      rightDocked: false,
    })
    expect(tiny.left).toEqual({ min: 100, max: 100 })

    expect(resolveLeftOverlayBounds(320)).toEqual({ min: 150, max: 288 })
  })
})

describe('shared panel widths', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('shares one right-panel width across tools and drags from the displayed width', async () => {
    installViewportMatchMedia(1600)
    localStorage.setItem('panel-left-width', '300')
    const pinia = createPinia()
    const sop = mountTool(pinia, 'sop', 'Sequence of Play')
    const table = mountTool(pinia, 'table', 'Table')
    await nextTick()

    const sopPanel = sop.find('[data-test="sop-panel"]')
    const tablePanel = table.find('[data-test="table-panel"]')
    expect((sopPanel.element as HTMLElement).style.width).toBe('500px')
    expect((tablePanel.element as HTMLElement).style.width).toBe('500px')

    const handle = sop.find('[data-test="sop-panel-resize"]')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 900 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 840 }))
    await nextTick()

    expect((sopPanel.element as HTMLElement).style.width).toBe('560px')
    expect((tablePanel.element as HTMLElement).style.width).toBe('560px')

    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 840 }))
    expect(localStorage.getItem('panel-right-width')).toBe('560')

    table.unmount()
    sop.unmount()

    const reopened = mountTool(createPinia(), 'sop', 'Sequence of Play')
    await nextTick()
    expect(
      (reopened.find('[data-test="sop-panel"]').element as HTMLElement).style.width,
    ).toBe('560px')
    reopened.unmount()
  })

  it('clamps dragging to the right-panel minimum and center/left constraints', async () => {
    installViewportMatchMedia(1200)
    localStorage.setItem('panel-left-width', '480')
    localStorage.setItem('panel-right-width', '500')
    const pinia = createPinia()
    const sop = mountTool(pinia, 'sop', 'Sequence of Play')
    await nextTick()

    const panel = sop.find('[data-test="sop-panel"]')
    const handle = sop.find('[data-test="sop-panel-resize"]')
    // 1200 - 480 left - 100 center leaves at most 620 for the right panel.
    expect((panel.element as HTMLElement).style.width).toBe('500px')

    dragHandle(handle.element, 900, 200)
    await nextTick()
    expect((panel.element as HTMLElement).style.width).toBe('620px')
    expect(localStorage.getItem('panel-right-width')).toBe('620')

    dragHandle(handle.element, 900, 1600)
    await nextTick()
    expect((panel.element as HTMLElement).style.width).toBe('150px')
    expect(localStorage.getItem('panel-right-width')).toBe('150')
    sop.unmount()
  })

  it('re-clamps the shared right width when the viewport shrinks and widens', async () => {
    const viewport = installViewportMatchMedia(1200)
    localStorage.setItem('settings.leftPanelPinned', 'true')
    localStorage.setItem('settings.rightPanelPinned', 'true')
    localStorage.setItem('panel-left-width', '480')
    localStorage.setItem('panel-right-width', '800')
    const pinia = createPinia()
    const sop = mountTool(pinia, 'sop', 'Sequence of Play')
    await nextTick()

    const panel = sop.find('[data-test="sop-panel"]')
    expect((panel.element as HTMLElement).style.width).toBe('620px')

    viewport.setWidth(800)
    await nextTick()
    expect(useLeftPanelStore(pinia).visibility).toBe('side')
    expect((panel.element as HTMLElement).style.width).toBe('220px')

    viewport.setWidth(400)
    await nextTick()
    expect((panel.element as HTMLElement).style.width).toBe('150px')

    viewport.setWidth(320)
    await nextTick()
    expect((panel.element as HTMLElement).style.width).toBe('110px')

    viewport.setWidth(1200)
    await nextTick()
    expect((panel.element as HTMLElement).style.width).toBe('620px')
    sop.unmount()
  })

  it('does not let a modal or overlay consume center width', () => {
    const modal = resolvePanelWidths({
      viewportWidth: 600,
      leftWidth: 480,
      leftDocked: true,
      rightDocked: false,
    })
    expect(modal.left).toEqual({ min: 150, max: 480 })

    const docked = resolvePanelWidths({
      viewportWidth: 600,
      leftWidth: 480,
      leftDocked: true,
      rightDocked: true,
    })
    expect(docked.left.max).toBe(350)

    expect(resolveLeftOverlayBounds(600)).toEqual({ min: 150, max: 480 })
  })
})
