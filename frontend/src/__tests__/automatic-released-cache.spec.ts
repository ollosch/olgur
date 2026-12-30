import { describe, it, expect, vi, beforeEach } from 'vitest'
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
import { useOnline } from '@/composables/useOnline'
import {
  contentSource,
  makeGameDatum,
  makeIndexEntry,
  makeRule,
} from './helpers/fakeContentSource'
import type { ModulePermissions } from '@/types/domain'

const releasedRead: Partial<ModulePermissions> = { 'content.view_released': true }

async function seedManifest(
  entries: Array<{ moduleId: string; versionId?: string; versionString?: string }>,
): Promise<void> {
  contentSource.seedManifest(entries)
  await useContentStore().fetchManifest('sys1')
}

function seedReleasedCopies(moduleId: string, versionId = 'v1'): void {
  contentSource.seedSavedCopy({
    source: 'release',
    kind: 'rules',
    moduleId,
    versionId,
    items: [makeRule(`${moduleId}-1`, { module_id: moduleId, number: '1.1' })],
  })
  contentSource.seedSavedCopy({
    source: 'release',
    kind: 'index',
    moduleId,
    versionId,
    items: [makeIndexEntry(`${moduleId}-idx`, { module_id: moduleId })],
  })
  contentSource.seedSavedCopy({
    source: 'release',
    kind: 'game-data',
    moduleId,
    versionId,
    items: [makeGameDatum(`${moduleId}-sop`, { module_id: moduleId })],
  })
}

/** Load a two-Module Released system from its cached v1 copy. */
async function seedLoadedReleasedModules(): Promise<ReturnType<typeof useContentStore>> {
  await contentSource.seedSystem({
    modules: [
      { id: 'core', isCore: true, sortOrder: 0, permissions: releasedRead },
      { id: 'exp', isCore: false, sortOrder: 1, permissions: releasedRead },
    ],
  })
  contentSource.seedManifest([
    { moduleId: 'core', versionId: 'v1' },
    { moduleId: 'exp', versionId: 'v1' },
  ])
  const store = useContentStore()
  await store.fetchManifest('sys1')
  seedReleasedCopies('core')
  seedReleasedCopies('exp')
  await store.fetchMissingModules('sys1', store.readableModules)
  return store
}

