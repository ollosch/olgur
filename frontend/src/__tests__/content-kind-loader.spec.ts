import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi so content reads can be controlled ───────────────────────────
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

// ─── Mock the authenticated request() used for manifest URLs ──────────────────
const { mockRequest } = vi.hoisted(() => ({ mockRequest: vi.fn() }))

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  return { ...actual, request: mockRequest }
})

// ─── Mock the source-aware cache read ─────────────────────────────────────────
const { mockGetCachedSourceContent } = vi.hoisted(() => ({
  mockGetCachedSourceContent: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => ({
    getCachedSourceContent: mockGetCachedSourceContent,
  })),
}))

import { useContentStore } from '@/stores/content'
import { useReaderContextStore } from '@/stores/readerContext'
import { useSystemStore } from '@/stores/system'
import { useOnline } from '@/composables/useOnline'
import type {
  GameDatum,
  IndexEntry,
  ManifestEntry,
  Module,
  ModulePermissions,
  Rule,
  System,
} from '@/types/domain'

// ─── Fixtures ─────────────────────────────────────────────────────────────────

type ContentStore = ReturnType<typeof useContentStore>
type KindName = 'rules' | 'index' | 'game-data'
type Source = 'draft' | 'release'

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

function makeSystem(): System {
  return {
    id: 'sys1',
    slug: 'sys1',
    name: 'System sys1',
    description: null,
    config: null,
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeModule(permissions: ModulePermissions): Module {
  return {
    id: 'mod1',
    system_id: 'sys1',
    slug: 'mod1',
    name: 'Module mod1',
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

function makeManifestEntry(): ManifestEntry & { content: NonNullable<ManifestEntry['content']> } {
  return {
    module_id: 'mod1',
    version_id: 'v1',
    version_string: '1.0',
    released_at: '2024-01-01T00:00:00Z',
    revision: 0,
    content: {
      rules: 'https://cdn.example.com/mod1/rules.json',
      index: 'https://cdn.example.com/mod1/index.json',
      'game-data': 'https://cdn.example.com/mod1/game-data.json',
    },
  }
}

function makeRule(id: string): Rule {
  return {
    id,
    module_id: 'mod1',
    parent_id: null,
    number: `1.${id}`,
    title: `Rule ${id}`,
    content: 'text',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeIndexEntry(id: string): IndexEntry {
  return {
    id,
    module_id: 'mod1',
    parent_id: null,
    term: `Term ${id}`,
    definition: 'A definition.',
    notes: null,
    relations: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeGameDatum(id: string): GameDatum {
  return {
    id,
    module_id: 'mod1',
    type: 'table',
    slug: id,
    name: `Table ${id}`,
    content: {},
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function seedModule(permissions: Partial<ModulePermissions>): void {
  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem()
  systemStore.modulesBySystem['sys1'] = [makeModule(makePermissions(permissions))]
}

// ─── Kind harnesses ───────────────────────────────────────────────────────────

interface CachedCopy {
  versionId: string | null
  items: unknown[]
}

const cachedCopies = new Map<string, CachedCopy>()

function cacheKey(source: Source, kind: KindName): string {
  return `${source}:${kind}`
}

function seedCache(source: Source, kind: KindName, copy: CachedCopy): void {
  cachedCopies.set(cacheKey(source, kind), copy)
}

interface KindHarness {
  label: string
  kind: KindName
  draftPath: string
  manifestUrl: string
  makeItem: (id: string) => Rule | IndexEntry | GameDatum
  load: (store: ContentStore) => Promise<void>
  ids: (store: ContentStore) => string[] | undefined
  failed: (store: ContentStore) => boolean
}

const kinds: KindHarness[] = [
  {
    label: 'Rules',
    kind: 'rules',
    draftPath: '/systems/sys1/modules/mod1/rules',
    manifestUrl: 'https://cdn.example.com/mod1/rules.json',
    makeItem: makeRule,
    load: (store) => store.fetchRules('sys1', 'mod1'),
    ids: (store) => store.rulesByModule['mod1']?.map((rule) => rule.id),
    failed: (store) => store.hasContentLoadFailures,
  },
  {
    label: 'Index entries',
    kind: 'index',
    draftPath: '/systems/sys1/modules/mod1/index-entries',
    manifestUrl: 'https://cdn.example.com/mod1/index.json',
    makeItem: makeIndexEntry,
    load: (store) => store.fetchIndexEntries('sys1', 'mod1'),
    ids: (store) => store.indexEntriesByModule['mod1']?.map((entry) => entry.id),
    failed: (store) => store.hasContentLoadFailures,
  },
  {
    label: 'Game data',
    kind: 'game-data',
    draftPath: '/systems/sys1/modules/mod1/game-data',
    manifestUrl: 'https://cdn.example.com/mod1/game-data.json',
    makeItem: makeGameDatum,
    load: (store) => store.fetchGameData('sys1', 'mod1'),
    ids: (store) => store.gameDataByModule['mod1']?.map((datum) => datum.id),
    failed: (store) => store.hasGameDataLoadFailure('mod1'),
  },
]

function seedEveryKind(source: Source, versionId: string | null, suffix: string): void {
  for (const kind of kinds) {
    seedCache(source, kind.kind, { versionId, items: [kind.makeItem(`${kind.kind}-${suffix}`)] })
  }
}

// ─────────────────────────────────────────────────────────────────────────────

describe.each(kinds)('content-kind loader — $label', (harness) => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockRequest.mockReset()
    mockGetCachedSourceContent.mockReset()
    cachedCopies.clear()
    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string, kind: string) => {
        const copy = cachedCopies.get(`${source}:${kind}`)
        if (!copy) return Promise.resolve(undefined)
        return Promise.resolve({
          source,
          versionId: copy.versionId,
          cachedAt: null,
          items: copy.items,
        })
      },
    )
    useOnline().online.value = true
    useSystemStore().deviceOnlyModuleIds = new Set()
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  // ── cached Draft wins ────────────────────────────────────────────────────────

  it('serves the cached Draft copy without a network request', async () => {
    seedModule({ 'content.view_draft': true, 'content.view_released': true })
    seedCache('draft', harness.kind, {
      versionId: null,
      items: [harness.makeItem('cached-draft')],
    })
    const store = useContentStore()

    await harness.load(store)

    expect(harness.ids(store)).toEqual(['cached-draft'])
    expect(mockGetCachedSourceContent).toHaveBeenCalledWith('sys1', 'mod1', 'draft', harness.kind)
    expect(harness.failed(store)).toBe(false)
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('reads a cached Draft copy without the current Draft permission', async () => {
    seedModule({ 'content.view_released': true })
    seedCache('draft', harness.kind, {
      versionId: null,
      items: [harness.makeItem('saved-draft')],
    })
    const store = useContentStore()
    store.cachedDraftModuleIds = new Set(['mod1'])

    await harness.load(store)

    expect(store.effectiveViewMode).toBe('draft')
    expect(harness.ids(store)).toEqual(['saved-draft'])
    expect(harness.failed(store)).toBe(false)
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockRequest).not.toHaveBeenCalled()
  })

  // ── permitted Draft fetch ────────────────────────────────────────────────────

  it('fetches Draft from its endpoint when permitted and nothing is cached', async () => {
    seedModule({ 'content.view_draft': true })
    mockGet.mockResolvedValue({ ok: true, data: { data: [harness.makeItem('draft')] } })
    const store = useContentStore()

    await harness.load(store)

    expect(mockGet).toHaveBeenCalledWith(
      harness.draftPath,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(harness.ids(store)).toEqual(['draft'])
    expect(mockRequest).not.toHaveBeenCalled()
  })

  // ── revoked permission fails without falling through ────────────────────────

  it('reports a missing Draft copy when Draft permission is revoked, never reading Released', async () => {
    seedModule({ 'content.view_released': true })
    seedCache('release', harness.kind, {
      versionId: 'v1',
      items: [harness.makeItem('released')],
    })
    const store = useContentStore()
    store.cachedDraftModuleIds = new Set(['mod1'])
    store.manifestByModule['mod1'] = makeManifestEntry()

    await harness.load(store)

    expect(store.effectiveViewMode).toBe('draft')
    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('reports a failed permitted Draft fetch instead of reading Released', async () => {
    seedModule({ 'content.view_draft': true, 'content.view_released': true })
    seedCache('release', harness.kind, {
      versionId: 'v1',
      items: [harness.makeItem('released')],
    })
    mockGet.mockResolvedValue({ ok: false, errors: {} })
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()

    await harness.load(store)

    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(mockRequest).not.toHaveBeenCalled()
  })

  // ── read-only Released copy ─────────────────────────────────────────────────

  it('reads a cached Released copy for a signed-out reader without a network request', async () => {
    seedModule({ 'content.view_released': true })
    seedCache('release', harness.kind, {
      versionId: 'v1',
      items: [harness.makeItem('cached-released')],
    })
    const store = useContentStore()
    store.setLocalReader(true)

    await harness.load(store)

    expect(store.effectiveViewMode).toBe('release')
    expect(harness.ids(store)).toEqual(['cached-released'])
    expect(harness.failed(store)).toBe(false)
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('reads a cached Released copy for an offline reader without a network request', async () => {
    seedModule({ 'content.view_released': true })
    seedCache('release', harness.kind, {
      versionId: 'v1',
      items: [harness.makeItem('cached-released')],
    })
    const store = useContentStore()
    useOnline().online.value = false

    await harness.load(store)

    expect(store.effectiveViewMode).toBe('release')
    expect(harness.ids(store)).toEqual(['cached-released'])
    expect(harness.failed(store)).toBe(false)
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('reports a missing Released copy for a read-only reader instead of fetching', async () => {
    seedModule({ 'content.view_released': true })
    const store = useContentStore()
    store.setLocalReader(true)

    await harness.load(store)

    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockRequest).not.toHaveBeenCalled()
  })

  // ── device-only Modules ─────────────────────────────────────────────────────

  it('reads a version-matched cached Released copy for a device-only Module', async () => {
    seedModule({ 'content.view_released': true })
    useSystemStore().deviceOnlyModuleIds = new Set(['mod1'])
    seedCache('release', harness.kind, {
      versionId: 'v1',
      items: [harness.makeItem('device-released')],
    })
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()

    await harness.load(store)

    expect(harness.ids(store)).toEqual(['device-released'])
    expect(harness.failed(store)).toBe(false)
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('reports a version-mismatched Released copy for a device-only Module', async () => {
    seedModule({ 'content.view_released': true })
    useSystemStore().deviceOnlyModuleIds = new Set(['mod1'])
    seedCache('release', harness.kind, {
      versionId: 'v0',
      items: [harness.makeItem('stale-released')],
    })
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()

    await harness.load(store)

    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('reports a missing Released copy for a device-only Module without fetching', async () => {
    seedModule({ 'content.view_released': true })
    useSystemStore().deviceOnlyModuleIds = new Set(['mod1'])
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()

    await harness.load(store)

    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockRequest).not.toHaveBeenCalled()
  })

  // ── permitted Released fetch ────────────────────────────────────────────────

  it('fetches Released from the manifest URL when permitted and nothing is cached', async () => {
    seedModule({ 'content.view_released': true })
    mockRequest.mockResolvedValue([harness.makeItem('released-network')])
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()

    await harness.load(store)

    expect(mockRequest).toHaveBeenCalledWith({
      method: 'GET',
      url: harness.manifestUrl,
      signal: expect.any(AbortSignal),
    })
    expect(harness.ids(store)).toEqual(['released-network'])
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('serves a version-matched Released cache instead of the manifest URL', async () => {
    seedModule({ 'content.view_released': true })
    seedCache('release', harness.kind, {
      versionId: 'v1',
      items: [harness.makeItem('released-cached')],
    })
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()

    await harness.load(store)

    expect(harness.ids(store)).toEqual(['released-cached'])
    expect(mockRequest).not.toHaveBeenCalled()
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('reports a failed Released fetch as a load failure for its own kind', async () => {
    seedModule({ 'content.view_released': true })
    mockRequest.mockRejectedValue({ type: 'network' })
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()

    await harness.load(store)

    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
  })

  // ── no cross-source fallthrough ─────────────────────────────────────────────

  it('never serves the cached Draft copy while Released is selected', async () => {
    seedModule({ 'content.view_draft': true, 'content.view_released': true })
    seedCache('draft', harness.kind, {
      versionId: null,
      items: [harness.makeItem('draft')],
    })
    mockRequest.mockResolvedValue([harness.makeItem('released')])
    const store = useContentStore()
    store.cachedDraftModuleIds = new Set(['mod1'])
    store.manifestByModule['mod1'] = makeManifestEntry()
    useReaderContextStore().setSourceMode('sys1', 'release')
    store.initializeSourceMode()

    await harness.load(store)

    expect(harness.ids(store)).toEqual(['released'])
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockRequest).toHaveBeenCalledWith({
      method: 'GET',
      url: harness.manifestUrl,
      signal: expect.any(AbortSignal),
    })
  })
})

describe('content-kind loader — shared source switching', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockRequest.mockReset()
    mockGetCachedSourceContent.mockReset()
    cachedCopies.clear()
    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string, kind: string) => {
        const copy = cachedCopies.get(`${source}:${kind}`)
        if (!copy) return Promise.resolve(undefined)
        return Promise.resolve({
          source,
          versionId: copy.versionId,
          cachedAt: null,
          items: copy.items,
        })
      },
    )
    useOnline().online.value = true
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  it('loads each switched source through the same cached-first precedence', async () => {
    seedModule({ 'content.view_draft': true, 'content.view_released': true })
    seedEveryKind('draft', null, 'draft')
    seedEveryKind('release', 'v1', 'released')
    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()

    await store.switchViewMode('release')

    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesByModule['mod1']?.map((rule) => rule.id)).toEqual(['rules-released'])
    expect(store.indexEntriesByModule['mod1']?.map((entry) => entry.id)).toEqual(['index-released'])
    expect(store.gameDataByModule['mod1']?.map((datum) => datum.id)).toEqual(['game-data-released'])

    await store.switchViewMode('draft')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['mod1']?.map((rule) => rule.id)).toEqual(['rules-draft'])
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockRequest).not.toHaveBeenCalled()
  })
})
