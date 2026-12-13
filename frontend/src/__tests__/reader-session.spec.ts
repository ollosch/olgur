import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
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

const cacheMock = vi.hoisted(() => ({
  getCachedSourceContent: vi.fn(),
  syncSystem: vi.fn(),
  syncLiveSystem: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => cacheMock),
}))

import { useContentStore } from '@/stores/content'
import { useReaderSessionStore } from '@/stores/readerSession'
import { useSystemStore } from '@/stores/system'
import { useReaderContextStore } from '@/stores/readerContext'
import { useOnline } from '@/composables/useOnline'
import type { ManifestEntry, Module, ModulePermissions, Rule, System } from '@/types/domain'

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

function makeModule(id: string, isCore: boolean, permissions: ModulePermissions): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: isCore,
    sort_order: 0,
    draft_revision: 0,
    permissions,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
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

function seedSystem(modules: Module[]): void {
  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem()
  systemStore.modulesBySystem['sys1'] = modules
}

function sourceCopy(source: 'draft' | 'release', moduleId: string, title: string) {
  return {
    source,
    versionId: source === 'release' ? `v-${moduleId}` : null,
    cachedAt: source === 'draft' ? 1 : null,
    items: [makeRule(`${moduleId}-${source}`, moduleId, title)],
  }
}

const bothSources = makePermissions({
  'content.view_live': true,
  'content.view_released': true,
})

