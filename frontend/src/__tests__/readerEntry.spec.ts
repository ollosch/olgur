import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { ...actual, request: contentSource.request }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

import { useContentStore } from '@/stores/content'
import { useHistoryStore } from '@/stores/history'
import { useReaderEntryStore } from '@/stores/readerEntry'
import { useReaderSessionStore } from '@/stores/readerSession'
import { useSystemStore } from '@/stores/system'
import { useOnline } from '@/composables/useOnline'
import {
  contentSource,
  makeRule,
} from './helpers/fakeContentSource'
import type { ModulePermissions } from '@/types/domain'

const draftRead: Partial<ModulePermissions> = { 'content.view_draft': true }
const releaseRead: Partial<ModulePermissions> = { 'content.view_released': true }

/** An online System whose core Module serves Draft content from the network. */
async function seedOnlineDraftSystem(): Promise<void> {
  contentSource.seedServerSystem({
    id: 'sys1',
    modules: [{ id: 'core', permissions: draftRead }],
  })
  contentSource.seedDraftContent({
    moduleId: 'core',
    rules: [makeRule('core-1', { module_id: 'core', number: '1.1', title: 'Network Rule' })],
    index: [],
    gameData: [],
  })
}

/** Seed a complete Released device copy for the given Modules. */
function seedDeviceCopy(
  modules: Array<{
    id: string
    permissions?: Partial<ModulePermissions>
    isCore?: boolean
    sortOrder?: number
  }>,
  titles: Record<string, string>,
): void {
  contentSource.seedCachedSystem({
    modules: modules.map((module) => ({
      id: module.id,
      permissions: module.permissions ?? releaseRead,
      isCore: module.isCore,
      sortOrder: module.sortOrder,
    })),
  })
  for (const module of modules) {
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: module.id,
      versionId: 'v1',
      items: [
        makeRule(`${module.id}-1`, {
          module_id: module.id,
          number: '1.1',
          title: titles[module.id] ?? 'Saved Rule',
        }),
      ],
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'index',
      moduleId: module.id,
      versionId: 'v1',
      items: [],
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'game-data',
      moduleId: module.id,
      versionId: 'v1',
      items: [],
    })
  }
}

/** Seed the server metadata for a System and its Modules. */
async function seedServerSystem(
  id: string,
  modules: Array<{ id: string; isCore?: boolean; permissions?: Partial<ModulePermissions> }>,
): Promise<void> {
  contentSource.seedServerSystem({
    id,
    modules: modules.map((module) => ({
      id: module.id,
      isCore: module.isCore,
      permissions: module.permissions ?? draftRead,
    })),
  })
}

