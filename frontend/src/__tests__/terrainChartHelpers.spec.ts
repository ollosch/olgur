import { describe, expect, it } from 'vitest'
import { terrainEffectsChart } from '@/data/asl/terrainEffectsChart'
import {
  defaultTerrainChartPreferences,
  type TerrainChartPreferences,
} from '@/lib/terrainChartPreferences'
import {
  TERRAIN_CHART_SEARCH_PROVIDER_ID,
  TERRAIN_CHART_SEARCH_PROVIDER_LABEL,
  TERRAIN_CHART_TOOL_ID,
  getTerrainChartPublishedEntries,
  getTerrainChartPublishedGroup,
  getVisibleTerrainColumns,
  getVisibleTerrainRows,
  isTerrainChartAvailableSystem,
  isTerrainChartEnabled,
  searchTerrainChart,
} from '@/lib/terrainChart'
import type {
  TerrainChart,
  TerrainChartId,
  TerrainColumnId,
  TerrainEffectsChartDocument,
  TerrainRow,
  TerrainRowCells,
} from '@/types/terrainChart'

const COLUMN_IDS: TerrainColumnId[] = [
  'rule',
  'terrain',
  'example',
  'los',
  'tem',
  'infantry',
  'cavalry',
  'horse_drawn',
  'motorcycle',
  'armored_car',
  'fully_tracked',
  'halftrack',
  'truck',
  'kindle',
  'fortifiable',
  'notes',
]

function makeCells(label: string, rule: string): TerrainRowCells {
  return Object.fromEntries(
    COLUMN_IDS.map((id) => [
      id,
      id === 'terrain' ? label : id === 'rule' ? rule : '',
    ]),
  ) as TerrainRowCells
}

function makeRow(id: string, label: string, rule = '1.'): TerrainRow {
  return {
    id,
    rule,
    label,
    flags: { concealment: false, rallyDrm: false },
    cells: makeCells(label, rule),
  }
}

function makeChart(id: TerrainChartId, rows: TerrainRow[]): TerrainChart {
  return {
    id,
    title: `${id}. TEST CHART`,
    kind: id === 'B' ? 'base' : id === 'F' ? 'dto' : 'pto',
    rows,
    legend: [],
  }
}

