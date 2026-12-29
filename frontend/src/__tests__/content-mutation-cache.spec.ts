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
import { useReaderContextStore } from '@/stores/readerContext'
import { useOnline } from '@/composables/useOnline'
import {
  contentSource,
  makeIndexEntry,
  makeRule,
} from './helpers/fakeContentSource'
import type { Rule } from '@/types/domain'

type ContentStore = ReturnType<typeof useContentStore>

const bothSources = { 'content.view_draft': true, 'content.view_released': true }

async function seedSystem(): Promise<void> {
  await contentSource.seedSystem({ modules: [{ id: 'mod1', permissions: bothSources }] })
}

function makeSnapshot(id: string, overrides: Partial<Rule> = {}): Rule {
  return { ...makeRule(id), id: `snap-${id}`, rule_id: id, ...overrides }
}

/** Seed both saved sources and load Draft Rules through the store. */
async function seedLoadedDraft(options: {
  rules: Rule[]
  index?: unknown[]
  releasedRules: Rule[]
  versionId?: string
}): Promise<ContentStore> {
  await seedSystem()
  contentSource.seedSavedCopy({
    source: 'draft',
    kind: 'rules',
    items: options.rules,
  })
  if (options.index) {
    contentSource.seedSavedCopy({ source: 'draft', kind: 'index', items: options.index })
  }
  contentSource.seedSavedCopy({
    source: 'release',
    kind: 'rules',
    versionId: options.versionId ?? 'v1',
    items: options.releasedRules,
  })
  contentSource.seedManifest({ moduleId: 'mod1', versionId: options.versionId ?? 'v1' })
  const store = useContentStore()
  await store.fetchManifest('sys1')
  useReaderContextStore().setSourceMode('sys1', 'draft')
  store.initializeSourceMode()
  return store
}

