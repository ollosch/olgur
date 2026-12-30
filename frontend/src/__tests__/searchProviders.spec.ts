import { describe, expect, it, vi } from 'vitest'
import {
  BUILT_IN_SEARCH_PROVIDERS,
  createBuiltInSearchProviders,
  search,
} from '@/lib/search'
import {
  createSearchProviderRegistry,
  type SearchToolProvider,
} from '@/lib/searchProviders'
import {
  TABLE_TOOL_ID,
  createTableSearchProvider,
} from '@/tools/table/lib/tableSearch'
import {
  SOP_TOOL_ID,
  createSopSearchProvider,
} from '@/tools/sop/lib/sopSearch'
import {
  TERRAIN_CHART_TOOL_ID,
  createTerrainChartSearchProvider,
  getTerrainChartPublishedGroup,
} from '@/tools/terrain-chart/lib/terrainChart'
import {
  TANK_TOOL_ID,
  createTankToolSearchProvider,
} from '@/tools/tank/lib/tankToolSearch'
import type { SearchPublishedGroup } from '@/lib/search'
import { makeGameDatum, makeRule } from './helpers/fakeContentSource'
import {
  makeOrdnanceContent,
  makeVehicleContent,
} from './helpers/aslUnitFixtures'

const table = (id: string, name = `Table ${id}`) =>
  makeGameDatum(id, { module_id: 'core', type: 'table', name, slug: id })

const sop = (id = 'sop-1') =>
  makeGameDatum(id, {
    module_id: 'core',
    type: 'sop',
    name: 'Sequence of Play',
    slug: 'sop',
  })

function toolRegistry(providers: readonly SearchToolProvider[]) {
  return createSearchProviderRegistry({ resultProviders: [], toolProviders: providers })
}

function publishedGroup(id: string): SearchPublishedGroup {
  return {
    id,
    label: id,
    entries: [
      {
        id: `${id}-entry`,
        label: `${id} entry`,
        target: { toolId: id, entryId: `${id}-entry` },
      },
    ],
  }
}

