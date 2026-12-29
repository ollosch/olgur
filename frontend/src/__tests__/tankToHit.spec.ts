import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  TO_HIT_RULE_META,
  TO_HIT_TABLE,
  type ToHitTableData,
  type ToHitTableEntry,
} from '@/data/asl/toHitTable'
import {
  buildAttackerProfileFromUnit,
  calculateTankToHit,
  resolveToHitThColor,
} from '@/lib/asl/tankToHit'
import type {
  TankToHitAttackerProfile,
  TankToHitInput,
} from '@/lib/asl/tankToHit'
import { parseAslUnit } from '@/lib/asl/units'
import {
  dateRange,
  makeAmmoEntry,
  makeArmor,
  makeFeatures,
  makeOrdnanceContent,
  makeTargetSize,
  makeVehicleContent,
  makeWeapon,
} from './helpers/aslUnitFixtures'
import type { AslAttackConditions, AslUnit } from '@/types/asl'
import type { GameDatum } from '@/types/domain'

type Mutable<T> = T extends readonly (infer Item)[]
  ? Mutable<Item>[]
  : T extends object
    ? { -readonly [Key in keyof T]: Mutable<T[Key]> }
    : T

type MutableToHitTableData = Mutable<ToHitTableData>

function mutableData(): MutableToHitTableData {
  return structuredClone(TO_HIT_TABLE) as unknown as MutableToHitTableData
}

function entryOf(data: MutableToHitTableData, id: string): Mutable<ToHitTableEntry> {
  const found = data.entries.find((candidate) => candidate.id === id)
  if (!found) throw new Error(`missing entry ${id}`)
  return found
}

function profile(
  overrides: Partial<TankToHitAttackerProfile> = {},
): TankToHitAttackerProfile {
  return {
    attackerId: null,
    caliberMm: 75,
    barrel: null,
    gunType: 't',
    stabilized: false,
    weaponKind: 'gun',
    ammo: 'AP',
    thColor: 'black',
    ...overrides,
  }
}

function conditions(overrides: Partial<AslAttackConditions> = {}): AslAttackConditions {
  return {
    firingStatus: 'normal',
    boundingMpSpent: 'gt3',
    pinned: false,
    buttonedUp: false,
    intensiveFire: false,
    inFirerTerrain: false,
    caChanged: false,
    caHexspines: 0,
    captured: false,
    nonQualified: false,
    deliberateImmobilization: false,
    targetMoving: false,
    targetMpSpent: 'other',
    defensiveFirstFire: false,
    ffnam: false,
    ffmo: false,
    targetImmobilized: false,
    concealed: false,
    hazardousMovement: false,
    hullDown: false,
    acquired: 'none',
    boreSighted: false,
    tem: 0,
    hindrance: 0,
    overstacked: false,
    encircled: false,
    cx: false,
    spottedFire: false,
    bypassTcaChange: false,
    bypassTcaEqual: false,
    stun: false,
    firerInOceanHeavySurf: false,
    leadership: 0,
    vsOverstackedPersonnel: false,
    vsMotorcyclist: false,
    vsCavalry: false,
    aerialUpperCliffCave: false,
    vsWadingVehicle: false,
    targetInOceanHeavySurf: false,
    ...overrides,
  }
}

interface CalcOverrides {
  profile?: Partial<TankToHitAttackerProfile>
  conditions?: Partial<AslAttackConditions>
  targetType?: TankToHitInput['targetType']
  targetSize?: number
  range?: number
  validation?: TankToHitInput['validation']
  thColorDerivation?: TankToHitInput['thColorDerivation']
}

function calc(overrides: CalcOverrides = {}, data: ToHitTableData = TO_HIT_TABLE) {
  return calculateTankToHit(
    {
      profile: profile(overrides.profile),
      targetType: overrides.targetType ?? 'vehicle',
      targetSize: overrides.targetSize ?? 0,
      range: overrides.range ?? 5,
      conditions: conditions(overrides.conditions),
      validation: overrides.validation,
      thColorDerivation: overrides.thColorDerivation,
    },
    data,
  )
}

function rowIds(result: ReturnType<typeof calculateTankToHit>): string[] {
  return result.drmRows.map((row) => row.id)
}

