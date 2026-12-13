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

const { mockRequest } = vi.hoisted(() => ({ mockRequest: vi.fn() }))

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  return { ...actual, request: mockRequest }
})

const cacheMock = vi.hoisted(() => ({
  getCachedContent: vi.fn(),
  getCachedDraftContent: vi.fn(),
  getCachedSourceContent: vi.fn(),
  getCachedSystem: vi.fn(),
  getCachedManifest: vi.fn(),
  isCached: vi.fn(),
  syncSystem: vi.fn(),
  syncDraftSystem: vi.fn(),
  recordDraftSystemCopy: vi.fn(),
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
import { useAppSettingsStore } from '@/stores/appSettings'
import { useAuthStore } from '@/stores/auth'
import { useContentStore } from '@/stores/content'
import { useInteractionStore } from '@/stores/interaction'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useMembershipStore } from '@/stores/membership'
import { useReaderSessionStore } from '@/stores/readerSession'
import { useReaderEntryStore } from '@/stores/readerEntry'
import { useProofreadStore } from '@/stores/proofread'
import { useSopPlaceholderStore } from '@/stores/sopPlaceholder'
import { useSystemStore } from '@/stores/system'
import { useOnline } from '@/composables/useOnline'
import { useGlobalShortcuts } from '@/composables/useGlobalShortcuts'
import { installViewportMatchMedia } from './helpers/responsiveMedia'
import type {
  GameDatum,
  IndexEntry,
  ManifestEntry,
  Membership,
  Module,
  Rule,
  System,
  User,
} from '@/types/domain'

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
      'content.view_draft': true,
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

function makeReleaseModule(id: string, isCore: boolean, sortOrder: number): Module {
  const module = makeModule(id, isCore, sortOrder)
  module.permissions = {
    ...module.permissions,
    'content.view_draft': false,
    'content.view_released': true,
  }
  return module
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

function makeManifestEntry(
  moduleId: string,
  versionString = '1.0',
  versionId = `v-${moduleId}`,
  revision = 0,
): ManifestEntry {
  return {
    module_id: moduleId,
    version_id: versionId,
    version_string: versionString,
    released_at: '2024-01-01T00:00:00Z',
    revision,
    content: {
      rules: `https://cdn.example.com/${moduleId}/rules.json`,
      index: `https://cdn.example.com/${moduleId}/index.json`,
      'game-data': `https://cdn.example.com/${moduleId}/game-data.json`,
    },
  }
}

function makeUser(): User {
  return {
    id: 'user1',
    name: 'Test User',
    email: 'test@example.com',
    super_admin: false,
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

/**
 * Seed the device's Draft copies for every Module kind. The title map lets a
 * test change the cached copy between the local-first read and the background
 * refresh.
 */
function seedCachedDraft(
  titles: Record<string, string>,
  indexEntries: Record<string, IndexEntry[]> = {},
): void {
  cacheMock.getCachedDraftContent.mockImplementation(
    (_systemId: string, moduleId: string, kind: string) => {
      const title = titles[moduleId]
      if (title === undefined) return Promise.resolve(undefined)
      if (kind === 'rules') {
        return Promise.resolve({
          cachedAt: 1,
          items: [{ ...makeRule(`${moduleId}-draft`, moduleId, 'X.1'), title }],
        })
      }
      if (kind === 'index') {
        return Promise.resolve({ cachedAt: 1, items: indexEntries[moduleId] ?? [] })
      }
      return Promise.resolve({ cachedAt: 1, items: [] })
    },
  )
}

interface MountedWrapper {
  unmount: () => void
}

const mountedWrappers: MountedWrapper[] = []

async function mountSystemView(
  pinia = createPinia(),
  path = '/systems/sys1',
  membership = makeMembership(),
  attachToBody = false,
  options: {
    realSopPlaceholder?: boolean
    realLeftPanel?: boolean
    realSystemHeader?: boolean
    withGlobalShortcuts?: boolean
    signedIn?: boolean
    errorHandler?: (error: unknown) => void
  } = {},
) {
  setActivePinia(pinia)
  useOnline().online.value = true
  useAuthStore().user = options.signedIn === false ? null : makeUser()
  useMembershipStore().setMembership('sys1', membership)

  const router = buildRouter()
  await router.push(path)
  await router.isReady()

  const Root = defineComponent({
    setup() {
      if (options.withGlobalShortcuts) useGlobalShortcuts()
    },
    template: '<router-view />',
  })

  const wrapper = mount(Root, {
    attachTo: attachToBody ? document.body : undefined,
    global: {
      plugins: [pinia, router],
      config: options.errorHandler ? { errorHandler: options.errorHandler } : {},
      stubs: {
        ...dialogStubs(),
        ...(options.realSystemHeader ? {} : { SystemHeader: SystemHeaderStub }),
        ...(options.realLeftPanel ? {} : { LeftPanelContent: true }),
        VersionStatusBadge: true,
        ...(options.realSopPlaceholder ? {} : { SopPlaceholder: true }),
      },
    },
  })

  await flushPromises()
  mountedWrappers.push(wrapper)
  return wrapper
}

function resetSystemMocks(): void {
  localStorage.clear()
  mockGet.mockReset()
  mockPut.mockReset()
  mockRequest.mockReset()
  cacheMock.getCachedContent.mockReset()
  cacheMock.getCachedDraftContent.mockReset()
  cacheMock.getCachedSourceContent.mockReset()
  cacheMock.getCachedSystem.mockReset()
  cacheMock.getCachedManifest.mockReset()
  cacheMock.isCached.mockReset()
  cacheMock.syncSystem.mockReset()
  cacheMock.syncDraftSystem.mockReset()
  cacheMock.recordDraftSystemCopy.mockReset()
  cacheMock.getCachedContent.mockResolvedValue(undefined)
  cacheMock.getCachedDraftContent.mockResolvedValue(undefined)
  cacheMock.getCachedSourceContent.mockImplementation(
    (systemId: string, moduleId: string, source: string, kind: string) => {
      if (source === 'draft') {
        return Promise.resolve(cacheMock.getCachedDraftContent(systemId, moduleId, kind)).then(
          (cached: { cachedAt: number; items: unknown[] } | undefined) =>
            cached
              ? { source, items: cached.items, versionId: null, cachedAt: cached.cachedAt }
              : undefined,
        )
      }
      return Promise.resolve(cacheMock.getCachedContent(systemId, moduleId, kind)).then(
        (cached: { version_id: string; items: unknown[] } | undefined) =>
          cached
            ? { source, items: cached.items, versionId: cached.version_id, cachedAt: null }
            : undefined,
      )
    },
  )
  cacheMock.getCachedSystem.mockResolvedValue(null)
  cacheMock.getCachedManifest.mockResolvedValue(null)
  cacheMock.isCached.mockReturnValue(false)
  cacheMock.syncSystem.mockResolvedValue('up-to-date')
  cacheMock.syncDraftSystem.mockResolvedValue('no-content')
  useOnline().online.value = true
}

function styleWidth(target: HTMLElement | { element: Element }): string {
  const element = target instanceof HTMLElement ? target : target.element
  return (element as HTMLElement).style.width
}

describe('SystemView content loading', () => {
  afterEach(() => {
    for (const wrapper of mountedWrappers.splice(0)) wrapper.unmount()
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    resetSystemMocks()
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

  it('keeps an open Draft editor and unsaved input through disconnect and reconnect', async () => {
    mockSystemLoad({ editor: true, tocDepth: 0 })
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()
    const online = useOnline()
    const router = wrapper.vm.$router as ReturnType<typeof buildRouter>
    const ruleBefore = contentStore.rulesById.get('core-1')

    await wrapper.find('button[title="Edit rule"]').trigger('click')
    const textarea = wrapper.find('#rule-content')
    expect(textarea.exists()).toBe(true)
    await textarea.setValue('Unsaved offline edit')
    const contentValue = (): string =>
      (wrapper.find('#rule-content').element as HTMLTextAreaElement).value

    online.online.value = false
    await flushPromises()

    expect(contentStore.draftSessionActive).toBe(true)
    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.contentModeFor('core')).toBe('draft')
    expect(useSystemStore().currentSystem?.id).toBe('sys1')
    expect(router.currentRoute.value.params['ruleId']).toBe('core-1')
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

  it('reports a failed Draft save without closing the editor or claiming success', async () => {
    mockSystemLoad({ editor: true, tocDepth: 0 })
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()
    const ruleBefore = contentStore.rulesById.get('core-1')

    await wrapper.find('button[title="Edit rule"]').trigger('click')
    await wrapper.find('#rule-content').setValue('This save must not succeed')
    mockPut.mockResolvedValue({
      ok: false,
      errors: { content: ['The server rejected this save.'] },
    })

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPut).toHaveBeenCalledTimes(1)
    expect(wrapper.find('#rule-content').exists()).toBe(true)
    expect((wrapper.find('#rule-content').element as HTMLTextAreaElement).value).toBe(
      'This save must not succeed',
    )
    expect(wrapper.text()).toContain('The server rejected this save.')
    expect(contentStore.rulesById.get('core-1')).toBe(ruleBefore)

    await flushPromises()
    expect(mockPut).toHaveBeenCalledTimes(1)
  })

  it('caches Draft content for every readable Module, including an inactive one', async () => {
    mockSystemLoad({ editor: true })
    const wrapper = await mountSystemView()

    await vi.waitFor(() => {
      expect(cacheMock.syncDraftSystem).toHaveBeenCalledWith(
        'sys1',
        ['core', 'exp'],
        expect.any(AbortSignal),
      )
    })
    expect(cacheMock.syncSystem).toHaveBeenCalledWith('sys1', [], expect.any(AbortSignal))
    expect(wrapper.text()).toContain('Rule 1.1')
  })

  it('opens an inactive Module’s Draft Rule from the cached copy while the network stalls', async () => {
    mockSystemLoad({ editor: true })
    seedCachedDraft({ core: 'Cached Core Draft', exp: 'Cached Inactive Draft' })
    const base = mockGet.getMockImplementation()
    expect(base).toBeDefined()
    mockGet.mockImplementation((url: string) => {
      if (url.endsWith('/rules') || url.endsWith('/index-entries') || url.endsWith('/game-data')) {
        return new Promise(() => {})
      }
      return base!(url)
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/exp-draft')
    const contentStore = useContentStore()

    expect(wrapper.text()).not.toContain('Loading…')
    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Cached Core Draft')
    expect(contentStore.rulesByModule['exp']?.[0]?.title).toBe('Cached Inactive Draft')
    const contentRequests = mockGet.mock.calls
      .map((call) => call[0] as string)
      .filter((url) => url.endsWith('/rules') || url.endsWith('/index-entries'))
    expect(contentRequests).toEqual([])
  })

  it('applies a background Draft update in place without switching source', async () => {
    mockSystemLoad({ editor: true })
    let draftTitle = 'Cached Draft'
    cacheMock.getCachedDraftContent.mockImplementation(
      (_systemId: string, moduleId: string, kind: string) => {
        if (moduleId !== 'core') return Promise.resolve(undefined)
        if (kind === 'rules') {
          return Promise.resolve({
            cachedAt: 1,
            items: [{ ...makeRule('core-draft', 'core', '1.1'), title: draftTitle }],
          })
        }
        return Promise.resolve({ cachedAt: 1, items: [] })
      },
    )
    cacheMock.syncDraftSystem.mockImplementation(() => {
      draftTitle = 'Updated Draft'
      return Promise.resolve('pinned')
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-draft')
    const contentStore = useContentStore()

    await vi.waitFor(() => {
      expect(contentStore.rulesById.get('core-draft')?.title).toBe('Updated Draft')
    })
    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.contentModeFor('core')).toBe('draft')
    expect(wrapper.text()).not.toContain('Rule not found.')
  })

  it('keeps the cached Draft copy and reports a failed background Draft refresh', async () => {
    mockSystemLoad({ editor: true })
    seedCachedDraft({ core: 'Saved Draft' })
    cacheMock.syncDraftSystem.mockResolvedValue('request-failed')

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-draft')
    const contentStore = useContentStore()

    await vi.waitFor(() => {
      expect(wrapper.find('[data-test="offline-cache-error"]').exists()).toBe(true)
    })
    expect(wrapper.text()).toContain('Could not update the offline copy')
    expect(contentStore.rulesById.get('core-draft')?.title).toBe('Saved Draft')
    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(wrapper.text()).not.toContain('Rule not found.')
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
    expect(useReaderSessionStore().loading).toBe(false)
  })

  it('reports an unexpected retry failure to the global handler', async () => {
    const onError = vi.fn()
    mockSystemLoad({ failExpansionRules: true })
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      errorHandler: onError,
    })
    const entry = useReaderEntryStore()
    const failure = { type: 'network', message: 'Offline' }
    const enter = vi.spyOn(entry, 'enter').mockRejectedValueOnce(failure)

    onError.mockClear()
    await wrapper.find('[data-test="content-load-error"] button').trigger('click')
    await flushPromises()

    expect(enter).toHaveBeenCalledWith('sys1', { retry: true })
    expect(onError).toHaveBeenCalledWith(failure, expect.anything(), expect.anything())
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

  it('lets a signed-out guest read a cached system, including an inactive module, without server calls or downloads', async () => {
    const core = {
      ...makeModule('core', true, 0),
      permissions: {
        ...makeModule('core', true, 0).permissions,
        'content.view_draft': false,
        'content.view_released': true,
      },
    }
    const inactive = {
      ...makeModule('inactive', false, 1),
      permissions: {
        ...makeModule('inactive', false, 1).permissions,
        'content.view_draft': false,
        'content.view_released': true,
      },
    }
    cacheMock.getCachedSystem.mockResolvedValue({
      system: makeSystem('sys1'),
      modules: [core, inactive],
    })
    cacheMock.getCachedManifest.mockImplementation((_systemId: string, moduleId: string) =>
      Promise.resolve(makeManifestEntry(moduleId)),
    )
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, moduleId: string, kind: string) => {
        if (kind === 'rules') {
          return Promise.resolve({
            version_id: `v-${moduleId}`,
            items: [makeRule(`${moduleId}-1`, moduleId, moduleId === 'core' ? '1.1' : 'X.1')],
          })
        }
        return Promise.resolve({ version_id: `v-${moduleId}`, items: [] })
      },
    )

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      signedIn: false,
    })
    const contentStore = useContentStore()

    expect(useAuthStore().user).toBeNull()
    expect(contentStore.localReader).toBe(true)
    expect(contentStore.readOnly).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
    expect(cacheMock.syncSystem).not.toHaveBeenCalled()
    expect(cacheMock.syncDraftSystem).not.toHaveBeenCalled()
    expect(contentStore.rulesByModule['core']?.[0]?.id).toBe('core-1')
    expect(contentStore.rulesByModule['inactive']?.[0]?.id).toBe('inactive-1')
    expect(contentStore.ruleReferenceState('X.1', { moduleSlug: 'inactive' })).toBe('inactive')
    expect(wrapper.text()).toContain('Rule 1.1')
  })

  it('surfaces a failed automatic cache update without hiding readable content', async () => {
    mockSystemLoad()
    cacheMock.syncSystem.mockRejectedValue(
      new Error('Not enough storage space to cache this system offline.'),
    )

    const wrapper = await mountSystemView()

    await vi.waitFor(() => {
      expect(wrapper.find('[data-test="offline-cache-error"]').exists()).toBe(true)
    })
    expect(wrapper.text()).toContain('Not enough storage space')
    expect(wrapper.text()).toContain('Rule 1.1')
  })

  it('reports a failed first online visit without leaving the reader loading', async () => {
    mockGet.mockResolvedValue({ ok: false, errors: { system: ['Unavailable'] } })

    const wrapper = await mountSystemView()

    expect(wrapper.text()).not.toContain('Loading…')
    expect(wrapper.find('[data-test="content-load-error"]').exists()).toBe(true)
    expect(cacheMock.syncSystem).not.toHaveBeenCalled()
  })

  it('opens a complete device copy immediately while the server check is stalled', async () => {
    const core = makeReleaseModule('core', true, 0)
    const inactive = makeReleaseModule('inactive', false, 1)
    cacheMock.getCachedSystem.mockResolvedValue({
      system: makeSystem('sys1'),
      modules: [core, inactive],
    })
    cacheMock.getCachedManifest.mockImplementation((_systemId: string, moduleId: string) =>
      Promise.resolve(makeManifestEntry(moduleId)),
    )
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, moduleId: string, kind: string) => {
        if (kind === 'rules') {
          return Promise.resolve({
            version_id: `v-${moduleId}`,
            items: [makeRule(`${moduleId}-1`, moduleId, moduleId === 'core' ? '1.1' : 'X.1')],
          })
        }
        return Promise.resolve({ version_id: `v-${moduleId}`, items: [] })
      },
    )
    mockGet.mockImplementation(
      () => new Promise(() => {}) as Promise<{ ok: boolean; data: { data: unknown } }>,
    )

    const wrapper = await mountSystemView()
    const contentStore = useContentStore()

    expect(wrapper.text()).not.toContain('Loading…')
    expect(wrapper.text()).toContain('Rule 1.1')
    expect(contentStore.rulesByModule['core']?.map((rule) => rule.id)).toEqual(['core-1'])
    expect(contentStore.rulesByModule['inactive']?.map((rule) => rule.id)).toEqual(['inactive-1'])
    expect(contentStore.ruleReferenceState('X.1', { moduleSlug: 'inactive' })).toBe('inactive')
    expect(wrapper.find('[data-test="device-copy-stale"]').text()).toContain('saved on this device')
    expect(cacheMock.syncSystem).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="content-load-error"]').exists()).toBe(false)
  })

  it('keeps a locally opened Released Rule in Release when delayed server permissions grant Draft', async () => {
    const cachedCore = makeReleaseModule('core', true, 0)
    cacheMock.getCachedSystem.mockResolvedValue({
      system: makeSystem('sys1'),
      modules: [cachedCore],
    })
    cacheMock.getCachedManifest.mockImplementation(() =>
      Promise.resolve(makeManifestEntry('core', '1.0', 'v-core')),
    )
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, _moduleId: string, kind: string) =>
        kind === 'rules'
          ? Promise.resolve({
              version_id: 'v-core',
              items: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Released Rule' }],
            })
          : Promise.resolve({ version_id: 'v-core', items: [] }),
    )

    const editorCore = makeModule('core', true, 0, true)
    editorCore.permissions = {
      ...editorCore.permissions,
      'content.view_released': true,
    }
    let resolveModules: ((value: unknown) => void) | undefined
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return new Promise((resolve) => {
          resolveModules = resolve
        })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { modules: [makeManifestEntry('core', '1.0', 'v-core')] } },
        })
      }
      if (url === '/systems/sys1/modules/core/rules') {
        return Promise.resolve({
          ok: true,
          data: { data: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Draft Rule' }] },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    expect(contentStore.rulesById.get('core-1')?.title).toBe('Released Rule')
    expect(contentStore.effectiveViewMode).toBe('release')
    expect(contentStore.contentModeFor('core')).toBe('release')

    resolveModules?.({ ok: true, data: { data: [editorCore] } })
    await flushPromises()

    expect(contentStore.permissionsFor('core')?.['content.edit']).toBe(true)
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Released Rule')
    expect(contentStore.effectiveViewMode).toBe('release')
    expect(contentStore.contentModeFor('core')).toBe('release')

    await contentStore.switchViewMode('draft')
    await flushPromises()

    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.contentModeFor('core')).toBe('draft')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Draft Rule')
  })

  it('keeps an open Draft editor input through a Draft/Release source switch', async () => {
    const core = makeModule('core', true, 0, true)
    core.permissions = {
      ...core.permissions,
      'content.view_draft': true,
      'content.view_released': true,
    }
    const system = makeSystem('sys1')
    system.config!.toc_depth = 0
    cacheMock.getCachedSystem.mockResolvedValue({
      system,
      modules: [core],
    })
    cacheMock.getCachedManifest.mockResolvedValue(makeManifestEntry('core'))
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, _moduleId: string, kind: string) =>
        kind === 'rules'
          ? Promise.resolve({
              version_id: 'v-core',
              items: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Released Rule' }],
            })
          : Promise.resolve({ version_id: 'v-core', items: [] }),
    )
    cacheMock.getCachedDraftContent.mockImplementation(
      (_systemId: string, _moduleId: string, kind: string) =>
        kind === 'rules'
          ? Promise.resolve({
              cachedAt: 1,
              items: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Draft Rule' }],
            })
          : Promise.resolve({ cachedAt: 1, items: [] }),
    )
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: system } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: true, data: { data: [core] } })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { modules: [makeManifestEntry('core')] } },
        })
      }
      if (url === '/systems/sys1/modules/core/rules') {
        return Promise.resolve({
          ok: true,
          data: { data: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Draft Rule' }] },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    expect(contentStore.effectiveViewMode).toBe('release')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Released Rule')

    await contentStore.switchViewMode('draft')
    await flushPromises()

    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Draft Rule')

    await wrapper.find('button[title="Edit rule"]').trigger('click')
    await wrapper.find('#rule-content').setValue('Unsaved source-switch edit')

    await contentStore.switchViewMode('release')
    await flushPromises()

    expect(contentStore.effectiveViewMode).toBe('release')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Released Rule')
    expect(wrapper.find('#rule-content').exists()).toBe(true)
    expect((wrapper.find('#rule-content').element as HTMLTextAreaElement).value).toBe(
      'Unsaved source-switch edit',
    )

    await contentStore.switchViewMode('draft')
    await flushPromises()

    expect(contentStore.effectiveViewMode).toBe('draft')
    expect((wrapper.find('#rule-content').element as HTMLTextAreaElement).value).toBe(
      'Unsaved source-switch edit',
    )
  })

  it('renders the device copy immediately and treats an absent device-only kind as a load failure', async () => {
    const core = makeReleaseModule('core', true, 0)
    const exp = makeReleaseModule('exp', false, 1)
    cacheMock.getCachedSystem.mockResolvedValue({
      system: makeSystem('sys1'),
      modules: [core, exp],
    })
    cacheMock.getCachedManifest.mockImplementation((_systemId: string, moduleId: string) =>
      Promise.resolve(makeManifestEntry(moduleId)),
    )
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, moduleId: string, kind: string) => {
        if (moduleId === 'core' && kind === 'rules') {
          return Promise.resolve({
            version_id: 'v-core',
            items: [
              {
                ...makeRule('core-1', 'core', '1.1'),
                content: 'See {{L:exp:E.1}}.',
              },
            ],
          })
        }
        if (moduleId === 'core') return Promise.resolve({ version_id: 'v-core', items: [] })
        // The device-only Module's Rules copy is absent from this device.
        return Promise.resolve(undefined)
      },
    )
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: true, data: { data: [core] } })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { modules: [makeManifestEntry('core')] } },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })
    mockRequest.mockImplementation(() => new Promise(() => {}))

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    expect(wrapper.text()).not.toContain('Loading…')
    expect(contentStore.rulesByModule['core']?.map((rule) => rule.id)).toEqual(['core-1'])
    expect(contentStore.hasContentLoadFailures).toBe(true)
    expect(contentStore.ruleReferenceState('E.1', { moduleSlug: 'exp' })).toBe('error')
    expect(mockRequest).not.toHaveBeenCalled()
    expect(useSystemStore().isDeviceOnlyModule('exp')).toBe(true)
  })

  it('keeps System B and its Rule when a delayed System A response resolves', async () => {
    const aCore = makeReleaseModule('a-core', true, 0)
    cacheMock.getCachedSystem.mockImplementation((systemId: string) =>
      systemId === 'sys1'
        ? Promise.resolve({ system: makeSystem('sys1'), modules: [aCore] })
        : Promise.resolve(null),
    )
    cacheMock.getCachedManifest.mockImplementation(() =>
      Promise.resolve(makeManifestEntry('a-core')),
    )
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, _moduleId: string, kind: string) =>
        kind === 'rules'
          ? Promise.resolve({
              version_id: 'v-a-core',
              items: [makeRule('a-1', 'a-core', 'A.1')],
            })
          : Promise.resolve({ version_id: 'v-a-core', items: [] }),
    )

    const bCore = makeModule('b-core', true, 0)
    let resolveAModules: ((value: unknown) => void) | undefined
    let aModulesSignal: AbortSignal | undefined
    mockGet.mockImplementation((url: string, config?: { signal?: AbortSignal }) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        aModulesSignal = config?.signal
        return new Promise((resolve) => {
          resolveAModules = resolve
        })
      }
      if (url === '/systems/sys2') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys2') } })
      }
      if (url === '/systems/sys2/modules') {
        return Promise.resolve({ ok: true, data: { data: [bCore] } })
      }
      if (url === '/systems/sys2/modules/b-core/rules') {
        return Promise.resolve({
          ok: true,
          data: { data: [makeRule('b-1', 'b-core', 'B.1')] },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/a-1')
    const contentStore = useContentStore()
    const systemStore = useSystemStore()
    const router = wrapper.vm.$router as ReturnType<typeof buildRouter>

    expect(contentStore.rulesById.get('a-1')?.title).toBe('Rule A.1')

    await router.push('/systems/sys2/rule/b-1')
    await flushPromises()

    expect(aModulesSignal?.aborted).toBe(true)
    expect(useReaderSessionStore().loading).toBe(false)
    expect(systemStore.currentSystem?.id).toBe('sys2')
    expect(contentStore.rulesById.get('b-1')?.title).toBe('Rule B.1')
    expect(contentStore.rulesById.has('a-1')).toBe(false)

    resolveAModules?.({ ok: true, data: { data: [aCore] } })
    await flushPromises()
    await nextTick()

    expect(systemStore.currentSystem?.id).toBe('sys2')
    expect(systemStore.modules.map((module) => module.id)).toEqual(['b-core'])
    expect(contentStore.rulesById.get('b-1')?.title).toBe('Rule B.1')
    expect(contentStore.rulesById.has('a-1')).toBe(false)
    expect(router.currentRoute.value.params['systemId']).toBe('sys2')
    expect(router.currentRoute.value.params['ruleId']).toBe('b-1')
  })

  it('discards a delayed System entry after the reader unmounts', async () => {
    let resolveSystem: ((value: unknown) => void) | undefined
    let resolveModules: ((value: unknown) => void) | undefined
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return new Promise((resolve) => {
          resolveSystem = resolve
        })
      }
      if (url === '/systems/sys1/modules') {
        return new Promise((resolve) => {
          resolveModules = resolve
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const wrapper = await mountSystemView(createPinia())
    const systemStore = useSystemStore()

    expect(wrapper.text()).toContain('Loading…')
    expect(systemStore.currentSystem).toBeNull()

    wrapper.unmount()
    resolveSystem?.({ ok: true, data: { data: makeSystem('sys1') } })
    resolveModules?.({ ok: true, data: { data: [makeModule('core', true, 0)] } })
    await flushPromises()

    expect(systemStore.currentSystem).toBeNull()
    expect(systemStore.modulesBySystem['sys1']).toBeUndefined()
  })

  it('discards a delayed proofreading status after the reader unmounts', async () => {
    const core = makeModule('core', true, 0)
    core.permissions = {
      ...core.permissions,
      'content.proofread': true,
    }
    let resolveProofreadStatus: ((value: unknown) => void) | undefined
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: true, data: { data: [core] } })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({ ok: true, data: { data: { modules: [] } } })
      }
      if (url === '/systems/sys1/modules/core/rules') {
        return Promise.resolve({ ok: true, data: { data: [makeRule('core-1', 'core', '1.1')] } })
      }
      if (url === '/systems/sys1/proofreads') {
        return new Promise((resolve) => {
          resolveProofreadStatus = resolve
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const proofreadStore = useProofreadStore()

    expect(resolveProofreadStatus).toBeDefined()
    expect(proofreadStore.threshold).toBe(3)

    wrapper.unmount()
    resolveProofreadStatus?.({
      ok: true,
      data: {
        data: {
          threshold: 99,
          proofreads: { 'core-1': { count: 99, me: true } },
        },
      },
    })
    await flushPromises()
    await nextTick()

    expect(proofreadStore.threshold).toBe(3)
    expect(proofreadStore.statusMap).toEqual({})
  })

  it('does not check versions or refresh content when the browser reconnects', async () => {
    mockSystemLoad()
    await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()
    const online = useOnline()

    await vi.waitFor(() => {
      expect(cacheMock.syncSystem).toHaveBeenCalled()
    })
    const getCalls = mockGet.mock.calls.length
    const syncCalls = cacheMock.syncSystem.mock.calls.length
    const ruleBefore = contentStore.rulesById.get('core-1')

    online.online.value = false
    await flushPromises()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    window.dispatchEvent(new Event('online'))
    await flushPromises()
    await nextTick()

    expect(useOnline().offline.value).toBe(false)
    expect(mockGet.mock.calls.length).toBe(getCalls)
    expect(cacheMock.syncSystem.mock.calls.length).toBe(syncCalls)
    expect(contentStore.rulesById.get('core-1')).toBe(ruleBefore)
    expect(contentStore.effectiveViewMode).toBe('draft')
    vi.unstubAllGlobals()
  })

  it('applies a newly released version in the background without closing the open Rule', async () => {
    const core = makeReleaseModule('core', true, 0)
    const cacheState = { version: 'v1', revision: 0, title: 'Old Rule' }
    cacheMock.getCachedSystem.mockResolvedValue({
      system: makeSystem('sys1'),
      modules: [core],
    })
    cacheMock.getCachedManifest.mockImplementation(() =>
      Promise.resolve(makeManifestEntry('core', '1.0', cacheState.version, cacheState.revision)),
    )
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, _moduleId: string, kind: string) =>
        kind === 'rules'
          ? Promise.resolve({
              version_id: cacheState.version,
              items: [{ ...makeRule('core-1', 'core', '1.1'), title: cacheState.title }],
            })
          : Promise.resolve({ version_id: cacheState.version, items: [] }),
    )
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: true, data: { data: [core] } })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { modules: [makeManifestEntry('core', '2.0', 'v2')] } },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })
    cacheMock.syncSystem.mockImplementation(() => {
      cacheState.version = 'v2'
      cacheState.title = 'New Rule'
      return Promise.resolve('pinned')
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    await vi.waitFor(() => {
      expect(contentStore.rulesById.get('core-1')?.title).toBe('New Rule')
    })
    expect(wrapper.text()).toContain('1.1')
    expect(wrapper.text()).not.toContain('Rule not found.')
    expect(contentStore.effectiveViewMode).toBe('release')
    expect(cacheMock.syncSystem).toHaveBeenCalledWith(
      'sys1',
      [{ moduleId: 'core', versionId: 'v2', revision: 0 }],
      expect.any(AbortSignal),
    )
    expect(wrapper.find('[data-test="device-copy-stale"]').exists()).toBe(false)
  })

  it('detects a Back-edit that keeps the same version but bumps the revision', async () => {
    const core = makeReleaseModule('core', true, 0)
    const cacheState = { revision: 0, title: 'Old Rule' }
    cacheMock.getCachedSystem.mockResolvedValue({
      system: makeSystem('sys1'),
      modules: [core],
    })
    cacheMock.getCachedManifest.mockImplementation(() =>
      Promise.resolve(makeManifestEntry('core', '1.0', 'v1', cacheState.revision)),
    )
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, _moduleId: string, kind: string) =>
        kind === 'rules'
          ? Promise.resolve({
              version_id: 'v1',
              items: [{ ...makeRule('core-1', 'core', '1.1'), title: cacheState.title }],
            })
          : Promise.resolve({ version_id: 'v1', items: [] }),
    )
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: true, data: { data: [core] } })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { modules: [makeManifestEntry('core', '1.0', 'v1', 1)] } },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })
    cacheMock.syncSystem.mockImplementation(() => {
      cacheState.revision = 1
      cacheState.title = 'Corrected Rule'
      return Promise.resolve('pinned')
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    await vi.waitFor(() => {
      expect(contentStore.rulesById.get('core-1')?.title).toBe('Corrected Rule')
    })
    expect(wrapper.text()).toContain('1.1')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Corrected Rule')
    expect(cacheMock.syncSystem).toHaveBeenCalledWith(
      'sys1',
      [{ moduleId: 'core', versionId: 'v1', revision: 1 }],
      expect.any(AbortSignal),
    )
  })

  it('keeps the device copy readable and reports a failed background refresh', async () => {
    const core = makeReleaseModule('core', true, 0)
    cacheMock.getCachedSystem.mockResolvedValue({
      system: makeSystem('sys1'),
      modules: [core],
    })
    cacheMock.getCachedManifest.mockImplementation(() =>
      Promise.resolve(makeManifestEntry('core', '1.0', 'v1', 0)),
    )
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, _moduleId: string, kind: string) =>
        kind === 'rules'
          ? Promise.resolve({
              version_id: 'v1',
              items: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Saved Rule' }],
            })
          : Promise.resolve({ version_id: 'v1', items: [] }),
    )
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: true, data: { data: [core] } })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { modules: [makeManifestEntry('core', '2.0', 'v2')] } },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })
    cacheMock.syncSystem.mockRejectedValue(
      new Error('Not enough storage space to cache this system offline.'),
    )

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    await vi.waitFor(() => {
      expect(wrapper.find('[data-test="offline-cache-error"]').exists()).toBe(true)
    })
    expect(wrapper.text()).toContain('1.1')
    expect(wrapper.text()).not.toContain('Rule not found.')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Saved Rule')
    expect(contentStore.ruleReferenceState('1.1', { moduleId: 'core' })).toBe('active')
    expect(wrapper.find('[data-test="device-copy-stale"]').exists()).toBe(true)
  })

  it('keeps every cached Module readable when the server now denies the whole System', async () => {
    const core = makeReleaseModule('core', true, 0)
    const inactive = makeReleaseModule('inactive', false, 1)
    cacheMock.getCachedSystem.mockResolvedValue({
      system: makeSystem('sys1'),
      modules: [core, inactive],
    })
    cacheMock.getCachedManifest.mockImplementation((_systemId: string, moduleId: string) =>
      Promise.resolve(makeManifestEntry(moduleId)),
    )
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, moduleId: string, kind: string) =>
        kind === 'rules'
          ? Promise.resolve({
              version_id: `v-${moduleId}`,
              items: [makeRule(`${moduleId}-1`, moduleId, moduleId === 'core' ? '1.1' : 'X.1')],
            })
          : Promise.resolve({ version_id: `v-${moduleId}`, items: [] }),
    )
    mockGet.mockResolvedValue({ ok: false, errors: { system: ['Forbidden'] } })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/inactive-1')
    const contentStore = useContentStore()
    const systemStore = useSystemStore()

    await vi.waitFor(() => {
      expect(systemStore.isDeviceOnlyModule('inactive')).toBe(true)
    })
    expect(wrapper.text()).not.toContain('Loading…')
    expect(wrapper.text()).toContain('X.1')
    expect(wrapper.text()).not.toContain('Rule not found.')
    expect(contentStore.rulesByModule['inactive']?.map((rule) => rule.id)).toEqual(['inactive-1'])
    expect(contentStore.permissionsFor('inactive')?.['content.edit']).toBe(false)
    expect(systemStore.currentSystem?.permissions['system.manage']).toBe(false)
    expect(wrapper.find('[data-test="device-copy-stale"]').exists()).toBe(true)
  })

  it('keeps a Module readable when the server now denies only that Module', async () => {
    const core = makeReleaseModule('core', true, 0)
    const exp = makeReleaseModule('exp', false, 1)
    const deniedExp = {
      ...exp,
      permissions: { ...exp.permissions, 'content.view_released': false },
    }
    cacheMock.getCachedSystem.mockResolvedValue({
      system: makeSystem('sys1'),
      modules: [core, exp],
    })
    cacheMock.getCachedManifest.mockImplementation((_systemId: string, moduleId: string) =>
      Promise.resolve(makeManifestEntry(moduleId)),
    )
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, moduleId: string, kind: string) =>
        kind === 'rules'
          ? Promise.resolve({
              version_id: `v-${moduleId}`,
              items: [makeRule(`${moduleId}-1`, moduleId, moduleId === 'core' ? '1.1' : 'E.1')],
            })
          : Promise.resolve({ version_id: `v-${moduleId}`, items: [] }),
    )
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: true, data: { data: [core, deniedExp] } })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { modules: [makeManifestEntry('core'), makeManifestEntry('exp')] } },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/exp-1')
    const contentStore = useContentStore()
    const systemStore = useSystemStore()

    await vi.waitFor(() => {
      expect(systemStore.isDeviceOnlyModule('exp')).toBe(true)
    })
    expect(wrapper.text()).toContain('E.1')
    expect(wrapper.text()).not.toContain('Rule not found.')
    expect(contentStore.canFetchReleased('exp')).toBe(false)
    expect(contentStore.permissionsFor('exp')?.['content.edit']).toBe(false)
    expect(cacheMock.syncSystem).toHaveBeenCalledWith(
      'sys1',
      [{ moduleId: 'core', versionId: 'v-core', revision: 0 }],
      expect.any(AbortSignal),
    )
  })

  it('does not poll for new versions after the initial background check', async () => {
    mockSystemLoad()
    await mountSystemView()
    await vi.waitFor(() => {
      expect(cacheMock.syncSystem).toHaveBeenCalled()
    })

    const getCalls = mockGet.mock.calls.length
    const syncCalls = cacheMock.syncSystem.mock.calls.length
    await new Promise((resolve) => setTimeout(resolve, 30))

    expect(mockGet.mock.calls.length).toBe(getCalls)
    expect(cacheMock.syncSystem.mock.calls.length).toBe(syncCalls)
  })

  it('opens and closes the SOP placeholder from the toolbar', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      realSopPlaceholder: true,
    })
    const placeholderStore = useSopPlaceholderStore()

    expect(wrapper.text()).toContain('Rule 1.1')

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    expect(placeholderStore.isOpen).toBe(true)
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

