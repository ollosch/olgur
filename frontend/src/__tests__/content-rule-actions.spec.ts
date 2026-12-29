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
import { contentSource, makeIndexEntry, makeRule } from './helpers/fakeContentSource'
import type { BrokenReference } from '@/types/domain'

function makeBrokenReference(overrides: Partial<BrokenReference> = {}): BrokenReference {
  return {
    module: 'core',
    location: '1.1',
    kind: 'rule',
    reference: '{{L:9.9}}',
    reason: 'unknown_number',
    ...overrides,
  }
}

/** Seed a Module whose Draft content is readable and load Rules through the store. */
async function seedDraftRules(rules: ReturnType<typeof makeRule>[]): Promise<void> {
  await contentSource.seedSystem({
    modules: [{ id: 'mod1', permissions: { 'content.view_draft': true } }],
  })
  contentSource.seedSavedCopy({ source: 'draft', kind: 'rules', items: rules })
  contentSource.seedManifest({ moduleId: 'mod1' })
  await useContentStore().fetchManifest('sys1')
  await useContentStore().fetchRules('sys1', 'mod1')
}

describe('content store rule actions', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
  })

  describe('amendReleasedRule', () => {
    it('amends the latest released snapshot and refreshes the manifest', async () => {
      await contentSource.seedSystem({
        modules: [{ id: 'mod1', permissions: { 'content.view_draft': true } }],
      })
      contentSource.seedManifest({ moduleId: 'mod1' })
      contentSource.respondTo('patch', '/systems/sys1/modules/mod1/versions/v1/amend', {
        ok: true,
        data: { data: { revision: 4 } },
      })

      const result = await useContentStore().amendReleasedRule(
        'sys1',
        'mod1',
        'v1',
        'snap1',
        3,
        'Corrected content',
      )

      expect(contentSource.writes('patch')).toEqual([
        {
          method: 'patch',
          url: '/systems/sys1/modules/mod1/versions/v1/amend',
          body: {
            entity_type: 'rule',
            entity_id: 'snap1',
            expected_revision: 3,
            content: { content: 'Corrected content' },
          },
        },
      ])
      expect(contentSource.manifestReads()).toBe(1)
      expect(result).toEqual({ ok: true, data: { revision: 4 } })
    })

    it('does not amend while offline or signed out', async () => {
      await contentSource.seedSystem({
        modules: [{ id: 'mod1', permissions: { 'content.view_draft': true } }],
      })
      useContentStore().setLocalReader(true)

      const result = await useContentStore().amendReleasedRule(
        'sys1',
        'mod1',
        'v1',
        'snap1',
        3,
        'Corrected content',
      )

      expect(contentSource.writes('patch')).toEqual([])
      expect(result).toEqual({
        ok: false,
        errors: { form: 'Sign in and reconnect to save changes.' },
      })
    })
  })

  describe('updateRule', () => {
    it('sends the full Rule body and applies the saved server response', async () => {
      await seedDraftRules([
        makeRule('r1', { number: '1.r1', title: 'Old title', content: 'old<br>text' }),
      ])
      contentSource.respondTo('put', '/systems/sys1/modules/mod1/rules/r1', {
        ok: true,
        data: { data: makeRule('r1', { title: 'New title', content: 'new<br>text' }) },
      })

      const result = await useContentStore().updateRule('sys1', 'mod1', 'r1', {
        number: '1.r1',
        title: 'New title',
        content: 'new\ntext',
        parent_id: null,
        sort_order: 0,
      })

      expect(contentSource.writes('put')).toEqual([
        {
          method: 'put',
          url: '/systems/sys1/modules/mod1/rules/r1',
          body: {
            number: '1.r1',
            title: 'New title',
            content: 'new\ntext',
            parent_id: null,
            sort_order: 0,
          },
        },
      ])
      expect(result).toMatchObject({
        ok: true,
        data: { title: 'New title', content: 'new\ntext' },
      })
      expect(useContentStore().rulesById.get('r1')).toMatchObject({
        title: 'New title',
        content: 'new\ntext',
      })
    })

    it('does not request, mutate live content, or patch the saved copy when rejected', async () => {
      await seedDraftRules([makeRule('r1', { title: 'Old title' })])
      contentSource.respondTo('put', '/systems/sys1/modules/mod1/rules/r1', {
        ok: false,
        errors: { title: 'Title is required.' },
      })

      const result = await useContentStore().updateRule('sys1', 'mod1', 'r1', {
        number: '1.r1',
        title: '',
        content: 'text',
        parent_id: null,
        sort_order: 0,
      })

      expect(result).toEqual({ ok: false, errors: { title: 'Title is required.' } })
      expect(useContentStore().rulesById.get('r1')?.title).toBe('Old title')
      expect(
        ((contentSource.savedCopy('draft', 'rules')?.items ?? []) as ReturnType<typeof makeRule>[])[0]
          ?.title,
      ).toBe('Old title')
    })
  })

  describe('updateIndexEntry', () => {
    it('does not request or patch content while offline or signed out', async () => {
      await contentSource.seedSystem({
        modules: [{ id: 'mod1', permissions: { 'content.view_draft': true } }],
      })
      contentSource.seedSavedCopy({
        source: 'draft',
        kind: 'index',
        items: [makeIndexEntry('e1', { term: 'Old term' })],
      })
      await useContentStore().fetchIndexEntries('sys1', 'mod1')
      useContentStore().setLocalReader(true)

      const result = await useContentStore().updateIndexEntry('sys1', 'mod1', 'e1', {
        term: 'New term',
        definition: 'A definition.',
        notes: '',
        parent_id: null,
        rule_refs: [],
        see_also: [],
      })

      expect(result).toEqual({
        ok: false,
        errors: { form: 'Sign in and reconnect to edit this content.' },
      })
      expect(contentSource.writes('put')).toEqual([])
      expect(useContentStore().indexEntriesById.get('e1')?.term).toBe('Old term')
    })
  })

  describe('deleteRule', () => {
    it('re_parents direct children when deleting in re_parent mode', async () => {
      await seedDraftRules([
        makeRule('r1', { module_id: 'mod1', parent_id: null }),
        makeRule('r2', { module_id: 'mod1', parent_id: 'r1' }),
      ])
      contentSource.respondTo('del', '/systems/sys1/modules/mod1/rules/r1', {
        ok: true,
        data: undefined,
      })

      const result = await useContentStore().deleteRule('sys1', 'mod1', 'r1', 're_parent')

      expect(contentSource.writes('del')).toEqual([
        { method: 'del', url: '/systems/sys1/modules/mod1/rules/r1', body: { mode: 're_parent' } },
      ])
      expect(result.ok).toBe(true)
      expect(useContentStore().rootRulesFor('mod1').map((rule) => rule.id)).toEqual(['r2'])
      expect(useContentStore().rulesById.get('r2')?.parent_id).toBeNull()
    })

    it('removes the whole subtree in recursive mode', async () => {
      await seedDraftRules([
        makeRule('r1', { module_id: 'mod1', parent_id: null }),
        makeRule('r2', { module_id: 'mod1', parent_id: 'r1' }),
        makeRule('r3', { module_id: 'mod1', parent_id: 'r2' }),
      ])
      contentSource.respondTo('del', '/systems/sys1/modules/mod1/rules/r1', {
        ok: true,
        data: undefined,
      })

      await useContentStore().deleteRule('sys1', 'mod1', 'r1', 'recursive')

      expect(contentSource.writes('del')).toEqual([
        { method: 'del', url: '/systems/sys1/modules/mod1/rules/r1', body: { mode: 'recursive' } },
      ])
      expect(useContentStore().rulesById.size).toBe(0)
      expect(useContentStore().rootRulesFor('mod1')).toEqual([])
    })
  })

  describe('fetchLint', () => {
    it('returns the broken reference list', async () => {
      await contentSource.seedSystem({
        modules: [{ id: 'mod1', permissions: { 'content.view_draft': true } }],
      })

      const broken = makeBrokenReference()
      contentSource.respondTo('get', '/systems/sys1/lint', { ok: true, data: { data: [broken] } })

      const result = await useContentStore().fetchLint('sys1')

      expect(contentSource.getReads('/systems/sys1/lint')).toBe(1)
      expect(result).toEqual({ ok: true, data: [broken] })
    })
  })
})