describe('reader session — one active content source', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    useOnline().online.value = true
    mockGet.mockReset()
    cacheMock.getCachedSourceContent.mockReset()
    cacheMock.getCachedSourceContent.mockResolvedValue(undefined)
    cacheMock.syncSystem.mockReset()
    cacheMock.syncLiveSystem.mockReset()
    cacheMock.syncLiveSystem.mockResolvedValue('no-content')
  })

  it('keeps only the selected source and re-reads the other from its saved copy', async () => {
    seedSystem([makeModule('core', true, bothSources)])
    cacheMock.getCachedSourceContent.mockImplementation(
      (_systemId: string, moduleId: string, source: string) =>
        Promise.resolve(
          source === 'draft'
            ? sourceCopy('draft', moduleId, 'Draft Rule')
            : sourceCopy('release', moduleId, 'Released Rule'),
        ),
    )

    const store = useContentStore()
    store.manifestByModule['core'] = makeManifestEntry('core')
    store.setViewMode('draft')

    await store.fetchRules('sys1', 'core')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Draft Rule'])

    await store.switchViewMode('release')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Released Rule'])

    await store.switchViewMode('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Draft Rule'])

    // The target source is always read from its own saved copy; no network is
    // needed and nothing from the outgoing source is retained.
    const sources = cacheMock.getCachedSourceContent.mock.calls.map((call) => call[2])
    expect(sources).toContain('draft')
    expect(sources).toContain('release')
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('loads an online source, then aborts it and discards the late response after System B opens', async () => {
    seedSystem([makeModule('core', true, makePermissions({ 'content.view_live': true }))])
    const readerSession = useReaderSessionStore()
    const store = useContentStore()
    store.setViewMode('draft')

    let resolveLive: ((value: unknown) => void) | undefined
    let liveSignal: AbortSignal | undefined
    mockGet.mockImplementation((url: string, config?: { signal?: AbortSignal }) => {
      if (!url.endsWith('/rules')) return Promise.resolve({ ok: true, data: { data: [] } })
      liveSignal = config?.signal
      return new Promise((resolve) => {
        resolveLive = resolve
      })
    })

    const pending = store.fetchRules('sys1', 'core')
    await vi.waitFor(() => expect(liveSignal).toBeDefined())
    expect(liveSignal!.aborted).toBe(false)

    const systemBSession = readerSession.begin('sys2')
    expect(liveSignal!.aborted).toBe(true)
    expect(readerSession.isCurrent(systemBSession)).toBe(true)

    resolveLive?.({ ok: true, data: { data: [makeRule('late', 'core', 'Late Live')] } })
    await pending

    expect(store.rulesByModule['core']).toBeUndefined()
    expect(store.hasContentLoadFailures).toBe(false)
  })

  it('discards a late saved-copy read from the previous System before System B starts', async () => {
    seedSystem([makeModule('core', true, makePermissions({ 'content.view_live': true }))])
    const readerSession = useReaderSessionStore()
    const store = useContentStore()
    store.setViewMode('draft')

    let resolveCache: ((value: unknown) => void) | undefined
    cacheMock.getCachedSourceContent.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCache = resolve
        }),
    )

    const pending = store.fetchRules('sys1', 'core')
    await vi.waitFor(() => expect(resolveCache).toBeDefined())

    readerSession.begin('sys2')
    resolveCache?.(sourceCopy('draft', 'core', 'Late Cached Copy'))
    await pending

    expect(store.rulesByModule['core']).toBeUndefined()
    expect(store.hasContentLoadFailures).toBe(false)
  })

  it('keeps the open Rule and selected Module through a source switch', async () => {
    seedSystem([makeModule('core', true, bothSources)])
    useReaderContextStore().setSelectedModuleId('sys1', 'core')
    cacheMock.getCachedSourceContent.mockImplementation(
      (_systemId: string, moduleId: string, source: string) =>
        Promise.resolve(
          source === 'draft'
            ? sourceCopy('draft', moduleId, 'Draft Rule')
            : sourceCopy('release', moduleId, 'Released Rule'),
        ),
    )

    const store = useContentStore()
    store.manifestByModule['core'] = makeManifestEntry('core')
    store.setViewMode('draft')
    await store.fetchRules('sys1', 'core')
    expect(store.rulesById.has('core-draft')).toBe(true)

    await store.switchViewMode('release')

    expect(store.selectedModuleId).toBe('core')
    expect(store.rulesById.has('core-release')).toBe(true)
    expect(store.rulesById.has('core-draft')).toBe(false)
  })

  it('keeps saved copies readable after sign-out, offline use, and leaving a System', async () => {
    seedSystem([makeModule('core', true, makePermissions({ 'content.view_released': true }))])
    cacheMock.getCachedSourceContent.mockResolvedValue(
      sourceCopy('release', 'core', 'Saved Released Rule'),
    )

    const store = useContentStore()
    store.manifestByModule['core'] = makeManifestEntry('core')
    store.setViewMode('release')
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.fetchRules('sys1', 'core')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Released Rule'])

    // Leaving the System clears reader memory only; the device copy remains
    // readable for the next signed-out or offline visit.
    store.clear()
    expect(store.rulesByModule).toEqual({})

    store.manifestByModule['core'] = makeManifestEntry('core')
    store.setViewMode('release')
    await store.fetchRules('sys1', 'core')

    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Released Rule'])
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('lets only the current session own loading and cache-sync state', async () => {
    seedSystem([makeModule('core', true, makePermissions({ 'content.view_released': true }))])
    const readerSession = useReaderSessionStore()
    const store = useContentStore()

    let rejectSync: ((error: Error) => void) | undefined
    cacheMock.syncSystem.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectSync = reject
        }),
    )

    const first = readerSession.begin('sys1')
    const pending = store.syncOfflineCopy('sys1', first)
    await vi.waitFor(() => expect(rejectSync).toBeDefined())

    const second = readerSession.begin('sys2')
    readerSession.markLoaded(first)
    expect(readerSession.loading).toBe(true)
    readerSession.markLoaded(second)
    expect(readerSession.loading).toBe(false)

    // System B takes over the sync indicator.
    readerSession.syncing = true
    rejectSync!(new Error('System A could not be updated.'))
    await pending

    expect(readerSession.syncing).toBe(true)
    expect(readerSession.syncError).toBeNull()
  })
})