describe('SystemView — resizable and pinnable reader panels', () => {
  beforeEach(() => {
    resetSystemMocks()
    localStorage.clear()
  })

  afterEach(() => {
    for (const wrapper of mountedWrappers.splice(0)) wrapper.unmount()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  function leftPanel(wrapper: Awaited<ReturnType<typeof mountSystemView>>) {
    return wrapper.find('[data-test="left-panel"]')
  }

  it('docks the left panel on a large screen without pinning it', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })
    const appSettings = useAppSettingsStore(pinia)

    expect(appSettings.sidebarPinned).toBe(false)
    expect(leftPanel(wrapper).exists()).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('flex')
    expect(leftPanel(wrapper).classes()).not.toContain('hidden')
  })

  it('docks a small-screen pinned left panel with working tabs and restores the open overlay state when unpinned', async () => {
    installViewportMatchMedia(600)
    localStorage.setItem('settings.sidebarPinned', 'true')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })
    const appSettings = useAppSettingsStore(pinia)
    const panelStore = useLeftPanelStore(pinia)

    expect(appSettings.sidebarPinned).toBe(true)
    expect(panelStore.mobileOpen).toBe(false)
    expect(leftPanel(wrapper).classes()).toContain('flex')

    panelStore.activeTab = 'index'
    const treeTab = leftPanel(wrapper)
      .findAll('button')
      .find((button) => button.text() === 'Tree')
    expect(treeTab).toBeDefined()
    await treeTab!.trigger('mousedown')
    expect(panelStore.activeTab).toBe('tree')
    expect(wrapper.find('[data-test="left-panel-resize"]').classes()).toContain('touch-none')

    await wrapper.find('button[title="Unpin panel"]').trigger('click')
    await nextTick()

    expect(appSettings.sidebarPinned).toBe(false)
    expect(panelStore.mobileOpen).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('hidden')
  })

  it('closes the small-screen overlay when the viewport grows enough to dock the panel', async () => {
    const viewport = installViewportMatchMedia(600)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })
    const panelStore = useLeftPanelStore(pinia)

    panelStore.openToTab('index')
    expect(panelStore.mobileOpen).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('hidden')

    viewport.setWidth(900)
    await nextTick()

    expect(panelStore.mobileOpen).toBe(false)
    expect(leftPanel(wrapper).classes()).toContain('flex')
    expect(leftPanel(wrapper).classes()).not.toContain('hidden')
  })

  it('keeps a pinned left panel docked when the viewport shrinks to small widths', async () => {
    const viewport = installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })
    const appSettings = useAppSettingsStore(pinia)

    await wrapper.find('button[title="Pin panel"]').trigger('click')
    await nextTick()
    expect(appSettings.sidebarPinned).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('flex')

    viewport.setWidth(600)
    await nextTick()

    expect(appSettings.sidebarPinned).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('flex')
    expect(leftPanel(wrapper).classes()).not.toContain('hidden')
  })

  it('applies the remembered left-panel pin preference on the next mount', async () => {
    installViewportMatchMedia(600)
    localStorage.setItem('settings.sidebarPinned', 'true')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })

    expect(useAppSettingsStore(pinia).sidebarPinned).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('flex')
    expect(useLeftPanelStore(pinia).mobileOpen).toBe(false)
  })

  it('keeps the left-panel shortcuts from opening an overlay while the panel is docked', async () => {
    const viewport = installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })
    const panelStore = useLeftPanelStore(pinia)

    panelStore.openToTab('history')
    expect(panelStore.activeTab).toBe('history')
    expect(panelStore.mobileOpen).toBe(false)

    viewport.setWidth(600)
    await nextTick()

    panelStore.openToTab('bookmarks')
    expect(panelStore.activeTab).toBe('bookmarks')
    expect(panelStore.mobileOpen).toBe(true)
  })

  it('restores independently remembered left and right panel widths', async () => {
    installViewportMatchMedia(1600)
    localStorage.setItem('panel-left-width', '350')
    localStorage.setItem('panel-right-width', '500')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
      realSopPlaceholder: true,
    })

    expect(styleWidth(leftPanel(wrapper))).toBe('350px')

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    const rightPanel = wrapper.find('[data-test="sop-placeholder-panel"]')
    expect(rightPanel.exists()).toBe(true)
    expect(styleWidth(rightPanel)).toBe('500px')
    expect(styleWidth(leftPanel(wrapper))).toBe('350px')
  })
})

