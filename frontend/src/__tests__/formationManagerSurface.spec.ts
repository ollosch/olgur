import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h, inject, nextTick, provide, ref, type Component } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

vi.mock('vue-sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { ...actual, request: contentSource.request }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

import AddFormationDialog from '@/tools/formation-manager/components/AddFormationDialog.vue'
import FormationManagerSurface from '@/tools/formation-manager/components/FormationManagerSurface.vue'
import SystemView from '@/views/SystemView.vue'
import { FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY } from '@/tools/formation-manager/lib/formationDisplayPreferences'
import {
  addFormationToState,
  assignArtilleryPointToFormation,
  assignIndependentUnitToFormation,
  createEmptyFormationState,
  createFormationFolder,
  setFormationDone,
  setFormationFatigue,
  setFormationFolder,
  setFormationMsrBlockedLevel,
  setFormationPreparedDefense,
  setFormationSupportUnitIds,
  setFormationUnitStatus,
  setFormationUnitSteps,
  setIndependentUnitStatus,
  setIndependentUnitSteps,
  setSideUnassignedArtilleryPoints,
} from '@/tools/formation-manager/lib/formationState'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useAuthStore } from '@/stores/auth'
import { useContentStore } from '@/stores/content'
import { useFormationManagerStore } from '@/tools/formation-manager/store/formationManager'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useMembershipStore } from '@/stores/membership'
import { useShortcutStore } from '@/stores/shortcut'
import { useOnline } from '@/composables/useOnline'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'
import {
  contentSource,
  makeGameDatum,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import {
  makeFormationDatum,
  makeFormationRoster,
  makeFormationRosterWithSupportRules,
} from './helpers/formationFixtures'
import type { FormationRoster } from '@/tools/formation-manager/types'
import type { GameDatum } from '@/types/domain'

function mountSurface(options: {
  pinia?: Pinia
  open?: boolean
  roster?: FormationRoster
  moduleId?: string
  systemId?: string
  stubs?: Record<string, Component>
} = {}) {
  const pinia = options.pinia ?? createPinia()
  setActivePinia(pinia)
  const open = ref(options.open ?? true)
  const roster = ref(options.roster ?? makeFormationRoster())
  const moduleId = ref(options.moduleId ?? 'core')
  const systemId = ref(options.systemId ?? 'sys1')

  const wrapper = mount(
    defineComponent({
      components: { FormationManagerSurface },
      setup: () => ({ open, roster, moduleId, systemId }),
      template:
        '<FormationManagerSurface :roster="roster" :module-id="moduleId" :system-id="systemId" :open="open" @close="open = false" />',
    }),
    {
      global: {
        plugins: [pinia],
        stubs: { ...dialogStubs(), ...options.stubs },
      },
    },
  )
  return { wrapper, open, roster, moduleId, systemId, pinia }
}

const DialogWithCloseStub = defineComponent({
  // Match the shared Dialog component name so surface stubs replace it.
  // eslint-disable-next-line vue/multi-word-component-names
  name: 'Dialog',
  props: { open: { type: Boolean, default: false } },
  emits: ['update:open'],
  setup(_, { emit, slots }) {
    provide('test-dialog-close', () => emit('update:open', false))
    return () => h('div', slots.default?.())
  },
})

const DialogContentWithCloseStub = defineComponent({
  name: 'DialogContent',
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const close = inject<() => void>('test-dialog-close', () => {})
    return () =>
      h('div', attrs, [
        slots.default?.(),
        h(
          'button',
          { type: 'button', 'data-test': 'dialog-close-button', onClick: close },
          'Close',
        ),
      ])
  },
})

describe('FormationManagerSurface — split panels and in-memory roster', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders roster-provided side names in split panels with keyboard-free controls only', () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()

    const panel = wrapper.find('[data-test="formation-manager-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.find('[data-test="formation-manager-panel-title"]').text()).toBe('Arracourt')
    expect(panel.find('[data-test="formation-manager-board"]').exists()).toBe(true)

    const allies = panel.find('[data-test="formation-side-panel"][data-side-id="allies"]')
    const germans = panel.find('[data-test="formation-side-panel"][data-side-id="germans"]')
    expect(allies.exists()).toBe(true)
    expect(germans.exists()).toBe(true)
    expect(allies.text()).toContain('Allies')
    expect(germans.text()).toContain('Germans')
    expect(panel.findAll('input, select, textarea')).toHaveLength(0)
  })

  it('merges the roster title, status controls, and pin/close into one toolbar', () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()
    const header = wrapper.find('[data-test="formation-manager-panel-header"]')

    expect(header.exists()).toBe(true)
    expect(header.find('[data-test="formation-manager-panel-title"]').text()).toBe('Arracourt')
    expect(header.find('[data-test="formation-manager-status-bar"]').exists()).toBe(true)
    for (const hook of [
      'formation-manager-save-status',
      'formation-display-settings-trigger',
      'formation-manager-clear-done',
      'formation-manager-save-button',
      'formation-manager-panel-pin',
      'formation-manager-panel-close',
    ]) {
      expect(header.find(`[data-test="${hook}"]`).exists()).toBe(true)
    }
    expect(header.classes()).toContain('flex-wrap')
    expect(header.find('[data-test="formation-manager-panel-title"]').classes()).toContain(
      'truncate',
    )
    expect(header.find('[data-test="formation-manager-panel-controls"]').classes()).toContain(
      'shrink-0',
    )
    expect(wrapper.findAll('[data-test="formation-manager-panel-header"]')).toHaveLength(1)
  })

  it('keeps the roster title accessible and pin/close reachable at a narrow docked width', () => {
    installViewportMatchMedia(280)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    const { wrapper } = mountSurface()
    const header = wrapper.find('[data-test="formation-manager-panel-header"]')

    expect(header.exists()).toBe(true)
    expect(header.find('[data-test="formation-manager-panel-title"]').text()).toBe(
      'Arracourt',
    )
    expect(header.find('[data-test="formation-manager-panel-controls"]').classes()).toContain(
      'shrink-0',
    )
    for (const control of ['formation-manager-panel-pin', 'formation-manager-panel-close']) {
      expect(header.find(`[data-test="${control}"]`).classes()).toEqual(
        expect.arrayContaining(['h-6', 'w-6']),
      )
    }
  })

  it('adds a roster formation with its intrinsic units seeded at roster steps and removes it', async () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()
    const store = useFormationManagerStore()

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')

    const options = wrapper.findAll('[data-test="add-formation-option"]')
    expect(options.map((option) => option.attributes('data-formation-id'))).toEqual([
      '35-inf-div',
      'cca-4-arm-bde',
    ])
    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')

    const alliesPanel = wrapper.find('[data-test="formation-side-panel"][data-side-id="allies"]')
    const tile = alliesPanel.find(
      '[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]',
    )
    expect(tile.exists()).toBe(true)
    expect(tile.text()).toContain('CCA/4 Arm Bde')
    expect(tile.find('[data-test="formation-tile-counts"]').text()).toBe(
      'AV 3/3 · Non-AV 4/4',
    )
    expect(store.documentFor('core')?.sides[0]?.formations[0]?.units).toEqual([
      { unitId: '10-arm-inf-bn', status: 'in_play', steps: 4 },
      { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
    ])

    await tile.find('[data-test="formation-tile-select"]').trigger('click')
    await nextTick()

    const germansPane = wrapper.find('[data-test="formation-side-pane"][data-side-id="germans"]')
    const detail = germansPane.find('[data-test="formation-detail"]')
    expect(detail.exists()).toBe(true)
    expect(detail.text()).toContain('CCA/4 Arm Bde')
    expect(detail.text()).toContain('10 Arm Inf Bn')
    expect(detail.text()).toContain('37 Arm Bn')
    expect(detail.text()).toContain('4')
    expect(detail.text()).toContain('3')

    await detail.find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    await nextTick()
    await detail.find('[data-test="remove-formation"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-detail"]').exists()).toBe(false)
    expect(store.documentFor('core')?.sides[0]?.formations).toEqual([])
  })

  it('sorts in-play tiles and the add picker naturally within each side without reordering the roster', async () => {
    installViewportMatchMedia(1600)
    const roster = makeFormationRoster()
    roster.sides[0]!.formations[0]!.name = '10 Arm Bde'
    roster.sides[0]!.formations[1]!.name = '2 Inf Div'
    const { wrapper } = mountSurface({ roster })

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')

    expect(
      wrapper
        .findAll('[data-test="add-formation-option"]')
        .map((option) => option.attributes('data-formation-id')),
    ).toEqual(['35-inf-div', 'cca-4-arm-bde'])
    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')
    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="35-inf-div"]')
      .trigger('click')
    await nextTick()

    expect(
      wrapper
        .findAll('[data-test="formation-tile"]')
        .map((tile) => tile.attributes('data-formation-id')),
    ).toEqual(['35-inf-div', 'cca-4-arm-bde'])
    expect(roster.sides[0]!.formations.map((formation) => formation.name)).toEqual([
      '10 Arm Bde',
      '2 Inf Div',
    ])
  })

  it('shows the formation colour on tiles, the detail header, and the add picker with accessible labels', async () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')
    const optionColour = wrapper.find(
      '[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"] [data-test="add-formation-colour"]',
    )
    expect(optionColour.exists()).toBe(true)
    expect(optionColour.attributes('data-colour')).toBe('#234dab')
    expect(optionColour.attributes('aria-label')).toContain('Formation colour')
    expect(optionColour.attributes('title')).toContain('Formation colour')

    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    const tileColour = wrapper.find(
      '[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-colour"]',
    )
    expect(tileColour.exists()).toBe(true)
    expect(tileColour.attributes('data-colour')).toBe('#234dab')
    expect(tileColour.attributes('aria-label')).toContain('Formation colour')
    expect(tileColour.attributes('title')).toContain('Formation colour')

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    const detailColour = wrapper.find(
      '[data-test="formation-detail"] [data-test="formation-detail-colour"]',
    )
    expect(detailColour.exists()).toBe(true)
    expect(detailColour.attributes('data-colour')).toBe('#234dab')
    expect(detailColour.attributes('aria-label')).toContain('Formation colour')
    expect(detailColour.attributes('title')).toContain('Formation colour')
  })

  it('excludes already in-play formations from the add picker', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useFormationManagerStore()
    store.addFormation('core', makeFormationRoster(), 'cca-4-arm-bde')
    const { wrapper } = mountSurface({ pinia })

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')

    expect(
      wrapper
        .findAll('[data-test="add-formation-option"]')
        .map((option) => option.attributes('data-formation-id')),
    ).toEqual(['35-inf-div'])
  })

  it('adds multiple formations in one dialog opening with live count, list, empty state, and no auto-selection', async () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()
    const store = useFormationManagerStore()
    const alliesPanel = () =>
      wrapper.find('[data-test="formation-side-panel"][data-side-id="allies"]')
    const addButton = () => alliesPanel().find('[data-test="add-formation-button"]')
    const optionIds = () =>
      wrapper
        .findAll('[data-test="add-formation-option"]')
        .map((option) => option.attributes('data-formation-id'))

    expect(addButton().text()).toContain('2')
    await addButton().trigger('click')
    expect(wrapper.find('[data-test="add-formation-dialog"]').exists()).toBe(true)
    expect(optionIds()).toEqual(['35-inf-div', 'cca-4-arm-bde'])

    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="add-formation-dialog"]').exists()).toBe(true)
    expect(optionIds()).toEqual(['35-inf-div'])
    expect(
      wrapper
        .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
        .exists(),
    ).toBe(false)
    expect(addButton().text()).toContain('1')
    expect(
      alliesPanel()
        .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
        .exists(),
    ).toBe(true)
    expect(store.selectedFormationIdFor('core')).toBeNull()
    expect(wrapper.find('[data-test="formation-detail"]').exists()).toBe(false)

    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="35-inf-div"]')
      .trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="add-formation-dialog"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="add-formation-list"]').exists()).toBe(false)
    expect(optionIds()).toEqual([])
    const empty = wrapper.find('[data-test="add-formation-empty"]')
    expect(empty.exists()).toBe(true)
    expect(empty.text()).toBe('All Allies formations are already in play.')
    expect(addButton().text()).toContain('0')
    expect(addButton().attributes('disabled')).toBeDefined()
    expect(
      alliesPanel()
        .find('[data-test="formation-tile"][data-formation-id="35-inf-div"]')
        .exists(),
    ).toBe(true)
    expect(store.selectedFormationIdFor('core')).toBeNull()
    expect(wrapper.find('[data-test="formation-detail"]').exists()).toBe(false)
  })

  it('does not change the current selection when adding another formation', async () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()
    const store = useFormationManagerStore()

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')
    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    await nextTick()
    wrapper.findComponent(AddFormationDialog).findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)
    await nextTick()

    await wrapper
      .find(
        '[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]',
      )
      .trigger('click')
    await nextTick()
    expect(store.selectedFormationIdFor('core')).toBe('cca-4-arm-bde')

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')
    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="35-inf-div"]')
      .trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="add-formation-dialog"]').exists()).toBe(true)
    expect(store.selectedFormationIdFor('core')).toBe('cca-4-arm-bde')
    const detail = wrapper.find('[data-test="formation-detail"]')
    expect(detail.exists()).toBe(true)
    expect(detail.text()).toContain('CCA/4 Arm Bde')
    expect(detail.text()).not.toContain('35 Inf Div')
  })

  async function mountDialogThenAddAlly(
    stubs?: Record<string, Component>,
  ): Promise<{ wrapper: ReturnType<typeof mountSurface>['wrapper']; store: ReturnType<typeof useFormationManagerStore> }> {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface({ stubs })
    const store = useFormationManagerStore()

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')
    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="add-formation-dialog"]').exists()).toBe(true)
    expect(
      wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]').exists(),
    ).toBe(true)
    expect(store.selectedFormationIdFor('core')).toBeNull()
    return { wrapper, store }
  }

  it('dismisses the add dialog with its close button while keeping added formations', async () => {
    const { wrapper } = await mountDialogThenAddAlly({
      Dialog: DialogWithCloseStub,
      DialogContent: DialogContentWithCloseStub,
    })

    await wrapper.find('[data-test="dialog-close-button"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="add-formation-dialog"]').exists()).toBe(false)
    expect(
      wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]').exists(),
    ).toBe(true)
    expect(
      wrapper.find('[data-test="add-formation-button"][data-side-id="allies"]').text(),
    ).toContain('1')
  })

  it('dismisses the add dialog on Escape while keeping added formations', async () => {
    const { wrapper } = await mountDialogThenAddAlly()

    wrapper.findComponent(AddFormationDialog).findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)
    await nextTick()

    expect(wrapper.find('[data-test="add-formation-dialog"]').exists()).toBe(false)
    expect(
      wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]').exists(),
    ).toBe(true)
  })

  it('dismisses the add dialog on backdrop click while keeping added formations', async () => {
    const { wrapper } = await mountDialogThenAddAlly()

    wrapper.findComponent(AddFormationDialog).findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)
    await nextTick()

    expect(wrapper.find('[data-test="add-formation-dialog"]').exists()).toBe(false)
    expect(
      wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]').exists(),
    ).toBe(true)
  })
})

describe('FormationManagerSurface — shared responsive tool surface', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('docks above 1500px, uses the full-screen modal at narrow widths, and persists pin state', async () => {
    const viewport = installViewportMatchMedia(1200)
    const { wrapper, open } = mountSurface()
    const settings = useAppSettingsStore()

    expect(wrapper.find('[data-test="formation-manager-modal"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-manager-panel"]').exists()).toBe(false)

    await wrapper.find('[data-test="formation-manager-panel-pin"]').trigger('click')
    await nextTick()

    expect(settings.sopPanelPinned).toBe(true)
    expect(wrapper.find('[data-test="formation-manager-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-manager-modal"]').exists()).toBe(false)
    expect(open.value).toBe(true)

    viewport.setWidth(1600)
    await nextTick()

    expect(wrapper.find('[data-test="formation-manager-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-manager-panel-resize"]').classes()).toContain(
      'touch-none',
    )

    await wrapper.find('[data-test="formation-manager-panel-close"]').trigger('click')
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="formation-manager-panel"]').exists()).toBe(false)
  })

  it('resizes the docked panel through the shared resize handle', async () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()
    await nextTick()

    const panel = wrapper.find('[data-test="formation-manager-panel"]')
    const handle = wrapper.find('[data-test="formation-manager-panel-resize"]')

    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 900 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 840 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 840 }))
    await nextTick()

    expect((panel.element as HTMLElement).style.width).toBe('560px')
    expect(localStorage.getItem('panel-right-width')).toBe('560')
    wrapper.unmount()
  })
})

describe('SystemView Formation Manager workspace integration', () => {
  beforeEach(() => {
    localStorage.clear()
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function seedWorkspace(withFormation = true): void {
    const permissions = {
      'content.view_draft': true,
      'content.view_released': false,
    }
    const gameData: GameDatum[] = [
      makeGameDatum('sop-1', {
        module_id: 'core',
        type: 'sop',
        slug: 'asop',
        name: 'Portable Sequence of Play',
        content: { title: 'Portable Sequence of Play', phases: [] },
      }),
      makeGameDatum('table-ambush', {
        module_id: 'core',
        type: 'table',
        slug: 'ambush',
        name: 'A11.4 Ambush',
        content: { title: 'A11.4 Ambush', notes: [], blocks: [] },
      }),
    ]
    if (withFormation) gameData.push(makeFormationDatum())
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [{ id: 'core', isCore: true, sortOrder: 0, permissions }],
    })
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [makeRule('core-1', { module_id: 'core', number: '1.1', title: 'Rule 1.1', content: '' })],
      gameData,
    })
  }

  async function mountWorkspace() {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    useMembershipStore().setMembership('sys1', makeMembership('sys1', {}))

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/systems/:systemId',
          name: 'system',
          component: SystemView,
          children: [
            {
              path: 'rule/:ruleId',
              name: 'system-rule',
              component: { template: '<div />' },
            },
          ],
        },
      ],
    })
    await router.push('/systems/sys1')
    await router.isReady()

    const wrapper = mount(
      defineComponent({ template: '<router-view />' }),
      {
        global: {
          plugins: [pinia, router],
          stubs: {
            ...dialogStubs(),
            LeftPanelContent: true,
            VersionStatusBadge: true,
          },
        },
      },
    )
    await flushPromises()
    return wrapper
  }

  it('shows the toolbar entry only when a roster exists and swaps one shared tool surface at a time', async () => {
    seedWorkspace()
    const wrapper = await mountWorkspace()
    const panel = useGameDataPanelStore()
    const formationStore = useFormationManagerStore()

    const formationButton = wrapper.find('[data-test="formation-manager-toolbar-button"]')
    expect(formationButton.exists()).toBe(true)
    expect(useContentStore().activeFormationRoster?.roster.id).toBe('arracourt')

    await formationButton.trigger('click')
    await flushPromises()
    expect(panel.formationManagerOpen).toBe(true)
    expect(wrapper.find('[data-test="formation-manager-panel"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)

    // The panel is scoped to the roster's module and starts empty in memory.
    expect(formationStore.documentFor('core')?.sides).toHaveLength(2)
    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')
    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    expect(
      wrapper
        .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
        .exists(),
    ).toBe(true)

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-manager-panel"]').exists()).toBe(false)
    expect(panel.formationManagerOpen).toBe(false)
    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)

    await wrapper.find('[data-test="formation-manager-toolbar-button"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="formation-manager-panel"]').exists()).toBe(true)
    // Closing/reopening within the session preserves working state.
    expect(
      wrapper
        .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
        .exists(),
    ).toBe(true)

    await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(true)
    expect(panel.selectedTableId).toBe('table-ambush')
    expect(wrapper.find('[data-test="formation-manager-panel"]').exists()).toBe(false)
    expect(panel.formationManagerOpen).toBe(false)
    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)

    wrapper.unmount()
    expect(formationStore.documentFor('core')).toBeNull()
  })

  it('hides the toolbar entry and does not open a formation surface without a roster', async () => {
    seedWorkspace(false)
    const wrapper = await mountWorkspace()

    expect(wrapper.find('[data-test="formation-manager-toolbar-button"]').exists()).toBe(false)
    expect(useContentStore().activeFormationRoster).toBeNull()
    wrapper.unmount()
  })
})

describe('FormationManagerSurface — save/load status, errors, and warnings', () => {
  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  function stateResource(content: unknown) {
    return {
      id: 'state1',
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows unsaved state, saves the current document, and marks it saved', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    const { wrapper } = mountSurface({ pinia })
    await flushPromises()

    const saveButton = wrapper.find('[data-test="formation-manager-save-button"]')
    expect(saveButton.exists()).toBe(true)
    expect(saveButton.attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain(
      'Unsaved',
    )

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')
    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    expect(useFormationManagerStore().statusFor('core')).toBe('unsaved')
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain(
      'Unsaved',
    )

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(useFormationManagerStore().documentFor('core')) },
    })
    await wrapper.find('[data-test="formation-manager-save-button"]').trigger('click')
    await flushPromises()

    expect(contentSource.writes('put')).toContainEqual(
      expect.objectContaining({
        url: stateUrl(),
        body: expect.objectContaining({
          content: expect.objectContaining({ version: 3 }),
        }),
      }),
    )
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    expect(useFormationManagerStore().statusFor('core')).toBe('saved')
  })

  it('shows saved status when loaded state exists', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    const roster = makeFormationRoster()
    const saved = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })

    const { wrapper } = mountSurface({ pinia })
    await flushPromises()

    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
  })

  it('disables Save with an explanation when offline', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    useOnline().online.value = false
    const { wrapper } = mountSurface({ pinia })
    await flushPromises()

    const saveButton = wrapper.find('[data-test="formation-manager-save-button"]')
    expect(saveButton.attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-test="formation-manager-save-disabled-reason"]').text()).toContain(
      'Offline',
    )
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).not.toContain(
      'Saved',
    )
    expect(contentSource.getReads(stateUrl())).toBe(0)
  })

  it('disables Save with an explanation when signed out', async () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()
    await flushPromises()

    const saveButton = wrapper.find('[data-test="formation-manager-save-button"]')
    expect(saveButton.attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-test="formation-manager-save-disabled-reason"]').text()).toContain(
      'Signed out',
    )
  })

  it('shows a load failure error and keeps the workspace usable', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), { type: 'network' })
    const { wrapper } = mountSurface({ pinia })
    await flushPromises()

    const error = wrapper.find('[data-test="formation-manager-error"]')
    expect(error.exists()).toBe(true)
    expect(error.attributes('role')).toBe('alert')
    expect(error.text()).toContain('Could not load saved formation state')
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain('Error')
    expect(wrapper.find('[data-test="formation-manager-save-button"]').attributes('disabled')).toBeUndefined()

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')
    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    expect(
      wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]').exists(),
    ).toBe(true)
  })

  it('shows a skipped-entry warning until dismissed across close and reopen', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: {
        data: stateResource({
          version: 3,
          roster: makeFormationRoster(),
          sides: [{ id: 'ghost-side', unassignedArtilleryPoints: 0, formations: [], independents: [] }],
        }),
      },
    })
    const { wrapper, open } = mountSurface({ pinia })
    await flushPromises()

    const warning = wrapper.find('[data-test="formation-manager-warning"]')
    expect(warning.exists()).toBe(true)
    expect(warning.text()).toContain('ghost-side')

    open.value = false
    await nextTick()
    open.value = true
    await flushPromises()
    expect(wrapper.find('[data-test="formation-manager-warning"]').exists()).toBe(true)
    expect(contentSource.getReads(stateUrl())).toBe(1)

    await wrapper.find('[data-test="formation-manager-dismiss-warning"]').trigger('click')
    expect(wrapper.find('[data-test="formation-manager-warning"]').exists()).toBe(false)
  })
})

