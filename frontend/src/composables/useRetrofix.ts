import { computed, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'

import { useApi } from '@/composables/useApi'
import { useContentStore } from '@/stores/content'
import type { AmendVersionRequest, ApiResource, Rule } from '@/types/domain'

interface AmendResponse {
  revision: number
}

export function useRetrofix(
  systemId: string,
  moduleId: string,
  versionId: string,
  ruleId: string,
  ruleNumber?: string,
): {
  releasedContent: Ref<string>
  draftContent: Ref<string>
  hasDraft: ComputedRef<boolean>
  isDiverged: ComputedRef<boolean>
  isLoading: Ref<boolean>
  errors: Ref<Record<string, string> | null>
  expectedRevision: Ref<number>
  loadReleasedContent: () => Promise<void>
  applyAmendment: () => Promise<void>
  applyDraftFix: () => Promise<void>
  cancel: () => void
} {
  const { patch } = useApi()
  const contentStore = useContentStore()

  const releasedContent: Ref<string> = ref('')
  const draftContent: Ref<string> = ref('')
  const isLoading: Ref<boolean> = ref(false)
  const errors: Ref<Record<string, string> | null> = ref(null)
  const expectedRevision: Ref<number> = ref(0)

  /**
   * The snapshot `id` of the released Rule. The backend amend endpoint resolves
   * `RuleVersion` by snapshot id, so this must be used as `entity_id` rather
   * than the stable live `ruleId`.
   */
  const releasedSnapshotId: Ref<string> = ref('')

  /**
   * The live draft Rule captured from the comparison. Held here so porting a
   * correction updates the live record rather than a released snapshot from
   * the displayed reader content.
   */
  const liveDraftRule: Ref<Rule | null> = ref(null)

  /** Whether the comparison found a Live draft to show or port a correction to. */
  const hasDraft: ComputedRef<boolean> = computed(() => liveDraftRule.value !== null)

  /**
   * True when the released version text differs from the current draft text
   * (trimmed comparison). Determines whether to render single or dual editor.
   */
  const isDiverged: ComputedRef<boolean> = computed(
    () => releasedContent.value.trim() !== draftContent.value.trim(),
  )

  let controller: AbortController | null = null
  let loadGeneration = 0

  /**
   * Abandon the comparison. Aborting the signal cancels both reads inside the
   * content store; any response that still arrives is ignored by generation.
   */
  function cancel(): void {
    loadGeneration++
    controller?.abort()
    controller = null
    isLoading.value = false
  }

  /**
   * Loads the Released snapshot and the Live draft as one comparison through
   * the content store. The manifest URL and Live endpoint are no longer read
   * here, and the displayed Rule is never used as a fallback.
   */
  async function loadReleasedContent(): Promise<void> {
    cancel()
    const generation = loadGeneration
    const requestController = new AbortController()
    controller = requestController

    releasedContent.value = ''
    draftContent.value = ''
    releasedSnapshotId.value = ''
    liveDraftRule.value = null
    expectedRevision.value = 0
    errors.value = null
    isLoading.value = true

    try {
      const stableNumber = ruleNumber ?? contentStore.rulesById.get(ruleId)?.number
      const comparison = await contentStore.fetchRuleComparison(systemId, moduleId, ruleId, {
        signal: requestController.signal,
        ...(stableNumber ? { ruleNumber: stableNumber } : {}),
      })
      if (generation !== loadGeneration || requestController.signal.aborted) return

      if (!comparison) {
        errors.value = { load: 'Failed to load released version.' }
        return
      }

      releasedSnapshotId.value = comparison.released.snapshotId
      releasedContent.value = comparison.released.content
      liveDraftRule.value = comparison.draft?.rule ?? null
      draftContent.value = comparison.draft?.content ?? ''
      expectedRevision.value = comparison.expectedRevision
    } catch {
      if (generation !== loadGeneration || requestController.signal.aborted) return
      errors.value = { load: 'Failed to load released version.' }
    } finally {
      if (generation === loadGeneration) isLoading.value = false
    }
  }

  /**
   * PATCHes the latest-version back-edit endpoint, submitting the expected
   * snapshot revision for optimistic concurrency and the edited released text.
   */
  async function applyAmendment(): Promise<void> {
    errors.value = null

    const result = await patch<ApiResource<AmendResponse>, AmendVersionRequest>(
      `/systems/${systemId}/modules/${moduleId}/versions/${versionId}/amend`,
      {
        entity_type: 'rule',
        entity_id: releasedSnapshotId.value,
        expected_revision: expectedRevision.value,
        content: { content: releasedContent.value },
      },
    )

    if (!result.ok) {
      errors.value = result.errors
      return
    }

    await contentStore.fetchManifest(systemId)

    const revision = result.data?.data?.revision
    if (revision !== undefined) {
      expectedRevision.value = revision
    }
  }

  /**
   * PATCHes the captured live draft rule via the content store. Preserves all
   * other live fields and only updates the content text. A comparison without
   * a Live draft has nothing to update.
   */
  async function applyDraftFix(): Promise<void> {
    errors.value = null

    const rule = liveDraftRule.value
    if (!rule) return

    const result = await contentStore.updateRule(systemId, rule, {
      number: rule.number,
      title: rule.title,
      content: draftContent.value,
      parent_id: rule.parent_id,
      sort_order: rule.sort_order,
    })

    if (!result.ok) {
      errors.value = result.errors
    }
  }

  return {
    releasedContent,
    draftContent,
    hasDraft,
    isDiverged,
    isLoading,
    errors,
    expectedRevision,
    loadReleasedContent,
    applyAmendment,
    applyDraftFix,
    cancel,
  }
}
