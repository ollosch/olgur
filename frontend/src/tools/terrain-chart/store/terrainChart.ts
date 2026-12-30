import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { TerrainChartId } from '@/tools/terrain-chart/types'

/**
 * Session-only UI state for the Terrain Effects Chart tool surface.
 *
 * The search query and selected terrain row survive closing and reopening the
 * tool in the same session, but reset on System switch/unmount. Transient chart
 * reveal overrides let a selected row from a disabled F/G chart (for example
 * from Super Search) become visible for the current view without ever mutating
 * or saving the device-local preferences.
 */
export const useTerrainChartStore = defineStore('terrainChart', () => {
  const searchQuery = ref('')
  const selectedRowId = ref<string | null>(null)
  const revealChartOverrides = ref<TerrainChartId[]>([])

  function setSearchQuery(query: string): void {
    searchQuery.value = query
  }

  function clearSearchQuery(): void {
    searchQuery.value = ''
  }

  function clearRevealOverrides(): void {
    revealChartOverrides.value = []
  }

  function setRevealOverrides(
    overrides: { chartIds?: TerrainChartId[] } = {},
  ): void {
    revealChartOverrides.value = [...new Set(overrides.chartIds ?? [])]
  }

  function selectRow(rowId: string | null): void {
    selectedRowId.value = rowId
  }

  function clearSelection(): void {
    selectedRowId.value = null
    clearRevealOverrides()
  }

  /**
   * Sets the (Super Search) target row, clears the in-tool search so the target
   * row is discoverable, and leaves transient chart reveal overrides to the
   * surface. Never touches saved preferences.
   */
  function setTargetRow(rowId: string | null): void {
    if (rowId === null) {
      clearSelection()
      return
    }
    selectedRowId.value = rowId
    searchQuery.value = ''
  }

  function reset(): void {
    searchQuery.value = ''
    clearSelection()
  }

  return {
    searchQuery,
    selectedRowId,
    revealChartOverrides,
    setSearchQuery,
    clearSearchQuery,
    setTargetRow,
    selectRow,
    clearSelection,
    setRevealOverrides,
    clearRevealOverrides,
    reset,
  }
})
