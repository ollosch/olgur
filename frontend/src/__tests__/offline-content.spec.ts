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
import {
  contentSource,
  makeGameDatum,
  makeIndexEntry,
  makeManifestEntry,
  makeRule,
} from './helpers/fakeContentSource'
import type { ModulePermissions } from '@/types/domain'

const releasedReader: Partial<ModulePermissions> = {
  'content.view_draft': false,
  'content.view_released': true,
}

async function seedReleasedModule(): Promise<void> {
  await contentSource.seedSystem({ modules: [{ id: 'mod1', permissions: releasedReader }] })
}

describe('useContentStore — offline cache reads', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    contentSource.reset()
    await seedReleasedModule()
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  it('reads canonical newline rules from the cache when offline unchanged', async () => {
    useOnline().online.value = false
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      items: [makeRule('r1', { content: 'line1\nline2' })],
    })

    const store = useContentStore()
    await store.fetchRules('sys1', 'mod1')

    expect(contentSource.savedReads('release', 'rules')).toBe(1)
    expect(store.rulesByModule['mod1']?.[0]?.content).toBe('line1\nline2')
    expect(contentSource.releasedReads()).toBe(0)
  })

  it('leaves legacy <br> literal in cached rules read offline', async () => {
    useOnline().online.value = false
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      items: [makeRule('r1', { content: 'line1<br>line2' })],
    })

    const store = useContentStore()
    await store.fetchRules('sys1', 'mod1')

    expect(store.rulesByModule['mod1']?.[0]?.content).toBe('line1<br>line2')
    expect(contentSource.releasedReads()).toBe(0)
  })

  it('re-keys released rules by rule_id and remaps snapshot parent_id when offline', async () => {
    useOnline().online.value = false
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      items: [
        { ...makeRule('snap-parent'), rule_id: 'draft-parent' },
        { ...makeRule('snap-child'), rule_id: 'draft-child', parent_id: 'snap-parent' },
      ],
    })

    const store = useContentStore()
    await store.fetchRules('sys1', 'mod1')

    const rules = store.rulesByModule['mod1']!
    expect(rules.map((r) => r.id)).toEqual(['draft-parent', 'draft-child'])
    expect(rules[1]?.parent_id).toBe('draft-parent')
  })

  it('reads index entries from the cache when offline', async () => {
    useOnline().online.value = false
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'index',
      items: [makeIndexEntry('e1')],
    })

    const store = useContentStore()
    await store.fetchIndexEntries('sys1', 'mod1')

    expect(contentSource.savedReads('release', 'index')).toBe(1)
    expect(store.indexEntriesByModule['mod1']).toHaveLength(1)
  })

  it('re-keys released index entries by index_entry_id when offline', async () => {
    useOnline().online.value = false
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'index',
      items: [
        { ...makeIndexEntry('snap-parent'), index_entry_id: 'draft-parent' },
        {
          ...makeIndexEntry('snap-child'),
          index_entry_id: 'draft-child',
          parent_id: 'snap-parent',
        },
      ],
    })

    const store = useContentStore()
    await store.fetchIndexEntries('sys1', 'mod1')

    const entries = store.indexEntriesByModule['mod1']!
    expect(entries.map((e) => e.id)).toEqual(['draft-parent', 'draft-child'])
    expect(entries[1]?.parent_id).toBe('draft-parent')
  })

  it('reads game data from the cache when offline', async () => {
    useOnline().online.value = false
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'game-data',
      items: [makeGameDatum('gd1')],
    })

    const store = useContentStore()
    await store.fetchGameData('sys1', 'mod1')

    expect(contentSource.savedReads('release', 'game-data')).toBe(1)
    expect(store.gameDataByModule['mod1']).toHaveLength(1)
  })

  it('re-keys released game data by game_datum_id when offline', async () => {
    useOnline().online.value = false
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'game-data',
      items: [{ ...makeGameDatum('snap-gd'), game_datum_id: 'draft-gd' }],
    })

    const store = useContentStore()
    await store.fetchGameData('sys1', 'mod1')

    expect(store.gameDataByModule['mod1']?.[0]?.id).toBe('draft-gd')
  })

  it('rebuilds the manifest from the cached system and manifests when offline', async () => {
    useOnline().online.value = false
    contentSource.seedCachedSystem()

    const store = useContentStore()
    await store.fetchManifest('sys1')

    expect(contentSource.savedReads('release', 'rules')).toBe(0)
    expect(store.manifestByModule['mod1']).toEqual(makeManifestEntry('mod1'))
    expect(contentSource.getReads('/systems/sys1')).toBe(0)
  })

  it('reads cached Released content per Module version offline without network', async () => {
    useOnline().online.value = false
    const moduleSpecs = [
      { id: 'core', isCore: true, sortOrder: 0, permissions: releasedReader },
      { id: 'exp', isCore: false, sortOrder: 1, permissions: releasedReader },
    ]
    await contentSource.seedSystem({ modules: moduleSpecs })
    contentSource.seedCachedSystem({ modules: moduleSpecs, manifest: false })
    contentSource.seedCachedManifest([
      { moduleId: 'core', versionId: 'v2' },
      { moduleId: 'exp', versionId: 'v1' },
    ])
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v2',
      items: [makeRule('core-new', { module_id: 'core', title: 'New Core Rule' })],
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'exp',
      versionId: 'v1',
      items: [makeRule('exp-old', { module_id: 'exp', title: 'Unchanged Exp Rule' })],
    })

    const store = useContentStore()
    await store.fetchManifest('sys1')
    await store.fetchRules('sys1', 'core')
    await store.fetchRules('sys1', 'exp')

    expect(store.manifestByModule['core']?.version_id).toBe('v2')
    expect(store.manifestByModule['exp']?.version_id).toBe('v1')
    expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['New Core Rule'])
    expect(store.rulesByModule['exp']?.map((rule) => rule.title)).toEqual(['Unchanged Exp Rule'])
    expect(contentSource.releasedReads('rules', 'core')).toBe(0)
    expect(contentSource.releasedReads('rules', 'exp')).toBe(0)
  })

  it('skips the cache when online', async () => {
    useOnline().online.value = true

    const store = useContentStore()
    await store.fetchRules('sys1', 'mod1')

    expect(contentSource.savedReads('release', 'rules')).toBe(0)
    expect(contentSource.releasedReads()).toBe(0)
  })
})
