import 'fake-indexeddb/auto'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { closeIdb, idbPut } from '@/lib/idb'

// ─── Mock useApi so the mutations and manifest refresh can be controlled ──────
const mockGet = vi.fn()
const mockPut = vi.fn()
const mockPatch = vi.fn()
const mockDel = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    put: mockPut,
    del: mockDel,
    patch: mockPatch,
    loading: mockLoading,
  })),
}))

// ─── Mock the authenticated request() used for Released manifest URLs ─────────
const { mockRequest } = vi.hoisted(() => ({ mockRequest: vi.fn() }))

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  return { ...actual, request: mockRequest }
})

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
} from '@/types/domain'

// ─── Fixtures ────────────────────────────────────────────────────────────────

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

function makeSystem(id = 'sys1'): System {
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

function makeModule(id = 'mod1'): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: true,
    sort_order: 0,
    draft_revision: 0,
    permissions: makePermissions({
      'content.view_draft': true,
      'content.view_released': true,
    }),
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeManifestEntry(versionId = 'v1', revision = 0): ManifestEntry {
  return {
    module_id: 'mod1',
    version_id: versionId,
    version_string: '1.0',
    released_at: '2024-01-01T00:00:00Z',
    revision,
    content: {
      rules: 'https://cdn.example.com/mod1/rules.json',
      index: 'https://cdn.example.com/mod1/index.json',
      'game-data': 'https://cdn.example.com/mod1/game-data.json',
    },
  }
}

interface RawRule extends Rule {
  rule_id?: string
}

function makeRule(id: string, overrides: Partial<Rule> = {}): Rule {
  return {
    id,
    module_id: 'mod1',
    parent_id: null,
    number: `1.${id}`,
    title: `Rule ${id}`,
    content: `old ${id}`,
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeIndexEntry(id: string, term: string): IndexEntry {
  return {
    id,
    module_id: 'mod1',
    parent_id: null,
    term,
    definition: 'A definition.',
    notes: null,
    relations: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

async function resetIndexedDb(): Promise<void> {
  await closeIdb()
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('olgur-offline')
    request.onsuccess = () => resolve()
    request.onerror = () => resolve()
    request.onblocked = () => resolve()
  })
}

function seedSystem(): void {
  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem()
  systemStore.modulesBySystem['sys1'] = [makeModule()]
}

/** Choose the displayed content source through the saved device choice. */
function selectSource(store: ReturnType<typeof useContentStore>, mode: 'draft' | 'release'): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  store.initializeSourceMode()
}

interface SeedDraft {
  rules: Rule[]
  index?: IndexEntry[]
  gameData?: GameDatum[]
}

async function seedDraft({ rules, index = [], gameData = [] }: SeedDraft): Promise<void> {
  await idbPut('draftContent', 'sys1:mod1:rules', { items: rules, cachedAt: 1 })
  await idbPut('draftContent', 'sys1:mod1:index', { items: index, cachedAt: 1 })
  await idbPut('draftContent', 'sys1:mod1:game-data', { items: gameData, cachedAt: 1 })
}

interface SeedReleased {
  versionId: string
  rules: RawRule[]
  index?: IndexEntry[]
  gameData?: GameDatum[]
}

async function seedReleased({
  versionId,
  rules,
  index = [],
  gameData = [],
}: SeedReleased): Promise<void> {
  await idbPut('releasedContent', 'sys1:mod1:rules', { version_id: versionId, items: rules })
  await idbPut('releasedContent', 'sys1:mod1:index', { version_id: versionId, items: index })
  await idbPut('releasedContent', 'sys1:mod1:game-data', { version_id: versionId, items: gameData })
}

function makeSnapshot(id: string, overrides: Partial<RawRule> = {}): RawRule {
  return { ...makeRule(id), id: `snap-${id}`, rule_id: id, ...overrides }
}

// ─────────────────────────────────────────────────────────────────────────────

describe('content mutations keep the saved copy current', () => {
  beforeEach(async () => {
    localStorage.clear()
    setActivePinia(createPinia())
    useOnline().online.value = true
    mockGet.mockReset()
    mockPut.mockReset()
    mockPatch.mockReset()
    mockDel.mockReset()
    mockRequest.mockReset()
    mockRequest.mockResolvedValue([])
    await resetIndexedDb()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await resetIndexedDb()
  })

  it('shows a Draft rule edit after switching to Release and back, without a refetch', async () => {
    seedSystem()
    await seedDraft({
      rules: [makeRule('r1', { title: 'Old title', content: 'old<br>text' })],
    })
    await seedReleased({ versionId: 'v1', rules: [makeSnapshot('r1')] })

    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()
    selectSource(store, 'draft')
    await store.fetchRules('sys1', 'mod1')
    expect(store.rulesById.get('r1')?.title).toBe('Old title')

    const edited: Rule = makeRule('r1', { title: 'New title', content: 'new<br>text' })
    mockPut.mockResolvedValue({ ok: true, data: { data: edited } })

    const result = await store.updateRule('sys1', 'mod1', 'r1', {
      number: '1.r1',
      title: 'New title',
      content: 'new\ntext',
      parent_id: null,
      sort_order: 0,
    })
    expect(result.ok).toBe(true)

    await store.switchViewMode('release')
    expect(store.rulesById.get('r1')?.title).toBe('Rule r1')

    await store.switchViewMode('draft')
    expect(store.rulesById.get('r1')?.title).toBe('New title')
    expect(store.rulesById.get('r1')?.content).toBe('new\ntext')

    const draftRuleUrls = mockGet.mock.calls.filter(([url]) =>
      String(url).endsWith('/modules/mod1/rules'),
    )
    expect(draftRuleUrls).toHaveLength(0)
  })

  it('keeps a Draft rule deletion and its re-parented children after switching away and back', async () => {
    seedSystem()
    await seedDraft({
      rules: [
        makeRule('r1', { number: '1', title: 'Parent' }),
        makeRule('r2', { number: '1.1', title: 'Child', parent_id: 'r1' }),
        makeRule('r3', { number: '2', title: 'Sibling' }),
      ],
    })
    await seedReleased({ versionId: 'v1', rules: [makeSnapshot('r1')] })

    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()
    selectSource(store, 'draft')
    await store.fetchRules('sys1', 'mod1')

    mockDel.mockResolvedValue({ ok: true, data: {} })
    await store.deleteRule('sys1', 'mod1', 'r1', 're_parent')

    await store.switchViewMode('release')
    await store.switchViewMode('draft')

    expect(store.rulesById.has('r1')).toBe(false)
    expect(store.rulesById.get('r2')?.parent_id).toBeNull()
    expect(store.rulesById.get('r3')?.title).toBe('Sibling')
  })

  it('keeps a recursive Draft delete identical in the reader and the saved copy after a source switch', async () => {
    seedSystem()
    await seedDraft({
      rules: [
        makeRule('r1', { number: '1', title: 'Parent' }),
        makeRule('r2', { number: '1.1', title: 'Child', parent_id: 'r1' }),
        makeRule('r3', { number: '1.1.1', title: 'Grandchild', parent_id: 'r2' }),
        makeRule('r4', { number: '2', title: 'Sibling' }),
      ],
    })
    await seedReleased({ versionId: 'v1', rules: [makeSnapshot('r4')] })

    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()
    selectSource(store, 'draft')
    await store.fetchRules('sys1', 'mod1')

    mockDel.mockResolvedValue({ ok: true, data: {} })
    await store.deleteRule('sys1', 'mod1', 'r1', 'recursive')

    // Read the loaded content through the public projection, not the module map.
    const loadedRules = (): { id: string; parent_id: string | null }[] =>
      [...store.rulesById.values()]
        .map(({ id, parent_id }) => ({ id, parent_id }))
        .sort((left, right) => left.id.localeCompare(right.id))

    const live = loadedRules()
    expect(live).toEqual([{ id: 'r4', parent_id: null }])

    await store.switchViewMode('release')
    await store.switchViewMode('draft')

    expect(loadedRules()).toEqual(live)
  })

  it('keeps the displayed Released Rule when a Draft delete runs from the Release view', async () => {
    seedSystem()
    await seedDraft({ rules: [makeRule('r1'), makeRule('r2')] })
    await seedReleased({ versionId: 'v1', rules: [makeSnapshot('r1'), makeSnapshot('r2')] })

    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()
    selectSource(store, 'draft')
    await store.fetchRules('sys1', 'mod1')
    await store.switchViewMode('release')
    expect(store.rulesById.has('r1')).toBe(true)

    mockDel.mockResolvedValue({ ok: true, data: {} })
    await store.deleteRule('sys1', 'mod1', 'r1', 're_parent')

    // The displayed Released snapshot is not the source the write changed.
    expect(store.rulesById.has('r1')).toBe(true)

    await store.switchViewMode('draft')
    expect(store.rulesById.has('r1')).toBe(false)
    await store.switchViewMode('release')
    expect(store.rulesById.has('r1')).toBe(true)
  })

  it('shows a Draft index entry edit after switching away and back', async () => {
    seedSystem()
    await seedDraft({ rules: [makeRule('r1')], index: [makeIndexEntry('e1', 'Old term')] })
    await seedReleased({ versionId: 'v1', rules: [makeSnapshot('r1')] })

    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry()
    selectSource(store, 'draft')
    await store.fetchIndexEntries('sys1', 'mod1')
    expect(store.indexEntriesById.get('e1')?.term).toBe('Old term')

    mockPut.mockResolvedValue({
      ok: true,
      data: { data: makeIndexEntry('e1', 'New term') },
    })
    await store.updateIndexEntry('sys1', 'mod1', 'e1', {
      parent_id: null,
      term: 'New term',
      definition: 'A definition.',
      notes: '',
      relations: { rule_refs: [], see_also: [] },
    })

    await store.switchViewMode('release')
    await store.switchViewMode('draft')
    expect(store.indexEntriesById.get('e1')?.term).toBe('New term')
  })

  it('shows an amended Released rule after switching to Release', async () => {
    seedSystem()
    await seedDraft({ rules: [makeRule('r1', { content: 'draft<br>text' })] })
    await seedReleased({
      versionId: 'v1',
      rules: [makeSnapshot('r1', { content: 'old<br>text' })],
    })

    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry('v1', 0)
    selectSource(store, 'draft')
    await store.fetchRules('sys1', 'mod1')

    mockPatch.mockResolvedValue({ ok: true, data: { data: { revision: 1 } } })
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { system_id: 'sys1', modules: [makeManifestEntry('v1', 1)] } },
        })
      }
      return Promise.resolve({ ok: false, errors: {} })
    })

    const result = await store.amendReleasedRule('sys1', 'mod1', 'v1', 'snap-r1', 0, 'new\ncontent')
    expect(result.ok).toBe(true)

    await store.switchViewMode('release')
    expect(store.rulesById.get('r1')?.content).toBe('new\ncontent')
  })

  it('leaves a Released copy from another version to the sync', async () => {
    seedSystem()
    await seedDraft({ rules: [makeRule('r1')] })
    await seedReleased({
      versionId: 'v0',
      rules: [makeSnapshot('r1', { content: 'old<br>text' })],
    })

    const store = useContentStore()
    store.manifestByModule['mod1'] = makeManifestEntry('v1', 0)
    selectSource(store, 'draft')
    await store.fetchRules('sys1', 'mod1')

    mockPatch.mockResolvedValue({ ok: true, data: { data: { revision: 1 } } })
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1/manifest') {
        return Promise.resolve({
          ok: true,
          data: { data: { system_id: 'sys1', modules: [makeManifestEntry('v1', 1)] } },
        })
      }
      return Promise.resolve({ ok: false, errors: {} })
    })
    mockRequest.mockResolvedValue([makeSnapshot('r1', { content: 'old<br>text' })])

    await store.amendReleasedRule('sys1', 'mod1', 'v1', 'snap-r1', 0, 'new\ncontent')

    await store.switchViewMode('release')
    expect(store.rulesById.get('r1')?.content).toBe('old\ntext')
    const releasedUrls = mockRequest.mock.calls.map(([config]) =>
      String((config as { url: string }).url),
    )
    expect(releasedUrls).toContain('https://cdn.example.com/mod1/rules.json')
  })
})
