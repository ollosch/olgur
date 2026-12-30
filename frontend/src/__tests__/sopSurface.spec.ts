import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import type { Pinia } from 'pinia'

import SopSurface from '@/tools/sop/components/SopSurface.vue'
import { SEARCH_DEBOUNCE_MS } from '@/lib/utils'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useShortcutStore } from '@/stores/shortcut'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'
import { makeGameDatum } from './helpers/fakeContentSource'
import type { GameDatum } from '@/types/domain'
import type { SopDocument } from '@/tools/sop/types'

const portableSop: SopDocument = {
  title: 'Portable Sequence of Play',
  topics: {
    groups: [{ slug: 'terrain', label: 'Terrain', ref: 'B', topics: [] }],
  },
  pre_game: {
    label: 'Pre-game Sequence',
    description: [[{ type: 'text', content: 'Pre-game note.' }]],
  },
  phases: [
    {
      label: 'RALLY PHASE',
      parts: [
        {
          label: 'START',
          steps: [
            {
              number: '1.1',
              lines: [[{ type: 'text', content: 'Rally step.' }]],
            },
          ],
        },
      ],
    },
  ],
}

function makeSop(
  id = 'sop-1',
  name = 'Portable Sequence of Play',
  content: SopDocument = portableSop,
): GameDatum {
  return makeGameDatum(id, {
    module_id: 'mod1',
    type: 'sop',
    slug: 'asop',
    name,
    content: content as unknown as Record<string, unknown>,
  })
}

function mountSurface(options: { pinia?: Pinia; open?: boolean; sop?: GameDatum } = {}) {
  const pinia = options.pinia ?? createPinia()
  setActivePinia(pinia)
  const open = ref(options.open ?? true)
  const sop = ref(options.sop ?? makeSop())

  const wrapper = mount(
    defineComponent({
      components: { SopSurface },
      setup: () => ({ open, sop }),
      template: `<SopSurface :sop="sop" :open="open" @close="open = false" />`,
    }),
    {
      global: {
        plugins: [pinia],
        stubs: { ...dialogStubs() },
      },
    },
  )
  return { wrapper, open, sop, pinia }
}

async function search(
  wrapper: ReturnType<typeof mountSurface>['wrapper'],
  value: string,
): Promise<void> {
  vi.useFakeTimers()
  try {
    await wrapper.find('[data-sop-search]').setValue(value)
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
  } finally {
    vi.useRealTimers()
  }
}

