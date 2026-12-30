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

import { contentKindAdapters, useContentStore } from '@/stores/content'
import { useReaderContextStore } from '@/stores/readerContext'
import { useSystemStore } from '@/stores/system'
import { useOnline } from '@/composables/useOnline'
import {
  contentSource,
  makeGameDatum,
  makeIndexEntry,
  makeManifestEntry,
  makeRule,
} from './helpers/fakeContentSource'
import type { ContentMode, ModulePermissions, SystemConfig } from '@/types/domain'

// ─── Context seeders ─────────────────────────────────────────────────────────

type ModuleSeed =
  | Partial<ModulePermissions>
  | { permissions: Partial<ModulePermissions>; isCore?: boolean; deviceOnly?: boolean }

/**
 * Seed the current system with modules whose permission maps drive content
 * source selection. A Module can also be marked inactive or device-only.
 */
async function seedModules(
  modules: Record<string, ModuleSeed>,
  config?: Partial<SystemConfig>,
): Promise<void> {
  const specs = Object.entries(modules).map(([id, seed]) => {
    if ('permissions' in seed) {
      return { id, permissions: seed.permissions, isCore: seed.isCore, deviceOnly: seed.deviceOnly }
    }
    return { id, permissions: seed }
  })
  await contentSource.seedSystem({ modules: specs, config })
}

/** Choose the displayed content source through the saved device choice. */
function selectSource(store: ReturnType<typeof useContentStore>, mode: ContentMode): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  store.initializeSourceMode()
}

/** Install the server manifest through the public fetch path. */
async function installManifest(
  store: ReturnType<typeof useContentStore>,
  entries: Parameters<typeof contentSource.seedManifest>[0],
): Promise<void> {
  contentSource.seedManifest(entries)
  await store.fetchManifest('sys1')
}

// ─────────────────────────────────────────────────────────────────────────────

