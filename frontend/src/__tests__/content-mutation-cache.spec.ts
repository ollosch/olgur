import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => (await import('./helpers/fakeContentSourceMocks')).useApiMock())

vi.mock('@/lib/http', async (importOriginal) => (await import('./helpers/fakeContentSourceMocks')).httpRequestMock(importOriginal))

vi.mock('@/stores/cacheStore', async () => (await import('./helpers/fakeContentSourceMocks')).cacheStoreMock())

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

/** Seed both saved sources and open Draft through the public selection path. */
async function seedLoadedDraft(options: {
  rules: Rule[]
  index?: unknown[]
  releasedRules: Rule[]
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
    versionId: 'v1',
    items: options.releasedRules,
  })
  contentSource.seedManifest({ moduleId: 'mod1', versionId: 'v1' })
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

  it('keeps Draft rule and index edits after switching away and back without a refetch', async () => {
    const store = await seedLoadedDraft({
      rules: [makeRule('r1', { title: 'Old title', content: 'old\ntext' })],
      index: [makeIndexEntry('e1', { term: 'Old term' })],
      releasedRules: [makeSnapshot('r1')],
    })
    await store.fetchRules('sys1', 'mod1')
    await store.fetchIndexEntries('sys1', 'mod1')
    expect(store.rulesById.get('r1')?.title).toBe('Old title')

    const edited: Rule = makeRule('r1', { title: 'New title', content: 'new\ntext' })
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/rules/r1', {
      ok: true,
      data: { data: edited },
    })
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/index-entries/e1', {
      ok: true,
      data: { data: makeIndexEntry('e1', { term: 'New term' }) },
    })

    const ruleResult = await store.updateRule('sys1', 'mod1', 'r1', {
      number: '1.r1',
      title: 'New title',
      content: 'new\ntext',
      parent_id: null,
      sort_order: 0,
    })
    await store.updateIndexEntry('sys1', 'mod1', 'e1', {
      parent_id: null,
      term: 'New term',
      definition: 'A definition.',
      notes: '',
      rule_refs: [],
      see_also: [],
    })
    expect(ruleResult.ok).toBe(true)
    expect(contentSource.savedCopy('draft', 'rules')?.items[0]).toMatchObject({
      title: 'New title',
      content: 'new\ntext',
    })
    expect(contentSource.savedCopy('draft', 'index')?.items[0]).toMatchObject({ term: 'New term' })

    await store.switchViewMode('release')
    expect(store.rulesById.get('r1')?.title).toBe('Rule r1')

    await store.switchViewMode('draft')
    expect(store.rulesById.get('r1')?.title).toBe('New title')
    expect(store.rulesById.get('r1')?.content).toBe('new\ntext')
    expect(store.indexEntriesById.get('e1')?.term).toBe('New term')

    // The edits came back from the saved copy, never from a Draft network read.
    expect(contentSource.draftReads('rules', 'mod1')).toBe(0)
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

  it('keeps a created Draft Rule in the loaded and saved content after switching away and back', async () => {
    const store = await seedLoadedDraft({
      rules: [makeRule('r1', { number: '1', title: 'Root' })],
      releasedRules: [makeSnapshot('r1')],
    })
    await store.fetchRules('sys1', 'mod1')
    const created = makeRule('r2', {
      number: '1.1',
      title: 'Created child',
      content: 'new\ntext',
      parent_id: 'r1',
      sort_order: 2,
    })
    contentSource.respondTo('post', '/systems/sys1/modules/mod1/rules', {
      ok: true,
      data: { data: created },
    })

    const result = await store.createRule('sys1', 'mod1', {
      number: '1.1',
      title: 'Created child',
      content: 'new\r\ntext',
      parent_id: 'r1',
      sort_order: 2,
    })

    expect(result.ok).toBe(true)
    expect(contentSource.writes('post')[0]?.body).toEqual({
      number: '1.1',
      title: 'Created child',
      content: 'new\ntext',
      parent_id: 'r1',
      sort_order: 2,
    })
    expect(store.rulesById.get('r2')).toMatchObject({
      parent_id: 'r1',
      title: 'Created child',
      content: 'new\ntext',
    })

    await store.switchViewMode('release')
    expect(store.rulesById.has('r2')).toBe(false)

    await store.switchViewMode('draft')
    expect(store.rulesById.get('r2')?.title).toBe('Created child')
    expect(
      ((contentSource.savedCopy('draft', 'rules')?.items ?? []) as Rule[]).map((rule) => rule.id),
    ).toEqual(['r1', 'r2'])
    expect(contentSource.draftReads('rules', 'mod1')).toBe(0)
  })

  it('adds a created Draft Rule only to the saved copy while Released content is displayed', async () => {
    const store = await seedLoadedDraft({
      rules: [makeRule('r1')],
      releasedRules: [makeSnapshot('r1')],
    })
    await store.switchViewMode('release')
    const created = makeRule('r2', { number: '2', title: 'New root' })
    contentSource.respondTo('post', '/systems/sys1/modules/mod1/rules', {
      ok: true,
      data: { data: created },
    })

    await store.createRule('sys1', 'mod1', {
      number: '2',
      title: 'New root',
      content: 'body',
      parent_id: null,
      sort_order: 1,
    })

    expect(store.rulesById.has('r2')).toBe(false)
    expect(
      ((contentSource.savedCopy('draft', 'rules')?.items ?? []) as Rule[]).map((rule) => rule.id),
    ).toEqual(['r1', 'r2'])

    await store.switchViewMode('draft')
    expect(store.rulesById.has('r2')).toBe(true)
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

  it('updates the displayed Released rule and saved copy immediately after an amendment', async () => {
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
      'new\ncontent',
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
})