describe('search tool registry', () => {
  it('collects available tool entries in provider order with tool targets', () => {
    const providers: SearchToolProvider[] = [
      {
        id: 'alpha',
        label: 'Alpha Tool',
        kind: 'tool',
        order: 0,
        names: ['Alpha', 'A'],
        isAvailable: () => true,
        action: () => true,
      },
      {
        id: 'hidden',
        label: 'Hidden Tool',
        kind: 'tool',
        order: 1,
        names: ['Hidden'],
        isAvailable: () => false,
        action: () => true,
      },
      {
        id: 'beta',
        label: 'Beta Tool',
        kind: 'tool',
        order: 2,
        names: ['Beta'],
        isAvailable: () => true,
        action: () => true,
      },
    ]

    const registry = toolRegistry(providers)

    expect(registry.toolEntries()).toEqual([
      {
        id: 'alpha',
        label: 'Alpha Tool',
        names: ['Alpha', 'A'],
        target: { kind: 'tool', toolId: 'alpha' },
      },
      {
        id: 'beta',
        label: 'Beta Tool',
        names: ['Beta'],
        target: { kind: 'tool', toolId: 'beta' },
      },
    ])
  })

  it('collects published groups only from available providers in input order', () => {
    const providers: SearchToolProvider[] = [
      {
        id: 'alpha',
        label: 'Alpha',
        kind: 'tool',
        order: 2,
        names: ['Alpha'],
        isAvailable: () => true,
        publishedGroups: () => [publishedGroup('alpha')],
        action: () => true,
      },
      {
        id: 'hidden',
        label: 'Hidden',
        kind: 'tool',
        order: 1,
        names: ['Hidden'],
        isAvailable: () => false,
        publishedGroups: () => [publishedGroup('hidden')],
        action: () => true,
      },
      {
        id: 'beta',
        label: 'Beta',
        kind: 'tool',
        order: 0,
        names: ['Beta'],
        isAvailable: () => true,
        publishedGroups: () => [publishedGroup('beta')],
        action: () => true,
      },
    ]

    const registry = toolRegistry(providers)

    expect(registry.publishedGroups().map((group) => group.id)).toEqual([
      'alpha',
      'beta',
    ])
  })

  it('orders tool entries by provider order metadata then input index', () => {
    const providers: SearchToolProvider[] = [
      {
        id: 'gamma',
        label: 'Gamma',
        kind: 'tool',
        order: 2,
        names: ['Gamma'],
        isAvailable: () => true,
        action: () => true,
      },
      {
        id: 'beta',
        label: 'Beta',
        kind: 'tool',
        order: 0,
        names: ['Beta'],
        isAvailable: () => true,
        action: () => true,
      },
      {
        id: 'alpha',
        label: 'Alpha',
        kind: 'tool',
        order: 0,
        names: ['Alpha'],
        isAvailable: () => true,
        action: () => true,
      },
    ]

    const registry = toolRegistry(providers)

    expect(registry.toolEntries().map((entry) => entry.id)).toEqual([
      'beta',
      'alpha',
      'gamma',
    ])
  })

  it('exposes available search intents and filters published groups by intent', () => {
    const providers: SearchToolProvider[] = [
      {
        id: 'units-alpha',
        label: 'Unit Alpha',
        kind: 'tool',
        order: 0,
        names: ['Unit Alpha'],
        isAvailable: () => true,
        searchIntents: ['units'],
        publishedGroups: () => [publishedGroup('units-alpha')],
        action: () => true,
      },
      {
        id: 'plain',
        label: 'Plain',
        kind: 'tool',
        order: 1,
        names: ['Plain'],
        isAvailable: () => true,
        publishedGroups: () => [publishedGroup('plain')],
        action: () => true,
      },
      {
        id: 'hidden-units',
        label: 'Hidden Units',
        kind: 'tool',
        order: 2,
        names: ['Hidden Units'],
        isAvailable: () => false,
        searchIntents: ['units'],
        publishedGroups: () => [publishedGroup('hidden-units')],
        action: () => true,
      },
    ]
    const registry = toolRegistry(providers)

    expect(registry.availableIntents()).toEqual(['units'])
    expect(registry.publishedGroups().map((group) => group.id)).toEqual([
      'units-alpha',
      'plain',
    ])
    expect(
      registry
        .publishedGroups({ intent: 'units' })
        .map((group) => group.id),
    ).toEqual(['units-alpha'])
  })

  it('reports no available search intents when only unavailable or undeclared providers exist', () => {
    const providers: SearchToolProvider[] = [
      {
        id: 'plain',
        label: 'Plain',
        kind: 'tool',
        order: 0,
        names: ['Plain'],
        isAvailable: () => true,
        publishedGroups: () => [publishedGroup('plain')],
        action: () => true,
      },
      {
        id: 'hidden-units',
        label: 'Hidden Units',
        kind: 'tool',
        order: 1,
        names: ['Hidden Units'],
        isAvailable: () => false,
        searchIntents: ['units'],
        publishedGroups: () => [publishedGroup('hidden-units')],
        action: () => true,
      },
    ]
    const registry = toolRegistry(providers)

    expect(registry.availableIntents()).toEqual([])
    expect(registry.publishedGroups({ intent: 'units' })).toEqual([])
    expect(registry.publishedGroups().map((group) => group.id)).toEqual(['plain'])
  })

  it('dispatches tool and tool-entry targets to the matching available provider', () => {
    const alphaAction = vi.fn(() => true)
    const betaAction = vi.fn(() => true)
    const hiddenAction = vi.fn(() => true)
    const providers: SearchToolProvider[] = [
      {
        id: 'alpha',
        label: 'Alpha',
        kind: 'tool',
        order: 0,
        names: ['Alpha'],
        isAvailable: () => true,
        action: alphaAction,
      },
      {
        id: 'beta',
        label: 'Beta',
        kind: 'tool',
        order: 1,
        names: ['Beta'],
        isAvailable: () => true,
        action: betaAction,
      },
      {
        id: 'hidden',
        label: 'Hidden',
        kind: 'tool',
        order: 2,
        names: ['Hidden'],
        isAvailable: () => false,
        action: hiddenAction,
      },
    ]
    const registry = toolRegistry(providers)

    const toolTarget = { kind: 'tool' as const, toolId: 'alpha' }
    const entryTarget = {
      kind: 'tool-entry' as const,
      toolId: 'beta',
      entryId: 'entry-1',
    }

    expect(registry.performAction(toolTarget)).toBe(true)
    expect(alphaAction).toHaveBeenCalledWith(toolTarget)
    expect(betaAction).not.toHaveBeenCalled()

    expect(registry.performAction(entryTarget)).toBe(true)
    expect(betaAction).toHaveBeenCalledWith(entryTarget)

    expect(
      registry.performAction({ kind: 'tool', toolId: 'hidden' }),
    ).toBe(false)
    expect(hiddenAction).not.toHaveBeenCalled()
    expect(
      registry.performAction({ kind: 'tool', toolId: 'missing' }),
    ).toBe(false)
  })

  it('returns false for non-tool targets and when a provider declines the target', () => {
    const decline = vi.fn(() => false)
    const registry = toolRegistry([
      {
        id: 'alpha',
        label: 'Alpha',
        kind: 'tool',
        order: 0,
        names: ['Alpha'],
        isAvailable: () => true,
        action: decline,
      },
    ])

    expect(
      registry.performAction({ kind: 'table', tableId: 't1', moduleId: 'core' }),
    ).toBe(false)
    expect(decline).not.toHaveBeenCalled()

    expect(
      registry.performAction({ kind: 'tool', toolId: 'alpha' }),
    ).toBe(false)
    expect(decline).toHaveBeenCalled()
  })
})

