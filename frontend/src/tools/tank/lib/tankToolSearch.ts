import type {
  SearchIntent,
  SearchPublishedEntry,
  SearchPublishedGroup,
} from '@/lib/search'
import type { SearchToolProvider } from '@/lib/searchProviders'
import type { GameDatum } from '@/types/domain'

export const TANK_TOOL_ID = 'tank'
export const TANK_VEHICLES_SEARCH_GROUP_ID = 'vehicles'
export const TANK_ORDNANCE_SEARCH_GROUP_ID = 'ordnance'
export const TANK_VEHICLES_SEARCH_GROUP_LABEL = 'Vehicles'
export const TANK_ORDNANCE_SEARCH_GROUP_LABEL = 'Ordnance'

const TANK_SEARCH_INTENTS: readonly SearchIntent[] = ['units']

export interface TankToolSearchProviderDeps {
  activeVehicles: () => readonly GameDatum[]
  activeOrdnance: () => readonly GameDatum[]
  openTankTool: () => void
  setTargetUnit: (unitId: string) => void
}

function unitDisplayName(datum: GameDatum): string {
  const contentName = datum.content['name']
  if (typeof contentName === 'string' && contentName !== '') return contentName
  return datum.name || datum.slug
}

function toPublishedEntry(datum: GameDatum): SearchPublishedEntry {
  return {
    id: datum.id,
    label: unitDisplayName(datum),
    target: {
      toolId: TANK_TOOL_ID,
      entryId: datum.id,
    },
  }
}

/**
 * Vehicles and Ordnance groups published from the active-scope Game data
 * projections. Entry ids are stable datum ids used as tool-entry targets.
 */
export function getTankToolPublishedGroups(
  activeVehicles: readonly GameDatum[],
  activeOrdnance: readonly GameDatum[],
): SearchPublishedGroup[] {
  return [
    {
      id: TANK_VEHICLES_SEARCH_GROUP_ID,
      label: TANK_VEHICLES_SEARCH_GROUP_LABEL,
      entries: activeVehicles.map(toPublishedEntry),
    },
    {
      id: TANK_ORDNANCE_SEARCH_GROUP_ID,
      label: TANK_ORDNANCE_SEARCH_GROUP_LABEL,
      entries: activeOrdnance.map(toPublishedEntry),
    },
  ]
}

/**
 * Tank Tool's Super Search registration: available while active vehicles or
 * ordnance exist, declares the unit intent, publishes Vehicles and Ordnance
 * groups, and opens the shared tool surface or a chosen Reference unit.
 */
export function createTankToolSearchProvider(
  deps: TankToolSearchProviderDeps,
): SearchToolProvider {
  const isAvailable = (): boolean =>
    deps.activeVehicles().length > 0 || deps.activeOrdnance().length > 0

  return {
    id: TANK_TOOL_ID,
    label: 'Tank Tool',
    kind: 'tool',
    order: 3,
    names: ['Tank', 'Tanks', 'Vehicles', 'Ordnance', 'Tank Kill'],
    searchIntents: TANK_SEARCH_INTENTS,
    isAvailable,
    publishedGroups: () =>
      getTankToolPublishedGroups(deps.activeVehicles(), deps.activeOrdnance()),
    action: (target) => {
      if (!isAvailable()) return false
      if (target.kind === 'tool' && target.toolId === TANK_TOOL_ID) {
        deps.openTankTool()
        return true
      }
      if (target.kind === 'tool-entry' && target.toolId === TANK_TOOL_ID) {
        deps.openTankTool()
        deps.setTargetUnit(target.entryId)
        return true
      }
      return false
    },
  }
}