function vehicleDatum(
  id: string,
  content: object,
  name: string,
): GameDatum {
  return {
    id,
    module_id: 'core',
    type: 'vehicle',
    slug: id,
    name,
    content: content as Record<string, unknown>,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function ordnanceDatum(
  id: string,
  content: object,
  name: string,
): GameDatum {
  return {
    id,
    module_id: 'core',
    type: 'ordnance',
    slug: id,
    name,
    content: content as Record<string, unknown>,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

describe('tank To Hit engine — C3 basics and probabilities', () => {
  it('reads the Basic TH# and range band from C3 without picker metadata', () => {
    const result = calc()

    expect(result.available).toBe(true)
    expect(result.status).toBe('available')
    expect(result.thColor).toBe('black')
    expect(result.basicTh).toBe(10)
    expect(result.rangeBand).toMatchObject({
      columnId: 'range-0-6',
      label: '0-6',
      min: 0,
      max: 6,
    })
    expect(result.c4Total).toBe(0)
    expect(result.modifiedTh).toBe(10)
    expect(result.drmTotal).toBe(0)
    expect(result.finalTh).toBe(10)
    expect(result.probability).toBeCloseTo(33 / 36)
    expect(result.hitPairCounts).toEqual({ total: 33, hull: 19, turret: 14 })
    expect(result.hitDicePairs).toHaveLength(33)
    expect(result.appliedRows[0]).toMatchObject({
      source: 'C3',
      amount: 10,
      origin: 'auto',
    })
    expect(result.appliedRows[0]?.ruleRefs).toContain('C.3.3')
  })

  it('selects the exact-range column from the table range headers at boundaries', () => {
    expect(calc({ range: 6 }).basicTh).toBe(10)
    expect(calc({ range: 7 }).basicTh).toBe(9)
    expect(calc({ range: 12 }).basicTh).toBe(9)
    expect(calc({ range: 13 }).basicTh).toBe(8)
    expect(calc({ range: 18 }).basicTh).toBe(8)
    expect(calc({ range: 54 }).basicTh).toBe(3)
    expect(calc({ range: 55 }).basicTh).toBe(2)
    expect(calc({ range: 55 }).rangeBand).toMatchObject({
      columnId: 'range-over-54',
      label: '> 54',
      min: 55,
      max: null,
    })
  })

  it('uses the red Basic TH# and infantry target row', () => {
    expect(calc({ profile: { thColor: 'red' }, range: 7 }).basicTh).toBe(8)
    expect(calc({ targetType: 'infantry', range: 7 }).basicTh).toBe(7)
    expect(calc({ targetType: 'infantry', profile: { thColor: 'red' }, range: 7 }).basicTh).toBe(6)
  })

  it('computes hit probability boundaries and matching hit-pair counts', () => {
    expect(calc({ conditions: { hindrance: 9 } }).finalTh).toBe(1)
    expect(calc({ conditions: { hindrance: 9 } }).probability).toBe(0)
    expect(calc({ conditions: { hindrance: 9 } }).hitPairCounts.total).toBe(0)

    expect(calc({ conditions: { hindrance: 8 } }).probability).toBeCloseTo(1 / 36)
    expect(calc({ conditions: { hindrance: 8 } }).hitPairCounts.total).toBe(1)

    expect(calc({ conditions: { hindrance: -2 } }).finalTh).toBe(12)
    expect(calc({ conditions: { hindrance: -2 } }).probability).toBe(1)
    expect(calc({ conditions: { hindrance: -2 } }).hitPairCounts.total).toBe(36)

    expect(calc({ conditions: { hindrance: -3 } }).finalTh).toBe(13)
    expect(calc({ conditions: { hindrance: -3 } }).probability).toBe(1)
  })
})

describe('tank To Hit engine — C4 gun and ammo modifications', () => {
  it('applies the table barrel rows for Guns only at the table ranges', () => {
    const short = calc({ profile: { barrel: 'short' }, range: 13 })
    expect(short.basicTh).toBe(8)
    expect(short.c4Rows).toEqual([
      expect.objectContaining({
        id: 'barrel-short',
        source: 'C4',
        amount: -1,
        origin: 'auto',
      }),
    ])
    expect(short.c4Total).toBe(-1)
    expect(short.modifiedTh).toBe(7)
    expect(short.drmTotal).toBe(0)
    expect(short.appliedRows.map((row) => row.source)).toEqual(['C3', 'C4'])

    expect(calc({ profile: { barrel: 'short' }, range: 12 }).c4Rows).toEqual([])
    expect(calc({ profile: { barrel: 'long' }, range: 13 }).c4Total).toBe(1)
    expect(calc({ profile: { barrel: 'long' }, range: 12 }).c4Total).toBe(0)
    expect(calc({ profile: { barrel: 'extraLong' }, range: 13 }).c4Total).toBe(1)
    expect(calc({ profile: { barrel: 'extraLong' }, range: 25 }).c4Total).toBe(2)
  })

  it('applies APCR/APDS, SMOKE, and small-caliber rows from the selected range column', () => {
    const apds = calc({ profile: { ammo: 'APDS' }, range: 25 })
    expect(apds.c4Rows).toEqual([
      expect.objectContaining({ id: 'ammo-apds-apcr', amount: -2 }),
    ])
    expect(apds.c4Total).toBe(-2)

    const apcr = calc({ profile: { ammo: 'APCR' }, range: 19 })
    expect(apcr.c4Total).toBe(-1)

    expect(calc({ profile: { ammo: 'SMOKE' }, range: 7 }).c4Total).toBe(2)
    expect(calc({ profile: { ammo: 'SMOKE' }, range: 13 }).c4Total).toBe(0)

    const caliber57 = calc({ profile: { caliberMm: 57 }, range: 25 })
    expect(caliber57.c4Rows.map((row) => row.id)).toEqual(['caliber-57mm'])
    expect(caliber57.c4Total).toBe(-2)

    const caliber40 = calc({ profile: { caliberMm: 40 }, range: 25 })
    expect(caliber40.c4Rows.map((row) => row.id)).toEqual(['caliber-57mm', 'caliber-40mm'])
    expect(caliber40.c4Total).toBe(-3)

    expect(calc({ profile: { caliberMm: 58 }, range: 25 }).c4Rows).toEqual([])
  })

  it('reproduces the C.4.5 40LL APCR worked example from table cells', () => {
    const result = calc({
      profile: { caliberMm: 40, barrel: 'extraLong', ammo: 'APCR' },
      range: 25,
    })

    expect(result.c4Rows.map((row) => [row.id, row.amount])).toEqual([
      ['barrel-extra-long', 2],
      ['ammo-apds-apcr', -2],
      ['caliber-57mm', -2],
      ['caliber-40mm', -1],
    ])
    expect(result.c4Total).toBe(-3)
    expect(result.basicTh).toBe(6)
    expect(result.modifiedTh).toBe(3)
  })

  it('does not apply barrel rows to MG or LATW weapons', () => {
    expect(
      calc({ profile: { weaponKind: 'mg', barrel: 'short', caliberMm: 75 }, range: 13 }).c4Rows,
    ).toEqual([])

    const latw = calc({ profile: { weaponKind: 'latw', barrel: 'extraLong' }, range: 13 })
    expect(latw.c4Rows).toEqual([])
    expect(latw.warnings.join(' ')).toContain('LATW')
  })

  it('reflects structured data changes when supplied for testing', () => {
    const data = mutableData()
    const vehicleRow = data.c3.rows.find((row) => row.id === 'vehicle')
    if (!vehicleRow) throw new Error('missing vehicle row')
    const firstCell = vehicleRow.cells[0]
    if (!firstCell) throw new Error('missing first cell')
    firstCell.black = 11

    const smokeRow = data.c4.rows.find((row) => row.id === 'smoke')
    if (!smokeRow) throw new Error('missing smoke row')
    smokeRow.values[0] = 3

    const fEntry = entryOf(data, 'case-f-intensive-fire')
    if (fEntry.kind !== 'fixed') throw new Error('expected fixed entry')
    fEntry.amount = 1

    const changed = calc(
      {
        profile: { ammo: 'SMOKE' },
        conditions: { intensiveFire: true },
      },
      data,
    )

    expect(changed.basicTh).toBe(11)
    expect(changed.c4Total).toBe(3)
    expect(changed.modifiedTh).toBe(14)
    expect(changed.drmTotal).toBe(1)
    expect(changed.finalTh).toBe(13)
  })

  it('reflects structured data changes for case C, L, H and P', () => {
    const data = mutableData()
    const cEntry = entryOf(data, 'case-c-bounding-firer')
    if (cEntry.kind !== 'caseCBoundingFirer') throw new Error('expected case C entry')
    cEntry.stabilizedIncrement = 2
    cEntry.gunTypeIncrements = { t: 3, st: 3, nt: 4 }
    const lEntry = entryOf(data, 'case-l-point-blank')
    if (lEntry.kind !== 'caseLPointBlank') throw new Error('expected case L entry')
    lEntry.oneHex.amount = -3
    lEntry.twoHex.amount = -2
    const hEntry = entryOf(data, 'case-h-captured')
    if (hEntry.kind !== 'twoTier') throw new Error('expected case H entry')
    hEntry.values = { first: 3, second: 6 }
    const pEntry = entryOf(data, 'case-p-target-size')
    if (pEntry.kind !== 'casePTargetSize') throw new Error('expected case P entry')
    pEntry.bounds = { min: -3, max: 3 }

    const c = calc({ conditions: { firingStatus: 'bounding-fire', boundingMpSpent: 'gt3' } }, data)
    expect(c.drmTotal).toBe(5)

    expect(calc({ range: 1 }, data).drmTotal).toBe(-3)
    expect(calc({ range: 2 }, data).drmTotal).toBe(-2)

    expect(calc({ conditions: { captured: true } }, data).drmTotal).toBe(3)
    expect(calc({ conditions: { captured: true, nonQualified: true } }, data).drmTotal).toBe(6)

    const size3 = calc({ targetSize: 3 }, data)
    expect(size3.drmRows.find((row) => row.id === 'case-p-target-size')?.amount).toBe(3)
    expect(size3.warnings.join(' ')).not.toContain('Non-standard target size')
  })
})

describe('tank To Hit engine — C5 firer cases', () => {
  it('cases A: gun type first hexspine, additional hexspines, and terrain doubling', () => {
    const firstT = calc({ profile: { gunType: 't' }, conditions: { caChanged: true, caHexspines: 1 } })
    expect(rowIds(firstT)).toEqual(['case-a-first-hexspine'])
    expect(firstT.drmTotal).toBe(1)

    const firstSt = calc({
      profile: { gunType: 'st' },
      conditions: { caChanged: true, caHexspines: 1 },
    })
    expect(firstSt.drmTotal).toBe(2)

    const firstNt = calc({
      profile: { gunType: 'nt' },
      conditions: { caChanged: true, caHexspines: 1 },
    })
    expect(firstNt.drmTotal).toBe(3)

    const additional = calc({
      profile: { gunType: 'st' },
      conditions: { caChanged: true, caHexspines: 2 },
    })
    expect(additional.drmRows.map((row) => [row.id, row.amount])).toEqual([
      ['case-a-first-hexspine', 2],
      ['case-a-additional-hexspine', 1],
    ])
    expect(additional.drmTotal).toBe(3)

    const terrain = calc({
      profile: { gunType: 'st' },
      conditions: { caChanged: true, caHexspines: 2, inFirerTerrain: true },
    })
    expect(terrain.drmRows.map((row) => row.amount)).toEqual([4, 2])
    expect(terrain.drmTotal).toBe(6)
    expect(terrain.drmRows[0]?.label).toContain('first hexspine changed')
    expect(terrain.drmRows[0]?.ruleRefs).toContain('C.5.1')
  })

  it('cases A exclusions: BFF, Area, and LATW suppress Case A with a reason', () => {
    const bff = calc({
      conditions: {
        firingStatus: 'bounding-fire',
        caChanged: true,
        caHexspines: 1,
      },
    })
    expect(rowIds(bff)).not.toContain('case-a-first-hexspine')
    expect(bff.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-a', reason: 'Not with Bounding First Fire' }),
      ]),
    )
    expect(bff.warnings.join(' ')).toContain('Not with Bounding First Fire')

    const area = calc({
      targetType: 'area',
      profile: { thColor: 'red' },
      conditions: { caChanged: true, caHexspines: 1 },
    })
    expect(rowIds(area)).not.toContain('case-a-first-hexspine')
    expect(area.warnings.join(' ')).toContain('Area Target Type')

    const latw = calc({
      profile: { weaponKind: 'latw' },
      conditions: { caChanged: true, caHexspines: 1 },
    })
    expect(rowIds(latw)).not.toContain('case-a-first-hexspine')
    expect(latw.warnings.join(' ')).toContain('LATW')
  })

  it('case B applies only to AFPh stationary fire with terrain value', () => {
    const standard = calc({ conditions: { firingStatus: 'afph-stationary' } })
    expect(rowIds(standard)).toEqual(['case-b-afph'])
    expect(standard.drmTotal).toBe(2)
    expect(standard.finalTh).toBe(8)

    const terrain = calc({
      conditions: { firingStatus: 'afph-stationary', inFirerTerrain: true },
    })
    expect(terrain.drmTotal).toBe(3)
    expect(terrain.finalTh).toBe(7)

    const normal = calc()
    expect(rowIds(normal)).toEqual([])
  })

  it('derives one of Cases C/C1/C2 from Bounding Fire continuous-LOS MP', () => {
    const c = calc({
      conditions: { firingStatus: 'bounding-fire', boundingMpSpent: 'gt3' },
    })
    expect(rowIds(c)).toEqual(['case-c-bounding-firer'])
    expect(c.drmTotal).toBe(4)
    expect(c.finalTh).toBe(6)

    const c1 = calc({
      conditions: { firingStatus: 'bounding-fire', boundingMpSpent: '2.5-3' },
    })
    expect(rowIds(c1)).toEqual(['case-c1-restricted-aim'])
    expect(c1.drmTotal).toBe(5)
    expect(c1.finalTh).toBe(5)

    const c2 = calc({
      conditions: { firingStatus: 'bounding-fire', boundingMpSpent: 'lte2' },
    })
    expect(rowIds(c2)).toEqual(['case-c2-limited-aim'])
    expect(c2.drmTotal).toBe(6)
    expect(c2.finalTh).toBe(4)

    const stabilized = calc({
      profile: { stabilized: true },
      conditions: { firingStatus: 'bounding-fire', boundingMpSpent: 'gt3' },
    })
    expect(stabilized.drmTotal).toBe(3)
    expect(stabilized.finalTh).toBe(7)

    const nt = calc({
      profile: { gunType: 'nt' },
      conditions: { firingStatus: 'bounding-fire', boundingMpSpent: 'gt3' },
    })
    expect(nt.drmTotal).toBe(5)
    expect(nt.finalTh).toBe(5)
  })

  it('models Motion Fire stabilized +1 and non-stabilized double-lower-dr special dice', () => {
    const stabilized = calc({
      profile: { stabilized: true },
      conditions: { firingStatus: 'motion-fire', boundingMpSpent: 'gt3' },
    })
    expect(rowIds(stabilized)).toEqual(['case-c-bounding-firer', 'case-c4-motion-firer'])
    expect(stabilized.drmRows.map((row) => row.amount)).toEqual([3, 1])
    expect(stabilized.drmTotal).toBe(4)
    expect(stabilized.finalTh).toBe(6)
    expect(stabilized.motionFireSpecialDice).toBe(false)
    expect(stabilized.probability).toBeCloseTo(15 / 36)

    const special = calc({
      conditions: { firingStatus: 'motion-fire', boundingMpSpent: 'gt3' },
    })
    expect(rowIds(special)).toEqual(['case-c-bounding-firer', 'case-c4-motion-firer'])
    expect(special.drmTotal).toBe(4)
    expect(special.finalTh).toBe(6)
    expect(special.motionFireSpecialDice).toBe(true)
    expect(special.probability).toBeCloseTo(8 / 36)
    expect(special.hitPairCounts).toEqual({ total: 8, hull: 5, turret: 3 })
    expect(special.warnings.join(' ')).toContain('lower dr')
    expect(special.hitDicePairs.find((pair) => pair.colored === 1 && pair.white === 4)).toMatchObject({
      effectiveSum: 6,
      finalDr: 10,
      aspect: 'turret',
    })
    expect(
      special.hitDicePairs.find((pair) => pair.colored === 2 && pair.white === 3),
    ).toBeUndefined()
  })

  it('case D, Case E with terrain, and Case F conflicts', () => {
    const pinned = calc({ conditions: { pinned: true } })
    expect(rowIds(pinned)).toEqual(['case-d-pinned'])
    expect(pinned.drmTotal).toBe(2)

    const pinnedFire = calc({ conditions: { pinned: true, intensiveFire: true } })
    expect(rowIds(pinnedFire)).toEqual(['case-d-pinned'])
    expect(pinnedFire.warnings.join(' ')).toContain('Intensive Fire')
    expect(pinnedFire.disabledCases).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: 'case-f', reason: 'Not with Pinned firer' })]),
    )

    const intensive = calc({ conditions: { intensiveFire: true } })
    expect(rowIds(intensive)).toEqual(['case-f-intensive-fire'])
    expect(intensive.drmTotal).toBe(2)

    const mgIntensive = calc({
      profile: { weaponKind: 'mg' },
      conditions: { intensiveFire: true },
    })
    expect(rowIds(mgIntensive)).toEqual([])
    expect(mgIntensive.warnings.join(' ')).toContain('Only Guns')

    const afphIntensive = calc({
      conditions: { firingStatus: 'afph-stationary', intensiveFire: true },
    })
    expect(rowIds(afphIntensive)).toEqual(['case-b-afph'])
    expect(afphIntensive.warnings.join(' ')).toContain('Advance Fire Phase')

    const sameHex = calc({ range: 0 })
    expect(rowIds(sameHex)).toEqual(['case-e-within-hex'])
    expect(sameHex.drmTotal).toBe(2)

    const terrain = calc({ range: 0, conditions: { inFirerTerrain: true } })
    expect(terrain.drmTotal).toBe(4)

    const atRangeOne = calc({ range: 1 })
    expect(rowIds(atRangeOne)).not.toContain('case-e-within-hex')
  })

  it('cases H and I from captured/non-qualified and buttoned up', () => {
    const captured = calc({
      conditions: { captured: true },
      profile: { thColor: 'black' },
    })
    expect(rowIds(captured)).toEqual(['case-h-captured'])
    expect(captured.drmTotal).toBe(2)
    expect(captured.thColor).toBe('red')
    expect(captured.thColorSource).toBe('captured')
    expect(captured.warnings.join(' ')).toContain('red TH#')

    const nonQualified = calc({ conditions: { nonQualified: true } })
    expect(nonQualified.drmTotal).toBe(2)
    expect(nonQualified.thColor).toBe('red')

    const both = calc({ conditions: { captured: true, nonQualified: true } })
    expect(both.drmRows[0]?.amount).toBe(4)
    expect(both.drmTotal).toBe(4)

    const buttoned = calc({ conditions: { buttonedUp: true } })
    expect(rowIds(buttoned)).toEqual(['case-i-buttoned-up'])
    expect(buttoned.drmTotal).toBe(1)
  })
})

