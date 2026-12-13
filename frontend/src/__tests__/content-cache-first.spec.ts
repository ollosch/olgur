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
import { useSystemStore } from '@/stores/system'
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

interface KindHarness {
  label: string
  kind: KindName
  manifestUrl: string
  makeItem: (id: string) => Rule | IndexEntry | GameDatum
  load: (store: ContentStore) => Promise<void>
  ids: (store: ContentStore) => string[] | undefined
}

const kinds: KindHarness[] = [
  {
    label: 'Rules',
    kind: 'rules',
    manifestUrl: 'https://cdn.example.com/mod1/rules.json',
    makeItem: makeRule,
    load: (store) => store.fetchRules('sys1', 'mod1'),
    ids: (store) => store.rulesByModule['mod1']?.map((rule) => rule.id),
  },
  {
    label: 'Index entries',
    kind: 'index',
    manifestUrl: 'https://cdn.example.com/mod1/index.json',
    makeItem: makeIndexEntry,
    load: (store) => store.fetchIndexEntries('sys1', 'mod1'),
    ids: (store) => store.indexEntriesByModule['mod1']?.map((entry) => entry.id),
  },
  {
    label: 'Game data',
    kind: 'game-data',
    manifestUrl: 'https://cdn.example.com/mod1/game-data.json',
    makeItem: makeGameDatum,
    load: (store) => store.fetchGameData('sys1', 'mod1'),
    ids: (store) => store.gameDataByModule['mod1']?.map((datum) => datum.id),
  },
]

async function seedReleasedModule(): Promise<void> {
  await contentSource.seedSystem({
    modules: [{ id: 'mod1', permissions: { 'content.view_released': true } }],
  })
}

async function seedManifest(store: ContentStore, versionId = 'v1'): Promise<void> {
  contentSource.seedManifest({ moduleId: 'mod1', versionId })
  await store.fetchManifest('sys1')
}

// ─────────────────────────────────────────────────────────────────────────────

describe.each(kinds)('released cache-first reads — $label', (harness) => {
  beforeEach(async () => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    await seedReleasedModule()
  })

  it('serves from cache when the cached version_id matches the manifest', async () => {
    const contentStore = useContentStore()
    await seedManifest(contentStore)
    contentSource.seedSavedCopy({
      source: 'release',
      kind: harness.kind,
      versionId: 'v1',
      items: [harness.makeItem('from-cache')],
    })

    await harness.load(contentStore)

    expect(contentSource.savedReads('release', harness.kind)).toBe(1)
    expect(contentSource.releasedReads(harness.kind)).toBe(0)
    expect(harness.ids(contentStore)).toEqual(['from-cache'])
  })

  it('falls through to network when the cached version_id differs', async () => {
    const contentStore = useContentStore()
    await seedManifest(contentStore, 'v2')
    contentSource.seedSavedCopy({
      source: 'release',
      kind: harness.kind,
      versionId: 'v1',
      items: [harness.makeItem('stale')],
    })
    contentSource.seedReleasedKind({
      kind: harness.kind,
      items: [harness.makeItem('fresh')],
    })

    await harness.load(contentStore)

    expect(contentSource.releasedReads(harness.kind)).toBe(1)
    expect(contentSource.calls.request[0]?.url).toBe(harness.manifestUrl)
    expect(harness.ids(contentStore)).toEqual(['fresh'])
  })

  it('fetches from network when nothing is cached', async () => {
    const contentStore = useContentStore()
    await seedManifest(contentStore)
    contentSource.seedReleasedKind({
      kind: harness.kind,
      items: [harness.makeItem('from-network')],
    })

    await harness.load(contentStore)

    expect(contentSource.savedReads('release', harness.kind)).toBe(1)
    expect(contentSource.releasedReads(harness.kind)).toBe(1)
    expect(harness.ids(contentStore)).toEqual(['from-network'])
  })
})

describe('released cache-first reads — snapshot remapping', () => {
  beforeEach(async () => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    await seedReleasedModule()
  })

  it('re-keys cached rules by rule_id and remaps snapshot parent_id', async () => {
    const contentStore = useContentStore()
    await seedManifest(contentStore)
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      versionId: 'v1',
      items: [
        { ...makeRule('snap-parent'), rule_id: 'draft-parent' },
        { ...makeRule('snap-child'), rule_id: 'draft-child', parent_id: 'snap-parent' },
      ],
    })

    await contentStore.fetchRules('sys1', 'mod1')

    const rules = contentStore.rulesByModule['mod1']!
    expect(rules.map((rule) => rule.id)).toEqual(['draft-parent', 'draft-child'])
    expect(rules[1]?.parent_id).toBe('draft-parent')
  })
})

describe('released cache-first reads — device-only Modules', () => {
  beforeEach(async () => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    await contentSource.seedSystem({
      modules: [
        {
          id: 'mod1',
          deviceOnly: true,
          permissions: { 'content.view_released': true },
        },
      ],
    })
    useSystemStore().deviceOnlyModuleIds = new Set(['mod1'])
  })

  async function seedDeviceManifest(store: ContentStore, versionId = 'v1'): Promise<void> {
    contentSource.seedCachedManifest({ moduleId: 'mod1', versionId })
    await store.fetchManifest('sys1')
  }

  it('never fetches Rules from the network when the cached kind is absent', async () => {
    const contentStore = useContentStore()
    await seedDeviceManifest(contentStore)

    await contentStore.fetchRules('sys1', 'mod1')

    expect(contentSource.savedReads('release', 'rules')).toBe(1)
    expect(contentSource.releasedReads('rules')).toBe(0)
    expect(contentSource.draftReads('rules')).toBe(0)
    expect(contentStore.rulesByModule['mod1']).toBeUndefined()
    expect(contentStore.hasContentLoadFailures).toBe(true)
  })

  it('reports a mismatched cached kind instead of fetching from the network', async () => {
    const contentStore = useContentStore()
    await seedDeviceManifest(contentStore, 'v2')
    for (const kind of kinds) {
      contentSource.seedSavedCopy({
        source: 'release',
        kind: kind.kind,
        versionId: 'v1',
        items: [kind.makeItem(`stale-${kind.kind}`)],
      })
    }

    await contentStore.fetchRules('sys1', 'mod1')
    await contentStore.fetchIndexEntries('sys1', 'mod1')
    await contentStore.fetchGameData('sys1', 'mod1')

    expect(contentSource.releasedReads()).toBe(0)
    expect(contentSource.draftReads()).toBe(0)
    expect(contentStore.rulesByModule['mod1']).toBeUndefined()
    expect(contentStore.indexEntriesByModule['mod1']).toBeUndefined()
    expect(contentStore.gameDataByModule['mod1']).toBeUndefined()
    expect(contentStore.hasContentLoadFailures).toBe(true)
    expect(contentStore.hasGameDataLoadFailure('mod1')).toBe(true)
  })

  it('renders cached Rules without waiting on a network request', async () => {
    const contentStore = useContentStore()
    await seedDeviceManifest(contentStore)
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      versionId: 'v1',
      items: [makeRule('r1')],
    })

    await contentStore.fetchRules('sys1', 'mod1')

    expect(contentStore.rulesByModule['mod1']?.map((rule) => rule.id)).toEqual(['r1'])
    expect(contentStore.hasContentLoadFailures).toBe(false)
    expect(contentSource.releasedReads()).toBe(0)
    expect(contentSource.draftReads()).toBe(0)
  })
})
