import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { Router } from 'vue-router'

// ─── Install the fake content source at both read boundaries ─────────────────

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

import SystemView from '@/views/SystemView.vue'
import RuleDetailView from '@/views/RuleDetailView.vue'
import BookmarksTab from '@/components/systems/BookmarksTab.vue'
import GlobalSearchOverlay from '@/components/GlobalSearchOverlay.vue'
import IndexTab from '@/components/systems/IndexTab.vue'
import { dialogStubs } from './helpers/dialogStubs'
import { useAuthStore } from '@/stores/auth'
import { useBookmarkStore } from '@/stores/bookmarks'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import { useReaderContextStore, type DeviceReaderContext } from '@/stores/readerContext'
import { useSystemStore } from '@/stores/system'
import {
  contentSource,
  createTestRouter,
  makeGameDatum,
  makeIndexEntry as sharedIndexEntry,
  makeMembership as sharedMembership,
  makeModule as sharedModule,
  makeRule as sharedRule,
  makeSystem as sharedSystem,
} from './helpers/fakeContentSource'
import type { SeedModuleOptions } from './helpers/fakeContentSource'
import type {
  BookmarkEntry,
  ContentMode,
  IndexEntry,
  Membership,
  Module,
  ModulePermissions,
  Rule,
  System,
  User,
} from '@/types/domain'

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
  const system = sharedSystem(id)
  system.config = { ...system.config!, global_rule_numbers: false, toc_depth: 0 }
  return system
}

const releasedReader: Partial<ModulePermissions> = {
  'content.view_draft': false,
  'content.view_released': true,
}

const moduleSpecs: SeedModuleOptions[] = [
  { id: 'core', permissions: releasedReader, isCore: true, sortOrder: 0 },
  { id: 'exp', permissions: releasedReader, isCore: false, sortOrder: 1 },
  { id: 'inactive', permissions: releasedReader, isCore: false, sortOrder: 2 },
]

const modules: Module[] = moduleSpecs.map((spec) =>
  sharedModule({ ...spec, systemId: 'sys1' }),
)

function makeRule(id: string, moduleId: string, number: string, title: string, content = ''): Rule {
  return sharedRule(id, { module_id: moduleId, number, title, content })
}

function makeIndexEntry(id: string, moduleId: string, term: string): IndexEntry {
  return sharedIndexEntry(id, { module_id: moduleId, term, definition: `${term} definition.` })
}

function makeMembership(selectedModuleId: string | null, userId = 'user1'): Membership {
  return {
    ...sharedMembership('sys1', { selected_module_id: selectedModuleId }),
    id: `mem-${userId}`,
    user_id: userId,
  }
}

function makeDeviceContext(
  overrides: Partial<DeviceReaderContext> = {},
): DeviceReaderContext {
  return {
    selectedModuleId: null,
    sourceMode: null,
    bookmarks: [],
    hiddenTopics: [],
    terrainChart: { pto: false, dto: false, bookmarks: [] },
    ...overrides,
  }
}

function makeBookmark(id: string, overrides: Partial<BookmarkEntry> = {}): BookmarkEntry {
  return {
    type: 'rule',
    id,
    mode: 'release',
    label: `Rule ${id}`,
    sublabel: id,
    ...overrides,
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
  contentSource.seedCachedSystem({
    system: makeSystem('sys1'),
    modules: moduleSpecs,
    manifest: false,
  })
  contentSource.seedCachedManifest(
    moduleSpecs.map((module) => ({
      moduleId: module.id!,
      versionId: `v-${module.id}`,
    })),
  )
  for (const moduleId of ['core', 'exp', 'inactive']) {
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId,
      versionId: `v-${moduleId}`,
      items: rulesByModule[moduleId] ?? [],
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'index',
      moduleId,
      versionId: `v-${moduleId}`,
      items: indexByModule[moduleId] ?? [],
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'game-data',
      moduleId,
      versionId: `v-${moduleId}`,
      items: [],
    })
  }
}

/** Seed a Draft copy for the given Modules, next to the Released copy. */
function seedCachedDraft(titles: Record<string, string>): void {
  for (const [moduleId, title] of Object.entries(titles)) {
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'rules',
      moduleId,
      items: [makeRule(`${moduleId}-draft`, moduleId, `L.${moduleId}`, title)],
    })
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'index',
      moduleId,
      items: [makeIndexEntry(`${moduleId}-draft-index`, moduleId, 'Draft term')],
    })
    contentSource.seedSavedCopy({ source: 'draft', kind: 'game-data', moduleId, items: [] })
  }
}