describe('tank To Hit engine — target cases', () => {
  it('case G validates deliberate immobilization and applies +5 when legal', () => {
    const legal = calc({
      conditions: { deliberateImmobilization: true },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(legal.available).toBe(true)
    expect(rowIds(legal)).toEqual(['case-g-deliberate-immobilization'])
    expect(legal.drmTotal).toBe(5)
    expect(legal.finalTh).toBe(5)
    expect(legal.drmRows[0]?.caseId).toBe('G')
    expect(legal.drmRows[0]?.detail).toContain('Hull hit only')
    expect(legal.drmRows[0]?.tableRefs).toContain('hull-hit')
    expect(legal.drmRows[0]?.tableNotes.join(' ')).toContain('Hull Hit Required')
    expect(legal.notes.join(' ')).toContain('Hull hit only')
    expect(legal.notes.join(' ')).toContain('Hull Hit Required')
    expect(legal.drmRows[0]?.ruleRefs).toContain('C.5.7')
  })

  it('case G reports a plain reason and unavailable result when validation fails', () => {
    const tooLow = calc({
      conditions: { deliberateImmobilization: true },
      validation: { basicTk: 6, targetLowestHullAf: 6 },
    })
    expect(tooLow.available).toBe(false)
    expect(tooLow.status).toBe('unavailable')
    expect(tooLow.probability).toBeNull()
    expect(tooLow.warnings.join(' ')).toContain('lowest hull AF')
    expect(tooLow.disabledCases).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: 'case-g' })]),
    )

    const missingTk = calc({ conditions: { deliberateImmobilization: true } })
    expect(missingTk.available).toBe(false)
    expect(missingTk.warnings.join(' ')).toContain('Basic TK#')

    const range = calc({
      range: 7,
      conditions: { deliberateImmobilization: true },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(range.available).toBe(false)
    expect(range.warnings.join(' ')).toContain('6 hexes or less')

    const infantry = calc({
      targetType: 'infantry',
      conditions: { deliberateImmobilization: true },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(infantry.warnings.join(' ')).toContain('Vehicle target')

    const area = calc({
      targetType: 'area',
      profile: { thColor: 'red' },
      conditions: { deliberateImmobilization: true },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(area.available).toBe(false)
    expect(area.warnings.join(' ')).toContain('Area Target Type')

    const mg = calc({
      profile: { weaponKind: 'mg' },
      conditions: { deliberateImmobilization: true },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(mg.warnings.join(' ')).toContain('MG')

    const latw = calc({
      profile: { weaponKind: 'latw' },
      conditions: { deliberateImmobilization: true },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(latw.warnings.join(' ')).toContain('LATW')

    const indirect = calc({
      profile: { isIndirectFire: true },
      conditions: { deliberateImmobilization: true },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(indirect.warnings.join(' ')).toContain('Indirect Fire')

    const ife = calc({
      profile: { usesIfe: true },
      conditions: { deliberateImmobilization: true },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(ife.warnings.join(' ')).toContain('IFE')

    const isIfe = calc({
      profile: { isIfe: true },
      conditions: { deliberateImmobilization: true },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(isIfe.warnings.join(' ')).toContain('IFE')

    const hd = calc({
      conditions: { deliberateImmobilization: true, hullDown: true },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(hd.warnings.join(' ')).toContain('Hull Down')

    const immobilized = calc({
      conditions: { deliberateImmobilization: true, targetImmobilized: true },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(immobilized.warnings.join(' ')).toContain('immobilized')
  })

  it('case G disables proactively when not selected', () => {
    const result = calc({ range: 7 })
    expect(result.available).toBe(true)
    expect(result.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'case-g',
          reason: expect.stringContaining('6 hexes or less'),
        }),
      ]),
    )
  })

  it('cases J/J1/J2 derive from moving vehicles and DFF MP expenditure', () => {
    const plain = calc({ conditions: { targetMoving: true } })
    expect(rowIds(plain)).toEqual(['case-j-moving'])
    expect(plain.drmTotal).toBe(2)
    expect(plain.finalTh).toBe(8)

    const nonDff = calc({
      conditions: { targetMoving: true, targetMpSpent: 'lte1' },
    })
    expect(rowIds(nonDff)).toEqual(['case-j-moving'])

    const j1 = calc({
      conditions: {
        targetMoving: true,
        defensiveFirstFire: true,
        targetMpSpent: 'lte3',
      },
    })
    expect(rowIds(j1)).toEqual(['case-j1-restricted-aim'])
    expect(j1.drmTotal).toBe(3)

    const j2 = calc({
      conditions: {
        targetMoving: true,
        defensiveFirstFire: true,
        targetMpSpent: 'lte1',
      },
    })
    expect(rowIds(j2)).toEqual(['case-j2-limited-aim'])
    expect(j2.drmTotal).toBe(4)
    expect(j2.finalTh).toBe(6)
  })

  it('case O excludes all Case J modifiers', () => {
    const result = calc({
      conditions: {
        targetMoving: true,
        defensiveFirstFire: true,
        targetMpSpent: 'lte1',
        hazardousMovement: true,
      },
    })
    expect(rowIds(result)).toEqual(['case-o-hazardous-movement'])
    expect(result.drmTotal).toBe(-2)
    expect(result.finalTh).toBe(12)
    expect(result.warnings.join(' ')).toContain('Hazardous Movement')
    expect(result.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-j', reason: 'Not with Hazardous Movement (Case O)' }),
      ]),
    )
  })

  it('cases J3/J4 apply to DFF vs moving Infantry and stack', () => {
    const both = calc({
      targetType: 'infantry',
      range: 5,
      conditions: {
        targetMoving: true,
        defensiveFirstFire: true,
        ffnam: true,
        ffmo: true,
      },
    })
    expect(rowIds(both)).toEqual(['case-j3-ffnam', 'case-j4-ffmo'])
    expect(both.drmRows.map((row) => row.amount)).toEqual([-1, -1])
    expect(both.drmTotal).toBe(-2)
    expect(both.finalTh).toBe(10)

    const j3 = calc({
      targetType: 'infantry',
      conditions: {
        targetMoving: true,
        defensiveFirstFire: true,
        ffnam: true,
      },
    })
    expect(rowIds(j3)).toEqual(['case-j3-ffnam'])
    expect(j3.drmTotal).toBe(-1)

    const noDff = calc({
      targetType: 'infantry',
      conditions: { targetMoving: true, ffnam: true, ffmo: true },
    })
    expect(rowIds(noDff)).toEqual([])
    expect(noDff.warnings.join(' ')).toContain('Defensive First Fire')
    expect(noDff.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-j', reason: 'Case J is NA vs Infantry' }),
      ]),
    )

    const vehicle = calc({
      conditions: {
        targetMoving: true,
        defensiveFirstFire: true,
        ffnam: true,
      },
    })
    expect(rowIds(vehicle)).toEqual(['case-j-moving'])
    expect(vehicle.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-j3', reason: 'Applies only to moving Infantry' }),
      ]),
    )
    expect(vehicle.warnings.join(' ')).toContain('moving Infantry')
  })

  it('case E conflicts with J3/J4, L, and M', () => {
    const infantry = calc({
      targetType: 'infantry',
      range: 0,
      conditions: {
        targetMoving: true,
        defensiveFirstFire: true,
        ffnam: true,
        ffmo: true,
      },
    })
    expect(rowIds(infantry)).toEqual(['case-e-within-hex'])
    expect(infantry.warnings.join(' ')).toContain('fire within hex')
    expect(infantry.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-j3', reason: 'Not with fire within hex (Case E)' }),
        expect.objectContaining({ key: 'case-j4', reason: 'Not with fire within hex (Case E)' }),
      ]),
    )

    const boreSighted = calc({
      range: 0,
      conditions: { boreSighted: true },
    })
    expect(rowIds(boreSighted)).toEqual(['case-e-within-hex'])
    expect(boreSighted.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-m', reason: 'Not with fire within hex (Case E)' }),
      ]),
    )

    const pointBlank = calc({ range: 1 })
    expect(rowIds(pointBlank)).toEqual(['case-l-point-blank'])
    expect(pointBlank.disabledCases).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ key: 'case-e' })]),
    )
  })

  it('case K, L, M, N, O, P, Q, R derive from state and inputs', () => {
    const concealed = calc({ conditions: { concealed: true } })
    expect(rowIds(concealed)).toEqual(['case-k-concealed'])
    expect(concealed.drmTotal).toBe(2)

    expect(calc({ range: 1 }).drmRows).toEqual([
      expect.objectContaining({
        id: 'case-l-point-blank',
        amount: -2,
        ruleRefs: expect.arrayContaining(['C.6.3']),
      }),
    ])
    expect(calc({ range: 2 }).drmRows).toEqual([
      expect.objectContaining({ id: 'case-l-point-blank', amount: -1 }),
    ])
    expect(calc({ range: 3 }).drmRows).toEqual([])

    const moving = calc({ range: 2, conditions: { targetMoving: true } })
    expect(rowIds(moving)).not.toContain('case-l-point-blank')
    expect(moving.warnings.join(' ')).toContain('moving')
    expect(moving.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-l', reason: 'Not vs a moving/Motion target' }),
      ]),
    )

    const motionFirer = calc({
      range: 2,
      conditions: { firingStatus: 'motion-fire' },
    })
    expect(rowIds(motionFirer)).not.toContain('case-l-point-blank')
    expect(motionFirer.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-l', reason: 'Not for a Motion/Non-Stopped firer' }),
      ]),
    )

    const area = calc({
      targetType: 'area',
      profile: { thColor: 'red' },
      range: 2,
      conditions: { concealed: true, tem: 2 },
    })
    expect(rowIds(area)).toEqual(['case-k-concealed'])
    expect(area.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-l', reason: 'Not applicable to Area Target Type' }),
        expect.objectContaining({
          key: 'case-q',
          reason: 'TEM (Case Q) does not apply to Area Target Type',
        }),
      ]),
    )
    expect(area.warnings.join(' ')).toContain('TEM')

    const bore = calc({ conditions: { boreSighted: true } })
    expect(rowIds(bore)).toEqual(['case-m-bore-sighted'])
    expect(bore.drmTotal).toBe(-2)

    const acquired = calc({ conditions: { acquired: '-1' } })
    expect(rowIds(acquired)).toEqual(['case-n-acquired'])
    expect(acquired.drmTotal).toBe(-1)
    expect(calc({ conditions: { acquired: '-2' } }).drmTotal).toBe(-2)

    const bothMN = calc({
      conditions: { boreSighted: true, acquired: '-2' },
    })
    expect(rowIds(bothMN)).toEqual(['case-m-bore-sighted'])
    expect(bothMN.drmTotal).toBe(-2)
    expect(bothMN.warnings.join(' ')).toContain('Bore-sighted')
    expect(bothMN.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'case-n',
          reason: 'Not with Bore-sighted location (choose one; Case M applied)',
        }),
      ]),
    )

    const mgAcquired = calc({
      profile: { weaponKind: 'mg' },
      conditions: { acquired: '-1' },
    })
    expect(rowIds(mgAcquired)).toEqual([])
    expect(mgAcquired.warnings.join(' ')).toContain('non-mortar SW')

    const mortarAcquired = calc({
      profile: { isMortar: true },
      conditions: { acquired: '-1' },
    })
    expect(rowIds(mortarAcquired)).toEqual(['case-n-acquired'])

    const hazard = calc({ conditions: { hazardousMovement: true } })
    expect(rowIds(hazard)).toEqual(['case-o-hazardous-movement'])
    expect(hazard.drmTotal).toBe(-2)

    const size = calc({ targetSize: 2 })
    expect(size.drmRows).toEqual([
      expect.objectContaining({ id: 'case-p-target-size', amount: 2 }),
    ])
    const sizeZero = calc({ targetSize: 0 })
    expect(sizeZero.drmRows.some((row) => row.id === 'case-p-target-size')).toBe(false)

    const nonStandard = calc({ targetSize: 3 })
    expect(nonStandard.warnings.join(' ')).toContain('Non-standard target size +3')
    expect(nonStandard.drmRows).toEqual([
      expect.objectContaining({ id: 'case-p-target-size', amount: 3 }),
    ])

    const areaP = calc({
      targetType: 'area',
      profile: { thColor: 'red' },
      targetSize: 1,
    })
    expect(areaP.drmRows).toEqual([
      expect.objectContaining({ id: 'case-p-target-size', amount: 1 }),
    ])

    const temAndHindrance = calc({
      conditions: { tem: 2, hindrance: 1 },
    })
    expect(temAndHindrance.drmRows.map((row) => [row.id, row.amount])).toEqual([
      ['case-q-tem', 2],
      ['case-r-hindrance', 1],
    ])
    expect(temAndHindrance.drmTotal).toBe(3)
    expect(temAndHindrance.finalTh).toBe(7)
    expect(temAndHindrance.drmRows.find((row) => row.id === 'case-q-tem')?.ruleRefs).toContain(
      'C.6.8',
    )

    const hdTem = calc({ conditions: { hullDown: true, tem: 2 } })
    expect(rowIds(hdTem)).not.toContain('case-q-tem')
    expect(hdTem.warnings.join(' ')).toContain('Hull Down')
    expect(hdTem.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'case-q',
          reason: 'A Hull Down target may not claim Case Q (TEM) in addition to HD',
        }),
      ]),
    )
  })

  it('case G conflicts with Acquisition (Case N)', () => {
    const result = calc({
      conditions: { deliberateImmobilization: true, acquired: '-1' },
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(result.available).toBe(false)
    expect(result.status).toBe('unavailable')
    expect(rowIds(result)).toEqual([])
    expect(result.warnings.join(' ')).toContain('Not with Acquisition (Case N).')
    expect(result.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'case-g',
          reason: 'Not with Acquisition (Case N).',
        }),
        expect.objectContaining({
          key: 'case-n',
          reason: 'NA for Deliberate Immobilization (Case G)',
        }),
      ]),
    )

    const proactive = calc({ conditions: { acquired: '-1' } })
    expect(proactive.available).toBe(true)
    expect(proactive.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'case-g',
          reason: 'Not with Acquisition (Case N).',
        }),
      ]),
    )
  })
})

