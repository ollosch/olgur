import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * Open state for the schema-agnostic Sequence of Play placeholder. The
 * responsive surface is chosen by the viewport; this store only remembers
 * whether the placeholder is open.
 */
export const useSopPlaceholderStore = defineStore('sopPlaceholder', () => {
  const isOpen = ref(false)

  function openPlaceholder(): void {
    isOpen.value = true
  }

  function closePlaceholder(): void {
    isOpen.value = false
  }

  return {
    isOpen,
    openPlaceholder,
    closePlaceholder,
  }
})
