import { defineStore } from 'pinia'
import { ref } from 'vue'

/** Controls the full-screen Sequence of Play modal. */
export const useGameDataModalStore = defineStore('gameDataModal', () => {
  const sopOpen = ref(false)

  function openSop(): void {
    sopOpen.value = true
  }

  function closeSop(): void {
    sopOpen.value = false
  }

  return {
    sopOpen,
    openSop,
    closeSop,
  }
})