describe('SystemView — left overlay through the real header and Sheet', () => {
  beforeEach(() => {
    resetSystemMocks()
    localStorage.clear()
  })

  afterEach(() => {
    for (const wrapper of mountedWrappers.splice(0)) wrapper.unmount()
    vi.unstubAllGlobals()
    localStorage.clear()
    document.body.replaceChildren()
  })

  function openOverlay(): HTMLElement | null {
    return document.body.querySelector<HTMLElement>('[data-test="left-panel-overlay"]')
  }

  function isOverlayOpen(wrapper: Awaited<ReturnType<typeof mountSystemView>>): boolean {
    return wrapper.find('[data-test="left-panel-trigger"]').attributes('aria-expanded') === 'true'
  }

  async function openFromHeader(
    wrapper: Awaited<ReturnType<typeof mountSystemView>>,
  ): Promise<HTMLElement> {
    await wrapper.find('[data-test="left-panel-trigger"]').trigger('click')
    await flushPromises()
    expect(isOverlayOpen(wrapper)).toBe(true)
    const overlay = openOverlay()
    expect(overlay).not.toBeNull()
    return overlay!
  }

  async function mountRealShell(
    pinia = createPinia(),
    path = '/systems/sys1',
    options: {
      realSopPlaceholder?: boolean
      withGlobalShortcuts?: boolean
    } = {},
  ) {
    return mountSystemView(pinia, path, makeMembership(), true, {
      realLeftPanel: true,
      realSystemHeader: true,
      ...options,
    })
  }

  it('uses the remembered resizable width in the real overlay and keeps pin and close usable', async () => {
    installViewportMatchMedia(600)
    localStorage.setItem('panel-left-width', '220')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const panelStore = useLeftPanelStore(pinia)
    const appSettings = useAppSettingsStore(pinia)

    const overlay = await openFromHeader(wrapper)
    expect(styleWidth(overlay)).toBe('220px')
    expect(overlay.querySelector('[data-test="left-panel-close"]')).not.toBeNull()
    expect(overlay.querySelector('[data-slot="dialog-close"]')).toBeNull()

    const pin = overlay.querySelector<HTMLElement>('button[title="Pin panel"]')
    expect(pin).not.toBeNull()

    const handle = overlay.querySelector<HTMLElement>('[data-test="left-panel-overlay-resize"]')
    expect(handle).not.toBeNull()
    expect(handle!.classList.contains('touch-none')).toBe(true)

    handle!.dispatchEvent(new MouseEvent('pointerdown', { clientX: 180 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 210 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 210 }))
    await nextTick()

    expect(localStorage.getItem('panel-left-width')).toBe('250')
    expect(styleWidth(openOverlay()!)).toBe('250px')

    pin!.click()
    await flushPromises()

    expect(appSettings.sidebarPinned).toBe(true)
    expect(panelStore.mobileOpen).toBe(false)
    expect(isOverlayOpen(wrapper)).toBe(false)
    const docked = wrapper.find('[data-test="left-panel"]')
    expect(docked.classes()).toContain('flex')
    expect(styleWidth(docked)).toBe('210px')

    await wrapper.find('button[title="Unpin panel"]').trigger('click')
    await flushPromises()

    expect(appSettings.sidebarPinned).toBe(false)
    expect(panelStore.mobileOpen).toBe(true)
    expect(isOverlayOpen(wrapper)).toBe(true)
    expect(styleWidth(openOverlay()!)).toBe('250px')
    expect(docked.classes()).toContain('hidden')
  })

  it('closes the real overlay from its inline close control', async () => {
    installViewportMatchMedia(600)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)

    const overlay = await openFromHeader(wrapper)
    const close = overlay.querySelector<HTMLElement>('[data-test="left-panel-close"]')
    expect(close).not.toBeNull()

    close!.click()
    await flushPromises()

    expect(useLeftPanelStore(pinia).mobileOpen).toBe(false)
    expect(isOverlayOpen(wrapper)).toBe(false)
  })

  it('opens the overlay instead of hiding a docked panel that shrinks below the breakpoint', async () => {
    const viewport = installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const panelStore = useLeftPanelStore(pinia)

    expect(isOverlayOpen(wrapper)).toBe(false)
    expect(wrapper.find('[data-test="left-panel"]').classes()).toContain('flex')

    viewport.setWidth(600)
    await flushPromises()

    expect(panelStore.mobileOpen).toBe(true)
    expect(isOverlayOpen(wrapper)).toBe(true)
    expect(openOverlay()).not.toBeNull()
    expect(wrapper.find('[data-test="left-panel"]').classes()).toContain('hidden')
  })

  it('keeps pinned left and right panels within a narrow viewport', async () => {
    installViewportMatchMedia(320)
    localStorage.setItem('settings.sidebarPinned', 'true')
    localStorage.setItem('settings.sopPanelPinned', 'true')
    localStorage.setItem('panel-left-width', '480')
    localStorage.setItem('panel-right-width', '500')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
      realSopPlaceholder: true,
    })

    const left = wrapper.find('[data-test="left-panel"]')
    expect(left.classes()).toContain('flex')
    expect(styleWidth(left)).toBe('112px')
    expect(left.find('[data-test="left-panel-tablist"]').classes()).toContain('flex-wrap')
    const leftControls = left.find('[data-test="left-panel-controls"]')
    expect(leftControls.classes()).toContain('shrink-0')
    expect(leftControls.find('button[title="Unpin panel"]').exists()).toBe(true)

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    const right = wrapper.find('[data-test="sop-placeholder-panel"]')
    expect(right.exists()).toBe(true)
    expect(styleWidth(right)).toBe('112px')
    expect(wrapper.find('[data-test="reader-area"]').exists()).toBe(true)
    expect(right.find('[data-test="sop-panel-title"]').classes()).toContain('truncate')
    expect(right.find('[data-test="sop-panel-controls"]').classes()).toContain('shrink-0')
    expect(right.find('[data-test="sop-placeholder-pin"]').exists()).toBe(true)
    expect(right.find('[data-test="sop-placeholder-close"]').exists()).toBe(true)
  })

  it('keeps the right header controls reachable at the docked minimum width', async () => {
    installViewportMatchMedia(320)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realSopPlaceholder: true,
    })

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    const right = wrapper.find('[data-test="sop-placeholder-panel"]')
    expect((right.element as HTMLElement).style.width).toBe('112px')

    const handle = right.find('[data-test="sop-placeholder-resize"]')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 200 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 260 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 260 }))
    await nextTick()

    expect((right.element as HTMLElement).style.width).toBe('80px')
    expect(right.find('[data-test="sop-panel-title"]').classes()).toContain('truncate')
    expect(right.find('[data-test="sop-panel-header"]').classes()).toContain('px-2')
    const controls = right.find('[data-test="sop-panel-controls"]')
    expect(controls.classes()).toContain('shrink-0')

    for (const control of ['sop-placeholder-pin', 'sop-placeholder-close']) {
      const button = right.find(`[data-test="${control}"]`)
      expect(button.exists()).toBe(true)
      expect(button.classes()).toEqual(expect.arrayContaining(['h-6', 'w-6']))
    }
  })

  it('keeps the right header controls reachable at 280px', async () => {
    installViewportMatchMedia(280)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realSopPlaceholder: true,
    })

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    const right = wrapper.find('[data-test="sop-placeholder-panel"]')
    expect((right.element as HTMLElement).style.width).toBe('98px')

    const handle = right.find('[data-test="sop-placeholder-resize"]')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 200 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 240 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 240 }))
    await nextTick()

    expect((right.element as HTMLElement).style.width).toBe('80px')
    expect(right.find('[data-test="sop-panel-controls"]').classes()).toContain('shrink-0')
    for (const control of ['sop-placeholder-pin', 'sop-placeholder-close']) {
      const button = right.find(`[data-test="${control}"]`)
      expect(button.exists()).toBe(true)
      expect(button.classes()).toEqual(expect.arrayContaining(['h-6', 'w-6']))
    }
  })

  it('gives the overlay roomier bounds than the docked panel while sharing the remembered width', async () => {
    installViewportMatchMedia(320)
    localStorage.setItem('settings.sidebarPinned', 'true')
    localStorage.setItem('panel-left-width', '480')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const panelStore = useLeftPanelStore(pinia)

    const docked = wrapper.find('[data-test="left-panel"]')
    expect(styleWidth(docked)).toBe('112px')

    await wrapper.find('button[title="Unpin panel"]').trigger('click')
    await flushPromises()

    expect(panelStore.mobileOpen).toBe(true)
    const overlay = openOverlay()
    expect(overlay).not.toBeNull()
    expect(styleWidth(overlay!)).toBe('288px')
    expect(overlay!.querySelector('[data-test="left-panel-close"]')).not.toBeNull()
    expect(localStorage.getItem('panel-left-width')).toBe('480')

    const pin = overlay!.querySelector<HTMLElement>('button[title="Pin panel"]')
    expect(pin).not.toBeNull()
    pin!.click()
    await flushPromises()

    expect(panelStore.mobileOpen).toBe(false)
    expect(styleWidth(docked)).toBe('112px')
  })

  it('focuses the Tree in the visible overlay from the real keyboard shortcut', async () => {
    installViewportMatchMedia(600)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia, '/systems/sys1/rule/core-1', {
      withGlobalShortcuts: true,
    })
    const panelStore = useLeftPanelStore(pinia)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }))
    await flushPromises()
    await nextTick()

    expect(panelStore.activeTab).toBe('tree')
    expect(panelStore.mobileOpen).toBe(true)

    const overlay = openOverlay()
    expect(overlay).not.toBeNull()
    const visibleNode = overlay!.querySelector<HTMLElement>(
      'button[data-tree-node][data-rule-id="core-1"]',
    )
    expect(visibleNode).not.toBeNull()
    expect(document.activeElement).toBe(visibleNode)

    // The hidden docked copy must not consume the focus request.
    const hiddenNode = wrapper
      .find('[data-test="left-panel"]')
      .find('button[data-tree-node][data-rule-id="core-1"]')
    expect(hiddenNode.exists()).toBe(true)
    expect(document.activeElement).not.toBe(hiddenNode.element)
  })

  it('keeps the other panel shortcuts opening the requested tabs', async () => {
    installViewportMatchMedia(600)
    mockSystemLoad()
    const pinia = createPinia()
    await mountRealShell(pinia, '/systems/sys1/rule/core-1', { withGlobalShortcuts: true })
    const panelStore = useLeftPanelStore(pinia)

    for (const [key, tab] of [
      ['i', 'index'],
      ['b', 'bookmarks'],
      ['h', 'history'],
    ] as const) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      await flushPromises()

      expect(panelStore.activeTab).toBe(tab)
      expect(panelStore.mobileOpen).toBe(true)
    }
  })

  it('resizes the overlay with a touch pointer and cancels cleanly', async () => {
    installViewportMatchMedia(600)
    localStorage.setItem('panel-left-width', '220')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)

    const overlay = await openFromHeader(wrapper)
    expect(styleWidth(overlay)).toBe('220px')
    const handle = overlay.querySelector<HTMLElement>('[data-test="left-panel-overlay-resize"]')
    expect(handle).not.toBeNull()

    function touchEvent(type: string, clientX: number): MouseEvent {
      const event = new MouseEvent(type, { clientX, bubbles: true })
      Object.defineProperty(event, 'pointerType', { value: 'touch' })
      return event
    }

    handle!.dispatchEvent(touchEvent('pointerdown', 180))
    document.dispatchEvent(touchEvent('pointermove', 195))
    await nextTick()

    expect(styleWidth(openOverlay()!)).toBe('235px')

    document.dispatchEvent(touchEvent('pointercancel', 195))
    await nextTick()

    expect(document.body.style.cursor).toBe('')
    expect(document.body.style.userSelect).toBe('')
    expect(localStorage.getItem('panel-left-width')).toBe('235')

    document.dispatchEvent(touchEvent('pointermove', 260))
    expect(styleWidth(openOverlay()!)).toBe('235px')
  })

  it('uses one fractional-width predicate for docking, the header trigger, and shortcuts', async () => {
    const viewport = installViewportMatchMedia(767.5)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const panelStore = useLeftPanelStore(pinia)
    const trigger = wrapper.find('[data-test="left-panel-trigger"]')

    expect(trigger.classes()).not.toContain('hidden')

    await trigger.trigger('click')
    await flushPromises()
    expect(panelStore.mobileOpen).toBe(true)
    expect(isOverlayOpen(wrapper)).toBe(true)

    viewport.setWidth(768)
    await flushPromises()

    expect(panelStore.mobileOpen).toBe(false)
    expect(isOverlayOpen(wrapper)).toBe(false)
    expect(trigger.classes()).toContain('hidden')

    panelStore.openToTab('history')
    expect(panelStore.activeTab).toBe('history')
    expect(panelStore.mobileOpen).toBe(false)
  })

  it('closes a stale open overlay when the shell mounts in the docked layout', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    useLeftPanelStore(pinia).mobileOpen = true

    const wrapper = await mountRealShell(pinia)

    expect(useLeftPanelStore(pinia).mobileOpen).toBe(false)
    expect(isOverlayOpen(wrapper)).toBe(false)
    expect(wrapper.find('[data-test="left-panel"]').classes()).toContain('flex')
  })
})