describe('FormationManagerSurface — markers, detail, and Clear Done', () => {
  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  function stateResource(content: unknown) {
    return {
      id: 'state1',
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function formationOf(formationId: string) {
    return useFormationManagerStore()
      .documentFor('core')
      ?.sides.flatMap((side) => side.formations)
      .find((formation) => formation.formationId === formationId)
  }

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows visible tile markers for Fatigue, Prepared Defense, artillery, blocked MSR, Done, and Support underline', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    const roster = makeFormationRoster()
    let saved = addFormationToState(
      createEmptyFormationState(roster),
      roster,
      'cca-4-arm-bde',
    )
    saved = addFormationToState(saved, roster, '11-pz-div')
    saved = setFormationFatigue(saved, '11-pz-div', 4)
    saved = setFormationPreparedDefense(saved, '11-pz-div', true)
    saved = setFormationMsrBlockedLevel(saved, '11-pz-div', 1)
    saved = setFormationDone(saved, '11-pz-div', true)
    saved = setSideUnassignedArtilleryPoints(saved, 'germans', 3)
    for (let index = 0; index < 3; index++) {
      saved = assignArtilleryPointToFormation(saved, '11-pz-div')
    }
    saved.sides[1]!.formations[0]!.supportUnitIds = ['i-15-pz-bn']
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })

    const { wrapper } = mountSurface({ pinia })
    await flushPromises()

    const alliesTile = wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    expect(alliesTile.find('[data-test="formation-tile-fatigue"]').text()).toBe('Fat-0')
    expect(alliesTile.find('[data-test="formation-tile-prepared-defense"]').exists()).toBe(false)
    const alliesArtillery = alliesTile.find('[data-test="formation-tile-artillery"]')
    expect(
      alliesArtillery
        .find('[data-test="formation-tile-artillery-total"]')
        .text(),
    ).toBe('2')
    expect(alliesArtillery.attributes('title')).toBe('Artillery 2 usable')
    expect(alliesArtillery.attributes('aria-label')).toBe('Artillery 2 usable')
    expect(
      alliesTile.find('[data-test="formation-tile-artillery-split"]').exists(),
    ).toBe(false)
    expect(alliesTile.find('[data-test="formation-tile-msr"]').exists()).toBe(false)
    expect(alliesTile.find('[data-test="formation-tile-done"]').exists()).toBe(false)
    expect(alliesTile.find('[data-test="formation-tile-name-underline"]').exists()).toBe(false)
    expect(alliesTile.find('[data-test="formation-tile-support-types"]').exists()).toBe(false)
    expect(alliesTile.classes()).not.toContain('brightness-50')

    const germanTile = wrapper.find('[data-test="formation-tile"][data-formation-id="11-pz-div"]')
    expect(germanTile.attributes('data-done')).toBe('true')
    expect(germanTile.find('[data-test="formation-tile-fatigue"]').text()).toBe('Fat-4')
    expect(germanTile.find('[data-test="formation-tile-prepared-defense"]').text()).toContain('PD')
    const germanArtillery = germanTile.find('[data-test="formation-tile-artillery"]')
    expect(
      germanArtillery
        .find('[data-test="formation-tile-artillery-total"]')
        .text(),
    ).toBe('5')
    expect(germanArtillery.attributes('title')).toBe('Artillery 5 usable')
    expect(germanArtillery.attributes('aria-label')).toBe('Artillery 5 usable')
    expect(germanArtillery.attributes('title')).not.toContain('Intrinsic')
    expect(germanArtillery.attributes('aria-label')).not.toContain('assigned')
    expect(
      germanTile.find('[data-test="formation-tile-artillery-split"]').exists(),
    ).toBe(false)
    const msr = germanTile.find('[data-test="formation-tile-msr"]')
    expect(msr.text()).toBe('MSR1')
    expect(msr.attributes('data-msr-level')).toBe('1')
    expect(msr.attributes('aria-label')).toBe('MSR: Blocked Level 1')
    expect(msr.attributes('title')).toBe('MSR: Blocked Level 1')
    expect(msr.classes()).toContain('text-amber-400')
    const germanDone = germanTile.find('[data-test="formation-tile-done"]')
    expect(germanDone.exists()).toBe(true)
    expect(germanDone.attributes('aria-label')).toBe('Done')
    expect(germanTile.find('[data-test="formation-tile-status"] [data-test="formation-tile-done"]').exists()).toBe(
      false,
    )
    expect(germanTile.find('[data-test="formation-tile-support-types"]').exists()).toBe(false)
    expect(germanTile.text()).not.toContain('Support:')
    const supportUnderline = germanTile.find('[data-test="formation-tile-name-underline"]')
    expect(supportUnderline.exists()).toBe(true)
    expect(supportUnderline.attributes('data-support-type')).toBe('limited')
    expect(supportUnderline.classes()).toContain('bg-white')
    expect(germanTile.find('[data-test="formation-tile-support"]').exists()).toBe(false)
    expect(germanTile.find('[data-test="formation-tile-folder"]').exists()).toBe(false)
    expect(germanTile.classes()).toContain('brightness-50')
    expect(germanTile.classes()).toContain('border-transparent')
  })

  it('shows detail in the opposite panel, edits each marker keyboard-free, and closes back to the side list', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    const { wrapper } = mountSurface({ pinia })
    await flushPromises()

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')
    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()

    const alliesPane = wrapper.find('[data-test="formation-side-pane"][data-side-id="allies"]')
    const germansPane = wrapper.find('[data-test="formation-side-pane"][data-side-id="germans"]')
    expect(alliesPane.find('[data-test="formation-side-panel"]').exists()).toBe(true)
    expect(germansPane.find('[data-test="formation-detail"]').exists()).toBe(true)
    expect(germansPane.find('[data-test="formation-unit-row"]').exists()).toBe(true)
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)

    const detail = () => germansPane.find('[data-test="formation-detail"]')
    const markers = () => detail().find('[data-test="formation-markers"]')
    expect(markers().find('[data-test="formation-fatigue-value"]').exists()).toBe(true)
    expect(markers().find('[data-test="formation-prepared-defense"]').exists()).toBe(true)
    expect(markers().find('[data-test="formation-msr-cycle"]').exists()).toBe(true)
    expect(markers().find('[data-test="formation-done-toggle"]').exists()).toBe(true)
    expect(markers().find('[data-test="formation-artillery-compact"]').exists()).toBe(true)
    expect(markers().find('[data-test="formation-artillery-control"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-artillery-control"]').exists()).toBe(false)
    expect(markers().text()).not.toContain('Fatigue')

    await detail().find('[data-test="formation-fatigue-increase"]').trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.fatigue).toBe(1)
    expect(detail().find('[data-test="formation-fatigue-value"]').text()).toContain('Fat-1')
    expect(
      detail().find('[data-test="formation-fatigue-value"]').attributes('aria-label'),
    ).toContain('Fatigue')

    await detail().find('[data-test="formation-fatigue-decrease"]').trigger('click')
    await detail().find('[data-test="formation-fatigue-decrease"]').trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.fatigue).toBe('fresh')
    expect(detail().find('[data-test="formation-fatigue-decrease"]').attributes('disabled')).toBeDefined()

    await detail().find('[data-test="formation-fatigue-value"]').trigger('click')
    await nextTick()
    const fatiguePicker = wrapper.find('[data-test="value-picker-dialog"]')
    expect(fatiguePicker.exists()).toBe(true)
    await fatiguePicker
      .find('[data-test="value-picker-option"][data-value="3"]')
      .trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.fatigue).toBe(3)
    expect(wrapper.find('[data-test="value-picker-dialog"]').exists()).toBe(false)

    const preparedDefense = detail().find('[data-test="formation-prepared-defense"]')
    expect(preparedDefense.text()).toContain('PD')
    expect(preparedDefense.attributes('aria-label')).toBe('Prepared Defense')
    expect(preparedDefense.attributes('title')).toBe('Prepared Defense')
    expect(preparedDefense.attributes('aria-pressed')).toBe('false')
    await preparedDefense.trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.preparedDefense).toBe(true)
    expect(detail().find('[data-test="formation-prepared-defense"]').attributes('aria-pressed')).toBe(
      'true',
    )

    const msrButton = () => detail().find('[data-test="formation-msr-cycle"]')
    expect(msrButton().text()).toBe('MSR')
    expect(msrButton().attributes('data-msr-level')).toBe('0')
    expect(msrButton().attributes('aria-label')).toBe('MSR: Complete')
    expect(msrButton().attributes('title')).toBe('MSR: Complete')
    expect(msrButton().classes()).toContain('text-emerald-400')
    await msrButton().trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.msrBlockedLevel).toBe(1)
    expect(msrButton().text()).toBe('MSR1')
    expect(msrButton().attributes('data-msr-level')).toBe('1')
    expect(msrButton().attributes('aria-label')).toBe('MSR: Blocked Level 1')
    expect(msrButton().attributes('title')).toBe('MSR: Blocked Level 1')
    expect(msrButton().classes()).toContain('text-amber-400')
    await msrButton().trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.msrBlockedLevel).toBe(2)
    expect(msrButton().text()).toBe('MSR2')
    expect(msrButton().attributes('data-msr-level')).toBe('2')
    expect(msrButton().attributes('aria-label')).toBe('MSR: Blocked Level 2')
    expect(msrButton().attributes('title')).toBe('MSR: Blocked Level 2')
    expect(msrButton().classes()).toContain('text-red-400')
    await msrButton().trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.msrBlockedLevel).toBe(0)
    expect(msrButton().text()).toBe('MSR')

    await detail().find('[data-test="formation-done-toggle"]').trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.done).toBe(true)
    expect(detail().find('[data-test="formation-done-toggle"]').attributes('aria-pressed')).toBe(
      'true',
    )

    await detail().find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    await nextTick()

    const store = useFormationManagerStore()
    expect(detail().find('[data-test="formation-artillery-intrinsic"]').text()).toBe('2')
    expect(detail().find('[data-test="formation-artillery-total"]').text()).toBe('2')
    expect(detail().find('[data-test="formation-artillery-summary"]').text()).toBe('+ 2 : 2')
    expect(detail().find('[data-test="formation-artillery-pool"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-artillery-value"]').text()).toBe('0')
    expect(
      detail().find('[data-test="formation-artillery-decrease"]').attributes('disabled'),
    ).toBeDefined()
    expect(
      detail().find('[data-test="formation-artillery-increase"]').attributes('disabled'),
    ).toBeDefined()
    const alliesPanel = () =>
      wrapper.find('[data-test="formation-side-panel"][data-side-id="allies"]')
    const settingsTrigger = () =>
      wrapper.find('[data-test="formation-display-settings-trigger"]')
    const alliesPool = () =>
      wrapper.find('[data-test="artillery-pool"][data-side-id="allies"]')
    expect(alliesPanel().find('[data-test="side-artillery-pool-note"]').exists()).toBe(false)
    await settingsTrigger().trigger('click')
    for (let index = 0; index < 5; index++) {
      await alliesPool().find('[data-test="artillery-pool-increase"]').trigger('click')
    }
    await nextTick()
    expect(alliesPool().find('[data-test="artillery-pool-value"]').text()).toBe('5')
    expect(alliesPanel().find('[data-test="side-artillery-pool-note"]').text()).toContain(
      'Artillery pool: 5',
    )
    await settingsTrigger().trigger('click')
    await nextTick()
    expect(detail().find('[data-test="formation-artillery-stepper"]').attributes('aria-label')).toBe(
      'Artillery: Intrinsic 2, Assigned 0, Total 2, Pool 5',
    )
    await detail().find('[data-test="formation-artillery-increase"]').trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.assignedArtilleryPoints).toBe(1)
    expect(store.documentFor('core')?.sides[0]?.unassignedArtilleryPoints).toBe(4)
    expect(detail().find('[data-test="formation-artillery-total"]').text()).toBe('3')
    expect(detail().find('[data-test="formation-artillery-summary"]').text()).toBe('+ 2 : 3')
    for (let index = 0; index < 4; index++) {
      await detail().find('[data-test="formation-artillery-increase"]').trigger('click')
    }
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.assignedArtilleryPoints).toBe(5)
    expect(store.documentFor('core')?.sides[0]?.unassignedArtilleryPoints).toBe(0)
    expect(alliesPanel().find('[data-test="side-artillery-pool-note"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-artillery-total"]').text()).toBe('7')
    expect(detail().find('[data-test="formation-artillery-intrinsic"]').text()).toBe('2')
    expect(detail().find('[data-test="formation-artillery-summary"]').text()).toBe('+ 2 : 7')
    expect(
      detail().find('[data-test="formation-artillery-increase"]').attributes('disabled'),
    ).toBeDefined()
    await detail().find('[data-test="formation-artillery-decrease"]').trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.assignedArtilleryPoints).toBe(4)
    expect(store.documentFor('core')?.sides[0]?.unassignedArtilleryPoints).toBe(1)
    expect(alliesPanel().find('[data-test="side-artillery-pool-note"]').text()).toContain(
      'Artillery pool: 1',
    )
    expect(detail().find('[data-test="formation-artillery-total"]').text()).toBe('6')
    expect(detail().find('[data-test="formation-artillery-summary"]').text()).toBe('+ 2 : 6')

    expect(useFormationManagerStore().statusFor('core')).toBe('unsaved')

    await detail().find('[data-test="close-formation-detail"]').trigger('click')
    await nextTick()
    expect(germansPane.find('[data-test="formation-detail"]').exists()).toBe(false)
    expect(germansPane.find('[data-test="formation-side-panel"]').exists()).toBe(true)
    expect(useFormationManagerStore().selectedFormationIdFor('core')).toBeNull()
  })

  it('disables Clear Done until a formation is Done and clears all Done flags only after confirmation', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    const { wrapper } = mountSurface({ pinia })
    await flushPromises()

    const clearDoneButton = () =>
      wrapper.find('[data-test="formation-manager-clear-done"]')
    expect(clearDoneButton().attributes('disabled')).toBeDefined()

    for (const [sideId, formationId] of [
      ['allies', 'cca-4-arm-bde'],
      ['germans', '11-pz-div'],
    ] as const) {
      await wrapper
        .find(`[data-test="add-formation-button"][data-side-id="${sideId}"]`)
        .trigger('click')
      await wrapper
        .find(`[data-test="add-formation-option"][data-formation-id="${formationId}"]`)
        .trigger('click')
    }
    expect(clearDoneButton().attributes('disabled')).toBeDefined()

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-done-toggle"]').trigger('click')
    await wrapper.find('[data-test="close-formation-detail"]').trigger('click')
    await nextTick()

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="11-pz-div"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-done-toggle"]').trigger('click')
    await nextTick()

    expect(formationOf('cca-4-arm-bde')?.done).toBe(true)
    expect(formationOf('11-pz-div')?.done).toBe(true)
    expect(clearDoneButton().attributes('disabled')).toBeUndefined()

    await clearDoneButton().trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="clear-done-dialog"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="clear-done-dialog"]').text()).toContain('Clear all Done markers')
    await wrapper.find('[data-test="clear-done-cancel"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="clear-done-dialog"]').exists()).toBe(false)
    expect(formationOf('cca-4-arm-bde')?.done).toBe(true)
    expect(formationOf('11-pz-div')?.done).toBe(true)

    await clearDoneButton().trigger('click')
    await nextTick()
    await wrapper.find('[data-test="clear-done-confirm"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="clear-done-dialog"]').exists()).toBe(false)
    expect(formationOf('cca-4-arm-bde')?.done).toBe(false)
    expect(formationOf('11-pz-div')?.done).toBe(false)
    expect(clearDoneButton().attributes('disabled')).toBeDefined()
    expect(useFormationManagerStore().statusFor('core')).toBe('unsaved')
  })

  it('saves marker edits and renders them again after reload', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    const { wrapper } = mountSurface({ pinia })
    await flushPromises()

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')
    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()

    await wrapper.find('[data-test="formation-fatigue-value"]').trigger('click')
    await nextTick()
    await wrapper
      .find('[data-test="value-picker-option"][data-value="fresh"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-prepared-defense"]').trigger('click')
    await wrapper.find('[data-test="formation-msr-cycle"]').trigger('click')
    await wrapper.find('[data-test="formation-msr-cycle"]').trigger('click')
    await wrapper.find('[data-test="formation-done-toggle"]').trigger('click')
    await wrapper.find('[data-test="formation-display-settings-trigger"]').trigger('click')
    await nextTick()
    for (let index = 0; index < 2; index++) {
      await wrapper
        .find('[data-test="artillery-pool"][data-side-id="allies"] [data-test="artillery-pool-increase"]')
        .trigger('click')
    }
    await wrapper.find('[data-test="formation-display-settings-trigger"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-artillery-increase"]').trigger('click')
    await wrapper.find('[data-test="formation-artillery-increase"]').trigger('click')
    await nextTick()

    const store = useFormationManagerStore()
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('core')!) },
    })
    await wrapper.find('[data-test="formation-manager-save-button"]').trigger('click')
    await flushPromises()
    const writes = contentSource.writes('put')
    const savedWrite = writes[writes.length - 1]!
    const savedContent = (savedWrite.body as { content: unknown }).content
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    wrapper.unmount()

    const reloadPinia = createPinia()
    setActivePinia(reloadPinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent) },
    })
    const { wrapper: reloaded } = mountSurface({ pinia: reloadPinia })
    await flushPromises()

    const tile = reloaded.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    expect(tile.find('[data-test="formation-tile-fatigue"]').text()).toBe('Fresh')
    expect(tile.find('[data-test="formation-tile-prepared-defense"]').text()).toContain('PD')
    expect(tile.find('[data-test="formation-tile-artillery-total"]').text()).toBe('4')
    expect(tile.find('[data-test="formation-tile-artillery-split"]').exists()).toBe(false)
    expect(tile.find('[data-test="formation-tile-msr"]').attributes('data-msr-level')).toBe('2')
    expect(tile.find('[data-test="formation-tile-msr"]').text()).toBe('MSR2')
    expect(tile.find('[data-test="formation-tile-msr"]').attributes('aria-label')).toBe(
      'MSR: Blocked Level 2',
    )
    expect(tile.find('[data-test="formation-tile-done"]').attributes('aria-label')).toBe('Done')
    expect(tile.classes()).toContain('brightness-50')
    expect(reloaded.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    reloaded.unmount()
  })

  it('renders tile markers, detail marker controls, and Clear Done in the shared modal at narrow widths', async () => {
    installViewportMatchMedia(1200)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    const roster = makeFormationRoster()
    let saved = addFormationToState(
      createEmptyFormationState(roster),
      roster,
      'cca-4-arm-bde',
    )
    saved = setFormationDone(saved, 'cca-4-arm-bde', true)
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const { wrapper } = mountSurface({ pinia })
    await flushPromises()

    expect(wrapper.find('[data-test="formation-manager-modal"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-manager-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="side-artillery-pool-note"]').exists()).toBe(false)
    await wrapper.find('[data-test="formation-display-settings-trigger"]').trigger('click')
    await nextTick()
    expect(wrapper.findAll('[data-test="artillery-pool"]')).toHaveLength(2)
    await wrapper.find('[data-test="formation-display-settings-trigger"]').trigger('click')
    await nextTick()
    expect(
      wrapper.find('[data-test="formation-manager-clear-done"]').attributes('disabled'),
    ).toBeUndefined()
    const tile = wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    expect(tile.find('[data-test="formation-tile-done"]').exists()).toBe(true)

    await tile.find('[data-test="formation-tile-select"]').trigger('click')
    await nextTick()
    const detail = wrapper.find('[data-test="formation-detail"]')
    expect(detail.exists()).toBe(true)
    expect(detail.find('[data-test="formation-fatigue-value"]').exists()).toBe(true)
    expect(detail.find('[data-test="formation-prepared-defense"]').exists()).toBe(true)
    expect(detail.find('[data-test="formation-msr-cycle"]').exists()).toBe(true)
    expect(detail.find('[data-test="formation-done-toggle"]').exists()).toBe(true)
    expect(detail.find('[data-test="formation-artillery-compact"]').exists()).toBe(true)
    expect(detail.find('[data-test="formation-artillery-total"]').text()).toBe('2')
    expect(detail.find('[data-test="formation-artillery-value"]').exists()).toBe(false)
    expect(detail.findAll('input, select, textarea')).toHaveLength(0)
  })
})

function makeSupportCapableRoster(): FormationRoster {
  const roster = makeFormationRoster()
  roster.sides[0]!.formations[0]!.units[0]!.hasAv = true
  roster.sides[0]!.formations[0]!.units[0]!.supportType = 'red'
  return roster
}

