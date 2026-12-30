import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useSystemStore } from '@/stores/system'
import { useTerrainChartStore } from '@/tools/terrain-chart/store/terrainChart'
import { useTankToolStore } from '@/tools/tank/store/tankTool'
import { createBuiltInSearchProviders } from '@/lib/search'
import { createTableSearchProvider } from '@/tools/table/lib/tableSearch'
import { createSopSearchProvider } from '@/tools/sop/lib/sopSearch'
import { createTerrainChartSearchProvider } from '@/tools/terrain-chart/lib/terrainChart'
import { createTankToolSearchProvider } from '@/tools/tank/lib/tankToolSearch'
import {
  createSearchProviderRegistry,
  type SearchProviderRegistry,
} from '@/lib/searchProviders'

/**
 * Binds built-in result-kind actions and each tool's Super Search provider to
 * its owning stores. The overlay composes this registry without importing
 * tool-specific stores or helpers.
 */
export function useSearchToolRegistry(): SearchProviderRegistry {
  const contentStore = useContentStore()
  const gameDataPanel = useGameDataPanelStore()
  const systemStore = useSystemStore()
  const terrainChartStore = useTerrainChartStore()
  const tankToolStore = useTankToolStore()

  return createSearchProviderRegistry({
    resultProviders: createBuiltInSearchProviders({
      table: (target) => {
        gameDataPanel.openTable(target.tableId)
        return true
      },
      sop: () => {
        gameDataPanel.openSop()
        return true
      },
    }),
    toolProviders: [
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
        activeVehicles: () => contentStore.activeVehicles,
        activeOrdnance: () => contentStore.activeOrdnance,
        openTankTool: () => gameDataPanel.openTankTool(),
        setTargetUnit: (unitId) => tankToolStore.setTargetUnit(unitId),
      }),
    ],
  })
}
