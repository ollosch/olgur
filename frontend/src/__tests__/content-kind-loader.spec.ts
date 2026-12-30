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
import { useSystemStore } from '@/stores/system'
import { useOnline } from '@/composables/useOnline'
import {
  contentSource,
  makeGameDatum,
  makeIndexEntry,
  makeRule,
} from './helpers/fakeContentSource'
import type { GameDatum, IndexEntry, Rule } from '@/types/domain'

// ─── Kind harnesses ──────────────────────────────────────────────────────────

type ContentStore = ReturnType<typeof useContentStore>
type KindName = 'rules' | 'index' | 'game-data'
type Source = 'draft' | 'release'

interface KindHarness {
  label: string
  kind: KindName
  draftPath: string
  manifestUrl: string
  makeItem: (id: string) => Rule | IndexEntry | GameDatum
  load: (store: ContentStore) => Promise<void>
  ids: (store: ContentStore) => string[] | undefined
  failed: (store: ContentStore) => boolean
}

const kinds: KindHarness[] = [
  {
    label: 'Rules',
    kind: 'rules',
    draftPath: '/systems/sys1/modules/mod1/rules',
    manifestUrl: 'https://cdn.example.com/mod1/rules.json',
    makeItem: makeRule,
    load: (store) => store.fetchRules('sys1', 'mod1'),
    ids: (store) => store.rulesByModule['mod1']?.map((rule) => rule.id),
    failed: (store) => store.hasContentLoadFailures,
  },
  {
    label: 'Index entries',
    kind: 'index',
    draftPath: '/systems/sys1/modules/mod1/index-entries',
    manifestUrl: 'https://cdn.example.com/mod1/index.json',
    makeItem: makeIndexEntry,
    load: (store) => store.fetchIndexEntries('sys1', 'mod1'),
    ids: (store) => store.indexEntriesByModule['mod1']?.map((entry) => entry.id),
    failed: (store) => store.hasContentLoadFailures,
  },
  {
    label: 'Game data',
    kind: 'game-data',
    draftPath: '/systems/sys1/modules/mod1/game-data',
    manifestUrl: 'https://cdn.example.com/mod1/game-data.json',
    makeItem: makeGameDatum,
    load: (store) => store.fetchGameData('sys1', 'mod1'),
    ids: (store) => store.gameDataByModule['mod1']?.map((datum) => datum.id),
    failed: (store) => store.hasGameDataLoadFailure('mod1'),
  },
]

/** Install the server manifest through the public fetch path. */
async function installManifest(store: ContentStore): Promise<void> {
  contentSource.seedManifest({ moduleId: 'mod1' })
  await store.fetchManifest('sys1')
}

/** Install a device-copy manifest for a device-only Module. */
async function installDeviceManifest(store: ContentStore): Promise<void> {
  contentSource.seedCachedManifest({ moduleId: 'mod1' })
  await store.fetchManifest('sys1')
}

async function seedModule(permissions: Record<string, boolean>): Promise<void> {
  await contentSource.seedSystem({ modules: [{ permissions }] })
}

function seedEveryKind(source: Source, versionId: string | null, suffix: string): void {
  for (const kind of kinds) {
    contentSource.seedSavedCopy({
      source,
      kind: kind.kind,
      versionId,
      items: [kind.makeItem(`${kind.kind}-${suffix}`)],
    })
  }
}

// ─────────────────────────────────────────────────────────────────────────────