describe('search provider registry', () => {
  it('exposes built-in kind providers with label, order, availability, and pure rank/toResult', () => {
    expect(
      BUILT_IN_SEARCH_PROVIDERS.map((provider) => ({
        id: provider.id,
        kind: provider.kind,
        label: provider.label,
        order: provider.order,
      })),
    ).toEqual([
      { id: 'table', kind: 'table', label: 'Tables', order: 0 },
      { id: 'sop', kind: 'sop', label: 'Sequence of Play', order: 1 },
      { id: 'tool', kind: 'tool', label: 'Tools', order: 2 },
      { id: 'index', kind: 'index', label: 'Index entries', order: 4 },
      { id: 'rule', kind: 'rule', label: 'Rules', order: 5 },
    ])

    const ruleProvider = BUILT_IN_SEARCH_PROVIDERS.find(
      (provider) => provider.kind === 'rule',
    )!
    const input = {
      query: 'fire',
      rules: [makeRule('r1', { module_id: 'core', number: '1.2', title: 'Fire' })],
      activeModuleIds: ['core'],
    }
    const matches = ruleProvider.rank(input, 'fire')

    expect(matches).toHaveLength(1)
    expect(ruleProvider.toResult(matches[0])).toEqual({
      kind: 'rule',
      id: 'r1',
      label: '1.2 Fire',
      target: { kind: 'rule', ruleId: 'r1', moduleId: 'core' },
    })
    expect(ruleProvider.isAvailable?.(input)).toBe(true)
    expect(ruleProvider.isAvailable?.({ query: 'fire' })).toBe(false)
  })

  it('composes result-kind providers and tool providers behind generic actions', () => {
    const tableAction = vi.fn(() => true)
    const toolAction = vi.fn(
      (target: { kind: string; toolId?: string }) =>
        target.kind === 'tool' && target.toolId === 'alpha',
    )
    const resultProviders = createBuiltInSearchProviders({ table: tableAction })
    const registry = createSearchProviderRegistry({
      resultProviders,
      toolProviders: [
        {
          id: 'alpha',
          label: 'Alpha',
          kind: 'tool',
          order: 0,
          names: ['Alpha'],
          isAvailable: () => true,
          action: toolAction,
        },
      ],
    })
    const tableTarget = { kind: 'table' as const, tableId: 't1', moduleId: 'core' }

    expect(registry.providers).toBe(resultProviders)
    expect(registry.toolEntries().map((entry) => entry.id)).toEqual(['alpha'])
    expect(registry.performAction(tableTarget)).toBe(true)
    expect(tableAction).toHaveBeenCalledWith(tableTarget)
    expect(registry.performAction({ kind: 'tool', toolId: 'alpha' })).toBe(true)
    expect(toolAction).toHaveBeenCalledTimes(1)
    expect(registry.performAction({ kind: 'sop', sopId: 'sop-1' })).toBe(false)
    expect(registry.performAction({ kind: 'tool', toolId: 'missing' })).toBe(false)
  })
})