describe('useContentStore — manifest & content routing', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  // ── fetchManifest ───────────────────────────────────────────────────────────

  describe('fetchManifest', () => {
    it('calls the manifest endpoint and stores entries keyed by module_id', async () => {
      await seedModules({ mod1: {} })
      const contentStore = useContentStore()

      await installManifest(contentStore, { moduleId: 'mod1' })

      expect(contentSource.manifestReads()).toBe(1)
      expect(contentStore.manifestByModule['mod1']).toEqual(makeManifestEntry('mod1'))
    })

    it('stores multiple manifest entries indexed by their module_id', async () => {
      await seedModules({ mod1: {}, mod2: {} })
      const contentStore = useContentStore()

      await installManifest(contentStore, [{ moduleId: 'mod1' }, { moduleId: 'mod2' }])

      expect(contentStore.manifestByModule['mod1']).toEqual(makeManifestEntry('mod1'))
      expect(contentStore.manifestByModule['mod2']).toEqual(makeManifestEntry('mod2'))
    })

    it('leaves manifestByModule unchanged when the API request fails', async () => {
      await seedModules({ mod1: {} })
      const contentStore = useContentStore()
      contentSource.failManifest()

      await contentStore.fetchManifest('sys1')

      expect(contentStore.manifestByModule).toEqual({})
      expect(contentStore.hasContentLoadFailures).toBe(true)
    })
  })

  // ── per-module content source ───────────────────────────────────────────────

  describe('global content source', () => {
    it('loads only draft-readable modules in Draft, never falling back to Released content', async () => {
      await seedModules(
        {
          mod1: { 'content.view_draft': true, 'content.view_released': true },
          mod2: { permissions: { 'content.view_released': true }, isCore: false },
        },
        { global_rule_numbers: false },
      )
      const systemStore = useSystemStore()
      const contentStore = useContentStore()
      await installManifest(contentStore, [{ moduleId: 'mod1' }, { moduleId: 'mod2' }])
      contentSource.seedDraftContent({ moduleId: 'mod1', rules: [makeRule('draft-1')] })
      contentSource.seedReleasedKind({ moduleId: 'mod2', kind: 'rules', items: [makeRule('release-2', { module_id: 'mod2' })] })

      await contentStore.fetchMissingModules('sys1', systemStore.modules)

      expect(contentStore.readableModules.map((m) => m.id)).toEqual(['mod1'])
      expect(contentStore.rulesByModule['mod2']).toBeUndefined()
      expect(contentSource.releasedReads('rules', 'mod2')).toBe(0)

      await contentStore.fetchRules('sys1', 'mod2')
      expect(contentStore.rulesByModule['mod2']).toBeUndefined()
      expect(contentSource.releasedReads('rules', 'mod2')).toBe(0)
      expect(contentSource.draftReads('rules', 'mod2')).toBe(0)
    })

    it('retries a missing Index or game-data kind even when rules are already loaded', async () => {
      await seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      const systemStore = useSystemStore()
      const contentStore = useContentStore()
      await installManifest(contentStore, { moduleId: 'mod1' })
      contentSource.seedDraftContent({
        rules: [makeRule('r1')],
        gameData: [makeGameDatum('gd1')],
      })
      contentSource.failDraft('mod1', 'index')

      await contentStore.fetchMissingModules('sys1', systemStore.modules)

      expect(contentStore.rulesByModule['mod1']).toHaveLength(1)
      expect(contentStore.gameDataByModule['mod1']).toHaveLength(1)
      expect(contentStore.indexEntriesByModule['mod1']).toBeUndefined()
      expect(contentStore.hasContentLoadFailures).toBe(true)

      contentSource.seedDraftKind({ kind: 'index', items: [makeIndexEntry('e1')] })

      await contentStore.fetchMissingModules('sys1', systemStore.modules)

      expect(contentStore.indexEntriesByModule['mod1']).toHaveLength(1)
      expect(contentStore.hasContentLoadFailures).toBe(false)
    })

    it('retries failed Index and game-data loads when switching source modes', async () => {
      await seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      const systemStore = useSystemStore()
      const contentStore = useContentStore()
      await installManifest(contentStore, { moduleId: 'mod1' })
      contentSource.seedDraftContent({ rules: [makeRule('draft-1')] })
      contentSource.failDraft('mod1', 'index')
      contentSource.failDraft('mod1', 'game-data')
      contentSource.seedReleasedContent({
        moduleId: 'mod1',
        rules: [makeRule('release-1')],
        index: [makeIndexEntry('release-e')],
        gameData: [makeGameDatum('release-gd')],
      })

      await contentStore.fetchMissingModules('sys1', systemStore.modules)
      expect(contentStore.hasContentLoadFailures).toBe(true)

      await contentStore.switchViewMode('release')

      expect(contentStore.indexEntriesByModule['mod1']?.map((e) => e.id)).toEqual(['release-e'])
      expect(contentStore.gameDataByModule['mod1']?.map((d) => d.id)).toEqual(['release-gd'])
      expect(contentStore.hasContentLoadFailures).toBe(false)
    })

    it('hydrates all released-readable modules, including an inactive local-number module, after switching', async () => {
      await seedModules(
        {
          mod1: { 'content.view_draft': true, 'content.view_released': true },
          mod2: { permissions: { 'content.view_released': true }, isCore: false },
        },
        { global_rule_numbers: false },
      )
      const systemStore = useSystemStore()
      const contentStore = useContentStore()
      await installManifest(contentStore, [{ moduleId: 'mod1' }, { moduleId: 'mod2' }])
      contentSource.seedDraftContent({ moduleId: 'mod1', rules: [makeRule('draft-1')] })
      contentSource.seedReleasedKind({ moduleId: 'mod1', kind: 'rules', items: [makeRule('release-1')] })
      contentSource.seedReleasedKind({
        moduleId: 'mod2',
        kind: 'rules',
        items: [makeRule('release-2', { module_id: 'mod2' })],
      })

      await contentStore.fetchMissingModules('sys1', systemStore.modules)
      await contentStore.switchViewMode('release')

      expect(contentStore.readableModules.map((m) => m.id)).toEqual(['mod1', 'mod2'])
      expect(contentStore.rulesByModule['mod2']?.map((r) => r.id)).toEqual(['release-2'])
      expect(contentSource.releasedReads('rules', 'mod2')).toBe(1)

      await contentStore.switchViewMode('draft')

      expect(contentStore.readableModules.map((m) => m.id)).toEqual(['mod1'])
      expect(contentStore.rulesByModule['mod2']).toBeUndefined()
    })
  })

  describe('draft session across connectivity', () => {
    async function seedOneDraftModule(): Promise<ReturnType<typeof useContentStore>> {
      await seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      return useContentStore()
    }

    it('keeps an existing Draft session active through a disconnect', async () => {
      useOnline().online.value = true
      const store = await seedOneDraftModule()

      expect(store.draftSessionActive).toBe(true)
      expect(store.effectiveViewMode).toBe('draft')

      useOnline().online.value = false

      expect(store.draftSessionActive).toBe(true)
      expect(store.effectiveViewMode).toBe('draft')
    })

    it('never injects Released cache into a preserved Draft session', async () => {
      useOnline().online.value = true
      const store = await seedOneDraftModule()
      await installManifest(store, { moduleId: 'mod1' })
      contentSource.seedSavedCopy({ source: 'draft', kind: 'rules', items: [makeRule('draft-rule')] })
      await store.fetchRules('sys1', 'mod1')
      contentSource.seedSavedCopy({
        source: 'release',
        kind: 'index',
        versionId: 'v1',
        items: [makeIndexEntry('release-entry')],
      })

      useOnline().online.value = false
      await store.fetchIndexEntries('sys1', 'mod1')

      expect(store.effectiveViewMode).toBe('draft')
      expect(store.rulesByModule['mod1']?.map((r) => r.id)).toEqual(['draft-rule'])
      expect(store.indexEntriesByModule['mod1']).toBeUndefined()
      expect(store.hasContentLoadFailures).toBe(true)
      expect(contentSource.savedReads('draft', 'index')).toBe(1)
      expect(contentSource.savedReads('release', 'index')).toBe(0)
    })

    it('uses Released on a cold offline entry with no Draft session', async () => {
      useOnline().online.value = false
      const store = await seedOneDraftModule()

      expect(store.draftSessionActive).toBe(false)
      expect(store.effectiveViewMode).toBe('release')
    })
  })

  describe('released snapshot normalization', () => {
    it('re-keys released snapshots onto stable draft ids and remaps snapshot parents', () => {
      const rules = contentKindAdapters.rules.normalize([
        { ...makeRule('snap-parent'), rule_id: 'draft-parent' },
        { ...makeRule('snap-child'), rule_id: 'draft-child', parent_id: 'snap-parent' },
      ])
      expect(rules.map((rule) => [rule.id, rule.parent_id])).toEqual([
        ['draft-parent', null],
        ['draft-child', 'draft-parent'],
      ])

      const entries = contentKindAdapters.index.normalize([
        { ...makeIndexEntry('snap-parent'), index_entry_id: 'draft-parent' },
        {
          ...makeIndexEntry('snap-child'),
          index_entry_id: 'draft-child',
          parent_id: 'snap-parent',
        },
      ])
      expect(entries.map((entry) => [entry.id, entry.parent_id])).toEqual([
        ['draft-parent', null],
        ['draft-child', 'draft-parent'],
      ])

      const gameData = contentKindAdapters.gameData.normalize([
        { ...makeGameDatum('snap-gd'), game_datum_id: 'draft-gd' },
      ])
      expect(gameData.map((datum) => datum.id)).toEqual(['draft-gd'])
    })
  })

  // ── per-kind fetch routing ──────────────────────────────────────────────────

  describe('content kind routing', () => {
    it('view_released module without a manifest entry skips loading every kind', async () => {
      await seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()

      await contentStore.fetchRules('sys1', 'mod1')
      await contentStore.fetchIndexEntries('sys1', 'mod1')
      await contentStore.fetchGameData('sys1', 'mod1')

      expect(contentSource.releasedReads()).toBe(0)
      expect(contentSource.draftReads()).toBe(0)
      expect(contentStore.rulesByModule['mod1']).toBeUndefined()
      expect(contentStore.indexEntriesByModule['mod1']).toBeUndefined()
      expect(contentStore.gameDataByModule['mod1']).toBeUndefined()
    })

    it('a module with no view permission is unavailable and never fetched', async () => {
      await seedModules({ mod1: {} })
      const contentStore = useContentStore()

      await contentStore.fetchRules('sys1', 'mod1')
      await contentStore.fetchIndexEntries('sys1', 'mod1')
      await contentStore.fetchGameData('sys1', 'mod1')

      expect(contentSource.releasedReads()).toBe(0)
      expect(contentSource.draftReads()).toBe(0)
      expect(contentStore.rulesByModule['mod1']).toBeUndefined()
      expect(contentStore.indexEntriesByModule['mod1']).toBeUndefined()
      expect(contentStore.gameDataByModule['mod1']).toBeUndefined()
    })
  })

  // ── view mode ────────────────────────────────────────────────────────────────

  describe('view mode', () => {
    it('release view routes a draft-capable module to the manifest URL', async () => {
      await seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      const contentStore = useContentStore()
      await installManifest(contentStore, { moduleId: 'mod1' })
      contentSource.seedDraftContent({ rules: [makeRule('r1')] })
      contentSource.seedReleasedKind({ kind: 'rules', items: [makeRule('r2')] })

      selectSource(contentStore, 'release')
      await contentStore.fetchRules('sys1', 'mod1')

      expect(contentSource.releasedReads('rules')).toBe(1)
      expect(contentSource.draftReads('rules')).toBe(0)
      expect(contentStore.rulesByModule['mod1']).toHaveLength(1)
    })

    it('draft view keeps a draft-capable module on the draft endpoint', async () => {
      await seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      const contentStore = useContentStore()
      await installManifest(contentStore, { moduleId: 'mod1' })
      contentSource.seedDraftContent({ rules: [makeRule('r1')] })

      await contentStore.fetchRules('sys1', 'mod1')

      expect(contentSource.draftReads('rules')).toBe(1)
      expect(contentSource.releasedReads('rules')).toBe(0)
    })

    it('a player without draft access reads released content in every view mode', async () => {
      await seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      await installManifest(contentStore, { moduleId: 'mod1' })
      contentSource.seedReleasedKind({ kind: 'rules', items: [makeRule('r1')] })

      await contentStore.fetchRules('sys1', 'mod1')
      selectSource(contentStore, 'release')
      await contentStore.fetchRules('sys1', 'mod1')

      expect(contentSource.releasedReads('rules')).toBe(2)
      expect(contentSource.draftReads('rules')).toBe(0)
    })

    it('re-reads each source from its own source after switching and explicit refresh', async () => {
      await seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      const contentStore = useContentStore()
      await installManifest(contentStore, { moduleId: 'mod1' })
      contentSource.seedDraftContent({ rules: [makeRule('r1')] })
      contentSource.seedReleasedKind({ kind: 'rules', items: [makeRule('r2')] })

      await contentStore.fetchRules('sys1', 'mod1')
      expect(contentSource.draftReads('rules')).toBe(1)

      await contentStore.switchViewMode('release')
      expect(contentStore.rulesByModule['mod1']?.[0]?.id).toBe('r2')
      expect(contentSource.releasedReads('rules')).toBe(1)

      await contentStore.switchViewMode('draft')
      expect(contentStore.rulesByModule['mod1']?.[0]?.id).toBe('r1')
      expect(contentSource.draftReads('rules')).toBe(2)
      expect(contentSource.savedReads('draft', 'rules')).toBeGreaterThanOrEqual(1)

      await contentStore.refreshContent('sys1')
      expect(contentSource.draftReads('rules')).toBe(3)

      await contentStore.switchViewMode('release')
      expect(contentSource.releasedReads('rules')).toBe(2)
      expect(contentStore.rulesByModule['mod1']?.[0]?.id).toBe('r2')
      expect(contentSource.savedReads('release', 'rules')).toBeGreaterThanOrEqual(1)
    })

    it('does not keep an unsaved in-memory Draft copy across a toggle', async () => {
      await seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      const contentStore = useContentStore()
      await installManifest(contentStore, { moduleId: 'mod1' })
      contentSource.seedDraftContent({ rules: [makeRule('r1')] })
      contentSource.seedReleasedKind({ kind: 'rules', items: [makeRule('r2')] })

      await contentStore.fetchRules('sys1', 'mod1')
      // Simulate an unsaved edit in the displayed copy; this is the state the
      // toggle must discard, not a seeded content map.
      await contentSource.simulateUnsavedEdit('mod1', 'rules', 'r1', { title: 'Edited draft' })

      await contentStore.switchViewMode('release')
      await contentStore.switchViewMode('draft')

      // The outgoing source is discarded; Draft is re-read from its cache or
      // the server, never from a hidden second in-memory source.
      expect(contentStore.rulesByModule['mod1']?.[0]?.title).toBe('Rule r1')
    })


    it('refetches released content when the manifest version changes', async () => {
      await seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      const contentStore = useContentStore()
      await installManifest(contentStore, { moduleId: 'mod1' })
      contentSource.seedDraftContent({ rules: [makeRule('draft-1')] })
      contentSource.seedReleasedKind({ kind: 'rules', items: [makeRule('release-1')] })

      await contentStore.fetchRules('sys1', 'mod1')
      await contentStore.switchViewMode('release')
      await contentStore.switchViewMode('draft')
      expect(contentSource.releasedReads('rules')).toBe(1)

      contentSource.seedManifest({ moduleId: 'mod1', versionId: 'v2', revision: 1 })
      await contentStore.fetchManifest('sys1')
      await contentStore.switchViewMode('release')

      expect(contentSource.releasedReads('rules')).toBe(2)
    })

  })

  // ── releaseViewEmpty ─────────────────────────────────────────────────────────

  describe('releaseViewEmpty', () => {
    it('is true when in release mode and every active module has no released content', async () => {
      await seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()

      selectSource(contentStore, 'release')

      expect(contentStore.releaseViewEmpty).toBe(true)
    })

    it('is true when every active module has a manifest entry with null content', async () => {
      await seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      await installManifest(contentStore, { moduleId: 'mod1', content: null })

      selectSource(contentStore, 'release')

      expect(contentStore.releaseViewEmpty).toBe(true)
    })

    it('is false when at least one active module has released content', async () => {
      await seedModules({
        mod1: { 'content.view_released': true },
        mod2: { 'content.view_released': true },
      })
      const contentStore = useContentStore()
      await installManifest(contentStore, [
        { moduleId: 'mod1' },
        { moduleId: 'mod2', content: null },
      ])

      selectSource(contentStore, 'release')

      expect(contentStore.releaseViewEmpty).toBe(false)
    })

    it('is false in draft view even with no released content', async () => {
      await seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      const contentStore = useContentStore()

      expect(contentStore.releaseViewEmpty).toBe(false)
    })
  })

  // ── released read path with null content ─────────────────────────────────────

  describe('released read path with null content', () => {
    it('skips rules/index/game-data when the manifest entry content is null', async () => {
      await seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      await installManifest(contentStore, { moduleId: 'mod1', content: null })

      await expect(contentStore.fetchRules('sys1', 'mod1')).resolves.toBeUndefined()
      await expect(contentStore.fetchIndexEntries('sys1', 'mod1')).resolves.toBeUndefined()
      await expect(contentStore.fetchGameData('sys1', 'mod1')).resolves.toBeUndefined()

      expect(contentSource.releasedReads()).toBe(0)
      expect(contentStore.rulesByModule['mod1']).toBeUndefined()
      expect(contentStore.indexEntriesByModule['mod1']).toBeUndefined()
      expect(contentStore.gameDataByModule['mod1']).toBeUndefined()
    })
  })

  describe('offline cache reads', () => {
    it('rebuilds the manifest from the cached system and manifests when offline', async () => {
      useOnline().online.value = false
      contentSource.seedCachedSystem()

      const contentStore = useContentStore()
      await contentStore.fetchManifest('sys1')

      expect(contentSource.savedReads('release', 'rules')).toBe(0)
      expect(contentStore.manifestByModule['mod1']).toEqual(makeManifestEntry('mod1'))
      expect(contentSource.getReads('/systems/sys1')).toBe(0)
    })

    it('reads cached Released content per Module version offline without network', async () => {
      useOnline().online.value = false
      const moduleSpecs = [
        {
          id: 'core',
          isCore: true,
          sortOrder: 0,
          permissions: { 'content.view_released': true },
        },
        {
          id: 'exp',
          isCore: false,
          sortOrder: 1,
          permissions: { 'content.view_released': true },
        },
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

      const contentStore = useContentStore()
      await contentStore.fetchManifest('sys1')
      await contentStore.fetchRules('sys1', 'core')
      await contentStore.fetchRules('sys1', 'exp')

      expect(contentStore.manifestByModule['core']?.version_id).toBe('v2')
      expect(contentStore.manifestByModule['exp']?.version_id).toBe('v1')
      expect(contentStore.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['New Core Rule'])
      expect(contentStore.rulesByModule['exp']?.map((rule) => rule.title)).toEqual(['Unchanged Exp Rule'])
      expect(contentSource.releasedReads('rules', 'core')).toBe(0)
      expect(contentSource.releasedReads('rules', 'exp')).toBe(0)
    })
  })

  // ── refreshContent ───────────────────────────────────────────────────────────

  describe('refreshContent', () => {
    it('clears per-module content before re-fetching', async () => {
      await seedModules({ mod1: { 'content.view_draft': true } })
      const contentStore = useContentStore()
      contentSource.seedDraftContent({
        rules: [makeRule('stale')],
        index: [makeIndexEntry('stale')],
        gameData: [makeGameDatum('stale')],
      })

      await contentStore.fetchMissingModules('sys1', useSystemStore().modules)
      expect(contentStore.rulesByModule['mod1']?.[0]?.id).toBe('stale')

      contentSource.seedDraftContent({ rules: [], index: [], gameData: [] })
      await contentStore.refreshContent('sys1')

      expect(contentStore.rulesByModule['mod1']).toEqual([])
      expect(contentStore.indexEntriesByModule['mod1']).toEqual([])
      expect(contentStore.gameDataByModule['mod1']).toEqual([])
    })

    it('discards out-of-order responses so the newest refresh wins', async () => {
      await seedModules({ mod1: { 'content.view_draft': true } })
      const contentStore = useContentStore()
      contentSource.seedDraftContent({
        rules: [makeRule('old')],
        index: [makeIndexEntry('old-e')],
        gameData: [makeGameDatum('old-gd')],
      })

      const deferred = contentSource.deferDraftReads()

      const first = contentStore.refreshContent('sys1')
      // Wait until the first Draft fan-out is actually in flight, then start a
      // newer refresh that must supersede it.
      await vi.waitFor(() => expect(deferred.pending).toHaveLength(3))

      contentSource.seedDraftContent({
        rules: [makeRule('new')],
        index: [makeIndexEntry('new-e')],
        gameData: [makeGameDatum('new-gd')],
      })
      const second = contentStore.refreshContent('sys1')

      // Each refresh fans out to rules/index/game-data, in that order.
      await vi.waitFor(() => expect(deferred.pending).toHaveLength(6))

      // Resolve the newer refresh first.
      deferred.resolve(3)
      deferred.resolve(4)
      deferred.resolve(5)
      await second

      // Resolve the stale refresh last — its writes must be discarded.
      deferred.resolve(0)
      deferred.resolve(1)
      deferred.resolve(2)
      await first

      expect(contentStore.rulesByModule['mod1']?.map((r) => r.id)).toEqual(['new'])
    })
  })

  // ── clear ────────────────────────────────────────────────────────────────────

  describe('clear', () => {
    it('resets manifestByModule together with all other content state', async () => {
      await seedModules({ mod1: {} })
      const contentStore = useContentStore()
      await installManifest(contentStore, { moduleId: 'mod1' })
      contentSource.seedDraftContent({
        rules: [makeRule('r1')],
        index: [makeIndexEntry('e1')],
        gameData: [makeGameDatum('gd1')],
      })
      await contentStore.fetchMissingModules('sys1', useSystemStore().modules)

      contentStore.clear()

      expect(contentStore.manifestByModule).toEqual({})
      expect(contentStore.rulesByModule).toEqual({})
      expect(contentStore.indexEntriesByModule).toEqual({})
      expect(contentStore.gameDataByModule).toEqual({})
    })

    it('resets the displayed source back to draft', async () => {
      await seedModules({ mod1: { 'content.view_draft': true } })
      const contentStore = useContentStore()

      selectSource(contentStore, 'release')
      contentStore.clear()

      expect(contentStore.effectiveViewMode).toBe('draft')
    })
  })
})
