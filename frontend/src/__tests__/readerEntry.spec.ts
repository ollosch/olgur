import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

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

import { useContentStore } from '@/stores/content'
import { useHistoryStore } from '@/stores/history'
import { useReaderEntryStore } from '@/stores/readerEntry'
import { useReaderSessionStore } from '@/stores/readerSession'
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

function makeSystem(id = 'sys1'): System {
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

function makeModule(
  id: string,
  isCore: boolean,
  sortOrder: number,
  permissions: ModulePermissions = makePermissions({ 'content.view_draft': true }),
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

function makeReleaseModule(id: string, isCore: boolean, sortOrder: number): Module {
  return makeModule(id, isCore, sortOrder, makePermissions({ 'content.view_released': true }))
}

function makeRule(id: string, moduleId: string, number: string, title = `Rule ${number}`): Rule {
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

const emptyGameData: GameDatum[] = []
const emptyIndex: IndexEntry[] = []

function makeManifestEntry(
  moduleId: string,
  versionId = `v-${moduleId}`,
  revision = 0,
): ManifestEntry {
  return {
    module_id: moduleId,
    version_id: versionId,
    version_string: '1.0',
    released_at: '2024-01-01T00:00:00Z',
    revision,
    content: {
      rules: `https://cdn.example.com/${moduleId}/rules.json`,
      index: `https://cdn.example.com/${moduleId}/index.json`,
      'game-data': `https://cdn.example.com/${moduleId}/game-data.json`,
    },
  }
}

/** Mock an online System entry whose core Module serves Draft content. */
function mockOnlineDraftSystem(): void {
  const core = makeModule('core', true, 0)
  mockGet.mockImplementation((url: string) => {
    if (url === '/systems/sys1') {
      return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
    }
    if (url === '/systems/sys1/modules') {
      return Promise.resolve({ ok: true, data: { data: [core] } })
    }
    if (url === '/systems/sys1/manifest') {
      return Promise.resolve({ ok: true, data: { data: { modules: [] } } })
    }
    if (url === '/systems/sys1/modules/core/rules') {
      return Promise.resolve({
        ok: true,
        data: { data: [makeRule('core-1', 'core', '1.1', 'Network Rule')] },
      })
    }
    if (url === '/systems/sys1/modules/core/index-entries') {
      return Promise.resolve({ ok: true, data: { data: emptyIndex } })
    }
    if (url === '/systems/sys1/modules/core/game-data') {
      return Promise.resolve({ ok: true, data: { data: emptyGameData } })
    }
    return Promise.resolve({ ok: true, data: { data: [] } })
  })
}

/** Seed a complete Released device copy for the given Modules. */
function seedDeviceCopy(modules: Module[], titles: Record<string, string>): void {
  cacheMock.getCachedSystem.mockResolvedValue({ system: makeSystem('sys1'), modules })
  cacheMock.getCachedManifest.mockImplementation((_systemId: string, moduleId: string) =>
    Promise.resolve(makeManifestEntry(moduleId)),
  )
  cacheMock.getCachedContent.mockImplementation(
    (_systemId: string, moduleId: string, kind: string) =>
      Promise.resolve(
        kind === 'rules'
          ? {
              version_id: `v-${moduleId}`,
              items: [makeRule(`${moduleId}-1`, moduleId, '1.1', titles[moduleId] ?? 'Saved Rule')],
            }
          : { version_id: `v-${moduleId}`, items: [] },
      ),
  )
}

function resetMocks(): void {
  localStorage.clear()
  mockGet.mockReset()
  mockRequest.mockReset()
  cacheMock.getCachedContent.mockReset()
  cacheMock.getCachedDraftContent.mockReset()
  cacheMock.getCachedSourceContent.mockReset()
  cacheMock.getCachedSystem.mockReset()
  cacheMock.getCachedManifest.mockReset()
  cacheMock.isCached.mockReset()
  cacheMock.syncSystem.mockReset()
  cacheMock.syncDraftSystem.mockReset()

  cacheMock.getCachedSystem.mockResolvedValue(null)
  cacheMock.getCachedManifest.mockResolvedValue(null)
  cacheMock.getCachedContent.mockResolvedValue(undefined)
  cacheMock.getCachedDraftContent.mockResolvedValue(undefined)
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
  cacheMock.isCached.mockReturnValue(false)
  cacheMock.syncSystem.mockResolvedValue('up-to-date')
  cacheMock.syncDraftSystem.mockResolvedValue('no-content')
  useOnline().online.value = true
}

describe('reader entry operation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    resetMocks()
  })

  afterEach(async () => {
    // Stop a device-copy refresh left in flight so it cannot leak into the next
    // test's fresh Pinia.
    useReaderSessionStore().end()
    await flushPromises()
    vi.unstubAllGlobals()
  })

  it('loads a first online visit to completion', async () => {
    mockOnlineDraftSystem()
    const entry = useReaderEntryStore()

    const outcome = await entry.enter('sys1')

    expect(outcome).toBe('complete')
    expect(entry.outcome).toBe('complete')
    const contentStore = useContentStore()
    expect(useSystemStore().currentSystem?.id).toBe('sys1')
    expect(contentStore.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Network Rule'])
    expect(useReaderSessionStore().loading).toBe(false)
    expect(contentStore.hasContentLoadFailures).toBe(false)
  })

  it('shows a complete device copy and adopts the refreshed content', async () => {
    const core = makeReleaseModule('core', true, 0)
    seedDeviceCopy([core], { core: 'Saved Rule' })
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: true, data: { data: [core] } })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { modules: [makeManifestEntry('core', 'v2')] } },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })
    cacheMock.syncSystem.mockImplementation(() => {
      cacheMock.getCachedContent.mockImplementation(
        (_systemId: string, moduleId: string, kind: string) =>
          Promise.resolve(
            kind === 'rules'
              ? {
                  version_id: 'v2',
                  items: [makeRule(`${moduleId}-1`, moduleId, '1.1', 'Updated Rule')],
                }
              : { version_id: 'v2', items: [] },
          ),
      )
      cacheMock.getCachedManifest.mockResolvedValue(makeManifestEntry('core', 'v2'))
      return Promise.resolve('pinned')
    })

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    const outcome = await entry.enter('sys1')

    expect(outcome).toBe('saved-copy')
    expect(entry.outcome).toBe('saved-copy')
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Saved Rule')
    expect(contentStore.deviceCopyStale).toBe(true)

    await vi.waitFor(() => expect(entry.outcome).toBe('complete'))
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Updated Rule')
    expect(contentStore.deviceCopyStale).toBe(false)
  })

  it('keeps the saved copy when the background refresh fails', async () => {
    const core = makeReleaseModule('core', true, 0)
    seedDeviceCopy([core], { core: 'Saved Rule' })
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: true, data: { data: [core] } })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { modules: [makeManifestEntry('core', 'v2')] } },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })
    cacheMock.syncSystem.mockRejectedValue(new Error('Could not save the offline copy.'))

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBe('saved-copy')
    await vi.waitFor(() => expect(contentStore.offlineSyncError).not.toBeNull())

    expect(entry.outcome).toBe('saved-copy')
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Saved Rule')
    expect(contentStore.deviceCopyStale).toBe(true)
  })

  it('reads a saved copy without any server work for a signed-out reader', async () => {
    const core = makeReleaseModule('core', true, 0)
    seedDeviceCopy([core], { core: 'Saved Rule' })
    const contentStore = useContentStore()
    contentStore.setLocalReader(true)

    const entry = useReaderEntryStore()
    const outcome = await entry.enter('sys1')

    expect(outcome).toBe('saved-copy')
    expect(entry.outcome).toBe('saved-copy')
    expect(contentStore.readOnly).toBe(true)
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Saved Rule')
    expect(mockGet).not.toHaveBeenCalled()
    expect(cacheMock.syncSystem).not.toHaveBeenCalled()
    expect(cacheMock.syncDraftSystem).not.toHaveBeenCalled()
  })

  it('reports an unavailable System when there is no copy and nothing loadable', async () => {
    mockGet.mockResolvedValue({ ok: false, errors: { system: ['Unavailable'] } })

    const entry = useReaderEntryStore()
    const outcome = await entry.enter('sys1')

    expect(outcome).toBe('unavailable')
    expect(entry.outcome).toBe('unavailable')
    expect(useSystemStore().currentSystem).toBeNull()
    expect(useReaderSessionStore().loading).toBe(false)
  })

  it('retries failed content through the same entry without restarting the session', async () => {
    const core = makeModule('core', true, 0)
    const exp = makeModule('exp', false, 1)
    const manifestSignals: AbortSignal[] = []
    mockGet.mockImplementation((url: string, config?: { signal?: AbortSignal }) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: true, data: { data: [core, exp] } })
      }
      if (url === '/systems/sys1/manifest') {
        if (config?.signal) manifestSignals.push(config.signal)
        return Promise.resolve({ ok: true, data: { data: { modules: [] } } })
      }
      if (url === '/systems/sys1/modules/core/rules') {
        return Promise.resolve({
          ok: true,
          data: { data: [makeRule('core-1', 'core', '1.1', 'Core Rule')] },
        })
      }
      if (url === '/systems/sys1/modules/exp/rules') {
        return Promise.reject({ type: 'network', message: 'Failed' })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBe('partial')
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Core Rule')
    expect(contentStore.hasContentLoadFailures).toBe(true)
    expect(manifestSignals).toHaveLength(1)

    mockGet.mockImplementation((url: string, config?: { signal?: AbortSignal }) => {
      if (url === '/systems/sys1/manifest' && config?.signal) {
        manifestSignals.push(config.signal)
      }
      if (url === '/systems/sys1/modules/exp/rules') {
        return Promise.resolve({
          ok: true,
          data: { data: [makeRule('exp-1', 'exp', 'E.1', 'Expansion Rule')] },
        })
      }
      return mockOnlineDraftSystemFor(url, core, exp)
    })

    const outcome = await entry.enter('sys1', { retry: true })

    expect(outcome).toBe('complete')
    expect(entry.outcome).toBe('complete')
    expect(contentStore.rulesByModule['exp']?.[0]?.title).toBe('Expansion Rule')
    expect(contentStore.hasContentLoadFailures).toBe(false)
    // The retry reused the open session: both entries carried one signal.
    expect(manifestSignals).toHaveLength(2)
    expect(manifestSignals[1]).toBe(manifestSignals[0])
  })

  it('retries a failed device-copy refresh and adopts the written content', async () => {
    const core = makeReleaseModule('core', true, 0)
    seedDeviceCopy([core], { core: 'Saved Rule' })
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: true, data: { data: [core] } })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { modules: [makeManifestEntry('core', 'v2')] } },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })
    cacheMock.syncSystem.mockRejectedValueOnce(new Error('Temporary failure'))

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBe('saved-copy')
    await vi.waitFor(() => expect(contentStore.offlineSyncError).not.toBeNull())

    cacheMock.syncSystem.mockImplementation(() => {
      cacheMock.getCachedContent.mockImplementation(
        (_systemId: string, moduleId: string, kind: string) =>
          Promise.resolve(
            kind === 'rules'
              ? {
                  version_id: 'v2',
                  items: [makeRule(`${moduleId}-1`, moduleId, '1.1', 'Updated Rule')],
                }
              : { version_id: 'v2', items: [] },
          ),
      )
      cacheMock.getCachedManifest.mockResolvedValue(makeManifestEntry('core', 'v2'))
      return Promise.resolve('pinned')
    })

    const outcome = await entry.enter('sys1', { retry: true })

    expect(outcome).toBe('complete')
    expect(entry.outcome).toBe('complete')
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Updated Rule')
    expect(contentStore.offlineSyncError).toBeNull()
    expect(contentStore.deviceCopyStale).toBe(false)
  })

  it('rethrows an unexpected retry failure after settling the failed outcome', async () => {
    mockOnlineDraftSystem()
    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBe('complete')

    const failure = { type: 'network', message: 'Offline' }
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') return Promise.reject(failure)
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    await expect(entry.enter('sys1', { retry: true })).rejects.toEqual(failure)

    // The failed outcome is settled before the error reaches the caller, and
    // the loaded content stays readable.
    expect(entry.outcome).toBe('partial')
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Network Rule')
  })

  it('reopens the same System with its loaded Draft content instead of a cached read-only copy', async () => {
    mockOnlineDraftSystem()
    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBe('complete')
    expect(contentStore.draftSessionActive).toBe(true)
    const draftRule = contentStore.rulesById.get('core-1')
    expect(draftRule?.title).toBe('Network Rule')

    // Even if a released device copy exists, a same-System reopen keeps the
    // loaded Draft session rather than hydrating the read-only projection.
    const core = makeReleaseModule('core', true, 0)
    seedDeviceCopy([core], { core: 'Device Copy Rule' })

    expect(await entry.enter('sys1')).toBe('complete')
    expect(contentStore.rulesById.get('core-1')).toBe(draftRule)
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Network Rule')
    expect(contentStore.draftSessionActive).toBe(true)
    expect(contentStore.deviceCopyStale).toBe(false)
  })

  it('cancels the previous System entry when another System opens', async () => {
    const core = makeReleaseModule('core', true, 0)
    seedDeviceCopy([core], { core: 'Saved A Rule' })
    cacheMock.getCachedSystem.mockImplementation((systemId: string) =>
      systemId === 'sys1'
        ? Promise.resolve({ system: makeSystem('sys1'), modules: [core] })
        : Promise.resolve(null),
    )

    let resolveAModules: ((value: unknown) => void) | undefined
    let aModulesSignal: AbortSignal | undefined
    mockGet.mockImplementation((url: string, config?: { signal?: AbortSignal }) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        aModulesSignal = config?.signal
        return new Promise((resolve) => {
          resolveAModules = resolve
        })
      }
      if (url === '/systems/sys2') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys2') } })
      }
      if (url === '/systems/sys2/modules') {
        return Promise.resolve({
          ok: true,
          data: {
            data: [makeModule('b-core', true, 0)],
          },
        })
      }
      if (url === '/systems/sys2/modules/b-core/rules') {
        return Promise.resolve({
          ok: true,
          data: { data: [makeRule('b-1', 'b-core', 'B.1', 'System B Rule')] },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBe('saved-copy')
    await vi.waitFor(() => expect(aModulesSignal).toBeDefined())

    expect(await entry.enter('sys2')).toBe('complete')
    expect(aModulesSignal?.aborted).toBe(true)
    expect(useSystemStore().currentSystem?.id).toBe('sys2')
    expect(contentStore.rulesByModule['b-core']?.[0]?.title).toBe('System B Rule')
    expect(entry.outcome).toBe('complete')

    resolveAModules?.({ ok: true, data: { data: [core] } })
    await flushPromises()

    expect(useSystemStore().currentSystem?.id).toBe('sys2')
    expect(contentStore.rulesByModule['b-core']?.[0]?.title).toBe('System B Rule')
    expect(contentStore.rulesByModule['core']).toBeUndefined()
    expect(entry.outcome).toBe('complete')
  })

  it('clears the previous System history when a different System opens', async () => {
    mockOnlineDraftSystem()
    const entry = useReaderEntryStore()
    const historyStore = useHistoryStore()

    await entry.enter('sys1')
    historyStore.record({
      type: 'rule',
      id: 'core-1',
      systemId: 'sys1',
      mode: 'draft',
      title: 'Rule 1.1',
      number: '1.1',
    })
    expect(historyStore.forSystem('sys1')).toHaveLength(1)

    const bCore = makeModule('b-core', true, 0)
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys2') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys2') } })
      }
      if (url === '/systems/sys2/modules') {
        return Promise.resolve({ ok: true, data: { data: [bCore] } })
      }
      if (url === '/systems/sys2/manifest') {
        return Promise.resolve({ ok: true, data: { data: { modules: [] } } })
      }
      if (url === '/systems/sys2/modules/b-core/rules') {
        return Promise.resolve({
          ok: true,
          data: { data: [makeRule('b-1', 'b-core', 'B.1', 'System B Rule')] },
        })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    expect(await entry.enter('sys2')).toBe('complete')
    expect(historyStore.forSystem('sys1')).toHaveLength(0)
  })

  it('reports a failed Module metadata load as failed rather than complete', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
      }
      if (url === '/systems/sys1/modules') {
        return Promise.resolve({ ok: false, errors: { modules: ['Forbidden'] } })
      }
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({ ok: true, data: { data: { modules: [] } } })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const entry = useReaderEntryStore()
    const systemStore = useSystemStore()

    const outcome = await entry.enter('sys1')

    expect(outcome).toBe('failed')
    expect(entry.outcome).toBe('failed')
    expect(systemStore.currentSystem?.id).toBe('sys1')
    expect(systemStore.modules).toEqual([])
    expect(useReaderSessionStore().loading).toBe(false)
  })

  it('does not report a failed same-System reopen refresh as complete', async () => {
    mockOnlineDraftSystem()
    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBe('complete')
    expect(contentStore.draftSessionActive).toBe(true)
    const draftRule = contentStore.rulesById.get('core-1')
    expect(draftRule?.title).toBe('Network Rule')

    // The reopen has no device copy to hydrate, so the refresh runs against
    // content already loaded in this session.
    cacheMock.syncSystem.mockRejectedValue(new Error('Refresh failed'))

    expect(await entry.enter('sys1')).toBe('complete')
    await vi.waitFor(() => expect(entry.outcome).toBe('saved-copy'))

    expect(contentStore.rulesById.get('core-1')).toBe(draftRule)
    expect(contentStore.draftSessionActive).toBe(true)
    expect(contentStore.offlineSyncError).not.toBeNull()
  })
})

/** Online System metadata responses for the retry tests, with explicit modules. */
function mockOnlineDraftSystemFor(url: string, ...modules: Module[]) {
  if (url === '/systems/sys1') {
    return Promise.resolve({ ok: true, data: { data: makeSystem('sys1') } })
  }
  if (url === '/systems/sys1/modules') {
    return Promise.resolve({ ok: true, data: { data: modules } })
  }
  if (url === '/systems/sys1/manifest') {
    return Promise.resolve({ ok: true, data: { data: { modules: [] } } })
  }
  if (url === '/systems/sys1/modules/core/rules') {
    return Promise.resolve({
      ok: true,
      data: { data: [makeRule('core-1', 'core', '1.1', 'Core Rule')] },
    })
  }
  return Promise.resolve({ ok: true, data: { data: [] } })
}
