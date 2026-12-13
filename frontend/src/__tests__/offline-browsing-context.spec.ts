import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'

const mockGet = vi.fn()
const mockPatch = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    patch: mockPatch,
    loading: mockLoading,
  })),
}))

const cacheMock = vi.hoisted(() => ({
  getCachedContent: vi.fn(),
  getCachedSystem: vi.fn(),
  getCachedManifest: vi.fn(),
  isCached: vi.fn(),
  syncSystem: vi.fn(),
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
      'content.view_live': false,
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

function makeMembership(selectedModuleId: string | null): Membership {
  return {
    id: 'mem1',
    system_id: 'sys1',
    user_id: 'user1',
    admin: false,
    config: { selected_module_id: selectedModuleId },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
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
  if (options.selectedModuleId !== undefined || options.bookmarks) {
    useReaderContextStore().remember('sys1', {
      selectedModuleId: options.selectedModuleId ?? null,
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
  mockPatch.mockReset()
  cacheMock.getCachedContent.mockReset()
  cacheMock.getCachedSystem.mockReset()
  cacheMock.getCachedManifest.mockReset()
  cacheMock.isCached.mockReset()
  cacheMock.syncSystem.mockReset()
  cacheMock.isCached.mockReturnValue(true)
  cacheMock.syncSystem.mockResolvedValue('up-to-date')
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
  it('copies a fetched membership selection and bookmarks onto the device', async () => {
    const membership: Membership = {
      ...makeMembership('exp'),
      config: {
        selected_module_id: 'exp',
        bookmarks: [{ type: 'rule', id: 'exp-1', mode: 'release' }],
      },
    }
    mockGet.mockResolvedValue({ ok: true, data: { data: [membership] } })

    await useMembershipStore().fetchMemberships()

    expect(useReaderContextStore().selectedModuleId('sys1')).toBe('exp')
    expect(useReaderContextStore().bookmarks('sys1')).toEqual([
      { type: 'rule', id: 'exp-1', mode: 'release' },
    ])
  })

  it('persists the membership selection and bookmarks and restores them without a membership', () => {
    const firstPinia = createPinia()
    setActivePinia(firstPinia)
    useMembershipStore().setMembership('sys1', {
      ...makeMembership('exp'),
      config: {
        selected_module_id: 'exp',
        bookmarks: [{ type: 'rule', id: 'exp-1', mode: 'release' }],
      },
    })

    // A fresh store tree, as after a reload, has no membership loaded.
    setActivePinia(createPinia())
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = modules

    expect(useContentStore().selectedModuleId).toBe('exp')
    expect(useBookmarkStore().bookmarks).toEqual([{ type: 'rule', id: 'exp-1', mode: 'release' }])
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

  it('keeps the selection, content, and device copy after a reconnect', async () => {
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
    expect(cacheMock.syncSystem).toHaveBeenCalled()
    expect(wrapper.text()).not.toContain('Loading…')
  })

  it('keeps the restored context when a signed-out reader signs in', async () => {
    const { wrapper } = await mountSystem({
      signedIn: false,
      selectedModuleId: 'exp',
      bookmarks,
    })
    const contentStore = useContentStore()
    const readerContextStore = useReaderContextStore()

    expect(contentStore.localReader).toBe(true)
    expect(contentStore.rulesByModule['exp']?.map((rule) => rule.id)).toEqual(['exp-1'])

    useAuthStore().user = makeUser()
    await flushPromises()

    expect(contentStore.localReader).toBe(false)
    expect(contentStore.readOnly).toBe(false)
    expect(contentStore.selectedModuleId).toBe('exp')
    expect(contentStore.rulesByModule['exp']?.map((rule) => rule.id)).toEqual(['exp-1'])
    expect(readerContextStore.bookmarks('sys1')).toEqual(bookmarks)
    expect(wrapper.text()).not.toContain('Loading…')
  })
})
