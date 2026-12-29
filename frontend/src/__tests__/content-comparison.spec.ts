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

import { isRuleComparisonIdentical, useContentStore } from '@/stores/content'
import { useReaderSessionStore } from '@/stores/readerSession'
import { useSystemStore } from '@/stores/system'
import {
  contentSource,
  makeManifestEntry as sharedManifestEntry,
  makeRule,
} from './helpers/fakeContentSource'
import type { ModulePermissions, Rule } from '@/types/domain'

type ContentStore = ReturnType<typeof useContentStore>

async function seedModule(permissions: Partial<ModulePermissions> = {}): Promise<void> {
  await contentSource.seedSystem({ modules: [{ id: 'mod1', permissions }] })
}

async function installManifest(
  store: ContentStore,
  options: { versionId?: string; revision?: number } = {},
): Promise<void> {
  contentSource.seedManifest({ moduleId: 'mod1', ...options })
  await store.fetchManifest('sys1')
}

/** A raw released snapshot: snapshot `id` differs from the stable `rule_id`. */
function makeSnapshot(overrides: Partial<Rule> = {}): Rule {
  return makeRule('snap1', { id: 'snap1', rule_id: 'rule1', ...overrides })
}

function seedReleasedSnapshot(items: Rule[], versionId = 'v1'): void {
  contentSource.seedSavedCopy({ source: 'release', kind: 'rules', versionId, items })
}

const draftRulesUrl = '/systems/sys1/modules/mod1/rules'

