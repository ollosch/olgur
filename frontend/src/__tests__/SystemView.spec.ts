import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

const mockGet = vi.fn()
const mockPut = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    put: mockPut,
    del: vi.fn(),
    patch: vi.fn(),
    loading: mockLoading,
  })),
}))

const cacheMock = vi.hoisted(() => ({
  getCachedContent: vi.fn(),
  getCachedSystem: vi.fn(),
  getCachedManifest: vi.fn(),
  isCached: vi.fn(),
  refreshIfStale: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => cacheMock),
}))

import SystemView from '@/views/SystemView.vue'
import RuleDetailView from '@/views/RuleDetailView.vue'
import RulePopupOverlay from '@/components/RulePopupOverlay.vue'
import IndexTab from '@/components/systems/IndexTab.vue'
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
import { dialogStubs } from './helpers/dialogStubs'
import { useContentStore } from '@/stores/content'
import { useGameDataModalStore } from '@/stores/gameDataModal'
import { useInteractionStore } from '@/stores/interaction'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useMembershipStore } from '@/stores/membership'
import { useSopPlaceholderStore } from '@/stores/sopPlaceholder'
import { useOnline } from '@/composables/useOnline'
import { installViewportMatchMedia } from './helpers/responsiveMedia'
import type { GameDatum, IndexEntry, Membership, Module, Rule, System } from '@/types/domain'

