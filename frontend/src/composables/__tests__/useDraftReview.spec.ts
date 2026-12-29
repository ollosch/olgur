import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

const mockGet = vi.fn()
const mockPatch = vi.fn()

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    patch: mockPatch,
    loading: ref(false),
  })),
}))

import { useDraftReview } from '@/composables/useDraftReview'
import { useContentStore } from '@/stores/content'
import type { ModuleDraftChange } from '@/types/domain'

function makeChange(overrides: Partial<ModuleDraftChange> = {}): ModuleDraftChange {
  return {
    id: 'change1',
    module_id: 'mod1',
    module_version_id: null,
    entity_type: 'rule',
    entity_id: 'rule1',
    change_type: 'update',
    classification: 'semantic',
    content_before: { title: 'Old title', content: 'Old content' },
    content_after: { title: 'New title', content: 'New content' },
    changed_by: 'user1',
    changed_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeReviewPage(
  data: ModuleDraftChange[],
  revision = 1,
  meta: Partial<{ current_page: number; last_page: number; per_page: number; total: number }> = {},
  next: string | null = null,
) {
  return {
    data,
    links: { first: null, last: null, prev: null, next },
    meta: {
      current_page: 1,
      last_page: 1,
      per_page: 100,
      total: data.length,
      ...meta,
    },
    draft_revision: revision,
  }
}

function reviewResponse(data: ModuleDraftChange[], revision = 1) {
  return { ok: true, data: makeReviewPage(data, revision) }
}

describe('useDraftReview', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockPatch.mockReset()
  })

  describe('load', () => {
    it('loads pending changes and the draft revision', async () => {
      mockGet.mockResolvedValue(reviewResponse([makeChange()], 7))

      const review = useDraftReview('sys1', 'mod1')
      await review.load()

      expect(mockGet).toHaveBeenCalledWith('/systems/sys1/modules/mod1/draft-changes?pending=1')
      expect(review.changes.value).toHaveLength(1)
      expect(review.draftRevision.value).toBe(7)
      expect(review.error.value).toBeNull()
    })

    it('follows every page of pending changes and keeps draft_revision', async () => {
      mockGet
        .mockResolvedValueOnce({
          ok: true,
          data: makeReviewPage(
            [makeChange({ id: 'c1' }), makeChange({ id: 'c2' })],
            9,
            { current_page: 1, last_page: 2, per_page: 2, total: 3 },
            '/systems/sys1/modules/mod1/draft-changes?pending=1&page=2',
          ),
        })
        .mockResolvedValueOnce({
          ok: true,
          data: makeReviewPage(
            [makeChange({ id: 'c3' })],
            9,
            { current_page: 2, last_page: 2, per_page: 2, total: 3 },
            null,
          ),
        })

      const review = useDraftReview('sys1', 'mod1')
      await review.load()

      expect(mockGet).toHaveBeenNthCalledWith(
        1,
        '/systems/sys1/modules/mod1/draft-changes?pending=1',
      )
      expect(mockGet).toHaveBeenNthCalledWith(
        2,
        '/systems/sys1/modules/mod1/draft-changes?pending=1&page=2',
      )
      expect(review.changes.value.map((change) => change.id)).toEqual(['c1', 'c2', 'c3'])
      expect(review.draftRevision.value).toBe(9)
      expect(review.error.value).toBeNull()
    })

    it('reports malformed paginated responses instead of truncating', async () => {
      mockGet.mockResolvedValue({ ok: true, data: { data: [makeChange()] } })

      const review = useDraftReview('sys1', 'mod1')
      await review.load()

      expect(review.error.value).toContain('Invalid paginated response')
      expect(review.changes.value).toEqual([])
    })

    it('reports a safety-limit failure instead of truncating pages', async () => {
      mockGet.mockResolvedValue({
        ok: true,
        data: makeReviewPage([makeChange()], 2, {
          current_page: 1,
          last_page: 5000,
          per_page: 1,
          total: 5000,
        }),
      })

      const review = useDraftReview('sys1', 'mod1')
      await review.load()

      expect(review.error.value).toContain('safety limit of 1000 pages')
      expect(review.changes.value).toEqual([])
    })

    it('sets an error when loading throws', async () => {
      mockGet.mockRejectedValue({ type: 'network', message: 'Offline' })

      const review = useDraftReview('sys1', 'mod1')
      await review.load()

      expect(review.error.value).toBe('Offline')
      expect(review.loading.value).toBe(false)
    })
  })

  describe('groups', () => {
    it('groups changes by entity type and id', async () => {
      mockGet.mockResolvedValue(
        reviewResponse(
          [
            makeChange({ id: 'c1', change_type: 'update' }),
            makeChange({ id: 'c2', change_type: 'delete' }),
            makeChange({
              id: 'c3',
              entity_type: 'index_entry',
              entity_id: 'idx1',
              content_before: { term: 'Old term' },
              content_after: { term: 'New term' },
            }),
          ],
          2,
        ),
      )

      const review = useDraftReview('sys1', 'mod1')
      await review.load()

      expect(review.groups.value).toHaveLength(2)
      expect(review.groups.value[0]!.key).toBe('rule:rule1')
      expect(review.groups.value[0]!.changes).toHaveLength(2)
      expect(review.groups.value[1]!.key).toBe('index_entry:idx1')
    })

    it('is semantic when any change in the group is semantic', async () => {
      mockGet.mockResolvedValue(
        reviewResponse([
          makeChange({ id: 'c1', classification: 'typo' }),
          makeChange({ id: 'c2', classification: 'semantic' }),
        ]),
      )

      const review = useDraftReview('sys1', 'mod1')
      await review.load()

      expect(review.groups.value[0]!.classification).toBe('semantic')
    })

    it('is typo when every change in the group is a typo', async () => {
      mockGet.mockResolvedValue(reviewResponse([makeChange({ classification: 'typo' })]))

      const review = useDraftReview('sys1', 'mod1')
      await review.load()

      expect(review.groups.value[0]!.classification).toBe('typo')
    })

    it('uses the entity title/term/name as the label and falls back to the id', async () => {
      mockGet.mockResolvedValue(
        reviewResponse([
          makeChange({ id: 'rule-change' }),
          makeChange({
            id: 'index-change',
            entity_type: 'index_entry',
            entity_id: 'idx1',
            content_before: null,
            content_after: { term: 'Index term' },
          }),
          makeChange({
            id: 'game-change',
            entity_type: 'game_datum',
            entity_id: 'gd1',
            content_before: { name: 'Old name' },
            content_after: {},
          }),
          makeChange({
            id: 'missing-label',
            entity_type: 'game_datum',
            entity_id: 'gd2',
            content_before: null,
            content_after: null,
          }),
        ]),
      )

      const review = useDraftReview('sys1', 'mod1')
      await review.load()

      const labels = review.groups.value.map((group) => group.label)
      expect(labels).toContain('New title')
      expect(labels).toContain('Index term')
      expect(labels).toContain('Old name')
      expect(labels).toContain('gd2')
    })
  })

  describe('setGroupClassification', () => {
    it('reclassifies every change in the group through the content store', async () => {
      mockGet.mockResolvedValue(
        reviewResponse([
          makeChange({ id: 'c1', classification: 'semantic' }),
          makeChange({ id: 'c2', classification: 'semantic' }),
        ]),
      )
      const contentStore = useContentStore()
      const reclassify = vi
        .spyOn(contentStore, 'reclassifyDraftChange')
        .mockResolvedValue({ ok: true, data: makeChange({ id: 'c1', classification: 'typo' }) })

      const review = useDraftReview('sys1', 'mod1')
      await review.load()

      await review.setGroupClassification(review.groups.value[0]!, 'typo')

      expect(reclassify).toHaveBeenCalledTimes(2)
      expect(reclassify).toHaveBeenCalledWith('sys1', 'mod1', 'c1', 'typo')
      expect(reclassify).toHaveBeenCalledWith('sys1', 'mod1', 'c2', 'typo')
      expect(review.groups.value[0]!.classification).toBe('typo')
    })

    it('sets an error and leaves state unchanged when a reclassification fails', async () => {
      mockGet.mockResolvedValue(reviewResponse([makeChange()]))
      const contentStore = useContentStore()
      vi.spyOn(contentStore, 'reclassifyDraftChange').mockResolvedValue({
        ok: false,
        errors: { classification: 'Invalid classification.' },
      })

      const review = useDraftReview('sys1', 'mod1')
      await review.load()

      await review.setGroupClassification(review.groups.value[0]!, 'typo')

      expect(review.error.value).toBe('Invalid classification.')
      expect(review.groups.value[0]!.classification).toBe('semantic')
    })
  })
})
