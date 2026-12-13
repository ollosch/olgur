import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi and the cache/network seams so a switch can be held open ─────
const mockGet = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    put: vi.fn(),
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

const { mockGetCachedSourceContent } = vi.hoisted(() => ({
  mockGetCachedSourceContent: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => ({
    getCachedSourceContent: mockGetCachedSourceContent,
  })),
}))

vi.mock('@/components/ui/scroll-area', () => ({
  ScrollArea: defineComponent({ name: 'ScrollAreaStub', template: '<div><slot /></div>' }),
}))

import BookmarksTab from '@/components/systems/BookmarksTab.vue'
import HistoryTab from '@/components/systems/HistoryTab.vue'
import { useContentStore } from '@/stores/content'
import { useHistoryStore } from '@/stores/history'
import { useMembershipStore } from '@/stores/membership'
import { useReaderContextStore } from '@/stores/readerContext'
import { useReaderSessionStore } from '@/stores/readerSession'
import { useSystemStore } from '@/stores/system'
import { useOnline } from '@/composables/useOnline'
import type {
  BookmarkEntry,
  ManifestEntry,
  Membership,
  Module,
  ModulePermissions,
  Rule,
  System,
} from '@/types/domain'

// ─── Fixtures ────────────────────────────────────────────────────────────────

function makePermissions(overrides: Partial<ModulePermissions> = {}): ModulePermissions {
  return {
    'module.update': false,
    'module.delete': false,
    'content.view_draft': false,
    'content.view_released': false,
    'content.edit': false,
    'content.proofread': false,
    'version.publish': false,
    'version.amend_latest': false,
    'subscription.manage': false,
    ...overrides,
  }
}