describe('FormationManagerSurface — unit steps and Support', () => {
  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  function stateResource(content: unknown) {
    return {
      id: 'state1',
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function formationOf(formationId = 'cca-4-arm-bde') {
    return useFormationManagerStore()
      .documentFor('core')
      ?.sides.flatMap((side) => side.formations)
      .find((formation) => formation.formationId === formationId)
  }

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function mountWithFormation(roster = makeSupportCapableRoster()) {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    const saved = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const mounted = mountSurface({ pinia, roster })
    await flushPromises()
    await mounted.wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    return mounted
  }

  it('adjusts unit steps keyboard-free within roster bounds and updates detail, tile totals, pips, and loss state', async () => {
    const { wrapper } = await mountWithFormation()
    const detail = () => wrapper.find('[data-test="formation-detail"]')
    const tile = () => wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    const unitRow = (unitId: string) =>
      detail().find(`[data-test="formation-unit-row"][data-unit-id="${unitId}"]`)

    expect(detail().find('[data-test="formation-detail-step-bar"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 7/7 · Non-AV 0/0',
    )
    expect(tile().find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '7 of 7 steps remaining',
    )
    expect(unitRow('10-arm-inf-bn').find('[data-test="unit-step-increase"]').attributes('disabled')).toBeDefined()
    expect(unitRow('10-arm-inf-bn').find('[data-test="unit-step-decrease"]').attributes('disabled')).toBeUndefined()
    expect(unitRow('10-arm-inf-bn').find('[data-test="unit-loss-state"]').exists()).toBe(false)

    await unitRow('10-arm-inf-bn').find('[data-test="unit-step-decrease"]').trigger('click')
    await nextTick()

    expect(formationOf()?.units[0]?.steps).toBe(3)
    expect(unitRow('10-arm-inf-bn').text()).toContain('3')
    expect(unitRow('10-arm-inf-bn').find('[data-test="unit-loss-state"]').text()).toBe('-1')
    expect(tile().find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '6 of 7 steps remaining',
    )
    expect(detail().find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 6/7 · Non-AV 0/0',
    )
    expect(useFormationManagerStore().statusFor('core')).toBe('unsaved')

    for (let index = 0; index < 3; index++) {
      await unitRow('10-arm-inf-bn').find('[data-test="unit-step-decrease"]').trigger('click')
      await nextTick()
    }

    expect(formationOf()?.units[0]?.steps).toBe(0)
    expect(unitRow('10-arm-inf-bn').find('[data-test="unit-loss-state"]').text()).toBe('Dead')
    expect(unitRow('10-arm-inf-bn').find('[data-test="unit-step-decrease"]').attributes('disabled')).toBeDefined()
    await unitRow('10-arm-inf-bn').find('[data-test="unit-step-decrease"]').trigger('click')
    await nextTick()
    expect(formationOf()?.units[0]?.steps).toBe(0)
    expect(tile().find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '3 of 7 steps remaining',
    )

    await unitRow('10-arm-inf-bn').find('[data-test="unit-step-increase"]').trigger('click')
    await nextTick()
    expect(formationOf()?.units[0]?.steps).toBe(1)
    expect(unitRow('10-arm-inf-bn').find('[data-test="unit-loss-state"]').text()).toBe('-3')

    for (let index = 0; index < 3; index++) {
      await unitRow('37-arm-bn').find('[data-test="unit-step-decrease"]').trigger('click')
      await nextTick()
    }
    await unitRow('10-arm-inf-bn').find('[data-test="unit-step-decrease"]').trigger('click')
    await nextTick()
    expect(tile().text()).toContain('No steps')
    expect(tile().find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '0 of 7 steps remaining',
    )
    expect(detail().find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 0/7 · Non-AV 0/0',
    )
  })

  it('renders AV and non-AV step lines on the card with full-width wrapping green pips and reflects them in the detail header', async () => {
    const roster = makeFormationRoster()
    roster.sides[0]!.formations[0]!.units[0]!.steps = 25
    const { wrapper } = await mountWithFormation(roster)
    const detail = () => wrapper.find('[data-test="formation-detail"]')
    const tileBar = () =>
      wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-step-bar"]')

    const avLine = tileBar().find('[data-test="formation-step-line"][data-step-line="av"]')
    const nonAvLine = tileBar().find('[data-test="formation-step-line"][data-step-line="non-av"]')
    const avPips = avLine.findAll('[data-step-pip]')
    expect(avPips).toHaveLength(3)
    for (const pip of avPips) {
      expect(pip.classes()).toContain('flex-1')
      expect(pip.classes()).toContain('min-w-0')
      expect(pip.classes()).toContain('bg-emerald-500')
      expect(pip.classes()).not.toContain('bg-primary')
      expect(pip.classes()).not.toContain('w-1')
      expect(pip.classes()).not.toContain('shrink-0')
    }
    const nonAvRows = nonAvLine.findAll('[data-step-row]')
    expect(nonAvRows.map((row) => row.findAll('[data-step-pip]').length)).toEqual([20, 5])
    for (const row of nonAvRows) {
      expect(row.classes()).toContain('flex')
      expect(row.classes()).toContain('w-full')
    }
    for (const pip of nonAvLine.findAll('[data-step-pip]')) {
      expect(pip.classes()).toContain('flex-1')
      expect(pip.classes()).toContain('min-w-0')
      expect(pip.classes()).toContain('bg-emerald-500')
      expect(pip.classes()).not.toContain('w-1')
      expect(pip.classes()).not.toContain('shrink-0')
    }

    expect(detail().find('[data-test="formation-detail-step-bar"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-step-line"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 3/3 · Non-AV 25/25',
    )

    const tileAvLine = tileBar().find('[data-test="formation-step-line"][data-step-line="av"]')
    const tileNonAvLine = tileBar().find(
      '[data-test="formation-step-line"][data-step-line="non-av"]',
    )
    expect(tileBar().findAll('[data-test="formation-step-line"]')).toHaveLength(2)
    expect(tileAvLine.find('[data-test="formation-step-line-label"]').exists()).toBe(false)
    expect(tileAvLine.find('[data-test="formation-step-line-count"]').exists()).toBe(false)
    expect(tileNonAvLine.find('[data-test="formation-step-line-label"]').exists()).toBe(false)
    expect(tileNonAvLine.find('[data-test="formation-step-line-count"]').exists()).toBe(false)
    expect(tileAvLine.find('[role="img"]').attributes('aria-label')).toBe(
      'AV: 3 of 3 steps remaining',
    )
    expect(tileNonAvLine.find('[role="img"]').attributes('aria-label')).toBe(
      'Non-AV: 25 of 25 steps remaining',
    )
    expect(tileBar().attributes('aria-label')).toBe('28 of 28 steps remaining')
    const counts = wrapper.find(
      '[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-counts"]',
    )
    expect(counts.text()).toBe('AV 3/3 · Non-AV 25/25')
    const sideTotals = wrapper.find(
      '[data-test="formation-side-panel"][data-side-id="allies"] [data-test="formation-side-totals"]',
    )
    expect(sideTotals.text()).toBe('1 fm · 2 u · 3/3 AV · 25/25')
    const sideTotalsLabel =
      '1 formation, 2 units, AV 3 of 3 steps, Non-AV 25 of 25 steps'
    expect(sideTotals.attributes('aria-label')).toBe(sideTotalsLabel)
    expect(sideTotals.attributes('title')).toBe(sideTotalsLabel)
  })

  it('offers only in-play AV units as Support and includes assigned in-play independent steps in formation totals', async () => {
    const roster = makeFormationRoster()
    const { wrapper } = await mountWithFormation(roster)
    const detail = () => wrapper.find('[data-test="formation-detail"]')
    const tile = () => wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')

    expect(detail().find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 3/3 · Non-AV 4/4',
    )

    await detail().find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    expect(
      wrapper
        .findAll('[data-test="support-picker-option"]')
        .map((option) => option.attributes('data-unit-id')),
    ).toEqual(['37-arm-bn'])
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()

    const independentSection = wrapper.find(
      '[data-test="independent-section"][data-side-id="allies"]',
    )
    const independentRow = () =>
      independentSection.find(
        '[data-test="independent-unit-row"][data-unit-id="602-td-bn"]',
      )
    await independentRow()
      .find('[data-test="independent-unit-move-into-play"]')
      .trigger('click')
    await nextTick()
    await independentRow().find('[data-test="independent-unit-assign"]').trigger('click')
    await nextTick()
    await wrapper
      .find(
        '[data-test="independent-assignment-dialog"] [data-test="independent-assignment-option"][data-formation-id="cca-4-arm-bde"]',
      )
      .trigger('click')
    await nextTick()

    expect(detail().find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 6/6 · Non-AV 4/4',
    )
    expect(tile().find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '10 of 10 steps remaining',
    )

    await detail().find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    expect(
      wrapper
        .findAll('[data-test="support-picker-option"]')
        .map((option) => option.attributes('data-unit-id')),
    ).toEqual(['37-arm-bn', '602-td-bn'])
  })

  it('locks Support-only units in Support and disables them in the picker', async () => {
    const roster = makeFormationRosterWithSupportRules()
    const { wrapper } = await mountWithFormation(roster)
    const detail = () => wrapper.find('[data-test="formation-detail"]')
    const supportRow = detail().find(
      '[data-test="formation-support-row"][data-unit-id="cca-support-only"]',
    )

    expect(supportRow.exists()).toBe(true)
    expect(supportRow.find('[data-test="formation-support-remove"]').exists()).toBe(false)
    const supportButton = detail().find('[data-test="formation-support-open-picker"]')
    expect(supportButton.text()).toBe('(un)assign')
    expect(supportButton.attributes('aria-label')).toBe('(un)assign support')

    await supportButton.trigger('click')
    await nextTick()
    const lockedOption = wrapper.find(
      '[data-test="support-picker-option"][data-unit-id="cca-support-only"]',
    )
    expect(lockedOption.attributes('disabled')).toBeDefined()
    expect(lockedOption.attributes('title')).toContain('Support-only')
    expect(
      wrapper.find('[data-test="support-picker-clear"]').attributes('disabled'),
    ).toBeDefined()
    expect(
      wrapper
        .find('[data-test="support-picker-option"][data-unit-id="37-arm-bn"]')
        .attributes('disabled'),
    ).toBeUndefined()
  })

  it('assigns, toggles, clears, and removes Support from the keyboard-free picker and updates shared unit steps', async () => {
    const { wrapper } = await mountWithFormation()
    const detail = () => wrapper.find('[data-test="formation-detail"]')
    const tile = () => wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    const supportRow = (unitId: string) =>
      detail().find(`[data-test="formation-support-row"][data-unit-id="${unitId}"]`)
    const unitRow = (unitId: string) =>
      detail().find(`[data-test="formation-unit-row"][data-unit-id="${unitId}"]`)

    expect(detail().find('[data-test="formation-support-empty"]').exists()).toBe(true)
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)

    await detail().find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    const picker = () => wrapper.find('[data-test="support-picker-dialog"]')
    expect(picker().exists()).toBe(true)
    expect(
      picker()
        .findAll('[data-test="support-picker-option"]')
        .map((option) => option.attributes('data-unit-id')),
    ).toEqual(['10-arm-inf-bn', '37-arm-bn'])
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)

    await picker().find('[data-test="support-picker-option"][data-unit-id="10-arm-inf-bn"]').trigger('click')
    await nextTick()
    expect(formationOf()?.supportUnitIds).toEqual(['10-arm-inf-bn'])
    expect(
      picker().find('[data-test="support-picker-option"][data-unit-id="10-arm-inf-bn"]').attributes('aria-pressed'),
    ).toBe('true')
    expect(useFormationManagerStore().statusFor('core')).toBe('unsaved')

    await picker().find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="support-picker-dialog"]').exists()).toBe(false)

    expect(supportRow('10-arm-inf-bn').exists()).toBe(true)
    expect(supportRow('10-arm-inf-bn').text()).toContain('10 Arm Inf Bn')
    expect(tile().find('[data-test="formation-tile-support-types"]').exists()).toBe(false)
    const supportUnderline = tile().find('[data-test="formation-tile-name-underline"]')
    expect(supportUnderline.exists()).toBe(true)
    expect(supportUnderline.attributes('data-support-type')).toBe('red')
    expect(supportUnderline.classes()).toContain('bg-red-500')
    expect(unitRow('10-arm-inf-bn').exists()).toBe(false)
    expect(supportRow('10-arm-inf-bn').text()).toContain('4')
    expect(detail().find('[data-test="formation-unit-count"]').text()).toBe('1 units')
    expect(detail().find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 7/7 · Non-AV 0/0',
    )
    expect(tile().find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '7 of 7 steps remaining',
    )

    await supportRow('10-arm-inf-bn').find('[data-test="unit-step-decrease"]').trigger('click')
    await nextTick()
    expect(formationOf()?.units[0]?.steps).toBe(3)
    expect(supportRow('10-arm-inf-bn').text()).toContain('3')
    expect(unitRow('10-arm-inf-bn').exists()).toBe(false)
    expect(tile().find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '6 of 7 steps remaining',
    )
    expect(detail().find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 6/7 · Non-AV 0/0',
    )

    await supportRow('10-arm-inf-bn').find('[data-test="unit-step-increase"]').trigger('click')
    await nextTick()
    expect(formationOf()?.units[0]?.steps).toBe(4)
    expect(supportRow('10-arm-inf-bn').text()).toContain('4')
    expect(supportRow('10-arm-inf-bn').find('[data-test="unit-step-increase"]').attributes('disabled')).toBeDefined()

    await detail().find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    await picker().find('[data-test="support-picker-option"][data-unit-id="10-arm-inf-bn"]').trigger('click')
    await nextTick()
    await picker().find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()
    expect(formationOf()?.supportUnitIds).toEqual([])
    expect(supportRow('10-arm-inf-bn').exists()).toBe(false)
    expect(unitRow('10-arm-inf-bn').exists()).toBe(true)
    expect(unitRow('10-arm-inf-bn').text()).toContain('4')
    expect(detail().find('[data-test="formation-unit-count"]').text()).toBe('2 units')
    expect(tile().find('[data-test="formation-tile-support-types"]').exists()).toBe(false)
    expect(tile().find('[data-test="formation-tile-name-underline"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-support-empty"]').exists()).toBe(true)

    await detail().find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    await picker().find('[data-test="support-picker-option"][data-unit-id="10-arm-inf-bn"]').trigger('click')
    await picker().find('[data-test="support-picker-option"][data-unit-id="37-arm-bn"]').trigger('click')
    await nextTick()
    expect(formationOf()?.supportUnitIds).toEqual(['10-arm-inf-bn', '37-arm-bn'])
    await picker().find('[data-test="support-picker-option"][data-unit-id="37-arm-bn"]').trigger('click')
    await nextTick()
    expect(formationOf()?.supportUnitIds).toEqual(['10-arm-inf-bn'])
    await picker().find('[data-test="support-picker-clear"]').trigger('click')
    await nextTick()
    expect(formationOf()?.supportUnitIds).toEqual([])
    expect(wrapper.find('[data-test="support-picker-dialog"]').exists()).toBe(false)
  })

  it('assigns Support per formation without leaking to another formation', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    const roster = makeFormationRoster()
    roster.sides[0]!.formations[0]!.units[0]!.hasAv = true
    roster.sides[0]!.formations[0]!.units[0]!.supportType = 'red'
    roster.sides[0]!.formations[1]!.units[0]!.hasAv = true
    roster.sides[0]!.formations[1]!.units[0]!.supportType = 'limited'
    let saved = createEmptyFormationState(roster)
    saved = addFormationToState(saved, roster, 'cca-4-arm-bde')
    saved = addFormationToState(saved, roster, '35-inf-div')
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const { wrapper } = mountSurface({ pinia, roster })
    await flushPromises()

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    await wrapper
      .find('[data-test="support-picker-option"][data-unit-id="10-arm-inf-bn"]')
      .trigger('click')
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).toEqual(['10-arm-inf-bn'])

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="35-inf-div"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()

    expect(
      wrapper
        .findAll('[data-test="support-picker-option"]')
        .map((option) => option.attributes('data-unit-id')),
    ).toEqual(['1-137-inf-bn'])
    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).toEqual(['10-arm-inf-bn'])

    const otherOption = wrapper.find(
      '[data-test="support-picker-option"][data-unit-id="1-137-inf-bn"]',
    )
    await otherOption.trigger('click')
    await nextTick()
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual(['1-137-inf-bn'])
  })

  it('saves unit steps and Support and renders them again after reload', async () => {
    const roster = makeSupportCapableRoster()
    const { wrapper } = await mountWithFormation(roster)

    const detail = () => wrapper.find('[data-test="formation-detail"]')
    await detail()
      .find('[data-test="formation-unit-row"][data-unit-id="10-arm-inf-bn"] [data-test="unit-step-decrease"]')
      .trigger('click')
    await detail()
      .find('[data-test="formation-unit-row"][data-unit-id="10-arm-inf-bn"] [data-test="unit-step-decrease"]')
      .trigger('click')
    await detail().find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    await wrapper
      .find('[data-test="support-picker-option"][data-unit-id="10-arm-inf-bn"]')
      .trigger('click')
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()

    const store = useFormationManagerStore()
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('core')!) },
    })
    await wrapper.find('[data-test="formation-manager-save-button"]').trigger('click')
    await flushPromises()
    const writes = contentSource.writes('put')
    const savedContent = (writes[writes.length - 1]!.body as { content: unknown }).content
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    wrapper.unmount()

    const reloadPinia = createPinia()
    setActivePinia(reloadPinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent) },
    })
    const { wrapper: reloaded } = mountSurface({ pinia: reloadPinia, roster })
    await flushPromises()

    const tile = reloaded.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    expect(tile.find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '5 of 7 steps remaining',
    )
    expect(tile.find('[data-test="formation-tile-support-types"]').exists()).toBe(false)
    expect(tile.find('[data-test="formation-tile-name-underline"]').attributes('data-support-type')).toBe(
      'red',
    )
    await tile.find('[data-test="formation-tile-select"]').trigger('click')
    await nextTick()

    const reloadedDetail = reloaded.find('[data-test="formation-detail"]')
    expect(
      reloadedDetail.find('[data-test="formation-unit-row"][data-unit-id="10-arm-inf-bn"]').exists(),
    ).toBe(false)
    expect(
      reloadedDetail.find('[data-test="formation-support-row"][data-unit-id="10-arm-inf-bn"]').text(),
    ).toContain('2')
    expect(reloadedDetail.find('[data-test="formation-unit-count"]').text()).toBe('1 units')
    expect(reloadedDetail.find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 5/7 · Non-AV 0/0',
    )
    expect(reloaded.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    reloaded.unmount()
  })

  it('renders unit step and Support controls in the shared modal at narrow widths', async () => {
    installViewportMatchMedia(1200)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    const roster = makeFormationRoster()
    const saved = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const { wrapper } = mountSurface({ pinia })
    await flushPromises()

    expect(wrapper.find('[data-test="formation-manager-modal"]').exists()).toBe(true)
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    const detail = wrapper.find('[data-test="formation-detail"]')
    expect(detail.find('[data-test="formation-unit-row"]').exists()).toBe(true)
    expect(detail.find('[data-test="unit-step-decrease"]').exists()).toBe(true)
    await detail.find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="support-picker-dialog"]').exists()).toBe(true)
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)
  })
})

describe('FormationManagerSurface — waiting arrival units', () => {
  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  function stateResource(content: unknown) {
    return {
      id: 'state1',
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function formationOf(formationId = 'cca-4-arm-bde') {
    return useFormationManagerStore()
      .documentFor('core')
      ?.sides.flatMap((side) => side.formations)
      .find((formation) => formation.formationId === formationId)
  }

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function mountWithFormation(roster = makeSupportCapableRoster()) {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    const saved = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const mounted = mountSurface({ pinia, roster })
    await flushPromises()
    await mounted.wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    return mounted
  }

  it('moves units to waiting and back into play while preserving steps and hiding them from active views', async () => {
    const { wrapper } = await mountWithFormation()
    const detail = () => wrapper.find('[data-test="formation-detail"]')
    const tile = () => wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    const activeRow = (unitId: string) =>
      detail().find(`[data-test="formation-unit-row"][data-unit-id="${unitId}"]`)
    const waitingRow = (unitId: string) =>
      detail().find(`[data-test="formation-waiting-row"][data-unit-id="${unitId}"]`)

    const editToggle = () => detail().find('[data-test="formation-detail-edit-toggle"]')
    expect(editToggle().attributes('aria-pressed')).toBe('false')
    expect(detail().find('[data-test="formation-waiting-section"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-unit-move-to-waiting"]').exists()).toBe(false)
    await editToggle().trigger('click')
    await nextTick()
    expect(editToggle().attributes('aria-pressed')).toBe('true')
    expect(detail().find('[data-test="formation-waiting-section"]').exists()).toBe(true)
    expect(detail().find('[data-test="formation-waiting-empty"]').exists()).toBe(true)

    await detail().find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    await wrapper
      .find('[data-test="support-picker-option"][data-unit-id="10-arm-inf-bn"]')
      .trigger('click')
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()
    expect(formationOf()?.supportUnitIds).toEqual(['10-arm-inf-bn'])
    expect(activeRow('10-arm-inf-bn').exists()).toBe(false)
    const supportRow = () =>
      detail().find('[data-test="formation-support-row"][data-unit-id="10-arm-inf-bn"]')

    for (let index = 0; index < 2; index++) {
      await supportRow().find('[data-test="unit-step-decrease"]').trigger('click')
      await nextTick()
    }
    expect(formationOf()?.units[0]?.steps).toBe(2)

    await detail().find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    await wrapper
      .find('[data-test="support-picker-option"][data-unit-id="10-arm-inf-bn"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()
    expect(activeRow('10-arm-inf-bn').exists()).toBe(true)

    const moveToWaiting = activeRow('10-arm-inf-bn').find(
      '[data-test="formation-unit-move-to-waiting"]',
    )
    expect(moveToWaiting.attributes('aria-label')).toContain('10 Arm Inf Bn')
    await moveToWaiting.trigger('click')
    await nextTick()

    expect(formationOf()?.units[0]).toEqual({
      unitId: '10-arm-inf-bn',
      status: 'waiting',
      steps: 2,
    })
    expect(formationOf()?.supportUnitIds).toEqual([])
    expect(useFormationManagerStore().statusFor('core')).toBe('unsaved')
    expect(activeRow('10-arm-inf-bn').exists()).toBe(false)
    expect(activeRow('37-arm-bn').exists()).toBe(true)
    expect(waitingRow('10-arm-inf-bn').exists()).toBe(true)
    expect(waitingRow('10-arm-inf-bn').text()).toContain('10 Arm Inf Bn')
    expect(waitingRow('10-arm-inf-bn').find('[data-test="formation-waiting-steps"]').text()).toContain('2')
    expect(detail().find('[data-test="formation-waiting-empty"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-support-row"]').exists()).toBe(false)
    expect(tile().find('[data-test="formation-tile-support-types"]').exists()).toBe(false)
    expect(tile().find('[data-test="formation-tile-name-underline"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 3/3 · Non-AV 0/0',
    )
    expect(tile().find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '3 of 3 steps remaining',
    )
    expect(
      tile().find('[data-test="formation-tile-step-bar"]').findAll('[data-step-row] span'),
    ).toHaveLength(3)

    await detail().find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    expect(
      wrapper
        .findAll('[data-test="support-picker-option"]')
        .map((option) => option.attributes('data-unit-id')),
    ).toEqual(['37-arm-bn'])
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()

    const moveIntoPlay = waitingRow('10-arm-inf-bn').find(
      '[data-test="formation-unit-move-into-play"]',
    )
    expect(moveIntoPlay.attributes('aria-label')).toContain('10 Arm Inf Bn')
    await moveIntoPlay.trigger('click')
    await nextTick()

    expect(formationOf()?.units[0]).toEqual({
      unitId: '10-arm-inf-bn',
      status: 'in_play',
      steps: 2,
    })
    expect(formationOf()?.supportUnitIds).toEqual([])
    expect(waitingRow('10-arm-inf-bn').exists()).toBe(false)
    expect(detail().find('[data-test="formation-waiting-empty"]').exists()).toBe(true)
    expect(activeRow('10-arm-inf-bn').exists()).toBe(true)
    expect(activeRow('10-arm-inf-bn').find('[data-test="unit-loss-state"]').text()).toBe('-2')
    expect(detail().find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 5/7 · Non-AV 0/0',
    )
    expect(tile().find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '5 of 7 steps remaining',
    )
    expect(
      tile().find('[data-test="formation-tile-step-bar"]').findAll('[data-step-row] span'),
    ).toHaveLength(7)

    await detail().find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    expect(
      wrapper
        .findAll('[data-test="support-picker-option"]')
        .map((option) => option.attributes('data-unit-id')),
    ).toEqual(['10-arm-inf-bn', '37-arm-bn'])
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)
  })

  it('saves and reloads waiting units with their stored steps hidden from active views', async () => {
    const { wrapper } = await mountWithFormation()
    const detail = () => wrapper.find('[data-test="formation-detail"]')
    await detail()
      .find('[data-test="formation-unit-row"][data-unit-id="37-arm-bn"] [data-test="unit-step-decrease"]')
      .trigger('click')
    await detail()
      .find('[data-test="formation-unit-row"][data-unit-id="37-arm-bn"] [data-test="unit-step-decrease"]')
      .trigger('click')
    await detail().find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    await nextTick()
    await detail()
      .find('[data-test="formation-unit-row"][data-unit-id="37-arm-bn"] [data-test="formation-unit-move-to-waiting"]')
      .trigger('click')
    await nextTick()

    const store = useFormationManagerStore()
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('core')!) },
    })
    await wrapper.find('[data-test="formation-manager-save-button"]').trigger('click')
    await flushPromises()
    const writes = contentSource.writes('put')
    const savedContent = (writes[writes.length - 1]!.body as { content: unknown }).content
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    wrapper.unmount()

    const reloadPinia = createPinia()
    setActivePinia(reloadPinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent) },
    })
    const { wrapper: reloaded } = mountSurface({ pinia: reloadPinia })
    await flushPromises()

    const tile = reloaded.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    expect(tile.find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '4 of 4 steps remaining',
    )
    expect(
      tile.find('[data-test="formation-tile-step-bar"]').findAll('[data-step-row] span'),
    ).toHaveLength(4)
    await tile.find('[data-test="formation-tile-select"]').trigger('click')
    await nextTick()

    const reloadedDetail = reloaded.find('[data-test="formation-detail"]')
    expect(
      reloadedDetail.find('[data-test="formation-unit-row"][data-unit-id="10-arm-inf-bn"]').exists(),
    ).toBe(true)
    expect(
      reloadedDetail.find('[data-test="formation-unit-row"][data-unit-id="37-arm-bn"]').exists(),
    ).toBe(false)
    expect(
      reloadedDetail
        .find('[data-test="formation-detail-edit-toggle"]')
        .attributes('aria-pressed'),
    ).toBe('false')
    expect(reloadedDetail.find('[data-test="formation-waiting-section"]').exists()).toBe(false)
    await reloadedDetail.find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    await nextTick()
    const waitingRow = reloadedDetail.find(
      '[data-test="formation-waiting-row"][data-unit-id="37-arm-bn"]',
    )
    expect(waitingRow.exists()).toBe(true)
    expect(waitingRow.find('[data-test="formation-waiting-steps"]').text()).toContain('1')
    expect(reloaded.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    reloaded.unmount()
  })
})

