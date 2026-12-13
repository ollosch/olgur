import { ref } from 'vue'
import { useContentStore } from '@/stores/content'
import type { BrokenReference } from '@/types/domain'

/**
 * State and access for the system-wide broken-link lint.
 *
 * `run()` fetches results through the content store and swallows errors so a
 * failed lint never crashes the editor. Whether the entry point is offered is
 * a capability read (`contentStore.canLint`), not a property of this state.
 */
export function useBrokenLinks() {
  const contentStore = useContentStore()

  const results = ref<BrokenReference[]>([])
  const loading = ref(false)

  async function run(systemId: string): Promise<void> {
    loading.value = true
    try {
      const result = await contentStore.fetchLint(systemId)
      results.value = result.ok ? result.data : []
    } catch {
      results.value = []
    } finally {
      loading.value = false
    }
  }

  return { results, loading, run }
}