function makeSystem(id = 'sys1'): System {
  return {
    id,
    slug: id,
    name: `System ${id}`,
    description: null,
    config: null,
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeModule(id: string, permissions: ModulePermissions): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: true,
    sort_order: 0,
    draft_revision: 0,
    permissions,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

const bothSources = makePermissions({
  'content.view_draft': true,
  'content.view_released': true,
})

function makeRule(id: string, number: string, title: string, moduleId = 'mod1'): Rule {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    number,
    title,
    content: '',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeManifestEntry(moduleId = 'mod1'): ManifestEntry {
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

function cachedCopy<T>(source: 'draft' | 'release', moduleId: string, items: T[]) {
  return {
    source,
    versionId: source === 'release' ? `v-${moduleId}` : null,
    cachedAt: null,
    items,
  }
}

function seedSystem(modules: Module[]): void {
  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem()
  systemStore.modulesBySystem['sys1'] = modules
}

/** Choose the displayed content source through the saved device choice. */
function selectSource(store: ReturnType<typeof useContentStore>, mode: 'draft' | 'release'): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  store.initializeSourceMode()
}

describe('contentStore.switchViewMode — one source-switch transaction', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    useOnline().online.value = true
    mockGet.mockReset()
    mockGet.mockResolvedValue({ ok: true, data: { data: [] } })
    mockRequest.mockReset()
    mockRequest.mockResolvedValue([])
    mockGetCachedSourceContent.mockReset()
    mockGetCachedSourceContent.mockResolvedValue(undefined)
  })

  it('keeps the outgoing source and open Rule until a slow target is ready, then commits atomically', async () => {
    seedSystem([makeModule('mod1', bothSources)])
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()

    let resolveReleasedRules: ((value: unknown) => void) | undefined
    let releasedRulesRequested = false
    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, moduleId: string, source: string, kind: string) => {
        if (source === 'release' && kind === 'rules') {
          releasedRulesRequested = true
          return new Promise((resolve) => {
            resolveReleasedRules = resolve
          })
        }
        if (source === 'draft' && kind === 'rules') {
          return Promise.resolve(
            cachedCopy('draft', moduleId, [makeRule('draft-1', '1.1', 'Draft Rule')]),
          )
        }
        return Promise.resolve(undefined)
      },
    )

    selectSource(store, 'draft')
    await store.fetchRules('sys1', 'mod1')
    expect(store.rulesById.get('draft-1')?.title).toBe('Draft Rule')

    const pending = store.switchViewMode('release', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })
    await vi.waitFor(() => expect(releasedRulesRequested).toBe(true))

    // Nothing is presented as selected until the target maps are ready.
    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesById.get('draft-1')?.title).toBe('Draft Rule')
    expect(store.viewSwitching).toBe(true)

    resolveReleasedRules?.(
      cachedCopy('release', 'mod1', [makeRule('snap-1', '1.1', 'Released Rule')]),
    )
    const outcome = await pending

    expect(outcome).toMatchObject({
      ok: true,
      reason: 'switched',
      mode: 'release',
      ruleId: 'snap-1',
    })
    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesById.has('draft-1')).toBe(false)
    expect(store.rulesById.get('snap-1')?.title).toBe('Released Rule')
    expect(store.viewSwitching).toBe(false)
  })

  it('reports an unavailable target and leaves the current reader untouched', async () => {
    seedSystem([makeModule('mod1', makePermissions({ 'content.view_draft': true }))])
    const store = useContentStore()
    selectSource(store, 'draft')
    store.rulesByModule['mod1'] = [makeRule('draft-1', '1.1', 'Draft Rule')]

    const outcome = await store.switchViewMode('release')

    expect(outcome).toMatchObject({ ok: false, reason: 'unavailable', mode: 'draft' })
    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesById.has('draft-1')).toBe(true)
    expect(store.hasContentLoadFailures).toBe(false)
  })

  it('reports a completely failed target and keeps the current content intact', async () => {
    seedSystem([makeModule('mod1', bothSources)])
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()
    selectSource(store, 'draft')
    store.rulesByModule['mod1'] = [makeRule('draft-1', '1.1', 'Draft Rule')]

    mockRequest.mockRejectedValue({ type: 'network' })

    const outcome = await store.switchViewMode('release', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })

    expect(outcome).toMatchObject({ ok: false, reason: 'failed', mode: 'draft' })
    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesById.get('draft-1')?.title).toBe('Draft Rule')
    // A refused switch must not pollute the active reader's failure banner.
    expect(store.hasContentLoadFailures).toBe(false)
    expect(store.viewSwitching).toBe(false)
  })

  it('commits an empty but successfully loaded target', async () => {
    seedSystem([makeModule('mod1', makePermissions({ 'content.view_released': true }))])
    const store = useContentStore()

    const outcome = await store.switchViewMode('release')

    expect(outcome).toMatchObject({ ok: true, reason: 'switched', mode: 'release', failures: [] })
    expect(store.effectiveViewMode).toBe('release')
    expect(store.releaseViewEmpty).toBe(true)
  })

  it('commits a partially loaded target with its per-kind failures', async () => {
    seedSystem([makeModule('mod1', bothSources)])
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()
    selectSource(store, 'draft')
    store.rulesByModule['mod1'] = [makeRule('draft-1', '1.1', 'Draft Rule')]

    mockGetCachedSourceContent.mockImplementation((_s, moduleId, source, kind) => {
      if (source !== 'release') return Promise.resolve(undefined)
      if (kind === 'rules') {
        return Promise.resolve(
          cachedCopy('release', moduleId, [makeRule('snap-1', '1.1', 'Released Rule')]),
        )
      }
      if (kind === 'game-data') return Promise.resolve(cachedCopy('release', moduleId, []))
      return Promise.resolve(undefined)
    })
    mockRequest.mockImplementation(({ url }: { url: string }) =>
      url.endsWith('/index.json') ? Promise.reject({ type: 'network' }) : Promise.resolve([]),
    )

    const outcome = await store.switchViewMode('release', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })

    expect(outcome).toMatchObject({ ok: true, reason: 'switched', mode: 'release' })
    expect(outcome.failures).toEqual([{ moduleId: 'mod1', kind: 'index' }])
    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesById.get('snap-1')?.title).toBe('Released Rule')
    expect(store.hasContentLoadFailures).toBe(true)
  })

  it('refuses a concurrent switch without committing it', async () => {
    seedSystem([makeModule('mod1', bothSources)])
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()
    selectSource(store, 'draft')

    let resolveReleasedRules: ((value: unknown) => void) | undefined
    mockGetCachedSourceContent.mockImplementation((_s, moduleId, source, kind) => {
      if (source === 'release' && kind === 'rules') {
        return new Promise((resolve) => {
          resolveReleasedRules = resolve
        })
      }
      if (source === 'draft' && kind === 'rules') {
        return Promise.resolve(
          cachedCopy('draft', moduleId, [makeRule('draft-1', '1.1', 'Draft Rule')]),
        )
      }
      return Promise.resolve(undefined)
    })
    await store.fetchRules('sys1', 'mod1')

    const pending = store.switchViewMode('release')
    await vi.waitFor(() => expect(resolveReleasedRules).toBeDefined())

    const second = await store.switchViewMode('draft', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })

    expect(second).toMatchObject({ ok: false, reason: 'busy', mode: 'draft' })
    expect(store.effectiveViewMode).toBe('draft')

    resolveReleasedRules?.(
      cachedCopy('release', 'mod1', [makeRule('snap-1', '1.1', 'Released Rule')]),
    )
    const first = await pending
    expect(first).toMatchObject({ ok: true, reason: 'switched', mode: 'release' })
  })

  it('discards a preparation whose reader session was superseded', async () => {
    seedSystem([makeModule('mod1', bothSources)])
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()
    selectSource(store, 'draft')
    store.rulesByModule['mod1'] = [makeRule('draft-1', '1.1', 'Draft Rule')]

    let resolveReleasedRules: ((value: unknown) => void) | undefined
    mockGetCachedSourceContent.mockImplementation((_s, moduleId, source, kind) => {
      if (source === 'release' && kind === 'rules') {
        return new Promise((resolve) => {
          resolveReleasedRules = resolve
        })
      }
      return Promise.resolve(undefined)
    })

    const pending = store.switchViewMode('release')
    await vi.waitFor(() => expect(resolveReleasedRules).toBeDefined())

    useReaderSessionStore().open('sys1')
    resolveReleasedRules?.(
      cachedCopy('release', 'mod1', [makeRule('snap-1', '1.1', 'Released Rule')]),
    )
    const outcome = await pending

    expect(outcome).toMatchObject({ ok: false, reason: 'stale', mode: 'draft' })
    expect(store.rulesById.get('draft-1')?.title).toBe('Draft Rule')
    expect(store.rulesById.has('snap-1')).toBe(false)
  })

  it('translates an older snapshot Rule by number when its id differs', async () => {
    seedSystem([makeModule('mod1', bothSources)])
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()
    selectSource(store, 'draft')
    store.rulesByModule['mod1'] = [makeRule('draft-1', '1.1', 'Draft Rule')]

    mockGetCachedSourceContent.mockImplementation((_s, moduleId, source, kind) =>
      source === 'release' && kind === 'rules'
        ? Promise.resolve(
            cachedCopy('release', moduleId, [makeRule('snap-1', '1.1', 'Released Rule')]),
          )
        : Promise.resolve(undefined),
    )

    const outcome = await store.switchViewMode('release', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })

    expect(outcome).toMatchObject({ ok: true, reason: 'switched', ruleId: 'snap-1' })
  })

  it('reports unchanged for the already selected source and still translates the open Rule', async () => {
    seedSystem([makeModule('mod1', bothSources)])
    const store = useContentStore()
    selectSource(store, 'draft')
    store.rulesByModule['mod1'] = [makeRule('draft-1', '1.1', 'Draft Rule')]

    const outcome = await store.switchViewMode('draft', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })

    expect(outcome).toMatchObject({
      ok: true,
      reason: 'unchanged',
      mode: 'draft',
      ruleId: 'draft-1',
    })
  })
})