describe('terrain chart visibility', () => {
  it('gates base, DTO, and PTO charts from preferences through the shared helper', () => {
    const charts = terrainEffectsChart.charts
    const base = charts.find((chart) => chart.id === 'B')!
    const dto = charts.find((chart) => chart.id === 'F')!
    const pto = charts.find((chart) => chart.id === 'G')!

    expect(isTerrainChartEnabled(base, { dto: false, pto: false })).toBe(true)
    expect(isTerrainChartEnabled(base, { dto: true, pto: true })).toBe(true)
    expect(isTerrainChartEnabled(dto, { dto: false, pto: true })).toBe(false)
    expect(isTerrainChartEnabled(dto, { dto: true, pto: false })).toBe(true)
    expect(isTerrainChartEnabled(pto, { dto: true, pto: false })).toBe(false)
    expect(isTerrainChartEnabled(pto, { dto: false, pto: true })).toBe(true)
  })

  it('recognizes only the ASL system slug as TEC-available', () => {
    expect(isTerrainChartAvailableSystem('asl')).toBe(true)
    expect(isTerrainChartAvailableSystem('bcs')).toBe(false)
    expect(isTerrainChartAvailableSystem('')).toBe(false)
    expect(isTerrainChartAvailableSystem(null)).toBe(false)
    expect(isTerrainChartAvailableSystem(undefined)).toBe(false)
  })

  it('computes visible columns in canonical order with terrain always visible', () => {
    const defaults = defaultTerrainChartPreferences()
    const columnIds = getVisibleTerrainColumns(terrainEffectsChart, defaults).map(
      (column) => column.id,
    )

    expect(columnIds).toEqual([
      'rule',
      'terrain',
      'example',
      'los',
      'tem',
      'infantry',
      'cavalry',
      'horse_drawn',
      'motorcycle',
      'armored_car',
      'fully_tracked',
      'halftrack',
      'truck',
      'fortifiable',
    ])

    const customized: TerrainChartPreferences = {
      pto: false,
      dto: false,
      hiddenColumns: ['terrain', 'truck', 'unknown' as never],
      hiddenRows: [],
    }
    expect(
      getVisibleTerrainColumns(terrainEffectsChart, customized).map(
        (column) => column.id,
      ),
    ).toEqual([
      'rule',
      'terrain',
      'example',
      'los',
      'tem',
      'infantry',
      'cavalry',
      'horse_drawn',
      'motorcycle',
      'armored_car',
      'fully_tracked',
      'halftrack',
      'kindle',
      'fortifiable',
      'notes',
    ])
  })

  it('shows only B rows alphabetically by label with chart metadata by default', () => {
    const rows = getVisibleTerrainRows(
      terrainEffectsChart,
      defaultTerrainChartPreferences(),
    )

    expect(rows).toHaveLength(49)
    expect(
      rows.every(
        (row) =>
          row.chartId === 'B' &&
          row.chartKind === 'base' &&
          row.chartTitle === 'B. TERRAIN CHART',
      ),
    ).toBe(true)
    expect(rows[0]?.label).toBe('Bocage')
    expect(rows[48]?.label).toBe('Wrecked Rail Cars')

    const lowercaseLabels = rows.map((row) => row.label.toLowerCase())
    expect(lowercaseLabels).toEqual(
      [...lowercaseLabels].sort((a, b) => a.localeCompare(b)),
    )

    const woods = rows.find((row) => row.id === 'b-woods')
    const sourceWoods = terrainEffectsChart.charts[0]?.rows.find(
      (row) => row.id === 'b-woods',
    )
    expect(woods).toBeDefined()
    expect(woods?.rule).toBe('13.')
    expect(woods?.crossRef).toBeUndefined()
    expect(woods?.flags).toEqual(sourceWoods?.flags)
    expect(woods?.cells).toEqual(sourceWoods?.cells)
  })

  it('includes F rows only with DTO and G rows only with PTO', () => {
    const base: TerrainChartPreferences = {
      pto: false,
      dto: false,
      hiddenColumns: [],
      hiddenRows: [],
    }

    const dtoRows = getVisibleTerrainRows(terrainEffectsChart, {
      ...base,
      dto: true,
    })
    expect(dtoRows).toHaveLength(66)
    expect(dtoRows.filter((row) => row.chartId === 'F')).toHaveLength(17)
    expect(dtoRows.some((row) => row.chartId === 'G')).toBe(false)
    expect(
      dtoRows.find((row) => row.id === 'f-candelabra-trees'),
    ).toMatchObject({
      chartId: 'F',
      chartKind: 'dto',
      chartTitle: 'F. DESERT TERRAIN CHART',
      label: 'Candelabra Trees',
    })

    const ptoRows = getVisibleTerrainRows(terrainEffectsChart, {
      ...base,
      pto: true,
    })
    expect(ptoRows).toHaveLength(71)
    expect(ptoRows.filter((row) => row.chartId === 'G')).toHaveLength(22)
    expect(ptoRows.some((row) => row.chartId === 'F')).toBe(false)
    expect(ptoRows.find((row) => row.id === 'g-dense-jungle')).toMatchObject({
      chartId: 'G',
      chartKind: 'pto',
      chartTitle: 'G. PTO TERRAIN CHART',
      label: 'Dense Jungle dmn',
    })

    const allRows = getVisibleTerrainRows(terrainEffectsChart, {
      ...base,
      dto: true,
      pto: true,
    })
    expect(allRows).toHaveLength(88)
    expect(allRows.filter((row) => row.chartId === 'B')).toHaveLength(49)
    expect(allRows.filter((row) => row.chartId === 'F')).toHaveLength(17)
    expect(allRows.filter((row) => row.chartId === 'G')).toHaveLength(22)
  })

  it('renders one flat alphabetical list with duplicate labels tie-broken by chart order', () => {
    const rows = getVisibleTerrainRows(terrainEffectsChart, {
      pto: true,
      dto: true,
      hiddenColumns: [],
      hiddenRows: [],
    })
    const ids = rows.map((row) => row.id)

    expect(ids.indexOf('b-open-ground')).toBeLessThan(ids.indexOf('f-open-ground'))
    expect(ids.indexOf('b-cactus-hedge')).toBeLessThan(ids.indexOf('f-cactus-hedge'))
    expect(ids.indexOf('b-hillside-wall-hedge')).toBeLessThan(
      ids.indexOf('f-hillside-wall-hedge'),
    )
    expect(ids.indexOf('b-vineyard')).toBeLessThan(ids.indexOf('f-vineyard'))
    expect(ids.indexOf('b-open-ground')).toBeGreaterThan(ids.indexOf('b-minefield'))

    const lowercaseLabels = rows.map((row) => row.label.toLowerCase())
    expect(lowercaseLabels).toEqual(
      [...lowercaseLabels].sort((a, b) => a.localeCompare(b)),
    )
  })

  it('removes hidden rows and ignores unknown row ids', () => {
    const rows = getVisibleTerrainRows(terrainEffectsChart, {
      pto: true,
      dto: true,
      hiddenColumns: [],
      hiddenRows: [
        'unknown-row',
        'f-sand',
        'b-woods',
        'g-cave',
        'f-sand',
      ],
    })

    expect(rows).toHaveLength(85)
    expect(rows.some((row) => row.id === 'b-woods')).toBe(false)
    expect(rows.some((row) => row.id === 'f-sand')).toBe(false)
    expect(rows.some((row) => row.id === 'g-cave')).toBe(false)
    expect(rows.filter((row) => row.chartId === 'B')).toHaveLength(48)
    expect(rows.filter((row) => row.chartId === 'F')).toHaveLength(16)
    expect(rows.filter((row) => row.chartId === 'G')).toHaveLength(21)

    expect(
      getVisibleTerrainRows(terrainEffectsChart, {
        pto: false,
        dto: false,
        hiddenColumns: [],
        hiddenRows: ['f-sand', 'g-cave'],
      }),
    ).toHaveLength(49)
  })

  it('sorts case-insensitively and tie-breaks B, F, G then source order', () => {
    const synthetic: TerrainEffectsChartDocument = {
      version: 1,
      columns: terrainEffectsChart.columns,
      charts: [
        makeChart('G', [makeRow('g-row', 'Woods', '1.')]),
        makeChart('F', [makeRow('f-row', 'WOODS', '1.')]),
        makeChart('B', [
          makeRow('b-z', 'Woods', '2.'),
          makeRow('b-a', 'apple', '3.'),
          makeRow('b-w', 'woods', '1.'),
        ]),
      ],
    }

    const rows = getVisibleTerrainRows(synthetic, {
      pto: true,
      dto: true,
      hiddenColumns: [],
      hiddenRows: [],
    })

    expect(rows.map((row) => row.id)).toEqual([
      'b-a',
      'b-z',
      'b-w',
      'f-row',
      'g-row',
    ])
  })
})

