import { computed, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'

import { useContentStore } from '@/stores/content'
import { buildRuleUpdateRequest } from '@/lib/contentEditPayloads'
import type { Rule } from '@/types/domain'

export function useRetrofix(
  systemId: string,
  moduleId: string,
  versionId: string,
  ruleId: string,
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
  const contentStore = useContentStore()

  const releasedContent: Ref<string> = ref('')
  const draftContent: Ref<string> = ref('')
  const isLoading: Ref<boolean> = ref(false)
  const errors: Ref<Record<string, string> | null> = ref(null)
  const expectedRevision: Ref<number> = ref(0)

  /**
   * The snapshot `id` of the released Rule. The backend amend endpoint resolves
   * `RuleVersion` by snapshot id, so this must be used as `entity_id` rather
   * than the stable draft `ruleId`.
   */
  const releasedSnapshotId: Ref<string> = ref('')

  /**
   * The draft Rule captured from the comparison. Held here so porting a
   * correction updates the draft record rather than a released snapshot from
   * the displayed reader content.
   */
  const draftRule: Ref<Rule | null> = ref(null)

  /** Whether the comparison found a draft Rule to show or port a correction to. */
  const hasDraft: ComputedRef<boolean> = computed(() => draftRule.value !== null)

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
   * Loads the Released snapshot and the draft Rule as one comparison through
   * the content store. The manifest URL and Draft endpoint are no longer read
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
    draftRule.value = null
    expectedRevision.value = 0
    errors.value = null
    isLoading.value = true

    try {
      const comparison = await contentStore.fetchRuleComparison(systemId, moduleId, ruleId, {
        signal: requestController.signal,
      })
      if (generation !== loadGeneration || requestController.signal.aborted) return

      if (!comparison) {
        errors.value = { load: 'Failed to load released version.' }
        return
      }

      releasedSnapshotId.value = comparison.released.snapshotId
      releasedContent.value = comparison.released.content
      draftRule.value = comparison.draft?.rule ?? null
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

    const result = await contentStore.amendReleasedRule(
      systemId,
      moduleId,
      versionId,
      releasedSnapshotId.value,
      expectedRevision.value,
      releasedContent.value,
      ruleId,
    )

    if (!result.ok) {
      errors.value = result.errors
      return
    }

    expectedRevision.value = result.data.revision
  }

  /**
   * PATCHes the captured draft rule via the content store. Preserves all
   * other draft fields and only updates the content text. A comparison without
   * a draft Rule has nothing to update.
   */
  async function applyDraftFix(): Promise<void> {
    errors.value = null

    const rule = draftRule.value
    if (!rule) return

    const result = await contentStore.updateRule(
      systemId,
      rule.module_id,
      rule.id,
      buildRuleUpdateRequest(rule, {
        number: rule.number,
        title: rule.title,
        content: draftContent.value,
        parent_id: rule.parent_id,
      }),
    )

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
