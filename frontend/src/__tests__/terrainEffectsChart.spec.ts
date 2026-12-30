import { describe, expect, it } from 'vitest'
import { terrainEffectsChart } from '@/tools/terrain-chart/data/terrainEffectsChart'
import type { TerrainChartId, TerrainColumnId, TerrainRow } from '@/tools/terrain-chart/types'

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

const MOVEMENT_COLUMNS: TerrainColumnId[] = [
  'infantry',
  'cavalry',
  'horse_drawn',
  'motorcycle',
  'armored_car',
  'fully_tracked',
  'halftrack',
  'truck',
]

const CANONICAL_CHART_COUNTS: Record<TerrainChartId, number> = {
  B: 52,
  F: 17,
  G: 22,
}

function chart(id: TerrainChartId) {
  const found = terrainEffectsChart.charts.find((candidate) => candidate.id === id)
  if (!found) throw new Error(`Missing canonical ${id} chart`)
  return found
}

function findRow(chartId: TerrainChartId, id: string): TerrainRow {
  const row = chart(chartId).rows.find((candidate) => candidate.id === id)
  if (!row) throw new Error(`Missing row ${id}`)
  return row
}

describe('terrain effects chart schema', () => {
  it('is a version 1 document with the 16 canonical columns and metadata in official order', () => {
    expect(terrainEffectsChart.version).toBe(1)
    expect(terrainEffectsChart.columns.map((column) => column.id)).toEqual(CANONICAL_COLUMN_IDS)
    expect(new Set(terrainEffectsChart.columns.map((column) => column.id)).size).toBe(16)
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
      { id: 'los', label: 'LOS Obstacle/Hindrance', group: 'fire', defaultVisible: true },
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

  it('includes the canonical B, F, and G charts with documented row counts and metadata', () => {
    expect(terrainEffectsChart.charts.map((entry) => entry.id)).toEqual(['B', 'F', 'G'])

    const base = chart('B')
    expect(base.kind).toBe('base')
    expect(base.title).toBe('B. TERRAIN CHART')
    expect(base.notes?.length).toBeGreaterThan(0)

    const dto = chart('F')
    expect(dto.kind).toBe('dto')
    expect(dto.title).toBe('F. DESERT TERRAIN CHART')
    expect(dto.notes).toBeUndefined()

    const pto = chart('G')
    expect(pto.kind).toBe('pto')
    expect(pto.title).toBe('G. PTO TERRAIN CHART')
    expect(pto.notes?.[0]).toBe('G.1 PTO TERRAIN:')

    for (const id of ['B', 'F', 'G'] as const) {
      const entry = chart(id)
      expect(entry.rows).toHaveLength(CANONICAL_CHART_COUNTS[id])
      expect(entry.legend.length).toBeGreaterThan(0)
      expect(entry.legend.every((line) => typeof line === 'string' && line.length > 0)).toBe(true)
    }
  })
})

describe('terrain chart row invariants', () => {
  it.each(['B', 'F', 'G'] as const)(
    'keeps %s rows well-formed with unique ids and complete cell maps',
    (chartId) => {
      const rows = chart(chartId).rows
      const ids = rows.map((row) => row.id)
      expect(new Set(ids).size).toBe(rows.length)

      for (const row of rows) {
        expect(row.id).toMatch(new RegExp(`^${chartId.toLowerCase()}-[a-z0-9-]+$`))
        expect(row.rule).not.toBe('')
        expect(row.label).not.toBe('')
        expect(typeof row.flags.concealment).toBe('boolean')
        expect(typeof row.flags.rallyDrm).toBe('boolean')
        expect(Object.keys(row.cells).sort()).toEqual([...CANONICAL_COLUMN_IDS].sort())
        for (const columnId of CANONICAL_COLUMN_IDS) {
          expect(typeof row.cells[columnId], `${row.id}.${columnId}`).toBe('string')
        }
        expect(row.cells.rule).toBe(row.rule)
        expect(row.cells.terrain.trim()).not.toBe('')
      }

      const crossRefRows = rows.filter((row) => row.crossRef !== undefined)
      expect(crossRefRows.every((row) => /^\(.+\)$/.test(row.crossRef ?? ''))).toBe(true)
      expect(crossRefRows.every((row) => !row.label.includes(row.crossRef ?? ''))).toBe(true)
    },
  )

  it('keeps F rows free of rally-DRM underlines and all charts with valid flags', () => {
    expect(chart('F').rows.some((row) => row.flags.rallyDrm)).toBe(false)
    expect(chart('B').rows.some((row) => row.flags.concealment)).toBe(true)
    expect(chart('B').rows.some((row) => row.flags.rallyDrm)).toBe(true)
    expect(chart('F').rows.some((row) => row.flags.concealment)).toBe(true)
    expect(chart('G').rows.some((row) => row.flags.concealment)).toBe(true)
    expect(chart('G').rows.some((row) => row.flags.rallyDrm)).toBe(true)
    expect(chart('G').rows.every((row) => row.cells.terrain === row.label)).toBe(true)
  })
})

describe('terrain chart calibration rows', () => {
  it('extracts the B Open Ground calibration row', () => {
    const row = findRow('B', 'b-open-ground')
    expect(row.rule).toBe('1.')
    expect(row.label).toBe('Open Ground')
    expect(row.flags).toEqual({ concealment: false, rallyDrm: false })
    expect(row.cells).toMatchObject({
      rule: '1.',
      terrain: 'Open Ground',
      example: '1B1',
      los: '—',
      tem: 'FFMO: -1*',
      infantry: '1',
      truck: '4',
      kindle: '—',
      fortifiable: 'Yes',
      notes: 'NA if Height Advantage applies',
    })
  })

  it('extracts the four B32 Railroad rows with printed markers, shared fields, and alternate lines', () => {
    const expectedRows = [
      { id: 'b-railroads-glrr', label: 'GLRR', terrain: 'RR p\nGLRR', infantry: '1\n[DOT]' },
      {
        id: 'b-railroads-emrr',
        label: 'EmRR (D)',
        terrain: 'RR p\nEmRR\n(D)',
        infantry: '1\n[DOT]',
      },
      {
        id: 'b-railroads-elrr',
        label: 'ElRR (D O)',
        terrain: 'RR p\nElRR\n(D O)',
        infantry: '1\n[h]',
      },
      {
        id: 'b-railroads-surr',
        label: 'SuRR (D S)',
        terrain: 'RR p\nSuRR\n(D S)',
        infantry: '1\n[1 + COT]',
      },
    ]

    for (const expected of expectedRows) {
      const row = findRow('B', expected.id)
      expect(row.rule).toBe('32.')
      expect(row.label).toBe(expected.label)
      expect(row.flags).toEqual({ concealment: false, rallyDrm: false })
      expect(row.cells.terrain).toBe(expected.terrain)
      expect(row.cells.example).toBe('Overlays')
      expect(row.cells.los).toBe('—/Half-Level/\nLevel-One/Depression')
      expect(row.cells.tem).toBe('FFMO: -1*')
      expect(row.cells.kindle).toBe('—')
      expect(row.cells.fortifiable).toBe('No Entrench')
      expect(row.cells.notes).toBe('If Height-Advantage/Crest-status are NA')
      expect(row.cells.infantry).toBe(expected.infantry)
      for (const columnId of MOVEMENT_COLUMNS) {
        expect(row.cells[columnId], `${row.id}.${columnId}`).toMatch(/\n\[.+\]/)
      }
    }

    const legend = chart('B').legend
    expect(legend.some((line) => line.includes('B1:'))).toBe(true)
    expect(legend.some((line) => line.includes('h1:'))).toBe(true)
    expect(legend.some((line) => line.includes('Crossing RR hexside'))).toBe(true)
    expect(legend.some((line) => line.includes('[EXC: Motorcycles]'))).toBe(true)
  })

  it('folds the two Prepared Fire Zone variants into one B36 row', () => {
    const row = findRow('B', 'b-prepared-fire-zone')
    expect(row.rule).toBe('36.')
    expect(row.label).toBe('Prepared Fire Zone')
    expect(row.flags).toEqual({ concealment: true, rallyDrm: false })
    expect(row.cells.terrain).toBe('Prepared Fire Zone\nPFZ Vineyard\nPFZ Open Ground')
    expect(row.cells.los).toBe('■ Hindrance\n—')
    expect(row.cells.kindle).toBe('9/6\n—')
    expect(row.cells.tem).toBe('0\nFFMO: -1*')
  })

  it('extracts F PDF-only calibration rows and cross-reference normalization', () => {
    const candelabra = findRow('F', 'f-candelabra-trees')
    expect(candelabra.rule).toBe('13.7')
    expect(candelabra.label).toBe('Candelabra Trees')
    expect(candelabra.crossRef).toBeUndefined()
    expect(candelabra.flags).toEqual({ concealment: true, rallyDrm: false })
    expect(candelabra.cells.terrain).toBe('Candelabra\nTrees')
    expect(candelabra.cells.notes).toBe('“Ex-scrub” hexes')

    const brokenGround = findRow('F', 'f-broken-ground')
    expect(brokenGround.rule).toBe('13.1')
    expect(brokenGround.label).toBe('Broken Ground*')
    expect(brokenGround.flags).toEqual({ concealment: true, rallyDrm: false })
    expect(brokenGround.cells.truck).toBe('8 Br')

    const hillside = findRow('F', 'f-hillside-wall-hedge')
    expect(hillside.label).toBe('Hillside Wall/Hedge')
    expect(hillside.crossRef).toBe('(B9.6)')
    expect(hillside.cells.terrain).toBe('Hillside Wall/\nHedge (B9.6)')
  })

  it('extracts a G PTO calibration row and preserves the G.1 narrative', () => {
    const dense = findRow('G', 'g-dense-jungle')
    expect(dense.rule).toBe('2.2')
    expect(dense.label).toBe('Dense Jungle dmn')
    expect(dense.flags).toEqual({ concealment: true, rallyDrm: true })
    expect(dense.cells).toMatchObject({
      terrain: 'Dense Jungle dmn',
      example: '35B4 (Woods)',
      los: '■ Two-Level',
      tem: '+2/-1',
      infantry: '2 pRst$',
      kindle: '12/12',
      fortifiable: 'Yes g',
    })
    expect(dense.cells.notes).toContain('\n')

    expect(chart('G').notes?.[0]).toBe('G.1 PTO TERRAIN:')
    expect(chart('G').legend[0]).toBe(
      'Terrain listed in red is Concealment Terrain (A12.12).',
    )
  })
})