describe('terrain chart in-tool search', () => {
  it('returns normal visible rows for empty or whitespace queries without mutating preferences', () => {
    const preferences = defaultTerrainChartPreferences()
    const snapshot = structuredClone(preferences)
    const visible = getVisibleTerrainRows(terrainEffectsChart, preferences)

    for (const query of ['', '   ']) {
      const result = searchTerrainChart(terrainEffectsChart, preferences, query)
      expect(result.matches.map((row) => row.id)).toEqual(
        visible.map((row) => row.id),
      )
      expect(result.matchCount).toBe(49)
      expect(result.hiddenChartHints).toEqual([])
    }
    expect(preferences).toEqual(snapshot)
  })

  it('ranks label matches exact, then prefix, then contains, case-insensitively', () => {
    const preferences = defaultTerrainChartPreferences()

    expect(
      searchTerrainChart(terrainEffectsChart, preferences, 'wooDS').matches.map(
        (row) => row.label,
      ),
    ).toEqual(['Woods', 'Light Woods', 'Stream-Woods'])

    expect(
      searchTerrainChart(terrainEffectsChart, preferences, 'wood').matches.map(
        (row) => row.id,
      ),
    ).toEqual([
      'b-wooden-building',
      'b-woods',
      'b-light-woods',
      'b-stream-woods',
    ])

    expect(
      searchTerrainChart(terrainEffectsChart, preferences, '  wood  ').matches.map(
        (row) => row.id,
      ),
    ).toEqual([
      'b-wooden-building',
      'b-woods',
      'b-light-woods',
      'b-stream-woods',
    ])
  })

  it('uses rule and crossRef as lower-priority secondary matches', () => {
    const preferences = defaultTerrainChartPreferences()
    const result = searchTerrainChart(terrainEffectsChart, preferences, '13.')

    expect(result.matchCount).toBe(1)
    expect(result.matches.map((row) => row.id)).toEqual(['b-woods'])
    expect(result.hiddenChartHints).toEqual([
      {
        chartId: 'F',
        chartTitle: 'F. DESERT TERRAIN CHART',
        chartKind: 'dto',
        count: 6,
        rowIds: [
          'f-broken-ground',
          'f-cactus-hedge',
          'f-cactus-patch',
          'f-olive-grove',
          'f-vineyard',
          'f-candelabra-trees',
        ],
      },
      {
        chartId: 'G',
        chartTitle: 'G. PTO TERRAIN CHART',
        chartKind: 'pto',
        count: 7,
        rowIds: [
          'g-beach-slight',
          'g-beach-moderate',
          'g-beach-steep',
          'g-ocean',
          'g-reef',
          'g-seawall',
          'g-pier',
        ],
      },
    ])

    const crossRefResult = searchTerrainChart(
      terrainEffectsChart,
      preferences,
      'b9.6',
    )
    expect(crossRefResult.matches).toEqual([])
    expect(crossRefResult.matchCount).toBe(0)
    expect(crossRefResult.hiddenChartHints).toEqual([
      {
        chartId: 'F',
        chartTitle: 'F. DESERT TERRAIN CHART',
        chartKind: 'dto',
        count: 1,
        rowIds: ['f-hillside-wall-hedge'],
      },
    ])
  })

  it('ranks label matches ahead of rule and crossRef matches', () => {
    const synthetic: TerrainEffectsChartDocument = {
      version: 1,
      columns: terrainEffectsChart.columns,
      charts: [
        makeChart('B', [
          makeRow('b-rule', 'Thing', '7.5'),
          makeRow('b-label', '7.5 Special', '1.'),
        ]),
      ],
    }

    expect(
      searchTerrainChart(
        synthetic,
        defaultTerrainChartPreferences(),
        '7.5',
      ).matches.map((row) => row.id),
    ).toEqual(['b-label', 'b-rule'])
  })

  it('hints hidden F/G charts with matching rows and counts', () => {
    const preferences = defaultTerrainChartPreferences()
    const jungle = searchTerrainChart(terrainEffectsChart, preferences, 'jungle')

    expect(jungle.matches).toEqual([])
    expect(jungle.matchCount).toBe(0)
    expect(jungle.hiddenChartHints).toEqual([
      {
        chartId: 'G',
        chartTitle: 'G. PTO TERRAIN CHART',
        chartKind: 'pto',
        count: 2,
        rowIds: ['g-light-jungle', 'g-dense-jungle'],
      },
    ])

    const ptoPreferences: TerrainChartPreferences = {
      ...preferences,
      pto: true,
    }
    const visibleJungle = searchTerrainChart(
      terrainEffectsChart,
      ptoPreferences,
      'jungle',
    )
    expect(visibleJungle.matches.map((row) => row.id)).toEqual([
      'g-dense-jungle',
      'g-light-jungle',
    ])
    expect(visibleJungle.hiddenChartHints).toEqual([])

    const cactusDefault = searchTerrainChart(
      terrainEffectsChart,
      preferences,
      'cactus',
    )
    expect(cactusDefault.matches.map((row) => row.id)).toEqual([
      'b-cactus-hedge',
      'b-cactus-patch',
    ])
    expect(cactusDefault.hiddenChartHints).toEqual([
      {
        chartId: 'F',
        chartTitle: 'F. DESERT TERRAIN CHART',
        chartKind: 'dto',
        count: 2,
        rowIds: ['f-cactus-hedge', 'f-cactus-patch'],
      },
    ])

    const cactusDto = searchTerrainChart(
      terrainEffectsChart,
      { ...preferences, dto: true },
      'cactus',
    )
    expect(cactusDto.matches.map((row) => row.id)).toEqual([
      'b-cactus-hedge',
      'f-cactus-hedge',
      'b-cactus-patch',
      'f-cactus-patch',
    ])
    expect(cactusDto.hiddenChartHints).toEqual([])
  })

  it('excludes hidden rows and does not hint a chart when matching rows are row-hidden', () => {
    const preferences: TerrainChartPreferences = {
      ...defaultTerrainChartPreferences(),
      pto: true,
      hiddenRows: ['b-woods', 'g-light-jungle'],
    }
    const snapshot = structuredClone(preferences)

    const woods = searchTerrainChart(terrainEffectsChart, preferences, 'woods')
    expect(woods.matches.map((row) => row.id)).toEqual([
      'b-light-woods',
      'b-stream-woods',
    ])
    expect(woods.matchCount).toBe(2)

    const jungle = searchTerrainChart(terrainEffectsChart, preferences, 'jungle')
    expect(jungle.matches.map((row) => row.id)).toEqual(['g-dense-jungle'])

    const hiddenAll: TerrainChartPreferences = {
      ...preferences,
      hiddenRows: ['g-light-jungle', 'g-dense-jungle'],
    }
    const noJungle = searchTerrainChart(
      terrainEffectsChart,
      hiddenAll,
      'jungle',
    )
    expect(noJungle.matches).toEqual([])
    expect(noJungle.hiddenChartHints).toEqual([])

    const hiddenChartRow = searchTerrainChart(
      terrainEffectsChart,
      {
        ...defaultTerrainChartPreferences(),
        hiddenRows: ['f-sand'],
      },
      'sand',
    )
    expect(hiddenChartRow.matches).toEqual([])
    expect(hiddenChartRow.hiddenChartHints).toEqual([])

    expect(preferences).toEqual(snapshot)
  })

  it('returns no matches and no hints for unmatched queries', () => {
    const result = searchTerrainChart(
      terrainEffectsChart,
      defaultTerrainChartPreferences(),
      'zzzz-nothing',
    )
    expect(result.matches).toEqual([])
    expect(result.matchCount).toBe(0)
    expect(result.hiddenChartHints).toEqual([])
  })
})