describe('content mutations keep the saved copy current', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  it('shows a Draft rule edit after switching to Release and back, without a refetch', async () => {
    const store = await seedLoadedDraft({
      rules: [makeRule('r1', { title: 'Old title', content: 'old\ntext' })],
      releasedRules: [makeSnapshot('r1')],
    })
    await store.fetchRules('sys1', 'mod1')
    expect(store.rulesById.get('r1')?.title).toBe('Old title')

    const edited: Rule = makeRule('r1', { title: 'New title', content: 'new\ntext' })
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/rules/r1', {
      ok: true,
      data: { data: edited },
    })

    const result = await store.updateRule('sys1', 'mod1', 'r1', {
      number: '1.r1',
      title: 'New title',
      content: 'new\ntext',
      parent_id: null,
      sort_order: 0,
    })
    expect(result.ok).toBe(true)
    expect(contentSource.savedCopy('draft', 'rules')?.items[0]).toMatchObject({
      title: 'New title',
      content: 'new\ntext',
    })

    await store.switchViewMode('release')
    expect(store.rulesById.get('r1')?.title).toBe('Rule r1')

    await store.switchViewMode('draft')
    expect(store.rulesById.get('r1')?.title).toBe('New title')
    expect(store.rulesById.get('r1')?.content).toBe('new\ntext')

    // The edit came back from the saved copy, never from a Draft network read.
    expect(contentSource.draftReads('rules', 'mod1')).toBe(0)
  })

  it('normalizes CRLF Rule edits to LF in the request and mirrored Draft copies', async () => {
    const store = await seedLoadedDraft({
      rules: [makeRule('r1', { title: 'Old title', content: 'old\ntext' })],
      releasedRules: [makeSnapshot('r1')],
    })
    await store.fetchRules('sys1', 'mod1')
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/rules/r1', {
      ok: true,
      data: { data: makeRule('r1', { title: 'New title', content: 'line1\nline2' }) },
    })

    await store.updateRule('sys1', 'mod1', 'r1', {
      number: '1.r1',
      title: 'New title',
      content: 'line1\r\nline2',
      parent_id: null,
      sort_order: 0,
    })

    expect(contentSource.writes('put')[0]?.body).toMatchObject({ content: 'line1\nline2' })
    expect(store.rulesById.get('r1')?.content).toBe('line1\nline2')
    expect(contentSource.savedCopy('draft', 'rules')?.items[0]).toMatchObject({
      content: 'line1\nline2',
    })
  })

  it('does not change the displayed or saved Draft Rule when the write fails', async () => {
    const store = await seedLoadedDraft({
      rules: [makeRule('r1', { title: 'Old title', content: 'old\ntext' })],
      releasedRules: [makeSnapshot('r1')],
    })
    await store.fetchRules('sys1', 'mod1')
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/rules/r1', {
      ok: false,
      errors: { title: 'Title is required.' },
    })

    const result = await store.updateRule('sys1', 'mod1', 'r1', {
      number: '1.r1',
      title: '',
      content: 'new\ntext',
      parent_id: null,
      sort_order: 0,
    })

    expect(result).toEqual({ ok: false, errors: { title: 'Title is required.' } })
    expect(store.rulesById.get('r1')).toMatchObject({
      title: 'Old title',
      content: 'old\ntext',
    })
    expect(contentSource.savedCopy('draft', 'rules')?.items[0]).toMatchObject({
      title: 'Old title',
      content: 'old\ntext',
    })
  })

  it('keeps a Draft rule deletion and its re-parented children after switching away and back', async () => {
    const store = await seedLoadedDraft({
      rules: [
        makeRule('r1', { number: '1', title: 'Parent' }),
        makeRule('r2', { number: '1.1', title: 'Child', parent_id: 'r1' }),
        makeRule('r3', { number: '2', title: 'Sibling' }),
      ],
      releasedRules: [makeSnapshot('r1')],
    })
    await store.fetchRules('sys1', 'mod1')
    contentSource.respondTo('del', '/systems/sys1/modules/mod1/rules/r1', {
      ok: true,
      data: {},
    })

    await store.deleteRule('sys1', 'mod1', 'r1', 're_parent')

    await store.switchViewMode('release')
    await store.switchViewMode('draft')

    expect(store.rulesById.has('r1')).toBe(false)
    expect(store.rulesById.get('r2')?.parent_id).toBeNull()
    expect(store.rulesById.get('r3')?.title).toBe('Sibling')
    expect(
      ((contentSource.savedCopy('draft', 'rules')?.items ?? []) as Rule[]).map((rule) => ({
        id: rule.id,
        parent_id: rule.parent_id,
      })),
    ).toEqual([
      { id: 'r2', parent_id: null },
      { id: 'r3', parent_id: null },
    ])
  })

  it('keeps a recursive Draft delete identical in the reader and the saved copy after a source switch', async () => {
    const store = await seedLoadedDraft({
      rules: [
        makeRule('r1', { number: '1', title: 'Parent' }),
        makeRule('r2', { number: '1.1', title: 'Child', parent_id: 'r1' }),
        makeRule('r3', { number: '1.1.1', title: 'Grandchild', parent_id: 'r2' }),
        makeRule('r4', { number: '2', title: 'Sibling' }),
      ],
      releasedRules: [makeSnapshot('r4')],
    })
    await store.fetchRules('sys1', 'mod1')
    contentSource.respondTo('del', '/systems/sys1/modules/mod1/rules/r1', {
      ok: true,
      data: {},
    })

    await store.deleteRule('sys1', 'mod1', 'r1', 'recursive')

    // Read the loaded content through the public projection, not the module map.
    const loadedRules = (): { id: string; parent_id: string | null }[] =>
      [...store.rulesById.values()]
        .map(({ id, parent_id }) => ({ id, parent_id }))
        .sort((left, right) => left.id.localeCompare(right.id))

    const live = loadedRules()
    expect(live).toEqual([{ id: 'r4', parent_id: null }])
    expect(
      ((contentSource.savedCopy('draft', 'rules')?.items ?? []) as Rule[]).map((rule) => rule.id),
    ).toEqual(['r4'])

    await store.switchViewMode('release')
    await store.switchViewMode('draft')

    expect(loadedRules()).toEqual(live)
  })

  it('keeps the displayed Released Rule when a Draft delete runs from the Release view', async () => {
    const store = await seedLoadedDraft({
      rules: [makeRule('r1'), makeRule('r2')],
      releasedRules: [makeSnapshot('r1'), makeSnapshot('r2')],
    })
    await store.fetchRules('sys1', 'mod1')
    await store.switchViewMode('release')
    expect(store.rulesById.has('r1')).toBe(true)

    contentSource.respondTo('del', '/systems/sys1/modules/mod1/rules/r1', {
      ok: true,
      data: {},
    })
    await store.deleteRule('sys1', 'mod1', 'r1', 're_parent')

    // The displayed Released snapshot is not the source the write changed.
    expect(store.rulesById.has('r1')).toBe(true)
    expect(
      ((contentSource.savedCopy('draft', 'rules')?.items ?? []) as Rule[]).map((rule) => rule.id),
    ).toEqual(['r2'])

    await store.switchViewMode('draft')
    expect(store.rulesById.has('r1')).toBe(false)
    await store.switchViewMode('release')
    expect(store.rulesById.has('r1')).toBe(true)
  })

  it('shows a Draft index entry edit after switching away and back', async () => {
    const store = await seedLoadedDraft({
      rules: [makeRule('r1')],
      index: [makeIndexEntry('e1', { term: 'Old term' })],
      releasedRules: [makeSnapshot('r1')],
    })
    await store.fetchIndexEntries('sys1', 'mod1')
    expect(store.indexEntriesById.get('e1')?.term).toBe('Old term')

    contentSource.respondTo('put', '/systems/sys1/modules/mod1/index-entries/e1', {
      ok: true,
      data: { data: makeIndexEntry('e1', { term: 'New term' }) },
    })
    await store.updateIndexEntry('sys1', 'mod1', 'e1', {
      parent_id: null,
      term: 'New term',
      definition: 'A definition.',
      notes: '',
      rule_refs: [],
      see_also: [],
    })

    await store.switchViewMode('release')
    await store.switchViewMode('draft')
    expect(store.indexEntriesById.get('e1')?.term).toBe('New term')
  })

  it('shows an amended Released rule after switching to Release', async () => {
    const store = await seedLoadedDraft({
      rules: [makeRule('r1', { content: 'draft\ntext' })],
      releasedRules: [makeSnapshot('r1', { content: 'old\ntext' })],
    })
    await store.fetchRules('sys1', 'mod1')

    contentSource.seedManifest({ moduleId: 'mod1', versionId: 'v1', revision: 1 })
    contentSource.respondTo('patch', '/systems/sys1/modules/mod1/versions/v1/amend', {
      ok: true,
      data: { data: { revision: 1 } },
    })

    const result = await store.amendReleasedRule(
      'sys1',
      'mod1',
      'v1',
      'snap-r1',
      0,
      'new\ncontent',
    )
    expect(result.ok).toBe(true)
    expect(contentSource.savedCopy('release', 'rules')?.items[0]).toMatchObject({
      content: 'new\ncontent',
    })

    await store.switchViewMode('release')
    expect(store.rulesById.get('r1')?.content).toBe('new\ncontent')
  })

  it('updates the displayed Released rule immediately after an amendment', async () => {
    const store = await seedLoadedDraft({
      rules: [makeRule('r1', { content: 'draft\ntext' })],
      releasedRules: [makeSnapshot('r1', { content: 'old\ntext' })],
    })
    await store.switchViewMode('release')
    expect(store.rulesById.get('r1')?.content).toBe('old\ntext')

    contentSource.seedManifest({ moduleId: 'mod1', versionId: 'v1', revision: 1 })
    contentSource.respondTo('patch', '/systems/sys1/modules/mod1/versions/v1/amend', {
      ok: true,
      data: { data: { revision: 1 } },
    })

    const result = await store.amendReleasedRule(
      'sys1',
      'mod1',
      'v1',
      'snap-r1',
      0,
      'new\r\ncontent',
      'r1',
    )

    expect(result.ok).toBe(true)
    expect(store.rulesById.get('r1')?.content).toBe('new\ncontent')
    expect(contentSource.savedCopy('release', 'rules')?.items[0]).toMatchObject({
      content: 'new\ncontent',
    })
    expect(contentSource.writes('patch')[0]?.body).toMatchObject({
      content: { content: 'new\ncontent' },
    })
  })

  it('leaves a Released copy from another version to the sync', async () => {
    const store = await seedLoadedDraft({
      rules: [makeRule('r1')],
      releasedRules: [makeSnapshot('r1', { content: 'old\ntext' })],
      versionId: 'v0',
    })
    await store.fetchRules('sys1', 'mod1')

    contentSource.seedManifest({ moduleId: 'mod1', versionId: 'v1', revision: 1 })
    contentSource.seedReleasedKind({
      moduleId: 'mod1',
      kind: 'rules',
      items: [makeSnapshot('r1', { content: 'old\ntext' })],
    })
    contentSource.respondTo('patch', '/systems/sys1/modules/mod1/versions/v1/amend', {
      ok: true,
      data: { data: { revision: 1 } },
    })

    await store.amendReleasedRule('sys1', 'mod1', 'v1', 'snap-r1', 0, 'new\ncontent')

    expect(contentSource.savedCopy('release', 'rules')?.items[0]).toMatchObject({
      content: 'old\ntext',
    })
    await store.switchViewMode('release')
    expect(store.rulesById.get('r1')?.content).toBe('old\ntext')
    expect(contentSource.releasedReads('rules', 'mod1')).toBe(1)
  })
})