describe('tank To Hit engine — C5/C6 other modifiers', () => {
  const NEW_FIELDS = [
    'overstacked',
    'encircled',
    'cx',
    'spottedFire',
    'bypassTcaChange',
    'bypassTcaEqual',
    'stun',
    'firerInOceanHeavySurf',
    'vsOverstackedPersonnel',
    'vsMotorcyclist',
    'vsCavalry',
    'aerialUpperCliffCave',
    'vsWadingVehicle',
    'targetInOceanHeavySurf',
  ] as const

  const ENTRY_SPECS: ReadonlyArray<{
    field: (typeof NEW_FIELDS)[number]
    id: string
    source: 'C5' | 'C6'
    amount: number
    ruleRefs: string[]
    noteRefs: string[]
  }> = [
    {
      field: 'overstacked',
      id: 'overstacked',
      source: 'C5',
      amount: 1,
      ruleRefs: ['A.5.1.2'],
      noteRefs: ['latw'],
    },
    {
      field: 'encircled',
      id: 'encircled',
      source: 'C5',
      amount: 1,
      ruleRefs: ['A.7.7'],
      noteRefs: ['latw'],
    },
    {
      field: 'cx',
      id: 'cx',
      source: 'C5',
      amount: 1,
      ruleRefs: ['A.4.5.1'],
      noteRefs: [],
    },
    {
      field: 'spottedFire',
      id: 'spotted-fire',
      source: 'C5',
      amount: 2,
      ruleRefs: ['C.9.3.1'],
      noteRefs: [],
    },
    {
      field: 'bypassTcaChange',
      id: 'bypass-tca-change',
      source: 'C5',
      amount: 1,
      ruleRefs: ['D.2.3.2.1'],
      noteRefs: [],
    },
    {
      field: 'stun',
      id: 'stun',
      source: 'C5',
      amount: 1,
      ruleRefs: ['D.5.3.4', 'G.12.1.1.1', 'G.14.3.3'],
      noteRefs: [],
    },
    {
      field: 'firerInOceanHeavySurf',
      id: 'firer-in-ocean-heavy-surf',
      source: 'C5',
      amount: 1,
      ruleRefs: ['G.13.4.4.5'],
      noteRefs: ['latw'],
    },
    {
      field: 'vsOverstackedPersonnel',
      id: 'vs-overstacked-personnel',
      source: 'C6',
      amount: -1,
      ruleRefs: ['A.5.1.3.1'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      field: 'vsMotorcyclist',
      id: 'vs-motorcyclist',
      source: 'C6',
      amount: -1,
      ruleRefs: ['D.15.5'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      field: 'vsCavalry',
      id: 'vs-cavalry',
      source: 'C6',
      amount: -2,
      ruleRefs: ['A.13.5'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      field: 'aerialUpperCliffCave',
      id: 'aerial-upper-cliff-cave',
      source: 'C6',
      amount: 1,
      ruleRefs: ['G.11.8.6'],
      noteRefs: ['aerial'],
    },
    {
      field: 'vsWadingVehicle',
      id: 'vs-wading-vehicle',
      source: 'C6',
      amount: 2,
      ruleRefs: ['G.13.4.2.2'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      field: 'targetInOceanHeavySurf',
      id: 'target-in-ocean-heavy-surf',
      source: 'C6',
      amount: 1,
      ruleRefs: ['G.13.4.4.5'],
      noteRefs: ['latw'],
    },
  ]

  it('defaults every C5/C6 boolean modifier to false and leadership DRM to 0 in the shared condition factory', () => {
    const base = conditions()
    for (const field of NEW_FIELDS) {
      expect(base[field]).toBe(false)
    }
    expect(base.leadership).toBe(0)
  })

  it('applies each C5/C6 fixed modifier from its structured entry', () => {
    for (const spec of ENTRY_SPECS) {
      const result = calc({ conditions: { [spec.field]: true } })
      expect(result.available).toBe(true)
      expect(result.drmRows).toHaveLength(1)
      expect(result.drmRows[0]).toMatchObject({
        id: spec.id,
        source: spec.source,
        caseId: null,
        amount: spec.amount,
        origin: 'manual',
        ruleRefs: spec.ruleRefs,
        tableRefs: spec.noteRefs,
      })
      expect(result.drmTotal).toBe(spec.amount)
      expect(result.finalTh).toBe(10 - spec.amount)
    }

    const aerial = calc({ conditions: { aerialUpperCliffCave: true } })
    expect(aerial.drmRows[0]?.detail).toContain('Base/Crest Level')

    const stun = calc({ conditions: { stun: true } })
    expect(stun.drmRows[0]?.label).toContain('KGP SSR12')
  })

  it('applies the entered numeric Leadership DRM when non-zero and omits it at 0', () => {
    const none = calc({ conditions: { leadership: 0 } })
    expect(rowIds(none)).not.toContain('leadership')
    expect(none.drmTotal).toBe(0)

    for (const drm of [-2, -1, 1]) {
      const result = calc({ conditions: { leadership: drm } })
      expect(result.available).toBe(true)
      expect(result.drmRows).toEqual([
        expect.objectContaining({
          id: 'leadership',
          source: 'C5',
          caseId: null,
          label: 'Leadership',
          amount: drm,
          origin: 'manual',
          ruleRefs: ['A.7.5.3.1'],
          detail: expect.stringContaining(`${drm > 0 ? '+' : ''}${drm}`),
        }),
      ])
      expect(result.drmTotal).toBe(drm)
      expect(result.finalTh).toBe(10 - drm)
    }
  })

  it('bypass-tca-equal follows the Case A first-hexspine gun-type values and terrain doubling', () => {
    const t = calc({ profile: { gunType: 't' }, conditions: { bypassTcaEqual: true } })
    expect(t.drmRows).toEqual([
      expect.objectContaining({
        id: 'bypass-tca-equal',
        source: 'C5',
        caseId: null,
        amount: 1,
        origin: 'manual',
        ruleRefs: ['D.2.3.2.1', 'C.5.1'],
      }),
    ])
    expect(t.drmTotal).toBe(1)
    expect(t.finalTh).toBe(9)
    expect(t.probability).toBeCloseTo(30 / 36)

    const st = calc({ profile: { gunType: 'st' }, conditions: { bypassTcaEqual: true } })
    expect(st.drmRows[0]?.amount).toBe(2)
    expect(st.finalTh).toBe(8)
    expect(st.probability).toBeCloseTo(26 / 36)

    const nt = calc({ profile: { gunType: 'nt' }, conditions: { bypassTcaEqual: true } })
    expect(nt.drmRows[0]?.amount).toBe(3)
    expect(nt.finalTh).toBe(7)
    expect(nt.probability).toBeCloseTo(21 / 36)

    const terrain = calc({
      profile: { gunType: 'st' },
      conditions: { bypassTcaEqual: true, inFirerTerrain: true },
    })
    expect(terrain.drmRows[0]?.amount).toBe(4)
    expect(terrain.drmRows[0]?.detail).toContain('Doubled')
    expect(terrain.drmTotal).toBe(4)
    expect(terrain.finalTh).toBe(6)
  })

  it('bypass-tca-equal is excluded when Case N applies and allowed when Case N is itself excluded', () => {
    const blocked = calc({ conditions: { acquired: '-1', bypassTcaEqual: true } })
    expect(blocked.available).toBe(true)
    expect(rowIds(blocked)).toEqual(['case-n-acquired'])
    expect(rowIds(blocked)).not.toContain('bypass-tca-equal')
    expect(blocked.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'bypass-tca-equal',
          caseId: null,
          reason: expect.stringContaining('Case N'),
        }),
      ]),
    )
    expect(blocked.warnings.join(' ')).toContain('Case N')

    const proactive = calc({ conditions: { acquired: '-1' } })
    expect(proactive.disabledCases).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: 'bypass-tca-equal' })]),
    )

    // Bore-sighted excludes Case N (Case M applies), so bypass-tca-equal is allowed.
    const bore = calc({
      profile: { gunType: 'st' },
      conditions: { acquired: '-1', boreSighted: true, bypassTcaEqual: true },
    })
    expect(rowIds(bore)).toEqual(['bypass-tca-equal', 'case-m-bore-sighted'])
    expect(bore.drmRows[0]?.amount).toBe(2)
    expect(bore.drmTotal).toBe(0)
    expect(bore.disabledCases).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: 'case-n' })]),
    )
    expect(bore.disabledCases.some((disabled) => disabled.key === 'bypass-tca-equal')).toBe(false)

    // Non-mortar SW excludes Case N to all weapons with MG/LATW kind.
    const sw = calc({
      profile: { weaponKind: 'mg' },
      conditions: { acquired: '-1', bypassTcaEqual: true },
    })
    expect(rowIds(sw)).toEqual(['bypass-tca-equal'])
    expect(sw.disabledCases).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: 'case-n' })]),
    )

    // Sub-20mm Guns exclude Case N.
    const small = calc({
      profile: { caliberMm: 15, gunType: 't' },
      conditions: { acquired: '-2', bypassTcaEqual: true },
    })
    expect(rowIds(small)).toEqual(['bypass-tca-equal'])
    expect(small.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-n', reason: expect.stringContaining('20mm') }),
      ]),
    )
  })

  it('combines C5/C6 modifiers in printed order, totals, and probability', () => {
    const result = calc({
      conditions: {
        buttonedUp: true,
        overstacked: true,
        cx: true,
        leadership: -1,
        targetMoving: true,
        vsCavalry: true,
        vsWadingVehicle: true,
      },
    })
    expect(result.drmRows.map((row) => [row.id, row.amount])).toEqual([
      ['case-i-buttoned-up', 1],
      ['overstacked', 1],
      ['cx', 1],
      ['leadership', -1],
      ['case-j-moving', 2],
      ['vs-cavalry', -2],
      ['vs-wading-vehicle', 2],
    ])
    expect(result.drmTotal).toBe(4)
    expect(result.finalTh).toBe(6)
    expect(result.probability).toBeCloseTo(15 / 36)

    const withHindrance = calc({ conditions: { hindrance: 1, vsCavalry: true } })
    expect(rowIds(withHindrance)).toEqual(['case-r-hindrance', 'vs-cavalry'])
  })

  it('reads new modifier values from structured data and fails unavailable when missing or mistyped', () => {
    const data = mutableData()
    const spotted = entryOf(data, 'spotted-fire')
    if (spotted.kind !== 'fixed') throw new Error('expected fixed entry')
    spotted.amount = 5
    const spottedResult = calc({ conditions: { spottedFire: true } }, data)
    expect(spottedResult.drmTotal).toBe(5)
    expect(spottedResult.finalTh).toBe(5)

    const bypass = entryOf(data, 'bypass-tca-equal')
    if (bypass.kind !== 'caseAFirstHexspine') throw new Error('expected case A entry')
    bypass.gunTypeValues = { t: 4, st: 5, nt: 6 }
    bypass.terrainMultiplier = 3
    expect(
      calc(
        { profile: { gunType: 't' }, conditions: { bypassTcaEqual: true } },
        data,
      ).drmTotal,
    ).toBe(4)
    expect(
      calc(
        {
          profile: { gunType: 't' },
          conditions: { bypassTcaEqual: true, inFirerTerrain: true },
        },
        data,
      ).drmTotal,
    ).toBe(12)

    const missing = mutableData()
    missing.entries = missing.entries.filter((entry) => entry.id !== 'encircled')
    const missingResult = calc({ conditions: { encircled: true } }, missing)
    expect(missingResult.available).toBe(false)
    expect(missingResult.status).toBe('unavailable')
    expect(missingResult.probability).toBeNull()
    expect(missingResult.warnings.join(' ')).toContain('encircled')

    const wrongKind = mutableData()
    const cxEntry = entryOf(wrongKind, 'cx')
    Object.assign(cxEntry, {
      kind: 'twoTier',
      values: { first: 1, second: 2 },
      alternateDetail: null,
    })
    const wrongKindResult = calc({ conditions: { cx: true } }, wrongKind)
    expect(wrongKindResult.available).toBe(false)
    expect(wrongKindResult.warnings.join(' ')).toContain('fixed')
  })

  it('ignores display prose for the new modifiers and uses structured values only', () => {
    const overrides: CalcOverrides = {
      profile: { gunType: 'st' },
      conditions: {
        overstacked: true,
        encircled: true,
        cx: true,
        spottedFire: true,
        bypassTcaChange: true,
        bypassTcaEqual: true,
        stun: true,
        firerInOceanHeavySurf: true,
        leadership: -1,
        vsOverstackedPersonnel: true,
        vsMotorcyclist: true,
        vsCavalry: true,
        aerialUpperCliffCave: true,
        vsWadingVehicle: true,
        targetInOceanHeavySurf: true,
      },
    }
    const baseline = calc(overrides)
    const data = mutableData()
    for (const entry of data.entries) {
      entry.label = '9999'
      entry.valueText = '9999'
    }
    const mutated = calc(overrides, data)
    expect(mutated.available).toBe(true)
    expect(mutated.drmRows.map((row) => [row.id, row.amount])).toEqual(
      baseline.drmRows.map((row) => [row.id, row.amount]),
    )
    expect(mutated.drmTotal).toBe(baseline.drmTotal)
    expect(mutated.finalTh).toBe(baseline.finalTh)
    expect(mutated.probability).toBe(baseline.probability)
  })
})

