import { describe, expect, it } from 'vitest'
import { terrainEffectsChart } from '@/tools/terrain-chart/data/terrainEffectsChart'
import type { TerrainColumnId, TerrainRow } from '@/tools/terrain-chart/types'

const CANONICAL_COLUMN_IDS: TerrainColumnId[] = [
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

const F_SOURCE_RULES = [
  '1.',
  '2.',
  '3.',
  '4.',
  '5.',
  '6.',
  '7.',
  '7.5',
  '8.',
  '9.',
  '10.',
  '13.1',
  '13.3',
  '13.4',
  '13.5',
  '13.6',
  '13.7',
]

const G_SOURCE_RULES = [
  '2.',
  '2.2',
  '3.',
  '4.',
  '5.',
  '6.',
  '7.',
  '8.11',
  '8.12',
  '8.13',
  '8.21',
  '9.',
  '11.1',
  '11.2',
  '13.21',
  '13.22',
  '13.23',
  '13.4',
  '13.43',
  '13.6',
  '13.7',
  '14.51',
]

const sourceRules = [
  '1.',
  '2.',
  '3.',
  '4.',
  '5.',
  '6.',
  '7.',
  '8.',
  '9.',
  '9.',
  '9.5',
  '9.6',
  '9.7',
  '10.',
  '11.',
  '12.',
  '12.7',
  '13.',
  '14.',
  '14.7',
  '14.8',
  '15.',
  '16.',
  '17.',
  '18.',
  '19.',
  '20.',
  '21.',
  '22.',
  '23.',
  '23.',
  '24.',
  '25.',
  '26.',
  '27.',
  '28.',
  '29.',
  '30.',
  '32.',
  '32.',
  '32.',
  '32.',
  '32.5',
  '32.57',
  '33.',
  '33.',
  '33.',
  '34.',
  '35.',
  '36.',
  '37.',
  'D10.',
]

function chart(id: 'B' | 'F' | 'G') {
  const found = terrainEffectsChart.charts.find((candidate) => candidate.id === id)
  if (!found) throw new Error(`Missing canonical ${id} chart`)
  return found
}

function chartB() {
  return chart('B')
}

function findRow(id: string): TerrainRow {
  const row = chartB().rows.find((candidate) => candidate.id === id)
  if (!row) throw new Error(`Missing row ${id}`)
  return row
}

function findChartRow(chartId: 'F' | 'G', id: string): TerrainRow {
  const row = chart(chartId).rows.find((candidate) => candidate.id === id)
  if (!row) throw new Error(`Missing row ${id}`)
  return row
}

function expectCells(row: TerrainRow, expected: Partial<Record<TerrainColumnId, string>>) {
  for (const [columnId, value] of Object.entries(expected)) {
    expect(row.cells[columnId as TerrainColumnId], `${row.id}.${columnId}`).toBe(value)
  }
}

describe('terrain effects chart schema', () => {
  it('is a version 1 document with the 16 canonical columns in official order', () => {
    expect(terrainEffectsChart.version).toBe(1)
    expect(terrainEffectsChart.columns.map((column) => column.id)).toEqual(CANONICAL_COLUMN_IDS)
    expect(new Set(terrainEffectsChart.columns.map((column) => column.id)).size).toBe(16)
  })

  it('defines column labels, groups, and default visibility', () => {
    expect(
      terrainEffectsChart.columns.map(({ id, label, group, defaultVisible }) => ({
        id,
        label,
        group,
        defaultVisible,
      })),
    ).toEqual([
      { id: 'rule', label: 'Rule#', group: 'identity', defaultVisible: true },
      { id: 'terrain', label: 'Terrain', group: 'identity', defaultVisible: true },
      { id: 'example', label: 'Example', group: 'identity', defaultVisible: true },
      {
        id: 'los',
        label: 'LOS Obstacle/Hindrance',
        group: 'fire',
        defaultVisible: true,
      },
      { id: 'tem', label: 'TEM/Indirect†', group: 'fire', defaultVisible: true },
      { id: 'infantry', label: 'Infantry', group: 'mf', defaultVisible: true },
      { id: 'cavalry', label: 'Cavalry', group: 'mf', defaultVisible: true },
      { id: 'horse_drawn', label: 'Horse Drawn', group: 'mf', defaultVisible: true },
      { id: 'motorcycle', label: 'Motorcycle', group: 'mp', defaultVisible: true },
      { id: 'armored_car', label: 'Armored Car', group: 'mp', defaultVisible: true },
      { id: 'fully_tracked', label: 'Fully Tracked', group: 'mp', defaultVisible: true },
      { id: 'halftrack', label: 'Halftrack', group: 'mp', defaultVisible: true },
      { id: 'truck', label: 'Truck', group: 'mp', defaultVisible: true },
      { id: 'kindle', label: 'Kindle #/Spread #', group: 'misc', defaultVisible: false },
      { id: 'fortifiable', label: 'Fortifiable', group: 'misc', defaultVisible: true },
      { id: 'notes', label: 'Notes', group: 'misc', defaultVisible: false },
    ])
  })

  it('includes the canonical B, F, and G charts in official order', () => {
    expect(terrainEffectsChart.charts.map((chart) => chart.id)).toEqual(['B', 'F', 'G'])
    const base = chartB()
    expect(base.kind).toBe('base')
    expect(base.title).toBe('B. TERRAIN CHART')
    expect(base.legend.length).toBeGreaterThan(20)
    expect(base.notes).toEqual([
      '#. rule number referenced in Chapter B for each terrain type unless another rulebook chapter preceeds the #.',
    ])

    const dto = chart('F')
    expect(dto.kind).toBe('dto')
    expect(dto.title).toBe('F. DESERT TERRAIN CHART')
    expect(dto.legend).toHaveLength(23)
    expect(dto.notes).toBeUndefined()

    const pto = chart('G')
    expect(pto.kind).toBe('pto')
    expect(pto.title).toBe('G. PTO TERRAIN CHART')
    expect(pto.legend).toHaveLength(46)
    expect(pto.notes?.[0]).toBe('G.1 PTO TERRAIN:')
  })
})

describe('canonical B chart rows', () => {
  it('contains 52 rows in official PDF rule-number order with unique b-* ids', () => {
    const rows = chartB().rows
    expect(rows).toHaveLength(52)
    expect(rows.map((row) => row.rule)).toEqual(sourceRules)
    expect(new Set(rows.map((row) => row.id)).size).toBe(52)
    expect(rows.every((row) => row.id.startsWith('b-') && row.id.length > 2)).toBe(true)
    expect(rows[0]?.id).toBe('b-open-ground')
    expect(rows[51]?.id).toBe('b-wreck')
    expect(rows.slice(38, 42).map((row) => row.id)).toEqual([
      'b-railroads-glrr',
      'b-railroads-emrr',
      'b-railroads-elrr',
      'b-railroads-surr',
    ])
  })

  it('gives every row every canonical cell key and complete required fields', () => {
    for (const row of chartB().rows) {
      expect(row.id).toMatch(/^b-[a-z0-9-]+$/)
      expect(row.rule).not.toBe('')
      expect(row.label).not.toBe('')
      expect(typeof row.flags.concealment).toBe('boolean')
      expect(typeof row.flags.rallyDrm).toBe('boolean')
      expect(Object.keys(row.cells).sort()).toEqual([...CANONICAL_COLUMN_IDS].sort())
      for (const columnId of CANONICAL_COLUMN_IDS) {
        expect(typeof row.cells[columnId], `${row.id}.${columnId}`).toBe('string')
      }
      expect(row.cells.rule).toBe(row.rule)
    }
  })

  it('keeps printed terrain cell text with line breaks where printed multi-line', () => {
    expect(findRow('b-hillside-wall-hedge').cells.terrain).toBe('Hillside Wall/\nHedge')
    expect(findRow('b-entrenchment-trench').cells.terrain).toBe('Entrenchment\n[Trench]')
    expect(findRow('b-tower-hex-tower-location').cells.terrain).toBe('Tower hex\n[Tower Location]')
    expect(findRow('b-wrecked-rail-cars').cells.terrain).toBe('Wrecked\nRail Cars')
    expect(findRow('b-prepared-fire-zone').cells.terrain).toBe(
      'Prepared Fire Zone\nPFZ Vineyard\nPFZ Open Ground',
    )
    expect(findRow('b-open-ground').cells.terrain).toBe('Open Ground')
  })

  it('marks red concealment terrain and underlined rally DRM terrain rows', () => {
    const concealmentIds = chartB()
      .rows.filter((row) => row.flags.concealment)
      .map((row) => row.id)
    const rallyDrmIds = chartB()
      .rows.filter((row) => row.flags.rallyDrm)
      .map((row) => row.id)
    expect(concealmentIds).toEqual([
      'b-brush',
      'b-vineyard',
      'b-woods',
      'b-orchard',
      'b-cactus-patch',
      'b-olive-grove',
      'b-grain',
      'b-marsh-mudflat',
      'b-wooden-building',
      'b-stone-building',
      'b-rubble',
      'b-pillbox',
      'b-rail-cars',
      'b-wrecked-rail-cars',
      'b-stream-woods',
      'b-stream-brush',
      'b-stream-orchard',
      'b-light-woods',
      'b-prepared-fire-zone',
      'b-debris',
    ])
    expect(rallyDrmIds).toEqual([
      'b-woods',
      'b-wooden-building',
      'b-stone-building',
      'b-entrenchment-trench',
      'b-pillbox',
      'b-stream-woods',
      'b-tower-hex-tower-location',
      'b-light-woods',
    ])
  })

  it('stores the printed legend lines including concealment, rally DRM, and symbol notes', () => {
    const legend = chartB().legend
    expect(legend).toContain('Terrain listed in RED is Concealment Terrain (A12.12).')
    expect(legend).toContain('Terrain shown underlined confers -1 Rally DRM (A10.61).')
    expect(legend).toContain(
      '†: Indirect Fire TEM is listed following a “/” only if different from Direct Fire TEM.',
    )
    expect(legend).toContain(
      '■: Whole hex affects LOS; not the terrain depiction (Inherent Terrain; B.6).',
    )
    expect(legend).toContain('◆: Deep Stream: Infantry must become CX; Motorcycles may not enter.')
    expect(legend).toContain('COT: Cost of Terrain.')
    expect(legend).toContain(
      'D: All MP penalties for entering a hex containing a vehicle/wreck or for changing VCA are doubled [EXC: Motorcycles].',
    )
    expect(legend).toContain('©: Not cumulative with terrain in same hex [EXC: LOS Hindrance DRM].')
    expect(legend).toContain('B1: Requires Bog Check with +1 DRM to enter.')
    expect(legend).toContain('h1: 2 × [1 + COT].')
    expect(legend).toContain('L: +1 MP if entering a half-level higher elevation.')
    expect(legend).toContain(
      'O: One-Lane Bridge rules (B6.4-.431) apply [EXC: VCA not restricted] when crossing RR hexside.',
    )
    expect(legend).toContain('p: Paved Road rules apply unless noted otherwise.')
    expect(legend).toContain('S: Sunken Lane rules apply (B4.43).')
    expect(legend).toContain(
      'Crossing RR hexside and using RR (Infantry/Cavalry crossing GLRR hexside and not using RR pay COT)',
    )
    expect(legend).toContain('[Crossing non-RR hexside and not using RR Crossing]')
    expect(legend).toHaveLength(37)
  })
})

describe('canonical B chart spot checks', () => {
  it('extracts Open Ground', () => {
    const row = findRow('b-open-ground')
    expectCells(row, {
      rule: '1.',
      terrain: 'Open Ground',
      example: '1B1',
      los: '—',
      tem: 'FFMO: -1*',
      infantry: '1',
      cavalry: '1',
      horse_drawn: '1',
      motorcycle: '3',
      armored_car: '3',
      fully_tracked: '1',
      halftrack: '1',
      truck: '4',
      kindle: '—',
      fortifiable: 'Yes',
      notes: 'NA if Height Advantage applies',
    })
    expect(row.flags).toEqual({ concealment: false, rallyDrm: false })
  })

  it('extracts Brush with multipliers and concealment flag', () => {
    const row = findRow('b-brush')
    expect(row.label).toBe('Brush')
    expectCells(row, {
      example: '12AA10',
      los: 'Hindrance',
      tem: '0',
      infantry: '2 R',
      cavalry: '2 R',
      horse_drawn: '2 R',
      motorcycle: '4 R',
      armored_car: '4 R',
      fully_tracked: '2 R',
      halftrack: '2 R',
      truck: '6 R',
      kindle: '9/6',
      fortifiable: 'Yes',
      notes: 'Deep Snow becomes Open Ground',
    })
    expect(row.flags).toEqual({ concealment: true, rallyDrm: false })
  })

  it('extracts the four B32 Railroad rows with printed markers and shared fields', () => {
    const expectedShared = {
      rule: '32.',
      example: 'Overlays',
      los: '—/Half-Level/\nLevel-One/Depression',
      tem: 'FFMO: -1*',
      kindle: '—',
      fortifiable: 'No Entrench',
      notes: 'If Height-Advantage/Crest-status are NA',
    }

    const expectedRows = [
      {
        id: 'b-railroads-glrr',
        label: 'GLRR',
        terrain: 'RR p\nGLRR',
        infantry: '1\n[DOT]',
        cavalry: '1\n[1 + COT]',
        horse_drawn: '2\n[1 + COT]',
        motorcycle: '2\n[1 + COT]',
        armored_car: '3\n[2 + COT]',
        fully_tracked: '2\n[1 + COT]',
        halftrack: '2\n[1 + COT]',
        truck: '5\n[5 + COT]',
      },
      {
        id: 'b-railroads-emrr',
        label: 'EmRR (D)',
        terrain: 'RR p\nEmRR\n(D)',
        infantry: '1\n[DOT]',
        cavalry: '1\n[1 + COT]',
        horse_drawn: '2\n[1 + COT]',
        motorcycle: '2L\n[2 + COT]',
        armored_car: '3L\n[3 + COT]',
        fully_tracked: '2L\n[2 + COT]',
        halftrack: '2L\n[2 + COT]',
        truck: '5L\n[6 + COT]',
      },
      {
        id: 'b-railroads-elrr',
        label: 'ElRR (D O)',
        terrain: 'RR p\nElRR\n(D O)',
        infantry: '1\n[h]',
        cavalry: '1\n[h1]',
        horse_drawn: '2\n[h1]',
        motorcycle: '2L\n[NA]',
        armored_car: '3L\n[NA]',
        fully_tracked: '2L\n[5 + COT B]',
        halftrack: '2L\n[5 + COT B1]',
        truck: '5L\n[NA]',
      },
      {
        id: 'b-railroads-surr',
        label: 'SuRR (D S)',
        terrain: 'RR p\nSuRR\n(D S)',
        infantry: '1\n[1 + COT]',
        cavalry: '1\n[2 + COT]',
        horse_drawn: '2\n[NA]',
        motorcycle: '2\n[NA]',
        armored_car: '3\n[NA]',
        fully_tracked: '2\n[NA]',
        halftrack: '2\n[NA]',
        truck: '5\n[NA]',
      },
    ]

    for (const expected of expectedRows) {
      const { id, label, terrain, ...movement } = expected
      const row = findRow(id)
      expect(row.rule).toBe('32.')
      expect(row.label).toBe(label)
      expect(row.flags).toEqual({ concealment: false, rallyDrm: false })
      expectCells(row, {
        ...expectedShared,
        terrain,
        ...movement,
      })
    }
  })

  it('extracts Prepared Fire Zone with both printed PFZ variants', () => {
    const row = findRow('b-prepared-fire-zone')
    expect(row.rule).toBe('36.')
    expect(row.label).toBe('Prepared Fire Zone')
    expectCells(row, {
      example: 'Counter\nCounter',
      los: '■ Hindrance\n—',
      tem: '0\nFFMO: -1*',
      infantry: '2 R\n1',
      cavalry: '2 R\n1',
      horse_drawn: '2 R\n1',
      motorcycle: '4 R\n3',
      armored_car: '4 B R\n3',
      fully_tracked: '2 B R\n1',
      halftrack: '2 B R\n1',
      truck: '6 B R\n4',
      kindle: '9/6\n—',
      fortifiable: 'Yes f\nYes',
      notes: 'NA if Height Advantage applies',
    })
    expect(row.flags).toEqual({ concealment: true, rallyDrm: false })
  })

  it('extracts Debris', () => {
    const row = findRow('b-debris')
    expect(row.rule).toBe('37.')
    expectCells(row, {
      example: 'Counter',
      los: '■ Hindrance',
      tem: '+1',
      infantry: '2',
      cavalry: 'NA',
      horse_drawn: 'NA',
      motorcycle: 'NA P',
      armored_car: 'NA',
      fully_tracked: 'zz B',
      halftrack: 'NA',
      truck: 'NA',
      kindle: '—',
      fortifiable: 'Yes',
      notes: '',
    })
    expect(row.flags).toEqual({ concealment: true, rallyDrm: false })
  })

  it('extracts Entrenchment [Trench] with bracketed alternates', () => {
    const row = findRow('b-entrenchment-trench')
    expect(row.rule).toBe('27.')
    expect(row.label).toBe('Entrenchment [Trench]')
    expectCells(row, {
      terrain: 'Entrenchment\n[Trench]',
      example: 'Counter',
      los: '—',
      tem: '+2/+4 ©',
      infantry: 'COT*',
      cavalry: '1 + COT',
      horse_drawn: '1 + COT\n[NA]',
      motorcycle: '2 + COT\n[NA]',
      armored_car: '2 + COT\n[NA]',
      fully_tracked: 'COT\n[B]',
      halftrack: 'COT\n[NA]',
      truck: '4 + COT\n[NA]',
      kindle: '—',
      fortifiable: '—',
      notes: '1 MF enter/exit beneath',
    })
    expect(row.flags).toEqual({ concealment: false, rallyDrm: true })
  })

  it('extracts Wreck', () => {
    const row = findRow('b-wreck')
    expect(row.rule).toBe('D10.')
    expectCells(row, {
      example: 'Counter',
      los: '■ Hindrance',
      tem: '+1 ©',
      infantry: 'COT',
      cavalry: 'COT',
      horse_drawn: 'DOT +1*',
      motorcycle: 'DOT',
      armored_car: 'DOT +1*',
      fully_tracked: 'DOT +1*',
      halftrack: 'DOT +1*',
      truck: 'DOT +1*',
      kindle: '—',
      fortifiable: '—',
      notes: 'Per Vehicle/Wreck; +2 if enter via road',
    })
    expect(row.flags).toEqual({ concealment: false, rallyDrm: false })
  })

  it('extracts Vineyard values and concealment flag', () => {
    const row = findRow('b-vineyard')
    expect(row.rule).toBe('12.7')
    expectCells(row, {
      example: 'SSR',
      los: '■ Hindrance',
      tem: '0',
      infantry: '2 R',
      cavalry: '2 R',
      horse_drawn: '2 R',
      motorcycle: '4 R',
      armored_car: '4 B R',
      fully_tracked: '2 B R',
      halftrack: '2 B R',
      truck: '6 B R',
      kindle: '9/6',
      fortifiable: 'Yes f',
      notes: '',
    })
    expect(row.flags).toEqual({ concealment: true, rallyDrm: false })
  })

  it('preserves fractions and multi-line stream brackets as printed', () => {
    expectCells(findRow('b-road'), {
      motorcycle: '½',
      armored_car: '½ [BU:1]',
      fully_tracked: '½ [BU:1]',
      halftrack: '½ [BU:1]',
      truck: '½ [BU:1]',
    })
    expectCells(findRow('b-grain'), {
      infantry: '1½',
      cavalry: '1½',
      horse_drawn: '1½',
    })
    expectCells(findRow('b-wooden-building'), {
      los: '1-3½ Levels',
    })
    expectCells(findRow('b-stream-woods'), {
      los: 'Level-One\n[—]',
      tem: '+1/-1*\n[FFMO: -1]',
      infantry: '4/5/6\n[2/3/4]◆',
      horse_drawn: 'M\n[ALL]',
      motorcycle: 'NA P ◆\n[7]',
      truck: 'M\n[10]',
    })
    expect(findRow('b-stream-woods').cells.infantry).toBe('4/5/6\n[2/3/4]◆')
  })
})

describe('canonical F chart (Desert/DTO)', () => {
  it('contains 17 rows in official PDF rule-number order with unique f-* ids', () => {
    const rows = chart('F').rows
    expect(rows).toHaveLength(17)
    expect(rows.map((row) => row.rule)).toEqual(F_SOURCE_RULES)
    expect(new Set(rows.map((row) => row.id)).size).toBe(17)
    expect(rows.every((row) => row.id.startsWith('f-') && row.id.length > 2)).toBe(true)
    expect(rows[0]?.id).toBe('f-open-ground')
    expect(rows[16]?.id).toBe('f-candelabra-trees')
  })

  it('gives every row every canonical cell key and complete required fields', () => {
    for (const row of chart('F').rows) {
      expect(row.id).toMatch(/^f-[a-z0-9-]+$/)
      expect(row.rule).not.toBe('')
      expect(row.label).not.toBe('')
      expect(typeof row.flags.concealment).toBe('boolean')
      expect(typeof row.flags.rallyDrm).toBe('boolean')
      expect(Object.keys(row.cells).sort()).toEqual([...CANONICAL_COLUMN_IDS].sort())
      for (const columnId of CANONICAL_COLUMN_IDS) {
        expect(typeof row.cells[columnId], `${row.id}.${columnId}`).toBe('string')
      }
      expect(row.cells.rule).toBe(row.rule)
    }
  })

  it('marks PDF red concealment terrain and no underlined rally DRM rows', () => {
    expect(
      chart('F')
        .rows.filter((row) => row.flags.concealment)
        .map((row) => row.id),
    ).toEqual([
      'f-scrub',
      'f-broken-ground',
      'f-cactus-patch',
      'f-olive-grove',
      'f-vineyard',
      'f-candelabra-trees',
    ])
    expect(chart('F').rows.filter((row) => row.flags.rallyDrm)).toEqual([])
  })

  it('extracts cross-reference parentheticals into crossRef and strips them from labels', () => {
    const crossRefs = chart('F')
      .rows.filter((row) => row.crossRef)
      .map((row) => ({ id: row.id, label: row.label, crossRef: row.crossRef }))
    expect(crossRefs).toEqual([
      {
        id: 'f-hillside-wall-hedge',
        label: 'Hillside Wall/Hedge',
        crossRef: '(B9.6)',
      },
      { id: 'f-cactus-hedge', label: 'Cactus Hedge', crossRef: '(B9.7)' },
      { id: 'f-cactus-patch', label: 'Cactus Patch*', crossRef: '(B14.7)' },
      { id: 'f-olive-grove', label: 'Olive Grove*', crossRef: '(B14.8)' },
      { id: 'f-vineyard', label: 'Vineyard', crossRef: '(B12.7)' },
    ])
    expect(findChartRow('F', 'f-hillside-wall-hedge').cells.terrain).toBe(
      'Hillside Wall/\nHedge (B9.6)',
    )
    expect(findChartRow('F', 'f-cactus-hedge').cells.terrain).toBe('Cactus Hedge\n(B9.7)')
    expect(findChartRow('F', 'f-cactus-patch').cells.terrain).toBe('Cactus Patch*\n(B14.7)')
    expect(findChartRow('F', 'f-olive-grove').cells.terrain).toBe('Olive Grove*\n(B14.8)')
    expect(findChartRow('F', 'f-vineyard').cells.terrain).toBe('Vineyard\n(B12.7)')
  })

  it('stores the PDF footer legend lines in reading order with key symbol notes', () => {
    const legend = chart('F').legend
    expect(legend).toHaveLength(23)
    expect(legend[0]).toBe(
      '†: Indirect Fire TEM is listed following a “/” only if different from Direct Fire TEM.',
    )
    expect(legend).toContain(
      '■: Whole hex affects LOS; not the terrain depiction (Inherent Terrain; B.6).',
    )
    expect(legend).toContain(
      'G: Chapter B costs if on a Board 25 hill hex; F.2A.',
    )
    expect(legend).toContain(
      'T: If crossing Track hexside, reduce total MF/MP cost by 1 (to minimum of 1) before adding any Weather/Towing/Convoy/SMOKE/Dust cost; F9.1.',
    )
    expect(legend[22]).toBe('Terrain listed in red is Concealment Terrain (A12.12).')
  })

  it('extracts the all-important Candelabra Trees row present only in the PDF', () => {
    const row = findChartRow('F', 'f-candelabra-trees')
    expect(row.rule).toBe('13.7')
    expect(row.label).toBe('Candelabra Trees')
    expect(row.crossRef).toBeUndefined()
    expect(row.flags).toEqual({ concealment: true, rallyDrm: false })
    expectCells(row, {
      rule: '13.7',
      terrain: 'Candelabra\nTrees',
      example: 'SSR',
      los: '■ Hindrance',
      tem: '+1',
      infantry: '1',
      cavalry: '1',
      horse_drawn: '2 r',
      motorcycle: '3 r',
      armored_car: '3 r',
      fully_tracked: '2 r',
      halftrack: '2 r',
      truck: '4 r',
      kindle: '11/10',
      fortifiable: 'Yes f',
      notes: '“Ex-scrub” hexes',
    })
  })

  it('extracts Broken Ground with the corrected PDF truck value 8 Br', () => {
    const row = findChartRow('F', 'f-broken-ground')
    expect(row.rule).toBe('13.1')
    expect(row.label).toBe('Broken Ground*')
    expect(row.flags).toEqual({ concealment: true, rallyDrm: false })
    expectCells(row, {
      rule: '13.1',
      terrain: 'Broken Ground*',
      example: 'SSR',
      los: '—',
      tem: '+1',
      infantry: '2 r',
      cavalry: '2 r',
      horse_drawn: '2 Br',
      motorcycle: '6 Ir',
      armored_car: '6 Br',
      fully_tracked: '2 Br',
      halftrack: '2 Br',
      truck: '8 Br',
      kindle: '—',
      fortifiable: 'Yes f',
      notes: 'Non-Depression OG hexes Accessible to hammada',
    })
  })

  it('preserves PDF multi-line and marker-heavy values on F rows', () => {
    expectCells(findChartRow('F', 'f-scrub'), {
      terrain: 'Scrub E',
      horse_drawn: '2 r',
      motorcycle: '4 r',
      armored_car: '4 bbr',
      truck: '6 bbr',
    })
    expect(findChartRow('F', 'f-scrub').flags).toEqual({ concealment: true, rallyDrm: false })
    expectCells(findChartRow('F', 'f-sand'), {
      example: 'Overlay “S”\nand “SD”',
      fortifiable: 'Yes***',
      notes:
        '*Reduce by 1 for Wet/Mud EC\n**■ Half-Level if High Dune\n***pillbox/trench/sangar NA; foxhole TEM halved if\nno Wet/Mud EC',
    })
    expectCells(findChartRow('F', 'f-hillock'), {
      los: '■ Half-Level',
      notes: '*+1 TEM or HD possible if behind and “adjacent” (F6.4)\nto hillock',
    })
    expect(findChartRow('F', 'f-open-ground').cells.truck).toBe('1 bbGir')
  })
})

describe('canonical G chart (PTO)', () => {
  it('contains 22 rows in official PDF rule-number order with unique g-* ids', () => {
    const rows = chart('G').rows
    expect(rows).toHaveLength(22)
    expect(rows.map((row) => row.rule)).toEqual(G_SOURCE_RULES)
    expect(new Set(rows.map((row) => row.id)).size).toBe(22)
    expect(rows.every((row) => row.id.startsWith('g-') && row.id.length > 2)).toBe(true)
    expect(rows[0]?.id).toBe('g-light-jungle')
    expect(rows[21]?.id).toBe('g-tetrahedron')
  })

  it('gives every row every canonical cell key and complete required fields', () => {
    for (const row of chart('G').rows) {
      expect(row.id).toMatch(/^g-[a-z0-9-]+$/)
      expect(row.rule).not.toBe('')
      expect(row.label).not.toBe('')
      expect(typeof row.flags.concealment).toBe('boolean')
      expect(typeof row.flags.rallyDrm).toBe('boolean')
      expect(Object.keys(row.cells).sort()).toEqual([...CANONICAL_COLUMN_IDS].sort())
      for (const columnId of CANONICAL_COLUMN_IDS) {
        expect(typeof row.cells[columnId], `${row.id}.${columnId}`).toBe('string')
      }
      expect(row.cells.rule).toBe(row.rule)
      expect(row.cells.terrain).toBe(row.label)
    }
  })

  it('marks PDF red concealment and underlined rally DRM terrain rows', () => {
    expect(
      chart('G')
        .rows.filter((row) => row.flags.concealment)
        .map((row) => row.id),
    ).toEqual([
      'g-light-jungle',
      'g-dense-jungle',
      'g-bamboo',
      'g-palm-trees',
      'g-hut-collapsed',
      'g-kunai',
      'g-swamp',
      'g-in-season-paddy',
      'g-cave',
      'g-cave-complex',
    ])
    expect(
      chart('G')
        .rows.filter((row) => row.flags.rallyDrm)
        .map((row) => row.id),
    ).toEqual([
      'g-light-jungle',
      'g-dense-jungle',
      'g-hut-collapsed',
      'g-cave',
      'g-cave-complex',
    ])
  })

  it('stores the PDF right-column legend lines in reading order', () => {
    const legend = chart('G').legend
    expect(legend).toHaveLength(46)
    expect(legend[0]).toBe('Terrain listed in red is Concealment Terrain (A12.12).')
    expect(legend[1]).toBe('Terrain shown underlined confers -1 Rally DRM (A10.61).')
    expect(legend).toContain(
      '§: Except as specified otherwise in rules, treat as the terrain type indicated by the symbol.',
    )
    expect(legend).toContain(
      'C: Cavalry may not Charge/Gallop in Jungle/Bamboo (even along path; G2.4) [EXC: Gallop allowed along road], IN Irrigated Paddy (G8.12), along Paddy Bank (G8.2112), or onto/off-of non-hidden Panjis (G9.422).',
    )
    expect(legend).toContain(
      'q: Vs target IN Paddy. Reduce TEM by 1 vs LOF from higher elevation/across non-bank hexside of target Location; G8.3.',
    )
    expect(legend[45]).toBe('Z: Or may use half of MP allotment at greater Bog risk.')
  })

  it('stores the G.1 PTO Terrain conversion narrative as display-only notes', () => {
    expect(chart('G').notes).toEqual([
      'G.1 PTO TERRAIN:',
      'Except as mentioned otherwise, the following apply whenever “PTO Terrain” is stated as being in effect:',
      '• All woods are Jungle.',
      '• All brush is Bamboo.',
      '• All orchards are Palm Trees.',
      '• All grain is Kunai.',
      '• All bridges are Fords (B20.8).',
      '• No roads exist (all brush-roads and woods-roads are Paths, with no Open Ground in the brush-/woods-road portion of those hexes; Sunken Roads [B4.] & Elevated Roads [B5.] are still in effect but with the road treated as Open Ground).',
      '• Each marsh hex adjacent to ≥ one Jungle hex is a Swamp hex.',
      '• All wooden Single-Story Houses in hexes containing ≥ two separate buildings, but no partial building depiction, are Huts.',
      '• Cellars (B23.41) can exist only in multi-hex stone buildings.',
      '• Stream “end-hexes” (whether overlay hexes or not) that are adjacent to each other but on different boards are assumed to represent a continuous stream; i.e., each hexside common to two such hexes is treated as a stream hexside [EXC: for LOS/LOF purposes, that hexside is considered a stream hexside only if the LOS/LOF begins in/IN one of those two stream hexes and ends in/IN the other].',
    ])
  })

  it('extracts the Light Jungle and Dense Jungle rows with printed markers and variants', () => {
    const light = findChartRow('G', 'g-light-jungle')
    expect(light.rule).toBe('2.')
    expect(light.label).toBe('Light Jungle d')
    expect(light.flags).toEqual({ concealment: true, rallyDrm: true })
    expectCells(light, {
      rule: '2.',
      terrain: 'Light Jungle d',
      example: '35B4 (Woods)',
      los: 'Two-Level',
      tem: '+1/-1',
      infantry: '2 pRt',
      cavalry: '4 CpR',
      horse_drawn: 'ALL B*DR',
      motorcycle: 'NA PR',
      armored_car: 'ALL B*DR',
      fully_tracked: 'ALL/Z\nB*DRt',
      halftrack: 'ALL B*DR',
      truck: 'ALL B*DR',
      kindle: '12/12',
      fortifiable: 'Yes g',
      notes: '§Woods\n*If not using road or VBM (or TB if fully-tracked)',
    })

    const dense = findChartRow('G', 'g-dense-jungle')
    expect(dense.rule).toBe('2.2')
    expect(dense.label).toBe('Dense Jungle dmn')
    expect(dense.flags).toEqual({ concealment: true, rallyDrm: true })
    expectCells(dense, {
      example: '35B4 (Woods)',
      los: '■ Two-Level',
      tem: '+2/-1',
      infantry: '2 pRst$',
      cavalry: 'NA CpR$',
      horse_drawn: 'NA DR',
      motorcycle: 'NA PR',
      armored_car: 'NA DR',
      fully_tracked: 'ALL/Z a\nB*DRt',
      halftrack: 'NA DR',
      truck: 'NA DR',
      kindle: '12/12',
      fortifiable: 'Yes g',
      notes: '§Woods\n*If not using road/TB; +2 DRM unless dozing',
    })
  })

  it('extracts the three Paddy rows with braces, brackets, and fractions as printed', () => {
    const drained = findChartRow('G', 'g-drained-paddy')
    expect(drained.rule).toBe('8.11')
    expect(drained.label).toBe('Drained Paddy')
    expect(drained.flags).toEqual({ concealment: false, rallyDrm: false })
    expectCells(drained, {
      rule: '8.11',
      terrain: 'Drained Paddy',
      example: 'Overlay “RP”',
      los: '—',
      tem: '+1q/0',
      infantry: '1 c',
      cavalry: '1 c',
      horse_drawn: 'NA*',
      motorcycle: '3 cJ',
      armored_car: 'NA*',
      fully_tracked: '1 c',
      halftrack: 'NA*',
      truck: 'NA*',
      kindle: '—',
      fortifiable: 'Yes',
      notes: '*Open Ground COT if entering via breach; G8.8',
    })

    const irrigated = findChartRow('G', 'g-irrigated-paddy')
    expect(irrigated.rule).toBe('8.12')
    expect(irrigated.label).toBe('Irrigated Paddy')
    expectCells(irrigated, {
      example: 'Overlay “RP”',
      los: '—',
      tem: '{+1q[+2q]/+1}',
      infantry: '3 cj',
      cavalry: '3 Cc',
      horse_drawn: 'NA',
      motorcycle: 'NA',
      armored_car: 'NA',
      fully_tracked: '4 B*c',
      halftrack: 'NA',
      truck: 'NA',
      kindle: '—',
      fortifiable: 'Mines/Wire\nor Panjis',
      notes: '{DC/HE FP halved; see G8.12} [vs HE; G8.5]\n*Mud & +2 Bog DRM',
    })

    const inSeason = findChartRow('G', 'g-in-season-paddy')
    expect(inSeason.rule).toBe('8.13')
    expect(inSeason.label).toBe('In-Season Paddy E')
    expect(inSeason.flags).toEqual({ concealment: true, rallyDrm: false })
    expectCells(inSeason, {
      example: 'Overlay “RP”',
      los: '■ Hindrance*',
      tem: '+1q/0',
      infantry: '1½ c',
      cavalry: '1½ c',
      horse_drawn: 'NA**',
      motorcycle: '4 cJ',
      armored_car: 'NA**',
      fully_tracked: '1 c',
      halftrack: 'NA**',
      truck: 'NA**',
      kindle: '10/6',
      fortifiable: 'Yes',
      notes: '*§Grain (halved; FRD)\n**Grain COT if entering via breach; G8.8',
    })
  })

  it('extracts the Beach slight/moderate/steep rows with bracketed LOS and TEM variants', () => {
    const slight = findChartRow('G', 'g-beach-slight')
    expect(slight.rule).toBe('13.21')
    expect(slight.label).toBe('Beach, Slight')
    expectCells(slight, {
      example: 'Overlay “Be”',
      los: 'Level -1\n[Level 0]',
      tem: '0 FS',
      infantry: '1*+COT r',
      cavalry: '2*+COT r',
      horse_drawn: '2*+COT br',
      motorcycle: '4*+COT r',
      armored_car: '4*+COT br',
      fully_tracked: '2*+COT br',
      halftrack: '3*+COT br',
      truck: '6*+COT br',
      kindle: '—',
      fortifiable: 'Yes gg',
      notes:
        '§Sand (F7.; G13.3) *Reduce by 1 if Hard\n[vs LOS along/across Beach-Hinterland hexside]',
    })

    const moderate = findChartRow('G', 'g-beach-moderate')
    expect(moderate.rule).toBe('13.22')
    expect(moderate.label).toBe('Beach, Moderate')
    expectCells(moderate, {
      los: 'Level -1\n[Level 0]',
      tem: '0 FS\n[+1/0]',
      notes:
        '§Sand (F7.; G13.3) *Reduce by 1 if Hard\n[Deir vs LOS along/across Beach-Hinter. hexside (veh. is HD)]',
    })

    const steep = findChartRow('G', 'g-beach-steep')
    expect(steep.rule).toBe('13.23')
    expect(steep.label).toBe('Beach, Steep')
    expectCells(steep, {
      los: 'Level -1',
      tem: '0 FS\n[+2/0]',
      notes:
        '§Sand (F7.; G13.3) *Reduce by 1 if Hard\n[Crest status possible along Beach-Hinterland hexside]',
    })
  })

  it('extracts Hut [Collapsed k] with its bracketed alternate values and footnote markers', () => {
    const row = findChartRow('G', 'g-hut-collapsed')
    expect(row.rule).toBe('5.')
    expect(row.label).toBe('Hut [Collapsed k]')
    expect(row.flags).toEqual({ concealment: true, rallyDrm: true })
    expectCells(row, {
      rule: '5.',
      terrain: 'Hut [Collapsed k]',
      example: '35P6 (> 1 Single-\nStory Wood Bldg)',
      los: 'One- [Normal-]\nLevel Hindrance',
      tem: '+1 [0]',
      infantry: '2\n[2]',
      cavalry: 'NA\n[2]',
      horse_drawn: 'NA\n[NA]',
      motorcycle: 'NA\n[NA P]',
      armored_car: '4\n[4 B]',
      fully_tracked: '2\n[2]',
      halftrack: '2\n[2]',
      truck: 'NA\n[5 B]',
      kindle: '6/7',
      fortifiable: 'Mines only*',
      notes: '§Wooden Single-Story Building [§Hut but not Building]\n*[Mines/Wire or Panjis]',
    })
  })

  it('extracts the OCEAN and Reef rows with shallow/exposed bracketed values', () => {
    const ocean = findChartRow('G', 'g-ocean')
    expect(ocean.rule).toBe('13.4')
    expect(ocean.label).toBe('OCEAN')
    expect(ocean.flags).toEqual({ concealment: false, rallyDrm: false })
    expectCells(ocean, {
      example: 'Overlay “OC”',
      los: 'Level -1',
      tem: '0 F',
      infantry: 'NA\n[3*]',
      cavalry: 'NA\n[3*]',
      horse_drawn: 'NA\n[ALL]',
      motorcycle: 'NA\n[NA P]',
      armored_car: 'NA\n[4+COT u]',
      fully_tracked: 'NA **U\n[2+COT u]',
      halftrack: 'NA\n[3+COT u]',
      truck: 'NA **U\n[6+COT u]',
      kindle: '—\n—',
      fortifiable: 'Tetra/Wire,\nA-T/A-B',
      notes: '**Unless amphibious\n[shallow] *& CX if in Heavy Surf; G13.447',
    })

    const reef = findChartRow('G', 'g-reef')
    expect(reef.rule).toBe('13.43')
    expect(reef.label).toBe('Reef')
    expect(reef.flags).toEqual({ concealment: false, rallyDrm: false })
    expectCells(reef, {
      rule: '13.43',
      terrain: 'Reef',
      example: 'SSR-designated\nOcean hex',
      los: '■ Level -1',
      tem: '0 [-1*] F',
      infantry: '**\n[1]',
      cavalry: '**\n[3]',
      horse_drawn: '**\n[3]',
      motorcycle: '**\n[4 I]',
      armored_car: '**\n[4 I]',
      fully_tracked: '**\n[2]',
      halftrack: '**\n[3 I]',
      truck: '**\n[6 I]',
      kindle: '—',
      fortifiable: 'Tetra/Wire,\nA-T/A-B',
      notes: '*DC, or ordnance/OBA HE, vs unarmored; otherwise 0\n[Exposed] **Same as shallow Ocean',
    })
  })

  it('preserves fractions and symbol markers on remaining G rows', () => {
    expect(findChartRow('G', 'g-seawall').flags).toEqual({ concealment: false, rallyDrm: false })
    expectCells(findChartRow('G', 'g-seawall'), {
      los: '½-Level\nor Hindrance\n[One-Level]',
      tem: '+2*/+1* ©\n[–2/NA**]',
      infantry: '1+COT v\n[Climb K]',
      motorcycle: 'NA P v\n[NA]',
      notes: '*NA to Hinterland unit\n[High] **See B11.42',
    })
    expectCells(findChartRow('G', 'g-pier'), {
      los: '■ One-Level*\n[■ Hindrance*]',
      tem: '0** ©Fw\n[0 ©Fw]',
      kindle: '—\n[8/9]',
      fortifiable: 'No entr. or\nHIP mines',
      notes: '§Bridge *EXC: see G13.71-.711\n[wooden] **See also G13.711',
    })
    expectCells(findChartRow('G', 'g-panjis'), {
      infantry: 'COT*\n[1***j]',
      fortifiable: '“Beneath”\nonly',
      notes: '*Panji MC possible **NA unless AFV/dozer\n[Above to beneath or vice-versa] ***Advance off NA',
    })
    expectCells(findChartRow('G', 'g-tetrahedron'), {
      los: '— (non-OG)',
      tem: 'DOT',
      truck: '1+COT',
      notes: 'Attacks LC on Final dr of ≤ 2',
    })
  })
})
