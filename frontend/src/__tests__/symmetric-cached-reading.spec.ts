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
  syncDraftSystem: vi.fn(),
  recordDraftSystemCopy: vi.fn(),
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

function seedDraftContent(moduleId: string, title: string): void {
  cachedCopies.set(seededCopyKey(moduleId, 'draft', 'rules'), {
    source: 'draft',
    versionId: null,
    cachedAt: 1,
    items: [makeRule(`${moduleId}-draft`, moduleId, title)],
  })
  cachedCopies.set(seededCopyKey(moduleId, 'draft', 'index'), {
    source: 'draft',
    versionId: null,
    cachedAt: 1,
    items: [makeIndexEntry(`${moduleId}-draft-index`, moduleId)],
  })
  cachedCopies.set(seededCopyKey(moduleId, 'draft', 'game-data'), {
    source: 'draft',
    versionId: null,
    cachedAt: 1,
    items: [makeGameDatum(`${moduleId}-draft-sop`, moduleId)],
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
 * A signed-in, online reader whose account no longer has Draft permission but
 * whose device has a Draft Rules copy. Index and game data are intentionally
 * missing from the Draft cache.
 */
function seedRevokedDraftWithCachedRules(): ReturnType<typeof useContentStore> {
  seedCurrentModules([makeModule('core', true, 0, releaseOnly)])
  const store = useContentStore()
  store.cachedDraftModuleIds = new Set(['core'])
  useReaderContextStore().setSourceMode('sys1', 'draft')
  store.initializeSourceMode()
  cacheMock.getCachedSourceContent.mockImplementation(
    (_systemId: string, _moduleId: string, source: string, kind: string) =>
      source === 'draft' && kind === 'rules'
        ? Promise.resolve({
            source,
            versionId: null,
            cachedAt: 1,
            items: [makeRule('core-draft', 'core', 'Saved Draft Rule')],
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
    cacheMock.syncDraftSystem.mockReset()
    cacheMock.recordDraftSystemCopy.mockReset()
    cachedCopies.clear()
    cacheMock.getCachedSourceContent.mockImplementation(seededCopy)
    cacheMock.getCachedManifest.mockResolvedValue(undefined)
    cacheMock.syncSystem.mockResolvedValue('up-to-date')
    cacheMock.syncDraftSystem.mockResolvedValue('no-content')
    useOnline().online.value = true
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  it('reads cached Draft while signed out and switches between cached sources', async () => {
    const core = makeModule('core', true, 0, releaseOnly)
    seedCachedSystem([core])
    seedReleasedContent('core', 'Released Rule')
    seedDraftContent('core', 'Draft Rule')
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
    seedDraftContent('core', 'Draft Rule')

    const store = useContentStore()
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Released Rule'])
  })

  it('uses cached Draft-only content when no Released copy exists', async () => {
    seedCachedSystem([makeModule('core', true, 0, makePermissions())], false)
    seedDraftContent('core', 'Draft Rule')

    const store = useContentStore()
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Draft Rule'])
  })

  it('keeps a cached Draft readable when the server no longer grants Draft access', async () => {
    const core = makeModule('core', true, 0, releaseOnly)
    seedCachedSystem([core])
    seedReleasedContent('core', 'Released Rule')
    seedDraftContent('core', 'Saved Draft')
    useReaderContextStore().remember('sys1', {
      selectedModuleId: null,
      sourceMode: 'draft',
      bookmarks: [],
    })

    const store = useContentStore()
    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Draft'])
    expect(store.draftAccessUnverified).toBe(true)

    await store.syncOfflineCopy('sys1')

    // A denied Draft permission never triggers a new Draft download.
    expect(cacheMock.syncDraftSystem).not.toHaveBeenCalled()

    const draftRule = store.rulesByModule['core']![0]!
    const result = await store.updateRule('sys1', 'core', draftRule.id, {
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

  it('reads cached Draft Rules without Draft permission', async () => {
    const store = seedRevokedDraftWithCachedRules()

    await store.fetchRules('sys1', 'core')

    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Draft Rule'])
    expect(store.hasContentLoadFailures).toBe(false)
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('never downloads missing Draft Rules without Draft permission', async () => {
    const store = seedRevokedDraftWithCachedRules()
    cachedCopies.clear()
    cacheMock.getCachedSourceContent.mockImplementation(seededCopy)

    await store.fetchRules('sys1', 'core')

    expect(store.rulesByModule['core']).toBeUndefined()
    expect(store.hasContentLoadFailures).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('reports missing Draft Index as a load failure without Draft permission or a request', async () => {
    const store = seedRevokedDraftWithCachedRules()

    await store.fetchIndexEntries('sys1', 'core')

    expect(store.indexEntriesByModule['core']).toBeUndefined()
    expect(store.hasContentLoadFailures).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('reports missing Draft game data without Draft permission or a request', async () => {
    const store = seedRevokedDraftWithCachedRules()

    await store.fetchGameData('sys1', 'core')

    expect(store.gameDataByModule['core']).toBeUndefined()
    expect(store.hasGameDataLoadFailure('core')).toBe(true)
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('keeps the failure state after a partially unsuccessful Draft refresh', async () => {
    seedCurrentModules([
      makeModule('core', true, 0, makePermissions({ 'content.view_draft': true })),
    ])
    const store = useContentStore()
    store.rulesByModule['core'] = [makeRule('core-draft', 'core', 'Saved Draft Rule')]
    cacheMock.syncSystem.mockResolvedValue('up-to-date')
    cacheMock.syncDraftSystem.mockResolvedValue('partial')

    await store.syncOfflineCopy('sys1')

    expect(store.offlineSyncError).toContain('Some Modules could not be updated')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Draft Rule'])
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

  it('registers a Draft-only System after a successful Draft refresh', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem()
    systemStore.modulesBySystem['sys1'] = [
      makeModule('core', true, 0, makePermissions({ 'content.view_draft': true })),
    ]
    let draftSynced = false
    cacheMock.syncSystem.mockResolvedValue('no-content')
    cacheMock.syncDraftSystem.mockImplementation(() => {
      draftSynced = true
      return Promise.resolve('pinned')
    })
    cacheMock.getCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string, kind: string) =>
        Promise.resolve(
          draftSynced && source === 'draft' && kind === 'rules'
            ? {
                source,
                versionId: null,
                cachedAt: 1,
                items: [makeRule('core-draft', 'core', 'Draft Rule')],
              }
            : undefined,
        ),
    )

    const store = useContentStore()
    await store.syncOfflineCopy('sys1')

    expect(cacheMock.recordDraftSystemCopy).toHaveBeenCalledWith(
      'sys1',
      expect.objectContaining({ id: 'sys1' }),
      [expect.objectContaining({ id: 'core' })],
      ['core'],
    )
  })
})
