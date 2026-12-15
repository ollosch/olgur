import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { SopViewerState } from '@/types/sop'

function createSopViewerState(): SopViewerState {
  return {
    searchQuery: '',
    expandedSections: new Set(),
    expandedGroups: new Set(),
    scrollTop: 0,
  }
}

/**
 * Remembers each SOP viewer's session UI state (search, expanded sections,
 * expanded topic groups, and scroll offset) in memory, keyed by SOP id, so it
 * survives closing and reopening the surface but resets on reload. Also owns the
 * session-local SOP surface open state shared with the global `s` shortcut.
 */
export const useGameDataPanelStore = defineStore('gameDataPanel', () => {
  const sopStates = ref<Record<string, SopViewerState>>({})
  const sopOpen = ref(false)
  /** True while the SOP is open as the small-screen full-screen modal. */
  const sopModalOpen = ref(false)

  function getSopState(sopId: string): SopViewerState {
    if (!sopStates.value[sopId]) {
      sopStates.value[sopId] = createSopViewerState()
    }
    return sopStates.value[sopId]
  }

  function toggleSop(): void {
    sopOpen.value = !sopOpen.value
  }

  return { sopStates, sopOpen, sopModalOpen, getSopState, toggleSop }
})