function mockOnlineSystem(): void {
  contentSource.seedServerSystem({
    id: 'sys1',
    config: { global_rule_numbers: false, toc_depth: 0 },
    modules: moduleSpecs,
  })
  contentSource.seedManifest(moduleSpecs.map((module) => ({ moduleId: module.id! })))
}

function buildRouter(): Router {
  return createTestRouter([
    { path: '/', name: 'home', component: { template: '<div />' } },
    {
      path: '/systems/:systemId',
      name: 'system',
      component: SystemView,
      children: [{ path: 'rule/:ruleId', name: 'system-rule', component: RuleDetailView }],
    },
  ])
}

const SystemHeaderStub = defineComponent({
  name: 'SystemHeader',
  setup() {
    const contentStore = useContentStore()
    const gameDataPanel = useGameDataPanelStore()
    return { contentStore, gameDataPanel }
  },
  template:
    '<button v-if="contentStore.activeSop" data-test="sop-toolbar-button" :aria-pressed="gameDataPanel.sopOpen" @click="gameDataPanel.toggleSop()">SOP</button>',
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
    realSopSurface?: boolean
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
    useReaderContextStore().remember(
      'sys1',
      makeDeviceContext({
        selectedModuleId: options.selectedModuleId ?? null,
        sourceMode: options.sourceMode ?? null,
        bookmarks: options.bookmarks ?? [],
      }),
    )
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
        ...(options.realSopSurface ? {} : { SopSurface: true }),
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
  contentSource.reset()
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
        bookmarks: [makeBookmark('exp-1')],
      },
    })

    useContentStore().beginReaderSession()

    expect(useReaderContextStore().selectedModuleId('sys1')).toBe('exp')
    expect(useReaderContextStore().bookmarks('sys1')).toEqual([
      makeBookmark('exp-1'),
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

  it('persists SOP hidden topics across a reload without a membership', () => {
    const firstPinia = createPinia()
    setActivePinia(firstPinia)
    const firstSystemStore = useSystemStore()
    firstSystemStore.currentSystem = makeSystem('sys1')
    firstSystemStore.modulesBySystem['sys1'] = modules
    useMembershipStore().setMembership('sys1', {
      ...makeMembership('exp'),
      config: {
        selected_module_id: 'exp',
        bookmarks: [],
        sop: { hidden_topics: ['night'] },
      },
    })
    useContentStore().beginReaderSession()

    // A fresh store tree, as after a reload, has no membership loaded.
    setActivePinia(createPinia())
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = modules

    expect(useReaderContextStore().hiddenTopics('sys1')).toEqual(['night'])
  })

  it('persists terrain chart preferences across a reload without a membership', () => {
    const firstPinia = createPinia()
    setActivePinia(firstPinia)
    const firstSystemStore = useSystemStore()
    firstSystemStore.currentSystem = makeSystem('sys1')
    firstSystemStore.modulesBySystem['sys1'] = modules
    useMembershipStore().setMembership('sys1', {
      ...makeMembership('exp'),
      config: {
        selected_module_id: 'exp',
        bookmarks: [],
        terrain_chart: { pto: true, dto: false, bookmarks: ['b-woods', 'unknown-row'] },
      },
    })
    useContentStore().beginReaderSession()

    expect(useReaderContextStore().terrainChart('sys1')).toEqual({
      pto: true,
      dto: false,
      bookmarks: ['b-woods'],
    })

    // A fresh store tree, as after a reload, has no membership loaded.
    setActivePinia(createPinia())
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = modules

    expect(useReaderContextStore().terrainChart('sys1')).toEqual({
      pto: true,
      dto: false,
      bookmarks: ['b-woods'],
    })
  })

  it('updates the saved SOP and terrain chart copies from membership on session start', () => {
    const firstPinia = createPinia()
    setActivePinia(firstPinia)
    const firstSystemStore = useSystemStore()
    firstSystemStore.currentSystem = makeSystem('sys1')
    firstSystemStore.modulesBySystem['sys1'] = modules
    useReaderContextStore().remember(
      'sys1',
      makeDeviceContext({ selectedModuleId: 'exp', hiddenTopics: ['old'] }),
    )
    useMembershipStore().setMembership('sys1', {
      ...makeMembership('exp'),
      config: {
        selected_module_id: 'exp',
        bookmarks: [],
        sop: { hidden_topics: ['night'] },
        terrain_chart: { pto: true, dto: true, bookmarks: ['g-cave'] },
      },
    })
    useContentStore().beginReaderSession()

    expect(useReaderContextStore().hiddenTopics('sys1')).toEqual(['night'])
    expect(useReaderContextStore().terrainChart('sys1')).toEqual({
      pto: true,
      dto: true,
      bookmarks: ['g-cave'],
    })
  })

  it('restores SOP topic selection offline when the server is down', async () => {
    const sop = makeGameDatum('core-sop', {
      module_id: 'core',
      type: 'sop',
      slug: 'sop-asop',
      name: 'Offline Sequence of Play',
      content: {
        title: 'Offline Sequence of Play',
        topics: { groups: [{ slug: 'night', label: 'Night', topics: [] }] },
        phases: [
          {
            label: 'PHASE',
            steps: [
              {
                lines: [
                  [{ type: 'text', content: 'Visible line.' }],
                  [{ type: 'text', content: 'Night line.', tags: 'night' }],
                ],
              },
            ],
          },
        ],
      },
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'game-data',
      moduleId: 'core',
      versionId: 'v-core',
      items: [sop],
    })
    useReaderContextStore().remember(
      'sys1',
      makeDeviceContext({ selectedModuleId: null, hiddenTopics: ['night'] }),
    )

    const { wrapper } = await mountSystem({
      signedIn: true,
      online: false,
      realSopSurface: true,
    })

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-sop-section="phase:0"]').trigger('click')
    await nextTick()

    expect(wrapper.text()).toContain('Visible line.')
    expect(wrapper.text()).not.toContain('Night line.')
    await wrapper.find('[data-sop-settings-trigger]').trigger('click')
    expect(
      (wrapper.find('[data-sop-topic-checkbox="night"]').element as HTMLInputElement).checked,
    ).toBe(false)

    await wrapper.find('[data-sop-topic-checkbox="night"]').setValue(true)
    await wrapper.find('[data-test="sop-panel-close"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    expect(wrapper.text()).toContain('Night line.')
    await wrapper.find('[data-sop-settings-trigger]').trigger('click')
    expect(
      (wrapper.find('[data-sop-topic-checkbox="night"]').element as HTMLInputElement).checked,
    ).toBe(true)
  })

  it('shows device bookmarks read-only and disables unavailable or non-cached sources', async () => {
    await contentSource.seedSystem({ modules: moduleSpecs })
    const contentStore = useContentStore()
    contentStore.setLocalReader(true)
    await contentStore.fetchRules('sys1', 'exp')
    useReaderContextStore().remember(
      'sys1',
      makeDeviceContext({ selectedModuleId: 'exp', bookmarks }),
    )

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

    expect(contentSource.writes('patch')).toHaveLength(0)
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
    expect(contentSource.calls.apiGet).toHaveLength(0)
    expect(contentSource.syncCalls).toHaveLength(0)
    expect(contentSource.draftSyncCalls).toHaveLength(0)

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
    expect(contentSource.calls.apiGet).toHaveLength(0)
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
    expect(contentSource.calls.apiGet).toHaveLength(0)
  })

  it('resolves and opens a cross-Module Rule link in a cached inactive Module', async () => {
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v-core',
      items: [
        makeRule('core-root', 'core', '1', 'Shared Core Chapter'),
        {
          ...makeRule('core-1', 'core', '1.1', 'Shared Core Rule', 'Read the expansion at {{L:inactive:X.1}}.'),
          parent_id: 'core-root',
        },
      ],
    })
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
    expect(contentSource.draftSyncCalls).toHaveLength(0)
    const draftRequests = contentSource.calls.apiGet
      .map((call) => call.url)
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
    expect(contentSource.calls.apiGet).toHaveLength(0)
    expect(contentSource.syncCalls).toHaveLength(0)
    expect(wrapper.text()).not.toContain('Loading…')

    // Server membership state changed while offline. Fetching it must not reset
    // the context the reader is already in or overwrite the device copy.
    const changedMembership: Membership = {
      ...makeMembership('inactive'),
      config: {
        selected_module_id: 'inactive',
        bookmarks: [makeBookmark('core-1')],
      },
    }
    contentSource.respondTo('get', '/me/memberships', {
      ok: true,
      data: { data: [changedMembership] },
    })
    await useMembershipStore().fetchMemberships()
    await flushPromises()

    expect(useMembershipStore().membership?.config?.selected_module_id).toBe('inactive')
    expect(contentStore.selectedModuleId).toBe('exp')
    expect(contentStore.activeModules.map((module) => module.id)).toEqual(['core', 'exp'])
    expect(useBookmarkStore().bookmarks).toEqual(bookmarks)
    expect(readerContextStore.selectedModuleId('sys1')).toBe('exp')
    expect(readerContextStore.bookmarks('sys1')).toEqual(bookmarks)
    expect(contentSource.writes('patch')).toHaveLength(0)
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
        bookmarks: [makeBookmark('core-1')],
      },
    }
    contentSource.respondTo('get', '/me/memberships', {
      ok: true,
      data: { data: [serverMembership] },
    })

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
    expect(contentSource.writes('patch')).toHaveLength(0)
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
        bookmarks: [makeBookmark('core-1')],
      },
    }
    contentSource.respondTo('get', '/me/memberships', {
      ok: true,
      data: { data: [serverMembership] },
    })

    useAuthStore().user = makeUser()
    await flushPromises()
    await membershipStore.fetchMemberships()

    contentSource.respondTo('patch', '/me/memberships/sys1', {
      ok: true,
      data: {
        data: {
          ...serverMembership,
          config: {
            selected_module_id: null,
            bookmarks: [makeBookmark('core-1')],
          },
        },
      },
    })

    await membershipStore.selectModule('sys1', 'inactive')
    await flushPromises()

    expect(contentStore.selectedModuleId).toBe('inactive')
    expect(readerContextStore.selectedModuleId('sys1')).toBe('inactive')

    await useBookmarkStore().addBookmark('rule', 'inactive-1')
    await flushPromises()

    const patchCalls = contentSource.writes('patch')
    const patchPayload = patchCalls[patchCalls.length - 1]?.body as {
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
  async function seedBookmarkTarget(): Promise<void> {
    await contentSource.seedSystem({ modules: moduleSpecs })
    contentSource.seedManifest({ moduleId: 'core', versionId: 'v-core' })
    await useContentStore().fetchManifest('sys1')
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v-core',
      items: [
        makeRule('core-1', 'core', '1.1', 'Shared Core Rule'),
        makeRule('core-2', 'core', '1.2', 'Second Core Rule'),
      ],
    })
    await useContentStore().fetchRules('sys1', 'core')
  }

  it('clears stale account state on logout and patches only the new account membership', async () => {
    await seedBookmarkTarget()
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
        bookmarks: [makeBookmark('exp-1')],
      },
    })
    membershipStore.subscriptions['mod1'] = { id: 'sub-1', editor: false }
    readerContextStore.remember(
      'sys1',
      makeDeviceContext({ selectedModuleId: 'exp', bookmarks }),
    )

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
        bookmarks: [makeBookmark('core-1')],
      },
    }
    contentSource.respondTo('get', '/me', { ok: true, data: { data: userB } })
    contentSource.respondTo('get', '/me/memberships', {
      ok: true,
      data: { data: [membershipB] },
    })
    await authStore.login({ email: 'user2@example.com', password: 'secret' })

    contentSource.respondTo('patch', '/me/memberships/sys1', {
      ok: true,
      data: {
        data: {
          ...membershipB,
          config: {
            ...membershipB.config,
            bookmarks: [
              ...(membershipB.config?.bookmarks ?? []),
              makeBookmark('core-2'),
            ],
          },
        },
      },
    })

    await useBookmarkStore().addBookmark('rule', 'core-2')
    await flushPromises()

    expect(authStore.user?.id).toBe('user2')
    expect(contentSource.writes('patch')).toHaveLength(1)
    const [patch] = contentSource.writes('patch')
    expect(patch?.url).toBe('/me/memberships/sys1')
    const body = patch?.body as { config: { bookmarks: BookmarkEntry[] } }
    expect(body.config.bookmarks.map((entry) => entry.id)).toEqual(['core-1', 'core-2'])
    expect(membershipStore.membership?.user_id).toBe('user2')
    expect(readerContextStore.bookmarks('sys1')).toContainEqual(
      expect.objectContaining({ id: 'core-2' }),
    )
  })

  it('refuses to patch a stale membership owned by another account', async () => {
    await seedBookmarkTarget()
    const authStore = useAuthStore()
    const membershipStore = useMembershipStore()

    authStore.user = makeUser('user2')
    membershipStore.setMembership('sys1', {
      ...makeMembership('exp', 'user1'),
      config: {
        selected_module_id: 'exp',
        bookmarks: [makeBookmark('exp-1')],
      },
    })
    contentSource.respondTo('get', '/me/memberships', { ok: true, data: { data: [] } })

    await useBookmarkStore().addBookmark('rule', 'core-2')
    await flushPromises()

    expect(contentSource.getReads('/me/memberships')).toBeGreaterThan(0)
    expect(contentSource.writes('patch')).toHaveLength(0)
    expect(membershipStore.membership).toBeNull()
  })
})