describe('table search provider', () => {
  it('is available only with active tables and toggles the first active table', () => {
    let activeTables = [table('t1'), table('t2')]
    const toggleTable = vi.fn()
    const provider = createTableSearchProvider({
      activeTables: () => activeTables,
      toggleTable,
    })

    expect(provider.id).toBe(TABLE_TOOL_ID)
    expect(provider.id).toBe('tables')
    expect(provider.label).toBe('Tables')
    expect(provider.kind).toBe('tool')
    expect(provider.order).toBe(0)
    expect(provider.names).toEqual(['Tables'])
    expect(provider.isAvailable()).toBe(true)
    expect(provider.publishedGroups).toBeUndefined()

    expect(
      provider.action({ kind: 'tool', toolId: TABLE_TOOL_ID }),
    ).toBe(true)
    expect(toggleTable).toHaveBeenCalledWith('t1')

    activeTables = []
    expect(provider.isAvailable()).toBe(false)
  })

  it('passes null when no active table is available and ignores other targets', () => {
    const toggleTable = vi.fn()
    const provider = createTableSearchProvider({
      activeTables: () => [],
      toggleTable,
    })

    expect(provider.action({ kind: 'tool', toolId: TABLE_TOOL_ID })).toBe(
      true,
    )
    expect(toggleTable).toHaveBeenCalledWith(null)

    toggleTable.mockClear()
    expect(provider.action({ kind: 'tool', toolId: 'other' })).toBe(false)
    expect(
      provider.action({
        kind: 'tool-entry',
        toolId: TABLE_TOOL_ID,
        entryId: 'entry',
      }),
    ).toBe(false)
    expect(toggleTable).not.toHaveBeenCalled()
  })
})

describe('Sequence of Play search provider', () => {
  it('is available only with an active SOP and toggles it', () => {
    let activeSop: ReturnType<typeof sop> | null = sop()
    const toggleSop = vi.fn()
    const provider = createSopSearchProvider({
      activeSop: () => activeSop,
      toggleSop,
    })

    expect(provider.id).toBe(SOP_TOOL_ID)
    expect(provider.id).toBe('sop')
    expect(provider.label).toBe('Sequence of Play')
    expect(provider.kind).toBe('tool')
    expect(provider.order).toBe(1)
    expect(provider.names).toEqual(['SOP', 'Sequence of Play'])
    expect(provider.publishedGroups).toBeUndefined()
    expect(provider.isAvailable()).toBe(true)

    expect(provider.action({ kind: 'tool', toolId: SOP_TOOL_ID })).toBe(true)
    expect(toggleSop).toHaveBeenCalledTimes(1)

    activeSop = null
    expect(provider.isAvailable()).toBe(false)
    expect(provider.action({ kind: 'tool', toolId: SOP_TOOL_ID })).toBe(false)
    expect(toggleSop).toHaveBeenCalledTimes(1)
  })
})