describe('SopSurface — responsive surfaces', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('passes the savePreferences adapter without a prop warning', async () => {
    installViewportMatchMedia(1600)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const savePreferences = vi.fn().mockResolvedValue(true)
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(
      defineComponent({
        components: { SopSurface },
        setup: () => ({
          open: ref(true),
          sop: makeSop(),
          preferences: { hiddenTopics: ['terrain'] },
          savePreferences,
        }),
        template: `<SopSurface :sop="sop" :open="open" :preferences="preferences" :save-preferences="savePreferences" />`,
      }),
      { global: { plugins: [pinia], stubs: { ...dialogStubs() } } },
    )

    expect(
      warn.mock.calls.some((call) => String(call[0]).includes('Invalid prop')),
    ).toBe(false)
    await wrapper.find('[data-sop-settings-trigger]').trigger('click')
    await wrapper.find('[data-sop-save]').trigger('click')
    await Promise.resolve()
    expect(savePreferences).toHaveBeenCalledWith({ hiddenTopics: ['terrain'] })
    warn.mockRestore()
  })

  it('opens as a right panel above 1500px and renders the real viewer with the SOP name', async () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()

    const panel = wrapper.find('[data-test="sop-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.element.tagName).toBe('ASIDE')
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(false)
    expect(panel.find('[data-test="sop-panel-title"]').text()).toBe('Portable Sequence of Play')
    expect(panel.find('[data-sop-search]').exists()).toBe(true)
    expect(panel.text()).toContain('RALLY PHASE')
  })

  it('keeps the search and topics toolbar fixed above the scrolling SOP content', () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()

    const body = wrapper.find('[data-test="sop-panel-body"]')
    expect(body.classes()).toEqual(expect.arrayContaining(['flex', 'flex-col', 'overflow-hidden']))
    const toolbar = body.find('[data-sop-toolbar]')
    expect(toolbar.exists()).toBe(true)
    expect(toolbar.classes()).toContain('shrink-0')
    expect(toolbar.find('[data-sop-search]').exists()).toBe(true)
    expect(toolbar.find('[data-sop-settings-trigger]').exists()).toBe(true)

    const scroll = body.find('[data-sop-scroll]')
    expect(scroll.classes()).toEqual(
      expect.arrayContaining(['min-h-0', 'flex-1', 'overflow-y-auto']),
    )
    expect(scroll.find('[data-sop-search]').exists()).toBe(false)
  })

  it('merges the title, search, settings, and pin/close controls into one SOP toolbar', () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()

    const header = wrapper.find('[data-test="sop-panel-header"]')
    expect(header.exists()).toBe(true)
    expect(header.attributes('data-sop-toolbar')).toBeDefined()
    expect(header.find('[data-test="sop-panel-title"]').text()).toBe(
      'Portable Sequence of Play',
    )
    expect(header.find('[data-sop-search]').exists()).toBe(true)
    expect(header.find('[data-sop-settings-trigger]').exists()).toBe(true)
    expect(header.find('[data-test="sop-panel-controls"]').exists()).toBe(true)
    expect(header.find('[data-test="sop-panel-pin"]').exists()).toBe(true)
    expect(header.find('[data-test="sop-panel-close"]').exists()).toBe(true)
    expect(header.classes()).toContain('flex-wrap')
    expect(header.find('[data-test="sop-panel-title"]').classes()).toContain('truncate')
    expect(header.find('[data-test="sop-panel-controls"]').classes()).toContain('shrink-0')
    expect(wrapper.findAll('[data-test="sop-panel-header"]')).toHaveLength(1)
  })

  it.each([
    [1500, 'sop-modal'],
    [1500.5, 'sop-panel'],
    [1501, 'sop-panel'],
  ])('uses the docked panel only strictly above 1500px at %spx', async (width, surface) => {
    const viewport = installViewportMatchMedia(width)
    const { wrapper } = mountSurface()

    expect(viewport.queries).toContain('(width > 1500px)')
    expect(wrapper.find(`[data-test="${surface}"]`).exists()).toBe(true)

    const other = surface === 'sop-panel' ? 'sop-modal' : 'sop-panel'
    expect(wrapper.find(`[data-test="${other}"]`).exists()).toBe(false)
  })

  it('shows the SOP display name in the modal title and header', () => {
    installViewportMatchMedia(1200)
    const { wrapper } = mountSurface({
      sop: makeSop('sop-1', 'Advanced Sequence of Play'),
    })

    const modal = wrapper.find('[data-test="sop-modal"]')
    expect(modal.exists()).toBe(true)
    expect(modal.text()).toContain('Advanced Sequence of Play')
    expect(modal.find('[data-test="sop-panel-title"]').text()).toBe('Advanced Sequence of Play')
    expect(modal.find('[data-test="sop-panel-pin"]').exists()).toBe(true)
    expect(modal.find('[data-test="sop-panel-close"]').exists()).toBe(true)
  })

  it('closes the docked panel from its control', async () => {
    installViewportMatchMedia(1600)
    const { wrapper, open } = mountSurface()

    await wrapper.find('[data-test="sop-panel-close"]').trigger('click')

    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(false)
  })

  it('closes the small-screen modal from its control', async () => {
    installViewportMatchMedia(1200)
    const { wrapper, open } = mountSurface()

    await wrapper.find('[data-test="sop-panel-close"]').trigger('click')

    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(false)
  })

  it('closes when the small-screen dialog reports update:open=false', async () => {
    installViewportMatchMedia(1200)
    const { wrapper, open } = mountSurface()

    wrapper.findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)
    await nextTick()

    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(false)
  })

  it('moves an open surface between surfaces when resizing across the threshold', async () => {
    const viewport = installViewportMatchMedia(1600)
    const { wrapper, open } = mountSurface()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)

    viewport.setWidth(1200)
    await nextTick()

    expect(open.value).toBe(true)
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)

    viewport.setWidth(1600)
    await nextTick()

    expect(open.value).toBe(true)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(false)
  })

  it('blocks global shortcuts only while the small-screen modal surface is open', async () => {
    const viewport = installViewportMatchMedia(1200)
    const { wrapper, open } = mountSurface()
    const shortcutStore = useShortcutStore()

    expect(shortcutStore.modalCount).toBe(1)

    viewport.setWidth(1600)
    await nextTick()

    expect(shortcutStore.modalCount).toBe(0)

    open.value = false
    await nextTick()

    expect(shortcutStore.modalCount).toBe(0)
    wrapper.unmount()
  })

  it('counts an initially open small-screen modal across remounts', async () => {
    installViewportMatchMedia(1200)
    const pinia = createPinia()
    setActivePinia(pinia)
    const shortcutStore = useShortcutStore()

    const first = mountSurface({ pinia })
    await nextTick()

    expect(shortcutStore.modalCount).toBe(1)

    first.wrapper.unmount()
    expect(shortcutStore.modalCount).toBe(0)

    const second = mountSurface({ pinia })
    await nextTick()

    expect(shortcutStore.modalCount).toBe(1)
    expect(second.wrapper.find('[data-test="sop-modal"]').exists()).toBe(true)

    second.wrapper.unmount()
    expect(shortcutStore.modalCount).toBe(0)
  })
})

