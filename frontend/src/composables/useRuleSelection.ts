import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useContentStore } from '@/stores/content'
import { useLeftPanelStore } from '@/stores/leftPanel'
import type { Rule } from '@/types/domain'

/**
 * Shared reader-route ownership for Rule selection and navigation. Reader
 * surfaces derive the selected Rule from the route and navigate through one
 * selection operation that also dismisses a narrow-screen panel overlay.
 */
export function useRuleSelection() {
  const route = useRoute()
  const router = useRouter()
  const contentStore = useContentStore()
  const panelStore = useLeftPanelStore()

  const systemId = computed(() => route.params['systemId'] as string)
  const selectedRule = computed((): Rule | null => {
    const ruleId = route.params['ruleId'] as string | undefined
    if (!ruleId) return null
    return contentStore.rulesById.get(ruleId) ?? null
  })

  function selectRule(rule: Rule): void {
    router.push({ name: 'system-rule', params: { systemId: systemId.value, ruleId: rule.id } })
    panelStore.closeOverlay()
  }

  return { systemId, selectedRule, selectRule }
}
