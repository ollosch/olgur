import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface SopUiState {
  searchQuery: string
  expandedPhases: Set<string>
  preGameExpanded: boolean
  expandedGroups: Set<string>
}

function createSopUiState(): SopUiState {
  return {
    searchQuery: '',
    expandedPhases: new Set(),
    preGameExpanded: false,
    expandedGroups: new Set(),
  }
}

/**
 * Persists the SOP viewer's UI state (active SOP, and per-SOP expand/collapse +
 * search state) outside of the component tree, so it survives the modal being
 * closed and reopened as well as switching between SOP tabs.
 */
export const useGameDataPanelStore = defineStore('gameDataPanel', () => {
  const activeSopId = ref('')
  const sopUiState = ref<Record<string, SopUiState>>({})

  function getSopState(sopId: string): SopUiState {
    if (!sopUiState.value[sopId]) {
      sopUiState.value[sopId] = createSopUiState()
    }
    return sopUiState.value[sopId]
  }

  return { activeSopId, sopUiState, getSopState }
})
