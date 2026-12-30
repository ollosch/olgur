import 'fake-indexeddb/auto'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { reactive, ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { idbDelete, idbGet } from '@/lib/idb'
import { idbPut, resetIndexedDb } from './helpers/idbTestSupport'

// ─── Mock useApi for all stores that import it ────────────────────────────────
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

// ─── Mock the authenticated request() from http.ts ────────────────────────────
const { mockRequest } = vi.hoisted(() => ({ mockRequest: vi.fn() }))

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  return { ...actual, request: mockRequest }
})

// ─── Mock idbPutMany so write failures can be injected while delegating by default ──
const { mockIdbPutMany, idbPutManyHolder } = vi.hoisted(() => ({
  mockIdbPutMany: vi.fn(),
  idbPutManyHolder: { impl: null as null | ((...args: unknown[]) => Promise<unknown>) },
}))

vi.mock('@/lib/idb', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/idb')>()
  idbPutManyHolder.impl = actual.idbPutMany as unknown as (...args: unknown[]) => Promise<unknown>
  return { ...actual, idbPutMany: mockIdbPutMany }
})

import { useCacheStore, type CachedSystemMeta } from '@/stores/cacheStore'
import { useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import { useOnline } from '@/composables/useOnline'
import type {
  System,
  Module,
  ModulePermissions,
  ManifestEntry,
  Rule,
  IndexEntry,
  GameDatum,
} from '@/types/domain'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeSystem(id: string): System {
  return {
    id,
    slug: id,
    name: `System ${id}`,
    description: null,
    config: {
      global_rule_numbers: true,
      toc_depth: 3,
      proofread_threshold: 3,
      cover_image: null,
      collapse_examples: false,
      show_images: true,
    },
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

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

function makeModule(
  id: string,
  permissions: ModulePermissions = makePermissions({ 'content.view_released': true }),
): Module {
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

function makeManifestEntry(
  moduleId: string,
  versionString = '1.0',
  versionId = 'v1',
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

function makeCompleteMeta(
  systemId: string,
  overrides: Partial<CachedSystemMeta> = {},
): CachedSystemMeta {
  return {
    systemId,
    name: `System ${systemId}`,
    versionString: '1.0',
    cachedAt: 0,
    size: 10,
    cachedReleases: {},
    cachedRevisions: {},
    cachedDraftModules: [],
    ...overrides,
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

function seedApi(system: System, modules: Module[], entries: ManifestEntry[]): void {
  mockGet.mockImplementation((url: string) => {
    if (url === `/systems/${system.id}`) {
      return Promise.resolve({ ok: true, data: { data: system } })
    }
    if (url === `/systems/${system.id}/modules`) {
      return Promise.resolve({ ok: true, data: { data: modules } })
    }
    if (url === `/systems/${system.id}/manifest`) {
      return Promise.resolve({
        ok: true,
        data: { data: { system_id: system.id, name: system.name, modules: entries } },
      })
    }
    return Promise.resolve({ ok: false, errors: {} })
  })

  mockRequest.mockImplementation((config: { url: string }) => {
    if (config.url.endsWith('rules.json')) return Promise.resolve([makeRule('r1')])
    if (config.url.endsWith('index.json')) return Promise.resolve([makeIndexEntry('e1')])
    if (config.url.endsWith('game-data.json')) return Promise.resolve([makeGameDatum('gd1')])
    return Promise.resolve([])
  })
}

function requestedContentUrls(): string[] {
  return mockRequest.mock.calls.map((call) => (call[0] as { url: string }).url)
}

function contentUrls(moduleId: string): string[] {
  return [
    `https://cdn.example.com/${moduleId}/rules.json`,
    `https://cdn.example.com/${moduleId}/index.json`,
    `https://cdn.example.com/${moduleId}/game-data.json`,
  ]
}

// ─────────────────────────────────────────────────────────────────────────────

describe('useCacheStore — offline pinning', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockRequest.mockReset()
    mockIdbPutMany.mockReset()
    mockIdbPutMany.mockImplementation((...args: unknown[]) => idbPutManyHolder.impl!(...args))
    await resetIndexedDb()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    await resetIndexedDb()
  })

  it('pins a system: writes system, modules, manifests, content and meta to IndexedDB', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    const entry = makeManifestEntry('mod1')
    seedApi(system, [module], [entry])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')

    const cached = await store.getCachedSystem('sys1')
    expect(cached?.system.id).toBe('sys1')
    expect(cached?.modules).toHaveLength(1)

    const manifest = await store.getCachedManifest('sys1', 'mod1')
    expect(manifest?.version_id).toBe('v1')

    const rules = await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'release', 'rules')
    expect(rules?.versionId).toBe('v1')
    expect(rules?.items.map((r) => r.id)).toEqual(['r1'])

    const index = await store.getCachedSourceContent<IndexEntry>('sys1', 'mod1', 'release', 'index')
    expect(index?.items.map((e) => e.id)).toEqual(['e1'])

    const gameData = await store.getCachedSourceContent<GameDatum>(
      'sys1',
      'mod1',
      'release',
      'game-data',
    )
    expect(gameData?.items.map((d) => d.id)).toEqual(['gd1'])

    expect(store.isCached('sys1')).toBe(true)
  })

  it('unpins a system: removes system, manifests, content and meta', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    await store.pinSystem('sys1')
    await store.unpinSystem('sys1')

    expect(await store.getCachedSystem('sys1')).toBeUndefined()
    expect(await store.getCachedManifest('sys1', 'mod1')).toBeUndefined()
    expect(await store.getCachedSourceContent('sys1', 'mod1', 'release', 'rules')).toBeUndefined()
    expect(store.isCached('sys1')).toBe(false)
    expect(store.cachedSystems).toEqual([])
  })

  it('tracks the registry with name, version, required metadata and size accounting', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(store.isCached('sys1')).toBe(false)

    await store.pinSystem('sys1')

    expect(store.cachedSystems).toHaveLength(1)
    const meta = store.cachedSystems[0]
    expect(meta?.name).toBe('System sys1')
    expect(meta?.versionString).toBe('1.0')
    expect(meta?.cachedReleases).toEqual({ mod1: 'v1' })
    expect(meta?.cachedRevisions).toEqual({ mod1: 0 })
    expect(meta?.cachedDraftModules).toEqual([])
    expect(meta?.size).toBeGreaterThan(0)
    expect(store.bytesUsed).toBe(meta?.size)
  })

  it('loads the registry from IndexedDB and reports storage usage without navigator.storage', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const first = useCacheStore()
    await first.pinSystem('sys1')

    const second = useCacheStore()
    await second.loadRegistry()

    expect(second.cachedSystems).toHaveLength(1)
    expect(second.isCached('sys1')).toBe(true)

    const { usage } = await second.estimateStorage()
    expect(usage).toBeGreaterThan(0)
  })

  it('only caches released-content modules, skipping draft-only modules', async () => {
    const system = makeSystem('sys1')
    const released = makeModule('mod1', makePermissions({ 'content.view_released': true }))
    const draftOnly = makeModule('mod2', makePermissions({ 'content.view_draft': true }))
    seedApi(system, [released, draftOnly], [makeManifestEntry('mod1'), makeManifestEntry('mod2')])

    const store = useCacheStore()
    await store.pinSystem('sys1')

    expect(await store.getCachedManifest('sys1', 'mod1')).toBeDefined()
    expect(await store.getCachedManifest('sys1', 'mod2')).toBeUndefined()
    expect(await store.getCachedSourceContent('sys1', 'mod2', 'release', 'rules')).toBeUndefined()
    const draftOnlyCached = (await store.getCachedSystem('sys1'))?.modules.find(
      (module) => module.id === 'mod2',
    )
    expect(draftOnlyCached?.permissions?.['content.view_released']).toBe(false)
  })

  it('does not mark a system cached when no module has released content', async () => {
    const system = makeSystem('sys1')
    const draftOnly = makeModule('mod1', makePermissions({ 'content.view_draft': true }))
    seedApi(system, [draftOnly], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('no-content')

    expect(store.isCached('sys1')).toBe(false)
    expect(store.cachedSystems).toEqual([])
    expect(await store.getCachedSystem('sys1')).toBeUndefined()
  })

  it('skips a module whose manifest entry has null content without throwing', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    const nullEntry = { ...makeManifestEntry('mod1'), content: null } as unknown as ManifestEntry
    seedApi(system, [module], [nullEntry])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('no-content')

    expect(store.isCached('sys1')).toBe(false)
    expect(await store.getCachedManifest('sys1', 'mod1')).toBeUndefined()
  })

  it('skips a module whose permissions map is missing without throwing', async () => {
    const system = makeSystem('sys1')
    const noPerms = makeModule('mod1')
    noPerms.permissions = undefined as unknown as Module['permissions']
    seedApi(system, [noPerms], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('no-content')

    expect(store.isCached('sys1')).toBe(false)
    expect(await store.getCachedManifest('sys1', 'mod1')).toBeUndefined()
  })

  it('returns request-failed when the initial metadata fetch fails', async () => {
    mockGet.mockResolvedValue({ ok: false, errors: {} })

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('request-failed')

    expect(store.isCached('sys1')).toBe(false)
    expect(store.cachedSystems).toEqual([])
  })

  it('returns no-content when a manifest entry has no version_id', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [{ ...makeManifestEntry('mod1'), version_id: null }])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('no-content')

    expect(store.isCached('sys1')).toBe(false)
  })

  it('returns skipped when a pin for the same system is already running', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    const pending = store.pinSystem('sys1')

    expect(await store.pinSystem('sys1')).toBe('skipped')

    expect(await pending).toBe('pinned')
  })

  it('marks pinInProgress while pinning and clears it when done', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    const pending = store.pinSystem('sys1')

    expect(store.pinInProgress.has('sys1')).toBe(true)

    await pending

    expect(store.pinInProgress.has('sys1')).toBe(false)
  })

  it('rejects and leaves nothing cached when a content download returns null', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])
    mockRequest.mockImplementation(() => Promise.resolve(null))

    const store = useCacheStore()
    await expect(store.pinSystem('sys1')).rejects.toThrow('was not a collection')

    expect(store.isCached('sys1')).toBe(false)
    expect(store.cachedSystems).toEqual([])
    expect(await store.getCachedSystem('sys1')).toBeUndefined()
    expect(await store.getCachedManifest('sys1', 'mod1')).toBeUndefined()
    expect(await store.getCachedSourceContent('sys1', 'mod1', 'release', 'rules')).toBeUndefined()
  })

  it('aborts an IndexedDB batch write without touching an existing copy', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')

    // Pretend the newer release downloaded successfully but storage failed.
    mockIdbPutMany.mockRejectedValue(new Error('quota changed'))

    await expect(store.pinSystem('sys1')).rejects.toThrow('Failed to save the offline cache')

    const rules = await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'release', 'rules')
    expect(rules?.versionId).toBe('v1')
    expect(rules?.items.map((r) => r.id)).toEqual(['r1'])
    expect(store.cachedSystems).toHaveLength(1)
    expect(store.cachedSystems[0]?.versionString).toBe('1.0')
  })

  it('keeps an older usable copy when a later download is incomplete', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')

    // A changed Module's download fails part-way through.
    seedApi(system, [module], [makeManifestEntry('mod1', '2.0', 'v2')])
    mockRequest.mockImplementation((config: { url: string }) =>
      config.url.endsWith('index.json')
        ? Promise.reject(new Error('offline'))
        : Promise.resolve([]),
    )

    await expect(store.pinSystem('sys1')).rejects.toThrow('Failed to download content')

    const rules = await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'release', 'rules')
    expect(rules?.versionId).toBe('v1')
    expect(rules?.items.map((r) => r.id)).toEqual(['r1'])
    expect(store.isCached('sys1')).toBe(true)
  })

  it('caches every readable released module, including inactive ones', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const inactive = { ...makeModule('inactive'), is_core: false, sort_order: 1 }
    seedApi(system, [core, inactive], [makeManifestEntry('core'), makeManifestEntry('inactive')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')

    expect(await store.getCachedSourceContent('sys1', 'core', 'release', 'rules')).toBeDefined()
    expect(await store.getCachedSourceContent('sys1', 'inactive', 'release', 'rules')).toBeDefined()
  })

  it('does not prefetch Rule images while caching content', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    const entry = makeManifestEntry('mod1')
    seedApi(system, [module], [entry])
    mockRequest.mockImplementation((config: { url: string }) => {
      if (config.url.endsWith('rules.json')) {
        return Promise.resolve([
          { ...makeRule('r1'), content: 'See ![map](/api/images/asl/core/rules/map.png)' },
        ])
      }
      return Promise.resolve([])
    })

    const store = useCacheStore()
    await store.pinSystem('sys1')

    const requested = mockRequest.mock.calls.map((call) => (call[0] as { url: string }).url)
    expect(requested).toEqual([
      entry.content!.rules,
      entry.content!.index,
      entry.content!['game-data'],
    ])
    expect(requested.some((url) => url.includes('/images/'))).toBe(false)
  })

  it('aborts before writing when the pending size exceeds available quota', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])

    vi.stubGlobal('navigator', {
      storage: {
        estimate: vi.fn().mockResolvedValue({ usage: 0, quota: 1 }),
      },
    })

    const store = useCacheStore()
    await expect(store.pinSystem('sys1')).rejects.toThrow(
      'Not enough storage space to cache this system offline.',
    )

    expect(store.isCached('sys1')).toBe(false)
    expect(await store.getCachedSystem('sys1')).toBeUndefined()
  })

  it('reads a complete device copy from IndexedDB without network', async () => {
    const system = makeSystem('cached')
    const module = makeModule('mod1')
    await idbPut('systems', 'cached', { system, modules: [module] })
    await idbPut('manifests', 'cached:mod1', makeManifestEntry('mod1'))
    await idbPut('releasedContent', 'cached:mod1:rules', {
      version_id: 'v1',
      items: [makeRule('cached-rule')],
    })
    await idbPut('meta', 'cached', {
      systemId: 'cached',
      name: 'System cached',
      versionString: '1.0',
      cachedAt: 0,
      size: 10,
      cachedReleases: { mod1: 'v1' },
      cachedRevisions: { mod1: 0 },
      cachedDraftModules: [],
    })

    const store = useCacheStore()
    await store.loadRegistry()

    expect(store.isCached('cached')).toBe(true)
    expect((await store.getCachedSystem('cached'))?.system.id).toBe('cached')
    expect((await store.getCachedManifest('cached', 'mod1'))?.version_id).toBe('v1')
    expect(
      (await store.getCachedSourceContent<Rule>('cached', 'mod1', 'release', 'rules'))?.items.map(
        (r) => r.id,
      ),
    ).toEqual(['cached-rule'])
  })
})

