import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { TerrainChartId } from '@/types/terrainChart'

/**
 * Session-only UI state for the Terrain Effects Chart tool surface.
 *
 * The search query and target/highlight state survive closing and reopening the
 * tool in the same session, but reset on System switch/unmount. Transient chart
 * and row reveal overrides let a targeted row (for example from Super Search)
 * become visible for the current view without ever mutating or saving the
 * device-local preferences.
 */
export const useTerrainChartStore = defineStore('terrainChart', () => {
  const searchQuery = ref('')
  const targetRowId = ref<string | null>(null)
  const revealChartOverrides = ref<TerrainChartId[]>([])
  const revealRowOverrides = ref<string[]>([])

  function setSearchQuery(query: string): void {
    searchQuery.value = query
  }

  function clearSearchQuery(): void {
    searchQuery.value = ''
  }

  function clearRevealOverrides(): void {
    revealChartOverrides.value = []
    revealRowOverrides.value = []
  }

  function setRevealOverrides(
    overrides: { chartIds?: TerrainChartId[]; rowIds?: string[] } = {},
  ): void {
    revealChartOverrides.value = [...new Set(overrides.chartIds ?? [])]
    revealRowOverrides.value = [...new Set(overrides.rowIds ?? [])]
  }

  function clearHighlight(): void {
    targetRowId.value = null
    clearRevealOverrides()
  }

  /**
   * Sets the row to reveal, highlight, and scroll to. A new target clears the
   * in-tool search so the target row is discoverable. Never touches saved
   * preferences.
   */
  function setTargetRow(rowId: string | null): void {
    if (rowId === null) {
      clearHighlight()
      return
    }
    targetRowId.value = rowId
    searchQuery.value = ''
  }

  function reset(): void {
    searchQuery.value = ''
    clearHighlight()
  }

  return {
    searchQuery,
    targetRowId,
    revealChartOverrides,
    revealRowOverrides,
    setSearchQuery,
    clearSearchQuery,
    setTargetRow,
    clearHighlight,
    setRevealOverrides,
    clearRevealOverrides,
    reset,
  }
})