describe('FormationManagerSurface — detail edit mode', () => {
  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  function stateResource(content: unknown) {
    return {
      id: 'state1',
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function formationOf(formationId: string) {
    return useFormationManagerStore()
      .documentFor('core')
      ?.sides.flatMap((side) => side.formations)
      .find((formation) => formation.formationId === formationId)
  }

  function storageSnapshot(): Record<string, string | null> {
    const snapshot: Record<string, string | null> = {}
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index)
      if (key !== null) snapshot[key] = localStorage.getItem(key)
    }
    return snapshot
  }

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function mountEditFixture() {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    const roster = makeSupportCapableRoster()
    const independent = roster.sides[0]!.independents.find((unit) => unit.id === '602-td-bn')!
    let saved = createEmptyFormationState(roster)
    saved = addFormationToState(saved, roster, 'cca-4-arm-bde')
    saved = addFormationToState(saved, roster, '35-inf-div')
    saved = setIndependentUnitStatus(saved, 'allies', '602-td-bn', 'in_play')
    saved = assignIndependentUnitToFormation(
      saved,
      'allies',
      '602-td-bn',
      'cca-4-arm-bde',
      independent,
    )
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const mounted = mountSurface({ pinia, roster })
    await flushPromises()
    await mounted.wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    return mounted
  }

  it('gates move-to-waiting, Waiting / Arrivals, remove, and the artillery stepper behind edit mode while other actions stay available', async () => {
    const { wrapper } = await mountEditFixture()
    const detail = () => wrapper.find('[data-test="formation-detail"]')
    const edit = () => detail().find('[data-test="formation-detail-edit-toggle"]')
    const moveToWaiting = (unitId: string) =>
      detail().find(
        `[data-test="formation-unit-row"][data-unit-id="${unitId}"] [data-test="formation-unit-move-to-waiting"]`,
      )
    const expectAlwaysAvailable = () => {
      expect(detail().find('[data-test="formation-markers"]').exists()).toBe(true)
      expect(detail().find('[data-test="formation-support-open-picker"]').exists()).toBe(true)
      expect(
        detail().find(
          '[data-test="formation-unit-row"][data-unit-id="10-arm-inf-bn"] [data-test="unit-step-decrease"]',
        ).exists(),
      ).toBe(true)
      expect(
        detail().find(
          '[data-test="formation-unit-row"][data-unit-id="602-td-bn"] [data-test="formation-unit-unassign"]',
        ).exists(),
      ).toBe(true)
    }

    expect(edit().attributes('aria-label')).toBe('Edit formation controls')
    expect(edit().attributes('title')).toBe('Edit formation controls')
    expect(edit().attributes('aria-pressed')).toBe('false')
    expect(detail().find('[data-test="formation-waiting-section"]').exists()).toBe(false)
    expect(moveToWaiting('10-arm-inf-bn').exists()).toBe(false)
    expect(detail().find('[data-test="remove-formation"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-artillery-compact"]').exists()).toBe(true)
    expect(detail().find('[data-test="formation-artillery-control"]').exists()).toBe(false)
    expectAlwaysAvailable()

    await edit().trigger('click')
    await nextTick()
    expect(edit().attributes('aria-pressed')).toBe('true')
    expect(detail().find('[data-test="formation-waiting-section"]').exists()).toBe(true)
    expect(moveToWaiting('10-arm-inf-bn').exists()).toBe(true)
    expect(detail().find('[data-test="remove-formation"]').exists()).toBe(true)
    expect(detail().find('[data-test="formation-artillery-compact"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-artillery-control"]').exists()).toBe(true)
    expectAlwaysAvailable()

    await moveToWaiting('37-arm-bn').trigger('click')
    await nextTick()
    expect(
      formationOf('cca-4-arm-bde')?.units.find((unit) => unit.unitId === '37-arm-bn')?.status,
    ).toBe('waiting')
    const waitingRow = detail().find(
      '[data-test="formation-waiting-row"][data-unit-id="37-arm-bn"]',
    )
    expect(waitingRow.exists()).toBe(true)
    expect(waitingRow.find('[data-test="formation-unit-move-into-play"]').exists()).toBe(true)

    await edit().trigger('click')
    await nextTick()
    expect(edit().attributes('aria-pressed')).toBe('false')
    expect(detail().find('[data-test="formation-waiting-section"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-unit-move-into-play"]').exists()).toBe(false)
    expect(moveToWaiting('10-arm-inf-bn').exists()).toBe(false)
    expect(detail().find('[data-test="remove-formation"]').exists()).toBe(false)
    expect(detail().find('[data-test="formation-artillery-compact"]').exists()).toBe(true)
    expect(detail().find('[data-test="formation-artillery-control"]').exists()).toBe(false)
    expectAlwaysAvailable()
  })

  it('resets edit mode when switching formations and closing/reopening without persisting it', async () => {
    const { wrapper } = await mountEditFixture()
    const detail = () => wrapper.find('[data-test="formation-detail"]')
    const edit = () => detail().find('[data-test="formation-detail-edit-toggle"]')
    const store = useFormationManagerStore()
    const documentBefore = JSON.stringify(store.documentFor('core'))
    const storageBefore = storageSnapshot()
    expect(store.statusFor('core')).toBe('saved')

    await edit().trigger('click')
    await nextTick()
    expect(edit().attributes('aria-pressed')).toBe('true')
    expect(JSON.stringify(store.documentFor('core'))).toBe(documentBefore)
    expect(store.statusFor('core')).toBe('saved')
    expect(storageSnapshot()).toEqual(storageBefore)

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="35-inf-div"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    expect(detail().attributes('data-formation-id')).toBe('35-inf-div')
    expect(edit().attributes('aria-pressed')).toBe('false')
    expect(detail().find('[data-test="formation-waiting-section"]').exists()).toBe(false)

    await edit().trigger('click')
    await nextTick()
    expect(edit().attributes('aria-pressed')).toBe('true')
    await detail().find('[data-test="close-formation-detail"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="formation-detail"]').exists()).toBe(false)

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="35-inf-div"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    expect(detail().exists()).toBe(true)
    expect(edit().attributes('aria-pressed')).toBe('false')
    expect(detail().find('[data-test="formation-waiting-section"]').exists()).toBe(false)
    expect(storageSnapshot()).toEqual(storageBefore)
  })
})

describe('FormationManagerSurface — independent units and reassignment', () => {
  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  function stateResource(content: unknown) {
    return {
      id: 'state1',
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function formationOf(formationId = 'cca-4-arm-bde') {
    return useFormationManagerStore()
      .documentFor('core')
      ?.sides.flatMap((side) => side.formations)
      .find((formation) => formation.formationId === formationId)
  }

  function independentOf(sideId = 'allies', unitId = '602-td-bn') {
    return useFormationManagerStore()
      .documentFor('core')
      ?.sides.find((side) => side.id === sideId)
      ?.independents.find((independent) => independent.unitId === unitId)
  }

  function savedWithFormations(roster = makeFormationRoster()) {
    let saved = createEmptyFormationState(roster)
    saved = addFormationToState(saved, roster, 'cca-4-arm-bde')
    saved = addFormationToState(saved, roster, '35-inf-div')
    return saved
  }

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function mountWith(
    saved: ReturnType<typeof savedWithFormations>,
    roster = makeFormationRoster(),
  ) {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const mounted = mountSurface({ pinia, roster })
    await flushPromises()
    return mounted
  }

  function independentSection(
    wrapper: ReturnType<typeof mountSurface>['wrapper'],
    sideId = 'allies',
  ) {
    return wrapper.find(`[data-test="independent-section"][data-side-id="${sideId}"]`)
  }

  function independentRow(
    wrapper: ReturnType<typeof mountSurface>['wrapper'],
    unitId = '602-td-bn',
    sideId = 'allies',
  ) {
    return independentSection(wrapper, sideId).find(
      `[data-test="independent-unit-row"][data-unit-id="${unitId}"]`,
    )
  }

  async function openAssignmentDialog(
    wrapper: ReturnType<typeof mountSurface>['wrapper'],
    unitId = '602-td-bn',
  ) {
    await independentRow(wrapper, unitId)
      .find('[data-test="independent-unit-assign"]')
      .trigger('click')
    await nextTick()
    return wrapper.find('[data-test="independent-assignment-dialog"]')
  }

  it('collapses and expands the Independent units section', async () => {
    const { wrapper } = await mountWith(savedWithFormations())
    const section = () => independentSection(wrapper)
    const toggle = () => section().find('[data-test="independent-collapse-toggle"]')

    expect(toggle().attributes('aria-expanded')).toBe('true')
    expect(toggle().attributes('aria-label')).toBe('Collapse Independent units')
    expect(section().find('[data-test="independent-section-body"]').exists()).toBe(true)

    await toggle().trigger('click')
    expect(toggle().attributes('aria-expanded')).toBe('false')
    expect(toggle().attributes('aria-label')).toBe('Expand Independent units')
    expect(section().find('[data-test="independent-section-body"]').exists()).toBe(false)
    expect(section().findAll('[data-test="independent-group"]')).toHaveLength(0)

    await toggle().trigger('click')
    expect(toggle().attributes('aria-expanded')).toBe('true')
    expect(section().find('[data-test="independent-section-body"]').exists()).toBe(true)
    expect(section().findAll('[data-test="independent-group"]').length).toBeGreaterThan(0)
  })

  it('disables assigning a Static independent unit to a formation', async () => {
    const { wrapper } = await mountWith(savedWithFormations())
    const row = () =>
      independentSection(wrapper, 'germans').find(
        '[data-test="independent-unit-row"][data-unit-id="959-sec-static-bn"]',
      )

    await row().find('[data-test="independent-unit-move-into-play"]').trigger('click')
    await nextTick()

    expect(row().attributes('data-status')).toBe('in_play')
    const assignButton = row().find('[data-test="independent-unit-assign"]')
    expect(assignButton.attributes('disabled')).toBeDefined()
    expect(assignButton.attributes('title')).toContain('Static')
  })

  it('renders unassigned and assigned groups with waiting/in-play controls, bounded steps, and no typed inputs', async () => {
    const { wrapper } = await mountWith(savedWithFormations())

    const section = independentSection(wrapper)
    expect(section.exists()).toBe(true)
    expect(independentSection(wrapper, 'germans').exists()).toBe(true)
    expect(section.find('[data-test="independent-group"][data-group="unassigned"]').exists()).toBe(true)
    expect(section.find('[data-test="independent-group"][data-group="assigned"]').exists()).toBe(true)

    const row = independentRow(wrapper)
    expect(row.exists()).toBe(true)
    expect(row.attributes('data-status')).toBe('waiting')
    expect(row.find('[data-test="independent-unit-status"]').text()).toContain('Waiting')
    expect(row.find('[data-test="independent-unit-assignment"]').text()).toContain('Unassigned')
    expect(row.find('[data-test="independent-unit-move-into-play"]').exists()).toBe(true)
    expect(row.find('[data-test="independent-unit-move-to-waiting"]').exists()).toBe(false)
    expect(row.find('[data-test="independent-unit-assign"]').attributes('disabled')).toBeDefined()
    expect(row.find('[data-test="unit-step-increase"]').attributes('disabled')).toBeDefined()

    await row.find('[data-test="unit-step-decrease"]').trigger('click')
    await nextTick()
    expect(independentOf()?.steps).toBe(2)
    expect(independentRow(wrapper).text()).toContain('2')
    expect(useFormationManagerStore().statusFor('core')).toBe('unsaved')

    await independentRow(wrapper)
      .find('[data-test="independent-unit-move-into-play"]')
      .trigger('click')
    await nextTick()
    expect(independentOf()).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 2,
      assignedFormationId: null,
    })
    expect(independentRow(wrapper).attributes('data-status')).toBe('in_play')
    expect(independentRow(wrapper).find('[data-test="independent-unit-status"]').text()).toContain(
      'In play',
    )
    expect(independentRow(wrapper).find('[data-test="independent-unit-move-to-waiting"]').exists()).toBe(true)
    expect(independentRow(wrapper).find('[data-test="independent-unit-assign"]').attributes('disabled')).toBeUndefined()

    await independentRow(wrapper)
      .find('[data-test="independent-unit-move-to-waiting"]')
      .trigger('click')
    await nextTick()
    expect(independentOf()).toEqual({
      unitId: '602-td-bn',
      status: 'waiting',
      steps: 2,
      assignedFormationId: null,
    })
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)
  })

  it('assigns an in-play independent to an in-play same-side formation, moves it directly, and unassigns via the picker', async () => {
    const { wrapper } = await mountWith(savedWithFormations())
    await independentRow(wrapper)
      .find('[data-test="independent-unit-move-into-play"]')
      .trigger('click')
    await nextTick()

    let dialog = await openAssignmentDialog(wrapper)
    expect(dialog.exists()).toBe(true)
    expect(
      dialog
        .findAll('[data-test="independent-assignment-option"]')
        .map((option) => option.attributes('data-formation-id')),
    ).toEqual(['unassigned', 'cca-4-arm-bde', '35-inf-div'])
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)

    await dialog
      .find('[data-test="independent-assignment-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="independent-assignment-dialog"]').exists()).toBe(false)
    expect(independentOf()).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 3,
      assignedFormationId: 'cca-4-arm-bde',
    })
    expect(independentRow(wrapper).text()).toContain('Assigned to CCA/4 Arm Bde')
    expect(
      independentSection(wrapper)
        .find('[data-test="independent-group"][data-group="assigned"]')
        .find('[data-test="independent-unit-row"][data-unit-id="602-td-bn"]')
        .exists(),
    ).toBe(true)

    dialog = await openAssignmentDialog(wrapper)
    expect(
      dialog
        .find('[data-test="independent-assignment-option"][data-formation-id="cca-4-arm-bde"]')
        .attributes('aria-pressed'),
    ).toBe('true')
    await dialog
      .find('[data-test="independent-assignment-option"][data-formation-id="35-inf-div"]')
      .trigger('click')
    await nextTick()
    expect(independentOf()).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 3,
      assignedFormationId: '35-inf-div',
    })
    expect(independentRow(wrapper).text()).toContain('Assigned to 35 Inf Div')

    dialog = await openAssignmentDialog(wrapper)
    await dialog
      .find('[data-test="independent-assignment-option"][data-formation-id="unassigned"]')
      .trigger('click')
    await nextTick()
    expect(independentOf()?.assignedFormationId).toBeNull()
    expect(independentRow(wrapper).text()).toContain('Unassigned')
  })

  it('includes assigned in-play independent units in Support, excludes unassigned/waiting/other formations, and shares step state', async () => {
    const { wrapper } = await mountWith(savedWithFormations())
    await independentRow(wrapper)
      .find('[data-test="independent-unit-move-into-play"]')
      .trigger('click')
    await nextTick()

    // Unassigned: not offered to either formation.
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    expect(
      wrapper
        .findAll('[data-test="support-picker-option"]')
        .map((option) => option.attributes('data-unit-id')),
    ).toEqual(['37-arm-bn'])
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()

    // Assign to CCA via the picker the independent section provides.
    let dialog = await openAssignmentDialog(wrapper)
    await dialog
      .find('[data-test="independent-assignment-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    await nextTick()

    await wrapper.find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    const picker = wrapper.find('[data-test="support-picker-dialog"]')
    expect(
      picker.findAll('[data-test="support-picker-option"]').map((option) => option.attributes('data-unit-id')),
    ).toEqual(['37-arm-bn', '602-td-bn'])
    expect(picker.text()).toContain('Formation units')
    expect(picker.text()).toContain('Independent units')
    await picker.find('[data-test="support-picker-option"][data-unit-id="602-td-bn"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()

    const supportRow = () =>
      wrapper.find(
        '[data-test="formation-detail"] [data-test="formation-support-row"][data-unit-id="602-td-bn"]',
      )
    expect(supportRow().exists()).toBe(true)
    expect(supportRow().text()).toContain('602 TD Bn')
    expect(supportRow().text()).toContain('3')

    // Editing the independent unit in the side section updates the Support row.
    await independentRow(wrapper).find('[data-test="unit-step-decrease"]').trigger('click')
    await nextTick()
    expect(independentOf()?.steps).toBe(2)
    expect(supportRow().text()).toContain('2')
    expect(formationOf()?.supportUnitIds).toEqual(['602-td-bn'])

    // Editing the Support row updates the independent unit state and side section.
    await supportRow().find('[data-test="unit-step-increase"]').trigger('click')
    await nextTick()
    expect(independentOf()?.steps).toBe(3)
    expect(independentRow(wrapper).text()).toContain('3')

    // Moving to another formation clears the old Support and removes it as a candidate.
    dialog = await openAssignmentDialog(wrapper)
    await dialog
      .find('[data-test="independent-assignment-option"][data-formation-id="35-inf-div"]')
      .trigger('click')
    await nextTick()
    expect(formationOf()?.supportUnitIds).toEqual([])
    expect(supportRow().exists()).toBe(false)
    await wrapper.find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    expect(
      wrapper
        .findAll('[data-test="support-picker-option"]')
        .map((option) => option.attributes('data-unit-id')),
    ).toEqual(['37-arm-bn'])
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()

    // The other formation now offers the independent but CCA does not.
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="35-inf-div"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    expect(
      wrapper
        .findAll('[data-test="support-picker-option"]')
        .map((option) => option.attributes('data-unit-id')),
    ).toEqual(['602-td-bn'])
    await wrapper.find('[data-test="support-picker-option"][data-unit-id="602-td-bn"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual(['602-td-bn'])

    // Unassigning clears the Support reference and keeps steps.
    dialog = await openAssignmentDialog(wrapper)
    await dialog
      .find('[data-test="independent-assignment-option"][data-formation-id="unassigned"]')
      .trigger('click')
    await nextTick()
    expect(independentOf()).toMatchObject({ status: 'in_play', steps: 3, assignedFormationId: null })
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual([])

    // Waiting is not eligible Support and also clears old Support.
    dialog = await openAssignmentDialog(wrapper)
    await dialog
      .find('[data-test="independent-assignment-option"][data-formation-id="35-inf-div"]')
      .trigger('click')
    await nextTick()
    await wrapper
      .find('[data-test="formation-detail"] [data-test="formation-support-open-picker"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="support-picker-option"][data-unit-id="602-td-bn"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual(['602-td-bn'])
    await independentRow(wrapper)
      .find('[data-test="independent-unit-move-to-waiting"]')
      .trigger('click')
    await nextTick()
    expect(independentOf()).toEqual({
      unitId: '602-td-bn',
      status: 'waiting',
      steps: 3,
      assignedFormationId: null,
    })
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual([])
  })

  it('lists assigned in-play independents in the formation Units list with shared steps and an unassign control', async () => {
    const saved = savedWithFormations()
    saved.sides[0]!.independents[0] = {
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 3,
      assignedFormationId: 'cca-4-arm-bde',
    }
    const { wrapper } = await mountWith(saved)
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()

    const detail = () => wrapper.find('[data-test="formation-detail"]')
    const tile = () => wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    const assignedRow = () =>
      detail().find(
        '[data-test="formation-unit-row"][data-unit-id="602-td-bn"][data-assigned="true"]',
      )
    const detailHeader = () => detail().find('[data-test="formation-detail-steps"]').text()
    const tileCounts = () => tile().find('[data-test="formation-tile-counts"]').text()

    expect(assignedRow().exists()).toBe(true)
    expect(assignedRow().text()).toContain('602 TD Bn')
    expect(
      assignedRow()
        .find('[data-test="unit-badge-slot"] [data-test="formation-unit-assigned-badge"]')
        .text(),
    ).toBe('Assigned')
    expect(assignedRow().text()).toContain('3')
    expect(detail().find('[data-test="formation-unit-count"]').text()).toBe('3 units')
    expect(
      detail().find('[data-test="formation-support-row"][data-unit-id="602-td-bn"]').exists(),
    ).toBe(false)
    expect(tileCounts()).toContain('AV 6/6')
    expect(detailHeader()).toBe('In play · AV 6/6 · Non-AV 4/4')

    await assignedRow().find('[data-test="unit-step-decrease"]').trigger('click')
    await nextTick()
    expect(independentOf()?.steps).toBe(2)
    expect(assignedRow().text()).toContain('2')
    expect(independentRow(wrapper).text()).toContain('2')
    expect(tileCounts()).toContain('AV 5/6')
    expect(detailHeader()).toBe('In play · AV 5/6 · Non-AV 4/4')

    await assignedRow().find('[data-test="formation-unit-unassign"]').trigger('click')
    await nextTick()
    expect(independentOf()).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 2,
      assignedFormationId: null,
    })
    expect(assignedRow().exists()).toBe(false)
    expect(
      detail().find('[data-test="formation-support-row"][data-unit-id="602-td-bn"]').exists(),
    ).toBe(false)
    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).toEqual([])
    expect(tileCounts()).toContain('AV 3/3')
    expect(detailHeader()).toBe('In play · AV 3/3 · Non-AV 4/4')
  })

  it('blocks unassigning an in-play Support-only independent while allowing reassignment and waiting', async () => {
    const roster = makeFormationRosterWithSupportRules()
    const rosterIndependent = roster.sides[0]!.independents.find(
      (unit) => unit.id === 'support-only-ind',
    )!
    let saved = savedWithFormations(roster)
    saved = setIndependentUnitStatus(saved, 'allies', 'support-only-ind', 'in_play')
    saved = assignIndependentUnitToFormation(
      saved,
      'allies',
      'support-only-ind',
      'cca-4-arm-bde',
      rosterIndependent,
    )
    const { wrapper } = await mountWith(saved, roster)

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()

    const detail = () => wrapper.find('[data-test="formation-detail"]')
    expect(
      detail().find('[data-test="formation-unit-row"][data-unit-id="support-only-ind"]').exists(),
    ).toBe(false)
    const supportRow = detail().find(
      '[data-test="formation-support-row"][data-unit-id="support-only-ind"]',
    )
    expect(supportRow.exists()).toBe(true)
    expect(supportRow.find('[data-test="formation-support-remove"]').exists()).toBe(false)
    await detail().find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    const lockedOption = wrapper.find(
      '[data-test="support-picker-option"][data-unit-id="support-only-ind"]',
    )
    expect(lockedOption.attributes('disabled')).toBeDefined()
    expect(lockedOption.attributes('title')).toContain('Support-only')
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()
    expect(independentOf('allies', 'support-only-ind')).toMatchObject({
      status: 'in_play',
      assignedFormationId: 'cca-4-arm-bde',
    })
    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).toContain('support-only-ind')

    const dialog = await openAssignmentDialog(wrapper, 'support-only-ind')
    const unassignedOption = dialog.find(
      '[data-test="independent-assignment-option"][data-formation-id="unassigned"]',
    )
    expect(unassignedOption.attributes('disabled')).toBeDefined()
    expect(unassignedOption.attributes('aria-label')).toContain('Support-only')
    expect(unassignedOption.attributes('title')).toContain('Support-only')
    expect(
      dialog
        .find('[data-test="independent-assignment-option"][data-formation-id="35-inf-div"]')
        .attributes('disabled'),
    ).toBeUndefined()

    await dialog
      .find('[data-test="independent-assignment-option"][data-formation-id="35-inf-div"]')
      .trigger('click')
    await nextTick()
    expect(independentOf('allies', 'support-only-ind')).toMatchObject({
      status: 'in_play',
      assignedFormationId: '35-inf-div',
    })
    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).not.toContain('support-only-ind')
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual(['support-only-ind'])

    await independentRow(wrapper, 'support-only-ind')
      .find('[data-test="independent-unit-move-to-waiting"]')
      .trigger('click')
    await nextTick()
    expect(independentOf('allies', 'support-only-ind')).toEqual({
      unitId: 'support-only-ind',
      status: 'waiting',
      steps: 2,
      assignedFormationId: null,
    })
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual([])
  })

  it('unassigns assigned independents while preserving steps when removing a formation', async () => {
    const saved = savedWithFormations()
    saved.sides[0]!.independents[0] = {
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 2,
      assignedFormationId: 'cca-4-arm-bde',
    }
    saved.sides[0]!.formations[0]!.supportUnitIds = ['602-td-bn']
    const { wrapper } = await mountWith(saved)

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="remove-formation"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]').exists()).toBe(false)
    expect(independentOf()).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 2,
      assignedFormationId: null,
    })
    expect(independentRow(wrapper).text()).toContain('Unassigned')
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual([])
  })

  it('saves and reloads independent status, steps, assignment, and Support', async () => {
    const { wrapper } = await mountWith(savedWithFormations())
    await independentRow(wrapper).find('[data-test="unit-step-decrease"]').trigger('click')
    await nextTick()
    await independentRow(wrapper)
      .find('[data-test="independent-unit-move-into-play"]')
      .trigger('click')
    await nextTick()
    const dialog = await openAssignmentDialog(wrapper)
    await dialog
      .find('[data-test="independent-assignment-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    await nextTick()
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-support-open-picker"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="support-picker-option"][data-unit-id="602-td-bn"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()

    const store = useFormationManagerStore()
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('core')!) },
    })
    await wrapper.find('[data-test="formation-manager-save-button"]').trigger('click')
    await flushPromises()
    const writes = contentSource.writes('put')
    const savedContent = (writes[writes.length - 1]!.body as { content: unknown }).content
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    wrapper.unmount()

    const reloadPinia = createPinia()
    setActivePinia(reloadPinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent) },
    })
    const { wrapper: reloaded } = mountSurface({ pinia: reloadPinia })
    await flushPromises()

    expect(independentRow(reloaded).attributes('data-status')).toBe('in_play')
    expect(independentRow(reloaded).text()).toContain('Assigned to CCA/4 Arm Bde')
    expect(independentRow(reloaded).text()).toContain('2')
    const supportTile = reloaded.find(
      '[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]',
    )
    expect(supportTile.find('[data-test="formation-tile-support-types"]').exists()).toBe(false)
    expect(
      supportTile.find('[data-test="formation-tile-name-underline"]').attributes('data-support-type'),
    ).toBe('red')
    expect(reloaded.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    reloaded.unmount()
  })

  it('renders independent controls keyboard-free in the shared modal at narrow widths', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedWithFormations()) },
    })
    installViewportMatchMedia(1200)
    const { wrapper } = mountSurface({ pinia })
    await flushPromises()

    expect(wrapper.find('[data-test="formation-manager-modal"]').exists()).toBe(true)
    const row = independentRow(wrapper)
    expect(row.find('[data-test="independent-unit-move-into-play"]').exists()).toBe(true)
    expect(row.find('[data-test="unit-step-decrease"]').exists()).toBe(true)
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)
  })
})

