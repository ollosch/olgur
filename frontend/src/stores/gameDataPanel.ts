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
  /** The session-local id of the Table open in the minimal table surface. */
  const openTableId = ref<string | null>(null)
  /** Shared Tables picker modal open state (toolbar button and search result). */
  const tablePickerOpen = ref(false)
  /** Session-local open state of the shared Formation Manager tool surface. */
  const formationManagerOpen = ref(false)
  /** Session-local open state of the Terrain Effects Chart tool surface. */
  const terrainChartOpen = ref(false)

  function getSopState(sopId: string): SopViewerState {
    if (!sopStates.value[sopId]) {
      sopStates.value[sopId] = createSopViewerState()
    }
    return sopStates.value[sopId]
  }

  /**
   * The shared tool surface shows one tool at a time: opening SOP replaces an
   * open Table, Formation Manager, or Terrain Effects Chart, and opening any of
   * the others replaces an open SOP and each other.
   */
  function toggleSop(): void {
    if (sopOpen.value) {
      sopOpen.value = false
      return
    }
    openSop()
  }

  function openSop(): void {
    sopOpen.value = true
    openTableId.value = null
    formationManagerOpen.value = false
    terrainChartOpen.value = false
  }

  function openTable(tableId: string): void {
    openTableId.value = tableId
    sopOpen.value = false
    formationManagerOpen.value = false
    terrainChartOpen.value = false
  }

  function closeTable(): void {
    openTableId.value = null
  }

  function toggleFormationManager(): void {
    if (formationManagerOpen.value) {
      formationManagerOpen.value = false
      return
    }
    openFormationManager()
  }

  function openFormationManager(): void {
    formationManagerOpen.value = true
    sopOpen.value = false
    openTableId.value = null
    terrainChartOpen.value = false
  }

  function closeFormationManager(): void {
    formationManagerOpen.value = false
  }

  function toggleTerrainChart(): void {
    if (terrainChartOpen.value) {
      terrainChartOpen.value = false
      return
    }
    openTerrainChart()
  }

  function openTerrainChart(): void {
    terrainChartOpen.value = true
    sopOpen.value = false
    openTableId.value = null
    formationManagerOpen.value = false
  }

  function closeTerrainChart(): void {
    terrainChartOpen.value = false
  }

  function openTablePicker(): void {
    tablePickerOpen.value = true
  }

  function closeTablePicker(): void {
    tablePickerOpen.value = false
  }

  return {
    sopStates,
    sopOpen,
    sopModalOpen,
    openTableId,
    tablePickerOpen,
    formationManagerOpen,
    terrainChartOpen,
    getSopState,
    toggleSop,
    openSop,
    openTable,
    closeTable,
    toggleFormationManager,
    openFormationManager,
    closeFormationManager,
    toggleTerrainChart,
    openTerrainChart,
    closeTerrainChart,
    openTablePicker,
    closeTablePicker,
  }
})
