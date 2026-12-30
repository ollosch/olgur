import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

/** Super Search scope. More scopes are added by their own tickets. */
export type SearchScope = 'all' | 'index'

export const useShortcutStore = defineStore('shortcut', () => {
  /** True when the global search Command overlay is open */
  const overlayOpen = ref(false)
  /** Active Super Search scope; resets to all whenever the overlay closes. */
  const searchScope = ref<SearchScope>('all')
  /** Incremented when any dialog (other than search overlay) is open */
  const modalCount = ref(0)

  const shortcutsBlocked = computed(() => overlayOpen.value || modalCount.value > 0)

  watch(
    overlayOpen,
    (open) => {
      if (!open) searchScope.value = 'all'
    },
    { flush: 'sync' },
  )

  /** Open Super Search in the requested scope. */
  function openSearch(scope: SearchScope = 'all'): void {
    searchScope.value = scope
    overlayOpen.value = true
  }

  function closeSearch(): void {
    overlayOpen.value = false
  }

  /** Call when a modal dialog opens — increments the blocked-shortcut counter. */
  function openModal(): void {
    modalCount.value++
  }

  /** Call when a modal dialog closes — decrements the blocked-shortcut counter. */
  function closeModal(): void {
    modalCount.value--
  }

  return {
    overlayOpen,
    searchScope,
    shortcutsBlocked,
    modalCount,
    openSearch,
    closeSearch,
    openModal,
    closeModal,
  }
})
