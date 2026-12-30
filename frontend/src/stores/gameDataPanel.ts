import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useScreenSizeStore } from '@/stores/screenSize'
import { loadNumber } from '@/lib/storage'
import { RIGHT_PANEL_DEFAULT_WIDTH } from '@/lib/panelWidths'
import type { SopViewerState } from '@/tools/sop/types'

export type ToolPanelSurface = 'panel' | 'modal'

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
  const appSettings = useAppSettingsStore()
  const screenSize = useScreenSizeStore()

  const sopStates = ref<Record<string, SopViewerState>>({})
  const sopOpen = ref(false)
  /** Session-local open state of the shared Table tool surface. */
  const tableOpen = ref(false)
  /** Last selected Table id, remembered while the Table surface is closed. */
  const selectedTableId = ref<string | null>(null)
  /** Session-local open state of the shared Formation Manager tool surface. */
  const formationManagerOpen = ref(false)
  /** Session-local open state of the Terrain Effects Chart tool surface. */
  const terrainChartOpen = ref(false)
  /** Session-local open state of the Tank Tool surface. */
  const tankToolOpen = ref(false)
  /**
   * One remembered right-panel width shared by every Tool surface and kept by
   * the panel/layout state, not by individual tool mounts.
   */
  const panelWidth = ref(loadNumber('panel-right-width', RIGHT_PANEL_DEFAULT_WIDTH))

  /**
   * Effective right-panel pin. An explicit user choice persists across screen
   * sizes; until then it defaults to docked on large screens and modal on small.
   */
  const rightPanelPinned = computed<boolean>(() => {
    if (appSettings.rightPanelPinned !== null) return appSettings.rightPanelPinned
    return screenSize.screenSize === 'large'
  })
  const rightPanelSurface = computed<ToolPanelSurface>(() =>
    rightPanelPinned.value ? 'panel' : 'modal',
  )
  const activeToolOpen = computed<boolean>(
    () =>
      sopOpen.value ||
      tableOpen.value ||
      formationManagerOpen.value ||
      terrainChartOpen.value ||
      tankToolOpen.value,
  )
  /** True while any tool is open on the full-screen modal surface. */
  const modalOpen = computed<boolean>(
    () => activeToolOpen.value && rightPanelSurface.value === 'modal',
  )
  /** True while a tool is open on the docked right-panel surface. */
  const rightPanelDocked = computed<boolean>(
    () => activeToolOpen.value && rightPanelSurface.value === 'panel',
  )
  /** True while the SOP is open on the full-screen modal surface. */
  const sopModalOpen = computed<boolean>(
    () => sopOpen.value && rightPanelSurface.value === 'modal',
  )

  function toggleRightPanelPinned(): void {
    appSettings.rightPanelPinned = !rightPanelPinned.value
  }

  function getSopState(sopId: string): SopViewerState {
    if (!sopStates.value[sopId]) {
      sopStates.value[sopId] = createSopViewerState()
    }
    return sopStates.value[sopId]
  }

  /**
   * The shared tool surface shows one tool at a time: opening any tool replaces
   * the SOP, Table, Formation Manager, Terrain Effects Chart, or Tank Tool.
   * Closing a tool remembers its session state; resetTable() clears the Table
   * selection on System switch, unmount, or data disappearance.
   */
  function clearTools(): void {
    sopOpen.value = false
    tableOpen.value = false
    formationManagerOpen.value = false
    terrainChartOpen.value = false
    tankToolOpen.value = false
  }

  function toggleSop(): void {
    if (sopOpen.value) {
      sopOpen.value = false
      return
    }
    openSop()
  }

  function openSop(): void {
    clearTools()
    sopOpen.value = true
  }

  function openTable(tableId: string): void {
    clearTools()
    selectedTableId.value = tableId
    tableOpen.value = true
  }

  function toggleTable(fallbackTableId: string | null = null): void {
    if (tableOpen.value) {
      tableOpen.value = false
      return
    }
    const tableId = selectedTableId.value ?? fallbackTableId
    if (tableId === null) return
    clearTools()
    selectedTableId.value = tableId
    tableOpen.value = true
  }

  function closeTable(): void {
    tableOpen.value = false
  }

  function resetTable(): void {
    tableOpen.value = false
    selectedTableId.value = null
  }

  function toggleFormationManager(): void {
    if (formationManagerOpen.value) {
      formationManagerOpen.value = false
      return
    }
    openFormationManager()
  }

  function openFormationManager(): void {
    clearTools()
    formationManagerOpen.value = true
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
    clearTools()
    terrainChartOpen.value = true
  }

  function closeTerrainChart(): void {
    terrainChartOpen.value = false
  }

  function toggleTankTool(): void {
    if (tankToolOpen.value) {
      tankToolOpen.value = false
      return
    }
    openTankTool()
  }

  function openTankTool(): void {
    clearTools()
    tankToolOpen.value = true
  }

  function closeTankTool(): void {
    tankToolOpen.value = false
  }

  return {
    sopStates,
    sopOpen,
    sopModalOpen,
    tableOpen,
    selectedTableId,
    formationManagerOpen,
    terrainChartOpen,
    tankToolOpen,
    panelWidth,
    rightPanelPinned,
    rightPanelSurface,
    activeToolOpen,
    rightPanelDocked,
    modalOpen,
    toggleRightPanelPinned,
    getSopState,
    toggleSop,
    openSop,
    openTable,
    toggleTable,
    closeTable,
    resetTable,
    toggleFormationManager,
    openFormationManager,
    closeFormationManager,
    toggleTerrainChart,
    openTerrainChart,
    closeTerrainChart,
    toggleTankTool,
    openTankTool,
    closeTankTool,
  }
})