describe('terrain chart published search entries', () => {
  it('maps every TEC row across B, F, and G to a published entry regardless of preferences', () => {
    expect(TERRAIN_CHART_TOOL_ID).toBe('terrain-chart')
    expect(TERRAIN_CHART_SEARCH_PROVIDER_ID).toBe('terrain')
    expect(TERRAIN_CHART_SEARCH_PROVIDER_LABEL).toBe('Terrain')

    const entries = getTerrainChartPublishedEntries()
    expect(entries).toHaveLength(88)
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(88)
    expect(entries.every((entry) => entry.target.toolId === 'terrain-chart')).toBe(
      true,
    )
    expect(
      entries.every((entry) => entry.target.entryId === entry.id),
    ).toBe(true)

    expect(entries.find((entry) => entry.id === 'b-woods')).toEqual({
      id: 'b-woods',
      label: 'Woods',
      aliases: ['13.'],
      snippet: 'B · 13. · Woods',
      target: { toolId: 'terrain-chart', entryId: 'b-woods' },
    })
    expect(entries.find((entry) => entry.id === 'f-hillside-wall-hedge')).toEqual({
      id: 'f-hillside-wall-hedge',
      label: 'Hillside Wall/Hedge',
      aliases: ['10.', '(B9.6)'],
      snippet: 'F · 10. · Hillside Wall/Hedge',
      target: {
        toolId: 'terrain-chart',
        entryId: 'f-hillside-wall-hedge',
      },
    })
    expect(entries.find((entry) => entry.id === 'g-dense-jungle')).toEqual({
      id: 'g-dense-jungle',
      label: 'Dense Jungle dmn',
      aliases: ['2.2'],
      snippet: 'G · 2.2 · Dense Jungle dmn',
      target: { toolId: 'terrain-chart', entryId: 'g-dense-jungle' },
    })
  })

  it('orders entries alphabetically by label then chart/rule', () => {
    const entries = getTerrainChartPublishedEntries(terrainEffectsChart)

    const lowercaseLabels = entries.map((entry) => entry.label.toLowerCase())
    expect(lowercaseLabels).toEqual(
      [...lowercaseLabels].sort((a, b) => a.localeCompare(b)),
    )
    expect(entries[0]?.label).toBe('Bamboo dmn')
    expect(entries[87]?.label).toBe('Wrecked Rail Cars')

    const openGround = entries.filter((entry) => entry.label === 'Open Ground')
    expect(openGround.map((entry) => entry.snippet)).toEqual([
      'B · 1. · Open Ground',
      'F · 1. · Open Ground',
    ])
    expect(openGround.map((entry) => entry.id)).toEqual([
      'b-open-ground',
      'f-open-ground',
    ])
  })

  it('disambiguates duplicate labels through chart and rule snippets', () => {
    const entries = getTerrainChartPublishedEntries()
    const byLabel = new Map<string, string[]>()
    for (const entry of entries) {
      const snippets = byLabel.get(entry.label) ?? []
      snippets.push(entry.snippet ?? '')
      byLabel.set(entry.label, snippets)
    }

    const duplicateLabels = [...byLabel.entries()].filter(
      ([, snippets]) => snippets.length > 1,
    )
    expect(duplicateLabels.length).toBeGreaterThan(0)
    expect(
      duplicateLabels.every(
        ([, snippets]) => new Set(snippets).size === snippets.length,
      ),
    ).toBe(true)
    expect(byLabel.get('Vineyard')).toEqual([
      'B · 12.7 · Vineyard',
      'F · 13.6 · Vineyard',
    ])
  })

  it('builds the Terrain search provider group shape', () => {
    const group = getTerrainChartPublishedGroup()
    expect(group).toEqual({
      id: 'terrain',
      label: 'Terrain',
      entries: getTerrainChartPublishedEntries(),
    })
  })
})