describe('FormationManagerSurface — artillery pool and reassignment', () => {
  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  function stateResource(content: unknown) {
    return {
      id: 'state1',
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function sideOf(sideId = 'allies') {
    return useFormationManagerStore()
      .documentFor('core')
      ?.sides.find((side) => side.id === sideId)
  }

  function formationOf(formationId = 'cca-4-arm-bde') {
    return useFormationManagerStore()
      .documentFor('core')
      ?.sides.flatMap((side) => side.formations)
      .find((formation) => formation.formationId === formationId)
  }

  function savedWithFormations() {
    const roster = makeFormationRoster()
    let saved = createEmptyFormationState(roster)
    saved = addFormationToState(saved, roster, 'cca-4-arm-bde')
    saved = addFormationToState(saved, roster, '35-inf-div')
    saved = addFormationToState(saved, roster, '11-pz-div')
    return saved
  }

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function mountWith(
    saved: ReturnType<typeof savedWithFormations>,
    width = 1600,
  ) {
    installViewportMatchMedia(width)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const mounted = mountSurface({ pinia })
    await flushPromises()
    return mounted
  }

  function sidePanel(
    wrapper: ReturnType<typeof mountSurface>['wrapper'],
    sideId = 'allies',
  ) {
    return wrapper.find(`[data-test="formation-side-panel"][data-side-id="${sideId}"]`)
  }

  function detail(wrapper: ReturnType<typeof mountSurface>['wrapper']) {
    return wrapper.find('[data-test="formation-detail"]')
  }

  async function enterDetailEdit(wrapper: ReturnType<typeof mountSurface>['wrapper']) {
    await detail(wrapper).find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    await nextTick()
  }

  async function setSettingsOpen(
    wrapper: ReturnType<typeof mountSurface>['wrapper'],
    open: boolean,
  ) {
    const trigger = wrapper.find('[data-test="formation-display-settings-trigger"]')
    if ((trigger.attributes('aria-expanded') === 'true') !== open) {
      await trigger.trigger('click')
      await nextTick()
    }
  }

  async function openPoolSettings(wrapper: ReturnType<typeof mountSurface>['wrapper']) {
    await setSettingsOpen(wrapper, true)
  }

  function poolFor(wrapper: ReturnType<typeof mountSurface>['wrapper'], sideId: string) {
    return wrapper.find(`[data-test="artillery-pool"][data-side-id="${sideId}"]`)
  }

  it('adjusts per-side artillery pools in the display settings popover without going negative and shows side notes for unassigned points', async () => {
    const { wrapper } = await mountWith(savedWithFormations())
    const allies = () => sidePanel(wrapper, 'allies')
    const germans = () => sidePanel(wrapper, 'germans')
    const notes = () => wrapper.findAll('[data-test="side-artillery-pool-note"]')

    expect(wrapper.findAll('[data-test="artillery-pool"]')).toHaveLength(0)
    expect(notes()).toHaveLength(0)

    await openPoolSettings(wrapper)
    expect(poolFor(wrapper, 'allies').exists()).toBe(true)
    expect(poolFor(wrapper, 'germans').exists()).toBe(true)
    expect(poolFor(wrapper, 'allies').find('[data-test="artillery-pool-side-name"]').text()).toBe(
      'Allies',
    )
    expect(poolFor(wrapper, 'germans').find('[data-test="artillery-pool-side-name"]').text()).toBe(
      'Germans',
    )
    expect(poolFor(wrapper, 'allies').find('[data-test="artillery-pool-value"]').text()).toBe('0')
    expect(poolFor(wrapper, 'germans').find('[data-test="artillery-pool-value"]').text()).toBe('0')
    expect(
      poolFor(wrapper, 'allies').find('[data-test="artillery-pool-decrease"]').attributes('disabled'),
    ).toBeDefined()
    expect(
      poolFor(wrapper, 'germans').find('[data-test="artillery-pool-decrease"]').attributes('disabled'),
    ).toBeDefined()
    expect(
      poolFor(wrapper, 'allies').find('[data-test="artillery-pool-increase"]').attributes('aria-label'),
    ).toContain('artillery')

    await poolFor(wrapper, 'allies').find('[data-test="artillery-pool-increase"]').trigger('click')
    await poolFor(wrapper, 'allies').find('[data-test="artillery-pool-increase"]').trigger('click')
    await nextTick()

    expect(sideOf()?.unassignedArtilleryPoints).toBe(2)
    expect(poolFor(wrapper, 'allies').find('[data-test="artillery-pool-value"]').text()).toBe('2')
    // The side total tracks generic artillery (pool + assigned); intrinsic stays with formations.
    expect(poolFor(wrapper, 'allies').find('[data-test="artillery-pool-total"]').text()).toContain(
      'Total 2',
    )
    expect(poolFor(wrapper, 'germans').find('[data-test="artillery-pool-value"]').text()).toBe('0')
    expect(notes()).toHaveLength(1)
    expect(notes()[0]!.attributes('data-side-id')).toBe('allies')
    expect(notes()[0]!.text()).toContain('Artillery pool: 2')
    expect(germans().find('[data-test="side-artillery-pool-note"]').exists()).toBe(false)
    expect(allies().find('[data-test="side-artillery-pool-note"]').exists()).toBe(true)
    expect(useFormationManagerStore().statusFor('core')).toBe('unsaved')

    await poolFor(wrapper, 'allies').find('[data-test="artillery-pool-decrease"]').trigger('click')
    await nextTick()
    expect(sideOf()?.unassignedArtilleryPoints).toBe(1)
    expect(allies().find('[data-test="side-artillery-pool-note"]').text()).toContain(
      'Artillery pool: 1',
    )
    await poolFor(wrapper, 'allies').find('[data-test="artillery-pool-decrease"]').trigger('click')
    await nextTick()
    expect(sideOf()?.unassignedArtilleryPoints).toBe(0)
    expect(notes()).toHaveLength(0)
    expect(
      poolFor(wrapper, 'allies').find('[data-test="artillery-pool-decrease"]').attributes('disabled'),
    ).toBeDefined()
    await poolFor(wrapper, 'allies').find('[data-test="artillery-pool-decrease"]').trigger('click')
    await nextTick()
    expect(sideOf()?.unassignedArtilleryPoints).toBe(0)
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)
  })

  it('assigns and unassigns assigned artillery from the side pool without a cap, keeping intrinsic fixed and updating totals', async () => {
    const saved = setSideUnassignedArtilleryPoints(savedWithFormations(), 'allies', 6)
    const { wrapper } = await mountWith(saved)
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()

    const tile = () =>
      wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    const detailArtillery = () => detail(wrapper).find('[data-test="formation-artillery-control"]')
    await enterDetailEdit(wrapper)

    expect(detailArtillery().find('[data-test="formation-artillery-intrinsic"]').text()).toBe('2')
    expect(detailArtillery().find('[data-test="formation-artillery-total"]').text()).toBe('2')
    expect(detailArtillery().find('[data-test="formation-artillery-summary"]').text()).toBe(
      '+ 2 : 2',
    )
    expect(detailArtillery().find('[data-test="formation-artillery-pool"]').exists()).toBe(false)
    expect(
      detailArtillery().find('[data-test="formation-artillery-stepper"]').attributes('aria-label'),
    ).toBe('Artillery: Intrinsic 2, Assigned 0, Total 2, Pool 6')
    expect(detailArtillery().find('[data-test="formation-artillery-value"]').text()).toBe('0')
    expect(
      detailArtillery().find('[data-test="formation-artillery-decrease"]').attributes('disabled'),
    ).toBeDefined()
    expect(
      detailArtillery().find('[data-test="formation-artillery-increase"]').attributes('disabled'),
    ).toBeUndefined()
    expect(tile().find('[data-test="formation-tile-artillery-total"]').text()).toBe('2')
    expect(tile().find('[data-test="formation-tile-artillery-split"]').exists()).toBe(false)

    await detailArtillery().find('[data-test="formation-artillery-increase"]').trigger('click')
    await nextTick()
    expect(formationOf()?.assignedArtilleryPoints).toBe(1)
    expect(sideOf()?.unassignedArtilleryPoints).toBe(5)
    expect(detailArtillery().find('[data-test="formation-artillery-total"]').text()).toBe('3')
    expect(detailArtillery().find('[data-test="formation-artillery-summary"]').text()).toBe(
      '+ 2 : 3',
    )
    expect(
      detailArtillery().find('[data-test="formation-artillery-stepper"]').attributes('aria-label'),
    ).toBe('Artillery: Intrinsic 2, Assigned 1, Total 3, Pool 5')
    expect(tile().find('[data-test="formation-tile-artillery-total"]').text()).toBe('3')
    expect(tile().find('[data-test="formation-tile-artillery-split"]').exists()).toBe(false)

    for (let index = 0; index < 5; index++) {
      await detailArtillery().find('[data-test="formation-artillery-increase"]').trigger('click')
    }
    await nextTick()
    expect(formationOf()?.assignedArtilleryPoints).toBe(6)
    expect(sideOf()?.unassignedArtilleryPoints).toBe(0)
    expect(detailArtillery().find('[data-test="formation-artillery-intrinsic"]').text()).toBe('2')
    expect(detailArtillery().find('[data-test="formation-artillery-total"]').text()).toBe('8')
    expect(detailArtillery().find('[data-test="formation-artillery-summary"]').text()).toBe(
      '+ 2 : 8',
    )
    expect(detailArtillery().find('[data-test="formation-artillery-pool"]').exists()).toBe(false)
    expect(
      detailArtillery().find('[data-test="formation-artillery-stepper"]').attributes('aria-label'),
    ).toBe('Artillery: Intrinsic 2, Assigned 6, Total 8, Pool 0')
    expect(
      detailArtillery().find('[data-test="formation-artillery-increase"]').attributes('disabled'),
    ).toBeDefined()
    expect(tile().find('[data-test="formation-tile-artillery-total"]').text()).toBe('8')
    expect(tile().find('[data-test="formation-tile-artillery-split"]').exists()).toBe(false)
    await detailArtillery().find('[data-test="formation-artillery-increase"]').trigger('click')
    await nextTick()
    expect(formationOf()?.assignedArtilleryPoints).toBe(6)
    expect(sideOf()?.unassignedArtilleryPoints).toBe(0)

    for (let index = 0; index < 6; index++) {
      await detailArtillery().find('[data-test="formation-artillery-decrease"]').trigger('click')
    }
    await nextTick()
    expect(formationOf()?.assignedArtilleryPoints).toBe(0)
    expect(sideOf()?.unassignedArtilleryPoints).toBe(6)
    expect(detailArtillery().find('[data-test="formation-artillery-total"]').text()).toBe('2')
    expect(detailArtillery().find('[data-test="formation-artillery-summary"]').text()).toBe(
      '+ 2 : 2',
    )
    expect(
      detailArtillery().find('[data-test="formation-artillery-decrease"]').attributes('disabled'),
    ).toBeDefined()
    expect(tile().find('[data-test="formation-tile-artillery-total"]').text()).toBe('2')
    expect(tile().find('[data-test="formation-tile-artillery-split"]').exists()).toBe(false)
  })

  it('keeps the assigned artillery value display-only while pool stepper controls assignment', async () => {
    let saved = setSideUnassignedArtilleryPoints(savedWithFormations(), 'allies', 4)
    saved = assignArtilleryPointToFormation(saved, 'cca-4-arm-bde')
    saved = assignArtilleryPointToFormation(saved, 'cca-4-arm-bde')
    saved = assignArtilleryPointToFormation(saved, '35-inf-div')
    const { wrapper } = await mountWith(saved)
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()

    expect(sideOf()?.unassignedArtilleryPoints).toBe(1)
    expect(formationOf('cca-4-arm-bde')?.assignedArtilleryPoints).toBe(2)
    expect(formationOf('35-inf-div')?.assignedArtilleryPoints).toBe(1)
    await enterDetailEdit(wrapper)

    const value = detail(wrapper).find('[data-test="formation-artillery-value"]')
    expect(value.element.tagName).toBe('SPAN')
    expect(value.text()).toBe('2')
    expect(value.attributes('disabled')).toBeUndefined()
    expect(
      detail(wrapper)
        .find('[data-test="formation-artillery-stepper"]')
        .findAll('button')
        .map((button) => button.attributes('data-test')),
    ).toEqual(['formation-artillery-decrease', 'formation-artillery-increase'])

    await value.trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.assignedArtilleryPoints).toBe(2)
    expect(formationOf('35-inf-div')?.assignedArtilleryPoints).toBe(1)
    expect(sideOf()?.unassignedArtilleryPoints).toBe(1)
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)
  })

  it('moves a point indirectly through the pool and returns only removed formation assigned points to the pool', async () => {
    let saved = setSideUnassignedArtilleryPoints(savedWithFormations(), 'allies', 2)
    saved = assignArtilleryPointToFormation(saved, 'cca-4-arm-bde')
    saved = assignArtilleryPointToFormation(saved, 'cca-4-arm-bde')
    const { wrapper } = await mountWith(saved)
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await enterDetailEdit(wrapper)

    await detail(wrapper).find('[data-test="formation-artillery-decrease"]').trigger('click')
    await nextTick()
    expect(formationOf('cca-4-arm-bde')?.assignedArtilleryPoints).toBe(1)
    expect(sideOf()?.unassignedArtilleryPoints).toBe(1)

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="35-inf-div"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await enterDetailEdit(wrapper)
    await detail(wrapper).find('[data-test="formation-artillery-increase"]').trigger('click')
    await nextTick()
    expect(formationOf('35-inf-div')?.assignedArtilleryPoints).toBe(1)
    expect(sideOf()?.unassignedArtilleryPoints).toBe(0)
    expect(
      sideOf()?.formations.reduce((sum, formation) => sum + formation.assignedArtilleryPoints, 0),
    ).toBe(2)

    await detail(wrapper).find('[data-test="remove-formation"]').trigger('click')
    await nextTick()

    expect(formationOf('35-inf-div')).toBeUndefined()
    expect(formationOf('cca-4-arm-bde')?.assignedArtilleryPoints).toBe(1)
    // Only the removed formation's assigned point returns; its intrinsic artillery does not.
    expect(sideOf()?.unassignedArtilleryPoints).toBe(1)
    expect(sidePanel(wrapper, 'allies').find('[data-test="side-artillery-pool-note"]').text()).toContain(
      'Artillery pool: 1',
    )
    await openPoolSettings(wrapper)
    expect(poolFor(wrapper, 'allies').find('[data-test="artillery-pool-value"]').text()).toBe('1')
    expect(poolFor(wrapper, 'allies').find('[data-test="artillery-pool-total"]').text()).toContain(
      'Total 2',
    )
    await setSettingsOpen(wrapper, false)
    expect(
      wrapper
        .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-artillery-total"]')
        .text(),
    ).toBe('3')
    expect(
      wrapper
        .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-artillery-split"]')
        .exists(),
    ).toBe(false)
    expect(useFormationManagerStore().statusFor('core')).toBe('unsaved')
  })

  it('saves and reloads the side pool and formation artillery counts', async () => {
    const { wrapper } = await mountWith(savedWithFormations())
    await openPoolSettings(wrapper)
    for (let index = 0; index < 3; index++) {
      await poolFor(wrapper, 'allies').find('[data-test="artillery-pool-increase"]').trigger('click')
    }
    await setSettingsOpen(wrapper, false)
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await enterDetailEdit(wrapper)
    await detail(wrapper).find('[data-test="formation-artillery-increase"]').trigger('click')
    await detail(wrapper).find('[data-test="formation-artillery-increase"]').trigger('click')
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="35-inf-div"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await enterDetailEdit(wrapper)
    await detail(wrapper).find('[data-test="formation-artillery-increase"]').trigger('click')
    await nextTick()

    const store = useFormationManagerStore()
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('core')!) },
    })
    await wrapper.find('[data-test="formation-manager-save-button"]').trigger('click')
    await flushPromises()
    const writes = contentSource.writes('put')
    const savedContent = (writes[writes.length - 1]!.body as { content: unknown }).content as {
      sides: Array<{
        id: string
        unassignedArtilleryPoints: number
        formations: Array<{
          formationId: string
          assignedArtilleryPoints: number
          intrinsicArtillery?: number
        }>
      }>
    }
    expect(savedContent.sides[0]?.unassignedArtilleryPoints).toBe(0)
    expect(savedContent.sides[0]?.formations).toMatchObject([
      { formationId: 'cca-4-arm-bde', assignedArtilleryPoints: 2 },
      { formationId: '35-inf-div', assignedArtilleryPoints: 1 },
    ])
    expect(
      savedContent.sides[0]?.formations.every(
        (formation) => formation.intrinsicArtillery === undefined,
      ),
    ).toBe(true)
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    wrapper.unmount()

    const reloadPinia = createPinia()
    setActivePinia(reloadPinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent) },
    })
    const { wrapper: reloaded } = mountSurface({ pinia: reloadPinia })
    await flushPromises()

    expect(reloaded.find('[data-test="side-artillery-pool-note"]').exists()).toBe(false)
    await openPoolSettings(reloaded)
    expect(poolFor(reloaded, 'allies').find('[data-test="artillery-pool-value"]').text()).toBe('0')
    expect(poolFor(reloaded, 'allies').find('[data-test="artillery-pool-total"]').text()).toContain(
      'Total 3',
    )
    await setSettingsOpen(reloaded, false)
    expect(
      reloaded
        .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-artillery-total"]')
        .text(),
    ).toBe('4')
    expect(
      reloaded
        .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-artillery-split"]')
        .exists(),
    ).toBe(false)
    expect(
      reloaded
        .find('[data-test="formation-tile"][data-formation-id="35-inf-div"] [data-test="formation-tile-artillery-total"]')
        .text(),
    ).toBe('3')
    expect(
      reloaded
        .find('[data-test="formation-tile"][data-formation-id="35-inf-div"] [data-test="formation-tile-artillery-split"]')
        .exists(),
    ).toBe(false)
    expect(reloaded.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    reloaded.unmount()
  })

  it('renders pool controls in display settings and the side pool note keyboard-free in the shared modal at narrow widths', async () => {
    let saved = setSideUnassignedArtilleryPoints(savedWithFormations(), 'allies', 2)
    saved = assignArtilleryPointToFormation(saved, 'cca-4-arm-bde')
    const { wrapper } = await mountWith(saved, 1200)

    expect(wrapper.find('[data-test="formation-manager-modal"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="side-artillery-pool-note"]').text()).toContain(
      'Artillery pool: 1',
    )
    await openPoolSettings(wrapper)
    expect(wrapper.findAll('[data-test="artillery-pool"]')).toHaveLength(2)
    await poolFor(wrapper, 'allies').find('[data-test="artillery-pool-increase"]').trigger('click')
    await nextTick()
    expect(sideOf()?.unassignedArtilleryPoints).toBe(2)
    expect(wrapper.find('[data-test="side-artillery-pool-note"]').text()).toContain(
      'Artillery pool: 2',
    )
    await setSettingsOpen(wrapper, false)
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await enterDetailEdit(wrapper)
    const value = detail(wrapper).find('[data-test="formation-artillery-value"]')
    expect(value.element.tagName).toBe('SPAN')
    expect(value.text()).toBe('1')
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)
  })
})

