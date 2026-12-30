import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useGlobalShortcuts } from '@/composables/useGlobalShortcuts'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useInteractionStore } from '@/stores/interaction'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useMembershipStore } from '@/stores/membership'
import { useShortcutStore } from '@/stores/shortcut'
import { useSystemStore } from '@/stores/system'
import { installViewportMatchMedia } from '@/__tests__/helpers/responsiveMedia'
import {
  makeGameDatum,
  makeMembership,
  makeModule,
  makeSystem,
} from '@/__tests__/helpers/fakeContentSource'
import { makeFormationDatum } from '@/__tests__/helpers/formationFixtures'
import type { QuickslotBindings } from '@/types/domain'

const registryState = vi.hoisted(() => ({
  intents: [] as Array<'units'>,
}))

vi.mock('@/composables/useSearchToolRegistry', () => ({
  useSearchToolRegistry: () => ({
    availableIntents: () => registryState.intents,
  }),
}))

const SINGLE_KEYS = ['b', 'c', 'f', 'h', 'i', 's', 't', 'u']
const DIGIT_KEYS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
const ALL_KEYS = [...SINGLE_KEYS, ...DIGIT_KEYS]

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
    membershipStore: useMembershipStore(pinia),
    systemStore: useSystemStore(pinia),
  }
}

function seedActiveResources(
  stores: ReturnType<typeof mountShortcuts>,
  options: {
    slug?: string
    tables?: boolean
    sop?: boolean
    tank?: boolean
    formation?: boolean
  } = {},
): void {
  const {
    slug = 'sys1',
    tables = true,
    sop = true,
    tank = false,
    formation = false,
  } = options
  stores.systemStore.currentSystem = makeSystem('sys1', { slug })
  stores.systemStore.modulesBySystem = {
    sys1: [makeModule({ id: 'core', isCore: true })],
  }
  const gameData = []
  if (tables) {
    gameData.push(
      makeGameDatum('table-ift', {
        module_id: 'core',
        type: 'table',
        slug: 'ift',
        name: 'Infantry Fire Table',
      }),
      makeGameDatum('table-ambush', {
        module_id: 'core',
        type: 'table',
        slug: 'ambush',
        name: 'Ambush',
      }),
    )
  }
  if (sop) {
    gameData.push(
      makeGameDatum('core-sop', {
        module_id: 'core',
        type: 'sop',
        slug: 'sop',
        name: 'Sequence of Play',
      }),
    )
  }
  if (tank) {
    gameData.push(
      makeGameDatum('vehicle-1', {
        module_id: 'core',
        type: 'vehicle',
        slug: 'tank-1',
        name: 'Tank',
      }),
    )
  }
  if (formation) {
    gameData.push(makeFormationDatum())
  }
  stores.contentStore.gameDataByModule = { core: gameData }
}

