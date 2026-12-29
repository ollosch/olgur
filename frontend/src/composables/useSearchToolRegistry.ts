import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useSystemStore } from '@/stores/system'
import { useTerrainChartStore } from '@/stores/terrainChart'
import { createTableSearchProvider } from '@/lib/tableSearch'
import { createSopSearchProvider } from '@/lib/sopSearch'
import { createTerrainChartSearchProvider } from '@/lib/terrainChart'
import { createTankToolSearchProvider } from '@/lib/asl/tankToolSearch'
import {
  createSearchToolRegistry,
  type SearchToolRegistry,
} from '@/lib/searchProviders'

/**
 * Binds each tool's Super Search provider to its owning stores. The overlay
 * composes this registry without importing tool-specific stores or helpers.
 */
export function useSearchToolRegistry(): SearchToolRegistry {
  const contentStore = useContentStore()
  const gameDataPanel = useGameDataPanelStore()
  const systemStore = useSystemStore()
  const terrainChartStore = useTerrainChartStore()

  return createSearchToolRegistry([
    createTableSearchProvider({
      activeTables: () => contentStore.activeTables,
      toggleTable: (tableId) => gameDataPanel.toggleTable(tableId),
    }),
    createSopSearchProvider({
      activeSop: () => contentStore.activeSop,
      toggleSop: () => gameDataPanel.toggleSop(),
    }),
    createTerrainChartSearchProvider({
      systemSlug: () => systemStore.currentSystem?.slug,
      clearSelection: () => terrainChartStore.clearSelection(),
      openTerrainChart: () => gameDataPanel.openTerrainChart(),
      setTargetRow: (entryId) => terrainChartStore.setTargetRow(entryId),
    }),
    createTankToolSearchProvider({
      hasTankData: () => contentStore.hasTankData,
      openTankTool: () => gameDataPanel.openTankTool(),
    }),
  ])
}