describe('useCacheStore — automatic sync', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockRequest.mockReset()
    mockIdbPutMany.mockReset()
    mockIdbPutMany.mockImplementation((...args: unknown[]) => idbPutManyHolder.impl!(...args))
    useOnline().online.value = true
    await resetIndexedDb()
  })

  afterEach(async () => {
    useOnline().online.value = true
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    await resetIndexedDb()
  })

  it('pins a system that has no device copy yet', async () => {
    seedApi(makeSystem('sys1'), [makeModule('mod1')], [makeManifestEntry('mod1')])

    const store = useCacheStore()

    expect(await store.syncSystem('sys1')).toBe('pinned')
    expect(store.isCached('sys1')).toBe(true)
  })

  it('refreshes metadata only when every readable Module is already cached at its version', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    mockGet.mockClear()
    mockRequest.mockClear()

    expect(await store.syncSystem('sys1')).toBe(
      'up-to-date',
    )
    expect(mockGet.mock.calls.map((call) => call[0])).toEqual([
      '/systems/sys1',
      '/systems/sys1/modules',
      '/systems/sys1/manifest',
    ])
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('refreshes metadata only when pinSystem is called on an unchanged copy', async () => {
    seedApi(makeSystem('sys1'), [makeModule('mod1')], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    mockGet.mockClear()
    mockRequest.mockClear()

    expect(await store.pinSystem('sys1')).toBe('pinned')
    expect(mockGet.mock.calls.map((call) => call[0])).toEqual([
      '/systems/sys1',
      '/systems/sys1/modules',
      '/systems/sys1/manifest',
    ])
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('updates system metadata and cachedAt on an unchanged refresh without rewriting content', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const exp = { ...makeModule('exp'), is_core: false, sort_order: 1 }
    seedApi(system, [core, exp], [makeManifestEntry('core'), makeManifestEntry('exp')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    system.name = 'Renamed System'
    const pinnedMeta = await store.getCachedSystemMeta('sys1')
    await idbPut('meta', 'sys1', { ...pinnedMeta!, cachedAt: 0 })
    await store.loadRegistry()
    mockGet.mockClear()
    mockRequest.mockClear()

    expect(
      await store.syncSystem('sys1'),
    ).toBe('up-to-date')

    expect(requestedContentUrls()).toEqual([])
    const updatedMeta = await store.getCachedSystemMeta('sys1')
    expect(updatedMeta?.cachedAt).toBeGreaterThan(0)
    expect(updatedMeta?.cachedReleases).toEqual({ core: 'v1', exp: 'v1' })
    expect(updatedMeta?.cachedRevisions).toEqual({ core: 0, exp: 0 })
    expect((await store.getCachedSystem('sys1'))?.system.name).toBe('Renamed System')
  })

  it('fetches only a changed Module when one Module gets a new version', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const exp = { ...makeModule('exp'), is_core: false, sort_order: 1 }
    seedApi(system, [core, exp], [makeManifestEntry('core'), makeManifestEntry('exp')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    mockRequest.mockClear()

    seedApi(system, [core, exp], [makeManifestEntry('core', '2.0', 'v2'), makeManifestEntry('exp')])
    expect(
      await store.syncSystem('sys1'),
    ).toBe('pinned')

    expect(requestedContentUrls()).toEqual(contentUrls('core'))
    expect((await store.getCachedManifest('sys1', 'core'))?.version_id).toBe('v2')
    expect((await store.getCachedManifest('sys1', 'exp'))?.version_id).toBe('v1')
    expect(
      (await store.getCachedSourceContent('sys1', 'core', 'release', 'rules'))?.versionId,
    ).toBe('v2')
    expect(
      (await store.getCachedSourceContent('sys1', 'exp', 'release', 'rules'))?.versionId,
    ).toBe('v1')
    expect(await store.getCachedSystemMeta('sys1')).toMatchObject({
      cachedReleases: { core: 'v2', exp: 'v1' },
      cachedRevisions: { core: 0, exp: 0 },
    })
  })

  it('fetches only the Module whose revision changed in a same-version Back-edit', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const exp = { ...makeModule('exp'), is_core: false, sort_order: 1 }
    seedApi(system, [core, exp], [makeManifestEntry('core'), makeManifestEntry('exp')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    mockRequest.mockClear()

    seedApi(
      system,
      [core, exp],
      [
        makeManifestEntry('core', '1.0', 'v1', 1),
        makeManifestEntry('exp', '1.0', 'v1', 0),
      ],
    )
    expect(
      await store.syncSystem('sys1'),
    ).toBe('pinned')

    expect(requestedContentUrls()).toEqual(contentUrls('core'))
    expect((await store.getCachedManifest('sys1', 'core'))?.revision).toBe(1)
    expect((await store.getCachedManifest('sys1', 'exp'))?.revision).toBe(0)
    expect(await store.getCachedSystemMeta('sys1')).toMatchObject({
      cachedRevisions: { core: 1, exp: 0 },
    })
  })

  it('fetches only a newly readable Module', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const exp = { ...makeModule('exp'), is_core: false, sort_order: 1 }
    seedApi(system, [core], [makeManifestEntry('core')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    mockRequest.mockClear()

    seedApi(system, [core, exp], [makeManifestEntry('core'), makeManifestEntry('exp')])
    expect(
      await store.syncSystem('sys1'),
    ).toBe('pinned')

    expect(requestedContentUrls()).toEqual(contentUrls('exp'))
    expect(
      (await store.getCachedSourceContent('sys1', 'core', 'release', 'rules'))?.versionId,
    ).toBe('v1')
    expect(
      (await store.getCachedSourceContent('sys1', 'exp', 'release', 'rules'))?.versionId,
    ).toBe('v1')
  })

  it('retains a removed Module device copy while refreshing the remaining Module', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const exp = { ...makeModule('exp'), is_core: false, sort_order: 1 }
    seedApi(system, [core, exp], [makeManifestEntry('core'), makeManifestEntry('exp')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    mockRequest.mockClear()

    seedApi(system, [core], [makeManifestEntry('core', '2.0', 'v2')])
    expect(await store.syncSystem('sys1')).toBe('pinned')

    expect(requestedContentUrls()).toEqual(contentUrls('core'))
    const cached = await store.getCachedSystem('sys1')
    expect(cached?.modules.map((module) => module.id)).toEqual(['core', 'exp'])
    expect(cached?.modules.find((module) => module.id === 'exp')?.permissions?.['content.view_released']).toBe(true)
    expect((await store.getCachedManifest('sys1', 'exp'))?.version_id).toBe('v1')
    expect(
      (await store.getCachedSourceContent('sys1', 'exp', 'release', 'rules'))?.versionId,
    ).toBe('v1')
    expect(await store.getCachedSystemMeta('sys1')).toMatchObject({
      cachedReleases: { core: 'v2', exp: 'v1' },
      cachedRevisions: { core: 0, exp: 0 },
    })
  })

  it('keeps the whole cached copy when no Module is viewable anymore', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const exp = { ...makeModule('exp'), is_core: false, sort_order: 1 }
    seedApi(system, [core, exp], [makeManifestEntry('core'), makeManifestEntry('exp')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    mockRequest.mockClear()

    seedApi(system, [], [])
    expect(
      await store.syncSystem('sys1'),
    ).toBe('up-to-date')

    expect(requestedContentUrls()).toEqual([])
    expect((await store.getCachedSystem('sys1'))?.modules.map((module) => module.id)).toEqual([
      'core',
      'exp',
    ])
    expect((await store.getCachedManifest('sys1', 'core'))?.version_id).toBe('v1')
    expect(
      (await store.getCachedSourceContent('sys1', 'exp', 'release', 'rules'))?.versionId,
    ).toBe('v1')
    expect(await store.getCachedSystemMeta('sys1')).toMatchObject({
      cachedReleases: { core: 'v1', exp: 'v1' },
      cachedRevisions: { core: 0, exp: 0 },
    })
  })

  it.each([
    { store: 'manifests' as const, key: 'sys1:exp' },
    { store: 'releasedContent' as const, key: 'sys1:exp:index' },
  ])('refetches only a Module missing its cached $store record', async ({ store: idbStore, key }) => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const exp = { ...makeModule('exp'), is_core: false, sort_order: 1 }
    seedApi(system, [core, exp], [makeManifestEntry('core'), makeManifestEntry('exp')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    await idbDelete(idbStore, key)
    mockRequest.mockClear()

    expect(
      await store.syncSystem('sys1'),
    ).toBe('pinned')

    expect(requestedContentUrls()).toEqual(contentUrls('exp'))
    expect((await store.getCachedManifest('sys1', 'exp'))?.version_id).toBe('v1')
    expect(
      (await store.getCachedSourceContent('sys1', 'exp', 'release', 'index'))?.versionId,
    ).toBe('v1')
  })

  it('leaves every cached record intact when a changed Module download fails', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const exp = { ...makeModule('exp'), is_core: false, sort_order: 1 }
    seedApi(system, [core, exp], [makeManifestEntry('core'), makeManifestEntry('exp')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')

    seedApi(system, [core, exp], [makeManifestEntry('core', '2.0', 'v2'), makeManifestEntry('exp')])
    mockRequest.mockImplementation((config: { url: string }) =>
      config.url.includes('/core/') && config.url.endsWith('index.json')
        ? Promise.reject(new Error('offline'))
        : Promise.resolve([]),
    )

    await expect(
      store.syncSystem('sys1'),
    ).rejects.toThrow('Failed to download content')

    expect(await store.getCachedSystemMeta('sys1')).toMatchObject({
      cachedReleases: { core: 'v1', exp: 'v1' },
      cachedRevisions: { core: 0, exp: 0 },
    })
    expect((await store.getCachedManifest('sys1', 'core'))?.version_id).toBe('v1')
    expect(
      (await store.getCachedSourceContent('sys1', 'core', 'release', 'rules'))?.versionId,
    ).toBe('v1')
    expect(
      (await store.getCachedSourceContent('sys1', 'exp', 'release', 'rules'))?.versionId,
    ).toBe('v1')
  })

  it('caches a newly readable Module even when it shares the existing version label', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const inactive = { ...makeModule('inactive'), is_core: false, sort_order: 1 }
    seedApi(system, [core], [makeManifestEntry('core')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    expect(
      await store.getCachedSourceContent('sys1', 'inactive', 'release', 'rules'),
    ).toBeUndefined()

    // The account gains a Module whose release uses the same version label and
    // version id as the already cached Module.
    seedApi(
      system,
      [core, inactive],
      [makeManifestEntry('core', '1.0', 'v1'), makeManifestEntry('inactive', '1.0', 'v1')],
    )
    mockRequest.mockClear()

    const outcome = await store.syncSystem('sys1')

    expect(outcome).toBe('pinned')
    expect(requestedContentUrls()).toEqual(contentUrls('inactive'))
    expect(await store.getCachedSourceContent('sys1', 'inactive', 'release', 'rules')).toBeDefined()
    expect((await store.getCachedSystem('sys1'))?.modules.map((m) => m.id)).toEqual([
      'core',
      'inactive',
    ])
  })

  it.each(['cachedReleases', 'cachedRevisions', 'cachedDraftModules'] as const)(
    'discards a device copy whose metadata is missing %s',
    async (missingField) => {
      const system = makeSystem('sys1')
      const module = makeModule('mod1')
      seedApi(system, [module], [makeManifestEntry('mod1')])

      const store = useCacheStore()
      expect(await store.pinSystem('sys1')).toBe('pinned')
      const complete = await store.getCachedSystemMeta('sys1')
      expect(complete).toBeDefined()
      const incomplete: Record<string, unknown> = { ...complete! }
      delete incomplete[missingField]
      await idbPut('meta', 'sys1', incomplete)

      await store.loadRegistry()

      expect(store.isCached('sys1')).toBe(false)
      expect(await store.getCachedSystemMeta('sys1')).toBeUndefined()
      expect(await store.getCachedSystem('sys1')).toBeUndefined()
      expect(await store.getCachedManifest('sys1', 'mod1')).toBeUndefined()
      expect(
        await store.getCachedSourceContent('sys1', 'mod1', 'release', 'rules'),
      ).toBeUndefined()
    },
  )

  it('discards a copy with incomplete metadata when its manifest is read directly', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    const complete = await store.getCachedSystemMeta('sys1')
    const incomplete = { ...complete! } as Record<string, unknown>
    delete incomplete['cachedReleases']
    await idbPut('meta', 'sys1', incomplete)

    expect(await store.getCachedManifest('sys1', 'mod1')).toBeUndefined()
    expect(await idbGet('meta', 'sys1')).toBeUndefined()
    expect(await idbGet('manifests', 'sys1:mod1')).toBeUndefined()
    expect(await idbGet('releasedContent', 'sys1:mod1:rules')).toBeUndefined()
    expect(await idbGet('systems', 'sys1')).toBeUndefined()
  })

  it('discards a copy with incomplete metadata when source content is read directly', async () => {
    const system = makeSystem('sys1')
    const module = makeModule('mod1')
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    const complete = await store.getCachedSystemMeta('sys1')
    const incomplete = { ...complete! } as Record<string, unknown>
    delete incomplete['cachedDraftModules']
    await idbPut('meta', 'sys1', incomplete)

    expect(
      await store.getCachedSourceContent('sys1', 'mod1', 'release', 'rules'),
    ).toBeUndefined()
    expect(await idbGet('meta', 'sys1')).toBeUndefined()
    expect(await idbGet('manifests', 'sys1:mod1')).toBeUndefined()
    expect(await idbGet('releasedContent', 'sys1:mod1:rules')).toBeUndefined()
    expect(await idbGet('systems', 'sys1')).toBeUndefined()
  })

  it('re-pins a device copy with incomplete metadata instead of repairing it', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const inactive = { ...makeModule('inactive'), is_core: false, sort_order: 1 }
    seedApi(system, [core], [makeManifestEntry('core')])

    const store = useCacheStore()
    await store.pinSystem('sys1')

    // Simulate a cache written by an older build with no required metadata.
    await idbPut('meta', 'sys1', {
      systemId: 'sys1',
      name: 'System sys1',
      versionString: '1.0',
      cachedAt: 0,
      size: 10,
    })
    await store.loadRegistry()

    expect(store.isCached('sys1')).toBe(false)
    expect(await store.getCachedSystem('sys1')).toBeUndefined()
    expect(await store.getCachedSourceContent('sys1', 'core', 'release', 'rules')).toBeUndefined()

    seedApi(
      system,
      [core, inactive],
      [makeManifestEntry('core', '1.0', 'v1'), makeManifestEntry('inactive', '1.0', 'v1')],
    )

    expect(
      await store.syncSystem('sys1'),
    ).toBe('pinned')
    expect(await store.getCachedSourceContent('sys1', 'inactive', 'release', 'rules')).toBeDefined()
    expect(await store.getCachedSystemMeta('sys1')).toMatchObject({
      cachedReleases: { core: 'v1', inactive: 'v1' },
      cachedRevisions: { core: 0, inactive: 0 },
      cachedDraftModules: [],
    })
  })

  it('re-pins without removing other cached systems', async () => {
    seedApi(makeSystem('sys1'), [makeModule('mod1')], [makeManifestEntry('mod1', '2.0', 'v2')])

    const store = useCacheStore()
    await idbPut('meta', 'sys1', {
      systemId: 'sys1',
      name: 'System sys1',
      versionString: '1.0',
      cachedAt: 0,
      size: 10,
      cachedReleases: { mod1: 'v1' },
      cachedRevisions: { mod1: 0 },
      cachedDraftModules: [],
    })
    await idbPut('meta', 'sys2', {
      systemId: 'sys2',
      name: 'System sys2',
      versionString: '5.0',
      cachedAt: 0,
      size: 20,
      cachedReleases: {},
      cachedRevisions: {},
      cachedDraftModules: [],
    })
    await store.loadRegistry()

    expect(await store.syncSystem('sys1')).toBe('pinned')
    expect(store.cachedSystems.map((entry) => entry.systemId).sort()).toEqual(['sys1', 'sys2'])
    expect(store.cachedSystems.find((entry) => entry.systemId === 'sys2')?.versionString).toBe(
      '5.0',
    )
    expect((await store.getCachedManifest('sys1', 'mod1'))?.version_id).toBe('v2')
  })

  it('keeps Modules cached by another account readable after a narrower account sync', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const expansion = {
      ...makeModule('exp', makePermissions({ 'content.view_released': true })),
      is_core: false,
      sort_order: 1,
    }
    seedApi(
      system,
      [core, expansion],
      [makeManifestEntry('core', '1.0', 'v1'), makeManifestEntry('exp', '1.0', 'v1')],
    )

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')

    // A different account sees the same system but only the core release, and
    // that release changed. The old expansion must remain on the device.
    seedApi(
      system,
      [
        core,
        {
          ...expansion,
          permissions: makePermissions({ 'content.view_released': false }),
        },
      ],
      [makeManifestEntry('core', '2.0', 'v2')],
    )
    mockRequest.mockClear()

    expect(await store.syncSystem('sys1')).toBe('pinned')

    expect(requestedContentUrls()).toEqual(contentUrls('core'))
    const cached = await store.getCachedSystem('sys1')
    const cachedExp = cached?.modules.find((module) => module.id === 'exp')
    expect(cachedExp?.permissions?.['content.view_released']).toBe(true)
    expect(await store.getCachedManifest('sys1', 'exp')).toBeDefined()
    expect(
      (await store.getCachedSourceContent<Rule>('sys1', 'exp', 'release', 'rules'))?.items,
    ).toHaveLength(1)
    expect(
      (await store.getCachedSourceContent<Rule>('sys1', 'core', 'release', 'rules'))?.versionId,
    ).toBe('v2')
  })

  it('keeps the old device copy when all system metadata requests fail', async () => {
    seedApi(makeSystem('sys1'), [makeModule('mod1')], [makeManifestEntry('mod1', '1.0', 'v1')])

    const store = useCacheStore()
    await store.pinSystem('sys1')

    mockGet.mockResolvedValue({ ok: false, errors: {} })

    expect(await store.syncSystem('sys1')).toBe(
      'request-failed',
    )
    expect(
      (await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'release', 'rules'))?.versionId,
    ).toBe('v1')
    expect((await store.getCachedSystem('sys1'))?.modules.map((m) => m.id)).toEqual(['mod1'])
  })

  it('records each Module release revision and re-pins a same-version Back-edit', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    seedApi(system, [core], [makeManifestEntry('core', '1.0', 'v1', 0)])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    expect(store.cachedSystems[0]?.cachedRevisions).toEqual({ core: 0 })

    // A Back-edit keeps version_id but bumps revision. The manifest content URL
    // changes with `?rev`, so the older content must be downloaded again.
    mockRequest.mockClear()
    seedApi(system, [core], [makeManifestEntry('core', '1.0', 'v1', 1)])

    expect(
      await store.syncSystem('sys1'),
    ).toBe('pinned')
    expect(store.cachedSystems[0]?.cachedRevisions).toEqual({ core: 1 })
    expect((await store.getCachedManifest('sys1', 'core'))?.revision).toBe(1)
    expect(mockRequest).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://cdn.example.com/core/rules.json' }),
    )
  })

  it('refreshes metadata only when version and revision both match', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    seedApi(system, [core], [makeManifestEntry('core', '1.0', 'v1', 3)])

    const store = useCacheStore()
    await store.pinSystem('sys1')
    mockGet.mockClear()
    mockRequest.mockClear()

    expect(
      await store.syncSystem('sys1'),
    ).toBe('up-to-date')
    expect(mockGet.mock.calls.map((call) => call[0])).toEqual([
      '/systems/sys1',
      '/systems/sys1/modules',
      '/systems/sys1/manifest',
    ])
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('loads a preserved Module from the real cache in a signed-out reader', async () => {
    const system = makeSystem('sys1')
    const core = makeModule('core')
    const expansion = {
      ...makeModule('exp', makePermissions({ 'content.view_released': true })),
      is_core: false,
      sort_order: 1,
    }
    seedApi(
      system,
      [core, expansion],
      [makeManifestEntry('core', '1.0', 'v1'), makeManifestEntry('exp', '1.0', 'v1')],
    )

    const cache = useCacheStore()
    await cache.pinSystem('sys1')

    seedApi(system, [core], [makeManifestEntry('core', '2.0', 'v2')])
    await cache.syncSystem('sys1')

    const cached = await cache.getCachedSystem('sys1')
    expect(cached).toBeDefined()

    mockGet.mockReset()

    const systemStore = useSystemStore()
    systemStore.currentSystem = cached!.system
    systemStore.modulesBySystem['sys1'] = cached!.modules
    useOnline().online.value = false

    const content = useContentStore()
    await content.fetchManifest('sys1')
    await content.fetchMissingModules('sys1', content.readableModules)

    expect(content.readableModules.map((module) => module.id)).toEqual(['core', 'exp'])
    expect(content.rulesByModule['core']).toHaveLength(1)
    expect(content.rulesByModule['exp']).toHaveLength(1)
    expect(content.hasContentLoadFailures).toBe(false)
    expect(mockGet).not.toHaveBeenCalledWith('/systems/sys1/modules')
  })
})

describe('useCacheStore — Draft content caching', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockRequest.mockReset()
    mockIdbPutMany.mockReset()
    mockIdbPutMany.mockImplementation((...args: unknown[]) => idbPutManyHolder.impl!(...args))
    await resetIndexedDb()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    await resetIndexedDb()
  })

  function seedDraftResponses(
    draftRules: unknown[],
    draftIndex: unknown[] = [],
    draftGameData: unknown[] = [],
    failRules = false,
  ): void {
    const base = mockGet.getMockImplementation()
    expect(base).toBeDefined()
    mockGet.mockImplementation((url: string) => {
      if (url.endsWith('/rules')) {
        return failRules
          ? Promise.resolve({ ok: false, errors: {} })
          : Promise.resolve({ ok: true, data: { data: draftRules } })
      }
      if (url.endsWith('/index-entries')) {
        return Promise.resolve({ ok: true, data: { data: draftIndex } })
      }
      if (url.endsWith('/game-data')) {
        return Promise.resolve({ ok: true, data: { data: draftGameData } })
      }
      return base!(url)
    })
  }

  it('discards caches written before the content stores were renamed', async () => {
    // Simulate a device copy written by the previous database version (4),
    // which used the `content`/`liveContent` store names.
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('olgur-offline', 4)
      request.onupgradeneeded = () => {
        const db = request.result
        for (const store of ['systems', 'manifests', 'content', 'liveContent', 'meta']) {
          db.createObjectStore(store)
        }
      }
      request.onerror = () => reject(request.error ?? new Error('open failed'))
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction(['content', 'liveContent', 'meta'], 'readwrite')
        tx.objectStore('content').put(
          { version_id: 'v1', items: [{ ...makeRule('legacy'), title: 'Legacy Released' }] },
          'sys1:mod1:rules',
        )
        tx.objectStore('liveContent').put(
          { items: [{ ...makeRule('legacy'), title: 'Legacy Draft' }], cachedAt: 0 },
          'sys1:mod1:rules',
        )
        tx.objectStore('meta').put(
          { systemId: 'sys1', name: 'Legacy', versionString: '1.0', cachedAt: 0, size: 10 },
          'sys1',
        )
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error ?? new Error('write failed'))
      }
    })

    const store = useCacheStore()
    await store.loadRegistry()

    expect(store.cachedSystems).toEqual([])
    expect(await store.getCachedSourceContent('sys1', 'mod1', 'release', 'rules')).toBeUndefined()
    expect(await store.getCachedSourceContent('sys1', 'mod1', 'draft', 'rules')).toBeUndefined()
  })

  it('writes Draft content to its own store without touching Released content', async () => {
    const system = makeSystem('sys1')
    const module = makeModule(
      'mod1',
      makePermissions({ 'content.view_draft': true, 'content.view_released': true }),
    )
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')

    seedDraftResponses(
      [{ ...makeRule('draft1'), title: 'Draft Rule' }],
      [makeIndexEntry('draft-e')],
      [makeGameDatum('draft-gd')],
    )

    expect(await store.syncDraftSystem('sys1', ['mod1'])).toBe('pinned')

    const draftRules = await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'draft', 'rules')
    expect(draftRules?.items.map((rule) => rule.id)).toEqual(['draft1'])
    const draftIndex = await store.getCachedSourceContent<IndexEntry>(
      'sys1',
      'mod1',
      'draft',
      'index',
    )
    expect(draftIndex?.items.map((entry) => entry.id)).toEqual(['draft-e'])
    const draftGameData = await store.getCachedSourceContent<GameDatum>(
      'sys1',
      'mod1',
      'draft',
      'game-data',
    )
    expect(draftGameData?.items.map((datum) => datum.id)).toEqual(['draft-gd'])

    const releasedRules = await store.getCachedSourceContent<Rule>(
      'sys1',
      'mod1',
      'release',
      'rules',
    )
    expect(releasedRules?.items.map((rule) => rule.id)).toEqual(['r1'])
    expect(releasedRules?.versionId).toBe('v1')
  })

  it('keeps the previous Draft copy and Released copy when a Draft refresh fails', async () => {
    const system = makeSystem('sys1')
    const module = makeModule(
      'mod1',
      makePermissions({ 'content.view_draft': true, 'content.view_released': true }),
    )
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    await store.pinSystem('sys1')
    seedDraftResponses([{ ...makeRule('draft1'), title: 'Saved Draft' }])
    expect(await store.syncDraftSystem('sys1', ['mod1'])).toBe('pinned')

    seedDraftResponses([], [], [], true)
    expect(await store.syncDraftSystem('sys1', ['mod1'])).toBe('request-failed')

    const draftRules = await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'draft', 'rules')
    expect(draftRules?.items.map((rule) => rule.id)).toEqual(['draft1'])
    expect(draftRules?.items[0]?.title).toBe('Saved Draft')
    const releasedRules = await store.getCachedSourceContent<Rule>(
      'sys1',
      'mod1',
      'release',
      'rules',
    )
    expect(releasedRules?.items.map((rule) => rule.id)).toEqual(['r1'])
  })

  it('caches Draft content for a Module with no Released copy', async () => {
    const system = makeSystem('sys1')
    const module = makeModule(
      'mod1',
      makePermissions({ 'content.view_draft': true, 'content.view_released': false }),
    )
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('no-content')

    seedDraftResponses([{ ...makeRule('draft1'), title: 'Draft Only' }])
    expect(await store.syncDraftSystem('sys1', ['mod1'])).toBe('pinned')
    await idbPut('meta', 'sys1', makeCompleteMeta('sys1', { cachedDraftModules: ['mod1'] }))

    const draftRules = await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'draft', 'rules')
    expect(draftRules?.items.map((rule) => rule.id)).toEqual(['draft1'])
    expect(await store.getCachedSourceContent('sys1', 'mod1', 'release', 'rules')).toBeUndefined()
    expect(store.isCached('sys1')).toBe(false)
  })

  it('reports a partial Draft refresh when one Module fails', async () => {
    const store = useCacheStore()
    mockGet.mockImplementation((url: string) => {
      if (url.includes('/modules/mod1/')) {
        return Promise.resolve({ ok: true, data: { data: [] } })
      }
      return Promise.resolve({ ok: false, errors: {} })
    })

    expect(await store.syncDraftSystem('sys1', ['mod1', 'mod2'])).toBe('partial')
    await idbPut('meta', 'sys1', makeCompleteMeta('sys1', { cachedDraftModules: ['mod1'] }))
    expect(await store.getCachedSourceContent('sys1', 'mod1', 'draft', 'rules')).toBeDefined()
    expect(await store.getCachedSourceContent('sys1', 'mod2', 'draft', 'rules')).toBeUndefined()
  })

  it('registers a Draft-only System and keeps its metadata reopenable', async () => {
    const system = makeSystem('sys1')
    const module = makeModule(
      'mod1',
      makePermissions({ 'content.view_draft': true, 'content.view_released': false }),
    )
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('no-content')

    seedDraftResponses([{ ...makeRule('draft1'), title: 'Draft Only' }])
    expect(await store.syncDraftSystem('sys1', ['mod1'])).toBe('pinned')
    await store.recordDraftSystemCopy('sys1', system, [module], ['mod1'])

    expect(store.isCached('sys1')).toBe(true)
    const meta = store.cachedSystems.find((entry) => entry.systemId === 'sys1')
    expect(meta?.cachedDraftModules).toEqual(['mod1'])
    expect(meta?.cachedReleases).toEqual({})
    expect(meta?.cachedRevisions).toEqual({})

    const cached = await store.getCachedSystem('sys1')
    expect(cached?.system.id).toBe('sys1')
    expect(cached?.modules.map((entry) => entry.id)).toEqual(['mod1'])
    expect(await store.getCachedSystemMeta('sys1')).toMatchObject({
      cachedDraftModules: ['mod1'],
      cachedReleases: {},
      cachedRevisions: {},
    })
    expect(await store.getCachedSourceContent('sys1', 'mod1', 'release', 'rules')).toBeUndefined()
    expect(
      (await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'draft', 'rules'))?.items.map(
        (rule) => rule.id,
      ),
    ).toEqual(['draft1'])
  })

  it('keeps cached Draft records and module ids when refreshing the Released copy', async () => {
    const system = makeSystem('sys1')
    const module = makeModule(
      'mod1',
      makePermissions({ 'content.view_draft': true, 'content.view_released': true }),
    )
    seedApi(system, [module], [makeManifestEntry('mod1', '1.0', 'v1')])

    const store = useCacheStore()
    expect(await store.pinSystem('sys1')).toBe('pinned')
    seedDraftResponses([{ ...makeRule('draft1'), title: 'Saved Draft' }])
    expect(await store.syncDraftSystem('sys1', ['mod1'])).toBe('pinned')
    await store.recordDraftSystemCopy('sys1', system, [module], ['mod1'])

    seedApi(system, [module], [makeManifestEntry('mod1', '2.0', 'v2')])
    expect(await store.syncSystem('sys1')).toBe('pinned')

    expect(await store.getCachedSystemMeta('sys1')).toMatchObject({
      cachedDraftModules: ['mod1'],
      cachedReleases: { mod1: 'v2' },
      cachedRevisions: { mod1: 0 },
    })
    const draftRules = await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'draft', 'rules')
    expect(draftRules?.items.map((rule) => rule.id)).toEqual(['draft1'])
    expect(draftRules?.items[0]?.title).toBe('Saved Draft')
  })

  it('writes reactive store metadata as plain structured-cloneable records', async () => {
    const system = reactive(makeSystem('sys1'))
    const module = reactive(
      makeModule(
        'mod1',
        makePermissions({ 'content.view_draft': true, 'content.view_released': false }),
      ),
    )
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    seedDraftResponses([{ ...makeRule('draft1'), title: 'Draft Only' }])
    await store.syncDraftSystem('sys1', ['mod1'])

    await expect(
      store.recordDraftSystemCopy('sys1', system, [module], ['mod1']),
    ).resolves.toBeUndefined()

    expect((await store.getCachedSystem('sys1'))?.system.id).toBe('sys1')
  })

  it('keeps earlier Draft records when writing the refreshed copy fails', async () => {
    const system = makeSystem('sys1')
    const module = makeModule(
      'mod1',
      makePermissions({ 'content.view_draft': true, 'content.view_released': true }),
    )
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    await store.pinSystem('sys1')
    seedDraftResponses([{ ...makeRule('draft1'), title: 'Saved Draft' }])
    await store.syncDraftSystem('sys1', ['mod1'])

    seedDraftResponses([{ ...makeRule('draft2'), title: 'New Draft' }])
    mockIdbPutMany.mockRejectedValueOnce(new Error('quota exceeded'))

    await expect(store.syncDraftSystem('sys1', ['mod1'])).rejects.toThrow(
      'Failed to save the offline cache',
    )

    const draftRules = await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'draft', 'rules')
    expect(draftRules?.items.map((rule) => rule.id)).toEqual(['draft1'])
  })

  it('removes Draft records when the device copy is explicitly removed', async () => {
    const system = makeSystem('sys1')
    const module = makeModule(
      'mod1',
      makePermissions({ 'content.view_draft': true, 'content.view_released': true }),
    )
    seedApi(system, [module], [makeManifestEntry('mod1')])

    const store = useCacheStore()
    await store.pinSystem('sys1')
    seedDraftResponses([makeRule('draft1')])
    await store.syncDraftSystem('sys1', ['mod1'])

    await store.unpinSystem('sys1')

    expect(await store.getCachedSourceContent('sys1', 'mod1', 'draft', 'rules')).toBeUndefined()
    expect(await store.getCachedSourceContent('sys1', 'mod1', 'release', 'rules')).toBeUndefined()
  })
})

