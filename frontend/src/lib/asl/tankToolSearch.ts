import type { SearchToolProvider } from '@/lib/searchProviders'

export const TANK_TOOL_ID = 'tank'

export interface TankToolSearchProviderDeps {
  hasTankData: () => boolean
  openTankTool: () => void
}

/**
 * Tank Tool's Super Search registration: available while active vehicles or
 * ordnance exist, opens the shared tool surface, and publishes no group.
 */
export function createTankToolSearchProvider(
  deps: TankToolSearchProviderDeps,
): SearchToolProvider {
  return {
    id: TANK_TOOL_ID,
    label: 'Tank Tool',
    kind: 'tool',
    order: 3,
    names: ['Tank', 'Tanks', 'Vehicles', 'Ordnance', 'To Hit', 'Tank Kill'],
    isAvailable: () => deps.hasTankData(),
    action: (target) => {
      if (target.kind !== 'tool' || target.toolId !== TANK_TOOL_ID) {
        return false
      }
      if (!deps.hasTankData()) return false
      deps.openTankTool()
      return true
    },
  }
}
