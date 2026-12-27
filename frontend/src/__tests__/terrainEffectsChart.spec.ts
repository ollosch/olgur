import { describe, expect, it } from 'vitest'
import { terrainEffectsChart } from '@/data/asl/terrainEffectsChart'
import type { TerrainColumnId, TerrainRow } from '@/types/terrainChart'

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

function chartB() {
  const chart = terrainEffectsChart.charts.find((candidate) => candidate.id === 'B')
  if (!chart) throw new Error('Missing canonical B chart')
  return chart
}

function findRow(id: string): TerrainRow {
  const row = chartB().rows.find((candidate) => candidate.id === id)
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

  it('includes only the canonical base B chart for now', () => {
    expect(terrainEffectsChart.charts.map((chart) => chart.id)).toEqual(['B'])
    const chart = chartB()
    expect(chart.kind).toBe('base')
    expect(chart.title).toBe('B. TERRAIN CHART')
    expect(chart.legend.length).toBeGreaterThan(20)
    expect(chart.notes).toEqual([
      '#. rule number referenced in Chapter B for each terrain type unless another rulebook chapter preceeds the #.',
    ])
  })
})

describe('canonical B chart rows', () => {
  it('contains 49 rows in official PDF rule-number order with unique b-* ids', () => {
    const rows = chartB().rows
    expect(rows).toHaveLength(49)
    expect(rows.map((row) => row.rule)).toEqual(sourceRules)
    expect(new Set(rows.map((row) => row.id)).size).toBe(49)
    expect(rows.every((row) => row.id.startsWith('b-') && row.id.length > 2)).toBe(true)
    expect(rows[0]?.id).toBe('b-open-ground')
    expect(rows[48]?.id).toBe('b-wreck')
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
    expect(legend).toContain('©: Not cumulative with terrain in same hex [EXC: LOS Hindrance DRM].')
    expect(legend).toHaveLength(29)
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

  it('extracts Railroads with multi-line LOS and merged movement note', () => {
    const row = findRow('b-railroads-glrr-emrr-elrr-surr')
    expect(row.rule).toBe('32.')
    expect(row.label).toBe('Railroads (GLRR/EmRR/ElRR/SuRR)')
    expectCells(row, {
      terrain: 'Railroads (GLRR/\nEmRR/ElRR/SuRR)',
      example: 'Overlays',
      los: '—/Half-Level/\nLevel-One/Depression',
      tem: 'FFMO: -1*',
      infantry: '(See Railroad Movement Chart on the reverse side of this chart)',
      cavalry: '',
      horse_drawn: '',
      motorcycle: '',
      armored_car: '',
      fully_tracked: '',
      halftrack: '',
      truck: '',
      kindle: '—',
      fortifiable: 'No Entrench',
      notes: 'If Height-Advantage/Crest-status are NA',
    })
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