function seedQuickslots(
  stores: ReturnType<typeof mountShortcuts>,
  quickslots: QuickslotBindings,
): void {
  stores.membershipStore.setMembership(
    'sys1',
    makeMembership('sys1', { quickslots }),
  )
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
  expect(stores.gameDataPanel.tableOpen).toBe(false)
  expect(stores.gameDataPanel.selectedTableId).toBeNull()
  expect(stores.gameDataPanel.terrainChartOpen).toBe(false)
  expect(stores.gameDataPanel.formationManagerOpen).toBe(false)
  expect(stores.gameDataPanel.tankToolOpen).toBe(false)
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
    seedActiveResources(stores, { slug: 'asl', tank: true })
    seedQuickslots(stores, {
      '0': { type: 'tool', target: 'tables' },
      '1': { type: 'table', target: 'ift' },
    })

    const input = document.createElement('input')
    const textarea = document.createElement('textarea')
    const editable = document.createElement('div')
    editable.contentEditable = 'true'
    document.body.append(input, textarea, editable)

    for (const element of [input, textarea, editable]) {
      element.focus()
      for (const key of ALL_KEYS) {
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
    seedActiveResources(stores, { slug: 'asl', tank: true })
    seedQuickslots(stores, {
      '0': { type: 'tool', target: 'tables' },
      '1': { type: 'table', target: 'ift' },
      '2': { type: 'tool', target: 'tank' },
    })

    for (const modifier of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey'] as const) {
      for (const key of ALL_KEYS) {
        const event = press(key, { [modifier]: true })
        expect(event.defaultPrevented).toBe(false)
        expectNoShortcutAction(stores)
      }
    }
  })

  it('suppresses every shortcut while a modal is open', () => {
    const stores = setUp()
    registryState.intents = ['units']
    seedActiveResources(stores, { slug: 'asl', tank: true })
    seedQuickslots(stores, {
      '0': { type: 'tool', target: 'tables' },
      '1': { type: 'table', target: 'ift' },
    })
    stores.shortcutStore.openModal()

    for (const key of ALL_KEYS) {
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
    stores.contentStore.gameDataByModule.core?.push(
      makeGameDatum('table-ift', {
        module_id: 'core',
        type: 'table',
        slug: 'ift',
        name: 'Infantry Fire Table',
      }),
    )
    seedQuickslots(stores, { '0': { type: 'tool', target: 'tables' } })
    await nextTick()

    press('s')
    expect(stores.gameDataPanel.sopOpen).toBe(true)
    expect(stores.gameDataPanel.sopModalOpen).toBe(true)

    stores.shortcutStore.openModal()
    for (const key of ['b', 'c', 'f', 'h', 'i', 't', 'u', '0']) {
      const event = press(key)
      expect(event.defaultPrevented).toBe(false)
      expect(stores.shortcutStore.overlayOpen).toBe(false)
      expect(stores.panelStore.panelOpen).toBe(false)
      expect(stores.panelStore.treeActivatedTick).toBe(0)
      expect(stores.gameDataPanel.tableOpen).toBe(false)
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

  it('opens and toggles bound tool surfaces from number-row quickslots', () => {
    const stores = setUp()
    seedActiveResources(stores, { slug: 'asl', tank: true })
    seedQuickslots(stores, {
      '0': { type: 'tool', target: 'tables' },
      '1': { type: 'tool', target: 'sop' },
      '2': { type: 'tool', target: 'terrain-chart' },
      '3': { type: 'tool', target: 'tank' },
    })

    const tableEvent = press('0')
    expect(tableEvent.defaultPrevented).toBe(true)
    expect(stores.gameDataPanel.tableOpen).toBe(true)
    expect(stores.gameDataPanel.selectedTableId).toBe('table-ift')
    press('0')
    expect(stores.gameDataPanel.tableOpen).toBe(false)

    press('1')
    expect(stores.gameDataPanel.sopOpen).toBe(true)
    press('1')
    expect(stores.gameDataPanel.sopOpen).toBe(false)

    press('2')
    expect(stores.gameDataPanel.terrainChartOpen).toBe(true)
    press('2')
    expect(stores.gameDataPanel.terrainChartOpen).toBe(false)

    press('3')
    expect(stores.gameDataPanel.tankToolOpen).toBe(true)
    press('3')
    expect(stores.gameDataPanel.tankToolOpen).toBe(false)

    press('1')
    expect(stores.gameDataPanel.sopOpen).toBe(true)
    press('0')
    expect(stores.gameDataPanel.tableOpen).toBe(true)
    expect(stores.gameDataPanel.sopOpen).toBe(false)
  })

  it('opens and toggles the Formation Manager quickslot only when a roster is active', () => {
    const stores = setUp()
    seedActiveResources(stores, { slug: 'bcs', tables: false, sop: false })
    seedQuickslots(stores, { '6': { type: 'tool', target: 'formation-manager' } })

    const unavailable = press('6')
    expect(unavailable.defaultPrevented).toBe(false)
    expectNoShortcutAction(stores)

    seedActiveResources(stores, {
      slug: 'bcs',
      tables: false,
      sop: false,
      formation: true,
    })
    const opened = press('6')
    expect(opened.defaultPrevented).toBe(true)
    expect(stores.gameDataPanel.formationManagerOpen).toBe(true)

    const closed = press('6')
    expect(closed.defaultPrevented).toBe(true)
    expect(stores.gameDataPanel.formationManagerOpen).toBe(false)
  })

  it('opens and toggles a specific active Table by slug from a quickslot', () => {
    const stores = setUp()
    seedActiveResources(stores)
    seedQuickslots(stores, { '4': { type: 'table', target: 'ambush' } })

    const openEvent = press('4')
    expect(openEvent.defaultPrevented).toBe(true)
    expect(stores.gameDataPanel.tableOpen).toBe(true)
    expect(stores.gameDataPanel.selectedTableId).toBe('table-ambush')

    press('4')
    expect(stores.gameDataPanel.tableOpen).toBe(false)
    expect(stores.gameDataPanel.selectedTableId).toBe('table-ambush')

    stores.gameDataPanel.openTable('table-ift')
    press('4')
    expect(stores.gameDataPanel.tableOpen).toBe(true)
    expect(stores.gameDataPanel.selectedTableId).toBe('table-ambush')
  })

  it('resolves a Table quickslot slug through the active Module override', () => {
    const stores = setUp()
    stores.systemStore.currentSystem = makeSystem('sys1')
    stores.systemStore.modulesBySystem = {
      sys1: [
        makeModule({ id: 'core', isCore: true }),
        makeModule({ id: 'exp', isCore: false, sortOrder: 1 }),
      ],
    }
    stores.membershipStore.setMembership(
      'sys1',
      makeMembership('sys1', {
        selected_module_id: 'exp',
        quickslots: { '5': { type: 'table', target: 'ambush' } },
      }),
    )
    stores.contentStore.gameDataByModule = {
      core: [
        makeGameDatum('core-ambush', {
          module_id: 'core',
          type: 'table',
          slug: 'ambush',
          name: 'Core Ambush',
        }),
      ],
      exp: [
        makeGameDatum('exp-ambush', {
          module_id: 'exp',
          type: 'table',
          slug: 'ambush',
          name: 'Expansion Ambush',
        }),
      ],
    }

    press('5')
    expect(stores.gameDataPanel.tableOpen).toBe(true)
    expect(stores.gameDataPanel.selectedTableId).toBe('exp-ambush')
  })

  it('no-ops missing and unavailable quickslot bindings without opening feedback', () => {
    const stores = setUp()
    const interaction = useInteractionStore(stores.pinia)

    const unbound = press('7')
    expect(unbound.defaultPrevented).toBe(false)
    expectNoShortcutAction(stores)

    seedActiveResources(stores, { slug: 'bcs', tables: false, sop: false })
    seedQuickslots(stores, {
      '0': { type: 'tool', target: 'tables' },
      '1': { type: 'tool', target: 'sop' },
      '2': { type: 'tool', target: 'terrain-chart' },
      '3': { type: 'tool', target: 'tank' },
      '4': { type: 'tool', target: 'unknown' },
      '5': { type: 'table', target: 'missing' },
    })

    for (const digit of ['0', '1', '2', '3', '4', '5', '6']) {
      const event = press(digit)
      expect(event.defaultPrevented).toBe(false)
    }

    expectNoShortcutAction(stores)
    expect(interaction.popupState.visible).toBe(false)

    seedActiveResources(stores)
    seedQuickslots(stores, { '5': { type: 'table', target: 'missing' } })
    stores.gameDataPanel.openTable('table-ift')
    const missingTable = press('5')
    expect(missingTable.defaultPrevented).toBe(false)
    expect(stores.gameDataPanel.tableOpen).toBe(true)
    expect(stores.gameDataPanel.selectedTableId).toBe('table-ift')
  })

  it('uses the current System membership quickslots', () => {
    const stores = setUp()
    seedActiveResources(stores)
    stores.systemStore.modulesBySystem = {
      sys1: [makeModule({ id: 'core', isCore: true })],
      sys2: [makeModule({ id: 'core', isCore: true })],
    }
    stores.membershipStore.membershipsBySystem = {
      sys1: makeMembership('sys1', {
        quickslots: { '0': { type: 'table', target: 'ift' } },
      }),
      sys2: makeMembership('sys2', {
        quickslots: { '0': { type: 'table', target: 'ambush' } },
      }),
    }

    press('0')
    expect(stores.gameDataPanel.selectedTableId).toBe('table-ift')
    stores.gameDataPanel.closeTable()

    stores.systemStore.currentSystem = makeSystem('sys2')
    press('0')
    expect(stores.gameDataPanel.selectedTableId).toBe('table-ambush')
  })

  it('blocks quickslot digits while Super Search is open and executes them after close', () => {
    const stores = setUp()
    seedActiveResources(stores)
    seedQuickslots(stores, { '2': { type: 'tool', target: 'tables' } })

    press('f')
    const blocked = press('2')
    expect(blocked.defaultPrevented).toBe(false)
    expect(stores.gameDataPanel.tableOpen).toBe(false)
    expect(stores.shortcutStore.overlayOpen).toBe(true)

    press('Escape')
    const handled = press('2')
    expect(handled.defaultPrevented).toBe(true)
    expect(stores.gameDataPanel.tableOpen).toBe(true)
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
