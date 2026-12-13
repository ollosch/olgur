import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi so content reads and writes can be controlled ────────────────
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
  getCachedSourceContent: vi.fn(),
  getCachedSystem: vi.fn(),
  getCachedManifest: vi.fn(),
  syncSystem: vi.fn(),
  syncLiveSystem: vi.fn(),
  recordLiveSystemCopy: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => cacheMock),
}))

import { useContentStore } from '@/stores/content'
import { useOnline } from '@/composables/useOnline'
import { useReaderContextStore } from '@/stores/readerContext'
import { useSystemStore } from '@/stores/system'
import type {
  GameDatum,
  IndexEntry,
  ManifestEntry,
  Module,
  ModulePermissions,
  Rule,
  System,
} from '@/types/domain'

function makePermissions(overrides: Partial<ModulePermissions> = {}): ModulePermissions {
  return {
    'module.update': false,
    'module.delete': false,
    'content.view_live': false,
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

function makeModule(
  id: string,
  isCore: boolean,
  sortOrder: number,
  permissions: ModulePermissions,
): Module {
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
    permissions,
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

function makeRule(id: string, moduleId: string, title: string): Rule {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    number: `1.${id}`,
    title,
    content: '',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeIndexEntry(id: string, moduleId: string): IndexEntry {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    term: `Term ${id}`,
    definition: 'Definition',
    notes: null,
    relations: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeGameDatum(id: string, moduleId: string): GameDatum {
  return {
    id,
    module_id: moduleId,
    type: 'sop',
    slug: id,
    name: `SOP ${id}`,
    content: {},
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

const releaseOnly = makePermissions({ 'content.view_released': true })

function seedLiveContent(moduleId: string, title: string): void {
  cachedCopies.set(seededCopyKey(moduleId, 'draft', 'rules'), {
    source: 'draft',
    versionId: null,
    cachedAt: 1,
    items: [makeRule(`${moduleId}-live`, moduleId, title)],
  })
  cachedCopies.set(seededCopyKey(moduleId, 'draft', 'index'), {
    source: 'draft',
    versionId: null,
    cachedAt: 1,
    items: [makeIndexEntry(`${moduleId}-live-index`, moduleId)],
  })
  cachedCopies.set(seededCopyKey(moduleId, 'draft', 'game-data'), {
    source: 'draft',
    versionId: null,
    cachedAt: 1,
    items: [makeGameDatum(`${moduleId}-live-sop`, moduleId)],
  })
}

function seedReleasedContent(moduleId: string, title: string): void {
  cachedCopies.set(seededCopyKey(moduleId, 'release', 'rules'), {
    source: 'release',
    versionId: `v-${moduleId}`,
    cachedAt: null,
    items: [makeRule(`${moduleId}-released`, moduleId, title)],
  })
  cachedCopies.set(seededCopyKey(moduleId, 'release', 'index'), {
    source: 'release',
    versionId: `v-${moduleId}`,
    cachedAt: null,
    items: [],
  })
  cachedCopies.set(seededCopyKey(moduleId, 'release', 'game-data'), {
    source: 'release',
    versionId: `v-${moduleId}`,
    cachedAt: null,
    items: [],
  })
}

const cachedCopies = new Map<string, unknown>()

function seededCopyKey(moduleId: string, source: string, kind: string): string {
  return `${source}:${moduleId}:${kind}`
}

function seededCopy(
  _systemId: string,
  moduleId: string,
  source: string,
  kind: string,
): Promise<unknown> {
  return Promise.resolve(cachedCopies.get(seededCopyKey(moduleId, source, kind)))
}

function seedCachedSystem(modules: Module[], withRelease = true): void {
  cacheMock.getCachedSystem.mockResolvedValue({ system: makeSystem(), modules })
  cacheMock.getCachedManifest.mockImplementation((_systemId: string, moduleId: string) =>
    Promise.resolve(withRelease ? makeManifestEntry(moduleId) : undefined),
  )
}

function seedCurrentModules(modules: Module[]): void {
  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem()
  systemStore.modulesBySystem['sys1'] = modules
}

/**
 * A signed-in, online reader whose account no longer has Live permission but
 * whose device has a Live Rules copy. Index and game data are intentionally
 * missing from the Live cache.
 */
function seedRevokedLiveWithCachedRules(): ReturnType<typeof useContentStore> {
  seedCurrentModules([makeModule('core', true, 0, releaseOnly)])
  const store = useContentStore()
  store.cachedLiveModuleIds = new Set(['core'])
  store.setViewMode('draft')
  cacheMock.getCachedSourceContent.mockImplementation(
    (_systemId: string, _moduleId: string, source: string, kind: string) =>
      source === 'draft' && kind === 'rules'
        ? Promise.resolve({
            source,
            versionId: null,
            cachedAt: 1,
            items: [makeRule('core-live', 'core', 'Saved Live Rule')],
          })
        : Promise.resolve(undefined),
  )
  mockGet.mockResolvedValue({ ok: false, errors: { form: 'Forbidden' } })
  return store
}

describe('useContentStore — symmetric cached reading', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockPut.mockReset()
    cacheMock.getCachedSourceContent.mockReset()
    cacheMock.getCachedSystem.mockReset()
    cacheMock.getCachedManifest.mockReset()
    cacheMock.syncSystem.mockReset()
    cacheMock.syncLiveSystem.mockReset()
    cacheMock.recordLiveSystemCopy.mockReset()
    cachedCopies.clear()
    cacheMock.getCachedSourceContent.mockImplementation(seededCopy)
    cacheMock.getCachedManifest.mockResolvedValue(undefined)
    cacheMock.syncSystem.mockResolvedValue('up-to-date')
    cacheMock.syncLiveSystem.mockResolvedValue('no-content')
    useOnline().online.value = true
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  it('reads cached Draft while signed out and switches between cached sources', async () => {
    const core = makeModule('core', true, 0, releaseOnly)
    seedCachedSystem([core])
    seedReleasedContent('core', 'Released Rule')
    seedLiveContent('core', 'Draft Rule')
    useReaderContextStore().remember('sys1', {
      selectedModuleId: null,
      sourceMode: 'draft',
      bookmarks: [],
    })

    const store = useContentStore()
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Draft Rule'])
    expect(mockGet).not.toHaveBeenCalled()

    await store.switchViewMode('release')

    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Released Rule'])
    expect(useReaderContextStore().sourceMode('sys1')).toBe('release')

    await store.switchViewMode('draft')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Draft Rule'])
    expect(useReaderContextStore().sourceMode('sys1')).toBe('draft')
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('prefers Released when both sources are cached and no source was saved', async () => {
    seedCachedSystem([makeModule('core', true, 0, releaseOnly)])
    seedReleasedContent('core', 'Released Rule')
    seedLiveContent('core', 'Draft Rule')

    const store = useContentStore()
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Released Rule'])
  })

  it('uses cached Draft-only content when no Released copy exists', async () => {
    seedCachedSystem([makeModule('core', true, 0, makePermissions())], false)
    seedLiveContent('core', 'Draft Rule')

    const store = useContentStore()
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Draft Rule'])
  })

  it('keeps a cached Draft readable when the server no longer grants Live access', async () => {
    const core = makeModule('core', true, 0, releaseOnly)
    seedCachedSystem([core])
    seedReleasedContent('core', 'Released Rule')
    seedLiveContent('core', 'Saved Draft')
    useReaderContextStore().remember('sys1', {
      selectedModuleId: null,
      sourceMode: 'draft',
      bookmarks: [],
    })

    const store = useContentStore()
    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Draft'])
    expect(store.liveAccessUnverified).toBe(true)

    await store.syncOfflineCopy('sys1')

    // A denied Live permission never triggers a new Live download.
    expect(cacheMock.syncLiveSystem).not.toHaveBeenCalled()

    const draftRule = store.rulesByModule['core']![0]!
    const result = await store.updateRule('sys1', draftRule, {
      number: draftRule.number,
      title: draftRule.title,
      content: 'Edited',
      parent_id: draftRule.parent_id,
      sort_order: draftRule.sort_order,
    })

    expect(result.ok).toBe(false)
    expect(mockPut).not.toHaveBeenCalled()
    expect(store.rulesByModule['core']?.[0]?.title).toBe('Saved Draft')
  })

  it('reads cached Live Rules without Live permission', async () => {
    const store = seedRevokedLiveWithCachedRules()

    await store.fetchRules('sys1', 'core')

    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Live Rule'])
    expect(store.hasContentLoadFailures).toBe(false)
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('never downloads missing Live Rules without Live permission', async () => {
    const store = seedRevokedLiveWithCachedRules()
    cachedCopies.clear()
    cacheMock.getCachedSourceContent.mockImplementation(seededCopy)

    await store.fetchRules('sys1', 'core')

    expect(store.rulesByModule['core']).toBeUndefined()
    expect(store.hasContentLoadFailures).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('reports missing Live Index as a load failure without Live permission or a request', async () => {
    const store = seedRevokedLiveWithCachedRules()

    await store.fetchIndexEntries('sys1', 'core')

    expect(store.indexEntriesByModule['core']).toBeUndefined()
    expect(store.hasContentLoadFailures).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('reports missing Live game data without Live permission or a request', async () => {
    const store = seedRevokedLiveWithCachedRules()

    await store.fetchGameData('sys1', 'core')

    expect(store.gameDataByModule['core']).toBeUndefined()
    expect(store.hasGameDataLoadFailure('core')).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('keeps the failure state after a partially unsuccessful Live refresh', async () => {
    seedCurrentModules([
      makeModule('core', true, 0, makePermissions({ 'content.view_live': true })),
    ])
    const store = useContentStore()
    store.rulesByModule['core'] = [makeRule('core-live', 'core', 'Saved Live Rule')]
    cacheMock.syncSystem.mockResolvedValue('up-to-date')
    cacheMock.syncLiveSystem.mockResolvedValue('partial')

    await store.syncOfflineCopy('sys1')

    expect(store.offlineSyncError).toContain('Some Modules could not be updated')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Live Rule'])
  })

  it('reports a missing selected source instead of falling through to Released', async () => {
    seedCachedSystem([makeModule('core', true, 0, releaseOnly)])
    seedReleasedContent('core', 'Released Rule')
    useReaderContextStore().remember('sys1', {
      selectedModuleId: null,
      sourceMode: 'draft',
      bookmarks: [],
    })

    const store = useContentStore()
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.selectedSourceMissing).toBe(true)
    expect(store.rulesByModule['core']).toBeUndefined()
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('registers a Live-only System after a successful Live refresh', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem()
    systemStore.modulesBySystem['sys1'] = [
      makeModule('core', true, 0, makePermissions({ 'content.view_live': true })),
    ]
    let liveSynced = false
    cacheMock.syncSystem.mockResolvedValue('no-content')
    cacheMock.syncLiveSystem.mockImplementation(() => {
      liveSynced = true
      return Promise.resolve('pinned')
    })
    cacheMock.getCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string, kind: string) =>
        Promise.resolve(
          liveSynced && source === 'draft' && kind === 'rules'
            ? {
                source,
                versionId: null,
                cachedAt: 1,
                items: [makeRule('core-live', 'core', 'Live Rule')],
              }
            : undefined,
        ),
    )

    const store = useContentStore()
    await store.syncOfflineCopy('sys1')

    expect(cacheMock.recordLiveSystemCopy).toHaveBeenCalledWith(
      'sys1',
      expect.objectContaining({ id: 'sys1' }),
      [expect.objectContaining({ id: 'core' })],
      ['core'],
    )
  })
})
