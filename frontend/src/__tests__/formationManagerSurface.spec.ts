import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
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

import FormationManagerSurface from '@/components/formations/FormationManagerSurface.vue'
import SystemView from '@/views/SystemView.vue'
import { addFormationToState, createEmptyFormationState } from '@/lib/formationState'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useAuthStore } from '@/stores/auth'
import { useContentStore } from '@/stores/content'
import { useFormationManagerStore } from '@/stores/formationManager'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'
import {
  contentSource,
  makeGameDatum,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import { makeFormationDatum, makeFormationRoster } from './helpers/formationFixtures'
import type { FormationRoster } from '@/types/formation'
import type { GameDatum } from '@/types/domain'

function mountSurface(options: {
  pinia?: Pinia
  open?: boolean
  roster?: FormationRoster
  moduleId?: string
  systemId?: string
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
        stubs: { ...dialogStubs() },
      },
    },
  )
  return { wrapper, open, roster, moduleId, systemId, pinia }
}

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

  it('adds a roster formation with its intrinsic units seeded at roster steps and removes it', async () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()
    const store = useFormationManagerStore()

    await wrapper
      .find('[data-test="add-formation-button"][data-side-id="allies"]')
      .trigger('click')

    const options = wrapper.findAll('[data-test="add-formation-option"]')
    expect(options.map((option) => option.attributes('data-formation-id'))).toEqual([
      'cca-4-arm-bde',
      '35-inf-div',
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
    expect(tile.text()).toContain('7')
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

    await detail.find('[data-test="remove-formation"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="formation-tile"][data-formation-id="cca-4-arm-bde"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-detail"]').exists()).toBe(false)
    expect(store.documentFor('core')?.sides[0]?.formations).toEqual([])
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
    await wrapper
      .find('[data-test="table-picker-item"][data-table-slug="ambush"]')
      .trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(true)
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
          content: expect.objectContaining({ version: 1 }),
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
          version: 1,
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