describe('useCacheStore — updateCachedSourceItems', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockRequest.mockReset()
    mockIdbPutMany.mockReset()
    mockIdbPutMany.mockImplementation((...args: unknown[]) => idbPutManyHolder.impl!(...args))
    await resetIndexedDb()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    await resetIndexedDb()
  })

  it('leaves an absent record absent', async () => {
    const store = useCacheStore()

    await store.updateCachedSourceItems<Rule>('sys1', 'mod1', 'draft', 'rules', (items) => [
      ...items,
      makeRule('new'),
    ])

    expect(await idbGet('draftContent', 'sys1:mod1:rules')).toBeUndefined()
    expect(await store.getCachedSourceContent('sys1', 'mod1', 'draft', 'rules')).toBeUndefined()
  })

  it('patches a Draft record in place and keeps its cachedAt', async () => {
    await idbPut('draftContent', 'sys1:mod1:rules', {
      items: [makeRule('r1'), makeRule('r2')],
      cachedAt: 1234,
    })
    const store = useCacheStore()

    await store.updateCachedSourceItems<Rule>('sys1', 'mod1', 'draft', 'rules', (items) =>
      items.map((rule) => (rule.id === 'r1' ? { ...rule, title: 'Edited' } : rule)),
    )

    const record = await idbGet<{ items: Rule[]; cachedAt: number }>(
      'draftContent',
      'sys1:mod1:rules',
    )
    expect(record?.cachedAt).toBe(1234)
    expect(record?.items.map((rule) => rule.title)).toEqual(['Edited', 'Rule r2'])
  })

  it('patches a Released record in place and keeps its version', async () => {
    await idbPut('meta', 'sys1', makeCompleteMeta('sys1', { cachedReleases: { mod1: 'v1' } }))
    await idbPut('releasedContent', 'sys1:mod1:rules', {
      version_id: 'v1',
      items: [makeRule('snap1')],
    })
    const store = useCacheStore()

    await store.updateCachedSourceItems<Rule>(
      'sys1',
      'mod1',
      'release',
      'rules',
      (items) => items.map((rule) => ({ ...rule, title: 'Amended' })),
      { expectedVersionId: 'v1' },
    )

    const released = await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'release', 'rules')
    expect(released?.versionId).toBe('v1')
    expect(released?.items.map((rule) => rule.title)).toEqual(['Amended'])
  })

  it('does not patch a Released record cached from another version', async () => {
    await idbPut('meta', 'sys1', makeCompleteMeta('sys1', { cachedReleases: { mod1: 'v0' } }))
    await idbPut('releasedContent', 'sys1:mod1:rules', {
      version_id: 'v0',
      items: [makeRule('snap1')],
    })
    const store = useCacheStore()

    await store.updateCachedSourceItems<Rule>(
      'sys1',
      'mod1',
      'release',
      'rules',
      (items) => items.map((rule) => ({ ...rule, title: 'Amended' })),
      { expectedVersionId: 'v1' },
    )

    const released = await store.getCachedSourceContent<Rule>('sys1', 'mod1', 'release', 'rules')
    expect(released?.versionId).toBe('v0')
    expect(released?.items.map((rule) => rule.title)).toEqual(['Rule snap1'])
  })
})