describe('FormationManagerSurface — derived Dead Pool', () => {
  const roster = makeFormationRoster()

  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  function stateResource(content: unknown) {
    return {
      id: 'state1',
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function formationOf(formationId = 'cca-4-arm-bde') {
    return useFormationManagerStore()
      .documentFor('core')
      ?.sides.flatMap((side) => side.formations)
      .find((formation) => formation.formationId === formationId)
  }

  function independentOf(sideId = 'allies', unitId = '602-td-bn') {
    return useFormationManagerStore()
      .documentFor('core')
      ?.sides.find((side) => side.id === sideId)
      ?.independents.find((independent) => independent.unitId === unitId)
  }

  function savedWithFormations() {
    let saved = createEmptyFormationState(roster)
    saved = addFormationToState(saved, roster, 'cca-4-arm-bde')
    saved = addFormationToState(saved, roster, '35-inf-div')
    saved = addFormationToState(saved, roster, '11-pz-div')
    return saved
  }

  function deadPool(
    wrapper: ReturnType<typeof mountSurface>['wrapper'],
    sideId = 'allies',
  ) {
    return wrapper.find(`[data-test="dead-pool"][data-side-id="${sideId}"]`)
  }

  function deadPoolRow(
    wrapper: ReturnType<typeof mountSurface>['wrapper'],
    unitId: string,
    sideId = 'allies',
  ) {
    return deadPool(wrapper, sideId).find(
      `[data-test="dead-pool-row"][data-unit-id="${unitId}"]`,
    )
  }

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function mountWith(
    saved: ReturnType<typeof savedWithFormations>,
    width = 1600,
  ) {
    installViewportMatchMedia(width)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const mounted = mountSurface({ pinia })
    await flushPromises()
    return mounted
  }

  it('renders each side Dead Pool with unit name, origin, and steps for intrinsic and independent units', async () => {
    let saved = savedWithFormations()
    saved = setFormationUnitSteps(
      saved,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      roster.sides[0]!.formations[0]!,
    )
    saved = setFormationUnitSteps(
      saved,
      '35-inf-div',
      '1-137-inf-bn',
      0,
      roster.sides[0]!.formations[1]!,
    )
    saved = setIndependentUnitSteps(
      saved,
      'allies',
      '602-td-bn',
      0,
      roster.sides[0]!.independents[0]!,
    )
    saved = setIndependentUnitStatus(saved, 'allies', '602-td-bn', 'in_play')
    saved = setIndependentUnitSteps(
      saved,
      'germans',
      '959-sec-static-bn',
      0,
      roster.sides[1]!.independents[0]!,
    )
    saved = setIndependentUnitStatus(saved, 'germans', '959-sec-static-bn', 'in_play')
    const { wrapper } = await mountWith(saved)

    expect(deadPool(wrapper, 'allies').exists()).toBe(true)
    expect(deadPool(wrapper, 'germans').exists()).toBe(true)
    expect(deadPool(wrapper, 'allies').text()).toContain('Dead Pool')

    const intrinsicRow = deadPoolRow(wrapper, '10-arm-inf-bn')
    expect(intrinsicRow.exists()).toBe(true)
    expect(intrinsicRow.attributes('data-source')).toBe('intrinsic')
    expect(intrinsicRow.text()).toContain('10 Arm Inf Bn')
    expect(intrinsicRow.text()).toContain('CCA/4 Arm Bde')
    expect(intrinsicRow.find('[data-test="dead-pool-steps"]').text()).toContain('0')

    const secondIntrinsicRow = deadPoolRow(wrapper, '1-137-inf-bn')
    expect(secondIntrinsicRow.exists()).toBe(true)
    expect(secondIntrinsicRow.text()).toContain('1/137 Inf Bn')
    expect(secondIntrinsicRow.text()).toContain('35 Inf Div')

    const independentRow = deadPoolRow(wrapper, '602-td-bn')
    expect(independentRow.exists()).toBe(true)
    expect(independentRow.attributes('data-source')).toBe('independent')
    expect(independentRow.text()).toContain('602 TD Bn')
    expect(independentRow.text()).toContain('Independent')
    expect(independentRow.find('[data-test="dead-pool-steps"]').text()).toContain('0')

    const germanIndependentRow = deadPoolRow(wrapper, '959-sec-static-bn', 'germans')
    expect(germanIndependentRow.exists()).toBe(true)
    expect(germanIndependentRow.text()).toContain('959 Sec Static Bn')
    expect(germanIndependentRow.text()).toContain('Independent')
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)
  })

  it('opens the formation detail when clicking a dead intrinsic row without scrolling or entering edit mode', async () => {
    let saved = savedWithFormations()
    saved = setFormationUnitSteps(
      saved,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      roster.sides[0]!.formations[0]!,
    )
    const { wrapper } = await mountWith(saved)
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
    const store = useFormationManagerStore()

    await deadPoolRow(wrapper, '10-arm-inf-bn').trigger('click')
    await nextTick()

    expect(store.selectedFormationIdFor('core')).toBe('cca-4-arm-bde')
    const germansPane = wrapper.find('[data-test="formation-side-pane"][data-side-id="germans"]')
    const detail = germansPane.find('[data-test="formation-detail"]')
    expect(detail.exists()).toBe(true)
    expect(detail.attributes('data-formation-id')).toBe('cca-4-arm-bde')
    expect(detail.text()).toContain('CCA/4 Arm Bde')
    expect(detail.find('[data-test="formation-detail-edit-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(detail.find('[data-test="formation-waiting-section"]').exists()).toBe(false)
    expect(scrollIntoView).not.toHaveBeenCalled()

    await detail.find('[data-test="close-formation-detail"]').trigger('click')
    await nextTick()
    expect(store.selectedFormationIdFor('core')).toBeNull()

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    expect(store.selectedFormationIdFor('core')).toBe('cca-4-arm-bde')
    expect(
      wrapper
        .find('[data-test="formation-side-pane"][data-side-id="germans"] [data-test="formation-detail"]')
        .attributes('data-formation-id'),
    ).toBe('cca-4-arm-bde')
    expect(scrollIntoView).not.toHaveBeenCalled()
    scrollIntoView.mockRestore()
  })

  it('opens the assigned formation detail from a dead assigned independent row', async () => {
    let saved = savedWithFormations()
    saved = setIndependentUnitSteps(
      saved,
      'allies',
      '602-td-bn',
      0,
      roster.sides[0]!.independents[0]!,
    )
    saved = setIndependentUnitStatus(saved, 'allies', '602-td-bn', 'in_play')
    saved = assignIndependentUnitToFormation(
      saved,
      'allies',
      '602-td-bn',
      'cca-4-arm-bde',
      roster.sides[0]!.independents[0]!,
    )
    const { wrapper } = await mountWith(saved)

    const main = deadPoolRow(wrapper, '602-td-bn').find('[data-test="dead-pool-row-main"]')
    expect(main.attributes('aria-label')).toBe('Open 602 TD Bn in CCA/4 Arm Bde')
    expect(main.attributes('title')).toBe('Open 602 TD Bn in CCA/4 Arm Bde')
    expect(main.attributes('aria-label')).not.toContain('Independent')

    await deadPoolRow(wrapper, '602-td-bn').trigger('click')
    await nextTick()

    expect(useFormationManagerStore().selectedFormationIdFor('core')).toBe('cca-4-arm-bde')
    const detail = wrapper.find('[data-test="formation-detail"]')
    expect(detail.exists()).toBe(true)
    expect(detail.attributes('data-formation-id')).toBe('cca-4-arm-bde')
    expect(
      detail.find('[data-test="formation-unit-row"][data-unit-id="602-td-bn"]').exists(),
    ).toBe(true)
  })

  it('isolates the +1 restore action from row navigation and restores exactly one step', async () => {
    let saved = savedWithFormations()
    saved = setFormationUnitSteps(
      saved,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      roster.sides[0]!.formations[0]!,
    )
    const { wrapper } = await mountWith(saved)
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')

    await deadPoolRow(wrapper, '10-arm-inf-bn').find('[data-test="dead-pool-restore"]').trigger('click')
    await nextTick()

    expect(formationOf()?.units[0]?.steps).toBe(1)
    expect(useFormationManagerStore().selectedFormationIdFor('core')).toBeNull()
    expect(wrapper.find('[data-test="formation-detail"]').exists()).toBe(false)
    expect(scrollIntoView).not.toHaveBeenCalled()
    scrollIntoView.mockRestore()
  })

  it('keeps unassigned dead independents non-clickable while leaving restore available', async () => {
    let saved = savedWithFormations()
    saved = setIndependentUnitSteps(
      saved,
      'allies',
      '602-td-bn',
      0,
      roster.sides[0]!.independents[0]!,
    )
    saved = setIndependentUnitStatus(saved, 'allies', '602-td-bn', 'in_play')
    const { wrapper } = await mountWith(saved)

    const row = deadPoolRow(wrapper, '602-td-bn')
    expect(row.exists()).toBe(true)
    expect(row.attributes('data-clickable')).toBe('false')
    expect(row.classes()).not.toContain('cursor-pointer')
    expect(row.attributes('role')).toBeUndefined()
    expect(row.attributes('tabindex')).toBeUndefined()
    const main = row.find('[data-test="dead-pool-row-main"]')
    expect(main.element.tagName).toBe('DIV')
    expect(main.attributes('role')).toBeUndefined()
    expect(main.attributes('tabindex')).toBeUndefined()
    expect(row.findAll('button')).toHaveLength(1)

    await row.trigger('click')
    await nextTick()
    expect(useFormationManagerStore().selectedFormationIdFor('core')).toBeNull()
    expect(wrapper.find('[data-test="formation-detail"]').exists()).toBe(false)

    await row.find('[data-test="dead-pool-restore"]').trigger('click')
    await nextTick()
    expect(independentOf()?.steps).toBe(1)
    expect(useFormationManagerStore().selectedFormationIdFor('core')).toBeNull()
    expect(deadPoolRow(wrapper, '602-td-bn').exists()).toBe(false)
  })

  it('makes navigable dead pool rows keyboard accessible with Enter and Space', async () => {
    let saved = savedWithFormations()
    saved = setFormationUnitSteps(
      saved,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      roster.sides[0]!.formations[0]!,
    )
    const { wrapper } = await mountWith(saved)
    const store = useFormationManagerStore()
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')

    const row = deadPoolRow(wrapper, '10-arm-inf-bn')
    expect(row.attributes('data-clickable')).toBe('true')
    expect(row.classes()).toContain('cursor-pointer')
    const main = row.find('[data-test="dead-pool-row-main"]')
    expect(main.element.tagName).toBe('BUTTON')
    expect(main.attributes('type')).toBe('button')
    expect(main.attributes('aria-label')).toContain('10 Arm Inf Bn')
    expect(main.attributes('aria-label')).toContain('CCA/4 Arm Bde')
    expect(main.attributes('title')).toBe('Open 10 Arm Inf Bn in CCA/4 Arm Bde')

    await main.trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(store.selectedFormationIdFor('core')).toBe('cca-4-arm-bde')
    const detail = wrapper.find('[data-test="formation-detail"]')
    expect(detail.exists()).toBe(true)
    expect(detail.find('[data-test="formation-waiting-section"]').exists()).toBe(false)
    expect(scrollIntoView).not.toHaveBeenCalled()

    await detail.find('[data-test="close-formation-detail"]').trigger('click')
    await nextTick()
    expect(store.selectedFormationIdFor('core')).toBeNull()

    await deadPoolRow(wrapper, '10-arm-inf-bn').trigger('keydown', { key: ' ' })
    await nextTick()
    expect(store.selectedFormationIdFor('core')).toBe('cca-4-arm-bde')
    expect(wrapper.find('[data-test="formation-detail"]').exists()).toBe(true)
    expect(scrollIntoView).not.toHaveBeenCalled()
    scrollIntoView.mockRestore()
  })

  it('updates the Dead Pool immediately as steps reach zero and restores units above zero', async () => {
    const { wrapper } = await mountWith(savedWithFormations())
    const alliesDeadPool = () => deadPool(wrapper, 'allies')
    expect(alliesDeadPool().find('[data-test="dead-pool-empty"]').exists()).toBe(true)
    expect(deadPool(wrapper, 'germans').find('[data-test="dead-pool-empty"]').exists()).toBe(true)

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()

    const intrinsicRow = () =>
      wrapper
        .find('[data-test="formation-detail"]')
        .find('[data-test="formation-unit-row"][data-unit-id="10-arm-inf-bn"]')
    for (let index = 0; index < 4; index++) {
      await intrinsicRow().find('[data-test="unit-step-decrease"]').trigger('click')
      await nextTick()
    }
    expect(formationOf()?.units[0]?.steps).toBe(0)
    expect(useFormationManagerStore().statusFor('core')).toBe('unsaved')

    const deadIntrinsic = deadPoolRow(wrapper, '10-arm-inf-bn')
    expect(deadIntrinsic.exists()).toBe(true)
    expect(deadIntrinsic.text()).toContain('10 Arm Inf Bn')
    expect(deadIntrinsic.text()).toContain('CCA/4 Arm Bde')
    expect(alliesDeadPool().find('[data-test="dead-pool-empty"]').exists()).toBe(false)
    const restore = deadIntrinsic.find('[data-test="dead-pool-restore"]')
    expect(restore.element.tagName).toBe('BUTTON')
    expect(restore.attributes('aria-label')).toBe('Restore one step to 10 Arm Inf Bn')

    await restore.trigger('click')
    await nextTick()
    expect(formationOf()?.units[0]?.steps).toBe(1)
    expect(deadPoolRow(wrapper, '10-arm-inf-bn').exists()).toBe(false)
    expect(alliesDeadPool().find('[data-test="dead-pool-empty"]').exists()).toBe(true)
    expect(useFormationManagerStore().statusFor('core')).toBe('unsaved')

    const independentSection = wrapper.find(
      '[data-test="independent-section"][data-side-id="allies"]',
    )
    await independentSection
      .find('[data-test="independent-unit-row"][data-unit-id="602-td-bn"] [data-test="independent-unit-move-into-play"]')
      .trigger('click')
    await nextTick()
    for (let index = 0; index < 3; index++) {
      await independentSection
        .find('[data-test="independent-unit-row"][data-unit-id="602-td-bn"] [data-test="unit-step-decrease"]')
        .trigger('click')
      await nextTick()
    }
    expect(independentOf()?.steps).toBe(0)
    expect(deadPoolRow(wrapper, '602-td-bn').exists()).toBe(true)
    expect(deadPoolRow(wrapper, '602-td-bn').text()).toContain('Independent')

    await independentSection
      .find('[data-test="independent-unit-row"][data-unit-id="602-td-bn"] [data-test="unit-step-increase"]')
      .trigger('click')
    await nextTick()
    expect(independentOf()?.steps).toBe(1)
    expect(deadPoolRow(wrapper, '602-td-bn').exists()).toBe(false)
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)
  })

  it('excludes waiting dead units and includes them only while in play', async () => {
    let saved = savedWithFormations()
    saved = setFormationUnitSteps(
      saved,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      roster.sides[0]!.formations[0]!,
    )
    saved = setFormationUnitStatus(
      saved,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      'waiting',
      roster.sides[0]!.formations[0]!,
    )
    saved = setIndependentUnitSteps(
      saved,
      'allies',
      '602-td-bn',
      0,
      roster.sides[0]!.independents[0]!,
    )
    const { wrapper } = await mountWith(saved)

    expect(deadPoolRow(wrapper, '10-arm-inf-bn').exists()).toBe(false)
    expect(deadPoolRow(wrapper, '602-td-bn').exists()).toBe(false)
    expect(deadPool(wrapper, 'allies').find('[data-test="dead-pool-empty"]').exists()).toBe(true)

    await wrapper
      .find('[data-test="independent-section"][data-side-id="allies"] [data-test="independent-unit-row"][data-unit-id="602-td-bn"] [data-test="independent-unit-move-into-play"]')
      .trigger('click')
    await nextTick()
    expect(deadPoolRow(wrapper, '602-td-bn').exists()).toBe(true)
    expect(deadPoolRow(wrapper, '10-arm-inf-bn').exists()).toBe(false)

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    const detail = wrapper.find('[data-test="formation-detail"]')
    await detail.find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    await nextTick()
    const waitingRow = detail.find(
      '[data-test="formation-waiting-row"][data-unit-id="10-arm-inf-bn"]',
    )
    expect(waitingRow.exists()).toBe(true)
    await waitingRow.find('[data-test="formation-unit-move-into-play"]').trigger('click')
    await nextTick()
    expect(deadPoolRow(wrapper, '10-arm-inf-bn').exists()).toBe(true)

    await detail
      .find('[data-test="formation-unit-row"][data-unit-id="10-arm-inf-bn"] [data-test="formation-unit-move-to-waiting"]')
      .trigger('click')
    await nextTick()
    expect(deadPoolRow(wrapper, '10-arm-inf-bn').exists()).toBe(false)
    expect(deadPoolRow(wrapper, '602-td-bn').exists()).toBe(true)
  })

  it('removes intrinsic dead entries with a removed formation and keeps dead independents as Independent', async () => {
    let saved = savedWithFormations()
    saved = setFormationUnitSteps(
      saved,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      roster.sides[0]!.formations[0]!,
    )
    saved = setIndependentUnitSteps(
      saved,
      'allies',
      '602-td-bn',
      0,
      roster.sides[0]!.independents[0]!,
    )
    saved = setIndependentUnitStatus(saved, 'allies', '602-td-bn', 'in_play')
    saved = assignIndependentUnitToFormation(
      saved,
      'allies',
      '602-td-bn',
      'cca-4-arm-bde',
      roster.sides[0]!.independents[0]!,
    )
    const { wrapper } = await mountWith(saved)

    expect(deadPoolRow(wrapper, '10-arm-inf-bn').exists()).toBe(true)
    expect(deadPoolRow(wrapper, '602-td-bn').exists()).toBe(true)

    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="formation-detail"] [data-test="remove-formation"]').trigger('click')
    await nextTick()

    expect(formationOf('cca-4-arm-bde')).toBeUndefined()
    expect(deadPoolRow(wrapper, '10-arm-inf-bn').exists()).toBe(false)
    const survived = deadPoolRow(wrapper, '602-td-bn')
    expect(survived.exists()).toBe(true)
    expect(survived.text()).toContain('Independent')
    expect(survived.find('[data-test="dead-pool-steps"]').text()).toContain('0')
    expect(independentOf()).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 0,
      assignedFormationId: null,
    })
  })

  it('saves and reloads the Dead Pool solely through unit state', async () => {
    let saved = savedWithFormations()
    saved = setFormationUnitSteps(
      saved,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      roster.sides[0]!.formations[0]!,
    )
    saved = setIndependentUnitSteps(
      saved,
      'allies',
      '602-td-bn',
      0,
      roster.sides[0]!.independents[0]!,
    )
    saved = setIndependentUnitStatus(saved, 'allies', '602-td-bn', 'in_play')
    const { wrapper } = await mountWith(saved)

    expect(deadPoolRow(wrapper, '10-arm-inf-bn').exists()).toBe(true)
    expect(deadPoolRow(wrapper, '602-td-bn').exists()).toBe(true)

    const store = useFormationManagerStore()
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('core')!) },
    })
    await wrapper.find('[data-test="formation-manager-save-button"]').trigger('click')
    await flushPromises()
    const writes = contentSource.writes('put')
    const savedContent = (writes[writes.length - 1]!.body as { content: unknown }).content
    expect(JSON.stringify(savedContent)).not.toContain('deadPool')
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    wrapper.unmount()

    const reloadPinia = createPinia()
    setActivePinia(reloadPinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent) },
    })
    const { wrapper: reloaded } = mountSurface({ pinia: reloadPinia })
    await flushPromises()

    expect(deadPoolRow(reloaded, '10-arm-inf-bn').text()).toContain('CCA/4 Arm Bde')
    expect(deadPoolRow(reloaded, '10-arm-inf-bn').find('[data-test="dead-pool-steps"]').text()).toContain('0')
    expect(deadPoolRow(reloaded, '602-td-bn').text()).toContain('Independent')
    expect(reloaded.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
  })

  it('renders Dead Pool rows and keyboard-free restore controls in the shared modal at narrow widths', async () => {
    let saved = savedWithFormations()
    saved = setFormationUnitSteps(
      saved,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      roster.sides[0]!.formations[0]!,
    )
    const { wrapper } = await mountWith(saved, 1200)

    expect(wrapper.find('[data-test="formation-manager-modal"]').exists()).toBe(true)
    expect(deadPool(wrapper, 'allies').exists()).toBe(true)
    const row = deadPoolRow(wrapper, '10-arm-inf-bn')
    expect(row.exists()).toBe(true)
    const restore = row.find('[data-test="dead-pool-restore"]')
    expect(restore.attributes('aria-label')).toContain('10 Arm Inf Bn')
    expect(restore.attributes('title')).toContain('10 Arm Inf Bn')
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)

    await restore.trigger('click')
    await nextTick()
    expect(formationOf()?.units[0]?.steps).toBe(1)
    expect(deadPoolRow(wrapper, '10-arm-inf-bn').exists()).toBe(false)
  })
})

describe('FormationManagerSurface — embedded roster snapshot', () => {
  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  it('renders and saves using the loaded snapshot instead of the active module roster', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.reset()
    useOnline().online.value = true
    const activeRoster = makeFormationRoster()
    const savedRoster = makeFormationRoster()
    savedRoster.id = 'saved-roster'
    savedRoster.name = 'Saved Snapshot'
    savedRoster.sides[0]!.formations[0]!.name = 'Snapshot CCA'
    savedRoster.sides[0]!.formations[0]!.units[0]!.steps = 5
    const saved = addFormationToState(
      createEmptyFormationState(savedRoster),
      savedRoster,
      'cca-4-arm-bde',
    )
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: {
        data: {
          id: 'state1',
          name: 'Arracourt',
          content: saved,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
      },
    })

    const { wrapper } = mountSurface({ pinia, roster: activeRoster })
    await flushPromises()

    expect(wrapper.find('[data-test="formation-manager-panel-title"]').text()).toBe('Saved Snapshot')
    const tile = wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    expect(tile.text()).toContain('Snapshot CCA')
    expect(tile.find('[data-test="formation-tile-step-bar"]').attributes('aria-label')).toBe(
      '8 of 8 steps remaining',
    )

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: {
        data: {
          id: 'state1',
          name: 'Arracourt',
          content: saved,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
      },
    })
    await wrapper.find('[data-test="formation-manager-save-button"]').trigger('click')
    await flushPromises()
    const body = contentSource.writes('put')[0]!.body as {
      name: string
      content: { version: number; roster: { id: string } }
    }
    expect(body.name).toBe('Saved Snapshot')
    expect(body.content.version).toBe(3)
    expect(body.content.roster.id).toBe('saved-roster')
    wrapper.unmount()
  })
})