describe('Terrain Effects Chart search provider', () => {
  it('is available only on ASL with exact aliases and the Terrain published group', () => {
    let slug: string | null | undefined = 'asl'
    const provider = createTerrainChartSearchProvider({
      systemSlug: () => slug,
      clearSelection: vi.fn(),
      openTerrainChart: vi.fn(),
      setTargetRow: vi.fn(),
    })

    expect(provider.id).toBe(TERRAIN_CHART_TOOL_ID)
    expect(provider.id).toBe('terrain-chart')
    expect(provider.label).toBe('Terrain Effects Chart')
    expect(provider.kind).toBe('tool')
    expect(provider.order).toBe(2)
    expect(provider.names).toEqual(['Terrain', 'TEC', 'Terrain Chart'])
    expect(provider.isAvailable()).toBe(true)
    expect(provider.publishedGroups?.()).toEqual([
      getTerrainChartPublishedGroup(),
    ])

    slug = 'bcs'
    expect(provider.isAvailable()).toBe(false)
    slug = null
    expect(provider.isAvailable()).toBe(false)
  })

  it('clears selection and opens the chart for its tool target', () => {
    const events: string[] = []
    const provider = createTerrainChartSearchProvider({
      systemSlug: () => 'asl',
      clearSelection: () => events.push('clear-selection'),
      openTerrainChart: () => events.push('open-chart'),
      setTargetRow: (entryId) => events.push(`target:${entryId}`),
    })

    expect(
      provider.action({
        kind: 'tool',
        toolId: TERRAIN_CHART_TOOL_ID,
      }),
    ).toBe(true)
    expect(events).toEqual(['clear-selection', 'open-chart'])
  })

  it('opens the chart and sets the target row for its tool-entry target', () => {
    const events: string[] = []
    const provider = createTerrainChartSearchProvider({
      systemSlug: () => 'asl',
      clearSelection: () => events.push('clear-selection'),
      openTerrainChart: () => events.push('open-chart'),
      setTargetRow: (entryId) => events.push(`target:${entryId}`),
    })

    expect(
      provider.action({
        kind: 'tool-entry',
        toolId: TERRAIN_CHART_TOOL_ID,
        entryId: 'b-woods',
      }),
    ).toBe(true)
    expect(events).toEqual(['open-chart', 'target:b-woods'])
  })

  it('ignores other targets', () => {
    const provider = createTerrainChartSearchProvider({
      systemSlug: () => 'asl',
      clearSelection: vi.fn(),
      openTerrainChart: vi.fn(),
      setTargetRow: vi.fn(),
    })

    expect(
      provider.action({
        kind: 'tool',
        toolId: 'other',
      }),
    ).toBe(false)
    expect(
      provider.action({
        kind: 'tool-entry',
        toolId: 'other',
        entryId: 'entry',
      }),
    ).toBe(false)
    expect(
      provider.action({
        kind: 'rule',
        ruleId: 'r1',
        moduleId: 'core',
      }),
    ).toBe(false)
  })
})

