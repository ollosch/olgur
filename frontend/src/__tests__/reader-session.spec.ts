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
  syncDraftSystem: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => cacheMock),
}))

import { useContentStore } from '@/stores/content'
import { useReaderSessionStore } from '@/stores/readerSession'
import type { ReaderRunContext } from '@/stores/readerSession'
import { useSystemStore } from '@/stores/system'
import { useReaderContextStore } from '@/stores/readerContext'
import { useOnline } from '@/composables/useOnline'
import type { ManifestEntry, Module, ModulePermissions, Rule, System } from '@/types/domain'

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

/** Choose the displayed content source through the saved device choice. */
function selectSource(store: ReturnType<typeof useContentStore>, mode: 'draft' | 'release'): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  store.initializeSourceMode()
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
  'content.view_draft': true,
  'content.view_released': true,
})

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  useOnline().online.value = true
  mockGet.mockReset()
  cacheMock.getCachedSourceContent.mockReset()
  cacheMock.getCachedSourceContent.mockResolvedValue(undefined)
  cacheMock.syncSystem.mockReset()
  cacheMock.syncDraftSystem.mockReset()
  cacheMock.syncDraftSystem.mockResolvedValue('no-content')
})

describe('reader session protocol', () => {
  it('opens a session, reuses it for the same System, and aborts it when another System opens', async () => {
    const session = useReaderSessionStore()
    const signals: AbortSignal[] = []

    session.open('sys1')
    expect(session.loading).toBe(true)

    const first = await session.run('sys1', 'background', (context) => {
      signals.push(context.signal)
      return 'first'
    })
    const second = await session.run('sys1', 'background', (context) => {
      signals.push(context.signal)
    })

    expect(first).toBe('first')
    expect(second).toBeUndefined()
    expect(signals[1]).toBe(signals[0])
    expect(signals[0]!.aborted).toBe(false)

    session.open('sys2')
    expect(signals[0]!.aborted).toBe(true)

    await session.run('sys2', 'background', (context) => {
      signals.push(context.signal)
    })
    expect(signals[2]).not.toBe(signals[0])
    expect(signals[2]!.aborted).toBe(false)
  })

  it('does not let a background run for another System steal the active session', async () => {
    const session = useReaderSessionStore()
    session.open('sys1')

    let signal: AbortSignal | undefined
    let release: (() => void) | undefined
    const active = session.run('sys1', 'open', async (context) => {
      signal = context.signal
      await new Promise<void>((resolve) => {
        release = resolve
      })
      return 'done'
    })
    expect(session.loading).toBe(true)

    // A stray background refresh for another System neither starts a session
    // nor resets the visible reader's state.
    await expect(session.run('sys2', 'background', () => 'stolen')).resolves.toBeUndefined()
    expect(signal?.aborted).toBe(false)
    expect(session.loading).toBe(true)

    release?.()
    await expect(active).resolves.toBe('done')
    expect(session.loading).toBe(false)
  })

  it('clears loading only when the open run reports ready or finishes', async () => {
    const session = useReaderSessionStore()
    session.open('sys1')
    expect(session.loading).toBe(true)

    let release: (() => void) | undefined
    const pending = session.run('sys1', 'open', async (context) => {
      await new Promise<void>((resolve) => {
        release = resolve
      })
      context.ready()
      expect(session.loading).toBe(false)
    })
    expect(session.loading).toBe(true)

    release?.()
    await pending
    expect(session.loading).toBe(false)

    // A run that never reports ready still clears the spinner when it ends.
    session.open('sys1')
    await session.run('sys1', 'open', () => undefined)
    expect(session.loading).toBe(false)
  })

  it('owns the switch and sync flags for the current session only', async () => {
    const session = useReaderSessionStore()
    session.open('sys1')

    let releaseSwitch: (() => void) | undefined
    const switching = session.run('sys1', 'switch', async () => {
      await new Promise<void>((resolve) => {
        releaseSwitch = resolve
      })
    })
    expect(session.switching).toBe(true)
    releaseSwitch?.()
    await switching
    expect(session.switching).toBe(false)

    let releaseSync: (() => void) | undefined
    const syncing = session.run('sys1', 'sync', async () => {
      await new Promise<void>((resolve) => {
        releaseSync = resolve
      })
    })
    expect(session.syncing).toBe(true)
    releaseSync?.()
    await syncing
    expect(session.syncing).toBe(false)
  })

  it('does not let a superseded run clear the next session’s flags or state', async () => {
    const session = useReaderSessionStore()
    session.open('sys1')
    let releaseSync: (() => void) | undefined
    const staleSync = session.run('sys1', 'sync', async () => {
      await new Promise<void>((resolve) => {
        releaseSync = resolve
      })
    })
    expect(session.syncing).toBe(true)

    session.open('sys2')
    expect(session.syncing).toBe(false)

    let releaseNextSync: (() => void) | undefined
    const nextSync = session.run('sys2', 'sync', async () => {
      await new Promise<void>((resolve) => {
        releaseNextSync = resolve
      })
    })
    expect(session.syncing).toBe(true)

    releaseSync?.()
    await staleSync
    expect(session.syncing).toBe(true)

    releaseNextSync?.()
    await nextSync
    expect(session.syncing).toBe(false)
  })

  it('discards a late result once another System owns the session', async () => {
    const session = useReaderSessionStore()
    session.open('sys1')

    let release: (() => void) | undefined
    const pending = session.run('sys1', 'background', async (context) => {
      await new Promise<void>((resolve) => {
        release = resolve
      })
      expect(context.isCurrent()).toBe(false)
      return 'late'
    })

    session.open('sys2')
    release?.()

    await expect(pending).resolves.toBeUndefined()
  })

  it('aborts a pending run when the reader ends and resets its UI state', async () => {
    const session = useReaderSessionStore()
    session.open('sys1')

    let signal: AbortSignal | undefined
    let release: (() => void) | undefined
    const pending = session.run('sys1', 'sync', async (context) => {
      signal = context.signal
      await new Promise<void>((resolve) => {
        release = resolve
      })
      return 'late'
    })
    expect(session.syncing).toBe(true)

    session.end()
    expect(signal?.aborted).toBe(true)
    expect(session.loading).toBe(false)
    expect(session.syncing).toBe(false)
    expect(session.switching).toBe(false)
    expect(session.stale).toBe(false)
    expect(session.syncError).toBeNull()

    release?.()
    await expect(pending).resolves.toBeUndefined()
  })

  it('treats a typed cancellation or supersession as no result and rethrows real errors', async () => {
    const session = useReaderSessionStore()
    session.open('sys1')

    await expect(
      session.run('sys1', 'background', () => Promise.reject({ type: 'cancelled' })),
    ).resolves.toBeUndefined()

    await expect(
      session.run('sys1', 'background', () => Promise.reject(new Error('boom'))),
    ).rejects.toThrow('boom')
  })

  it('drops a request cancelled by the session abort event', async () => {
    const session = useReaderSessionStore()
    session.open('sys1')

    const pending = session.run('sys1', 'background', async (context) => {
      await new Promise<void>((resolve) => {
        context.signal.addEventListener('abort', () => resolve(), { once: true })
      })
      throw { type: 'cancelled' }
    })

    session.end()
    await expect(pending).resolves.toBeUndefined()
  })

  it('guards the session’s stale and sync-error state behind the run context', async () => {
    const session = useReaderSessionStore()
    session.open('sys1')

    let staleContext: ReaderRunContext | undefined
    let release: (() => void) | undefined
    const stale = session.run('sys1', 'sync', async (context) => {
      staleContext = context
      await new Promise<void>((resolve) => {
        release = resolve
      })
    })

    session.open('sys2')
    staleContext!.markStale()
    staleContext!.reportSyncError('late failure')
    staleContext!.ready()

    expect(session.stale).toBe(false)
    expect(session.syncError).toBeNull()
    expect(session.loading).toBe(true)

    release?.()
    await stale

    await session.run('sys2', 'sync', (context) => {
      context.markStale()
      context.reportSyncError('fresh failure')
    })
    expect(session.stale).toBe(true)
    expect(session.syncError).toBe('fresh failure')

    await session.run('sys2', 'sync', (context) => {
      context.clearStale()
      context.clearSyncError()
    })
    expect(session.stale).toBe(false)
    expect(session.syncError).toBeNull()
  })

  it('reuses the open session for nested runs of the same System', async () => {
    const session = useReaderSessionStore()
    session.open('sys1')

    const outer = await session.run('sys1', 'open', async (context) => {
      const inner = await session.run('sys1', 'sync', (innerContext) => {
        expect(innerContext.signal).toBe(context.signal)
        expect(session.syncing).toBe(true)
        return 'inner'
      })
      expect(inner).toBe('inner')
      expect(session.syncing).toBe(false)
      context.ready()
      return 'outer'
    })

    expect(outer).toBe('outer')
    expect(session.loading).toBe(false)
  })
})

describe('reader session — one active content source', () => {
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
    selectSource(store, 'draft')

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
    selectSource(store, 'draft')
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
    selectSource(store, 'release')
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.fetchRules('sys1', 'core')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Released Rule'])

    // Leaving the System clears reader memory only; the device copy remains
    // readable for the next signed-out or offline visit.
    store.clear()
    expect(store.rulesByModule).toEqual({})

    store.manifestByModule['core'] = makeManifestEntry('core')
    selectSource(store, 'release')
    await store.fetchRules('sys1', 'core')

    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Released Rule'])
    expect(mockGet).not.toHaveBeenCalled()
  })
})