describe('useContentStore — automatic Released cache', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  it('syncs the opened system', async () => {
    await contentSource.seedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: releasedRead },
        { id: 'exp', isCore: false, sortOrder: 1, permissions: releasedRead },
      ],
    })
    await seedManifest([
      { moduleId: 'core', versionId: 'v-core', versionString: '1.0' },
      { moduleId: 'exp', versionId: 'v-exp', versionString: '2.0' },
    ])

    await useContentStore().syncOfflineCopy('sys1')

    expect(contentSource.syncCalls).toEqual([
      {
        systemId: 'sys1',
        signal: expect.any(AbortSignal),
      },
    ])
    expect(useContentStore().offlineSyncError).toBeNull()
  })

  it('does not request any cache update from a signed-out or offline reader', async () => {
    const store = useContentStore()
    store.setLocalReader(true)

    await store.syncOfflineCopy('sys1')

    expect(contentSource.syncCalls).toEqual([])
  })

  it('does not request a download while offline', async () => {
    const store = useContentStore()
    useOnline().online.value = false

    await store.syncOfflineCopy('sys1')

    expect(contentSource.syncCalls).toEqual([])
  })

  it('surfaces a failed metadata request while keeping the loaded manifest', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: releasedRead }],
    })
    await seedManifest([{ moduleId: 'core', versionId: 'v1' }])
    contentSource.seedSyncOutcome('request-failed')

    await useContentStore().syncOfflineCopy('sys1')

    expect(useContentStore().offlineSyncError).toContain('Could not update the offline copy')
    expect(useContentStore().manifestByModule['core']).toBeDefined()
  })

  it('surfaces storage failures and clears the message after a later success', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: releasedRead }],
    })
    await seedManifest([{ moduleId: 'core', versionId: 'v1' }])
    contentSource.seedSyncOutcome(new Error('Not enough storage space.'))

    const store = useContentStore()
    await store.syncOfflineCopy('sys1')
    expect(store.offlineSyncError).toContain('Not enough storage space.')
    expect(store.offlineSyncError).toContain('still available')

    contentSource.seedSyncOutcome('up-to-date')
    await store.syncOfflineCopy('sys1')
    expect(store.offlineSyncError).toBeNull()
  })

  it('adopts only the changed Module and keeps unchanged content object identity', async () => {
    const store = await seedLoadedReleasedModules()
    const expRules = store.rulesByModule['exp']
    const expIndex = store.indexEntriesByModule['exp']
    const expGameData = store.gameDataByModule['exp']

    contentSource.seedManifest([
      { moduleId: 'core', versionId: 'v2' },
      { moduleId: 'exp', versionId: 'v1' },
    ])
    await store.fetchManifest('sys1')
    const expSavedReads = contentSource.calls.savedCopy.length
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

    expect(await store.syncOfflineCopy('sys1')).toBe('pinned')
    await store.reloadReleasedContent('sys1')

    expect(store.rulesByModule['core']?.[0]?.title).toBe('Updated Core Rule')
    expect(store.rulesByModule['exp']).toBe(expRules)
    expect(store.indexEntriesByModule['exp']).toBe(expIndex)
    expect(store.gameDataByModule['exp']).toBe(expGameData)
    expect(contentSource.calls.savedCopy.slice(expSavedReads).some((call) => call.moduleId === 'exp')).toBe(false)
  })

  it('does not re-read unchanged content when the Released sync is up to date', async () => {
    const store = await seedLoadedReleasedModules()
    const rules = { ...store.rulesByModule }
    const index = { ...store.indexEntriesByModule }
    const gameData = { ...store.gameDataByModule }
    const savedReads = contentSource.calls.savedCopy.length
    contentSource.seedSyncOutcome('up-to-date', { changedModuleIds: [] })

    expect(await store.syncOfflineCopy('sys1')).toBe('up-to-date')
    await store.reloadReleasedContent('sys1')

    expect(store.rulesByModule['core']).toBe(rules['core'])
    expect(store.rulesByModule['exp']).toBe(rules['exp'])
    expect(store.indexEntriesByModule['core']).toBe(index['core'])
    expect(store.indexEntriesByModule['exp']).toBe(index['exp'])
    expect(store.gameDataByModule['core']).toBe(gameData['core'])
    expect(store.gameDataByModule['exp']).toBe(gameData['exp'])
    expect(contentSource.calls.savedCopy).toHaveLength(savedReads)
  })

  it('loads only a missing in-memory kind without re-reading loaded content', async () => {
    const store = await seedLoadedReleasedModules()
    const coreRules = store.rulesByModule['core']
    const expRules = store.rulesByModule['exp']
    await contentSource.clearLoadedKind('exp', 'index')
    const savedReads = contentSource.calls.savedCopy.length
    contentSource.seedSyncOutcome('up-to-date', { changedModuleIds: [] })

    await store.syncOfflineCopy('sys1')
    await store.reloadReleasedContent('sys1')

    expect(store.rulesByModule['core']).toBe(coreRules)
    expect(store.rulesByModule['exp']).toBe(expRules)
    expect(store.indexEntriesByModule['exp']).toHaveLength(1)
    expect(contentSource.calls.savedCopy.slice(savedReads)).toEqual([
      expect.objectContaining({ moduleId: 'exp', source: 'release', kind: 'index' }),
    ])
  })

  it('lets a local reader load Released content for inactive Modules from the cache', async () => {
    await contentSource.seedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: releasedRead },
        { id: 'inactive', isCore: false, sortOrder: 1, permissions: releasedRead },
      ],
    })
    seedReleasedCopies('core')
    seedReleasedCopies('inactive')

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
    expect(contentSource.calls.apiGet).toHaveLength(0)
  })
})
