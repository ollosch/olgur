import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useGlobalShortcuts } from '@/composables/useGlobalShortcuts'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useShortcutStore } from '@/stores/shortcut'
import { useSystemStore } from '@/stores/system'
import { installViewportMatchMedia } from '@/__tests__/helpers/responsiveMedia'
import {
  makeGameDatum,
  makeModule,
  makeSystem,
} from '@/__tests__/helpers/fakeContentSource'

const registryState = vi.hoisted(() => ({
  intents: [] as Array<'units'>,
}))

vi.mock('@/composables/useSearchToolRegistry', () => ({
  useSearchToolRegistry: () => ({
    availableIntents: () => registryState.intents,
  }),
}))

const SINGLE_KEYS = ['b', 'c', 'f', 'h', 'i', 's', 't', 'u']

function press(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  })
  document.dispatchEvent(event)
  return event
}

function mountShortcuts() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const wrapper = mount(
    defineComponent({
      setup() {
        useGlobalShortcuts()
        return () => h('div')
      },
    }),
    {
      attachTo: document.body,
      global: { plugins: [pinia] },
    },
  )
  return {
    wrapper,
    pinia,
    shortcutStore: useShortcutStore(pinia),
    panelStore: useLeftPanelStore(pinia),
    contentStore: useContentStore(pinia),
    gameDataPanel: useGameDataPanelStore(pinia),
  }
}

function seedActiveSop(
  pinia: ReturnType<typeof createPinia>,
  contentStore: ReturnType<typeof useContentStore>,
): void {
  const systemStore = useSystemStore(pinia)
  systemStore.currentSystem = makeSystem('sys1')
  systemStore.modulesBySystem = {
    sys1: [makeModule({ id: 'core', isCore: true })],
  }
  contentStore.gameDataByModule = {
    core: [
      makeGameDatum('core-sop', {
        module_id: 'core',
        type: 'sop',
        slug: 'sop',
        name: 'Sequence of Play',
      }),
    ],
  }
}

function expectNoShortcutAction(
  stores: ReturnType<typeof mountShortcuts>,
): void {
  expect(stores.shortcutStore.overlayOpen).toBe(false)
  expect(stores.shortcutStore.searchScope).toBe('all')
  expect(stores.panelStore.activeTab).toBe('tree')
  expect(stores.panelStore.panelOpen).toBe(false)
  expect(stores.panelStore.treeActivatedTick).toBe(0)
  expect(stores.gameDataPanel.sopOpen).toBe(false)
}