function resetMocks(): void {
  localStorage.clear()
  contentSource.reset()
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
    await seedOnlineDraftSystem()
    const entry = useReaderEntryStore()

    expect(await entry.enter('sys1')).toBeUndefined()
    const contentStore = useContentStore()
    expect(useSystemStore().currentSystem?.id).toBe('sys1')
    expect(contentStore.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Network Rule'])
    expect(useReaderSessionStore().loading).toBe(false)
    expect(contentStore.hasContentLoadFailures).toBe(false)
  })

  it('shows a complete device copy and adopts the refreshed content', async () => {
    const core = { id: 'core', permissions: releaseRead }
    await seedServerSystem('sys1', [core])
    seedDeviceCopy([core], { core: 'Saved Rule' })
    contentSource.seedManifest({ moduleId: 'core', versionId: 'v2' })
    contentSource.seedSyncOutcome('pinned', {
      onSync: () => {
        contentSource.seedCachedManifest({ moduleId: 'core', versionId: 'v2' })
        contentSource.seedSavedCopy({
          source: 'release',
          kind: 'rules',
          moduleId: 'core',
          versionId: 'v2',
          items: [
            makeRule('core-1', { module_id: 'core', number: '1.1', title: 'Updated Rule' }),
          ],
        })
      },
    })

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBeUndefined()
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Saved Rule')
    expect(contentStore.deviceCopyStale).toBe(true)

    await vi.waitFor(() =>
      expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Updated Rule'),
    )
    expect(contentStore.deviceCopyStale).toBe(false)
  })

  it('adopts only the changed Module on a device-copy refresh and keeps unchanged identity', async () => {
    const core = { id: 'core', isCore: true, permissions: releaseRead }
    const exp = { id: 'exp', isCore: false, permissions: releaseRead }
    await seedServerSystem('sys1', [core, exp])
    seedDeviceCopy(
      [
        { ...core, sortOrder: 0 },
        { ...exp, sortOrder: 1 },
      ],
      { core: 'Saved Core Rule', exp: 'Saved Exp Rule' },
    )
    contentSource.seedManifest([
      { moduleId: 'core', versionId: 'v2' },
      { moduleId: 'exp', versionId: 'v1' },
    ])
    contentSource.seedSyncOutcome('pinned', {
      changedModuleIds: ['core'],
      onSync: () => {
        contentSource.seedCachedManifest({ moduleId: 'core', versionId: 'v2' })
        contentSource.seedSavedCopy({
          source: 'release',
          kind: 'rules',
          moduleId: 'core',
          versionId: 'v2',
          items: [
            makeRule('core-1', {
              module_id: 'core',
              number: '1.1',
              title: 'Updated Core Rule',
            }),
          ],
        })
        contentSource.seedSavedCopy({
          source: 'release',
          kind: 'index',
          moduleId: 'core',
          versionId: 'v2',
          items: [],
        })
        contentSource.seedSavedCopy({
          source: 'release',
          kind: 'game-data',
          moduleId: 'core',
          versionId: 'v2',
          items: [],
        })
      },
    })

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBeUndefined()
    const expRules = contentStore.rulesByModule['exp']
    expect(expRules?.[0]?.title).toBe('Saved Exp Rule')
    const expRulesReads = contentSource.savedReads('release', 'rules', 'exp')

    await vi.waitFor(() =>
      expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Updated Core Rule'),
    )
    expect(contentStore.rulesByModule['exp']).toBe(expRules)
    expect(contentStore.rulesByModule['exp']?.[0]?.title).toBe('Saved Exp Rule')
    expect(contentSource.savedReads('release', 'rules', 'exp')).toBe(expRulesReads)
  })

  it('keeps unchanged content without re-reading it when the device-copy refresh is up to date', async () => {
    const core = { id: 'core', permissions: releaseRead }
    await seedServerSystem('sys1', [core])
    seedDeviceCopy([core], { core: 'Saved Rule' })
    contentSource.seedManifest({ moduleId: 'core', versionId: 'v1' })
    contentSource.seedSyncOutcome('up-to-date', { changedModuleIds: [] })

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBeUndefined()
    const rules = contentStore.rulesByModule['core']
    const savedReads = contentSource.calls.savedCopy.length
    await vi.waitFor(() => expect(contentStore.deviceCopyStale).toBe(false))

    expect(contentStore.rulesByModule['core']).toBe(rules)
    expect(contentSource.calls.savedCopy).toHaveLength(savedReads)
  })

  it('keeps the saved copy when the background refresh fails', async () => {
    const core = { id: 'core', permissions: releaseRead }
    await seedServerSystem('sys1', [core])
    seedDeviceCopy([core], { core: 'Saved Rule' })
    contentSource.seedManifest({ moduleId: 'core', versionId: 'v2' })
    contentSource.seedSyncOutcome(new Error('Could not save the offline copy.'))

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBeUndefined()
    await vi.waitFor(() => expect(contentStore.offlineSyncError).not.toBeNull())

    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Saved Rule')
    expect(contentStore.deviceCopyStale).toBe(true)
  })

  it('reads a saved copy without any server work for a signed-out reader', async () => {
    const core = { id: 'core', permissions: releaseRead }
    seedDeviceCopy([core], { core: 'Saved Rule' })
    const contentStore = useContentStore()
    contentStore.setLocalReader(true)

    const entry = useReaderEntryStore()
    expect(await entry.enter('sys1')).toBeUndefined()

    expect(contentStore.readOnly).toBe(true)
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Saved Rule')
    expect(contentSource.calls.apiGet).toHaveLength(0)
    expect(contentSource.syncCalls).toEqual([])
    expect(contentSource.draftSyncCalls).toEqual([])
  })

  it('reports an unavailable System when there is no copy and nothing loadable', async () => {
    const entry = useReaderEntryStore()
    expect(await entry.enter('sys1')).toBeUndefined()

    expect(useSystemStore().currentSystem).toBeNull()
    expect(useContentStore().hasLoadedContent()).toBe(false)
    expect(useReaderSessionStore().loading).toBe(false)
  })

  it('retries failed content through the same entry without restarting the session', async () => {
    await seedServerSystem('sys1', [{ id: 'core' }, { id: 'exp', isCore: false }])
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [makeRule('core-1', { module_id: 'core', number: '1.1', title: 'Core Rule' })],
      index: [],
      gameData: [],
    })
    contentSource.failDraft('exp', 'rules')

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBeUndefined()
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Core Rule')
    expect(contentStore.hasContentLoadFailures).toBe(true)
    const manifestSignals = contentSource.calls.apiGet
      .filter(({ url }) => url === '/systems/sys1/manifest')
      .map(({ config }) => config?.signal)
    expect(manifestSignals).toHaveLength(1)

    contentSource.recoverDraft('exp', 'rules')
    contentSource.seedDraftKind({
      moduleId: 'exp',
      kind: 'rules',
      items: [makeRule('exp-1', { module_id: 'exp', number: 'E.1', title: 'Expansion Rule' })],
    })

    expect(await entry.enter('sys1', { retry: true })).toBeUndefined()

    expect(contentStore.rulesByModule['exp']?.[0]?.title).toBe('Expansion Rule')
    expect(contentStore.hasContentLoadFailures).toBe(false)
    const retriedSignals = contentSource.calls.apiGet
      .filter(({ url }) => url === '/systems/sys1/manifest')
      .map(({ config }) => config?.signal)
    // The retry reused the open session: both entries carried one signal.
    expect(retriedSignals).toHaveLength(2)
    expect(retriedSignals[1]).toBe(retriedSignals[0])
  })

  it('retries a failed device-copy refresh and adopts the written content', async () => {
    const core = { id: 'core', permissions: releaseRead }
    await seedServerSystem('sys1', [core])
    seedDeviceCopy([core], { core: 'Saved Rule' })
    contentSource.seedManifest({ moduleId: 'core', versionId: 'v2' })
    contentSource.seedSyncOutcome(new Error('Temporary failure'))

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBeUndefined()
    await vi.waitFor(() => expect(contentStore.offlineSyncError).not.toBeNull())

    contentSource.seedSyncOutcome('pinned', {
      onSync: () => {
        contentSource.seedCachedManifest({ moduleId: 'core', versionId: 'v2' })
        contentSource.seedSavedCopy({
          source: 'release',
          kind: 'rules',
          moduleId: 'core',
          versionId: 'v2',
          items: [
            makeRule('core-1', { module_id: 'core', number: '1.1', title: 'Updated Rule' }),
          ],
        })
      },
    })

    expect(await entry.enter('sys1', { retry: true })).toBeUndefined()

    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Updated Rule')
    expect(contentStore.offlineSyncError).toBeNull()
    expect(contentStore.deviceCopyStale).toBe(false)
  })

  it('rethrows an unexpected retry failure and leaves the loaded content readable', async () => {
    await seedOnlineDraftSystem()
    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBeUndefined()

    const failure = { type: 'network', message: 'Offline' }
    contentSource.respondTo('get', '/systems/sys1', failure)

    await expect(entry.enter('sys1', { retry: true })).rejects.toEqual(failure)

    // The reader keeps what it had before the error reached the caller.
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Network Rule')
  })

  it('reopens the same System with its loaded Draft content instead of a cached read-only copy', async () => {
    await seedOnlineDraftSystem()
    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBeUndefined()
    expect(contentStore.draftSessionActive).toBe(true)
    const draftRule = contentStore.rulesById.get('core-1')
    expect(draftRule?.title).toBe('Network Rule')

    // Even if a released device copy exists, a same-System reopen keeps the
    // loaded Draft session rather than hydrating the read-only projection.
    seedDeviceCopy([{ id: 'core', permissions: releaseRead }], { core: 'Device Copy Rule' })

    expect(await entry.enter('sys1')).toBeUndefined()
    expect(contentStore.rulesById.get('core-1')).toBe(draftRule)
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Network Rule')
    expect(contentStore.draftSessionActive).toBe(true)
    expect(contentStore.deviceCopyStale).toBe(false)
  })

  it('cancels the previous System entry when another System opens', async () => {
    const core = { id: 'core', permissions: releaseRead }
    await seedServerSystem('sys1', [core])
    seedDeviceCopy([core], { core: 'Saved A Rule' })

    const deferred = contentSource.deferGet('/systems/sys1/modules')

    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBeUndefined()
    await vi.waitFor(() => expect(deferred.pending).toHaveLength(1))
    const modulesSignal = contentSource.calls.apiGet.find(
      ({ url }) => url === '/systems/sys1/modules',
    )?.config?.signal

    await seedServerSystem('sys2', [{ id: 'b-core' }])
    contentSource.seedDraftContent({
      systemId: 'sys2',
      moduleId: 'b-core',
      rules: [makeRule('b-1', { module_id: 'b-core', number: 'B.1', title: 'System B Rule' })],
      index: [],
      gameData: [],
    })

    expect(await entry.enter('sys2')).toBeUndefined()
    expect(modulesSignal?.aborted).toBe(true)
    expect(useSystemStore().currentSystem?.id).toBe('sys2')
    expect(contentStore.rulesByModule['b-core']?.[0]?.title).toBe('System B Rule')

    deferred.resolve(0, { ok: true, data: { data: [core] } })
    await flushPromises()

    expect(useSystemStore().currentSystem?.id).toBe('sys2')
    expect(contentStore.rulesByModule['b-core']?.[0]?.title).toBe('System B Rule')
    expect(contentStore.rulesByModule['core']).toBeUndefined()
  })

  it('clears the previous System history when a different System opens', async () => {
    await seedOnlineDraftSystem()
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

    await seedServerSystem('sys2', [{ id: 'b-core' }])
    contentSource.seedDraftContent({
      systemId: 'sys2',
      moduleId: 'b-core',
      rules: [makeRule('b-1', { module_id: 'b-core', number: 'B.1', title: 'System B Rule' })],
      index: [],
      gameData: [],
    })

    expect(await entry.enter('sys2')).toBeUndefined()
    expect(historyStore.forSystem('sys1')).toHaveLength(0)
  })

  it('leaves a failed Module metadata load with an opened but empty reader', async () => {
    contentSource.seedServerSystem({ id: 'sys1', modules: [{ id: 'core' }] })
    contentSource.respondTo('get', '/systems/sys1/modules', {
      ok: false,
      errors: { modules: ['Forbidden'] },
    })

    const entry = useReaderEntryStore()
    const systemStore = useSystemStore()

    expect(await entry.enter('sys1')).toBeUndefined()

    expect(systemStore.currentSystem?.id).toBe('sys1')
    expect(systemStore.modules).toEqual([])
    expect(useContentStore().hasLoadedContent()).toBe(false)
    expect(useReaderSessionStore().loading).toBe(false)
  })

  it('keeps the loaded copy when a same-System reopen refresh fails', async () => {
    await seedOnlineDraftSystem()
    const entry = useReaderEntryStore()
    const contentStore = useContentStore()

    expect(await entry.enter('sys1')).toBeUndefined()
    expect(contentStore.draftSessionActive).toBe(true)
    const draftRule = contentStore.rulesById.get('core-1')
    expect(draftRule?.title).toBe('Network Rule')

    // The reopen has no device copy to hydrate, so the refresh runs against
    // content already loaded in this session.
    contentSource.seedSyncOutcome(new Error('Refresh failed'))

    expect(await entry.enter('sys1')).toBeUndefined()
    await vi.waitFor(() => expect(contentStore.offlineSyncError).not.toBeNull())

    expect(contentStore.rulesById.get('core-1')).toBe(draftRule)
    expect(contentStore.draftSessionActive).toBe(true)
  })
})