describe('FormationManagerSurface — folders and summary headers', () => {
  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  function stateResource(content: unknown) {
    return {
      id: 'state1',
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function savedWithFolders() {
    const roster = makeFormationRoster()
    let saved = createEmptyFormationState(roster)
    saved = addFormationToState(saved, roster, 'cca-4-arm-bde')
    saved = addFormationToState(saved, roster, '35-inf-div')
    saved = createFormationFolder(saved, 'allies', 'Reserve')
    saved = createFormationFolder(saved, 'allies', 'Spearhead')
    saved = createFormationFolder(saved, 'allies', 'Empty')
    saved = setFormationFolder(saved, 'cca-4-arm-bde', 'Spearhead')
    saved = setFormationFolder(saved, '35-inf-div', 'Spearhead')
    return { roster, saved }
  }

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function mountWith(
    saved: ReturnType<typeof createEmptyFormationState>,
    roster = makeFormationRoster(),
    width = 1600,
  ) {
    installViewportMatchMedia(width)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const mounted = mountSurface({ pinia, roster })
    await flushPromises()
    return mounted
  }

  function sidePanel(
    wrapper: ReturnType<typeof mountSurface>['wrapper'],
    sideId = 'allies',
  ) {
    return wrapper.find(`[data-test="formation-side-panel"][data-side-id="${sideId}"]`)
  }

  function folderSection(
    wrapper: ReturnType<typeof mountSurface>['wrapper'],
    folder: string,
    sideId = 'allies',
  ) {
    return sidePanel(wrapper, sideId).find(
      `[data-test="formation-folder-section"][data-folder="${folder}"]`,
    )
  }

  it('sections tiles by alphabetical folder order with Unfiled last, sorts naturally inside sections, and shows empty folders', async () => {
    const { roster, saved } = savedWithFolders()
    const { wrapper } = await mountWith(saved, roster)
    const allies = sidePanel(wrapper)

    const sections = allies.findAll('[data-test="formation-folder-section"]')
    expect(sections.map((section) => section.attributes('data-folder'))).toEqual([
      'Empty',
      'Reserve',
      'Spearhead',
      '',
    ])
    expect(sections.map((section) => section.find('[data-test="folder-name"]').text())).toEqual([
      'Empty',
      'Reserve',
      'Spearhead',
      'Unfiled',
    ])
    expect(
      folderSection(wrapper, 'Spearhead')
        .findAll('[data-test="formation-tile"]')
        .map((tile) => tile.attributes('data-formation-id')),
    ).toEqual(['35-inf-div', 'cca-4-arm-bde'])
    expect(folderSection(wrapper, 'Empty').find('[data-test="folder-empty"]').exists()).toBe(true)
    expect(folderSection(wrapper, 'Reserve').findAll('[data-test="formation-tile"]')).toHaveLength(0)
    expect(folderSection(wrapper, '').findAll('[data-test="formation-tile"]')).toHaveLength(0)
    expect(allies.find('[data-test="independent-section"]').exists()).toBe(true)
    expect(folderSection(wrapper, 'Spearhead').find('[data-test="independent-section"]').exists()).toBe(
      false,
    )
    expect(allies.find('[data-test="dead-pool"]').exists()).toBe(true)
  })

  it('shows formations directly without an Unfiled folder container when no folders exist', async () => {
    const roster = makeFormationRoster()
    const saved = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
    const { wrapper } = await mountWith(saved, roster)
    const allies = sidePanel(wrapper)

    expect(allies.find('[data-test="formation-folder-section"]').exists()).toBe(false)
    expect(allies.find('[data-test="folder-header"]').exists()).toBe(false)
    expect(
      allies
        .find('[data-test="formation-list"]')
        .findAll('[data-test="formation-tile"]')
        .map((tile) => tile.attributes('data-formation-id')),
    ).toEqual(['cca-4-arm-bde'])
  })

  it('creates folders from the side panel with validation and marks the state unsaved', async () => {
    const roster = makeFormationRoster()
    let saved = createEmptyFormationState(roster)
    saved = addFormationToState(saved, roster, 'cca-4-arm-bde')
    const { wrapper } = await mountWith(saved, roster)
    const store = useFormationManagerStore()
    const dialog = () => wrapper.find('[data-test="folder-name-dialog"]')

    expect(store.statusFor('core')).toBe('saved')
    await sidePanel(wrapper).find('[data-test="create-folder-button"]').trigger('click')
    await nextTick()
    expect(dialog().exists()).toBe(true)

    await dialog().find('[data-test="folder-name-input"]').setValue('   ')
    await dialog().find('[data-test="folder-name-save"]').trigger('click')
    await nextTick()
    expect(dialog().find('[data-test="folder-name-error"]').text()).toContain('empty')
    expect(store.documentFor('core')?.sides[0]?.folders).toEqual([])

    await dialog().find('[data-test="folder-name-input"]').setValue('  Reserve  ')
    await dialog().find('[data-test="folder-name-save"]').trigger('click')
    await nextTick()
    expect(dialog().exists()).toBe(false)
    expect(store.documentFor('core')?.sides[0]?.folders).toEqual(['Reserve'])
    expect(store.getModuleState('core')?.dirty).toBe(true)
    expect(store.statusFor('core')).toBe('unsaved')
    expect(folderSection(wrapper, 'Reserve').exists()).toBe(true)

    await sidePanel(wrapper).find('[data-test="create-folder-button"]').trigger('click')
    await nextTick()
    await dialog().find('[data-test="folder-name-input"]').setValue('Reserve')
    await dialog().find('[data-test="folder-name-save"]').trigger('click')
    await nextTick()
    expect(dialog().find('[data-test="folder-name-error"]').text()).toContain('already exists')
    expect(dialog().exists()).toBe(true)
    expect(store.documentFor('core')?.sides[0]?.folders).toEqual(['Reserve'])

    await dialog().find('[data-test="folder-name-cancel"]').trigger('click')
    await nextTick()
    expect(dialog().exists()).toBe(false)
  })

  it('renames folders, validates conflicts, and updates formation memberships', async () => {
    const { roster, saved } = savedWithFolders()
    const { wrapper } = await mountWith(saved, roster)
    const store = useFormationManagerStore()
    const dialog = () => wrapper.find('[data-test="folder-name-dialog"]')
    const renameButton = (folder: string) =>
      folderSection(wrapper, folder).find('[data-test="folder-rename-button"]')

    await renameButton('Spearhead').trigger('click')
    await nextTick()
    expect(dialog().find('[data-test="folder-name-input"]').element).toHaveProperty(
      'value',
      'Spearhead',
    )

    await dialog().find('[data-test="folder-name-input"]').setValue('   ')
    await dialog().find('[data-test="folder-name-save"]').trigger('click')
    await nextTick()
    expect(dialog().find('[data-test="folder-name-error"]').text()).toContain('empty')

    await dialog().find('[data-test="folder-name-input"]').setValue('Reserve')
    await dialog().find('[data-test="folder-name-save"]').trigger('click')
    await nextTick()
    expect(dialog().find('[data-test="folder-name-error"]').text()).toContain('already exists')
    expect(store.documentFor('core')?.sides[0]?.folders).toEqual([
      'Reserve',
      'Spearhead',
      'Empty',
    ])

    await dialog().find('[data-test="folder-name-input"]').setValue('Spearhead')
    await dialog().find('[data-test="folder-name-save"]').trigger('click')
    await nextTick()
    expect(dialog().exists()).toBe(false)
    expect(store.getModuleState('core')?.dirty).toBe(false)

    await renameButton('Spearhead').trigger('click')
    await nextTick()
    await dialog().find('[data-test="folder-name-input"]').setValue('  Line  ')
    await dialog().find('[data-test="folder-name-save"]').trigger('click')
    await nextTick()

    expect(dialog().exists()).toBe(false)
    expect(store.documentFor('core')?.sides[0]?.folders).toEqual(['Reserve', 'Line', 'Empty'])
    expect(
      store.documentFor('core')?.sides[0]?.formations.map((formation) => formation.folder),
    ).toEqual(['Line', 'Line'])
    expect(store.getModuleState('core')?.dirty).toBe(true)
    expect(folderSection(wrapper, 'Line').findAll('[data-test="formation-tile"]')).toHaveLength(2)
    expect(folderSection(wrapper, 'Spearhead').exists()).toBe(false)
  })

  it('deletes folders after confirmation, moving member formations to Unfiled', async () => {
    const { roster, saved } = savedWithFolders()
    const { wrapper } = await mountWith(saved, roster)
    const store = useFormationManagerStore()
    const shortcuts = useShortcutStore()
    const deleteButton = (folder: string) =>
      folderSection(wrapper, folder).find('[data-test="folder-delete-button"]')
    const deleteDialog = () => wrapper.find('[data-test="folder-delete-dialog"]')

    expect(shortcuts.modalCount).toBe(0)
    await deleteButton('Spearhead').trigger('click')
    await nextTick()
    expect(deleteDialog().exists()).toBe(true)
    expect(shortcuts.modalCount).toBe(1)
    expect(deleteDialog().text()).toContain('Spearhead')
    expect(deleteDialog().text()).toContain('2 formations')

    await deleteDialog().find('[data-test="folder-delete-cancel"]').trigger('click')
    await nextTick()
    expect(deleteDialog().exists()).toBe(false)
    expect(shortcuts.modalCount).toBe(0)
    expect(store.documentFor('core')?.sides[0]?.folders).toEqual([
      'Reserve',
      'Spearhead',
      'Empty',
    ])
    expect(store.getModuleState('core')?.dirty).toBe(false)

    await deleteButton('Spearhead').trigger('click')
    await nextTick()
    expect(shortcuts.modalCount).toBe(1)
    await deleteDialog().find('[data-test="folder-delete-confirm"]').trigger('click')
    await nextTick()

    expect(deleteDialog().exists()).toBe(false)
    expect(shortcuts.modalCount).toBe(0)
    expect(store.documentFor('core')?.sides[0]?.folders).toEqual(['Reserve', 'Empty'])
    expect(
      store.documentFor('core')?.sides[0]?.formations.map((formation) => formation.folder),
    ).toEqual([null, null])
    expect(store.getModuleState('core')?.dirty).toBe(true)
    expect(
      folderSection(wrapper, '')
        .findAll('[data-test="formation-tile"]')
        .map((tile) => tile.attributes('data-formation-id')),
    ).toEqual(['35-inf-div', 'cca-4-arm-bde'])
    expect(folderSection(wrapper, 'Spearhead').exists()).toBe(false)

    await deleteButton('Empty').trigger('click')
    await nextTick()
    expect(shortcuts.modalCount).toBe(1)
    expect(deleteDialog().text()).toContain('empty folder')
    await deleteDialog().find('[data-test="folder-delete-confirm"]').trigger('click')
    await nextTick()
    expect(shortcuts.modalCount).toBe(0)
    expect(store.documentFor('core')?.sides[0]?.folders).toEqual(['Reserve'])
  })

  it('assigns formations to folders and Unfiled through the tile picker', async () => {
    const { roster, saved } = savedWithFolders()
    const { wrapper } = await mountWith(saved, roster)
    const store = useFormationManagerStore()
    const dialog = () => wrapper.find('[data-test="folder-assignment-dialog"]')
    const ccaTile = () =>
      wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')

    expect(ccaTile().find('[data-test="formation-tile-folder"]').exists()).toBe(false)
    expect(ccaTile().text()).not.toContain('Spearhead')
    expect(ccaTile().text()).not.toContain('Unfiled')
    const assignButton = ccaTile().find('[data-test="formation-tile-folder-assign"]')
    expect(assignButton.exists()).toBe(true)
    expect(assignButton.classes()).toContain('h-7')
    expect(assignButton.classes()).toContain('w-7')
    expect(assignButton.classes()).toContain('absolute')
    expect(assignButton.classes()).toContain('right-1')
    expect(assignButton.classes()).toContain('top-1')
    expect(
      ccaTile().find('[data-test="formation-tile-select"] [data-test="formation-tile-folder-assign"]').exists(),
    ).toBe(false)
    expect(assignButton.attributes('aria-label')).toContain('CCA/4 Arm Bde')
    expect(assignButton.attributes('title')).toContain('CCA/4 Arm Bde')
    await assignButton.trigger('click')
    await nextTick()

    expect(dialog().exists()).toBe(true)
    expect(store.selectedFormationIdFor('core')).toBeNull()
    expect(wrapper.find('[data-test="formation-detail"]').exists()).toBe(false)
    const options = dialog().findAll('[data-test="folder-assignment-option"]')
    expect(options.map((option) => option.attributes('data-folder'))).toEqual([
      'Empty',
      'Reserve',
      'Spearhead',
      '',
    ])
    expect(options[2]?.attributes('aria-pressed')).toBe('true')
    expect(options[0]?.attributes('aria-label')).toContain('CCA/4 Arm Bde')

    await dialog().find('[data-test="folder-assignment-option"][data-folder="Reserve"]').trigger(
      'click',
    )
    await nextTick()
    expect(dialog().exists()).toBe(false)
    expect(
      store
        .documentFor('core')
        ?.sides[0]?.formations.find((formation) => formation.formationId === 'cca-4-arm-bde')
        ?.folder,
    ).toBe('Reserve')
    expect(
      folderSection(wrapper, 'Reserve')
        .findAll('[data-test="formation-tile"]')
        .map((tile) => tile.attributes('data-formation-id')),
    ).toEqual(['cca-4-arm-bde'])
    expect(ccaTile().find('[data-test="formation-tile-folder"]').exists()).toBe(false)
    expect(ccaTile().text()).not.toContain('Reserve')
    expect(ccaTile().text()).not.toContain('Unfiled')
    expect(store.getModuleState('core')?.dirty).toBe(true)
    expect(store.selectedFormationIdFor('core')).toBeNull()

    await ccaTile().find('[data-test="formation-tile-folder-assign"]').trigger('click')
    await nextTick()
    expect(store.selectedFormationIdFor('core')).toBeNull()
    await dialog().find('[data-test="folder-assignment-option"][data-folder=""]').trigger('click')
    await nextTick()
    expect(
      store
        .documentFor('core')
        ?.sides[0]?.formations.find((formation) => formation.formationId === 'cca-4-arm-bde')
        ?.folder,
    ).toBeNull()
    expect(
      folderSection(wrapper, '')
        .findAll('[data-test="formation-tile"]')
        .map((tile) => tile.attributes('data-formation-id')),
    ).toEqual(['cca-4-arm-bde'])
    expect(
      folderSection(wrapper, 'Spearhead')
        .findAll('[data-test="formation-tile"]')
        .map((tile) => tile.attributes('data-formation-id')),
    ).toEqual(['35-inf-div'])
    expect(ccaTile().find('[data-test="formation-tile-folder"]').exists()).toBe(false)
    expect(ccaTile().text()).not.toContain('Unfiled')
    expect(ccaTile().text()).not.toContain('Reserve')
  })

  it('shows folder and side summary counts including assigned in-play independents and updates live', async () => {
    const roster = makeFormationRoster()
    let saved = createEmptyFormationState(roster)
    saved = addFormationToState(saved, roster, 'cca-4-arm-bde')
    saved = addFormationToState(saved, roster, '35-inf-div')
    saved = createFormationFolder(saved, 'allies', 'Spearhead')
    saved = setFormationFolder(saved, 'cca-4-arm-bde', 'Spearhead')
    saved = setFormationFolder(saved, '35-inf-div', 'Spearhead')
    saved = setIndependentUnitStatus(saved, 'allies', '602-td-bn', 'in_play')
    const { wrapper } = await mountWith(saved, roster)
    const summary = () =>
      folderSection(wrapper, 'Spearhead').find('[data-test="folder-summary"]').text()
    const sideTotals = () =>
      sidePanel(wrapper).find('[data-test="formation-side-totals"]').text()

    expect(summary()).toBe('2 fm · 3 units')
    expect(summary()).not.toContain('AV')
    expect(sideTotals()).toBe('2 fm · 3 u · 3/3 AV · 10/10')
    expect(sideTotals()).not.toContain('Non-AV')
    expect(folderSection(wrapper, '').find('[data-test="folder-summary"]').text()).toBe(
      '0 fm · 0 units',
    )

    const independentRow = sidePanel(wrapper).find(
      '[data-test="independent-unit-row"][data-unit-id="602-td-bn"]',
    )
    await independentRow.find('[data-test="independent-unit-assign"]').trigger('click')
    await nextTick()
    await wrapper
      .find('[data-test="independent-assignment-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')
    await nextTick()

    expect(summary()).toBe('2 fm · 4 units')
    expect(sideTotals()).toBe('2 fm · 4 u · 6/6 AV · 10/10')

    await folderSection(wrapper, 'Spearhead')
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-select"]')
      .trigger('click')
    await nextTick()
    const detail = () => wrapper.find('[data-test="formation-detail"]')
    await detail()
      .find('[data-test="formation-unit-row"][data-unit-id="37-arm-bn"] [data-test="unit-step-decrease"]')
      .trigger('click')
    await nextTick()
    expect(summary()).toBe('2 fm · 4 units')
    expect(sideTotals()).toBe('2 fm · 4 u · 5/6 AV · 10/10')

    await sidePanel(wrapper)
      .find('[data-test="independent-unit-row"][data-unit-id="602-td-bn"] [data-test="independent-unit-move-to-waiting"]')
      .trigger('click')
    await nextTick()
    expect(summary()).toBe('2 fm · 3 units')
    expect(sideTotals()).toBe('2 fm · 3 u · 2/3 AV · 10/10')
  })

  it('uses singular units and invariant fm/u abbreviations in side totals and folder summaries', async () => {
    const roster = makeFormationRoster()
    let saved = addFormationToState(
      createEmptyFormationState(roster),
      roster,
      'cca-4-arm-bde',
    )
    saved = createFormationFolder(saved, 'allies', 'Reserve')
    saved = setFormationUnitStatus(
      saved,
      'cca-4-arm-bde',
      '37-arm-bn',
      'waiting',
      roster.sides[0]!.formations[0]!,
    )
    const { wrapper } = await mountWith(saved, roster)
    const sideTotals = sidePanel(wrapper).find('[data-test="formation-side-totals"]')
    const sideTotalsLabel =
      '1 formation, 1 unit, AV 0 of 0 steps, Non-AV 4 of 4 steps'

    expect(sideTotals.text()).toBe('1 fm · 1 u · 0/0 AV · 4/4')
    expect(sideTotals.attributes('aria-label')).toBe(sideTotalsLabel)
    expect(sideTotals.attributes('title')).toBe(sideTotalsLabel)

    const unfiled = folderSection(wrapper, '')
    expect(unfiled.find('[data-test="folder-name"]').text()).toBe('Unfiled')
    const unfiledSummary = unfiled.find('[data-test="folder-summary"]')
    expect(unfiledSummary.text()).toBe('1 fm · 1 unit')
    expect(unfiledSummary.text()).not.toContain('AV')
    expect(unfiledSummary.text()).not.toContain('Non-AV')
  })

  it('renders compact summary container-query hooks on side and folder headers without changing the card grid', async () => {
    const roster = makeFormationRoster()
    let saved = createEmptyFormationState(roster)
    saved = addFormationToState(saved, roster, 'cca-4-arm-bde')
    saved = createFormationFolder(saved, 'allies', 'Spearhead')
    saved = setFormationFolder(saved, 'cca-4-arm-bde', 'Spearhead')
    const { wrapper } = await mountWith(saved, roster)
    const allies = sidePanel(wrapper)

    const sideHeader = allies.find('[data-test="formation-side-header"]')
    const sideTotals = allies.find('[data-test="formation-side-totals"]')
    expect(sideHeader.classes()).toContain('@container/side-header')
    expect(sideTotals.classes()).toContain('hidden')
    expect(sideTotals.classes()).toContain('@min-[220px]/side-header:inline')

    for (const folder of ['Spearhead', '']) {
      const section = folderSection(wrapper, folder)
      const header = section.find('[data-test="folder-header"]')
      const summary = section.find('[data-test="folder-summary"]')
      expect(header.classes()).toContain('@container/folder-header')
      expect(summary.classes()).toContain('hidden')
      expect(summary.classes()).toContain('@min-[220px]/folder-header:inline')
    }

    const grid = folderSection(wrapper, 'Spearhead').find('[data-test="formation-list"]')
    expect(grid.classes()).toContain('grid-cols-[repeat(auto-fill,minmax(140px,1fr))]')
  })

  it('saves and reloads folder operations including empty folders and memberships', async () => {
    const roster = makeFormationRoster()
    let saved = createEmptyFormationState(roster)
    saved = addFormationToState(saved, roster, 'cca-4-arm-bde')
    saved = addFormationToState(saved, roster, '35-inf-div')
    const { wrapper } = await mountWith(saved, roster)
    const store = useFormationManagerStore()
    const dialog = () => wrapper.find('[data-test="folder-name-dialog"]')

    for (const name of ['Reserve', 'Empty']) {
      await sidePanel(wrapper).find('[data-test="create-folder-button"]').trigger('click')
      await nextTick()
      await dialog().find('[data-test="folder-name-input"]').setValue(name)
      await dialog().find('[data-test="folder-name-save"]').trigger('click')
      await nextTick()
    }
    await wrapper
      .find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-folder-assign"]')
      .trigger('click')
    await nextTick()
    await wrapper
      .find('[data-test="folder-assignment-option"][data-folder="Reserve"]')
      .trigger('click')
    await nextTick()

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('core')!) },
    })
    await wrapper.find('[data-test="formation-manager-save-button"]').trigger('click')
    await flushPromises()
    const writes = contentSource.writes('put')
    const savedContent = (
      writes[writes.length - 1]!.body as {
        content: ReturnType<typeof createEmptyFormationState>
      }
    ).content
    expect(savedContent.sides[0]?.folders).toEqual(['Reserve', 'Empty'])
    expect(
      savedContent.sides[0]?.formations.find((formation) => formation.formationId === 'cca-4-arm-bde')
        ?.folder,
    ).toBe('Reserve')
    expect(
      savedContent.sides[0]?.formations.find((formation) => formation.formationId === '35-inf-div')
        ?.folder,
    ).toBeNull()
    expect(wrapper.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    wrapper.unmount()

    const { wrapper: reloaded } = await mountWith(savedContent, roster)
    expect(
      sidePanel(reloaded)
        .findAll('[data-test="formation-folder-section"]')
        .map((section) => section.attributes('data-folder')),
    ).toEqual(['Empty', 'Reserve', ''])
    expect(
      folderSection(reloaded, 'Reserve')
        .findAll('[data-test="formation-tile"]')
        .map((tile) => tile.attributes('data-formation-id')),
    ).toEqual(['cca-4-arm-bde'])
    expect(folderSection(reloaded, 'Empty').find('[data-test="folder-empty"]').exists()).toBe(true)
    expect(
      folderSection(reloaded, '')
        .findAll('[data-test="formation-tile"]')
        .map((tile) => tile.attributes('data-formation-id')),
    ).toEqual(['35-inf-div'])
    expect(reloaded.find('[data-test="formation-manager-save-status"]').text()).toContain('Saved')
    reloaded.unmount()
  })

  it('collapses and expands folder sections including Unfiled with device-local persistence', async () => {
    const { roster, saved } = savedWithFolders()
    const { wrapper } = await mountWith(saved, roster)
    const toggle = (folder: string) =>
      folderSection(wrapper, folder).find('[data-test="folder-collapse-toggle"]')

    expect(toggle('Spearhead').attributes('aria-expanded')).toBe('true')
    expect(folderSection(wrapper, 'Spearhead').findAll('[data-test="formation-tile"]')).toHaveLength(2)

    await toggle('Spearhead').trigger('click')
    expect(toggle('Spearhead').attributes('aria-expanded')).toBe('false')
    expect(folderSection(wrapper, 'Spearhead').findAll('[data-test="formation-tile"]')).toHaveLength(0)
    await toggle('').trigger('click')
    expect(toggle('').attributes('aria-expanded')).toBe('false')

    const store = useFormationManagerStore()
    expect(store.getModuleState('core')?.dirty).toBe(false)
    expect(store.documentFor('core')?.sides[0]?.folders).toEqual(['Reserve', 'Spearhead', 'Empty'])
    expect(localStorage.length).toBeGreaterThan(0)
    wrapper.unmount()

    const { wrapper: remounted } = await mountWith(saved, roster)
    const remountedToggle = (folder: string) =>
      folderSection(remounted, folder).find('[data-test="folder-collapse-toggle"]')
    expect(remountedToggle('Spearhead').attributes('aria-expanded')).toBe('false')
    expect(
      folderSection(remounted, 'Spearhead').findAll('[data-test="formation-tile"]'),
    ).toHaveLength(0)
    expect(remountedToggle('').attributes('aria-expanded')).toBe('false')
    expect(remountedToggle('Reserve').attributes('aria-expanded')).toBe('true')

    await remountedToggle('Spearhead').trigger('click')
    expect(remountedToggle('Spearhead').attributes('aria-expanded')).toBe('true')
    expect(
      folderSection(remounted, 'Spearhead').findAll('[data-test="formation-tile"]'),
    ).toHaveLength(2)
  })
})