describe('useGlobalShortcuts', () => {
  const mounted: Array<{ wrapper: { unmount(): void } }> = []

  beforeEach(() => {
    localStorage.clear()
    registryState.intents = []
    installViewportMatchMedia(600)
  })

  afterEach(() => {
    for (const entry of mounted.splice(0)) entry.wrapper.unmount()
    document.body.replaceChildren()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  function setUp() {
    const stores = mountShortcuts()
    mounted.push(stores)
    return stores
  }

  it('toggles Bookmarks, Tree, and History with b, c, and h', () => {
    const stores = setUp()

    press('b')
    expect(stores.panelStore.panelOpen).toBe(true)
    expect(stores.panelStore.activeTab).toBe('bookmarks')
    press('b')
    expect(stores.panelStore.panelOpen).toBe(false)
    expect(stores.panelStore.activeTab).toBe('bookmarks')

    press('c')
    expect(stores.panelStore.panelOpen).toBe(true)
    expect(stores.panelStore.activeTab).toBe('tree')
    expect(stores.panelStore.treeActivatedTick).toBe(1)
    press('c')
    expect(stores.panelStore.panelOpen).toBe(false)
    expect(stores.panelStore.treeActivatedTick).toBe(1)
    press('c')
    expect(stores.panelStore.panelOpen).toBe(true)
    expect(stores.panelStore.treeActivatedTick).toBe(2)

    press('h')
    expect(stores.panelStore.panelOpen).toBe(true)
    expect(stores.panelStore.activeTab).toBe('history')
    press('h')
    expect(stores.panelStore.panelOpen).toBe(false)

    press('b')
    press('c')
    expect(stores.panelStore.activeTab).toBe('tree')
    expect(stores.panelStore.panelOpen).toBe(true)
    expect(stores.panelStore.treeActivatedTick).toBe(3)
  })

  it('opens Super Search scopes with f, Ctrl/Cmd+K, i, t, and u and resets on close', () => {
    const stores = setUp()
    registryState.intents = ['units']

    press('f')
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('all')
    press('Escape')
    expect(stores.shortcutStore.overlayOpen).toBe(false)
    expect(stores.shortcutStore.searchScope).toBe('all')

    press('i')
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('index')
    press('Escape')
    expect(stores.shortcutStore.searchScope).toBe('all')

    press('t')
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('tables-tools')
    press('Escape')
    expect(stores.shortcutStore.searchScope).toBe('all')

    press('u')
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('units')
    press('Escape')
    expect(stores.shortcutStore.searchScope).toBe('all')

    const ctrlK = press('k', { ctrlKey: true })
    expect(ctrlK.defaultPrevented).toBe(true)
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('all')
    press('Escape')

    const metaK = press('k', { metaKey: true })
    expect(metaK.defaultPrevented).toBe(true)
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('all')
  })

  it('switches the open overlay scope with f, Ctrl/Cmd+K, i, t, and u while blocking panel and SOP keys', () => {
    const stores = setUp()
    registryState.intents = ['units']
    seedActiveSop(stores.pinia, stores.contentStore)

    press('i')
    expect(stores.shortcutStore.searchScope).toBe('index')

    press('t')
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('tables-tools')

    press('u')
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('units')

    press('f')
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('all')

    press('i')
    press('k', { ctrlKey: true })
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('all')

    press('i')
    press('b')
    press('c')
    press('h')
    press('s')
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('index')
    expect(stores.panelStore.panelOpen).toBe(false)
    expect(stores.panelStore.activeTab).toBe('tree')
    expect(stores.panelStore.treeActivatedTick).toBe(0)
    expect(stores.gameDataPanel.sopOpen).toBe(false)

    press('Escape')
    expect(stores.shortcutStore.overlayOpen).toBe(false)
    expect(stores.shortcutStore.searchScope).toBe('all')
  })

  it('no-ops u when no unit intent is available, even with the overlay open', () => {
    const stores = setUp()

    const closedEvent = press('u')
    expect(closedEvent.defaultPrevented).toBe(false)
    expect(stores.shortcutStore.overlayOpen).toBe(false)
    expect(stores.shortcutStore.searchScope).toBe('all')

    press('i')
    expect(stores.shortcutStore.searchScope).toBe('index')
    const openEvent = press('u')
    expect(openEvent.defaultPrevented).toBe(false)
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    expect(stores.shortcutStore.searchScope).toBe('index')
  })

  it('suppresses every shortcut in inputs and contenteditable elements', () => {
    const stores = setUp()
    registryState.intents = ['units']
    seedActiveSop(stores.pinia, stores.contentStore)

    const input = document.createElement('input')
    const textarea = document.createElement('textarea')
    const editable = document.createElement('div')
    editable.contentEditable = 'true'
    document.body.append(input, textarea, editable)

    for (const element of [input, textarea, editable]) {
      element.focus()
      for (const key of SINGLE_KEYS) {
        const event = press(key)
        expect(event.defaultPrevented).toBe(false)
      }
      const ctrlK = press('k', { ctrlKey: true })
      expect(ctrlK.defaultPrevented).toBe(false)
      expectNoShortcutAction(stores)
    }
  })

  it('suppresses single-key shortcuts when any modifier is held', () => {
    const stores = setUp()
    registryState.intents = ['units']
    seedActiveSop(stores.pinia, stores.contentStore)

    for (const modifier of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey'] as const) {
      for (const key of SINGLE_KEYS) {
        const event = press(key, { [modifier]: true })
        expect(event.defaultPrevented).toBe(false)
        expectNoShortcutAction(stores)
      }
    }
  })

  it('suppresses every shortcut while a modal is open', () => {
    const stores = setUp()
    registryState.intents = ['units']
    seedActiveSop(stores.pinia, stores.contentStore)
    stores.shortcutStore.openModal()

    for (const key of SINGLE_KEYS) {
      const event = press(key)
      expect(event.defaultPrevented).toBe(false)
      expectNoShortcutAction(stores)
    }
    const ctrlK = press('k', { ctrlKey: true })
    const metaK = press('k', { metaKey: true })
    expect(ctrlK.defaultPrevented).toBe(false)
    expect(metaK.defaultPrevented).toBe(false)
    expectNoShortcutAction(stores)
  })

  it('allows only s to close the SOP own full-screen modal', async () => {
    const stores = setUp()
    registryState.intents = ['units']
    seedActiveSop(stores.pinia, stores.contentStore)
    await nextTick()

    press('s')
    expect(stores.gameDataPanel.sopOpen).toBe(true)
    expect(stores.gameDataPanel.sopModalOpen).toBe(true)

    stores.shortcutStore.openModal()
    for (const key of ['b', 'c', 'f', 'h', 'i', 't', 'u']) {
      press(key)
      expect(stores.shortcutStore.overlayOpen).toBe(false)
      expect(stores.panelStore.panelOpen).toBe(false)
      expect(stores.panelStore.treeActivatedTick).toBe(0)
    }
    const ctrlK = press('k', { ctrlKey: true })
    expect(ctrlK.defaultPrevented).toBe(false)
    expect(stores.shortcutStore.overlayOpen).toBe(false)

    const closeEvent = press('s')
    expect(closeEvent.defaultPrevented).toBe(true)
    expect(stores.gameDataPanel.sopOpen).toBe(false)
  })

  it('ignores s when no SOP is active', () => {
    const stores = setUp()

    press('s')
    expect(stores.gameDataPanel.sopOpen).toBe(false)
  })

  it('closes an open overlay on Escape and ignores Escape when it is closed', () => {
    const stores = setUp()

    press('Escape')
    expect(stores.shortcutStore.overlayOpen).toBe(false)

    press('i')
    expect(stores.shortcutStore.overlayOpen).toBe(true)
    const escape = press('Escape')
    expect(escape.defaultPrevented).toBe(false)
    expect(stores.shortcutStore.overlayOpen).toBe(false)
    expect(stores.shortcutStore.searchScope).toBe('all')
  })
})