describe('SopSurface — pinning and resizing', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('pins a small-screen modal into a docked panel and unpins back to full-screen', async () => {
    installViewportMatchMedia(1200)
    const { wrapper, open } = mountSurface()
    const appSettings = useAppSettingsStore()

    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(appSettings.sopPanelPinned).toBe(false)

    await wrapper.find('[data-test="sop-panel-pin"]').trigger('click')
    await nextTick()

    expect(appSettings.sopPanelPinned).toBe(true)
    expect(localStorage.getItem('settings.sopPanelPinned')).toBe('true')
    expect(open.value).toBe(true)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(false)

    await wrapper.find('[data-test="sop-panel-pin"]').trigger('click')
    await nextTick()

    expect(appSettings.sopPanelPinned).toBe(false)
    expect(open.value).toBe(true)
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
  })

  it('applies the remembered pin preference the next time the surface opens', async () => {
    installViewportMatchMedia(1200)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    const { wrapper, open } = mountSurface({ open: false })
    await nextTick()
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)

    open.value = true
    await nextTick()
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)

    open.value = false
    await nextTick()
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(false)

    open.value = true
    await nextTick()
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(false)
  })

  it('leaves a wide-screen panel docked without a pin and keeps the pin preference for later', async () => {
    const viewport = installViewportMatchMedia(1600)
    const { wrapper, open } = mountSurface()
    const appSettings = useAppSettingsStore()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)

    await wrapper.find('[data-test="sop-panel-pin"]').trigger('click')
    await nextTick()

    expect(appSettings.sopPanelPinned).toBe(true)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(open.value).toBe(true)

    viewport.setWidth(1200)
    await nextTick()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(false)
  })

  it('does not block global shortcuts for a pinned small-screen panel', async () => {
    installViewportMatchMedia(1200)
    const { wrapper, open } = mountSurface()
    const shortcutStore = useShortcutStore()
    useAppSettingsStore().sopPanelPinned = true

    await nextTick()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(shortcutStore.modalCount).toBe(0)

    await wrapper.find('[data-test="sop-panel-pin"]').trigger('click')
    await nextTick()

    expect(open.value).toBe(true)
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(true)
    expect(shortcutStore.modalCount).toBe(1)

    wrapper.unmount()
  })

  it('resizes the docked panel and remembers its width independently', async () => {
    installViewportMatchMedia(1600)
    localStorage.setItem('panel-left-width', '300')
    const { wrapper } = mountSurface()
    await nextTick()

    const panel = wrapper.find('[data-test="sop-panel"]')
    expect((panel.element as HTMLElement).style.width).toBe('500px')

    const handle = wrapper.find('[data-test="sop-panel-resize"]')
    expect(handle.classes()).toContain('touch-none')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 900 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 840 }))
    await nextTick()

    expect((panel.element as HTMLElement).style.width).toBe('560px')

    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 840 }))

    expect(localStorage.getItem('panel-right-width')).toBe('560')
    expect(localStorage.getItem('panel-left-width')).toBe('300')

    wrapper.unmount()

    const reopened = mountSurface()
    await nextTick()
    expect(
      (reopened.wrapper.find('[data-test="sop-panel"]').element as HTMLElement).style.width,
    ).toBe('560px')
  })

  it('clamps a remembered width on a narrow viewport and drags from the displayed width', async () => {
    installViewportMatchMedia(320)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    localStorage.setItem('panel-right-width', '500')
    const { wrapper } = mountSurface()
    await nextTick()

    const panel = wrapper.find('[data-test="sop-panel"]')
    expect((panel.element as HTMLElement).style.width).toBe('160px')

    const handle = wrapper.find('[data-test="sop-panel-resize"]')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 200 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 220 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 220 }))
    await nextTick()

    expect((panel.element as HTMLElement).style.width).toBe('140px')
    expect(localStorage.getItem('panel-right-width')).toBe('140')
  })

  it('caps the docked width at 800px even on a wide viewport', async () => {
    installViewportMatchMedia(1920)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    const { wrapper } = mountSurface()
    await nextTick()

    const panel = wrapper.find('[data-test="sop-panel"]')
    const handle = wrapper.find('[data-test="sop-panel-resize"]')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 900 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 100 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 100 }))
    await nextTick()

    expect((panel.element as HTMLElement).style.width).toBe('800px')
    expect(localStorage.getItem('panel-right-width')).toBe('800')
  })

  it('caps the docked width at half the viewport below 1600px', async () => {
    installViewportMatchMedia(1200)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    const { wrapper } = mountSurface()
    await nextTick()

    const panel = wrapper.find('[data-test="sop-panel"]')
    const handle = wrapper.find('[data-test="sop-panel-resize"]')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 900 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 100 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 100 }))
    await nextTick()

    expect((panel.element as HTMLElement).style.width).toBe('600px')
    expect(localStorage.getItem('panel-right-width')).toBe('600')
  })
})

