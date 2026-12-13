import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi so no store action can reach the network ─────────────────────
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
  getCachedContent: vi.fn(),
  getCachedDraftContent: vi.fn(),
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
    permissions: makePermissions({ 'content.view_released': true }),
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeSystem(id: string): System {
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

function makeManifestEntry(moduleId: string, versionString = '1.0'): ManifestEntry {
  return {
    module_id: moduleId,
    version_id: `v-${moduleId}`,
    version_string: versionString,
    released_at: '2024-01-01T00:00:00Z',
    revision: 0,
    content: {
      rules: `https://cdn.example.com/${moduleId}/rules.json`,
      index: `https://cdn.example.com/${moduleId}/index.json`,
      'game-data': `https://cdn.example.com/${moduleId}/game-data.json`,
    },
  }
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

function makeIndexEntry(id: string, moduleId: string): IndexEntry {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    term: `Term ${id}`,
    definition: '',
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

function seedSystem(modules: Module[]): void {
  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem('sys1')
  systemStore.modulesBySystem['sys1'] = modules
}

describe('useContentStore — automatic Released cache', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    cacheMock.getCachedContent.mockReset()
    cacheMock.getCachedDraftContent.mockReset()
    cacheMock.getCachedSourceContent.mockReset()
    cacheMock.getCachedSourceContent.mockImplementation(
      (systemId: string, moduleId: string, source: string, kind: string) => {
        if (source !== 'release') return Promise.resolve(undefined)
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
    cacheMock.syncSystem.mockReset()
    cacheMock.syncDraftSystem.mockReset()
    cacheMock.syncSystem.mockResolvedValue('pinned')
    cacheMock.syncDraftSystem.mockResolvedValue('no-content')
    useOnline().online.value = true
  })

  it('syncs the opened system using its readable released Modules', async () => {
    seedSystem([makeModule('core', true, 0), makeModule('exp', false, 1)])
    const store = useContentStore()
    store.manifestByModule['core'] = makeManifestEntry('core', '1.0')
    store.manifestByModule['exp'] = makeManifestEntry('exp', '2.0')

    await store.syncOfflineCopy('sys1')

    expect(cacheMock.syncSystem).toHaveBeenCalledWith(
      'sys1',
      [
        { moduleId: 'core', versionId: 'v-core', revision: 0 },
        { moduleId: 'exp', versionId: 'v-exp', revision: 0 },
      ],
      expect.any(AbortSignal),
    )
    expect(store.offlineSyncError).toBeNull()
  })

  it('leaves Modules the current account cannot read to the existing device copy', async () => {
    const unreadable = {
      ...makeModule('locked', false, 1),
      permissions: makePermissions({ 'content.view_released': false }),
    }
    seedSystem([makeModule('core', true, 0), unreadable])
    const store = useContentStore()
    store.manifestByModule['core'] = makeManifestEntry('core', '1.0')
    store.manifestByModule['locked'] = makeManifestEntry('locked', '1.0')

    await store.syncOfflineCopy('sys1')

    expect(cacheMock.syncSystem).toHaveBeenCalledWith(
      'sys1',
      [{ moduleId: 'core', versionId: 'v-core', revision: 0 }],
      expect.any(AbortSignal),
    )
  })

  it('does not request any cache update from a signed-out or offline reader', async () => {
    const store = useContentStore()
    store.setLocalReader(true)

    await store.syncOfflineCopy('sys1')

    expect(cacheMock.syncSystem).not.toHaveBeenCalled()
  })

  it('does not request a download while offline', async () => {
    const store = useContentStore()
    useOnline().online.value = false

    await store.syncOfflineCopy('sys1')

    expect(cacheMock.syncSystem).not.toHaveBeenCalled()
  })

  it('surfaces a failed metadata request while keeping the loaded manifest', async () => {
    seedSystem([makeModule('core', true, 0)])
    const store = useContentStore()
    store.manifestByModule['core'] = makeManifestEntry('core')
    cacheMock.syncSystem.mockResolvedValue('request-failed')

    await store.syncOfflineCopy('sys1')

    expect(store.offlineSyncError).toContain('Could not update the offline copy')
    expect(store.manifestByModule['core']).toBeDefined()
  })

  it('surfaces storage failures and clears the message after a later success', async () => {
    seedSystem([makeModule('core', true, 0)])
    const store = useContentStore()
    store.manifestByModule['core'] = makeManifestEntry('core')
    cacheMock.syncSystem.mockRejectedValueOnce(new Error('Not enough storage space.'))

    await store.syncOfflineCopy('sys1')
    expect(store.offlineSyncError).toContain('Not enough storage space.')
    expect(store.offlineSyncError).toContain('still available')

    cacheMock.syncSystem.mockResolvedValueOnce('up-to-date')
    await store.syncOfflineCopy('sys1')
    expect(store.offlineSyncError).toBeNull()
  })

  it('lets a local reader load Released content for inactive Modules from the cache', async () => {
    seedSystem([makeModule('core', true, 0), makeModule('inactive', false, 1)])
    cacheMock.getCachedContent.mockImplementation(
      (_systemId: string, moduleId: string, kind: string) => {
        if (kind === 'rules') {
          return Promise.resolve({
            version_id: 'v1',
            items: [makeRule(`${moduleId}-1`, moduleId, moduleId === 'core' ? '1.1' : 'X.1')],
          })
        }
        if (kind === 'index') {
          return Promise.resolve({
            version_id: 'v1',
            items: [makeIndexEntry(`${moduleId}-idx`, moduleId)],
          })
        }
        return Promise.resolve({
          version_id: 'v1',
          items: [makeGameDatum(`${moduleId}-sop`, moduleId)],
        })
      },
    )

    const store = useContentStore()
    store.setLocalReader(true)

    await store.fetchRules('sys1', 'core')
    await store.fetchRules('sys1', 'inactive')
    await store.fetchIndexEntries('sys1', 'inactive')
    await store.fetchGameData('sys1', 'inactive')

    expect(store.readOnly).toBe(true)
    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesByModule['core']?.[0]?.id).toBe('core-1')
    expect(store.rulesByModule['inactive']?.[0]?.id).toBe('inactive-1')
    expect(store.indexEntriesByModule['inactive']?.[0]?.id).toBe('inactive-idx')
    expect(store.gameDataByModule['inactive']?.[0]?.id).toBe('inactive-sop')
    expect(mockGet).not.toHaveBeenCalled()
  })
})
