import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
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
import { useReaderContextStore } from '@/stores/readerContext'
import { useOnline } from '@/composables/useOnline'
import {
  contentSource,
  makeGameDatum,
  makeIndexEntry,
  makeRule,
} from './helpers/fakeContentSource'
import type { ModulePermissions } from '@/types/domain'

type ContentStore = ReturnType<typeof useContentStore>

const draftAndReleased: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': true,
}
const draftOnly: Partial<ModulePermissions> = { 'content.view_draft': true }
const releaseOnly: Partial<ModulePermissions> = { 'content.view_released': true }

function selectSource(store: ContentStore, mode: 'draft' | 'release'): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  store.initializeSourceMode()
}

function seedCachedDraftCopies(moduleId: string, title: string): void {
  contentSource.seedSavedCopy({
    source: 'draft',
    kind: 'rules',
    moduleId,
    items: [makeRule(`${moduleId}-draft`, { module_id: moduleId, title })],
  })
  contentSource.seedSavedCopy({
    source: 'draft',
    kind: 'index',
    moduleId,
    items: [makeIndexEntry(`${moduleId}-draft-index`, { module_id: moduleId })],
  })
  contentSource.seedSavedCopy({
    source: 'draft',
    kind: 'game-data',
    moduleId,
    items: [makeGameDatum(`${moduleId}-draft-sop`, { module_id: moduleId })],
  })
}

function seedCachedReleasedCopies(moduleId: string, title: string): void {
  contentSource.seedSavedCopy({
    source: 'release',
    kind: 'rules',
    moduleId,
    versionId: 'v1',
    items: [makeRule(`${moduleId}-released`, { module_id: moduleId, title })],
  })
  contentSource.seedSavedCopy({
    source: 'release',
    kind: 'index',
    moduleId,
    versionId: 'v1',
    items: [],
  })
  contentSource.seedSavedCopy({
    source: 'release',
    kind: 'game-data',
    moduleId,
    versionId: 'v1',
    items: [],
  })
}

describe('useContentStore — local-first Draft content', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  it('refreshes Draft for every readable Module, including inactive ones', async () => {
    await contentSource.seedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: draftAndReleased },
        { id: 'inactive', isCore: false, sortOrder: 1, permissions: draftOnly },
        { id: 'released', isCore: false, sortOrder: 2, permissions: releaseOnly },
      ],
    })

    await useContentStore().syncOfflineCopy('sys1')

    expect(contentSource.draftSyncCalls).toEqual([
      {
        systemId: 'sys1',
        moduleIds: ['core', 'inactive'],
        signal: expect.any(AbortSignal),
      },
    ])
  })

  it('stores a refreshed Draft copy without switching an open Released reader', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: draftAndReleased }],
    })
    const store = useContentStore()
    selectSource(store, 'release')
    seedCachedDraftCopies('core', 'Cached Draft')
    contentSource.seedDraftSyncOutcome('pinned')

    await store.syncOfflineCopy('sys1')

    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesByModule['core']).toBeUndefined()

    await store.switchViewMode('draft')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Cached Draft'])
    expect(store.indexEntriesByModule['core']).toHaveLength(1)
    expect(store.gameDataByModule['core']).toHaveLength(1)
    expect(contentSource.calls.apiGet).toHaveLength(0)
  })

  it('opens Draft from the cached Draft copy without waiting for the network', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: draftAndReleased }],
    })
    const store = useContentStore()
    selectSource(store, 'draft')
    seedCachedDraftCopies('core', 'Saved Draft')
    const deferred = contentSource.deferDraftReads()

    await store.fetchRules('sys1', 'core')
    await store.fetchIndexEntries('sys1', 'core')
    await store.fetchGameData('sys1', 'core')

    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Draft'])
    expect(store.indexEntriesByModule['core']).toHaveLength(1)
    expect(store.gameDataByModule['core']).toHaveLength(1)
    expect(deferred.pending).toEqual([])
    expect(contentSource.calls.apiGet).toHaveLength(0)
  })

  it('never substitutes a device-only Module’s Released copy for a permitted Draft read', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: draftAndReleased, deviceOnly: true }],
    })
    const store = useContentStore()
    selectSource(store, 'draft')
    seedCachedReleasedCopies('core', 'Released Rule')
    contentSource.seedDraftKind({
      moduleId: 'core',
      kind: 'rules',
      items: [makeRule('core-draft', { module_id: 'core', title: 'Draft Rule' })],
    })

    await store.fetchRules('sys1', 'core')

    expect(contentSource.getReads('/systems/sys1/modules/core/rules')).toBe(1)
    expect(contentSource.savedReads('release', 'rules', 'core')).toBe(0)
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Draft Rule'])
  })

  it('keeps a device-only Released read local when Draft is not permitted', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: releaseOnly, deviceOnly: true }],
    })
    const store = useContentStore()
    selectSource(store, 'release')
    contentSource.seedCachedManifest({ moduleId: 'core' })
    contentSource.seedManifest({ moduleId: 'core' })
    await store.fetchManifest('sys1')
    seedCachedReleasedCopies('core', 'Released Rule')

    await store.fetchRules('sys1', 'core')

    expect(contentSource.savedReads('release', 'rules', 'core')).toBe(1)
    expect(contentSource.calls.apiGet.filter(({ url }) => url.endsWith('/rules'))).toEqual([])
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Released Rule'])
  })

  it('keeps the open Draft content when the background Draft refresh fails', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: draftAndReleased }],
    })
    const store = useContentStore()
    selectSource(store, 'draft')
    seedCachedDraftCopies('core', 'Open Draft')
    await store.fetchRules('sys1', 'core')
    contentSource.seedDraftSyncOutcome('request-failed')

    await store.syncOfflineCopy('sys1')

    expect(store.offlineSyncError).toContain('Could not update the offline copy')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Open Draft'])
    expect(store.effectiveViewMode).toBe('draft')
  })

  it('discards an in-flight Draft response after the reader signs out', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: draftAndReleased }],
    })
    const store = useContentStore()
    selectSource(store, 'draft')
    const deferred = contentSource.deferDraftReads()

    const pending = store.fetchRules('sys1', 'core')
    await vi.waitFor(() => expect(deferred.pending).toHaveLength(1))

    store.setLocalReader(true)
    deferred.resolve(0)
    await pending

    // The saved Draft choice is reported as an unavailable source rather than
    // silently falling back to Released; the late Draft response is discarded.
    expect(store.effectiveViewMode).toBe('draft')
    expect(store.selectedSourceMissing).toBe(true)
    expect(store.rulesByModule['core']).toBeUndefined()
  })

  it('does not refresh Draft for a signed-out or offline reader', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: draftAndReleased }],
    })
    const store = useContentStore()

    store.setLocalReader(true)
    await store.syncOfflineCopy('sys1')
    store.setLocalReader(false)
    useOnline().online.value = false
    await store.syncOfflineCopy('sys1')

    expect(contentSource.draftSyncCalls).toEqual([])
  })

  it('uses the Released copy after a cold offline start, never the Draft copy', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: draftAndReleased }],
    })
    useOnline().online.value = false
    const store = useContentStore()
    seedCachedReleasedCopies('core', 'Released Rule')
    seedCachedDraftCopies('core', 'Draft Rule')

    await store.fetchRules('sys1', 'core')

    expect(store.draftSessionActive).toBe(false)
    expect(store.effectiveViewMode).toBe('release')
    expect(contentSource.savedReads('draft', 'rules', 'core')).toBe(0)
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Released Rule'])
  })
})