describe('SopSurface — retained session state', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    installViewportMatchMedia(1600)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('retains search and expanded sections per SOP across close and reopen', async () => {
    const { wrapper, open } = mountSurface()

    await wrapper.find('[data-sop-section="phase:0"]').trigger('click')
    await search(wrapper, 'Rally')

    expect(wrapper.find('[data-sop-section="phase:0"]').attributes('aria-expanded')).toBe(
      'true',
    )

    open.value = false
    await nextTick()
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)

    open.value = true
    await nextTick()

    expect(
      (wrapper.find('[data-sop-search]').element as HTMLInputElement).value,
    ).toBe('Rally')
    expect(wrapper.find('[data-sop-section="phase:0"]').attributes('aria-expanded')).toBe(
      'true',
    )
  })

  it('retains the SOP scroll position per SOP across close and reopen', async () => {
    const { wrapper, open, sop } = mountSurface()

    const scroll = wrapper.find('[data-sop-scroll]')
    ;(scroll.element as HTMLElement).scrollTop = 180
    await scroll.trigger('scroll')

    open.value = false
    await nextTick()
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)

    open.value = true
    await nextTick()
    expect((wrapper.find('[data-sop-scroll]').element as HTMLElement).scrollTop).toBe(180)

    sop.value = makeSop('sop-2', 'Second Sequence of Play')
    await nextTick()
    expect((wrapper.find('[data-sop-scroll]').element as HTMLElement).scrollTop).toBe(0)

    sop.value = makeSop('sop-1', 'Portable Sequence of Play')
    await nextTick()
    expect((wrapper.find('[data-sop-scroll]').element as HTMLElement).scrollTop).toBe(180)
  })

  it('retains expanded topic groups per SOP across close and reopen', async () => {
    const groupedContent: SopDocument = {
      ...portableSop,
      topics: {
        groups: [
          {
            slug: 'terrain',
            label: 'Terrain',
            ref: 'B',
            topics: [{ slug: 'bridge', label: 'Bridge', ref: 'B.6' }],
          },
        ],
      },
    }
    const { wrapper, open } = mountSurface({ sop: makeSop('sop-1', 'Grouped SOP', groupedContent) })

    await wrapper.find('[data-sop-settings-trigger]').trigger('click')
    expect(wrapper.find('[data-sop-group-topics="terrain"]').exists()).toBe(false)
    await wrapper.find('[data-sop-group-expand="terrain"]').trigger('click')
    expect(wrapper.find('[data-sop-group-topics="terrain"]').exists()).toBe(true)

    open.value = false
    await nextTick()
    open.value = true
    await nextTick()

    await wrapper.find('[data-sop-settings-trigger]').trigger('click')
    expect(wrapper.find('[data-sop-group-topics="terrain"]').exists()).toBe(true)
  })

  it('scopes remembered state to its SOP and resets with a fresh store', async () => {
    const { wrapper, sop } = mountSurface()

    await wrapper.find('[data-sop-section="phase:0"]').trigger('click')
    await search(wrapper, 'Rally')

    sop.value = makeSop('sop-2', 'Second Sequence of Play')
    await nextTick()

    expect((wrapper.find('[data-sop-search]').element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('[data-sop-section="phase:0"]').attributes('aria-expanded')).toBe(
      'false',
    )

    sop.value = makeSop('sop-1', 'Portable Sequence of Play')
    await nextTick()

    expect(
      (wrapper.find('[data-sop-search]').element as HTMLInputElement).value,
    ).toBe('Rally')
    expect(wrapper.find('[data-sop-section="phase:0"]').attributes('aria-expanded')).toBe(
      'true',
    )

    const fresh = mountSurface({ pinia: createPinia(), sop: makeSop('sop-1') })
    await nextTick()
    expect((fresh.wrapper.find('[data-sop-search]').element as HTMLInputElement).value).toBe('')
    expect(
      fresh.wrapper.find('[data-sop-section="phase:0"]').attributes('aria-expanded'),
    ).toBe('false')
  })
})
