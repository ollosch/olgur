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

function seedReleasedCopies(moduleId: string): void {
  contentSource.seedSavedCopy({
    source: 'release',
    kind: 'rules',
    moduleId,
    versionId: 'v1',
    items: [makeRule(`${moduleId}-1`, { module_id: moduleId, number: '1.1' })],
  })
  contentSource.seedSavedCopy({
    source: 'release',
    kind: 'index',
    moduleId,
    versionId: 'v1',
    items: [makeIndexEntry(`${moduleId}-idx`, { module_id: moduleId })],
  })
  contentSource.seedSavedCopy({
    source: 'release',
    kind: 'game-data',
    moduleId,
    versionId: 'v1',
    items: [makeGameDatum(`${moduleId}-sop`, { module_id: moduleId })],
  })
}

describe('useContentStore — automatic Released cache', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  it('syncs the opened system using its readable released Modules', async () => {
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
        targets: [
          { moduleId: 'core', versionId: 'v-core', revision: 0 },
          { moduleId: 'exp', versionId: 'v-exp', revision: 0 },
        ],
        signal: expect.any(AbortSignal),
      },
    ])
    expect(useContentStore().offlineSyncError).toBeNull()
  })

  it('leaves Modules the current account cannot read to the existing device copy', async () => {
    await contentSource.seedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: releasedRead },
        {
          id: 'locked',
          isCore: false,
          sortOrder: 1,
          permissions: { 'content.view_released': false },
        },
      ],
    })
    await seedManifest([
      { moduleId: 'core', versionId: 'v-core', versionString: '1.0' },
      { moduleId: 'locked', versionId: 'v-locked', versionString: '1.0' },
    ])

    await useContentStore().syncOfflineCopy('sys1')

    expect(contentSource.syncCalls[0]?.targets).toEqual([
      { moduleId: 'core', versionId: 'v-core', revision: 0 },
    ])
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
