import { computed } from 'vue'
import { useContentStore } from '@/stores/content'

/**
 * Returns authorization helpers for the current user within the current system context.
 *
 * canEdit(moduleId) — true when the API-supplied permission map grants
 * `content.edit` for the given module. A device-local reader (offline or signed
 * out) always degrades to read-only.
 */
export function useAuthorization() {
  const contentStore = useContentStore()

  const canEdit = computed(
    () =>
      (moduleId: string): boolean =>
        !contentStore.readOnly && contentStore.canEditModule(moduleId),
  )

  return { canEdit }
}