describe('tank To Hit engine — Area target rules', () => {
  it('forces red Basic TH#, applies Area C4 rows, and suppresses restricted cases', () => {
    const result = calc({
      targetType: 'area',
      profile: { thColor: 'black', ammo: 'SMOKE', barrel: 'short' },
      range: 5,
      conditions: {
        firingStatus: 'normal',
        boundingMpSpent: 'lte2',
        caChanged: true,
        caHexspines: 1,
        concealed: true,
        tem: 2,
      },
    })

    expect(result.available).toBe(true)
    expect(result.thColor).toBe('red')
    expect(result.thColorSource).toBe('area')
    expect(result.warnings.join(' ')).toContain('red Basic TH#')
    expect(result.basicTh).toBe(7)
    expect(result.c4Rows.map((row) => row.id)).toEqual(['smoke'])
    expect(result.c4Total).toBe(2)
    expect(result.modifiedTh).toBe(9)
    expect(result.drmRows.map((row) => row.id)).toEqual(['case-k-concealed'])
    expect(result.drmTotal).toBe(2)
    expect(result.finalTh).toBe(7)

    expect(result.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-a' }),
        expect.objectContaining({ key: 'case-c' }),
        expect.objectContaining({ key: 'case-c1' }),
        expect.objectContaining({ key: 'case-c2' }),
        expect.objectContaining({ key: 'case-c4' }),
        expect.objectContaining({ key: 'case-e' }),
        expect.objectContaining({ key: 'case-g' }),
        expect.objectContaining({ key: 'case-l' }),
        expect.objectContaining({ key: 'case-q' }),
      ]),
    )
  })

  it('rejects Area with Bounding First Fire or Motion Fire as an unavailable result', () => {
    for (const firingStatus of ['bounding-fire', 'motion-fire'] as const) {
      const result = calc({
        targetType: 'area',
        profile: { thColor: 'red' },
        range: 5,
        conditions: { firingStatus, boundingMpSpent: 'gt3' },
      })
      expect(result.available).toBe(false)
      expect(result.status).toBe('unavailable')
      expect(result.probability).toBeNull()
      expect(result.warnings.join(' ')).toContain(
        'Area Target Type cannot be used with Bounding First Fire or Motion Fire.',
      )
      expect(result.disabledCases).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ key: 'case-c', reason: 'Not with Area Target Type' }),
          expect.objectContaining({ key: 'case-c4', reason: 'Not with Area Target Type' }),
        ]),
      )
    }
  })

  it('does not apply Case E, G, or Q to Area, and rejects zero-range Area fire as unavailable', () => {
    const result = calc({
      targetType: 'area',
      profile: { thColor: 'red' },
      range: 0,
      conditions: { tem: 2 },
    })
    expect(result.available).toBe(false)
    expect(result.status).toBe('unavailable')
    expect(result.probability).toBeNull()
    expect(result.warnings.join(' ')).toContain("Area Target Type cannot be used within the firer's own hex")
    expect(result.drmRows.some((row) => row.id === 'case-e-within-hex')).toBe(false)
    expect(result.drmRows.some((row) => row.id === 'case-g-deliberate-immobilization')).toBe(false)
    expect(result.drmRows.some((row) => row.id === 'case-q-tem')).toBe(false)
    expect(result.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-e' }),
        expect.objectContaining({ key: 'case-g' }),
        expect.objectContaining({ key: 'case-q' }),
      ]),
    )

    const rangeZero = calc({
      targetType: 'area',
      profile: { thColor: 'red' },
      range: 0,
    })
    expect(rangeZero.available).toBe(false)
    expect(rangeZero.warnings.join(' ')).toContain("Area Target Type cannot be used within the firer's own hex")

    expect(
      calc({
        targetType: 'area',
        profile: { thColor: 'black' },
        range: 7,
      }).thColor,
    ).toBe('red')
  })
})