describe('Tank Tool search provider', () => {
  function vehicle(id: string, name: string) {
    return makeGameDatum(id, {
      module_id: 'core',
      type: 'vehicle',
      slug: id,
      name: `Datum ${name}`,
      content: makeVehicleContent({ id, name }) as unknown as Record<string, unknown>,
    })
  }

  function ordnance(id: string, name: string) {
    return makeGameDatum(id, {
      module_id: 'core',
      type: 'ordnance',
      slug: id,
      name: `Datum ${name}`,
      content: makeOrdnanceContent({ id, name }) as unknown as Record<string, unknown>,
    })
  }

  it('is available when tank data exists, preserves aliases, and opens the tool', () => {
    let activeVehicles = [vehicle('v-panther', 'Panther')]
    let activeOrdnance = [ordnance('o-bazooka', 'Bazooka')]
    const openTankTool = vi.fn()
    const provider = createTankToolSearchProvider({
      activeVehicles: () => activeVehicles,
      activeOrdnance: () => activeOrdnance,
      openTankTool,
      setTargetUnit: vi.fn(),
    })

    expect(provider.id).toBe(TANK_TOOL_ID)
    expect(provider.id).toBe('tank')
    expect(provider.label).toBe('Tank Tool')
    expect(provider.kind).toBe('tool')
    expect(provider.order).toBe(3)
    expect(provider.names).toEqual([
      'Tank',
      'Tanks',
      'Vehicles',
      'Ordnance',
      'Tank Kill',
    ])
    expect(provider.searchIntents).toEqual(['units'])
    expect(provider.isAvailable()).toBe(true)

    expect(provider.action({ kind: 'tool', toolId: TANK_TOOL_ID })).toBe(true)
    expect(openTankTool).toHaveBeenCalledTimes(1)

    activeVehicles = []
    activeOrdnance = []
    expect(provider.isAvailable()).toBe(false)
    expect(provider.action({ kind: 'tool', toolId: TANK_TOOL_ID })).toBe(false)
    expect(provider.action({
      kind: 'tool-entry',
      toolId: TANK_TOOL_ID,
      entryId: 'v-panther',
    })).toBe(false)
    expect(openTankTool).toHaveBeenCalledTimes(1)
  })

  it('publishes Vehicles and Ordnance groups from active projections and matches unit names via the shared matcher', () => {
    const provider = createTankToolSearchProvider({
      activeVehicles: () => [vehicle('v-panther', 'Panther')],
      activeOrdnance: () => [ordnance('o-bazooka', 'Bazooka')],
      openTankTool: vi.fn(),
      setTargetUnit: vi.fn(),
    })
    const groups = provider.publishedGroups?.()

    expect(groups).toEqual([
      {
        id: 'vehicles',
        label: 'Vehicles',
        entries: [
          {
            id: 'v-panther',
            label: 'Panther',
            target: { toolId: TANK_TOOL_ID, entryId: 'v-panther' },
          },
        ],
      },
      {
        id: 'ordnance',
        label: 'Ordnance',
        entries: [
          {
            id: 'o-bazooka',
            label: 'Bazooka',
            target: { toolId: TANK_TOOL_ID, entryId: 'o-bazooka' },
          },
        ],
      },
    ])

    const lower = search({ query: 'panther', publishedGroups: groups })
    expect(lower.map((group) => ({
      kind: group.kind,
      key: group.key,
      label: group.label,
      ids: group.results.map((result) => result.id),
    }))).toEqual([
      {
        kind: 'tool-entry',
        key: 'published:vehicles',
        label: 'Vehicles',
        ids: ['v-panther'],
      },
    ])

    expect(search({ query: 'PANTHER', publishedGroups: groups })).toEqual([])
    expect(
      search({ query: 'Panther', publishedGroups: groups })[0]?.results.map(
        (result) => result.id,
      ),
    ).toEqual(['v-panther'])
  })

  it('registers the units intent and filters published groups by intent', () => {
    const activeVehicles = [vehicle('v-panther', 'Panther')]
    const provider = createTankToolSearchProvider({
      activeVehicles: () => activeVehicles,
      activeOrdnance: () => [],
      openTankTool: vi.fn(),
      setTargetUnit: vi.fn(),
    })
    const registry = toolRegistry([provider])

    expect(registry.availableIntents()).toEqual(['units'])
    expect(
      registry.publishedGroups({ intent: 'units' }).map((group) => group.id),
    ).toEqual(['vehicles', 'ordnance'])
  })

  it('opens the tool and selects the chosen unit for a tool-entry target', () => {
    const events: string[] = []
    const provider = createTankToolSearchProvider({
      activeVehicles: () => [vehicle('v-panther', 'Panther')],
      activeOrdnance: () => [],
      openTankTool: () => events.push('open'),
      setTargetUnit: (unitId) => events.push(`target:${unitId}`),
    })

    expect(
      provider.action({
        kind: 'tool-entry',
        toolId: TANK_TOOL_ID,
        entryId: 'v-panther',
      }),
    ).toBe(true)
    expect(events).toEqual(['open', 'target:v-panther'])

    expect(provider.action({ kind: 'tool', toolId: 'other' })).toBe(false)
    expect(
      provider.action({
        kind: 'tool-entry',
        toolId: 'other',
        entryId: 'v-panther',
      }),
    ).toBe(false)
    expect(
      provider.action({ kind: 'rule', ruleId: 'r1', moduleId: 'core' }),
    ).toBe(false)
  })
})