describe.each(kinds)('content-kind loader — $label', (harness) => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
    useSystemStore().deviceOnlyModuleIds = new Set()
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  // ── cached Draft wins ────────────────────────────────────────────────────────

  it('serves the cached Draft copy without a network request', async () => {
    await seedModule({ 'content.view_draft': true, 'content.view_released': true })
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: harness.kind,
      items: [harness.makeItem('cached-draft')],
    })
    const store = useContentStore()

    await harness.load(store)

    expect(harness.ids(store)).toEqual(['cached-draft'])
    expect(contentSource.savedReads('draft', harness.kind)).toBe(1)
    expect(harness.failed(store)).toBe(false)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
  })

  it('reads a cached Draft copy without the current Draft permission', async () => {
    await seedModule({ 'content.view_released': true })
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: harness.kind,
      items: [harness.makeItem('saved-draft')],
    })
    const store = useContentStore()
    store.cachedDraftModuleIds = new Set(['mod1'])

    await harness.load(store)

    expect(store.effectiveViewMode).toBe('draft')
    expect(harness.ids(store)).toEqual(['saved-draft'])
    expect(harness.failed(store)).toBe(false)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
  })

  // ── permitted Draft fetch ────────────────────────────────────────────────────

  it('fetches Draft from its endpoint when permitted and nothing is cached', async () => {
    await seedModule({ 'content.view_draft': true })
    contentSource.seedDraftKind({
      kind: harness.kind,
      items: [harness.makeItem('draft')],
    })
    const store = useContentStore()

    await harness.load(store)

    expect(contentSource.draftReads(harness.kind)).toBe(1)
    expect(contentSource.calls.apiGet[0]?.url).toBe(harness.draftPath)
    expect(harness.ids(store)).toEqual(['draft'])
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
  })

  // ── revoked permission fails without falling through ────────────────────────

  it('reports a missing Draft copy when Draft permission is revoked, never reading Released', async () => {
    await seedModule({ 'content.view_released': true })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: harness.kind,
      versionId: 'v1',
      items: [harness.makeItem('released')],
    })
    const store = useContentStore()
    store.cachedDraftModuleIds = new Set(['mod1'])
    await installManifest(store)

    await harness.load(store)

    expect(store.effectiveViewMode).toBe('draft')
    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
    expect(contentSource.savedReads('release', harness.kind)).toBe(0)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
  })

  it('reports a failed permitted Draft fetch instead of reading Released', async () => {
    await seedModule({ 'content.view_draft': true, 'content.view_released': true })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: harness.kind,
      versionId: 'v1',
      items: [harness.makeItem('released')],
    })
    contentSource.failDraft('mod1', harness.kind)
    const store = useContentStore()
    await installManifest(store)

    await harness.load(store)

    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(contentSource.draftReads(harness.kind)).toBe(1)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
  })

  // ── read-only Released copy ─────────────────────────────────────────────────

  it('reads a cached Released copy for a signed-out reader without a network request', async () => {
    await seedModule({ 'content.view_released': true })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: harness.kind,
      versionId: 'v1',
      items: [harness.makeItem('cached-released')],
    })
    const store = useContentStore()
    store.setLocalReader(true)

    await harness.load(store)

    expect(store.effectiveViewMode).toBe('release')
    expect(harness.ids(store)).toEqual(['cached-released'])
    expect(harness.failed(store)).toBe(false)
    expect(contentSource.savedReads('release', harness.kind)).toBe(1)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
  })

  it('reads a cached Released copy for an offline reader without a network request', async () => {
    await seedModule({ 'content.view_released': true })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: harness.kind,
      versionId: 'v1',
      items: [harness.makeItem('cached-released')],
    })
    const store = useContentStore()
    useOnline().online.value = false

    await harness.load(store)

    expect(store.effectiveViewMode).toBe('release')
    expect(harness.ids(store)).toEqual(['cached-released'])
    expect(harness.failed(store)).toBe(false)
    expect(contentSource.savedReads('release', harness.kind)).toBe(1)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
  })

  it('reports a missing Released copy for a read-only reader instead of fetching', async () => {
    await seedModule({ 'content.view_released': true })
    const store = useContentStore()
    store.setLocalReader(true)

    await harness.load(store)

    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(contentSource.savedReads('release', harness.kind)).toBe(1)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
  })

  // ── device-only Modules ─────────────────────────────────────────────────────

  it('reads a version-matched cached Released copy for a device-only Module', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'mod1', deviceOnly: true, permissions: { 'content.view_released': true } }],
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: harness.kind,
      versionId: 'v1',
      items: [harness.makeItem('device-released')],
    })
    const store = useContentStore()
    await installDeviceManifest(store)

    await harness.load(store)

    expect(harness.ids(store)).toEqual(['device-released'])
    expect(harness.failed(store)).toBe(false)
    expect(contentSource.savedReads('release', harness.kind)).toBe(1)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
  })

  it('reports a version-mismatched Released copy for a device-only Module', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'mod1', deviceOnly: true, permissions: { 'content.view_released': true } }],
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: harness.kind,
      versionId: 'v0',
      items: [harness.makeItem('stale-released')],
    })
    const store = useContentStore()
    await installDeviceManifest(store)

    await harness.load(store)

    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(contentSource.savedReads('release', harness.kind)).toBe(1)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
  })

  it('reports a missing Released copy for a device-only Module without fetching', async () => {
    await contentSource.seedSystem({
      modules: [{ id: 'mod1', deviceOnly: true, permissions: { 'content.view_released': true } }],
    })
    const store = useContentStore()
    await installDeviceManifest(store)

    await harness.load(store)

    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(contentSource.savedReads('release', harness.kind)).toBe(1)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
  })

  // ── permitted Released fetch ────────────────────────────────────────────────

  it('fetches Released from the manifest URL when permitted and nothing is cached', async () => {
    await seedModule({ 'content.view_released': true })
    contentSource.seedReleasedKind({
      kind: harness.kind,
      items: [harness.makeItem('released-network')],
    })
    const store = useContentStore()
    await installManifest(store)

    await harness.load(store)

    expect(contentSource.releasedReads(harness.kind)).toBe(1)
    expect(contentSource.calls.request[0]?.url).toBe(harness.manifestUrl)
    expect(harness.ids(store)).toEqual(['released-network'])
    expect(contentSource.draftReads(harness.kind)).toBe(0)
  })

  it('serves a version-matched Released cache instead of the manifest URL', async () => {
    await seedModule({ 'content.view_released': true })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: harness.kind,
      versionId: 'v1',
      items: [harness.makeItem('released-cached')],
    })
    const store = useContentStore()
    await installManifest(store)

    await harness.load(store)

    expect(harness.ids(store)).toEqual(['released-cached'])
    expect(contentSource.savedReads('release', harness.kind)).toBe(1)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
  })

  it('fetches Released from the manifest URL when the cached copy is from another version', async () => {
    await seedModule({ 'content.view_released': true })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: harness.kind,
      versionId: 'v0',
      items: [harness.makeItem('stale-released')],
    })
    contentSource.seedReleasedKind({
      kind: harness.kind,
      items: [harness.makeItem('fresh-released')],
    })
    const store = useContentStore()
    await installManifest(store)

    await harness.load(store)

    expect(harness.ids(store)).toEqual(['fresh-released'])
    expect(contentSource.savedReads('release', harness.kind)).toBe(1)
    expect(contentSource.releasedReads(harness.kind)).toBe(1)
    expect(contentSource.calls.request[0]?.url).toBe(harness.manifestUrl)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
  })

  it('reports a failed Released fetch as a load failure for its own kind', async () => {
    await seedModule({ 'content.view_released': true })
    contentSource.failReleased('mod1', harness.kind)
    const store = useContentStore()
    await installManifest(store)

    await harness.load(store)

    expect(harness.ids(store)).toBeUndefined()
    expect(harness.failed(store)).toBe(true)
    expect(contentSource.releasedReads(harness.kind)).toBe(1)
    expect(contentSource.draftReads(harness.kind)).toBe(0)
  })

  // ── no cross-source fallthrough ─────────────────────────────────────────────

  it('never serves the cached Draft copy while Released is selected', async () => {
    await seedModule({ 'content.view_draft': true, 'content.view_released': true })
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: harness.kind,
      items: [harness.makeItem('draft')],
    })
    contentSource.seedReleasedKind({
      kind: harness.kind,
      items: [harness.makeItem('released')],
    })
    const store = useContentStore()
    store.cachedDraftModuleIds = new Set(['mod1'])
    await installManifest(store)
    useReaderContextStore().setSourceMode('sys1', 'release')
    store.initializeSourceMode()

    await harness.load(store)

    expect(harness.ids(store)).toEqual(['released'])
    expect(contentSource.draftReads(harness.kind)).toBe(0)
    expect(contentSource.savedReads('draft', harness.kind)).toBe(0)
    expect(contentSource.releasedReads(harness.kind)).toBe(1)
  })
})

describe('content-kind loader — shared source switching', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  it('loads each switched source through the same cached-first precedence', async () => {
    await seedModule({ 'content.view_draft': true, 'content.view_released': true })
    seedEveryKind('draft', null, 'draft')
    seedEveryKind('release', 'v1', 'released')
    const store = useContentStore()
    contentSource.seedManifest({ moduleId: 'mod1' })
    await store.fetchManifest('sys1')

    await store.switchViewMode('release')

    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesByModule['mod1']?.map((rule) => rule.id)).toEqual(['rules-released'])
    expect(store.indexEntriesByModule['mod1']?.map((entry) => entry.id)).toEqual(['index-released'])
    expect(store.gameDataByModule['mod1']?.map((datum) => datum.id)).toEqual(['game-data-released'])

    await store.switchViewMode('draft')

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesByModule['mod1']?.map((rule) => rule.id)).toEqual(['rules-draft'])
    expect(contentSource.draftReads()).toBe(0)
    expect(contentSource.releasedReads()).toBe(0)
  })
})
