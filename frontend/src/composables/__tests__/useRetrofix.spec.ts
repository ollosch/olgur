import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ── Mock the content store comparison seam ───────────────────────────────────
const { mockContentStore } = vi.hoisted(() => ({
  mockContentStore: {
    fetchRuleComparison: vi.fn(),
    fetchManifest: vi.fn(),
    updateRule: vi.fn(),
    rulesById: new Map(),
  },
}))

vi.mock('@/stores/content', () => ({
  useContentStore: vi.fn(() => mockContentStore),
}))

// ── Mock useApi (used by useRetrofix for explicit submissions) ────────────────
const { mockPatch } = vi.hoisted(() => ({ mockPatch: vi.fn() }))
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    patch: mockPatch,
    loading: mockLoading,
  })),
}))

import { useRetrofix } from '@/composables/useRetrofix'
import type { RuleComparison } from '@/stores/content'
import type { Rule } from '@/types/domain'

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeRule(overrides: Partial<Rule> = {}): Rule {
  return {
    id: 'rule1',
    rule_id: 'rule1',
    module_id: 'mod1',
    parent_id: null,
    number: '1.1',
    title: 'Test Rule',
    content: 'Draft content',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeComparison(overrides: Partial<RuleComparison> = {}): RuleComparison {
  return {
    released: { snapshotId: 'snap1', content: 'Released content' },
    draft: { rule: makeRule(), content: 'Draft content' },
    expectedRevision: 0,
    ...overrides,
  }
}

function deferred<T>(): {
  promise: Promise<T>
  resolve: (value: T) => void
} {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

// ─────────────────────────────────────────────────────────────────────────────

describe('useRetrofix', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockContentStore.fetchRuleComparison.mockReset()
    mockContentStore.fetchManifest.mockReset()
    mockContentStore.fetchManifest.mockResolvedValue(undefined)
    mockContentStore.updateRule.mockReset()
    mockPatch.mockReset()
  })

  // ── isDiverged ───────────────────────────────────────────────────────────────

  describe('isDiverged', () => {
    it('is false when both refs are empty (initial state)', () => {
      const { isDiverged } = useRetrofix('sys1', 'mod1', 'v1', 'rule1')
      expect(isDiverged.value).toBe(false)
    })

    it('is false when released content equals draft content', () => {
      const { releasedContent, draftContent, isDiverged } = useRetrofix(
        'sys1',
        'mod1',
        'v1',
        'rule1',
      )
      releasedContent.value = 'same text'
      draftContent.value = 'same text'
      expect(isDiverged.value).toBe(false)
    })

    it('is false when contents are equal after trimming whitespace', () => {
      const { releasedContent, draftContent, isDiverged } = useRetrofix(
        'sys1',
        'mod1',
        'v1',
        'rule1',
      )
      releasedContent.value = '  text  '
      draftContent.value = 'text'
      expect(isDiverged.value).toBe(false)
    })

    it('is true when released content differs from draft content', () => {
      const { releasedContent, draftContent, isDiverged } = useRetrofix(
        'sys1',
        'mod1',
        'v1',
        'rule1',
      )
      releasedContent.value = 'released text'
      draftContent.value = 'draft text'
      expect(isDiverged.value).toBe(true)
    })

    it('becomes false reactively when content is edited to match', () => {
      const { releasedContent, draftContent, isDiverged } = useRetrofix(
        'sys1',
        'mod1',
        'v1',
        'rule1',
      )
      releasedContent.value = 'A'
      draftContent.value = 'B'
      expect(isDiverged.value).toBe(true)

      draftContent.value = 'A'
      expect(isDiverged.value).toBe(false)
    })
  })

  // ── loadReleasedContent ──────────────────────────────────────────────────────

  describe('loadReleasedContent', () => {
    it('loads both sources through the content-store comparison operation', async () => {
      mockContentStore.fetchRuleComparison.mockResolvedValue(
        makeComparison({ expectedRevision: 3 }),
      )

      const { releasedContent, draftContent, expectedRevision, loadReleasedContent } = useRetrofix(
        'sys1',
        'mod1',
        'v1',
        'rule1',
      )
      await loadReleasedContent()

      expect(mockContentStore.fetchRuleComparison).toHaveBeenCalledWith('sys1', 'mod1', 'rule1', {
        signal: expect.any(AbortSignal),
      })
      expect(releasedContent.value).toBe('Released content')
      expect(draftContent.value).toBe('Draft content')
      expect(expectedRevision.value).toBe(3)
    })

    it('passes the stable Rule number for older Released snapshots', async () => {
      mockContentStore.fetchRuleComparison.mockResolvedValue(makeComparison())

      const { loadReleasedContent } = useRetrofix('sys1', 'mod1', 'v1', 'rule1', '1.1')
      await loadReleasedContent()

      expect(mockContentStore.fetchRuleComparison).toHaveBeenCalledWith('sys1', 'mod1', 'rule1', {
        signal: expect.any(AbortSignal),
        ruleNumber: '1.1',
      })
    })

    it('sets isLoading while the comparison is in flight and clears it afterwards', async () => {
      const pending = deferred<RuleComparison | null>()
      mockContentStore.fetchRuleComparison.mockReturnValue(pending.promise)

      const { isLoading, loadReleasedContent } = useRetrofix('sys1', 'mod1', 'v1', 'rule1')
      const loading = loadReleasedContent()
      expect(isLoading.value).toBe(true)

      pending.resolve(makeComparison())
      await loading
      expect(isLoading.value).toBe(false)
    })

    it('reports a load failure when the comparison returns null', async () => {
      mockContentStore.fetchRuleComparison.mockResolvedValue(null)

      const { errors, releasedContent, draftContent, loadReleasedContent } = useRetrofix(
        'sys1',
        'mod1',
        'v1',
        'rule1',
      )
      await loadReleasedContent()

      expect(errors.value).toEqual({ load: 'Failed to load released version.' })
      expect(releasedContent.value).toBe('')
      expect(draftContent.value).toBe('')
    })

    it('reports a load failure when the comparison read throws', async () => {
      mockContentStore.fetchRuleComparison.mockRejectedValue(new Error('Network error'))

      const { errors, loadReleasedContent } = useRetrofix('sys1', 'mod1', 'v1', 'rule1')
      await loadReleasedContent()

      expect(errors.value).toEqual({ load: 'Failed to load released version.' })
    })

    it('captures no Live draft when the comparison has none', async () => {
      mockContentStore.fetchRuleComparison.mockResolvedValue(makeComparison({ draft: null }))

      const { draftContent, hasDraft, loadReleasedContent } = useRetrofix(
        'sys1',
        'mod1',
        'v1',
        'rule1',
      )
      await loadReleasedContent()

      expect(draftContent.value).toBe('')
      expect(hasDraft.value).toBe(false)
    })

    it('cancel aborts the comparison and ignores a late result', async () => {
      const pending = deferred<RuleComparison | null>()
      let signal: AbortSignal | undefined
      mockContentStore.fetchRuleComparison.mockImplementation(
        (
          _systemId: string,
          _moduleId: string,
          _ruleId: string,
          options: { signal?: AbortSignal },
        ) => {
          signal = options.signal
          return pending.promise
        },
      )

      const { releasedContent, draftContent, errors, isLoading, cancel, loadReleasedContent } =
        useRetrofix('sys1', 'mod1', 'v1', 'rule1')
      const loading = loadReleasedContent()
      expect(signal?.aborted).toBe(false)

      cancel()
      expect(signal?.aborted).toBe(true)

      pending.resolve(makeComparison())
      await loading

      expect(releasedContent.value).toBe('')
      expect(draftContent.value).toBe('')
      expect(errors.value).toBeNull()
      expect(isLoading.value).toBe(false)
    })

    it('drops a superseded load result when a newer load starts', async () => {
      const first = deferred<RuleComparison | null>()
      const second = deferred<RuleComparison | null>()
      mockContentStore.fetchRuleComparison
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise)

      const { releasedContent, loadReleasedContent } = useRetrofix('sys1', 'mod1', 'v1', 'rule1')
      const firstLoad = loadReleasedContent()
      const secondLoad = loadReleasedContent()

      second.resolve(makeComparison({ released: { snapshotId: 'snap2', content: 'Newest' } }))
      await secondLoad
      first.resolve(makeComparison({ released: { snapshotId: 'snap1', content: 'Stale' } }))
      await firstLoad

      expect(releasedContent.value).toBe('Newest')
    })
  })

  // ── applyAmendment ───────────────────────────────────────────────────────────

  describe('applyAmendment', () => {
    it('PATCHes the amend endpoint with the captured snapshot id and manifest revision', async () => {
      mockContentStore.fetchRuleComparison.mockResolvedValue(
        makeComparison({ expectedRevision: 3 }),
      )
      mockPatch.mockResolvedValue({ ok: true, data: { data: { revision: 4 } } })

      const { releasedContent, expectedRevision, loadReleasedContent, applyAmendment } =
        useRetrofix('sys1', 'mod1', 'v1', 'rule1')
      await loadReleasedContent()
      releasedContent.value = 'Fixed content'

      await applyAmendment()

      expect(mockPatch).toHaveBeenCalledWith('/systems/sys1/modules/mod1/versions/v1/amend', {
        entity_type: 'rule',
        entity_id: 'snap1',
        expected_revision: 3,
        content: { content: 'Fixed content' },
      })
      expect(expectedRevision.value).toBe(4)
      expect(mockContentStore.fetchManifest).toHaveBeenCalledWith('sys1')
    })

    it('sends markdown newlines unchanged in the posted content', async () => {
      mockPatch.mockResolvedValue({ ok: true, data: { data: { revision: 1 } } })

      const { releasedContent, applyAmendment } = useRetrofix('sys1', 'mod1', 'v1', 'rule1')
      releasedContent.value = 'line1\nline2'

      await applyAmendment()

      expect(mockPatch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ content: { content: 'line1\nline2' } }),
      )
    })

    it('sets errors when the PATCH returns ok: false', async () => {
      mockPatch.mockResolvedValue({ ok: false, errors: { expected_revision: 'Conflict.' } })

      const { errors, applyAmendment } = useRetrofix('sys1', 'mod1', 'v1', 'rule1')
      await applyAmendment()

      expect(errors.value).toEqual({ expected_revision: 'Conflict.' })
    })

    it('clears errors before patching', async () => {
      mockPatch.mockResolvedValue({ ok: true, data: { data: { revision: 1 } } })

      const { errors, applyAmendment } = useRetrofix('sys1', 'mod1', 'v1', 'rule1')
      errors.value = { old: 'stale error' }

      await applyAmendment()

      expect(errors.value).toBeNull()
    })

    it('re-fetches the manifest after a successful amend', async () => {
      mockPatch.mockResolvedValue({ ok: true, data: { data: { revision: 1 } } })

      const { applyAmendment } = useRetrofix('sys1', 'mod1', 'v1', 'rule1')
      await applyAmendment()

      expect(mockContentStore.fetchManifest).toHaveBeenCalledWith('sys1')
    })
  })

  // ── applyDraftFix ────────────────────────────────────────────────────────────

  describe('applyDraftFix', () => {
    it('updates the captured Live draft rule with the edited draft content', async () => {
      const liveRule = makeRule({ title: 'Live title', sort_order: 2, content: 'Live content' })
      mockContentStore.fetchRuleComparison.mockResolvedValue(
        makeComparison({
          draft: { rule: liveRule, content: 'Live content' },
        }),
      )
      mockContentStore.updateRule.mockResolvedValue({ ok: true, data: liveRule })

      const { draftContent, loadReleasedContent, applyDraftFix } = useRetrofix(
        'sys1',
        'mod1',
        'v1',
        'rule1',
      )
      await loadReleasedContent()
      draftContent.value = 'Corrected'

      await applyDraftFix()

      expect(mockContentStore.updateRule).toHaveBeenCalledWith(
        'sys1',
        liveRule,
        expect.objectContaining({
          title: 'Live title',
          sort_order: 2,
          content: 'Corrected',
        }),
      )
    })

    it('does nothing when no Live draft was captured', async () => {
      mockContentStore.fetchRuleComparison.mockResolvedValue(makeComparison({ draft: null }))

      const { loadReleasedContent, applyDraftFix } = useRetrofix('sys1', 'mod1', 'v1', 'rule1')
      await loadReleasedContent()
      await applyDraftFix()

      expect(mockContentStore.updateRule).not.toHaveBeenCalled()
    })

    it('sets errors when updateRule returns ok: false', async () => {
      mockContentStore.fetchRuleComparison.mockResolvedValue(makeComparison())
      mockContentStore.updateRule.mockResolvedValue({
        ok: false,
        errors: { content: 'Too long.' },
      })

      const { errors, loadReleasedContent, applyDraftFix } = useRetrofix(
        'sys1',
        'mod1',
        'v1',
        'rule1',
      )
      await loadReleasedContent()
      await applyDraftFix()

      expect(errors.value).toEqual({ content: 'Too long.' })
    })
  })
})
