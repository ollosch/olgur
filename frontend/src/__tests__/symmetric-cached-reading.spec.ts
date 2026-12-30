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
import { useOnline } from '@/composables/useOnline'
import { useReaderContextStore } from '@/stores/readerContext'
import {
  contentSource,
  makeGameDatum,
  makeIndexEntry,
  makeRule,
} from './helpers/fakeContentSource'
import type { ModulePermissions } from '@/types/domain'

type ContentStore = ReturnType<typeof useContentStore>
type ModuleSeed = { id: string; isCore?: boolean; permissions?: Partial<ModulePermissions> }

const releaseOnly: Partial<ModulePermissions> = { 'content.view_released': true }

function selectSource(store: ContentStore, mode: 'draft' | 'release'): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  store.initializeSourceMode()
}

function seedDraftCopies(moduleId: string, title: string): void {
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

function seedReleasedCopies(moduleId: string, title: string): void {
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

/**
 * A signed-in, online reader whose account no longer has Draft permission but
 * whose device has a Draft Rules copy. Index and game data are intentionally
 * missing from the Draft cache.
 */
async function seedRevokedDraftWithCachedRules(): Promise<ContentStore> {
  await contentSource.seedSystem({ modules: [{ id: 'core', permissions: releaseOnly }] })
  const store = useContentStore()
  store.cachedDraftModuleIds = new Set(['core'])
  selectSource(store, 'draft')
  contentSource.seedSavedCopy({
    source: 'draft',
    kind: 'rules',
    moduleId: 'core',
    items: [makeRule('core-draft', { module_id: 'core', title: 'Saved Draft Rule' })],
  })
  return store
}

describe('useContentStore — symmetric cached reading', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  it('reads cached Draft while signed out and switches between cached sources', async () => {
    const core: ModuleSeed = { id: 'core', isCore: true, permissions: releaseOnly }
    contentSource.seedCachedSystem({ modules: [core] })
    seedReleasedCopies('core', 'Released Rule')
    seedDraftCopies('core', 'Draft Rule')
    useReaderContextStore().remember('sys1', {
      selectedModuleId: null,
      sourceMode: 'draft',
      bookmarks: [],
      hiddenTopics: [],
      terrainChart: { pto: false, dto: false, bookmarks: [] },
    })

    const store = useContentStore()
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Draft Rule'])
    expect(contentSource.calls.apiGet).toHaveLength(0)

    await store.switchViewMode('release')

    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Released Rule'])
    expect(useReaderContextStore().sourceMode('sys1')).toBe('release')

    await store.switchViewMode('draft')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Draft Rule'])
    expect(useReaderContextStore().sourceMode('sys1')).toBe('draft')
    expect(contentSource.calls.apiGet).toHaveLength(0)
  })

  it('prefers Released when both sources are cached and no source was saved', async () => {
    contentSource.seedCachedSystem({
      modules: [{ id: 'core', isCore: true, permissions: releaseOnly }],
    })
    seedReleasedCopies('core', 'Released Rule')
    seedDraftCopies('core', 'Draft Rule')

    const store = useContentStore()
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Released Rule'])
  })

  it('uses cached Draft-only content when no Released copy exists', async () => {
    contentSource.seedCachedSystem({ modules: [{ id: 'core', isCore: true }], manifest: false })
    seedDraftCopies('core', 'Draft Rule')

    const store = useContentStore()
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Draft Rule'])
  })

  it('keeps a cached Draft readable when the server no longer grants Draft access', async () => {
    contentSource.seedCachedSystem({
      modules: [{ id: 'core', isCore: true, permissions: releaseOnly }],
    })
    seedReleasedCopies('core', 'Released Rule')
    seedDraftCopies('core', 'Saved Draft')
    useReaderContextStore().remember('sys1', {
      selectedModuleId: null,
      sourceMode: 'draft',
      bookmarks: [],
      hiddenTopics: [],
      terrainChart: { pto: false, dto: false, bookmarks: [] },
    })

    const store = useContentStore()
    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Draft'])
    expect(store.draftAccessUnverified).toBe(true)

    await store.syncOfflineCopy('sys1')

    // A denied Draft permission never triggers a new Draft download.
    expect(contentSource.draftSyncCalls).toEqual([])

    const draftRule = store.rulesByModule['core']![0]!
    const result = await store.updateRule('sys1', 'core', draftRule.id, {
      number: draftRule.number,
      title: draftRule.title,
      content: 'Edited',
      parent_id: draftRule.parent_id,
      sort_order: draftRule.sort_order,
    })

    expect(result.ok).toBe(false)
    expect(contentSource.writes('put')).toEqual([])
    expect(store.rulesByModule['core']?.[0]?.title).toBe('Saved Draft')
  })

  it('reads cached Draft Rules without Draft permission', async () => {
    const store = await seedRevokedDraftWithCachedRules()

    await store.fetchRules('sys1', 'core')

    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Draft Rule'])
    expect(store.hasContentLoadFailures).toBe(false)
    expect(contentSource.calls.apiGet).toHaveLength(0)
  })

  it('never downloads missing Draft Rules without Draft permission', async () => {
    const store = await seedRevokedDraftWithCachedRules()
    contentSource.removeSavedCopy({ source: 'draft', kind: 'rules', moduleId: 'core' })

    await store.fetchRules('sys1', 'core')

    expect(store.rulesByModule['core']).toBeUndefined()
    expect(store.hasContentLoadFailures).toBe(true)
    expect(contentSource.calls.apiGet).toHaveLength(0)
  })

  it('reports missing Draft Index as a load failure without Draft permission or a request', async () => {
    const store = await seedRevokedDraftWithCachedRules()

    await store.fetchIndexEntries('sys1', 'core')

    expect(store.indexEntriesByModule['core']).toBeUndefined()
    expect(store.hasContentLoadFailures).toBe(true)
    expect(contentSource.calls.apiGet).toHaveLength(0)
  })

  it('reports missing Draft game data without Draft permission or a request', async () => {
    const store = await seedRevokedDraftWithCachedRules()

    await store.fetchGameData('sys1', 'core')

    expect(store.gameDataByModule['core']).toBeUndefined()
    expect(store.hasGameDataLoadFailure('core')).toBe(true)
    expect(contentSource.calls.apiGet).toHaveLength(0)
  })

  it('keeps the failure state after a partially unsuccessful Draft refresh', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: { 'content.view_draft': true } }],
    })
    const store = useContentStore()
    seedDraftCopies('core', 'Saved Draft Rule')
    await store.fetchRules('sys1', 'core')
    contentSource.seedDraftSyncOutcome('partial')

    await store.syncOfflineCopy('sys1')

    expect(store.offlineSyncError).toContain('Some Modules could not be updated')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['Saved Draft Rule'])
  })

  it('reports a missing selected source instead of falling through to Released', async () => {
    contentSource.seedCachedSystem({
      modules: [{ id: 'core', isCore: true, permissions: releaseOnly }],
    })
    seedReleasedCopies('core', 'Released Rule')
    useReaderContextStore().remember('sys1', {
      selectedModuleId: null,
      sourceMode: 'draft',
      bookmarks: [],
      hiddenTopics: [],
      terrainChart: { pto: false, dto: false, bookmarks: [] },
    })

    const store = useContentStore()
    store.setLocalReader(true)
    useOnline().online.value = false

    await store.loadDeviceCopy('sys1')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.selectedSourceMissing).toBe(true)
    expect(store.rulesByModule['core']).toBeUndefined()
    expect(contentSource.calls.apiGet).toHaveLength(0)
  })

  it('registers a Draft-only System after a successful Draft refresh', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'core', permissions: { 'content.view_draft': true } }],
    })
    seedDraftCopies('core', 'Draft Rule')
    contentSource.seedDraftSyncOutcome('pinned')

    await useContentStore().syncOfflineCopy('sys1')

    expect(contentSource.draftCopyCalls).toEqual([
      [
        'sys1',
        expect.objectContaining({ id: 'sys1' }),
        [expect.objectContaining({ id: 'core' })],
        ['core'],
      ],
    ])
  })
})