// ─── Bookmark and history entry points ───────────────────────────────────────

function makeMembership(bookmarks: BookmarkEntry[]): Membership {
  return {
    id: 'mem1',
    system_id: 'sys1',
    user_id: 'user1',
    admin: false,
    config: { bookmarks },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function buildRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/systems/:systemId', name: 'system', component: { template: '<div />' } },
      {
        path: '/systems/:systemId/rule/:ruleId',
        name: 'system-rule',
        component: { template: '<div />' },
      },
    ],
  })
}

async function mountAt(path: string, component: unknown) {
  const router = buildRouter()
  await router.push(path)
  await router.isReady()
  const wrapper = mount(component as never, { global: { plugins: [router] } })
  await flushPromises()
  return { router, wrapper }
}

function seedReleaseSource(items: Rule[]): void {
  mockGetCachedSourceContent.mockImplementation((_s, moduleId, source, kind) =>
    source === 'release' && kind === 'rules'
      ? Promise.resolve(cachedCopy('release', moduleId, items))
      : Promise.resolve(undefined),
  )
}

function seedOpenDraftRule(): ReturnType<typeof useContentStore> {
  seedSystem([makeModule('mod1', bothSources)])
  const store = useContentStore()
  store.manifestByModule['mod1'] = makeManifestEntry()
  selectSource(store, 'draft')
  store.rulesByModule['mod1'] = [makeRule('draft-1', '1.1', 'Draft Rule')]
  return store
}