describe('SystemView root TOC', () => {
  afterEach(() => {
    for (const wrapper of mountedWrappers.splice(0)) wrapper.unmount()
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    resetSystemMocks()
  })

  function rootRule(
    id: string,
    moduleId: string,
    number: string,
    sortOrder: number,
    parentId: string | null = null,
  ): Rule {
    return { ...makeRule(id, moduleId, number), sort_order: sortOrder, parent_id: parentId }
  }

  function mockRootTocLoad(globalRuleNumbers: boolean): void {
    const core = makeModule('core', true, 0)
    const exp = makeModule('exp', false, 1)
    const system = makeSystem('sys1')
    system.config!.global_rule_numbers = globalRuleNumbers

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
          data: {
            data: [
              rootRule('core-2', 'core', '1.2', 2),
              rootRule('core-1', 'core', '1.1', 1),
              rootRule('core-1a', 'core', '1.1.1', 1, 'core-1'),
            ],
          },
        })
      }
      if (url === '/systems/sys1/modules/exp/rules') {
        return Promise.resolve({
          ok: true,
          data: { data: [rootRule('exp-1', 'exp', 'E.1', 1)] },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })
  }

  function membershipWithSelectedModule(moduleId: string): Membership {
    return { ...makeMembership(), config: { selected_module_id: moduleId } }
  }

  it('renders the grouped TOC with one heading per active Module and no badges', async () => {
    mockRootTocLoad(false)
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      membershipWithSelectedModule('exp'),
    )
    const reader = wrapper.find('[data-test="reader-area"]')

    expect(reader.findAll('h2').map((heading) => heading.text())).toEqual([
      'Module core',
      'Module exp',
    ])
    const rows = reader.findAll('button')
    expect(rows.map((row) => row.find('span').text())).toEqual(['1.1', '1.2', 'E.1'])
    expect(reader.findAll('version-status-badge-stub')).toHaveLength(0)
  })

  it('renders the flat TOC across active Modules with a badge on every row', async () => {
    mockRootTocLoad(true)
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      membershipWithSelectedModule('exp'),
    )
    const reader = wrapper.find('[data-test="reader-area"]')

    expect(reader.findAll('h2')).toHaveLength(0)
    const rows = reader.findAll('button')
    expect(rows.map((row) => row.find('span').text())).toEqual(['1.1', '1.2', 'E.1'])
    expect(reader.findAll('version-status-badge-stub')).toHaveLength(3)
  })

  it('renders the grouped tree from each Module root list in the real shell', async () => {
    installViewportMatchMedia(900)
    mockRootTocLoad(false)
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      membershipWithSelectedModule('exp'),
      false,
      { realLeftPanel: true, realSystemHeader: true },
    )

    const nodes = wrapper
      .find('[data-test="left-panel"]')
      .findAll('button[data-tree-node]')
    expect(nodes.map((node) => node.attributes('data-rule-id'))).toEqual([
      'core-1',
      'core-2',
      'exp-1',
    ])
  })
})