describe('tank To Hit engine — TH colour and unit profile helpers', () => {
  it('bridges unit TH colour derivation and manual colour choice', () => {
    const manual = resolveToHitThColor(null, { manualColor: null })
    expect(manual).toEqual({ thColor: undefined, requiresColorChoice: true, derivation: null })

    const chosen = resolveToHitThColor(null, { manualColor: 'red' })
    expect(chosen.thColor).toBe('red')
    expect(chosen.requiresColorChoice).toBe(false)

    const unit = parseAslUnit(
      ordnanceDatum(
        'o-italian',
        makeOrdnanceContent({
          id: 'o-italian',
          nation: 'italian',
          name: 'Cannone da 47/32',
          type: 'AT',
          weapon: makeWeapon({
            display: '47',
            caliber_mm: 47,
            barrel: null,
            mount: 'non_turreted',
            gun_type: 'nt'
          }),
          dates: dateRange(1935, 1943),
          features: makeFeatures(),
          rof: null,
          breakdown: { b: null, x: null, r: null },
        }),
        'Cannone da 47/32',
      ),
    )
    if (!unit) throw new Error('expected unit')
    expect(resolveToHitThColor(unit, { targetType: 'vehicle' })).toMatchObject({
      thColor: 'red',
      requiresColorChoice: false,
    })
    expect(resolveToHitThColor(unit, { captured: true }).thColor).toBe('red')
  })

  it('requires an explicit colour for manual profiles instead of defaulting', () => {
    const result = calc({ profile: { thColor: null } })
    expect(result.available).toBe(false)
    expect(result.status).toBe('requires-color')
    expect(result.requiresColorChoice).toBe(true)
    expect(result.thColor).toBeNull()
    expect(result.basicTh).toBeNull()
    expect(result.probability).toBeNull()
    expect(result.warnings.join(' ').toLowerCase()).toContain('colour')

    const omitted = calc({ profile: { thColor: undefined } })
    expect(omitted.status).toBe('requires-color')
  })

  it('uses a real parsed vehicle profile through buildAttackerProfileFromUnit', () => {
    const unit = parseAslUnit(
      vehicleDatum(
        'v-panther',
        makeVehicleContent({
          id: 'v-panther',
          nation: 'german',
          name: 'Panther',
          type: 'MT',
          dates: dateRange(1943, 1945),
          target_size: makeTargetSize(1),
          armor: makeArmor(
            { frontHull: 8, frontTurret: 11, sideHull: 4, sideTurret: 6, rearHull: 4, rearTurret: 6 },
            { rawAf: '8/4', rawTa: '+FSR' },
          ),
          weapon: makeWeapon({
            display: '75L',
            caliber_mm: 75,
            barrel: 'long',
            gun_type: 't'
          }),
          ammo: [makeAmmoEntry('APCR', { })],
          rof: '1',
          note: null,
          note_refs: [],
          exceptions: [],
        }),
        'Panther',
      ),
    )
    if (!unit) throw new Error('expected unit')
    const built = buildAttackerProfileFromUnit(unit, { targetType: 'vehicle' })

    expect(built.profile).toMatchObject({
      caliberMm: 75,
      barrel: 'long',
      gunType: 't',
      stabilized: false,
      weaponKind: 'gun',
      ammo: 'AP',
      thColor: 'black',
    })
    expect(built.thColorResolution.thColor).toBe('black')
    expect(built.thColorResolution.requiresColorChoice).toBe(false)
    expect(built.thColorResolution.derivation?.verifyNote).toContain('A.25')

    const result = calculateTankToHit({
      profile: built.profile,
      targetType: 'vehicle',
      targetSize: 1,
      range: 13,
      conditions: conditions(),
      thColorDerivation: built.thColorResolution.derivation,
    })
    expect(result.basicTh).toBe(8)
    expect(result.c4Total).toBe(1)
    expect(result.modifiedTh).toBe(9)
    expect(result.drmRows.map((row) => [row.id, row.amount])).toEqual([
      ['case-p-target-size', 1],
    ])
    expect(result.drmTotal).toBe(1)
    expect(result.finalTh).toBe(8)
    expect(result.probability).toBeCloseTo(26 / 36)
  })

  it('uses a real parsed ordnance profile, including mortar detection and HE ammo selection', () => {
    const unit = parseAslUnit(
      ordnanceDatum(
        'o-mtr',
        makeOrdnanceContent({
          id: 'o-mtr',
          nation: 'german',
          name: '5cm leGrW 36',
          type: 'MTR',
          weapon: makeWeapon({
            display: '50*',
            caliber_mm: 50,
            barrel: 'short',
            no_ap: true,
            mount: 'non_turreted',
            gun_type: 'nt'
          }),
          rof: '3',
          range: '2-13',
          dates: dateRange(1936, 1945),
          features: makeFeatures({ portage_cost: 5 }),
          breakdown: { b: null, x: null, r: null },
        }),
        '5cm leGrW 36',
      ),
    )
    if (!unit) throw new Error('expected unit')
    const built = buildAttackerProfileFromUnit(unit, { targetType: 'area' })

    expect(built.profile).toMatchObject({
      caliberMm: 50,
      barrel: 'short',
      gunType: 'nt',
      weaponKind: 'gun',
      ammo: 'HE',
      thColor: 'red',
      isMortar: true,
      isIndirectFire: true,
      usesIfe: false,
    })
    expect(built.profile.ammoAvailability?.AP).toBe(false)
    expect(built.profile.ammoAvailability?.HE).toBe(true)

    const areaResult = calculateTankToHit({
      profile: built.profile,
      targetType: 'area',
      targetSize: 0,
      range: 13,
      conditions: conditions(),
      thColorDerivation: built.thColorResolution.derivation,
    })
    expect(areaResult.thColor).toBe('red')
    expect(areaResult.basicTh).toBe(8)
    expect(areaResult.c4Rows.map((row) => row.id)).toEqual(['barrel-short', 'caliber-57mm'])
    expect(areaResult.c4Total).toBe(-2)
    expect(areaResult.modifiedTh).toBe(6)

    const acquired = calculateTankToHit({
      profile: built.profile,
      targetType: 'vehicle',
      targetSize: 0,
      range: 5,
      conditions: conditions({ acquired: '-1' }),
      thColorDerivation: built.thColorResolution.derivation,
    })
    expect(acquired.drmRows.map((row) => row.id)).toEqual(['case-n-acquired'])
    expect(acquired.drmTotal).toBe(-1)
  })

  it('derives IFE and indirect-fire metadata from real vehicle and ordnance data', () => {
    const ifeVehicle = parseAslUnit(
      vehicleDatum(
        'v-ife',
        makeVehicleContent({
          id: 'v-ife',
          nation: 'german',
          name: 'PzKpfw IIA',
          type: 'LT',
          dates: dateRange(1939, 1942),
          target_size: makeTargetSize(-1),
          armor: makeArmor({
            frontHull: 1,
            frontTurret: 1,
            sideHull: 1,
            sideTurret: 1,
            rearHull: 1,
            rearTurret: 1,
          }),
          weapon: makeWeapon({
            display: '20L',
            caliber_mm: 20,
            barrel: 'long',
            gun_type: 't'
          }),
          ife: 4,
          features: makeFeatures(),
          rof: '1',
        }),
        'PzKpfw IIA',
      ),
    )
    if (!ifeVehicle) throw new Error('expected vehicle')
    const vehicleProfile = buildAttackerProfileFromUnit(ifeVehicle)
    expect(vehicleProfile.profile.usesIfe).toBe(true)
    expect(vehicleProfile.profile.isIfe).toBe(true)
    expect(vehicleProfile.profile.isIndirectFire).toBe(false)

    const ifeEngine = calculateTankToHit({
      profile: vehicleProfile.profile,
      targetType: 'vehicle',
      targetSize: 0,
      range: 4,
      conditions: conditions({ deliberateImmobilization: true }),
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(ifeEngine.available).toBe(false)
    expect(ifeEngine.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-g', reason: 'Not with IFE.' }),
      ]),
    )

    const ifeOrdnance = parseAslUnit(
      ordnanceDatum(
        'o-ife',
        makeOrdnanceContent({
          id: 'o-ife',
          nation: 'italian',
          name: 'Machinecannon 20mm M-35',
          type: 'AT',
          weapon: makeWeapon({
            display: '20L',
            caliber_mm: 20,
            barrel: 'long',
            mount: 'non_turreted',
            gun_type: 'nt'
          }),
          rof: '2',
          range: '50',
          dates: dateRange(1935, 1943),
          features: makeFeatures({
            qsu: true,
          }),
          ife: 10,
          breakdown: { b: null, x: null, r: null },
        }),
        'Machinecannon 20mm M-35',
      ),
    )
    if (!ifeOrdnance) throw new Error('expected ordnance')
    expect(buildAttackerProfileFromUnit(ifeOrdnance).profile.usesIfe).toBe(true)

    const mortar = parseAslUnit(
      ordnanceDatum(
        'o-mortar-check',
        makeOrdnanceContent({
          id: 'o-mortar-check',
          nation: 'german',
          name: '8cm GrW 34',
          type: 'MTR',
          weapon: makeWeapon({
            display: '81*',
            caliber_mm: 81,
            barrel: 'short',
            mount: 'non_turreted',
            gun_type: 'nt'
          }),
          rof: '3',
          range: '2-60',
          features: makeFeatures({ qsu: true }),
          ammo: [
            makeAmmoEntry('SMOKE', {  }),
            makeAmmoEntry('IR', {  }),
          ],
        }),
        '8cm GrW 34',
      ),
    )
    if (!mortar) throw new Error('expected mortar')
    const mortarProfile = buildAttackerProfileFromUnit(mortar)
    expect(mortarProfile.profile.isMortar).toBe(true)
    expect(mortarProfile.profile.isIndirectFire).toBe(true)
    expect(mortarProfile.profile.usesIfe).toBe(false)

    const mortarEngine = calculateTankToHit({
      profile: mortarProfile.profile,
      targetType: 'vehicle',
      targetSize: 0,
      range: 4,
      conditions: conditions({ deliberateImmobilization: true }),
      validation: { basicTk: 12, targetLowestHullAf: 6 },
    })
    expect(mortarEngine.available).toBe(false)
    expect(mortarEngine.disabledCases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'case-g', reason: 'Not with Indirect Fire.' }),
      ]),
    )
  })

  it('prefills stabilized and TH colour from unit capabilities/overrides', () => {
    const gyro = parseAslUnit(
      vehicleDatum(
        'v-gyro',
        makeVehicleContent({
          id: 'v-gyro',
          nation: 'us',
          name: 'M4 Sherman',
          dates: dateRange(1944, 1945),
          features: makeFeatures({ gyrostabilizer: true }),
        }),
        'M4 Sherman',
      ),
    )
    if (!gyro) throw new Error('expected gyro unit')
    const gyroProfile = buildAttackerProfileFromUnit(gyro)
    expect(gyroProfile.profile.stabilized).toBe(true)
    expect(buildAttackerProfileFromUnit(gyro, { thColor: null }).profile.stabilized).toBe(true)

    const plain = parseAslUnit(
      vehicleDatum(
        'v-no-gyro',
        makeVehicleContent({
          id: 'v-no-gyro',
          nation: 'us',
          name: 'M4 Sherman',
          dates: dateRange(1944, 1945),
          features: makeFeatures(),
        }),
        'M4 Sherman',
      ),
    )
    if (!plain) throw new Error('expected plain unit')
    expect(buildAttackerProfileFromUnit(plain).profile.stabilized).toBe(false)

    const overridden = parseAslUnit(
      vehicleDatum(
        'v-color-override',
        makeVehicleContent({
          id: 'v-color-override',
          nation: 'french',
          name: 'AM Dodge(a)',
          dates: dateRange(1941, 1942, 6),
          th_color: 'black',
        }),
        'AM Dodge(a)',
      ),
    )
    if (!overridden) throw new Error('expected override unit')
    const built = buildAttackerProfileFromUnit(overridden)
    expect(built.profile.thColor).toBe('black')
    expect(built.thColorResolution.derivation?.reasons.join(' ')).toContain('override')
    expect(buildAttackerProfileFromUnit(overridden, { captured: true }).profile.thColor).toBe('red')
  })

  it('refuses an unmodeled applicable unit exception instead of returning a silent result', () => {
    const unit = parseAslUnit(
      vehicleDatum(
        'v-exception-range',
        makeVehicleContent({
          id: 'v-exception-range',
          name: 'Long-Range Tank',
          exceptions: [
            {
              subjects: ['range'],
              text: 'Special range rule applies to all attacks at this target.',
            },
          ],
        }),
        'Long-Range Tank',
      ),
    )
    if (!unit) throw new Error('expected unit')
    const built = buildAttackerProfileFromUnit(unit)
    expect(built.profile.exceptions).toEqual(unit.exceptions)

    const result = calculateTankToHit({
      profile: built.profile,
      targetType: 'vehicle',
      targetSize: 0,
      range: 5,
      conditions: conditions(),
      thColorDerivation: built.thColorDerivation,
    })
    expect(result.available).toBe(false)
    expect(result.status).toBe('unavailable')
    expect(result.finalTh).toBeNull()
    expect(result.probability).toBeNull()
    expect(result.warnings.join(' ')).toContain('Special range rule applies to all attacks at this target.')
    expect(result.unmodeledExceptions).toHaveLength(1)
    expect(result.unmodeledExceptions[0]).toMatchObject({
      subjects: ['range'],
      disposition: 'unmodeled',
    })
    expect(result.exceptionFindings[0]).toMatchObject({
      disposition: 'unmodeled',
      relevantSubjects: ['range'],
    })

    // The same exception can also be supplied at the input level.
    const fromInput = calculateTankToHit({
      profile: { ...built.profile, exceptions: [] },
      exceptions: unit.exceptions,
      targetType: 'vehicle',
      targetSize: 0,
      range: 5,
      conditions: conditions(),
    })
    expect(fromInput.available).toBe(false)
    expect(fromInput.warnings.join(' ')).toContain('Special range rule')
  })

  it('ignores unrelated exceptions and does not block modeled exceptions', () => {
    const unrelated = parseAslUnit(
      vehicleDatum(
        'v-unrelated-exception',
        makeVehicleContent({
          id: 'v-unrelated-exception',
          name: 'Unrelated Notes Tank',
          exceptions: [
            { subjects: ['rf'], text: 'RF is 1.4 in 1941.' },
            { subjects: ['dates'], text: 'Dates are 7/43-5/45.' },
            { subjects: ['to_kill'], text: 'Make two TK DR.' },
            { subjects: ['size'], text: 'Target size note.' },
            { subjects: ['armor'], text: 'Turret treated as unarmored.' },
            { subjects: ['secondary_weapon'], text: 'BMG fires in VCA.' },
            { subjects: ['other'], text: 'Radio fitted after 11/41.' },
          ],
        }),
        'Unrelated Notes Tank',
      ),
    )
    if (!unrelated) throw new Error('expected unrelated unit')
    const unrelatedResult = calculateTankToHit({
      profile: buildAttackerProfileFromUnit(unrelated).profile,
      targetType: 'vehicle',
      targetSize: 0,
      range: 5,
      conditions: conditions(),
    })
    expect(unrelatedResult.available).toBe(true)
    expect(unrelatedResult.warnings).toEqual([])
    expect(
      unrelatedResult.exceptionFindings.every(
        (finding) => finding.disposition === 'not-applicable',
      ),
    ).toBe(true)

    const modeled = parseAslUnit(
      vehicleDatum(
        'v-modeled-exception',
        makeVehicleContent({
          id: 'v-modeled-exception',
          nation: 'british',
          name: 'Marmon-Herringtons',
          th_color: 'red',
          features: makeFeatures({ gyrostabilizer: true }),
          exceptions: [
            {
              subjects: ['general'],
              text: 'Always use red To Hit numbers despite Italian-built MA.',
            },
            {
              subjects: ['features'],
              text: 'May have a functioning gyrostabilizer.',
            },
          ],
        }),
        'Marmon-Herringtons',
      ),
    )
    if (!modeled) throw new Error('expected modeled unit')
    const modeledResult = calculateTankToHit({
      profile: buildAttackerProfileFromUnit(modeled).profile,
      targetType: 'vehicle',
      targetSize: 0,
      range: 5,
      conditions: conditions(),
    })
    expect(modeledResult.available).toBe(true)
    expect(modeledResult.thColor).toBe('red')
    expect(modeledResult.exceptionFindings.map((finding) => finding.disposition)).toEqual([
      'modeled',
      'modeled',
    ])
  })

  it('applies movement-gated exceptions only for movement/firing-status calculations', () => {
    const unit = parseAslUnit(
      vehicleDatum(
        'v-movement-exception',
        makeVehicleContent({
          id: 'v-movement-exception',
          name: 'No Bounding Fire Tank',
          exceptions: [
            {
              subjects: ['movement'],
              text: 'May not use Bounding (First) Fire.',
            },
          ],
        }),
        'No Bounding Fire Tank',
      ),
    )
    if (!unit) throw new Error('expected unit')
    const profileBuilt = buildAttackerProfileFromUnit(unit).profile
    const normal = calculateTankToHit({
      profile: profileBuilt,
      targetType: 'vehicle',
      targetSize: 0,
      range: 5,
      conditions: conditions(),
    })
    expect(normal.available).toBe(true)
    expect(normal.exceptionFindings[0]?.disposition).toBe('not-applicable')

    const bounding = calculateTankToHit({
      profile: profileBuilt,
      targetType: 'vehicle',
      targetSize: 0,
      range: 5,
      conditions: conditions({ firingStatus: 'bounding-fire' }),
    })
    expect(bounding.available).toBe(false)
    expect(bounding.warnings.join(' ')).toContain('May not use Bounding')
  })

  it('propagates unit profile metadata into warnings and preserves manual overrides', () => {
    const unit = parseAslUnit(
      vehicleDatum(
        'v-rst',
        makeVehicleContent({
          id: 'v-rst',
          nation: 'german',
          name: 'RST Tank',
          type: 'MT',
          dates: dateRange(1943, 1945),
          target_size: makeTargetSize(1),
          armor: makeArmor({
            frontHull: 6,
            frontTurret: 6,
            sideHull: 3,
            sideTurret: 3,
            rearHull: 3,
            rearTurret: 3,
          }),
          weapon: makeWeapon({
            display: '75',
            caliber_mm: 75,
            barrel: null,
            gun_type: 'rst',
            requires_bu: true
          }),
          rof: '1',
        }),
        'RST Tank',
      ),
    ) as AslUnit | null
    if (!unit) throw new Error('expected unit')

    const built = buildAttackerProfileFromUnit(unit, { thColor: 'red' })
    expect(built.profile.thColor).toBe('red')
    expect(built.profile.requiresButtonedUp).toBe(true)
    expect(built.thColorResolution.thColor).toBe('red')

    const result = calculateTankToHit({
      profile: { ...built.profile, ammo: 'APCR' },
      targetType: 'vehicle',
      targetSize: 0,
      range: 5,
      conditions: conditions(),
    })
    expect(result.available).toBe(true)
    expect(result.thColor).toBe('red')
    expect(result.warnings.join(' ')).toContain('Buttoned Up')
    expect(result.warnings.join(' ')).toContain('APCR')
  })
})