function makeSystem(id: string): System {
  return {
    id,
    slug: id,
    name: `System ${id}`,
    description: null,
    config: {
      global_rule_numbers: false,
      sort_rules_by: 'number',
      toc_depth: 3,
      proofread_threshold: 3,
      cover_image: null,
    },
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeModule(id: string, isCore: boolean, sortOrder: number, canEdit = false): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: isCore,
    sort_order: sortOrder,
    draft_revision: 0,
    permissions: {
      'module.update': canEdit,
      'module.delete': false,
      'content.view_live': true,
      'content.view_released': false,
      'content.edit': canEdit,
      'content.proofread': false,
      'version.publish': canEdit,
      'version.amend_latest': canEdit,
      'subscription.manage': false,
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeRule(id: string, moduleId: string, number: string): Rule {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    number,
    title: `Rule ${number}`,
    content: '',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeIndexEntry(
  id: string,
  moduleId: string,
  term: string,
  parentId: string | null,
  definition = '',
): IndexEntry {
  return {
    id,
    module_id: moduleId,
    parent_id: parentId,
    term,
    definition,
    notes: null,
    relations: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeMembership(): Membership {
  return {
    id: 'mem1',
    system_id: 'sys1',
    user_id: 'user1',
    admin: false,
    config: { selected_module_id: null },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

const emptyGameData: GameDatum[] = []

const SystemHeaderStub = defineComponent({
  name: 'SystemHeader',
  emits: ['openSop'],
  template: '<button data-test="sop-toolbar-button" @click="$emit(\'openSop\')">SOP</button>',
})

function buildRouter() {
  return createRouter({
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
            component: RuleDetailView,
          },
          {
            path: 'game-data/:gameDatumId',
            name: 'system-game-datum',
            component: { template: '<div />' },
          },
        ],
      },
    ],
  })
}

function mockSystemLoad(
  options: { failExpansionRules?: boolean; editor?: boolean; tocDepth?: number } = {},
) {
  const core = makeModule('core', true, 0, options.editor === true)
  const exp = makeModule('exp', false, 1, options.editor === true)
  const system = makeSystem('sys1')
  if (options.tocDepth !== undefined) system.config!.toc_depth = options.tocDepth

  mockGet.mockImplementation((url: string) => {
    if (url === '/systems/sys1') {
      return Promise.resolve({ ok: true, data: { data: system } })
    }
    if (url === '/systems/sys1/modules') {
      return Promise.resolve({ ok: true, data: { data: [core, exp] } })
    }
    if (url === '/systems/sys1/manifest') {
      return Promise.resolve({ ok: true, data: { data: { modules: [] } } })
    }
    if (url === '/systems/sys1/modules/core/rules') {
      return Promise.resolve({
        ok: true,
        data: { data: [makeRule('core-1', 'core', '1.1')] },
      })
    }
    if (url === '/systems/sys1/modules/exp/rules') {
      if (options.failExpansionRules) {
        return Promise.reject({ type: 'network', message: 'Failed' })
      }
      return Promise.resolve({
        ok: true,
        data: { data: [makeRule('exp-1', 'exp', 'E.1')] },
      })
    }
    if (url.endsWith('/index-entries') || url.endsWith('/game-data')) {
      return Promise.resolve({
        ok: true,
        data: { data: url.endsWith('/game-data') ? emptyGameData : [] },
      })
    }
    return Promise.resolve({ ok: true, data: { data: [] } })
  })
}

function mockNestedIndexScopeSystemLoad(): void {
  const core = { ...makeModule('core', true, 0), name: 'Core Rules' }
  const selected = { ...makeModule('sel', false, 1), name: 'Selected Module' }
  const inactive = { ...makeModule('inactive', false, 2), name: 'Inactive Module' }
  const system = makeSystem('sys1')
  system.config!.toc_depth = 0
  const indexEntries: Record<string, IndexEntry[]> = {
    core: [
      makeIndexEntry('idx-core-combat', 'core', 'Combat', null),
      makeIndexEntry('idx-core-fire', 'core', 'Fire', 'idx-core-combat', 'Core fire definition.'),
    ],
    sel: [
      makeIndexEntry('idx-sel-combat', 'sel', 'Combat', null),
      makeIndexEntry('idx-sel-fire', 'sel', 'Fire', 'idx-sel-combat', 'Selected fire definition.'),
    ],
    inactive: [
      makeIndexEntry('idx-inactive-combat', 'inactive', 'Combat', null),
      makeIndexEntry(
        'idx-inactive-fire',
        'inactive',
        'Fire',
        'idx-inactive-combat',
        'Inactive fire definition.',
      ),
    ],
  }

  mockGet.mockImplementation((url: string) => {
    if (url === '/systems/sys1') {
      return Promise.resolve({ ok: true, data: { data: system } })
    }
    if (url === '/systems/sys1/modules') {
      return Promise.resolve({ ok: true, data: { data: [core, selected, inactive] } })
    }
    if (url === '/systems/sys1/manifest') {
      return Promise.resolve({ ok: true, data: { data: { modules: [] } } })
    }
    if (url === '/systems/sys1/modules/core/rules') {
      return Promise.resolve({ ok: true, data: { data: [makeRule('core-1', 'core', '1.1')] } })
    }
    if (url === '/systems/sys1/modules/sel/rules') {
      return Promise.resolve({ ok: true, data: { data: [makeRule('sel-1', 'sel', 'S.1')] } })
    }
    if (url === '/systems/sys1/modules/inactive/rules') {
      return Promise.resolve({
        ok: true,
        data: {
          data: [
            {
              ...makeRule('inactive-1', 'inactive', 'X.1'),
              title: 'Inactive Rule',
              content: 'Use {{A:Fire}} now.',
            },
          ],
        },
      })
    }
    if (url.endsWith('/index-entries')) {
      const moduleId = url.split('/')[4] ?? ''
      return Promise.resolve({ ok: true, data: { data: indexEntries[moduleId] ?? [] } })
    }
    if (url.endsWith('/game-data')) {
      return Promise.resolve({ ok: true, data: { data: emptyGameData } })
    }
    return Promise.resolve({ ok: true, data: { data: [] } })
  })
}

async function mountSystemView(
  pinia = createPinia(),
  path = '/systems/sys1',
  membership = makeMembership(),
  attachToBody = false,
  options: { realSopPlaceholder?: boolean } = {},
) {
  setActivePinia(pinia)
  useOnline().online.value = true
  useMembershipStore().setMembership('sys1', membership)

  const router = buildRouter()
  await router.push(path)
  await router.isReady()

  const wrapper = mount(defineComponent({ template: '<router-view />' }), {
    attachTo: attachToBody ? document.body : undefined,
    global: {
      plugins: [pinia, router],
      stubs: {
        ...dialogStubs(),
        SystemHeader: SystemHeaderStub,
        LeftPanelContent: true,
        SopModal: true,
        VersionStatusBadge: true,
        ...(options.realSopPlaceholder ? {} : { SopPlaceholder: true }),
      },
    },
  })

  await flushPromises()
  return wrapper
}

describe('SystemView content loading', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    mockGet.mockReset()
    mockPut.mockReset()
    cacheMock.getCachedContent.mockReset()
    cacheMock.getCachedSystem.mockReset()
    cacheMock.getCachedManifest.mockReset()
    cacheMock.isCached.mockReset()
    cacheMock.refreshIfStale.mockReset()
    cacheMock.getCachedContent.mockResolvedValue(undefined)
    cacheMock.getCachedSystem.mockResolvedValue(null)
    cacheMock.getCachedManifest.mockResolvedValue(null)
    cacheMock.isCached.mockReturnValue(false)
    cacheMock.refreshIfStale.mockResolvedValue(undefined)
    useOnline().online.value = true
  })

  it('waits for every readable module, including an inactive one, before showing the reader', async () => {
    mockSystemLoad()
    const wrapper = await mountSystemView()
    const contentStore = useContentStore()

    expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
    expect(contentStore.rulesByModule['core']?.map((r) => r.id)).toEqual(['core-1'])
    expect(contentStore.rulesByModule['exp']?.map((r) => r.id)).toEqual(['exp-1'])
    expect(wrapper.find('[data-test="content-load-error"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Loading…')
  })

  it('opens a readable inactive Module rule and limits acronym hits to the selected Index scope', async () => {
    mockNestedIndexScopeSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(
      pinia,
      '/systems/sys1/rule/inactive-1',
      {
        ...makeMembership(),
        config: { selected_module_id: 'sel' },
      },
      true,
    )
    const contentStore = useContentStore()

    expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core', 'sel'])
    expect(contentStore.readableModules.map((m) => m.id)).toEqual(['core', 'sel', 'inactive'])
    expect(contentStore.rulesById.get('inactive-1')?.module_id).toBe('inactive')
    expect(wrapper.text()).toContain('Inactive Rule')

    const acronym = wrapper.find('[data-acronym-term="Fire"]')
    expect(acronym.exists()).toBe(true)

    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))

    try {
      acronym.element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
      vi.advanceTimersByTime(150)
      await nextTick()

      const content = useInteractionStore().popupState.content
      expect(content?.type).toBe('acronym')
      if (content?.type !== 'acronym') throw new Error('expected acronym popup')
      expect(content.entries.map((entry) => entry.id)).toEqual(['idx-core-fire', 'idx-sel-fire'])

      const popup = mount(RulePopupOverlay, {
        global: { plugins: [pinia], stubs: { Teleport: true } },
      })
      await nextTick()

      expect(popup.text()).toContain('Core fire definition.')
      expect(popup.text()).toContain('Selected fire definition.')
      expect(popup.text()).not.toContain('Inactive fire definition.')
      expect(popup.text()).toContain('Core Rules')
      expect(popup.text()).toContain('Selected Module')
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }

    const index = mount(IndexTab, { global: { plugins: [pinia] } })
    const cButton = index.findAll('button').find((button) => button.text() === 'C')
    expect(cButton).toBeDefined()
    await cButton!.trigger('click')

    const roots = index.findAllComponents(IndexEntryResult)
    expect(roots).toHaveLength(2)
    expect(index.text()).toContain('Core Rules')
    expect(index.text()).toContain('Selected Module')
    expect(index.text()).not.toContain('Inactive Module')

    for (const root of roots) {
      await root.find('button').trigger('click')
    }

    expect(index.text()).toContain('Core fire definition.')
    expect(index.text()).toContain('Selected fire definition.')
    expect(index.text()).not.toContain('Inactive fire definition.')

    index.unmount()
    wrapper.unmount()
    document.body.replaceChildren()
  })

  it('keeps an open Live editor and unsaved input through disconnect and reconnect', async () => {
    mockSystemLoad({ editor: true, tocDepth: 0 })
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()
    const online = useOnline()
    const ruleBefore = contentStore.rulesById.get('core-1')

    await wrapper.find('button[title="Edit rule"]').trigger('click')
    const textarea = wrapper.find('#rule-content')
    expect(textarea.exists()).toBe(true)
    await textarea.setValue('Unsaved offline edit')
    const contentValue = (): string =>
      (wrapper.find('#rule-content').element as HTMLTextAreaElement).value

    online.online.value = false
    await flushPromises()

    expect(contentStore.liveSessionActive).toBe(true)
    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentValue()).toBe('Unsaved offline edit')
    expect(wrapper.text()).toContain('Your changes are kept in this window')
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(contentStore.rulesById.get('core-1')).toBe(ruleBefore)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPut).not.toHaveBeenCalled()
    expect(contentValue()).toBe('Unsaved offline edit')

    mockPut.mockResolvedValue({
      ok: true,
      data: {
        data: {
          ...ruleBefore!,
          title: 'Unsaved offline edit',
        },
      },
    })

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    window.dispatchEvent(new Event('online'))
    await flushPromises()

    expect(contentValue()).toBe('Unsaved offline edit')
    expect(wrapper.text()).not.toContain('Your changes are kept in this window')
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined()
    expect(contentStore.rulesById.get('core-1')).toBe(ruleBefore)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPut).toHaveBeenCalledTimes(1)
    expect(mockPut.mock.calls[0]?.[1]).toMatchObject({ content: 'Unsaved offline edit' })
    vi.unstubAllGlobals()
  })

  it('recovers a failed module load from Retry without clearing open editor input', async () => {
    mockSystemLoad({ editor: true, tocDepth: 0 })
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    await wrapper.find('button[title="Edit rule"]').trigger('click')
    await wrapper.find('#rule-content').setValue('Keep this while retrying')
    const contentValue = (): string =>
      (wrapper.find('#rule-content').element as HTMLTextAreaElement).value

    contentStore.indexEntriesByModule = {}
    const original = mockGet.getMockImplementation()
    expect(original).toBeDefined()
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1/modules/core/index-entries') {
        return Promise.reject({ type: 'network' })
      }
      return original!(url)
    })

    await contentStore.fetchIndexEntries('sys1', 'core')
    await nextTick()
    expect(contentStore.hasContentLoadFailures).toBe(true)

    mockGet.mockImplementation(original!)
    await wrapper.find('[data-test="content-load-error"] button').trigger('click')
    await flushPromises()

    expect(contentStore.indexEntriesByModule['core']).toEqual([])
    expect(contentStore.hasContentLoadFailures).toBe(false)
    expect(contentValue()).toBe('Keep this while retrying')
  })

  it('keeps the reader blocked while same-system re-entry loads are pending', async () => {
    mockSystemLoad()
    const pinia = createPinia()
    const first = await mountSystemView(pinia)
    first.unmount()

    const contentStore = useContentStore()
    contentStore.rulesByModule = {}
    contentStore.indexEntriesByModule = {}
    contentStore.gameDataByModule = {}

    const original = mockGet.getMockImplementation()
    expect(original).toBeDefined()
    let releaseExpansion: ((value: unknown) => void) | undefined
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1/modules/exp/rules') {
        return new Promise((resolve) => {
          releaseExpansion = resolve
        })
      }

      return original!(url)
    })

    const second = await mountSystemView(pinia)
    await nextTick()

    expect(second.text()).toContain('Loading…')
    expect(releaseExpansion).toBeDefined()

    releaseExpansion!({
      ok: true,
      data: { data: [makeRule('exp-1', 'exp', 'E.1')] },
    })
    await flushPromises()

    expect(second.text()).not.toContain('Loading…')
    expect(contentStore.rulesByModule['exp']?.map((r) => r.id)).toEqual(['exp-1'])
  })

  it('reports a module load failure instead of presenting its rules as unavailable', async () => {
    mockSystemLoad({ failExpansionRules: true })
    const wrapper = await mountSystemView()
    const contentStore = useContentStore()

    expect(contentStore.hasContentLoadFailures).toBe(true)
    expect(contentStore.rulesByModule['exp']).toBeUndefined()
    expect(wrapper.find('[data-test="content-load-error"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Some content failed to load')
    expect(contentStore.ruleReferenceState('E.1', { moduleId: 'exp' })).toBe('error')
  })

  it('opens and closes the SOP placeholder from the toolbar without opening the legacy viewer', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      realSopPlaceholder: true,
    })
    const placeholderStore = useSopPlaceholderStore()
    const legacyViewerStore = useGameDataModalStore()

    expect(wrapper.text()).toContain('Rule 1.1')

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    expect(placeholderStore.isOpen).toBe(true)
    expect(legacyViewerStore.sopOpen).toBe(false)
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="reader-area"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Rule 1.1')

    await wrapper.find('[data-test="sop-placeholder-close"]').trigger('click')
    await nextTick()

    expect(placeholderStore.isOpen).toBe(false)
    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="reader-area"]').exists()).toBe(true)
  })

  it('keeps the docked placeholder in the reader flex row and preserves reader state and scroll', async () => {
    const viewport = installViewportMatchMedia(1600)
    mockSystemLoad()
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1/rule/exp-1',
      { ...makeMembership(), config: { selected_module_id: 'exp' } },
      false,
      { realSopPlaceholder: true },
    )
    const contentStore = useContentStore()
    const panelStore = useLeftPanelStore()
    panelStore.activeTab = 'index'
    panelStore.expandedModuleIds.add('core')
    panelStore.expandedRuleIds.add('exp-1')
    panelStore.mobileOpen = true

    const reader = wrapper.find('[data-test="reader-area"]')
    const scrollElement = wrapper.find('[data-test="rule-scroll"]').element as HTMLElement
    scrollElement.scrollTop = 420

    expect(contentStore.selectedModuleId).toBe('exp')
    expect(contentStore.rulesById.get('exp-1')?.title).toBe('Rule E.1')
    expect(reader.text()).toContain('E.1')
    expect(scrollElement.scrollTop).toBe(420)

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    const panel = wrapper.find('[data-test="sop-placeholder-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.element.parentElement).toBe(reader.element.parentElement)
    expect(panel.element.parentElement?.getAttribute('class')).toContain('flex')
    expect(wrapper.find('[data-test="rule-scroll"]').element).toBe(scrollElement)
    expect(scrollElement.scrollTop).toBe(420)
    expect(contentStore.selectedModuleId).toBe('exp')
    expect(contentStore.rulesById.get('exp-1')?.title).toBe('Rule E.1')
    expect(panelStore.activeTab).toBe('index')
    expect(panelStore.expandedModuleIds.has('core')).toBe(true)
    expect(panelStore.expandedRuleIds.has('exp-1')).toBe(true)
    expect(panelStore.mobileOpen).toBe(true)
    expect(viewport.queries).toContain('(width > 1500px)')

    await wrapper.find('[data-test="sop-placeholder-close"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="sop-placeholder-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="rule-scroll"]').element).toBe(scrollElement)
    expect(scrollElement.scrollTop).toBe(420)
    expect(contentStore.selectedModuleId).toBe('exp')
    expect(panelStore.activeTab).toBe('index')
    expect(panelStore.expandedModuleIds.has('core')).toBe(true)
  })
})