describe('useContentStore — fetchRuleComparison', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
  })

  it('reads a matching cached Released snapshot and captures its id and revision', async () => {
    await seedModule({ 'content.view_released': true })
    const contentStore = useContentStore()
    await installManifest(contentStore, { versionId: 'v1', revision: 3 })
    seedReleasedSnapshot([makeSnapshot({ content: 'line1\nline2' })])

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison).toEqual({
      released: { snapshotId: 'snap1', content: 'line1\nline2' },
      draft: null,
      expectedRevision: 3,
    })
    expect(contentSource.releasedReads('rules', 'mod1')).toBe(0)
  })

  it('leaves legacy <br> literal in the Released comparison content', async () => {
    await seedModule({ 'content.view_released': true })
    const contentStore = useContentStore()
    await installManifest(contentStore, { versionId: 'v1', revision: 3 })
    seedReleasedSnapshot([makeSnapshot({ content: 'line1<br>line2' })])

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison?.released.content).toBe('line1<br>line2')
  })

  it('falls through to the manifest URL when the cached Released version differs', async () => {
    await seedModule({ 'content.view_released': true })
    const contentStore = useContentStore()
    await installManifest(contentStore, { versionId: 'v2' })
    seedReleasedSnapshot([makeSnapshot({ id: 'snap-stale', content: 'stale text' })], 'v1')
    contentSource.seedReleasedKind({
      moduleId: 'mod1',
      kind: 'rules',
      items: [makeSnapshot({ id: 'snap-fresh', content: 'fresh\ntext' })],
    })

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(contentSource.releasedReads('rules', 'mod1')).toBe(1)
    const manifestUrl = sharedManifestEntry('mod1').content.rules
    expect(contentSource.calls.request[contentSource.calls.request.length - 1]?.url).toBe(
      manifestUrl,
    )
    expect(comparison?.released).toEqual({
      snapshotId: 'snap-fresh',
      content: 'fresh\ntext',
    })
  })

  it('reads a version-matched device copy for a device-only Module without fetching', async () => {
    await seedModule({ 'content.view_released': true })
    useSystemStore().deviceOnlyModuleIds = new Set(['mod1'])
    const contentStore = useContentStore()
    contentSource.seedCachedManifest({ moduleId: 'mod1' })
    await installManifest(contentStore)
    seedReleasedSnapshot([makeSnapshot()])

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison?.released.snapshotId).toBe('snap1')
    expect(contentSource.releasedReads('rules', 'mod1')).toBe(0)
  })

  it('never fetches a device-only Module whose device copy is from another version', async () => {
    await seedModule({ 'content.view_released': true })
    useSystemStore().deviceOnlyModuleIds = new Set(['mod1'])
    const contentStore = useContentStore()
    contentSource.seedCachedManifest({ moduleId: 'mod1', versionId: 'v2' })
    await installManifest(contentStore, { versionId: 'v2' })
    seedReleasedSnapshot([makeSnapshot({ id: 'snap-stale' })], 'v1')
    contentSource.seedReleasedKind({
      moduleId: 'mod1',
      kind: 'rules',
      items: [makeSnapshot({ id: 'snap-fresh' })],
    })

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(contentSource.releasedReads('rules', 'mod1')).toBe(0)
    expect(comparison).toBeNull()
  })

  it('does not compare a saved Released copy the account may not read', async () => {
    await seedModule({ 'content.view_draft': true })
    const contentStore = useContentStore()
    await installManifest(contentStore)
    seedReleasedSnapshot([makeSnapshot()])

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison).toBeNull()
    expect(contentSource.releasedReads('rules', 'mod1')).toBe(0)
  })

  it('reads the draft Rule from the cached Draft rules before the network', async () => {
    await seedModule({ 'content.view_released': true, 'content.view_draft': true })
    const contentStore = useContentStore()
    await installManifest(contentStore)
    seedReleasedSnapshot([makeSnapshot()])
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'rules',
      items: [makeRule('rule1', { content: 'draft\ntext' })],
    })

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison?.draft?.content).toBe('draft\ntext')
    expect(comparison?.draft?.rule.id).toBe('rule1')
    expect(contentSource.getReads(draftRulesUrl)).toBe(0)
  })

  it('reads a permitted draft Rule from the network when no Draft copy is cached', async () => {
    await seedModule({ 'content.view_released': true, 'content.view_draft': true })
    const contentStore = useContentStore()
    await installManifest(contentStore)
    seedReleasedSnapshot([makeSnapshot()])
    contentSource.seedDraftKind({
      moduleId: 'mod1',
      kind: 'rules',
      items: [makeRule('rule1', { content: 'draft\ndraft' })],
    })

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(contentSource.getReads(draftRulesUrl)).toBe(1)
    expect(comparison?.draft?.content).toBe('draft\ndraft')
  })

  it('returns null when the manifest has no Released content', async () => {
    await seedModule({ 'content.view_released': true })

    const comparison = await useContentStore().fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison).toBeNull()
  })

  it('returns null when the Released snapshot cannot be read from the network', async () => {
    await seedModule({ 'content.view_released': true })
    const contentStore = useContentStore()
    await installManifest(contentStore)
    contentSource.failReleased('mod1', 'rules')

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison).toBeNull()
  })

  it('returns null when the Released snapshot does not carry the stable rule id', async () => {
    await seedModule({ 'content.view_released': true })
    const contentStore = useContentStore()
    await installManifest(contentStore)
    seedReleasedSnapshot([makeSnapshot()])

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'other-rule')

    expect(comparison).toBeNull()
  })

  it('never uses the displayed Rule as a draft Rule fallback in Release mode', async () => {
    await seedModule({ 'content.view_released': true })
    const contentStore = useContentStore()
    await installManifest(contentStore)
    seedReleasedSnapshot([makeSnapshot({ content: 'displayed released text' })])
    await contentStore.fetchRules('sys1', 'mod1')

    const comparison = await contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')

    expect(comparison?.draft).toBeNull()
    expect(contentSource.getReads(draftRulesUrl)).toBe(0)
  })

  it('reports whether Released and draft content are identical', () => {
    expect(
      isRuleComparisonIdentical({
        released: { snapshotId: 'snap1', content: ' same text ' },
        draft: { rule: makeRule('rule1'), content: 'same text' },
        expectedRevision: 0,
      }),
    ).toBe(true)

    expect(
      isRuleComparisonIdentical({
        released: { snapshotId: 'snap1', content: 'released' },
        draft: { rule: makeRule('rule1'), content: 'draft' },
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
    await seedModule({ 'content.view_released': true })
    const contentStore = useContentStore()
    await installManifest(contentStore)
    seedReleasedSnapshot([makeSnapshot()])
    const deferred = contentSource.deferSavedReads({ source: 'release', kind: 'rules' })

    const controller = new AbortController()
    const comparison = contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1', {
      signal: controller.signal,
    })
    controller.abort()
    await vi.waitFor(() => expect(deferred.pending).toHaveLength(1))
    deferred.resolve(0)

    expect(await comparison).toBeNull()
  })

  it('drops a late cached Released read when the reader session is superseded', async () => {
    await seedModule({ 'content.view_released': true })
    const contentStore = useContentStore()
    const sessionStore = useReaderSessionStore()
    await installManifest(contentStore)
    seedReleasedSnapshot([makeSnapshot()])
    const deferred = contentSource.deferSavedReads({ source: 'release', kind: 'rules' })

    const comparison = contentStore.fetchRuleComparison('sys1', 'mod1', 'rule1')
    await vi.waitFor(() => expect(deferred.pending).toHaveLength(1))
    sessionStore.open('sys1')
    deferred.resolve(0)

    expect(await comparison).toBeNull()
  })
})