describe('tank To Hit engine — static structured data contract', () => {
  it('carries complete rule citation metadata and no fallback ref map or prose parsers', () => {
    expect(TO_HIT_RULE_META).toMatchObject({
      basicThRuleRef: 'C.3.3',
      areaTargetTypeRuleRef: 'C.3.3',
      capturedRuleRef: 'C.5.8',
      buttonedUpRuleRef: 'C.5.9',
      deliberateImmobilizationNoteRuleRef: 'C.5.7.2',
      caseGMaxRange: 6,
      caseNMinCaliberMm: 20,
      pointBlankOneHexRange: 1,
      pointBlankTwoHexRange: 2,
    })
    for (const row of TO_HIT_TABLE.c3.rows) {
      expect(row.ruleRefs.length).toBeGreaterThan(0)
    }
    for (const row of TO_HIT_TABLE.c4.rows) {
      expect(row.ruleRefs.length).toBeGreaterThan(0)
    }
    const supportedEntryIds = [
      'case-a-first-hexspine',
      'case-a-additional-hexspine',
      'case-b-afph',
      'case-c-bounding-firer',
      'case-c1-restricted-aim',
      'case-c2-limited-aim',
      'case-c4-motion-firer',
      'case-d-pinned',
      'case-e-within-hex',
      'case-f-intensive-fire',
      'case-g-deliberate-immobilization',
      'case-h-captured',
      'case-i-buttoned-up',
      'overstacked',
      'encircled',
      'cx',
      'spotted-fire',
      'bypass-tca-change',
      'bypass-tca-equal',
      'stun',
      'firer-in-ocean-heavy-surf',
      'leadership',
      'case-j-moving',
      'case-j1-restricted-aim',
      'case-j2-limited-aim',
      'case-j3-ffnam',
      'case-j4-ffmo',
      'case-k-concealed',
      'case-l-point-blank',
      'case-m-bore-sighted',
      'case-n-acquired',
      'case-o-hazardous-movement',
      'case-p-target-size',
      'case-q-tem',
      'case-r-hindrance',
      'vs-overstacked-personnel',
      'vs-motorcyclist',
      'vs-cavalry',
      'aerial-upper-cliff-cave',
      'vs-wading-vehicle',
      'target-in-ocean-heavy-surf',
    ]
    for (const id of supportedEntryIds) {
      const found = TO_HIT_TABLE.entries.find((entry) => entry.id === id)
      expect(found).toBeDefined()
      expect(found?.ruleRefs.length).toBeGreaterThan(0)
    }

    const engineSource = readFileSync(resolve(process.cwd(), 'src/lib/asl/tankToHit.ts'), 'utf8')
    expect(engineSource).not.toContain('FALLBACK_RULE_REFS')
    expect(engineSource).not.toMatch(
      /parseSignedNumbers|parseRuleCitations|parseRangeLabel|parseRangeColumnId|parseTwoTierValues|parseCaseAWeaponValues|parseCaseCValues|parseCaseSubcaseTotal|parseCaseLValues|parseSizeBounds/,
    )
  })

  it('emits structured rule citations even when all display labels/value text are mutated', () => {
    const data = mutableData()
    for (const row of data.c3.rows) row.label = '999 bogus label'
    for (const row of data.c4.rows) row.label = '999 bogus label'
    for (const entry of data.entries) {
      entry.label = '999 bogus label ({{L:X.9}})'
      entry.valueText = '99 + 99 bogus'
    }

    const barrel = calc({ profile: { barrel: 'short' }, range: 13 }, data)
    expect(barrel.c4Rows).toEqual([
      expect.objectContaining({
        id: 'barrel-short',
        amount: -1,
        ruleRefs: ['C.4.1.1'],
        label: '999 bogus label',
      }),
    ])
    const buttoned = calc({ conditions: { buttonedUp: true } }, data)
    expect(buttoned.drmRows).toEqual([
      expect.objectContaining({
        id: 'case-i-buttoned-up',
        amount: 1,
        ruleRefs: ['C.5.9'],
        label: '999 bogus label ({{L:X.9}})',
      }),
    ])
    const captured = calc({ conditions: { captured: true } }, data)
    expect(captured.drmRows).toEqual([
      expect.objectContaining({
        id: 'case-h-captured',
        amount: 2,
        ruleRefs: ['C.5.8'],
      }),
    ])
  })

  it('ignores display prose mutations for every calculation value', () => {
    const overrides: CalcOverrides = {
      profile: { gunType: 'st' },
      conditions: {
        caChanged: true,
        caHexspines: 2,
        intensiveFire: true,
        buttonedUp: true,
        concealed: true,
        acquired: '-1',
        tem: 2,
        hindrance: 1,
      },
      targetSize: 1,
    }
    const baseline = calc(overrides)
    const data = mutableData()
    for (const row of data.c3.rows) row.label = '9999'
    for (const row of data.c4.rows) row.label = '9999'
    for (const entry of data.entries) {
      entry.label = '9999'
      entry.valueText = '9999'
    }

    const mutated = calc(overrides, data)

    expect(mutated.available).toBe(true)
    expect(mutated.basicTh).toBe(baseline.basicTh)
    expect(mutated.c4Rows.map((row) => [row.id, row.amount])).toEqual(
      baseline.c4Rows.map((row) => [row.id, row.amount]),
    )
    expect(mutated.drmRows.map((row) => [row.id, row.amount])).toEqual(
      baseline.drmRows.map((row) => [row.id, row.amount]),
    )
    expect(mutated.modifiedTh).toBe(baseline.modifiedTh)
    expect(mutated.drmTotal).toBe(baseline.drmTotal)
    expect(mutated.finalTh).toBe(baseline.finalTh)
    expect(mutated.probability).toBe(baseline.probability)
    expect(mutated.rangeBand).toEqual(baseline.rangeBand)
  })
})