describe('source switch — bookmark and history entry points', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    useOnline().online.value = true
    mockGet.mockReset()
    mockGet.mockResolvedValue({ ok: true, data: { data: [] } })
    mockRequest.mockReset()
    mockRequest.mockResolvedValue([])
    mockGetCachedSourceContent.mockReset()
    mockGetCachedSourceContent.mockResolvedValue(undefined)
  })

  it('opens a bookmark through the committed switch with its translated Rule id', async () => {
    const store = seedOpenDraftRule()
    seedReleaseSource([makeRule('snap-1', '1.1', 'Released Rule')])
    useMembershipStore().setMembership(
      'sys1',
      makeMembership([
        { type: 'rule', id: 'draft-1', mode: 'release', label: '1.1 Draft Rule', sublabel: '1.1' },
      ]),
    )

    const { router, wrapper } = await mountAt('/systems/sys1/rule/draft-1', BookmarksTab)
    await wrapper.findAll('.group')[0]!.find('button').trigger('click')
    await flushPromises()

    expect(store.effectiveViewMode).toBe('release')
    expect(router.currentRoute.value.params['ruleId']).toBe('snap-1')
  })

  it('does not navigate a bookmark until the switch has committed', async () => {
    const store = seedOpenDraftRule()
    let resolveReleasedRules: ((value: unknown) => void) | undefined
    mockGetCachedSourceContent.mockImplementation((_s, moduleId, source, kind) => {
      if (source === 'release' && kind === 'rules') {
        return new Promise((resolve) => {
          resolveReleasedRules = resolve
        })
      }
      return Promise.resolve(undefined)
    })
    useMembershipStore().setMembership(
      'sys1',
      makeMembership([
        { type: 'rule', id: 'draft-1', mode: 'release', label: '1.1 Draft Rule', sublabel: '1.1' },
      ]),
    )

    const { router, wrapper } = await mountAt('/systems/sys1/rule/draft-1', BookmarksTab)
    await wrapper.findAll('.group')[0]!.find('button').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.params['ruleId']).toBe('draft-1')
    expect(store.effectiveViewMode).toBe('draft')

    resolveReleasedRules?.(
      cachedCopy('release', 'mod1', [makeRule('snap-1', '1.1', 'Released Rule')]),
    )
    await flushPromises()

    expect(router.currentRoute.value.params['ruleId']).toBe('snap-1')
  })

  it('leaves the reader in place when a bookmark switch is refused', async () => {
    const store = seedOpenDraftRule()
    mockRequest.mockRejectedValue({ type: 'network' })
    useMembershipStore().setMembership(
      'sys1',
      makeMembership([
        { type: 'rule', id: 'draft-1', mode: 'release', label: '1.1 Draft Rule', sublabel: '1.1' },
      ]),
    )

    const { router, wrapper } = await mountAt('/systems/sys1/rule/draft-1', BookmarksTab)
    await wrapper.findAll('.group')[0]!.find('button').trigger('click')
    await flushPromises()

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesById.has('draft-1')).toBe(true)
    expect(router.currentRoute.value.params['ruleId']).toBe('draft-1')
  })

  it('opens a history entry through the committed switch with its translated Rule id', async () => {
    const store = seedOpenDraftRule()
    seedReleaseSource([makeRule('snap-1', '1.1', 'Released Rule')])
    useHistoryStore().record({
      type: 'rule',
      id: 'draft-1',
      systemId: 'sys1',
      mode: 'release',
      title: 'Draft Rule',
      number: '1.1',
    })

    const { router, wrapper } = await mountAt('/systems/sys1/rule/draft-1', HistoryTab)
    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(store.effectiveViewMode).toBe('release')
    expect(router.currentRoute.value.params['ruleId']).toBe('snap-1')
  })
})
