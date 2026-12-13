import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi for all stores that import it ────────────────────────────────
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

// ─── Mock the authenticated request() from http.ts ────────────────────────────
const { mockRequest } = vi.hoisted(() => ({ mockRequest: vi.fn() }))

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  return { ...actual, request: mockRequest }
})

// ─── Mock the cache store read helpers ────────────────────────────────────────
const { mockGetCachedSourceContent } = vi.hoisted(() => ({
  mockGetCachedSourceContent: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => ({
    getCachedSourceContent: mockGetCachedSourceContent,
  })),
}))

import { useContentStore } from '@/stores/content'
import { useReaderContextStore } from '@/stores/readerContext'
import { useSystemStore } from '@/stores/system'
import { useOnline } from '@/composables/useOnline'
import type {
  System,
  Module,
  ModulePermissions,
  ManifestEntry,
  Rule,
  IndexEntry,
  GameDatum,
  ContentMode,
} from '@/types/domain'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeSystem(id: string): System {
  return {
    id,
    slug: id,
    name: `System ${id}`,
    description: null,
    config: {
      global_rule_numbers: true,
      sort_rules_by: 'number',
      toc_depth: 3,
      proofread_threshold: 3,
      cover_image: null,
    },
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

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

function makeModule(
  id: string,
  isCore = true,
  permissions: ModulePermissions = makePermissions(),
): Module {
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

function makeManifestEntry(
  moduleId: string,
): ManifestEntry & { content: NonNullable<ManifestEntry['content']> } {
  return {
    module_id: moduleId,
    version_id: 'v1',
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

function makeRule(id: string): Rule {
  return {
    id,
    module_id: 'mod1',
    parent_id: null,
    number: `1.${id}`,
    title: `Rule ${id}`,
    content: 'text',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeIndexEntry(id: string): IndexEntry {
  return {
    id,
    module_id: 'mod1',
    parent_id: null,
    term: `Term ${id}`,
    definition: 'A definition.',
    notes: null,
    relations: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeGameDatum(id: string): GameDatum {
  return {
    id,
    module_id: 'mod1',
    type: 'table',
    slug: id,
    name: `Table ${id}`,
    content: {},
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

// ─── Context seeders ──────────────────────────────────────────────────────────

/**
 * Seed the current system with modules whose permission maps drive content
 * source selection. `modules` is a map of module id → permission overrides.
 */
function seedModules(modules: Record<string, Partial<ModulePermissions>>): void {
  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem('sys1')
  systemStore.modulesBySystem['sys1'] = Object.entries(modules).map(([id, perms]) =>
    makeModule(id, true, makePermissions(perms)),
  )
}

/** Choose the displayed content source through the saved device choice. */
function selectSource(store: ReturnType<typeof useContentStore>, mode: ContentMode): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  store.initializeSourceMode()
}

// ─────────────────────────────────────────────────────────────────────────────

describe('useContentStore — manifest & content routing', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockRequest.mockReset()
    mockGetCachedSourceContent.mockReset()
    mockGetCachedSourceContent.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  // ── fetchManifest ───────────────────────────────────────────────────────────

  describe('fetchManifest', () => {
    it('calls the manifest endpoint and stores entries keyed by module_id', async () => {
      seedModules({ mod1: {} })
      const contentStore = useContentStore()

      const entry = makeManifestEntry('mod1')
      mockGet.mockResolvedValue({ ok: true, data: { data: [entry] } })

      await contentStore.fetchManifest('sys1')

      expect(mockGet).toHaveBeenCalledWith(
        '/systems/sys1/manifest',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
      expect(contentStore.manifestByModule['mod1']).toEqual(entry)
    })

    it('stores multiple manifest entries indexed by their module_id', async () => {
      seedModules({ mod1: {} })
      const contentStore = useContentStore()

      const entries = [makeManifestEntry('mod1'), makeManifestEntry('mod2')]
      mockGet.mockResolvedValue({ ok: true, data: { data: entries } })

      await contentStore.fetchManifest('sys1')

      expect(contentStore.manifestByModule['mod1']).toEqual(entries[0])
      expect(contentStore.manifestByModule['mod2']).toEqual(entries[1])
    })

    it('leaves manifestByModule unchanged when the API request fails', async () => {
      seedModules({ mod1: {} })
      const contentStore = useContentStore()

      mockGet.mockResolvedValue({ ok: false, errors: {} })

      await contentStore.fetchManifest('sys1')

      expect(contentStore.manifestByModule).toEqual({})
    })
  })

  // ── per-module content source ───────────────────────────────────────────────

  describe('global content source', () => {
    it('loads only draft-readable modules in Draft, never falling back to Released content', async () => {
      const systemStore = useSystemStore()
      systemStore.currentSystem = makeSystem('sys1')
      systemStore.modulesBySystem['sys1'] = [
        makeModule(
          'mod1',
          true,
          makePermissions({ 'content.view_draft': true, 'content.view_released': true }),
        ),
        makeModule('mod2', false, makePermissions({ 'content.view_released': true })),
      ]
      const contentStore = useContentStore()
      systemStore.currentSystem.config!.global_rule_numbers = false
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')
      contentStore.manifestByModule['mod2'] = makeManifestEntry('mod2')

      mockGet.mockResolvedValue({ ok: true, data: { data: [makeRule('draft-1')] } })
      mockRequest.mockResolvedValue([makeRule('release-2')])

      await contentStore.fetchMissingModules('sys1', systemStore.modules)

      expect(contentStore.readableModules.map((m) => m.id)).toEqual(['mod1'])
      expect(contentStore.rulesByModule['mod2']).toBeUndefined()
      expect(mockRequest).not.toHaveBeenCalled()

      await contentStore.fetchRules('sys1', 'mod2')
      expect(contentStore.rulesByModule['mod2']).toBeUndefined()
      expect(mockRequest).not.toHaveBeenCalled()
    })

    it('retries a missing Index or game-data kind even when rules are already loaded', async () => {
      const systemStore = useSystemStore()
      systemStore.currentSystem = makeSystem('sys1')
      systemStore.modulesBySystem['sys1'] = [
        makeModule(
          'mod1',
          true,
          makePermissions({ 'content.view_draft': true, 'content.view_released': true }),
        ),
      ]
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      mockGet.mockImplementation((url: string) => {
        if (url.endsWith('/index-entries')) {
          return Promise.reject({ type: 'network' })
        }
        if (url.endsWith('/game-data')) {
          return Promise.resolve({ ok: true, data: { data: [makeGameDatum('gd1')] } })
        }
        return Promise.resolve({ ok: true, data: { data: [makeRule('r1')] } })
      })

      await contentStore.fetchMissingModules('sys1', systemStore.modules)

      expect(contentStore.rulesByModule['mod1']).toHaveLength(1)
      expect(contentStore.gameDataByModule['mod1']).toHaveLength(1)
      expect(contentStore.indexEntriesByModule['mod1']).toBeUndefined()
      expect(contentStore.hasContentLoadFailures).toBe(true)

      mockGet.mockResolvedValue({ ok: true, data: { data: [makeIndexEntry('e1')] } })

      await contentStore.fetchMissingModules('sys1', systemStore.modules)

      expect(contentStore.indexEntriesByModule['mod1']).toHaveLength(1)
      expect(contentStore.hasContentLoadFailures).toBe(false)
    })

    it('retries failed Index and game-data loads when switching source modes', async () => {
      const systemStore = useSystemStore()
      systemStore.currentSystem = makeSystem('sys1')
      systemStore.modulesBySystem['sys1'] = [
        makeModule(
          'mod1',
          true,
          makePermissions({ 'content.view_draft': true, 'content.view_released': true }),
        ),
      ]
      const contentStore = useContentStore()
      const entry = makeManifestEntry('mod1')
      contentStore.manifestByModule['mod1'] = entry

      mockGet.mockImplementation((url: string) => {
        if (url.endsWith('/index-entries') || url.endsWith('/game-data')) {
          return Promise.reject({ type: 'network' })
        }
        return Promise.resolve({ ok: true, data: { data: [makeRule('draft-1')] } })
      })
      mockRequest.mockImplementation(({ url }: { url: string }) => {
        if (url === entry.content.index) return Promise.resolve([makeIndexEntry('release-e')])
        if (url === entry.content['game-data'])
          return Promise.resolve([makeGameDatum('release-gd')])
        return Promise.resolve([makeRule('release-1')])
      })

      await contentStore.fetchMissingModules('sys1', systemStore.modules)
      expect(contentStore.hasContentLoadFailures).toBe(true)

      await contentStore.switchViewMode('release')

      expect(contentStore.indexEntriesByModule['mod1']?.map((e) => e.id)).toEqual(['release-e'])
      expect(contentStore.gameDataByModule['mod1']?.map((d) => d.id)).toEqual(['release-gd'])
      expect(contentStore.hasContentLoadFailures).toBe(false)
    })

    it('hydrates all released-readable modules, including an inactive local-number module, after switching', async () => {
      const systemStore = useSystemStore()
      systemStore.currentSystem = makeSystem('sys1')
      systemStore.modulesBySystem['sys1'] = [
        makeModule(
          'mod1',
          true,
          makePermissions({ 'content.view_draft': true, 'content.view_released': true }),
        ),
        makeModule('mod2', false, makePermissions({ 'content.view_released': true })),
      ]
      const contentStore = useContentStore()
      systemStore.currentSystem.config!.global_rule_numbers = false
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')
      contentStore.manifestByModule['mod2'] = makeManifestEntry('mod2')

      mockGet.mockResolvedValue({ ok: true, data: { data: [makeRule('draft-1')] } })
      mockRequest.mockImplementation(({ url }: { url: string }) =>
        Promise.resolve([
          {
            ...makeRule(url.includes('mod2') ? 'release-2' : 'release-1'),
            module_id: url.includes('mod2') ? 'mod2' : 'mod1',
          },
        ]),
      )

      await contentStore.fetchMissingModules('sys1', systemStore.modules)
      await contentStore.switchViewMode('release')

      expect(contentStore.readableModules.map((m) => m.id)).toEqual(['mod1', 'mod2'])
      expect(contentStore.rulesByModule['mod2']?.map((r) => r.id)).toEqual(['release-2'])
      expect(mockRequest).toHaveBeenCalledWith({
        method: 'GET',
        url: makeManifestEntry('mod2').content.rules,
        signal: expect.any(AbortSignal),
      })

      await contentStore.switchViewMode('draft')

      expect(contentStore.readableModules.map((m) => m.id)).toEqual(['mod1'])
      expect(contentStore.rulesByModule['mod2']).toBeUndefined()
    })
  })

  describe('draft session across connectivity', () => {
    function seedOneDraftModule(): ReturnType<typeof useContentStore> {
      const systemStore = useSystemStore()
      systemStore.currentSystem = makeSystem('sys1')
      systemStore.modulesBySystem['sys1'] = [
        makeModule(
          'mod1',
          true,
          makePermissions({ 'content.view_draft': true, 'content.view_released': true }),
        ),
      ]
      return useContentStore()
    }

    it('keeps an existing Draft session active through a disconnect', () => {
      useOnline().online.value = true
      const store = seedOneDraftModule()

      expect(store.draftSessionActive).toBe(true)
      expect(store.effectiveViewMode).toBe('draft')

      useOnline().online.value = false

      expect(store.draftSessionActive).toBe(true)
      expect(store.effectiveViewMode).toBe('draft')
      useOnline().online.value = true
    })

    it('never injects Released cache into a preserved Draft session', async () => {
      useOnline().online.value = true
      const store = seedOneDraftModule()
      store.manifestByModule['mod1'] = makeManifestEntry('mod1')
      store.rulesByModule['mod1'] = [makeRule('draft-rule')]
      mockGetCachedSourceContent.mockImplementation(
        (_systemId: string, _moduleId: string, source: string) =>
          Promise.resolve(
            source === 'release'
              ? {
                  source,
                  versionId: 'v1',
                  cachedAt: null,
                  items: [makeIndexEntry('release-entry')],
                }
              : undefined,
          ),
      )

      useOnline().online.value = false
      await store.fetchIndexEntries('sys1', 'mod1')

      expect(store.effectiveViewMode).toBe('draft')
      expect(store.rulesByModule['mod1']?.map((r) => r.id)).toEqual(['draft-rule'])
      expect(store.indexEntriesByModule['mod1']).toBeUndefined()
      expect(store.hasContentLoadFailures).toBe(true)
      expect(mockGetCachedSourceContent).toHaveBeenCalledWith('sys1', 'mod1', 'draft', 'index')
      expect(mockGetCachedSourceContent).not.toHaveBeenCalledWith(
        'sys1',
        'mod1',
        'release',
        'index',
      )
      useOnline().online.value = true
    })

    it('uses Released on a cold offline entry with no Draft session', () => {
      useOnline().online.value = false
      const store = seedOneDraftModule()

      expect(store.draftSessionActive).toBe(false)
      expect(store.effectiveViewMode).toBe('release')
      useOnline().online.value = true
    })
  })

  // ── fetchRules ──────────────────────────────────────────────────────────────

  describe('fetchRules', () => {
    it('view_draft module fetches from the draft endpoint, ignoring the manifest', async () => {
      seedModules({ mod1: { 'content.view_draft': true } })
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      mockGet.mockResolvedValue({ ok: true, data: { data: [makeRule('r1')] } })

      await contentStore.fetchRules('sys1', 'mod1')

      expect(mockGet).toHaveBeenCalledWith(
        '/systems/sys1/modules/mod1/rules',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
      expect(mockRequest).not.toHaveBeenCalled()
      expect(contentStore.rulesByModule['mod1']).toHaveLength(1)
    })

    it('view_released module with manifest entry fetches from the manifest URL', async () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      const entry = makeManifestEntry('mod1')
      contentStore.manifestByModule['mod1'] = entry

      mockRequest.mockResolvedValue([makeRule('r1')])

      await contentStore.fetchRules('sys1', 'mod1')

      expect(mockRequest).toHaveBeenCalledWith({
        method: 'GET',
        url: entry.content.rules,
        signal: expect.any(AbortSignal),
      })
      expect(mockGet).not.toHaveBeenCalled()
      expect(contentStore.rulesByModule['mod1']).toHaveLength(1)
    })

    it('view_released module without a manifest entry skips loading', async () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()

      await contentStore.fetchRules('sys1', 'mod1')

      expect(mockRequest).not.toHaveBeenCalled()
      expect(mockGet).not.toHaveBeenCalled()
      expect(contentStore.rulesByModule['mod1']).toBeUndefined()
    })

    it('a module with neither view permission is unavailable and never fetched', async () => {
      seedModules({ mod1: {} })
      const contentStore = useContentStore()

      await contentStore.fetchRules('sys1', 'mod1')

      expect(mockRequest).not.toHaveBeenCalled()
      expect(mockGet).not.toHaveBeenCalled()
      expect(contentStore.rulesByModule['mod1']).toBeUndefined()
    })

    it('normalises <br> → newline in rule content from released files', async () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      const rule: Rule = { ...makeRule('r1'), content: 'line1<br>line2' }
      mockRequest.mockResolvedValue([rule])

      await contentStore.fetchRules('sys1', 'mod1')

      expect(contentStore.rulesByModule['mod1']?.[0]?.content).toBe('line1\nline2')
    })

    it('re-keys released rules by rule_id and remaps snapshot parent_id', async () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      mockRequest.mockResolvedValue([
        { ...makeRule('snap-parent'), rule_id: 'draft-parent' },
        { ...makeRule('snap-child'), rule_id: 'draft-child', parent_id: 'snap-parent' },
      ])

      await contentStore.fetchRules('sys1', 'mod1')

      const rules = contentStore.rulesByModule['mod1']!
      expect(rules.map((r) => r.id)).toEqual(['draft-parent', 'draft-child'])
      expect(rules[1]?.parent_id).toBe('draft-parent')
    })
  })

  // ── fetchIndexEntries ────────────────────────────────────────────────────────

  describe('fetchIndexEntries', () => {
    it('view_released module with manifest entry fetches from the manifest URL', async () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      const entry = makeManifestEntry('mod1')
      contentStore.manifestByModule['mod1'] = entry

      mockRequest.mockResolvedValue([makeIndexEntry('e1')])

      await contentStore.fetchIndexEntries('sys1', 'mod1')

      expect(mockRequest).toHaveBeenCalledWith({
        method: 'GET',
        url: entry.content.index,
        signal: expect.any(AbortSignal),
      })
      expect(mockGet).not.toHaveBeenCalled()
      expect(contentStore.indexEntriesByModule['mod1']).toHaveLength(1)
    })

    it('view_draft module uses the draft index-entries endpoint', async () => {
      seedModules({ mod1: { 'content.view_draft': true } })
      const contentStore = useContentStore()

      mockGet.mockResolvedValue({ ok: true, data: { data: [] } })

      await contentStore.fetchIndexEntries('sys1', 'mod1')

      expect(mockGet).toHaveBeenCalledWith(
        '/systems/sys1/modules/mod1/index-entries',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
      expect(mockRequest).not.toHaveBeenCalled()
    })

    it('a module without permissions skips loading', async () => {
      seedModules({ mod1: {} })
      const contentStore = useContentStore()

      await contentStore.fetchIndexEntries('sys1', 'mod1')

      expect(mockRequest).not.toHaveBeenCalled()
      expect(contentStore.indexEntriesByModule['mod1']).toBeUndefined()
    })

    it('re-keys released index entries by index_entry_id and remaps snapshot parent_id', async () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      mockRequest.mockResolvedValue([
        { ...makeIndexEntry('snap-parent'), index_entry_id: 'draft-parent' },
        {
          ...makeIndexEntry('snap-child'),
          index_entry_id: 'draft-child',
          parent_id: 'snap-parent',
        },
      ])

      await contentStore.fetchIndexEntries('sys1', 'mod1')

      const entries = contentStore.indexEntriesByModule['mod1']!
      expect(entries.map((e) => e.id)).toEqual(['draft-parent', 'draft-child'])
      expect(entries[1]?.parent_id).toBe('draft-parent')
    })
  })

  // ── fetchGameData ────────────────────────────────────────────────────────────

  describe('fetchGameData', () => {
    it('view_released module with manifest entry fetches from the manifest URL', async () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      const entry = makeManifestEntry('mod1')
      contentStore.manifestByModule['mod1'] = entry

      mockRequest.mockResolvedValue([makeGameDatum('gd1')])

      await contentStore.fetchGameData('sys1', 'mod1')

      expect(mockRequest).toHaveBeenCalledWith({
        method: 'GET',
        url: entry.content['game-data'],
        signal: expect.any(AbortSignal),
      })
      expect(mockGet).not.toHaveBeenCalled()
      expect(contentStore.gameDataByModule['mod1']).toHaveLength(1)
    })

    it('view_draft module uses the draft game-data endpoint', async () => {
      seedModules({ mod1: { 'content.view_draft': true } })
      const contentStore = useContentStore()

      mockGet.mockResolvedValue({ ok: true, data: { data: [] } })

      await contentStore.fetchGameData('sys1', 'mod1')

      expect(mockGet).toHaveBeenCalledWith(
        '/systems/sys1/modules/mod1/game-data',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
      expect(mockRequest).not.toHaveBeenCalled()
    })

    it('a module without permissions skips loading', async () => {
      seedModules({ mod1: {} })
      const contentStore = useContentStore()

      await contentStore.fetchGameData('sys1', 'mod1')

      expect(mockRequest).not.toHaveBeenCalled()
      expect(contentStore.gameDataByModule['mod1']).toBeUndefined()
    })

    it('re-keys released game data by game_datum_id', async () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      mockRequest.mockResolvedValue([{ ...makeGameDatum('snap-gd'), game_datum_id: 'draft-gd' }])

      await contentStore.fetchGameData('sys1', 'mod1')

      expect(contentStore.gameDataByModule['mod1']?.[0]?.id).toBe('draft-gd')
    })
  })

  // ── view mode ────────────────────────────────────────────────────────────────

  describe('view mode', () => {
    it('release view routes a draft-capable module to the manifest URL', async () => {
      seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      const contentStore = useContentStore()
      const entry = makeManifestEntry('mod1')
      contentStore.manifestByModule['mod1'] = entry

      mockGet.mockResolvedValue({ ok: true, data: { data: [makeRule('r1')] } })
      mockRequest.mockResolvedValue([makeRule('r2')])

      selectSource(contentStore, 'release')
      await contentStore.fetchRules('sys1', 'mod1')

      expect(mockRequest).toHaveBeenCalledWith({
        method: 'GET',
        url: entry.content.rules,
        signal: expect.any(AbortSignal),
      })
      expect(mockGet).not.toHaveBeenCalled()
      expect(contentStore.rulesByModule['mod1']).toHaveLength(1)
    })

    it('draft view keeps a draft-capable module on the draft endpoint', async () => {
      seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      mockGet.mockResolvedValue({ ok: true, data: { data: [makeRule('r1')] } })

      await contentStore.fetchRules('sys1', 'mod1')

      expect(mockGet).toHaveBeenCalledWith(
        '/systems/sys1/modules/mod1/rules',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
      expect(mockRequest).not.toHaveBeenCalled()
    })

    it('a player without draft access reads released content in every view mode', async () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      const entry = makeManifestEntry('mod1')
      contentStore.manifestByModule['mod1'] = entry

      mockRequest.mockResolvedValue([makeRule('r1')])

      await contentStore.fetchRules('sys1', 'mod1')
      selectSource(contentStore, 'release')
      await contentStore.fetchRules('sys1', 'mod1')

      expect(mockRequest).toHaveBeenCalledTimes(2)
      expect(mockRequest).toHaveBeenCalledWith({
        method: 'GET',
        url: entry.content.rules,
        signal: expect.any(AbortSignal),
      })
      expect(mockGet).not.toHaveBeenCalled()
    })

    it('loads Draft from its source again after a Draft/Release toggle', async () => {
      seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      useOnline().online.value = true
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      mockGet.mockResolvedValue({ ok: true, data: { data: [makeRule('r1')] } })
      mockRequest.mockResolvedValue([makeRule('r2')])

      const draftRuleCalls = (): number =>
        mockGet.mock.calls.filter(([url]) => url === '/systems/sys1/modules/mod1/rules').length

      await contentStore.fetchRules('sys1', 'mod1')
      expect(draftRuleCalls()).toBe(1)

      await contentStore.switchViewMode('release')
      expect(contentStore.rulesByModule['mod1']?.[0]?.id).toBe('r2')

      await contentStore.switchViewMode('draft')
      expect(contentStore.rulesByModule['mod1']?.[0]?.id).toBe('r1')
      expect(draftRuleCalls()).toBe(2)
      expect(mockGetCachedSourceContent).toHaveBeenCalledWith('sys1', 'mod1', 'draft', 'rules')
    })

    it('does not keep an unsaved in-memory Draft copy across a toggle', async () => {
      seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      useOnline().online.value = true
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      mockGet.mockResolvedValue({ ok: true, data: { data: [makeRule('r1')] } })
      mockRequest.mockResolvedValue([makeRule('r2')])

      await contentStore.fetchRules('sys1', 'mod1')
      contentStore.rulesByModule['mod1']![0]!.title = 'Edited draft'

      await contentStore.switchViewMode('release')
      await contentStore.switchViewMode('draft')

      // The outgoing source is discarded; Draft is re-read from its cache or
      // the server, never from a hidden second in-memory source.
      expect(contentStore.rulesByModule['mod1']?.[0]?.title).toBe('Rule r1')
    })

    it('re-reads Draft after a toggle and after an explicit refresh', async () => {
      seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      useOnline().online.value = true
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      mockGet.mockResolvedValue({ ok: true, data: { data: [makeRule('r1')] } })
      mockRequest.mockResolvedValue([makeRule('r2')])

      const draftRuleCalls = (): number =>
        mockGet.mock.calls.filter(([url]) => url === '/systems/sys1/modules/mod1/rules').length

      await contentStore.fetchRules('sys1', 'mod1')
      await contentStore.switchViewMode('release')
      await contentStore.switchViewMode('draft')
      expect(draftRuleCalls()).toBe(2)

      await contentStore.refreshContent('sys1')
      expect(draftRuleCalls()).toBe(3)
    })

    it('loads Released from its source again after a Release/Draft toggle', async () => {
      seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      useOnline().online.value = true
      const contentStore = useContentStore()
      const entry = makeManifestEntry('mod1')
      contentStore.manifestByModule['mod1'] = entry

      mockGet.mockResolvedValue({ ok: true, data: { data: [makeRule('draft-1')] } })
      mockRequest.mockResolvedValue([makeRule('release-1')])

      const releaseRuleCalls = (): number =>
        mockRequest.mock.calls.filter(([request]) => request?.url === entry.content.rules).length

      await contentStore.fetchRules('sys1', 'mod1')
      await contentStore.switchViewMode('release')
      expect(releaseRuleCalls()).toBe(1)
      expect(contentStore.rulesByModule['mod1']?.[0]?.id).toBe('release-1')

      await contentStore.switchViewMode('draft')
      await contentStore.switchViewMode('release')

      expect(releaseRuleCalls()).toBe(2)
      expect(contentStore.rulesByModule['mod1']?.[0]?.id).toBe('release-1')
      expect(mockGetCachedSourceContent).toHaveBeenCalledWith('sys1', 'mod1', 'release', 'rules')
    })

    it('refetches released content when the manifest version changes', async () => {
      seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      useOnline().online.value = true
      const contentStore = useContentStore()
      const entry = makeManifestEntry('mod1')
      contentStore.manifestByModule['mod1'] = entry

      mockGet.mockResolvedValue({ ok: true, data: { data: [makeRule('draft-1')] } })
      mockRequest.mockResolvedValue([makeRule('release-1')])

      const releaseRuleCalls = (): number =>
        mockRequest.mock.calls.filter(([request]) => request?.url === entry.content.rules).length

      await contentStore.fetchRules('sys1', 'mod1')
      await contentStore.switchViewMode('release')
      await contentStore.switchViewMode('draft')
      expect(releaseRuleCalls()).toBe(1)

      contentStore.manifestByModule['mod1'] = { ...entry, version_id: 'v2', revision: 1 }
      await contentStore.switchViewMode('release')

      expect(releaseRuleCalls()).toBe(2)
    })

    it('re-resolves an open rule by number when source ids differ', async () => {
      seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      useOnline().online.value = true
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      mockGet.mockResolvedValue({
        ok: true,
        data: { data: [{ ...makeRule('draft-1'), number: '1.1' }] },
      })
      mockRequest.mockResolvedValue([{ ...makeRule('snap-1'), number: '1.1' }])

      await contentStore.fetchRules('sys1', 'mod1')
      const openRule = contentStore.rulesById.get('draft-1')
      expect(openRule).toBeDefined()

      await contentStore.switchViewMode('release')

      expect(contentStore.rulesById.has('draft-1')).toBe(false)
      expect(contentStore.rulesById.has('snap-1')).toBe(true)
      expect(
        contentStore.resolveRuleReference(openRule!.number, {
          moduleId: openRule!.module_id,
        })?.id,
      ).toBe('snap-1')
    })
  })

  // ── releaseViewEmpty ─────────────────────────────────────────────────────────

  describe('releaseViewEmpty', () => {
    it('is true when in release mode and every active module has no released content', () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()

      selectSource(contentStore, 'release')

      expect(contentStore.releaseViewEmpty).toBe(true)
    })

    it('is true when every active module has a manifest entry with null content', () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = {
        ...makeManifestEntry('mod1'),
        content: null,
      } as unknown as ManifestEntry

      selectSource(contentStore, 'release')

      expect(contentStore.releaseViewEmpty).toBe(true)
    })

    it('is false when at least one active module has released content', () => {
      seedModules({
        mod1: { 'content.view_released': true },
        mod2: { 'content.view_released': true },
      })
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

      selectSource(contentStore, 'release')

      expect(contentStore.releaseViewEmpty).toBe(false)
    })

    it('is false in draft view even with no released content', () => {
      seedModules({ mod1: { 'content.view_draft': true, 'content.view_released': true } })
      const contentStore = useContentStore()

      expect(contentStore.releaseViewEmpty).toBe(false)
    })
  })

  // ── released read path with null content ─────────────────────────────────────

  describe('released read path with null content', () => {
    it('skips rules/index/game-data when the manifest entry content is null', async () => {
      seedModules({ mod1: { 'content.view_released': true } })
      const contentStore = useContentStore()
      contentStore.manifestByModule['mod1'] = {
        ...makeManifestEntry('mod1'),
        content: null,
      } as unknown as ManifestEntry

      await expect(contentStore.fetchRules('sys1', 'mod1')).resolves.toBeUndefined()
      await expect(contentStore.fetchIndexEntries('sys1', 'mod1')).resolves.toBeUndefined()
      await expect(contentStore.fetchGameData('sys1', 'mod1')).resolves.toBeUndefined()

      expect(mockRequest).not.toHaveBeenCalled()
      expect(contentStore.rulesByModule['mod1']).toBeUndefined()
      expect(contentStore.indexEntriesByModule['mod1']).toBeUndefined()
      expect(contentStore.gameDataByModule['mod1']).toBeUndefined()
    })
  })

  // ── refreshContent ───────────────────────────────────────────────────────────

  describe('refreshContent', () => {
    it('clears per-module content before re-fetching', async () => {
      seedModules({ mod1: { 'content.view_draft': true } })
      const contentStore = useContentStore()

      contentStore.rulesByModule['mod1'] = [makeRule('stale')]
      contentStore.indexEntriesByModule['mod1'] = [makeIndexEntry('stale')]
      contentStore.gameDataByModule['mod1'] = [makeGameDatum('stale')]

      mockGet.mockResolvedValue({ ok: true, data: { data: [] } })

      await contentStore.refreshContent('sys1')

      expect(contentStore.rulesByModule['mod1']).toEqual([])
      expect(contentStore.indexEntriesByModule['mod1']).toEqual([])
      expect(contentStore.gameDataByModule['mod1']).toEqual([])
    })

    it('discards out-of-order responses so the newest refresh wins', async () => {
      seedModules({ mod1: { 'content.view_draft': true } })
      const contentStore = useContentStore()

      contentStore.rulesByModule['mod1'] = [makeRule('stale')]

      const pending: Array<(value: unknown) => void> = []
      mockGet.mockImplementation(() => new Promise((resolve) => pending.push(resolve)))

      const first = contentStore.refreshContent('sys1')
      // Wait until the first Draft fan-out is actually in flight, then start a
      // newer refresh that must supersede it.
      await vi.waitFor(() => expect(pending).toHaveLength(3))
      const second = contentStore.refreshContent('sys1')

      // Each refresh fans out to rules/index/game-data, in that order. The
      // Draft cache is consulted first, so wait for the fetch fan-out to start.
      await vi.waitFor(() => expect(pending).toHaveLength(6))

      // Resolve the newer refresh first.
      pending[3]!({ ok: true, data: { data: [makeRule('new')] } })
      pending[4]!({ ok: true, data: { data: [makeIndexEntry('new-e')] } })
      pending[5]!({ ok: true, data: { data: [makeGameDatum('new-gd')] } })
      await second

      // Resolve the stale refresh last — its writes must be discarded.
      pending[0]!({ ok: true, data: { data: [makeRule('old')] } })
      pending[1]!({ ok: true, data: { data: [makeIndexEntry('old-e')] } })
      pending[2]!({ ok: true, data: { data: [makeGameDatum('old-gd')] } })
      await first

      expect(contentStore.rulesByModule['mod1']?.map((r) => r.id)).toEqual(['new'])
    })
  })

  // ── clear ────────────────────────────────────────────────────────────────────

  describe('clear', () => {
    it('resets manifestByModule together with all other content state', () => {
      seedModules({ mod1: {} })
      const contentStore = useContentStore()

      contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')
      contentStore.rulesByModule['mod1'] = []
      contentStore.indexEntriesByModule['mod1'] = []
      contentStore.gameDataByModule['mod1'] = []

      contentStore.clear()

      expect(contentStore.manifestByModule).toEqual({})
      expect(contentStore.rulesByModule).toEqual({})
      expect(contentStore.indexEntriesByModule).toEqual({})
      expect(contentStore.gameDataByModule).toEqual({})
    })

    it('resets the displayed source back to draft', () => {
      seedModules({ mod1: { 'content.view_draft': true } })
      const contentStore = useContentStore()

      selectSource(contentStore, 'release')
      contentStore.clear()

      expect(contentStore.effectiveViewMode).toBe('draft')
    })
  })
})