describe('FormationManagerSurface — compact formation cards and Support types', () => {
  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  function stateResource(content: unknown) {
    return {
      id: 'state1',
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function mountWith(
    saved: ReturnType<typeof createEmptyFormationState>,
    roster = makeFormationRoster(),
  ) {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const mounted = mountSurface({ pinia, roster })
    await flushPromises()
    return mounted
  }

  it('shows separate AV/Non-AV counts, label-free pip rows, a nowrap scrollable status row, and no folder footer', async () => {
    const roster = makeFormationRoster()
    let saved = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
    saved = setFormationFatigue(saved, 'cca-4-arm-bde', 2)
    saved = setFormationPreparedDefense(saved, 'cca-4-arm-bde', true)
    saved = setFormationMsrBlockedLevel(saved, 'cca-4-arm-bde', 1)
    saved = setFormationDone(saved, 'cca-4-arm-bde', true)
    saved = setSideUnassignedArtilleryPoints(saved, 'allies', 3)
    saved = assignArtilleryPointToFormation(saved, 'cca-4-arm-bde')
    const { wrapper } = await mountWith(saved, roster)
    const tile = wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')

    expect(tile.find('[data-test="formation-tile-counts"]').text()).toBe(
      'AV 3/3 · Non-AV 4/4',
    )
    expect(tile.find('[data-test="formation-tile-counts"]').text()).not.toContain('7 / 7')
    expect(tile.text()).not.toContain('7 / 7')

    const stepBar = tile.find('[data-test="formation-tile-step-bar"]')
    expect(stepBar.findAll('[data-test="formation-step-line"]')).toHaveLength(2)
    const avLine = stepBar.find('[data-test="formation-step-line"][data-step-line="av"]')
    const nonAvLine = stepBar.find('[data-test="formation-step-line"][data-step-line="non-av"]')
    expect(avLine.find('[data-test="formation-step-line-label"]').exists()).toBe(false)
    expect(avLine.find('[data-test="formation-step-line-count"]').exists()).toBe(false)
    expect(nonAvLine.find('[data-test="formation-step-line-label"]').exists()).toBe(false)
    expect(nonAvLine.find('[data-test="formation-step-line-count"]').exists()).toBe(false)
    expect(avLine.find('[role="img"]').attributes('aria-label')).toBe(
      'AV: 3 of 3 steps remaining',
    )
    expect(nonAvLine.find('[role="img"]').attributes('aria-label')).toBe(
      'Non-AV: 4 of 4 steps remaining',
    )

    const status = tile.find('[data-test="formation-tile-status"]')
    expect(status.exists()).toBe(true)
    expect(status.classes()).toContain('flex-nowrap')
    expect(status.classes()).toContain('overflow-x-auto')
    expect(status.classes()).not.toContain('flex-wrap')
    expect(
      status
        .findAll(
          '[data-test="formation-tile-fatigue"], [data-test="formation-tile-prepared-defense"], [data-test="formation-tile-artillery"], [data-test="formation-tile-msr"]',
        )
        .map((pill) => pill.attributes('data-test')),
    ).toEqual([
      'formation-tile-fatigue',
      'formation-tile-prepared-defense',
      'formation-tile-artillery',
      'formation-tile-msr',
    ])
    const doneCheck = tile.find(
      '[data-test="formation-tile-select"] [data-test="formation-tile-done"]',
    )
    expect(doneCheck.exists()).toBe(true)
    expect(doneCheck.attributes('aria-label')).toBe('Done')
    expect(status.find('[data-test="formation-tile-done"]').exists()).toBe(false)
    expect(tile.find('[data-test="formation-tile-artillery-total"]').text()).toBe('3')
    expect(tile.find('[data-test="formation-tile-artillery-split"]').exists()).toBe(false)
    expect(tile.find('[data-test="formation-tile-support"]').exists()).toBe(false)
    expect(tile.find('[data-test="formation-tile-support-types"]').exists()).toBe(false)

    expect(tile.find('[data-test="formation-tile-folder"]').exists()).toBe(false)
    expect(tile.text()).not.toContain('Unfiled')
    const folderButton = tile.find('[data-test="formation-tile-folder-assign"]')
    expect(folderButton.exists()).toBe(true)
    expect(folderButton.classes()).toContain('h-7')
    expect(folderButton.classes()).toContain('w-7')
    expect(folderButton.classes()).toContain('absolute')
    expect(folderButton.classes()).toContain('right-1')
    expect(folderButton.classes()).toContain('top-1')
    expect(
      tile.find('[data-test="formation-tile-select"] [data-test="formation-tile-folder-assign"]').exists(),
    ).toBe(false)
  })

  it('underlines the formation name from Support unit types including assigned independents and renders no Support text line', async () => {
    const roster = makeFormationRosterWithSupportRules()
    roster.sides[0]!.formations[0]!.units[1]!.supportType = 'standOff'
    let saved = addFormationToState(
      createEmptyFormationState(roster),
      roster,
      'cca-4-arm-bde',
    )
    saved = setIndependentUnitStatus(saved, 'allies', 'support-only-ind', 'in_play')
    saved = setIndependentUnitStatus(saved, 'allies', '602-td-bn', 'in_play')
    const supportOnlyIndependent = roster.sides[0]!.independents.find(
      (unit) => unit.id === 'support-only-ind',
    )!
    const tdIndependent = roster.sides[0]!.independents.find(
      (unit) => unit.id === '602-td-bn',
    )!
    saved = assignIndependentUnitToFormation(
      saved,
      'allies',
      'support-only-ind',
      'cca-4-arm-bde',
      supportOnlyIndependent,
    )
    saved = assignIndependentUnitToFormation(
      saved,
      'allies',
      '602-td-bn',
      'cca-4-arm-bde',
      tdIndependent,
    )
    saved = setFormationSupportUnitIds(
      saved,
      'cca-4-arm-bde',
      ['37-arm-bn', '602-td-bn', 'support-only-ind'],
      roster.sides[0]!,
    )

    const { wrapper } = await mountWith(saved, roster)
    const tile = wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')

    expect(tile.find('[data-test="formation-tile-support-types"]').exists()).toBe(false)
    expect(tile.text()).not.toContain('Support:')
    const nameUnderline = tile.find('[data-test="formation-tile-name-underline"]')
    expect(nameUnderline.exists()).toBe(true)
    expect(nameUnderline.attributes('data-support-type')).toBe('red')
    expect(nameUnderline.classes()).toContain('bg-red-500')
    expect(tile.find('[data-test="formation-tile-support"]').exists()).toBe(false)
  })

  it('shows the artillery pill with 0 usable points whenever Artillery display is enabled', async () => {
    const roster = makeFormationRoster()
    roster.sides[0]!.formations[0]!.intrinsicArtillery = 0
    const saved = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
    const { wrapper } = await mountWith(saved, roster)
    const tile = wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]')
    const artillery = tile.find('[data-test="formation-tile-artillery"]')

    expect(artillery.exists()).toBe(true)
    expect(artillery.find('[data-test="formation-tile-artillery-total"]').text()).toBe('0')
    expect(artillery.attributes('title')).toBe('Artillery 0 usable')
    expect(artillery.attributes('aria-label')).toBe('Artillery 0 usable')
  })

  it('underlines the formation name using Support precedence Red, Stand-Off, Limited', async () => {
    const roster = makeFormationRoster()
    roster.sides[0]!.formations[0]!.units[1]!.supportType = 'standOff'
    let standOffSaved = addFormationToState(
      createEmptyFormationState(roster),
      roster,
      'cca-4-arm-bde',
    )
    standOffSaved = setFormationSupportUnitIds(
      standOffSaved,
      'cca-4-arm-bde',
      ['37-arm-bn'],
      roster.sides[0]!,
    )
    const { wrapper: standOffWrapper } = await mountWith(standOffSaved, roster)
    const standOffUnderline = standOffWrapper.find(
      '[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-name-underline"]',
    )
    expect(standOffUnderline.attributes('data-support-type')).toBe('standOff')
    expect(standOffUnderline.classes()).toContain('bg-black')
    expect(standOffUnderline.classes()).toContain('ring-1')
    expect(standOffUnderline.classes()).toContain('ring-white')
    standOffWrapper.unmount()

    const limitedRoster = makeFormationRoster()
    limitedRoster.sides[0]!.formations[0]!.units[1]!.supportType = 'limited'
    let limitedSaved = addFormationToState(
      createEmptyFormationState(limitedRoster),
      limitedRoster,
      'cca-4-arm-bde',
    )
    limitedSaved = setFormationSupportUnitIds(
      limitedSaved,
      'cca-4-arm-bde',
      ['37-arm-bn'],
      limitedRoster.sides[0]!,
    )
    const { wrapper: limitedWrapper } = await mountWith(limitedSaved, limitedRoster)
    const limitedUnderline = limitedWrapper.find(
      '[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"] [data-test="formation-tile-name-underline"]',
    )
    expect(limitedUnderline.attributes('data-support-type')).toBe('limited')
    expect(limitedUnderline.classes()).toContain('bg-white')
  })
})

describe('FormationManagerSurface — display visibility preferences', () => {
  function login(): void {
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function stateUrl(moduleId = 'core'): string {
    return `/systems/sys1/modules/${moduleId}/formation-manager-state`
  }

  function stateResource(content: unknown) {
    return {
      id: 'state1',
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function formationOf(formationId = 'cca-4-arm-bde') {
    return useFormationManagerStore()
      .documentFor('core')
      ?.sides.flatMap((side) => side.formations)
      .find((formation) => formation.formationId === formationId)
  }

  function savedMarkedState() {
    const roster = makeFormationRoster()
    let saved = createEmptyFormationState(roster)
    saved = addFormationToState(saved, roster, 'cca-4-arm-bde')
    saved = addFormationToState(saved, roster, '11-pz-div')
    saved = setFormationFatigue(saved, 'cca-4-arm-bde', 3)
    saved = setFormationPreparedDefense(saved, 'cca-4-arm-bde', true)
    saved = setFormationMsrBlockedLevel(saved, 'cca-4-arm-bde', 1)
    saved = setFormationDone(saved, 'cca-4-arm-bde', true)
    saved = setFormationDone(saved, '11-pz-div', true)
    saved = setSideUnassignedArtilleryPoints(saved, 'allies', 3)
    saved = assignArtilleryPointToFormation(saved, 'cca-4-arm-bde')
    return { roster, saved }
  }

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function mountWith(
    saved: ReturnType<typeof createEmptyFormationState>,
    roster = makeFormationRoster(),
    options: { moduleId?: string; width?: number } = {},
  ) {
    installViewportMatchMedia(options.width ?? 1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    login()
    const moduleId = options.moduleId ?? 'core'
    contentSource.respondTo('get', stateUrl(moduleId), {
      ok: true,
      data: { data: stateResource(saved) },
    })
    const mounted = mountSurface({ pinia, roster, moduleId })
    await flushPromises()
    return mounted
  }

  function openDisplaySettings(wrapper: ReturnType<typeof mountSurface>['wrapper']) {
    const trigger = wrapper.find('[data-test="formation-display-settings-trigger"]')
    if (trigger.attributes('aria-expanded') !== 'true') {
      return trigger.trigger('click')
    }
    return Promise.resolve()
  }

  async function toggleDisplay(
    wrapper: ReturnType<typeof mountSurface>['wrapper'],
    key: string,
  ) {
    await openDisplaySettings(wrapper)
    await wrapper.find(`[data-test="formation-display-toggle-${key}"]`).trigger('click')
    await nextTick()
  }

  function tile(wrapper: ReturnType<typeof mountSurface>['wrapper'], formationId: string) {
    return wrapper.find(`[data-test="formation-tile"][data-formation-id="${formationId}"]`)
  }

  function storedMarkerSnapshot() {
    return {
      fatigue: formationOf()?.fatigue,
      preparedDefense: formationOf()?.preparedDefense,
      msrBlockedLevel: formationOf()?.msrBlockedLevel,
      done: formationOf()?.done,
      assignedArtilleryPoints: formationOf()?.assignedArtilleryPoints,
      sidePool: useFormationManagerStore().documentFor('core')?.sides[0]
        ?.unassignedArtilleryPoints,
      germanDone: formationOf('11-pz-div')?.done,
    }
  }

  it('offers default-visible display toggles in the header, persists them device-locally, and excludes them from saved state', async () => {
    const { roster, saved } = savedMarkedState()
    const { wrapper } = await mountWith(saved, roster)
    const store = useFormationManagerStore()
    const trigger = wrapper.find('[data-test="formation-display-settings-trigger"]')
    expect(trigger.exists()).toBe(true)
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[data-test="formation-display-settings-popover"]').exists()).toBe(false)

    await trigger.trigger('click')
    const popover = () => wrapper.find('[data-test="formation-display-settings-popover"]')
    expect(popover().exists()).toBe(true)
    expect(popover().attributes('role')).toBe('dialog')
    expect(popover().findAll('input, select, textarea')).toHaveLength(0)

    const options = [
      ['fatigue', 'Fatigue'],
      ['artillery', 'Artillery'],
      ['msr', 'MSR'],
      ['preparedDefense', 'Prepared Defense'],
      ['done', 'Done'],
    ] as const
    for (const [key, label] of options) {
      const toggle = popover().find(`[data-test="formation-display-toggle-${key}"]`)
      expect(toggle.exists()).toBe(true)
      expect(toggle.attributes('aria-pressed')).toBe('true')
      expect(toggle.attributes('aria-label')).toContain(label)
      expect(toggle.attributes('title')).toBeTruthy()
      expect(toggle.text()).toContain(label)
    }

    await popover().find('[data-test="formation-display-toggle-done"]').trigger('click')
    expect(
      popover().find('[data-test="formation-display-toggle-done"]').attributes('aria-pressed'),
    ).toBe('false')
    expect(store.getModuleState('core')?.dirty).toBe(false)
    expect(store.statusFor('core')).toBe('saved')
    expect(
      JSON.parse(localStorage.getItem(FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY) ?? 'null'),
    ).toEqual({
      fatigue: true,
      artillery: true,
      msr: true,
      preparedDefense: true,
      done: false,
    })
    expect(store.documentFor('core')).toEqual(saved)
    expect(JSON.stringify(store.documentFor('core'))).not.toContain('displayPreferences')

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('core')!) },
    })
    await wrapper.find('[data-test="formation-manager-save-button"]').trigger('click')
    await flushPromises()
    const writes = contentSource.writes('put')
    const savedContent = (writes[writes.length - 1]!.body as { content: unknown }).content
    expect(savedContent).toEqual(store.documentFor('core'))
    expect(JSON.stringify(savedContent)).not.toContain('displayPreferences')
    wrapper.unmount()

    const { wrapper: remounted } = await mountWith(saved, roster, { moduleId: 'mod2' })
    await openDisplaySettings(remounted)
    expect(
      remounted.find('[data-test="formation-display-toggle-done"]').attributes('aria-pressed'),
    ).toBe('false')
    expect(
      remounted.find('[data-test="formation-display-toggle-fatigue"]').attributes('aria-pressed'),
    ).toBe('true')
    remounted.unmount()
  })

  it('falls back to default all-visible preferences when device-local storage is malformed', async () => {
    localStorage.setItem(FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY, '{not valid json')
    const { roster, saved } = savedMarkedState()
    const { wrapper } = await mountWith(saved, roster)

    expect(tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-fatigue"]').text()).toBe(
      'Fat-3',
    )
    expect(
      tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-prepared-defense"]').exists(),
    ).toBe(true)
    expect(tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-artillery"]').exists()).toBe(
      true,
    )
    expect(tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-msr"]').exists()).toBe(true)
    expect(tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-done"]').exists()).toBe(true)
    expect(tile(wrapper, 'cca-4-arm-bde').classes()).toContain('brightness-50')
    expect(wrapper.find('[data-test="formation-manager-clear-done"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-test="side-artillery-pool-note"]')).toHaveLength(1)
    expect(wrapper.find('[data-test="side-artillery-pool-note"][data-side-id="allies"]').text()).toContain(
      'Artillery pool: 2',
    )
    expect(wrapper.findAll('[data-test="artillery-pool"]')).toHaveLength(0)

    await openDisplaySettings(wrapper)
    expect(wrapper.findAll('[data-test="artillery-pool"]')).toHaveLength(2)
    for (const key of ['fatigue', 'artillery', 'msr', 'preparedDefense', 'done']) {
      expect(
        wrapper
          .find(`[data-test="formation-display-toggle-${key}"]`)
          .attributes('aria-pressed'),
      ).toBe('true')
    }
  })

  it('hides and restores each marker category badge and detail control while preserving stored values', async () => {
    const { roster, saved } = savedMarkedState()
    const { wrapper } = await mountWith(saved, roster)
    const store = useFormationManagerStore()
    const detail = () => wrapper.find('[data-test="formation-detail"]')

    await tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-select"]').trigger('click')
    await nextTick()

    const initialSnapshot = storedMarkerSnapshot()
    expect(initialSnapshot).toEqual({
      fatigue: 3,
      preparedDefense: true,
      msrBlockedLevel: 1,
      done: true,
      assignedArtilleryPoints: 1,
      sidePool: 2,
      germanDone: true,
    })
    expect(tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-fatigue"]').text()).toBe(
      'Fat-3',
    )
    expect(
      tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-prepared-defense"]').exists(),
    ).toBe(true)
    expect(
      tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-artillery-total"]').text(),
    ).toBe('3')
    expect(tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-msr"]').text()).toBe(
      'MSR1',
    )
    expect(tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-done"]').exists()).toBe(
      true,
    )
    expect(tile(wrapper, 'cca-4-arm-bde').classes()).toContain('brightness-50')
    expect(detail().find('[data-test="formation-fatigue-value"]').exists()).toBe(true)
    expect(detail().find('[data-test="formation-prepared-defense"]').exists()).toBe(true)
    expect(detail().find('[data-test="formation-msr-cycle"]').exists()).toBe(true)
    expect(detail().find('[data-test="formation-done-toggle"]').exists()).toBe(true)
    expect(detail().find('[data-test="formation-artillery-compact"]').exists()).toBe(true)
    expect(detail().find('[data-test="formation-artillery-control"]').exists()).toBe(false)

    const categories: { key: string; tileSelectors: string[]; detailSelectors: string[] }[] = [
      {
        key: 'fatigue',
        tileSelectors: ['formation-tile-fatigue'],
        detailSelectors: [
          'formation-fatigue-decrease',
          'formation-fatigue-value',
          'formation-fatigue-increase',
        ],
      },
      {
        key: 'artillery',
        tileSelectors: ['formation-tile-artillery'],
        detailSelectors: ['formation-artillery-compact'],
      },
      {
        key: 'msr',
        tileSelectors: ['formation-tile-msr'],
        detailSelectors: ['formation-msr-cycle'],
      },
      {
        key: 'preparedDefense',
        tileSelectors: ['formation-tile-prepared-defense'],
        detailSelectors: ['formation-prepared-defense'],
      },
      {
        key: 'done',
        tileSelectors: ['formation-tile-done'],
        detailSelectors: ['formation-done-toggle'],
      },
    ]

    for (const category of categories) {
      await toggleDisplay(wrapper, category.key)

      for (const selector of category.tileSelectors) {
        expect(tile(wrapper, 'cca-4-arm-bde').find(`[data-test="${selector}"]`).exists()).toBe(
          false,
        )
      }
      for (const selector of category.detailSelectors) {
        expect(detail().find(`[data-test="${selector}"]`).exists()).toBe(false)
      }
      expect(tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-step-bar"]').exists()).toBe(
        true,
      )
      expect(detail().find('[data-test="formation-support-open-picker"]').exists()).toBe(true)
      expect(detail().find('[data-test="formation-unit-row"]').exists()).toBe(true)
      expect(storedMarkerSnapshot()).toEqual(initialSnapshot)
      expect(store.getModuleState('core')?.dirty).toBe(false)
      expect(store.statusFor('core')).toBe('saved')

      await toggleDisplay(wrapper, category.key)

      for (const selector of category.tileSelectors) {
        expect(tile(wrapper, 'cca-4-arm-bde').find(`[data-test="${selector}"]`).exists()).toBe(
          true,
        )
      }
      for (const selector of category.detailSelectors) {
        expect(detail().find(`[data-test="${selector}"]`).exists()).toBe(true)
      }
      expect(storedMarkerSnapshot()).toEqual(initialSnapshot)
    }

    expect(tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-fatigue"]').text()).toBe(
      'Fat-3',
    )
    expect(detail().find('[data-test="formation-fatigue-value"]').text()).toContain('Fat-3')
    expect(detail().find('[data-test="formation-prepared-defense"]').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(detail().find('[data-test="formation-msr-cycle"]').attributes('data-msr-level')).toBe('1')
    expect(detail().find('[data-test="formation-done-toggle"]').attributes('aria-pressed')).toBe(
      'true',
    )
    await detail().find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    await nextTick()
    expect(detail().find('[data-test="formation-artillery-intrinsic"]').text()).toBe('2')
    expect(detail().find('[data-test="formation-artillery-total"]').text()).toBe('3')
    expect(detail().find('[data-test="formation-artillery-summary"]').text()).toBe('+ 2 : 3')
    expect(detail().find('[data-test="formation-artillery-value"]').text()).toBe('1')
    expect(detail().find('[data-test="formation-artillery-pool"]').exists()).toBe(false)

    for (const category of categories) {
      await toggleDisplay(wrapper, category.key)
    }
    expect(wrapper.find('[data-test="formation-markers"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-artillery-control"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-manager-clear-done"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-support-open-picker"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-unit-row"]').exists()).toBe(true)
    expect(tile(wrapper, 'cca-4-arm-bde').find('[data-test="formation-tile-step-bar"]').exists()).toBe(
      true,
    )
    expect(storedMarkerSnapshot()).toEqual(initialSnapshot)

    for (const category of categories) {
      await toggleDisplay(wrapper, category.key)
    }
    expect(wrapper.find('[data-test="formation-markers"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-artillery-control"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-manager-clear-done"]').exists()).toBe(true)
    expect(storedMarkerSnapshot()).toEqual(initialSnapshot)
  })

  it('hides side artillery pool notes, gear-menu pool controls, both Done badges and Clear Done plus dimming while preserving values', async () => {
    const { roster, saved } = savedMarkedState()
    const { wrapper } = await mountWith(saved, roster)
    const store = useFormationManagerStore()
    const pools = () => wrapper.findAll('[data-test="artillery-pool"]')
    const notes = () => wrapper.findAll('[data-test="side-artillery-pool-note"]')
    const alliesTile = () => tile(wrapper, 'cca-4-arm-bde')
    const germanTile = () => tile(wrapper, '11-pz-div')

    expect(pools()).toHaveLength(0)
    expect(notes()).toHaveLength(1)
    expect(notes()[0]!.attributes('data-side-id')).toBe('allies')
    expect(notes()[0]!.text()).toContain('Artillery pool: 2')
    expect(alliesTile().find('[data-test="formation-tile-artillery-total"]').text()).toBe('3')
    expect(germanTile().find('[data-test="formation-tile-artillery-total"]').text()).toBe('2')
    expect(alliesTile().find('[data-test="formation-tile-done"]').exists()).toBe(true)
    expect(germanTile().find('[data-test="formation-tile-done"]').exists()).toBe(true)
    expect(alliesTile().classes()).toContain('brightness-50')
    expect(germanTile().classes()).toContain('brightness-50')
    expect(wrapper.find('[data-test="formation-manager-clear-done"]').exists()).toBe(true)

    await toggleDisplay(wrapper, 'artillery')
    expect(pools()).toHaveLength(0)
    expect(notes()).toHaveLength(0)
    expect(alliesTile().find('[data-test="formation-tile-artillery"]').exists()).toBe(false)
    expect(germanTile().find('[data-test="formation-tile-artillery"]').exists()).toBe(false)
    expect(storedMarkerSnapshot().assignedArtilleryPoints).toBe(1)
    expect(storedMarkerSnapshot().sidePool).toBe(2)
    expect(store.documentFor('core')?.sides[1]?.unassignedArtilleryPoints).toBe(0)
    expect(store.getModuleState('core')?.dirty).toBe(false)

    await toggleDisplay(wrapper, 'done')
    expect(alliesTile().find('[data-test="formation-tile-done"]').exists()).toBe(false)
    expect(germanTile().find('[data-test="formation-tile-done"]').exists()).toBe(false)
    expect(alliesTile().classes()).not.toContain('brightness-50')
    expect(germanTile().classes()).not.toContain('brightness-50')
    expect(wrapper.find('[data-test="formation-manager-clear-done"]').exists()).toBe(false)
    expect(storedMarkerSnapshot().done).toBe(true)
    expect(storedMarkerSnapshot().germanDone).toBe(true)
    expect(store.getModuleState('core')?.dirty).toBe(false)

    await toggleDisplay(wrapper, 'done')
    await toggleDisplay(wrapper, 'artillery')

    expect(pools()).toHaveLength(2)
    expect(notes()).toHaveLength(1)
    expect(
      wrapper
        .find('[data-test="artillery-pool"][data-side-id="allies"] [data-test="artillery-pool-value"]')
        .text(),
    ).toBe('2')
    expect(
      wrapper
        .find('[data-test="artillery-pool"][data-side-id="germans"] [data-test="artillery-pool-value"]')
        .text(),
    ).toBe('0')
    expect(alliesTile().find('[data-test="formation-tile-artillery-total"]').text()).toBe('3')
    expect(germanTile().find('[data-test="formation-tile-artillery-total"]').text()).toBe('2')
    expect(alliesTile().find('[data-test="formation-tile-done"]').exists()).toBe(true)
    expect(germanTile().find('[data-test="formation-tile-done"]').exists()).toBe(true)
    expect(alliesTile().classes()).toContain('brightness-50')
    expect(germanTile().classes()).toContain('brightness-50')
    expect(wrapper.find('[data-test="formation-manager-clear-done"]').exists()).toBe(true)
    expect(storedMarkerSnapshot()).toEqual({
      fatigue: 3,
      preparedDefense: true,
      msrBlockedLevel: 1,
      done: true,
      assignedArtilleryPoints: 1,
      sidePool: 2,
      germanDone: true,
    })
  })
})
