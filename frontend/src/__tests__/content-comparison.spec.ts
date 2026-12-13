import { describe, it, expect, vi, beforeEach } from 'vitest'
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

// ─── Mock the cache store source read ────────────────────────────────────────
const { mockGetCachedSourceContent } = vi.hoisted(() => ({
  mockGetCachedSourceContent: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => ({
    getCachedSourceContent: mockGetCachedSourceContent,
  })),
}))

import { isRuleComparisonIdentical, useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import { useReaderSessionStore } from '@/stores/readerSession'
import type { CachedSourceContent } from '@/stores/cacheStore'
import type { System, Module, ModulePermissions, ManifestEntry, Rule } from '@/types/domain'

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

function makeModule(id: string, permissions: ModulePermissions = makePermissions()): Module {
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
    permissions,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function seedModule(permissions: ModulePermissions = makePermissions()): void {
  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem('sys1')
  systemStore.modulesBySystem['sys1'] = [makeModule('mod1', permissions)]
}

function makeManifestEntry(
  moduleId: string,
  versionId = 'v1',
  revision = 0,
): ManifestEntry & { content: NonNullable<ManifestEntry['content']> } {
  return {
    module_id: moduleId,
    version_id: versionId,
    version_string: '1.0',
    released_at: '2024-01-01T00:00:00Z',
    revision,
    content: {
      rules: `https://cdn.example.com/${moduleId}/rules.json`,
      index: `https://cdn.example.com/${moduleId}/index.json`,
      'game-data': `https://cdn.example.com/${moduleId}/game-data.json`,
    },
  }
}

function makeRule(overrides: Partial<Rule> = {}): Rule {
  return {
    id: 'rule1',
    module_id: 'mod1',
    parent_id: null,
    number: '1.1',
    title: 'Rule',
    content: 'text',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

/** A raw released snapshot: snapshot `id` differs from the stable `rule_id`. */
function makeSnapshot(overrides: Partial<Rule> = {}): Rule {
  return makeRule({ id: 'snap1', rule_id: 'rule1', ...overrides })
}

function cachedRelease(items: Rule[], versionId = 'v1'): CachedSourceContent<Rule> {
  return { source: 'release', items, versionId, cachedAt: null }
}

function cachedDraft(items: Rule[]): CachedSourceContent<Rule> {
  return { source: 'draft', items, versionId: null, cachedAt: Date.now() }
}

// ─────────────────────────────────────────────────────────────────────────────

describe('useContentStore — fetchRuleComparison', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockGet.mockResolvedValue({ ok: true, data: { data: [] } })
    mockRequest.mockReset()
    mockGetCachedSourceContent.mockReset()
    mockGetCachedSourceContent.mockResolvedValue(undefined)
  })

  it('reads a matching cached Released snapshot and captures its id and revision', async () => {
    seedModule(makePermissions({ 'content.view_released': true }))
    const contentStore = useContentStore()
    contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1', 'v1', 3)

    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string) => {
        if (source !== 'release') return Promise.resolve(undefined)
        return Promise.resolve(cachedRelease([makeSnapshot({ content: 'line1<br>line2' })]))
      },
    )

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison).toEqual({
      released: { snapshotId: 'snap1', content: 'line1\nline2' },
      draft: null,
      expectedRevision: 3,
    })
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('falls through to the manifest URL when the cached Released version differs', async () => {
    seedModule(makePermissions({ 'content.view_released': true }))
    const contentStore = useContentStore()
    const entry = makeManifestEntry('mod1', 'v2')
    contentStore.manifestByModule['mod1'] = entry

    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string) => {
        if (source !== 'release') return Promise.resolve(undefined)
        return Promise.resolve(
          cachedRelease([makeSnapshot({ id: 'snap-stale', content: 'stale text' })], 'v1'),
        )
      },
    )
    mockRequest.mockResolvedValue([makeSnapshot({ id: 'snap-fresh', content: 'fresh<br>text' })])

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(mockRequest).toHaveBeenCalledWith({
      method: 'GET',
      url: entry.content.rules,
      signal: expect.any(AbortSignal),
    })
    expect(comparison?.released).toEqual({
      snapshotId: 'snap-fresh',
      content: 'fresh\ntext',
    })
  })

  it('reads a version-matched device copy for a device-only Module without fetching', async () => {
    seedModule(makePermissions({ 'content.view_released': true }))
    useSystemStore().deviceOnlyModuleIds = new Set(['mod1'])
    const contentStore = useContentStore()
    contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')
    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string) =>
        Promise.resolve(source === 'release' ? cachedRelease([makeSnapshot()]) : undefined),
    )

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison?.released.snapshotId).toBe('snap1')
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('never fetches a device-only Module whose device copy is from another version', async () => {
    seedModule(makePermissions({ 'content.view_released': true }))
    useSystemStore().deviceOnlyModuleIds = new Set(['mod1'])
    const contentStore = useContentStore()
    contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1', 'v2')
    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string) =>
        Promise.resolve(
          source === 'release'
            ? cachedRelease([makeSnapshot({ id: 'snap-stale' })], 'v1')
            : undefined,
        ),
    )
    mockRequest.mockResolvedValue([makeSnapshot({ id: 'snap-fresh' })])

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(mockRequest).not.toHaveBeenCalled()
    expect(comparison).toBeNull()
  })

  it('does not compare a saved Released copy the account may not read', async () => {
    seedModule(makePermissions({ 'content.view_draft': true }))
    const contentStore = useContentStore()
    contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')
    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string) =>
        Promise.resolve(source === 'release' ? cachedRelease([makeSnapshot()]) : undefined),
    )

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison).toBeNull()
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('reads the draft Rule from the cached Draft rules before the network', async () => {
    seedModule(makePermissions({ 'content.view_released': true, 'content.view_draft': true }))
    const contentStore = useContentStore()
    contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string) => {
        if (source === 'release') {
          return Promise.resolve(cachedRelease([makeSnapshot()]))
        }
        return Promise.resolve(cachedDraft([makeRule({ content: 'draft<br>text' })]))
      },
    )

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison?.draft?.content).toBe('draft\ntext')
    expect(comparison?.draft?.rule.id).toBe('rule1')
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('reads a permitted draft Rule from the network when no Draft copy is cached', async () => {
    seedModule(makePermissions({ 'content.view_released': true, 'content.view_draft': true }))
    const contentStore = useContentStore()
    contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string) => {
        if (source === 'release') {
          return Promise.resolve(cachedRelease([makeSnapshot()]))
        }
        return Promise.resolve(undefined)
      },
    )
    mockGet.mockResolvedValue({
      ok: true,
      data: { data: [makeRule({ content: 'draft<br>draft' })] },
    })

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(mockGet).toHaveBeenCalledWith('/systems/sys1/modules/mod1/rules', {
      signal: expect.any(AbortSignal),
    })
    expect(comparison?.draft?.content).toBe('draft\ndraft')
  })

  it('returns null when the manifest has no Released content', async () => {
    seedModule(makePermissions({ 'content.view_released': true }))
    const contentStore = useContentStore()

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison).toBeNull()
  })

  it('returns null when the Released snapshot cannot be read from the network', async () => {
    seedModule(makePermissions({ 'content.view_released': true }))
    const contentStore = useContentStore()
    contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')
    mockRequest.mockRejectedValue(new Error('Network error'))

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison).toBeNull()
  })

  it('returns null when the Released snapshot does not carry the stable rule id', async () => {
    seedModule(makePermissions({ 'content.view_released': true }))
    const contentStore = useContentStore()
    contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')
    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string) =>
        Promise.resolve(source === 'release' ? cachedRelease([makeSnapshot()]) : undefined),
    )

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'other-rule')

    expect(comparison).toBeNull()
  })

  it('never uses the displayed Rule as a draft Rule fallback in Release mode', async () => {
    seedModule(makePermissions({ 'content.view_released': true }))
    const contentStore = useContentStore()
    contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')
    contentStore.rulesByModule['mod1'] = [
      makeRule({ id: 'rule1', content: 'displayed released text' }),
    ]
    mockGetCachedSourceContent.mockImplementation(
      (_systemId: string, _moduleId: string, source: string) =>
        Promise.resolve(source === 'release' ? cachedRelease([makeSnapshot()]) : undefined),
    )

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison?.draft).toBeNull()
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('reports whether Released and draft content are identical', () => {
    expect(
      isRuleComparisonIdentical({
        released: { snapshotId: 'snap1', content: ' same text ' },
        draft: { rule: makeRule(), content: 'same text' },
        expectedRevision: 0,
      }),
    ).toBe(true)

    expect(
      isRuleComparisonIdentical({
        released: { snapshotId: 'snap1', content: 'released' },
        draft: { rule: makeRule(), content: 'draft' },
        expectedRevision: 0,
      }),
    ).toBe(false)

    expect(
      isRuleComparisonIdentical({
        released: { snapshotId: 'snap1', content: 'released' },
        draft: null,
        expectedRevision: 0,
      }),
    ).toBe(false)
  })

  it('drops a late cached Released read when the caller cancels', async () => {
    seedModule(makePermissions({ 'content.view_released': true }))
    const contentStore = useContentStore()
    contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

    let resolveRead: (value: CachedSourceContent<Rule> | undefined) => void = () => undefined
    mockGetCachedSourceContent.mockReturnValue(
      new Promise<CachedSourceContent<Rule> | undefined>((resolve) => {
        resolveRead = resolve
      }),
    )

    const controller = new AbortController()
    const comparison = contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1', {
      signal: controller.signal,
    })
    controller.abort()
    resolveRead(cachedRelease([makeSnapshot()]))

    expect(await comparison).toBeNull()
  })

  it('drops a late cached Released read when the reader session is superseded', async () => {
    seedModule(makePermissions({ 'content.view_released': true }))
    const contentStore = useContentStore()
    const sessionStore = useReaderSessionStore()
    contentStore.manifestByModule['mod1'] = makeManifestEntry('mod1')

    let resolveRead: (value: CachedSourceContent<Rule> | undefined) => void = () => undefined
    mockGetCachedSourceContent.mockReturnValue(
      new Promise<CachedSourceContent<Rule> | undefined>((resolve) => {
        resolveRead = resolve
      }),
    )

    const comparison = contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')
    sessionStore.open('sys1')
    resolveRead(cachedRelease([makeSnapshot()]))

    expect(await comparison).toBeNull()
  })
})