describe('tank To Hit engine — unavailable and invalid states', () => {
  it('returns clear unavailable results when structured range, row, or entry data is missing', () => {
    const noBands = mutableData()
    noBands.c3.rangeBands = []
    const noBand = calc({ range: 5 }, noBands)
    expect(noBand.available).toBe(false)
    expect(noBand.status).toBe('unavailable')
    expect(noBand.probability).toBeNull()
    expect(noBand.warnings.join(' ')).toContain('No range band')

    const noC4Bands = mutableData()
    noC4Bands.c4.rangeBands = []
    const noC4 = calc({ range: 5 }, noC4Bands)
    expect(noC4.available).toBe(false)
    expect(noC4.warnings.join(' ')).toContain('No C4 range column')

    const noC3Row = mutableData()
    noC3Row.c3.rows = noC3Row.c3.rows.filter((row) => row.id !== 'vehicle')
    const missingC3 = calc({}, noC3Row)
    expect(missingC3.available).toBe(false)
    expect(missingC3.warnings.join(' ')).toContain('missing C3 row "vehicle"')

    const noC4Row = mutableData()
    noC4Row.c4.rows = noC4Row.c4.rows.filter((row) => row.id !== 'barrel-short')
    const missingRow = calc({ profile: { barrel: 'short' }, range: 13 }, noC4Row)
    expect(missingRow.available).toBe(false)
    expect(missingRow.warnings.join(' ')).toContain('missing C4 row "barrel-short"')

    const missingCell = mutableData()
    const smokeRow = missingCell.c4.rows.find((row) => row.id === 'smoke')
    if (!smokeRow) throw new Error('missing smoke row')
    smokeRow.values = []
    const noCell = calc({ profile: { ammo: 'SMOKE' }, range: 5 }, missingCell)
    expect(noCell.available).toBe(false)
    expect(noCell.warnings.join(' ')).toContain('has no cell')

    const noEntry = mutableData()
    noEntry.entries = noEntry.entries.filter((entry) => entry.id !== 'case-f-intensive-fire')
    const missingEntry = calc({ conditions: { intensiveFire: true } }, noEntry)
    expect(missingEntry.available).toBe(false)
    expect(missingEntry.warnings.join(' ')).toContain('case-f-intensive-fire')

    const noP = mutableData()
    noP.entries = noP.entries.filter((entry) => entry.id !== 'case-p-target-size')
    const missingP = calc({ targetSize: 1 }, noP)
    expect(missingP.available).toBe(false)
    expect(missingP.warnings.join(' ')).toContain('case-p-target-size')
  })

  it('returns unavailable for missing range coverage and invalid numeric inputs', () => {
    const data = mutableData()
    const firstBand = data.c3.rangeBands[0]
    if (!firstBand) throw new Error('missing first range band')
    firstBand.max = 5
    const gap = calc({ range: 6 }, data)
    expect(gap.available).toBe(false)
    expect(gap.warnings.join(' ')).toContain('6')

    const negativeRange = calc({ range: -1 })
    expect(negativeRange.available).toBe(false)
    expect(negativeRange.warnings.join(' ')).toContain('Range')

    const fractionalRange = calc({ range: 1.5 })
    expect(fractionalRange.available).toBe(false)

    const badCaliber = calc({ profile: { caliberMm: 0 } })
    expect(badCaliber.available).toBe(false)
    expect(badCaliber.warnings.join(' ')).toContain('Caliber')

    const fractionalSize = calc({ targetSize: 1.5 })
    expect(fractionalSize.available).toBe(false)
  })

  it('uses structured range bounds and labels rather than a hardcoded range map', () => {
    const data = mutableData()
    const c3Band = data.c3.rangeBands[0]
    const c4Band = data.c4.rangeBands[0]
    if (!c3Band || !c4Band) throw new Error('missing first range band')
    c3Band.max = 10
    c3Band.label = '0-10'
    c4Band.max = 10
    c4Band.label = '0-10'
    const widened = calc({ range: 8 }, data)
    expect(widened.available).toBe(true)
    expect(widened.basicTh).toBe(10)
    expect(widened.rangeBand?.label).toBe('0-10')
  })

  it('returns unavailable rather than a misleading number when C4 special dice data is missing', () => {
    const data = mutableData()
    const c4Entry = entryOf(data, 'case-c4-motion-firer')
    if (c4Entry.kind !== 'caseC4MotionFire') throw new Error('expected case C4 entry')
    Object.assign(c4Entry, { unstabilized: undefined })
    const result = calc(
      { conditions: { firingStatus: 'motion-fire', boundingMpSpent: 'gt3' } },
      data,
    )
    expect(result.available).toBe(false)
    expect(result.status).toBe('unavailable')
    expect(result.probability).toBeNull()
    expect(result.warnings.join(' ')).toContain('special dice mode')
  })

  it('warns for unavailable ammunition but keeps inputs and result', () => {
    const result = calc({
      profile: {
        ammo: 'APCR',
        ammoAvailability: {
          AP: true,
          APCR: false,
          APDS: false,
          HEAT: false,
          HE: true,
          SMOKE: false,
        },
      },
      range: 5,
    })
    expect(result.available).toBe(true)
    expect(result.warnings.join(' ')).toContain('APCR')
  })
})
