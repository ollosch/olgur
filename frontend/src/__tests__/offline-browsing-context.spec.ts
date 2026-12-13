import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'

const mockGet = vi.fn()
const mockPost = vi.fn()
const mockPatch = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: mockPost,
    put: vi.fn(),
    del: vi.fn(),
    patch: mockPatch,
    loading: mockLoading,
  })),
}))

const cacheMock = vi.hoisted(() => ({
  getCachedContent: vi.fn(),
  getCachedDraftContent: vi.fn(),
  getCachedSourceContent: vi.fn(),
  getCachedSystem: vi.fn(),
  getCachedManifest: vi.fn(),
  isCached: vi.fn(),
  syncSystem: vi.fn(),
  syncDraftSystem: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => cacheMock),
}))

import SystemView from '@/views/SystemView.vue'
import RuleDetailView from '@/views/RuleDetailView.vue'
import BookmarksTab from '@/components/systems/BookmarksTab.vue'
import GlobalSearchOverlay from '@/components/GlobalSearchOverlay.vue'
import IndexTab from '@/components/systems/IndexTab.vue'
import { dialogStubs } from './helpers/dialogStubs'
import { useAuthStore } from '@/stores/auth'
import { useBookmarkStore } from '@/stores/bookmarks'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import { useReaderContextStore } from '@/stores/readerContext'
import { useSystemStore } from '@/stores/system'
import type {
  BookmarkEntry,
  ContentMode,
  GameDatum,
  IndexEntry,
  ManifestEntry,
  Membership,
  Module,
  Rule,
  System,
  User,
} from '@/types/domain'

const emptyGameData: GameDatum[] = []

// jsdom does not implement element scrolling; the rule view scrolls to the top
// when the open Rule changes.
if (!Element.prototype.scrollTo) {
  Object.defineProperty(Element.prototype, 'scrollTo', {
    configurable: true,
    writable: true,
    value: (): void => {},
  })
}

