import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { SopViewerState } from '@/types/sop'

function createSopViewerState(): SopViewerState {
  return {
    searchQuery: '',
    expandedSections: new Set(),
    expandedGroups: new Set(),
  }
}

/**
 * Remembers each SOP viewer's session UI state (search, expanded sections, and
 * expanded topic groups) in memory, keyed by SOP id, so it survives closing
 * and reopening the surface but resets on reload.
 */
export const useGameDataPanelStore = defineStore('gameDataPanel', () => {
  const sopStates = ref<Record<string, SopViewerState>>({})

  function getSopState(sopId: string): SopViewerState {
    if (!sopStates.value[sopId]) {
      sopStates.value[sopId] = createSopViewerState()
    }
    return sopStates.value[sopId]
  }

  return { sopStates, getSopState }
})
