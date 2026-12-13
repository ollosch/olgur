import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi so content fetches can be controlled ─────────────────────────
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

const cacheMock = vi.hoisted(() => ({
  getCachedSourceContent: vi.fn(),
  getCachedSystem: vi.fn(),
  getCachedManifest: vi.fn(),
  syncSystem: vi.fn(),
  syncDraftSystem: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => cacheMock),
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

function seedModules(modules: Module[]): void {
  const systemStore = useSystemStore()
  systemStore.currentSystem = {
    id: 'sys1',
    slug: 'sys1',
    name: 'System sys1',
    description: null,
    config: null,
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
  systemStore.modulesBySystem['sys1'] = modules
}

/** Choose the displayed content source through the saved device choice. */
function selectSource(store: ReturnType<typeof useContentStore>, mode: 'draft' | 'release'): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  store.initializeSourceMode()
}

const draftAndReleased = makePermissions({
  'content.view_draft': true,
  'content.view_released': true,
})
const draftOnly = makePermissions({ 'content.view_draft': true })
const releaseOnly = makePermissions({ 'content.view_released': true })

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

function seedCachedDraftContent(moduleId: string, title: string): void {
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

describe('useContentStore — local-first Draft content', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    mockGet.mockReset()
    cacheMock.getCachedSourceContent.mockReset()
    cacheMock.getCachedSystem.mockReset()
    cacheMock.getCachedManifest.mockReset()
    cacheMock.syncSystem.mockReset()
    cacheMock.syncDraftSystem.mockReset()
    cachedCopies.clear()
    cacheMock.getCachedSourceContent.mockImplementation(seededCopy)
    cacheMock.syncSystem.mockResolvedValue('up-to-date')
    cacheMock.syncDraftSystem.mockResolvedValue('no-content')
    useOnline().online.value = true
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  it('refreshes Draft for every readable Module, including inactive ones', async () => {
    seedModules([
      makeModule('core', true, 0, draftAndReleased),
      makeModule('inactive', false, 1, draftOnly),
      makeModule('released', false, 2, releaseOnly),
    ])
    const store = useContentStore()

    await store.syncOfflineCopy('sys1')

    expect(cacheMock.syncDraftSystem).toHaveBeenCalledWith(
      'sys1',
      ['core', 'inactive'],
      expect.any(AbortSignal),
    )
  })

  it('stores a refreshed Draft copy without switching an open Released reader', async () => {
    seedModules([makeModule('core', true, 0, draftAndReleased)])
    const store = useContentStore()
    selectSource(store, 'release')
    seedCachedDraftContent('core', 'Cached Draft')
    cacheMock.syncDraftSystem.mockResolvedValue('pinned')

    await store.syncOfflineCopy('sys1')

    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesByModule['core']).toBeUndefined()

    await store.switchViewMode('draft')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Cached Draft'])
    expect(store.indexEntriesByModule['core']).toHaveLength(1)
    expect(store.gameDataByModule['core']).toHaveLength(1)
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('opens Draft from the cached Draft copy without waiting for the network', async () => {
    seedModules([makeModule('core', true, 0, draftAndReleased)])
    const store = useContentStore()
    selectSource(store, 'draft')
    seedCachedDraftContent('core', 'Saved Draft')
    mockGet.mockImplementation(() => new Promise(() => {}))

    await store.fetchRules('sys1', 'core')
    await store.fetchIndexEntries('sys1', 'core')
    await store.fetchGameData('sys1', 'core')

    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Draft'])
    expect(store.indexEntriesByModule['core']).toHaveLength(1)
    expect(store.gameDataByModule['core']).toHaveLength(1)
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('never substitutes a device-only Module’s Released copy for a permitted Draft read', async () => {
    seedModules([makeModule('core', true, 0, draftAndReleased)])
    useSystemStore().deviceOnlyModuleIds = new Set(['core'])
    const store = useContentStore()
    selectSource(store, 'draft')
    seedReleasedContent('core', 'Released Rule')
    mockGet.mockResolvedValue({
      ok: true,
      data: { data: [makeRule('core-draft', 'core', 'Draft Rule')] },
    })

    await store.fetchRules('sys1', 'core')

    expect(mockGet).toHaveBeenCalledWith(
      '/systems/sys1/modules/core/rules',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(cacheMock.getCachedSourceContent).not.toHaveBeenCalledWith(
      'sys1',
      'core',
      'release',
      'rules',
    )
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Draft Rule'])
  })

  it('keeps a device-only Released read local when Draft is not permitted', async () => {
    seedModules([makeModule('core', true, 0, releaseOnly)])
    useSystemStore().deviceOnlyModuleIds = new Set(['core'])
    const store = useContentStore()
    selectSource(store, 'release')
    store.manifestByModule['core'] = makeManifestEntry('core')
    seedReleasedContent('core', 'Released Rule')

    await store.fetchRules('sys1', 'core')

    expect(cacheMock.getCachedSourceContent).toHaveBeenCalledWith(
      'sys1',
      'core',
      'release',
      'rules',
    )
    expect(mockGet).not.toHaveBeenCalled()
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Released Rule'])
  })

  it('keeps the open Draft content when the background Draft refresh fails', async () => {
    seedModules([makeModule('core', true, 0, draftAndReleased)])
    const store = useContentStore()
    store.rulesByModule['core'] = [makeRule('core-draft', 'core', 'Open Draft')]
    cacheMock.syncDraftSystem.mockResolvedValue('request-failed')

    await store.syncOfflineCopy('sys1')

    expect(store.offlineSyncError).toContain('Could not update the offline copy')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Open Draft'])
    expect(store.effectiveViewMode).toBe('draft')
  })

  it('discards an in-flight Draft response after the reader signs out', async () => {
    seedModules([makeModule('core', true, 0, draftAndReleased)])
    const store = useContentStore()
    selectSource(store, 'draft')
    let resolveDraft: ((value: unknown) => void) | undefined
    mockGet.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDraft = resolve
        }),
    )

    const pending = store.fetchRules('sys1', 'core')
    await vi.waitFor(() => expect(resolveDraft).toBeDefined())

    store.setLocalReader(true)
    resolveDraft?.({ ok: true, data: { data: [makeRule('core-draft', 'core', 'Late Draft')] } })
    await pending

    // The saved Draft choice is reported as an unavailable source rather than
    // silently falling back to Released; the late Draft response is discarded.
    expect(store.effectiveViewMode).toBe('draft')
    expect(store.selectedSourceMissing).toBe(true)
    expect(store.rulesByModule['core']).toBeUndefined()
  })

  it('does not refresh Draft for a signed-out or offline reader', async () => {
    seedModules([makeModule('core', true, 0, draftAndReleased)])
    const store = useContentStore()

    store.setLocalReader(true)
    await store.syncOfflineCopy('sys1')
    store.setLocalReader(false)
    useOnline().online.value = false
    await store.syncOfflineCopy('sys1')

    expect(cacheMock.syncDraftSystem).not.toHaveBeenCalled()
  })

  it('uses the Released copy after a cold offline start, never the Draft copy', async () => {
    seedModules([makeModule('core', true, 0, draftAndReleased)])
    useOnline().online.value = false
    const store = useContentStore()
    seedReleasedContent('core', 'Released Rule')
    seedCachedDraftContent('core', 'Draft Rule')

    await store.fetchRules('sys1', 'core')

    expect(store.draftSessionActive).toBe(false)
    expect(store.effectiveViewMode).toBe('release')
    expect(cacheMock.getCachedSourceContent).not.toHaveBeenCalledWith(
      'sys1',
      'core',
      'draft',
      'rules',
    )
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Released Rule'])
  })
})