function makeSystem(id: string): System {
  return {
    id,
    slug: id,
    name: `System ${id}`,
    description: null,
    config: {
      global_rule_numbers: false,
      sort_rules_by: 'number',
      toc_depth: 0,
      proofread_threshold: 3,
      cover_image: null,
    },
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeModule(id: string, isCore: boolean, sortOrder: number): Module {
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
      'module.update': false,
      'module.delete': false,
      'content.view_draft': false,
      'content.view_released': true,
      'content.edit': false,
      'content.proofread': false,
      'version.publish': false,
      'version.amend_latest': false,
      'subscription.manage': false,
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeRule(id: string, moduleId: string, number: string, title: string, content = ''): Rule {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    number,
    title,
    content,
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeIndexEntry(id: string, moduleId: string, term: string): IndexEntry {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    term,
    definition: `${term} definition.`,
    notes: null,
    relations: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeManifestEntry(moduleId: string): ManifestEntry {
  return {
    module_id: moduleId,
    version_id: `v-${moduleId}`,
    version_string: '1.0',
    released_at: '2024-01-01T00:00:00Z',
    revision: 0,
    content: {
      rules: `https://cdn.example.com/${moduleId}/rules.json`,
      index: `https://cdn.example.com/${moduleId}/index.json`,
      'game-data': `https://cdn.example.com/${moduleId}/game-data.json`,
    },
  }
}

function makeMembership(selectedModuleId: string | null, userId = 'user1'): Membership {
  return {
    id: `mem-${userId}`,
    system_id: 'sys1',
    user_id: userId,
    admin: false,
    config: { selected_module_id: selectedModuleId },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeUser(id = 'user1'): User {
  return {
    id,
    name: id === 'user1' ? 'Test User' : 'Other User',
    email: `${id}@example.com`,
    super_admin: false,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

const modules = [
  makeModule('core', true, 0),
  makeModule('exp', false, 1),
  makeModule('inactive', false, 2),
]

const rulesByModule: Record<string, Rule[]> = {
  core: [
    makeRule(
      'core-1',
      'core',
      '1.1',
      'Shared Core Rule',
      'Read the expansion at {{L:inactive:X.1}}.',
    ),
  ],
  exp: [makeRule('exp-1', 'exp', 'E.1', 'Shared Expansion Rule')],
  inactive: [makeRule('inactive-1', 'inactive', 'X.1', 'Shared Inactive Rule')],
}

const indexByModule: Record<string, IndexEntry[]> = {
  core: [makeIndexEntry('idx-core', 'core', 'Alpha Core')],
  exp: [makeIndexEntry('idx-exp', 'exp', 'Alpha Expansion')],
  inactive: [makeIndexEntry('idx-inactive', 'inactive', 'Alpha Inactive')],
}

function seedCache(): void {
  cacheMock.getCachedSystem.mockResolvedValue({
    system: makeSystem('sys1'),
    modules,
  })
  cacheMock.getCachedManifest.mockImplementation((_systemId: string, moduleId: string) =>
    Promise.resolve(makeManifestEntry(moduleId)),
  )
  cacheMock.getCachedContent.mockImplementation(
    (_systemId: string, moduleId: string, kind: string) => {
      if (kind === 'rules') {
        return Promise.resolve({
          version_id: `v-${moduleId}`,
          items: rulesByModule[moduleId] ?? [],
        })
      }
      if (kind === 'index') {
        return Promise.resolve({
          version_id: `v-${moduleId}`,
          items: indexByModule[moduleId] ?? [],
        })
      }
      return Promise.resolve({ version_id: `v-${moduleId}`, items: emptyGameData })
    },
  )
}

/** Seed a Draft copy for the given Modules, next to the Released copy. */
function seedCachedDraft(titles: Record<string, string>): void {
  cacheMock.getCachedDraftContent.mockImplementation(
    (_systemId: string, moduleId: string, kind: string) => {
      const title = titles[moduleId]
      if (title === undefined) return Promise.resolve(undefined)
      if (kind === 'rules') {
        return Promise.resolve({
          cachedAt: 1,
          items: [makeRule(`${moduleId}-draft`, moduleId, `L.${moduleId}`, title)],
        })
      }
      if (kind === 'index') {
        return Promise.resolve({
          cachedAt: 1,
          items: [makeIndexEntry(`${moduleId}-draft-index`, moduleId, 'Draft term')],
        })
      }
      return Promise.resolve({ cachedAt: 1, items: emptyGameData })
    },
  )
}

function mockOnlineSystem(): void {
  mockGet.mockImplementation((url: string) => {
    if (url === '/systems/sys1') {
      return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
    }
    if (url === '/systems/sys1/modules') {
      return Promise.resolve({ ok: true, data: { data: modules } })
    }
    if (url === '/systems/sys1/manifest') {
      return Promise.resolve({
        ok: true,
        data: { data: { modules: modules.map((m) => makeManifestEntry(m.id)) } },
      })
    }
    return Promise.resolve({ ok: true, data: { data: [] } })
  })
}

function buildRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      {
        path: '/systems/:systemId',
        name: 'system',
        component: SystemView,
        children: [
          { path: 'rule/:ruleId', name: 'system-rule', component: RuleDetailView },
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

const SystemHeaderStub = defineComponent({
  name: 'SystemHeader',
  emits: ['openSop'],
  template: '<button data-test="sop-toolbar-button" @click="$emit(\'openSop\')">SOP</button>',
})

interface MountedSystem {
  wrapper: VueWrapper
  router: Router
  pinia: ReturnType<typeof createPinia>
}

const mountedWrappers: VueWrapper[] = []

async function mountSystem(
  options: {
    path?: string
    signedIn?: boolean
    online?: boolean
    selectedModuleId?: string | null
    sourceMode?: ContentMode
    bookmarks?: BookmarkEntry[]
    membership?: Membership | null
    attachToBody?: boolean
  } = {},
): Promise<MountedSystem> {
  const pinia = createPinia()
  setActivePinia(pinia)
  useOnline().online.value = options.online ?? true
  useAuthStore().user = options.signedIn === false ? null : makeUser()
  if (options.membership) useMembershipStore().setMembership('sys1', options.membership)
  if (
    options.selectedModuleId !== undefined ||
    options.sourceMode !== undefined ||
    options.bookmarks
  ) {
    useReaderContextStore().remember('sys1', {
      selectedModuleId: options.selectedModuleId ?? null,
      sourceMode: options.sourceMode ?? null,
      bookmarks: options.bookmarks ?? [],
    })
  }

  const router = buildRouter()
  await router.push(options.path ?? '/systems/sys1')
  await router.isReady()

  const Root = defineComponent({ template: '<router-view />' })
  const wrapper = mount(Root, {
    attachTo: options.attachToBody ? document.body : undefined,
    global: {
      plugins: [pinia, router],
      stubs: {
        ...dialogStubs(),
        SystemHeader: SystemHeaderStub,
        SopModal: true,
        SopPlaceholder: true,
        VersionStatusBadge: true,
      },
    },
  })

  await flushPromises()
  mountedWrappers.push(wrapper)
  return { wrapper, router, pinia }
}

const bookmarks: BookmarkEntry[] = [
  {
    type: 'rule',
    id: 'exp-1',
    mode: 'release',
    label: 'E.1 Shared Expansion Rule',
    sublabel: 'E.1',
  },
  { type: 'rule', id: 'gone', mode: 'release', label: '9.9 Removed Rule', sublabel: '9.9' },
  { type: 'rule', id: 'exp-1', mode: 'draft', label: 'E.1 Shared Expansion Rule', sublabel: 'E.1' },
]

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  mockGet.mockReset()
  mockPost.mockReset()
  mockPatch.mockReset()
  cacheMock.getCachedContent.mockReset()
  cacheMock.getCachedDraftContent.mockReset()
  cacheMock.getCachedSourceContent.mockReset()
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
  cacheMock.getCachedSystem.mockReset()
  cacheMock.getCachedManifest.mockReset()
  cacheMock.isCached.mockReset()
  cacheMock.syncSystem.mockReset()
  cacheMock.syncDraftSystem.mockReset()
  cacheMock.isCached.mockReturnValue(true)
  cacheMock.syncSystem.mockResolvedValue('up-to-date')
  cacheMock.syncDraftSystem.mockResolvedValue('no-content')
  useOnline().online.value = true
  seedCache()
})

afterEach(() => {
  for (const wrapper of mountedWrappers.splice(0)) wrapper.unmount()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.body.replaceChildren()
})

describe('device reader context', () => {
  it('seeds the device copy from a signed-in reader session only when it has none', () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = modules
    useMembershipStore().setMembership('sys1', {
      ...makeMembership('exp'),
      config: {
        selected_module_id: 'exp',
        bookmarks: [{ type: 'rule', id: 'exp-1', mode: 'release' }],
      },
    })

    useContentStore().beginReaderSession()

    expect(useReaderContextStore().selectedModuleId('sys1')).toBe('exp')
    expect(useReaderContextStore().bookmarks('sys1')).toEqual([
      { type: 'rule', id: 'exp-1', mode: 'release' },
    ])
  })

  it('persists an explicit selection and restored bookmarks across a reload without a membership', () => {
    const firstPinia = createPinia()
    setActivePinia(firstPinia)
    const firstSystemStore = useSystemStore()
    firstSystemStore.currentSystem = makeSystem('sys1')
    firstSystemStore.modulesBySystem['sys1'] = modules
    useMembershipStore().setMembership('sys1', {
      ...makeMembership('exp'),
      config: { selected_module_id: 'exp', bookmarks },
    })
    useContentStore().beginReaderSession()

    // A fresh store tree, as after a reload, has no membership loaded.
    setActivePinia(createPinia())
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = modules

    expect(useContentStore().selectedModuleId).toBe('exp')
    expect(useBookmarkStore().bookmarks).toEqual(bookmarks)
  })

  it('shows device bookmarks read-only and disables unavailable or non-cached sources', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = modules
    const contentStore = useContentStore()
    contentStore.setLocalReader(true)
    contentStore.rulesByModule['exp'] = rulesByModule['exp']!
    useReaderContextStore().remember('sys1', { selectedModuleId: 'exp', bookmarks })

    const bookmarkStore = useBookmarkStore()
    const resolved = bookmarkStore.resolvedBookmarks
    const byKey = (id: string, mode: string) =>
      resolved.find((entry) => entry.entry.id === id && entry.mode === mode)

    expect(byKey('exp-1', 'release')?.available).toBe(true)
    expect(byKey('gone', 'release')?.available).toBe(false)
    expect(byKey('gone', 'release')?.label).toBe('9.9 Removed Rule')
    expect(byKey('exp-1', 'draft')?.available).toBe(false)

    await bookmarkStore.addBookmark('rule', 'exp-1')
    await bookmarkStore.removeBookmark('rule', 'exp-1', 'release')

    expect(mockPatch).not.toHaveBeenCalled()
  })
})

describe('signed-out and offline reader', () => {
  it('restores the last Module with Core-plus-one Tree, Index, and search', async () => {
    const { wrapper, pinia } = await mountSystem({
      signedIn: false,
      selectedModuleId: 'exp',
      bookmarks,
    })
    const contentStore = useContentStore()

    expect(contentStore.localReader).toBe(true)
    expect(contentStore.readOnly).toBe(true)
    expect(contentStore.activeModules.map((module) => module.id)).toEqual(['core', 'exp'])
    expect(contentStore.readableModules.map((module) => module.id)).toEqual([
      'core',
      'exp',
      'inactive',
    ])

    expect(wrapper.text()).toContain('Module core')
    expect(wrapper.text()).toContain('Module exp')
    expect(wrapper.text()).not.toContain('Module inactive')
    expect(wrapper.text()).toContain('Shared Core Rule')
    expect(wrapper.text()).toContain('Shared Expansion Rule')
    expect(wrapper.text()).not.toContain('Shared Inactive Rule')

    const index = mount(IndexTab, { global: { plugins: [pinia] } })
    const alpha = index.findAll('button').find((button) => button.text() === 'A')
    expect(alpha).toBeDefined()
    await alpha!.trigger('click')

    expect(index.text()).toContain('Alpha Core')
    expect(index.text()).toContain('Alpha Expansion')
    expect(index.text()).not.toContain('Alpha Inactive')
    index.unmount()

    const search = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, buildRouter()],
        stubs: { ...dialogStubs(), IndexEntryResult: true },
      },
    })
    await search.find('input').setValue('shared')

    expect(search.text()).toContain('Shared Core Rule')
    expect(search.text()).toContain('Shared Expansion Rule')
    expect(search.text()).not.toContain('Shared Inactive Rule')
    search.unmount()
  })

  it('opens a cached Draft source cold offline and switches between cached sources', async () => {
    seedCachedDraft({ core: 'Draft Core Rule', exp: 'Draft Expansion Rule' })
    const { wrapper } = await mountSystem({
      signedIn: false,
      online: false,
      selectedModuleId: 'exp',
      sourceMode: 'draft',
    })
    const contentStore = useContentStore()

    expect(contentStore.localReader).toBe(true)
    expect(contentStore.readOnly).toBe(true)
    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.canSwitchView).toBe(true)
    expect(contentStore.rulesByModule['core']?.map((rule) => rule.title)).toEqual([
      'Draft Core Rule',
    ])
    expect(contentStore.rulesByModule['exp']?.map((rule) => rule.title)).toEqual([
      'Draft Expansion Rule',
    ])
    expect(wrapper.text()).toContain('Draft Core Rule')
    expect(mockGet).not.toHaveBeenCalled()
    expect(cacheMock.syncSystem).not.toHaveBeenCalled()
    expect(cacheMock.syncDraftSystem).not.toHaveBeenCalled()

    await contentStore.switchViewMode('release')
    await flushPromises()

    expect(contentStore.effectiveViewMode).toBe('release')
    expect(contentStore.rulesByModule['core']?.map((rule) => rule.title)).toEqual([
      'Shared Core Rule',
    ])
    expect(useReaderContextStore().sourceMode('sys1')).toBe('release')

    await contentStore.switchViewMode('draft')
    await flushPromises()

    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.rulesByModule['core']?.map((rule) => rule.title)).toEqual([
      'Draft Core Rule',
    ])
    expect(useReaderContextStore().sourceMode('sys1')).toBe('draft')
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('reports a missing selected source instead of falling back to the other cached source', async () => {
    const { wrapper } = await mountSystem({
      signedIn: false,
      online: false,
      selectedModuleId: 'exp',
      sourceMode: 'draft',
    })
    const contentStore = useContentStore()

    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.selectedSourceMissing).toBe(true)
    expect(contentStore.rulesByModule['core']).toBeUndefined()
    expect(wrapper.find('[data-test="source-missing"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('The selected Draft source is not available')
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('resolves and opens a cross-Module Rule link in a cached inactive Module', async () => {
    const { wrapper, router } = await mountSystem({
      path: '/systems/sys1/rule/core-1',
      signedIn: false,
      selectedModuleId: 'exp',
      attachToBody: true,
    })
    const contentStore = useContentStore()

    const link = wrapper.find('a[data-rule-number="X.1"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes('data-rule-state')).toBe('inactive')

    await link.trigger('click')
    await flushPromises()
    await nextTick()
    await flushPromises()

    expect(router.currentRoute.value.params['ruleId']).toBe('inactive-1')
    expect(contentStore.activeModules.map((module) => module.id)).toEqual(['core', 'exp'])
  })

  it('lists earlier bookmarks read-only and disables unavailable ones', async () => {
    const { router, pinia } = await mountSystem({
      signedIn: false,
      selectedModuleId: 'exp',
      bookmarks,
    })

    const panel = mount(BookmarksTab, { global: { plugins: [pinia, router] } })
    await flushPromises()

    expect(panel.find('[data-test="bookmarks-readonly"]').exists()).toBe(true)
    expect(panel.text()).toContain('Shared Expansion Rule')
    expect(panel.text()).toContain('Removed Rule')

    const rows = panel.findAll('.group')
    expect(rows).toHaveLength(3)
    expect(rows.filter((row) => row.find('button[disabled]').exists())).toHaveLength(2)
    expect(panel.find('button[title="Remove bookmark"]').exists()).toBe(false)

    const available = rows.find(
      (row) =>
        row.text().includes('Shared Expansion Rule') && !row.find('button[disabled]').exists(),
    )
    expect(available).toBeDefined()
    await available!.find('button').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.params['ruleId']).toBe('exp-1')
    panel.unmount()
  })

  it('keeps a saved Draft readable when the server revokes Draft access', async () => {
    seedCachedDraft({ core: 'Saved Draft Core', exp: 'Saved Draft Expansion' })
    mockOnlineSystem()

    const { wrapper } = await mountSystem({
      signedIn: true,
      online: true,
      sourceMode: 'draft',
    })
    const contentStore = useContentStore()

    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.readOnly).toBe(false)
    expect(contentStore.rulesByModule['core']?.map((rule) => rule.title)).toEqual([
      'Saved Draft Core',
    ])
    expect(contentStore.draftAccessUnverified).toBe(true)
    expect(wrapper.find('[data-test="draft-access-unverified"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Draft is read-only')

    // Revoked Draft permission never starts a new Draft download.
    expect(cacheMock.syncDraftSystem).not.toHaveBeenCalled()
    const draftRequests = mockGet.mock.calls
      .map((call) => call[0] as string)
      .filter((url) => url.endsWith('/rules') || url.endsWith('/index-entries'))
    expect(draftRequests).toEqual([])
  })

  it('keeps the selection, content, and device copy after a reconnect without checking versions', async () => {
    const { wrapper } = await mountSystem({
      signedIn: true,
      online: false,
      selectedModuleId: 'exp',
      bookmarks,
    })
    const contentStore = useContentStore()
    const readerContextStore = useReaderContextStore()

    expect(contentStore.readOnly).toBe(true)
    expect(contentStore.selectedModuleId).toBe('exp')
    expect(contentStore.rulesByModule['exp']?.map((rule) => rule.id)).toEqual(['exp-1'])

    mockOnlineSystem()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    window.dispatchEvent(new Event('online'))
    await flushPromises()
    await nextTick()
    await flushPromises()

    expect(useOnline().offline.value).toBe(false)
    expect(contentStore.readOnly).toBe(false)
    expect(contentStore.selectedModuleId).toBe('exp')
    expect(contentStore.activeModules.map((module) => module.id)).toEqual(['core', 'exp'])
    expect(contentStore.rulesByModule['exp']?.map((rule) => rule.id)).toEqual(['exp-1'])
    expect(readerContextStore.selectedModuleId('sys1')).toBe('exp')
    expect(readerContextStore.bookmarks('sys1')).toEqual(bookmarks)
    // Reconnecting only restores connectivity: no version check, refresh, or
    // content request runs against the already-open reader.
    expect(mockGet).not.toHaveBeenCalled()
    expect(cacheMock.syncSystem).not.toHaveBeenCalled()
    expect(wrapper.text()).not.toContain('Loading…')

    // Server membership state changed while offline. Fetching it must not reset
    // the context the reader is already in or overwrite the device copy.
    const changedMembership: Membership = {
      ...makeMembership('inactive'),
      config: {
        selected_module_id: 'inactive',
        bookmarks: [{ type: 'rule', id: 'core-1', mode: 'release' }],
      },
    }
    const systemLoad = mockGet.getMockImplementation()!
    mockGet.mockImplementation((url: string) =>
      url === '/me/memberships'
        ? Promise.resolve({ ok: true, data: { data: [changedMembership] } })
        : systemLoad(url),
    )
    await useMembershipStore().fetchMemberships()
    await flushPromises()

    expect(useMembershipStore().membership?.config?.selected_module_id).toBe('inactive')
    expect(contentStore.selectedModuleId).toBe('exp')
    expect(contentStore.activeModules.map((module) => module.id)).toEqual(['core', 'exp'])
    expect(useBookmarkStore().bookmarks).toEqual(bookmarks)
    expect(readerContextStore.selectedModuleId('sys1')).toBe('exp')
    expect(readerContextStore.bookmarks('sys1')).toEqual(bookmarks)
    expect(mockPatch).not.toHaveBeenCalled()
  })

  it('keeps the restored context when signing in fetches a different membership', async () => {
    const { wrapper } = await mountSystem({
      signedIn: false,
      selectedModuleId: 'exp',
      bookmarks,
    })
    const contentStore = useContentStore()
    const membershipStore = useMembershipStore()
    const readerContextStore = useReaderContextStore()

    expect(contentStore.localReader).toBe(true)
    expect(contentStore.rulesByModule['exp']?.map((rule) => rule.id)).toEqual(['exp-1'])

    const serverMembership: Membership = {
      ...makeMembership(null),
      config: {
        selected_module_id: null,
        bookmarks: [{ type: 'rule', id: 'core-1', mode: 'release' }],
      },
    }
    mockGet.mockResolvedValue({ ok: true, data: { data: [serverMembership] } })

    useAuthStore().user = makeUser()
    await flushPromises()
    await membershipStore.fetchMemberships()
    await flushPromises()

    expect(contentStore.localReader).toBe(false)
    expect(contentStore.readOnly).toBe(false)
    expect(membershipStore.membership?.config?.selected_module_id).toBeNull()
    expect(membershipStore.membership?.config?.bookmarks).toEqual(
      serverMembership.config?.bookmarks,
    )

    // The open reader keeps its Module and bookmarks; the device copy is not
    // overwritten and nothing is written back to the server.
    expect(contentStore.selectedModuleId).toBe('exp')
    expect(contentStore.activeModules.map((module) => module.id)).toEqual(['core', 'exp'])
    expect(useBookmarkStore().bookmarks).toEqual(bookmarks)
    expect(readerContextStore.selectedModuleId('sys1')).toBe('exp')
    expect(readerContextStore.bookmarks('sys1')).toEqual(bookmarks)
    expect(mockPatch).not.toHaveBeenCalled()
    expect(wrapper.text()).not.toContain('Loading…')
  })

  it('applies explicit selection and bookmark changes after sign-in from the account copy', async () => {
    const { router } = await mountSystem({
      signedIn: false,
      selectedModuleId: 'exp',
      bookmarks,
    })
    const contentStore = useContentStore()
    const membershipStore = useMembershipStore()
    const readerContextStore = useReaderContextStore()
    const serverMembership: Membership = {
      ...makeMembership(null),
      config: {
        selected_module_id: null,
        bookmarks: [{ type: 'rule', id: 'core-1', mode: 'release' }],
      },
    }
    mockGet.mockResolvedValue({ ok: true, data: { data: [serverMembership] } })

    useAuthStore().user = makeUser()
    await flushPromises()
    await membershipStore.fetchMemberships()

    mockPatch.mockImplementation((_url: string, body: { config: Membership['config'] }) =>
      Promise.resolve({
        ok: true,
        data: {
          data: {
            ...serverMembership,
            config: {
              ...serverMembership.config,
              ...body.config,
            },
          },
        },
      }),
    )

    await membershipStore.selectModule('sys1', 'inactive')
    await flushPromises()

    expect(contentStore.selectedModuleId).toBe('inactive')
    expect(readerContextStore.selectedModuleId('sys1')).toBe('inactive')

    await useBookmarkStore().addBookmark('rule', 'inactive-1')
    await flushPromises()

    const patchCalls = mockPatch.mock.calls
    const patchPayload = patchCalls[patchCalls.length - 1]?.[1] as {
      config: { bookmarks: BookmarkEntry[] }
    }
    expect(patchPayload.config.bookmarks.map((entry) => entry.id)).toEqual(['core-1', 'inactive-1'])
    expect(useBookmarkStore().bookmarks).toEqual([
      ...bookmarks,
      expect.objectContaining({ id: 'inactive-1', mode: 'release' }),
    ])
    expect(readerContextStore.bookmarks('sys1')).toEqual(useBookmarkStore().bookmarks)
    expect(router.currentRoute.value.name).toBe('system')
  })
})

describe('account transition isolation', () => {
  function seedBookmarkTarget(): void {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = modules
    useContentStore().rulesByModule['core'] = [
      makeRule('core-2', 'core', '1.2', 'Second Core Rule'),
    ]
  }

  it('clears stale account state on logout and patches only the new account membership', async () => {
    seedBookmarkTarget()
    const authStore = useAuthStore()
    const systemStore = useSystemStore()
    const membershipStore = useMembershipStore()
    const readerContextStore = useReaderContextStore()

    authStore.user = makeUser('user1')
    systemStore.initialized = true
    membershipStore.setMembership('sys1', {
      ...makeMembership('exp', 'user1'),
      config: {
        selected_module_id: 'exp',
        bookmarks: [{ type: 'rule', id: 'exp-1', mode: 'release' }],
      },
    })
    membershipStore.subscriptions['mod1'] = { id: 'sub-1', editor: false }
    readerContextStore.remember('sys1', { selectedModuleId: 'exp', bookmarks })

    mockPost.mockResolvedValue({ ok: true, data: undefined })
    await authStore.logout()

    expect(authStore.user).toBeNull()
    expect(membershipStore.membership).toBeNull()
    expect(membershipStore.subscriptions).toEqual({})
    expect(systemStore.initialized).toBe(false)
    expect(readerContextStore.session).toBeNull()
    expect(readerContextStore.selectedModuleId('sys1')).toBe('exp')

    const userB = makeUser('user2')
    const membershipB: Membership = {
      ...makeMembership('core', 'user2'),
      config: {
        selected_module_id: 'core',
        bookmarks: [{ type: 'rule', id: 'core-1', mode: 'release' }],
      },
    }
    mockPost.mockResolvedValue({ ok: true, data: undefined })
    mockGet.mockImplementation((url: string) => {
      if (url === '/me') return Promise.resolve({ ok: true, data: { data: userB } })
      if (url === '/me/memberships') {
        return Promise.resolve({ ok: true, data: { data: [membershipB] } })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })
    await authStore.login({ email: 'user2@example.com', password: 'secret' })

    mockPatch.mockResolvedValue({
      ok: true,
      data: {
        data: {
          ...membershipB,
          config: {
            ...membershipB.config,
            bookmarks: [
              ...(membershipB.config?.bookmarks ?? []),
              { type: 'rule', id: 'core-2', mode: 'release' },
            ],
          },
        },
      },
    })

    await useBookmarkStore().addBookmark('rule', 'core-2')
    await flushPromises()

    expect(authStore.user?.id).toBe('user2')
    expect(mockPatch).toHaveBeenCalledTimes(1)
    const [url, body] = mockPatch.mock.calls[0] as [
      string,
      { config: { bookmarks: BookmarkEntry[] } },
    ]
    expect(url).toBe('/me/memberships/sys1')
    expect(body.config.bookmarks.map((entry) => entry.id)).toEqual(['core-1', 'core-2'])
    expect(membershipStore.membership?.user_id).toBe('user2')
    expect(readerContextStore.bookmarks('sys1')).toContainEqual(
      expect.objectContaining({ id: 'core-2' }),
    )
  })

  it('refuses to patch a stale membership owned by another account', async () => {
    seedBookmarkTarget()
    const authStore = useAuthStore()
    const membershipStore = useMembershipStore()

    authStore.user = makeUser('user2')
    membershipStore.setMembership('sys1', {
      ...makeMembership('exp', 'user1'),
      config: {
        selected_module_id: 'exp',
        bookmarks: [{ type: 'rule', id: 'exp-1', mode: 'release' }],
      },
    })
    mockGet.mockResolvedValue({ ok: true, data: { data: [] } })

    await useBookmarkStore().addBookmark('rule', 'core-2')
    await flushPromises()

    expect(mockGet).toHaveBeenCalledWith('/me/memberships')
    expect(mockPatch).not.toHaveBeenCalled()
    expect(membershipStore.membership).toBeNull()
  })
})
