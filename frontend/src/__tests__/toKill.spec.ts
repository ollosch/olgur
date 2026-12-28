import { describe, expect, it } from 'vitest'
import {
  buildToKillAttackerFromUnit,
  calculateKillProbability,
  calculateTankKillMatrix,
  calculateTankToKill,
  calculateTkOutcomeThresholds,
  lookupTankBasicTk,
  resolveApBasicTk,
  toParsedTankArmor,
  resolveApcrApdsBasicTk,
} from '@/lib/asl/toKill'
import type {
  TankKillMatrixResult,
  TankToKillAttacker,
} from '@/lib/asl/toKill'
import {
  buildAttackerProfileFromUnit,
  calculateTankToHit,
} from '@/lib/asl/tankToHit'
import type { TankToHitInput } from '@/lib/asl/tankToHit'
import { parseAslUnit } from '@/lib/asl/units'
import { parseVehicleTargetSize } from '@/lib/asl/tankUi'
import {
  makeAmmoEntry,
  makeArmor,
  makeFeatures,
  makeOrdnanceContent,
  makeTargetSize,
  makeVehicleContent,
  makeWeapon,
  toAslArmor,
} from './helpers/aslUnitFixtures'
import type {
  AslAttackConditions,
  AslUnit,
  NormalizedOrdnance,
  NormalizedVehicle,
} from '@/types/asl'
import type { GameDatum } from '@/types/domain'
import {
  AF_SEQUENCE,
  AP_BASIC_TK,
  AP_BASIC_TK_LISTINGS,
  AP_CASE_D_CHARTS,
  AP_CASE_D_RANGE_BANDS,
  APCR_APDS_BASIC_TK,
  APCR_CASE_D_CHARTS,
  APCR_CASE_D_RANGE_BANDS,
  HEAT_BASIC_TK,
  UNARMORED_AP_BRACKETS,
  UNARMORED_HEAT_FINAL_TK,
} from '@/lib/asl/toKillTables'

describe('toKillTables', () => {
  it('transcribes the AF sequence and AP Basic TK# boundaries', () => {
    expect(AF_SEQUENCE).toEqual([0, 1, 2, 3, 4, 6, 8, 11, 14, 18, 26])
    expect(AP_BASIC_TK['@MG']).toBe(4)
    expect(AP_BASIC_TK['ATR']).toBe(5)
    expect(AP_BASIC_TK['75L']).toBe(17)
    expect(AP_BASIC_TK['76L']).toBe(17)
    expect(AP_BASIC_TK['76LL']).toBe(23)
    expect(AP_BASIC_TK['88LL']).toBe(27)
    expect(AP_BASIC_TK['140L']).toBe(32)
    expect(AP_BASIC_TK['170L']).toBe(33)
    const values = [
      ...new Set(AP_BASIC_TK_LISTINGS.map((listing) => listing.basicTk)),
    ].sort((a, b) => a - b)
    expect(values).toEqual([
      4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 20, 21, 23, 25, 27, 28, 32,
      33,
    ])
  })

  it('transcribes the APCR/APDS and HEAT Basic TK# tables', () => {
    expect(APCR_APDS_BASIC_TK['37L']).toBe(10)
    expect(APCR_APDS_BASIC_TK['28LL']).toBe(12)
    expect(APCR_APDS_BASIC_TK['45L']).toBe(12)
    expect(APCR_APDS_BASIC_TK['45LL']).toBe(13)
    expect(APCR_APDS_BASIC_TK['47L']).toBe(13)
    expect(APCR_APDS_BASIC_TK['40LL']).toBe(14)
    expect(APCR_APDS_BASIC_TK['50']).toBe(14)
    expect(APCR_APDS_BASIC_TK['50L']).toBe(17)
    expect(APCR_APDS_BASIC_TK['57LL']).toBe(18)
    expect(APCR_APDS_BASIC_TK['D57L']).toBe(18)
    expect(APCR_APDS_BASIC_TK['85L']).toBe(19)
    expect(APCR_APDS_BASIC_TK['75L']).toBe(20)
    expect(APCR_APDS_BASIC_TK['76L']).toBe(20)
    expect(APCR_APDS_BASIC_TK['88L']).toBe(23)
    expect(APCR_APDS_BASIC_TK['D76LL']).toBe(25)
    expect(APCR_APDS_BASIC_TK['90L']).toBe(27)

    expect(HEAT_BASIC_TK['57']).toBe(11)
    expect(HEAT_BASIC_TK['65']).toBe(11)
    expect(HEAT_BASIC_TK['94']).toBe(11)
    expect(HEAT_BASIC_TK['70']).toBe(12)
    expect(HEAT_BASIC_TK['BAZ43']).toBe(13)
    expect(HEAT_BASIC_TK['75']).toBe(13)
    expect(HEAT_BASIC_TK['76']).toBe(13)
    expect(HEAT_BASIC_TK['100']).toBe(14)
    expect(HEAT_BASIC_TK['105']).toBe(15)
    expect(HEAT_BASIC_TK['PIAT']).toBe(15)
    expect(HEAT_BASIC_TK['95']).toBe(16)
    expect(HEAT_BASIC_TK['BAZ44+']).toBe(16)
    expect(HEAT_BASIC_TK['122']).toBe(17)
    expect(HEAT_BASIC_TK['150']).toBe(21)
    expect(HEAT_BASIC_TK['PFk']).toBe(22)
    expect(HEAT_BASIC_TK['PSK']).toBe(26)
    expect(HEAT_BASIC_TK['37']).toBe(26)
    expect(HEAT_BASIC_TK['47']).toBe(26)
    expect(HEAT_BASIC_TK['PF']).toBe(31)
  })

  it('transcribes Case D range charts and unarmored TK values', () => {
    expect(AP_CASE_D_RANGE_BANDS.map((band) => band.label)).toEqual([
      '0-1',
      '2',
      '3-6',
      '7-12',
      '13-18',
      '19-24',
      '25-30',
      '31-36',
      '37-42',
      '43-48',
      '49-54',
      '55-60',
      '61-66',
      '67-72',
      '73-78',
      '79+',
    ])
    expect(AP_CASE_D_CHARTS.le25[0]).toBe(2)
    expect(AP_CASE_D_CHARTS.le25[4]).toBe(0)
    expect(AP_CASE_D_CHARTS.le25[9]).toBe(-5)
    expect(AP_CASE_D_CHARTS.le25[10]).toBeNull()
    expect(AP_CASE_D_CHARTS['37-57'][0]).toBe(1)
    expect(AP_CASE_D_CHARTS['37-57'][11]).toBe(-5)
    expect(AP_CASE_D_CHARTS['37-57'][12]).toBeNull()
    expect(AP_CASE_D_CHARTS.ge65[0]).toBe(1)
    expect(AP_CASE_D_CHARTS.ge65[4]).toBe(0)
    expect(AP_CASE_D_CHARTS.ge65[14]).toBe(-5)
    expect(AP_CASE_D_CHARTS.ge65[15]).toBeNull()

    expect(APCR_CASE_D_RANGE_BANDS.map((band) => band.label)).toEqual([
      '0-1',
      '2',
      '3-6',
      '7-12',
      '13-18',
      '19-24',
      '25-30',
      '31-36',
      '37-42',
      '43-48',
      '49+',
    ])
    expect(APCR_CASE_D_CHARTS['apcr-le57'][0]).toBe(3)
    expect(APCR_CASE_D_CHARTS['apcr-le57'][4]).toBe(-2)
    expect(APCR_CASE_D_CHARTS['apcr-le57'][7]).toBeNull()
    expect(APCR_CASE_D_CHARTS['apcr-ge75'][4]).toBe(-1)
    expect(APCR_CASE_D_CHARTS['apcr-ge75'][9]).toBe(-7)
    expect(APCR_CASE_D_CHARTS['apcr-ge75'][10]).toBeNull()
    expect(APCR_CASE_D_CHARTS.apds[0]).toBe(1)
    expect(APCR_CASE_D_CHARTS.apds[4]).toBe(0)
    expect(APCR_CASE_D_CHARTS.apds[6]).toBe(-1)
    expect(APCR_CASE_D_CHARTS.apds[9]).toBe(-4)
    expect(APCR_CASE_D_CHARTS.apds[10]).toBeNull()

    expect(UNARMORED_AP_BRACKETS.map((bracket) => [bracket.label, bracket.finalTk])).toEqual([
      ['IFE/MG–15mm', null],
      ['ATR–28mm', 7],
      ['37–57mm', 8],
      ['65–77mm', 9],
      ['85–95mm', 10],
      ['100+mm', 11],
    ])
    expect(UNARMORED_HEAT_FINAL_TK).toBe(11)
  })
})

describe('AP color/nationality exceptions', () => {
  it('uses the brown Russian/Japanese 76L and 76LL listings', () => {
    expect(resolveApBasicTk('76L', { nation: 'russian' })?.basicTk).toBe(13)
    expect(resolveApBasicTk('76L', { nation: 'japanese' })?.basicTk).toBe(13)
    expect(resolveApBasicTk('76L', { nation: 'us' })?.basicTk).toBe(17)
    expect(resolveApBasicTk('76LL', { nation: 'russian' })?.basicTk).toBe(16)
    expect(resolveApBasicTk('76LL', { nation: 'japanese' })?.basicTk).toBe(16)
    expect(resolveApBasicTk('76LL', { nation: 'british' })?.basicTk).toBe(23)
    expect(resolveApBasicTk('76L', { nation: 'russian' })?.listing.color).toBe('brown')
    expect(resolveApBasicTk('76L', { nation: 'russian' })?.listing.colorLabel).toBe(
      'Russian/Japanese',
    )
  })

  it('uses the grey Italian 90L, red ATR, green Grant Gun, and teal Japanese 75* listings', () => {
    expect(resolveApBasicTk('90L', { nation: 'italian' })?.basicTk).toBe(20)
    expect(resolveApBasicTk('90L', { nation: 'us' })?.basicTk).toBe(21)
    expect(resolveApBasicTk('90L', { nation: 'italian' })?.listing.color).toBe('grey')

    expect(resolveApBasicTk('ATR', { nation: 'russian' })?.basicTk).toBe(6)
    expect(resolveApBasicTk('ATR', { nation: 'british' })?.basicTk).toBe(5)
    expect(resolveApBasicTk('ATR', { nation: 'russian' })?.listing.color).toBe('red')

    expect(resolveApBasicTk('75', { name: 'Grant I' })?.basicTk).toBe(13)
    expect(resolveApBasicTk('75', { name: 'M4 Sherman' })?.basicTk).toBe(14)
    expect(resolveApBasicTk('75', { name: 'Grant I' })?.listing.color).toBe('green')

    expect(
      resolveApBasicTk('75*', {
        nation: 'japanese',
        name: 'Year-38 Type Field Gun (Improved)',
      })?.basicTk,
    ).toBe(12)
    expect(
      resolveApBasicTk('75*', {
        nation: 'japanese',
        name: 'Year-41 Type Mountain Gun',
      })?.basicTk,
    ).toBe(10)
    expect(
      resolveApBasicTk('75*', {
        nation: 'japanese',
        name: 'Year-38 Type Field Gun (Improved)',
      })?.listing.color,
    ).toBe('teal')
  })

  it('records the other color-coded AP listings and their labels', () => {
    expect(resolveApBasicTk('@MG')?.basicTk).toBe(4)
    expect(resolveApBasicTk('@MG')?.listing.color).toBe('purple')
    expect(resolveApBasicTk('12.7')?.basicTk).toBe(5)
    expect(resolveApBasicTk('12.7')?.listing.color).toBe('pink')
    expect(resolveApBasicTk('88*')?.basicTk).toBe(11)
    expect(resolveApBasicTk('88*')?.listing.color).toBe('yellow')
    expect(resolveApBasicTk('88')?.basicTk).toBe(13)
    expect(resolveApBasicTk('88')?.listing.color).toBe('blue')
  })
})

describe('APCR/APDS color/nationality exceptions', () => {
  it('uses the brown Russian and green U.S. 76L listings', () => {
    expect(resolveApcrApdsBasicTk('76L', { nation: 'russian' })?.basicTk).toBe(14)
    expect(resolveApcrApdsBasicTk('76LL', { nation: 'russian' })?.basicTk).toBe(18)
    expect(resolveApcrApdsBasicTk('76LL', { nation: 'british' })).toBeNull()
    expect(resolveApcrApdsBasicTk('76L', { nation: 'us' })?.basicTk).toBe(22)
    expect(resolveApcrApdsBasicTk('76L', { nation: 'german' })?.basicTk).toBe(20)
    expect(
      resolveApcrApdsBasicTk('76L', { nation: 'british', name: 'Sherman IIA(a)' })?.basicTk,
    ).toBe(22)
    expect(resolveApcrApdsBasicTk('76L', { nation: 'us' })?.listing.color).toBe('green')
    expect(resolveApcrApdsBasicTk('76L', { nation: 'russian' })?.listing.color).toBe('brown')
  })
})

const armorOf = (
  values: Parameters<typeof makeArmor>[0],
  options: Parameters<typeof makeArmor>[1] = {},
) => toParsedTankArmor(toAslArmor(makeArmor(values, options)))

const armored = () =>
  armorOf(
    { frontHull: 8, frontTurret: 6, sideHull: 3, sideTurret: 4, rearHull: 3, rearTurret: 4 },
    { rawAf: '8/3', rawTa: '-F/+SR' },
  )
const t34Armor = () =>
  armorOf({ frontHull: 11, frontTurret: 11, sideHull: 6, sideTurret: 6, rearHull: 6, rearTurret: 6 })
const unarmoredArmor = () =>
  armorOf(
    {
      frontHull: null,
      frontTurret: null,
      sideHull: null,
      sideTurret: null,
      rearHull: null,
      rearTurret: null,
    },
    { status: 'unarmored', rawAf: 'u' },
  )
const marderArmor = () =>
  armorOf(
    { frontHull: 4, frontTurret: 3, sideHull: 1, sideTurret: 1, rearHull: 1, rearTurret: null },
    { status: 'partial', partialKind: 'uT', rawAf: '4/1/uT', rawTa: '-F' },
  )
const smvArmor = () =>
  armorOf(
    { frontHull: 3, frontTurret: 4, sideHull: 3, sideTurret: 3, rearHull: null, rearTurret: null },
    { status: 'partial', partialKind: 'u', rawAf: '3/3/u', rawTa: '+F' },
  )

describe('normalized armor adapter', () => {
  it('adapts normalized PzKpfw IVH and T-34 cells without re-parsing ta', () => {
    const pz = armored()
    expect(pz.supported).toBe(true)
    expect(pz.issues).toEqual([])
    expect({
      frontHull: pz.frontHull,
      frontTurret: pz.frontTurret,
      sideHull: pz.sideHull,
      sideTurret: pz.sideTurret,
      rearHull: pz.rearHull,
      rearTurret: pz.rearTurret,
    }).toEqual({
      frontHull: 8,
      frontTurret: 6,
      sideHull: 3,
      sideTurret: 4,
      rearHull: 3,
      rearTurret: 4,
    })
    expect(pz.cells.front.turret).toEqual({ af: 6, unarmored: false, partialUnarmored: false })

    const t34 = t34Armor()
    expect(t34.supported).toBe(true)
    expect({
      frontHull: t34.frontHull,
      frontTurret: t34.frontTurret,
      sideHull: t34.sideHull,
      sideTurret: t34.sideTurret,
      rearHull: t34.rearHull,
      rearTurret: t34.rearTurret,
    }).toEqual({
      frontHull: 11,
      frontTurret: 11,
      sideHull: 6,
      sideTurret: 6,
      rearHull: 6,
      rearTurret: 6,
    })
  })

  it('adapts unarmored and partial /u /uT armor cells with unarmored aspects', () => {
    const jeep = unarmoredArmor()
    expect(jeep.supported).toBe(true)
    expect(jeep.unarmored).toBe(true)
    expect(jeep.partialUnarmored).toBe(false)
    expect(jeep.frontHull).toBeNull()
    expect(jeep.cells.front.hull).toEqual({
      af: null,
      unarmored: true,
      partialUnarmored: false,
    })

    const marder = marderArmor()
    expect(marder.supported).toBe(true)
    expect(marder.partialUnarmored).toBe(true)
    expect(marder.partialTurretUnarmored).toBe(true)
    expect(marder.frontHull).toBe(4)
    expect(marder.frontTurret).toBe(3)
    expect(marder.rearHull).toBe(1)
    expect(marder.rearTurret).toBeNull()
    expect(marder.cells.rear.hull).toEqual({ af: 1, unarmored: false, partialUnarmored: true })
    expect(marder.cells.rear.turret).toEqual({
      af: null,
      unarmored: true,
      partialUnarmored: true,
    })

    const smv = smvArmor()
    expect(smv.supported).toBe(true)
    expect(smv.partialUnarmored).toBe(true)
    expect(smv.partialTurretUnarmored).toBe(false)
    expect(smv.frontTurret).toBe(4)
    expect(smv.rearHull).toBeNull()
    expect(smv.rearTurret).toBeNull()
    expect(smv.cells.rear.hull.unarmored).toBe(true)
    expect(smv.cells.rear.turret.unarmored).toBe(true)
  })

})

function datum(
  type: 'vehicle' | 'ordnance',
  id: string,
  content: object,
): GameDatum {
  return {
    id,
    module_id: 'core',
    type,
    slug: id,
    name: id,
    content: content as Record<string, unknown>,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function unitFromDatum(source: GameDatum): AslUnit {
  const unit = parseAslUnit(source)
  if (!unit) throw new Error(`expected ${source.type} unit`)
  return unit
}

function vehicleUnit(id: string, content: Partial<NormalizedVehicle>): AslUnit {
  return unitFromDatum(datum('vehicle', id, makeVehicleContent({ id, ...content })))
}

function ordnanceUnit(id: string, content: Partial<NormalizedOrdnance>): AslUnit {
  return unitFromDatum(datum('ordnance', id, makeOrdnanceContent({ id, ...content })))
}

function manualAttacker(
  overrides: Partial<TankToKillAttacker> = {},
): TankToKillAttacker {
  return {
    caliberMm: 75,
    barrel: 'long',
    weaponKind: 'gun',
    ammo: 'AP',
    ...overrides,
  }
}

describe('lookupTankBasicTk', () => {
  it('consumes explicit features.ap_tk overrides without token bags or prose matching', () => {
    const year38 = ordnanceUnit('year38-field-gun', {
      name: 'Field Gun (Improved)',
      nation: 'japanese',
      weapon: makeWeapon({
        display: '75*',
        caliber_mm: 75,
        barrel: 'short',
        kind: 'gun',
        gun_type: 'nt',
      }),
      features: makeFeatures({ ap_tk: 12 }),
      exceptions: [
        { subjects: ['to_kill'], text: 'Make two To Kill DR; only one is used.' },
      ],
      note_refs: [
        { rule: 'H.13.0.1', letter: 'A', superscripts: [], dagger: false, struck: false },
      ],
    })
    expect('specialText' in year38).toBe(false)
    expect('specialRaw' in year38).toBe(false)
    const attacker = buildToKillAttackerFromUnit(year38)
    expect(attacker.apTk).toBe(12)
    const lookup = lookupTankBasicTk(attacker)
    expect(lookup.available).toBe(true)
    expect(lookup.lookup?.basicTk).toBe(12)
    expect(lookup.lookup?.exceptionId).toBe('ap-tk-override')

    const cannone = ordnanceUnit('cannone-75-39', {
      name: 'Cannone-aa da 75/39',
      nation: 'italian',
      weapon: makeWeapon({
        display: '75L',
        caliber_mm: 75,
        barrel: 'long',
        kind: 'gun',
        gun_type: 't',
      }),
      features: makeFeatures({ ap_tk: 16 }),
    })
    expect(lookupTankBasicTk(buildToKillAttackerFromUnit(cannone)).lookup).toMatchObject({
      basicTk: 16,
      exceptionId: 'ap-tk-override',
    })

    const proseOnly = ordnanceUnit('year38-prose-only', {
      name: 'Field Gun (Improved)',
      nation: 'japanese',
      weapon: makeWeapon({
        display: '75*',
        caliber_mm: 75,
        barrel: 'short',
        kind: 'gun',
        gun_type: 'nt',
      }),
      features: makeFeatures(),
      exceptions: [
        { subjects: ['to_kill'], text: 'Observes the "12" AP TK# special rule.' },
      ],
    })
    const proseLookup = lookupTankBasicTk(buildToKillAttackerFromUnit(proseOnly))
    expect(proseLookup.lookup?.basicTk).toBe(10)
    expect(proseLookup.lookup?.exceptionId).toBeNull()
  })

  it('resolves AP from unit weapon profiles with nationality exceptions', () => {
    const pz = vehicleUnit('pz4h', {
      name: 'PzKpfw IVH',
      nation: 'german',
      weapon: makeWeapon({  display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
      ammo: [makeAmmoEntry('APCR', { })],
    })
    const pzLookup = lookupTankBasicTk(buildToKillAttackerFromUnit(pz))
    expect(pzLookup.available).toBe(true)
    expect(pzLookup.lookup).toMatchObject({
      table: 'AP',
      gunSizeKey: '75L',
      basicTk: 17,
      exceptionId: null,
    })

    const t34 = vehicleUnit('t34', {
      name: 'T-34 M43',
      nation: 'russian',
      weapon: makeWeapon({
        display: '76L',
        caliber_mm: 76,
        barrel: 'long',
        gun_type: 'st',
        requires_bu: true
      }),
      ammo: [makeAmmoEntry('APCR', { })],
    })
    const t34Lookup = lookupTankBasicTk(buildToKillAttackerFromUnit(t34))
    expect(t34Lookup.lookup).toMatchObject({
      table: 'AP',
      gunSizeKey: '76L',
      basicTk: 13,
      color: 'brown',
      colorLabel: 'Russian/Japanese',
      exceptionId: 'ap-76l-brown',
    })

    const us76 = vehicleUnit('m10', {
      name: 'M10 GMC',
      nation: 'us',
      weapon: makeWeapon({  display: '76L', caliber_mm: 76, barrel: 'long', gun_type: 'nt', mount: 'non_turreted' }),
    })
    expect(lookupTankBasicTk(buildToKillAttackerFromUnit(us76)).lookup?.basicTk).toBe(17)

    const italian90 = vehicleUnit('smv90', {
      name: 'SMV M41M 90/53',
      nation: 'italian',
      weapon: makeWeapon({  display: '90L', caliber_mm: 90, barrel: 'long', gun_type: 'nt', mount: 'non_turreted' }),
    })
    expect(lookupTankBasicTk(buildToKillAttackerFromUnit(italian90)).lookup).toMatchObject({
      basicTk: 20,
      color: 'grey',
      exceptionId: 'ap-90l-italian',
    })
  })

  it('redirects 28LL/40LL AP to the APCR table and resolves APCR/APDS/HEAT keys', () => {
    const sPzB = lookupTankBasicTk(
      manualAttacker({ caliberMm: 28, barrel: 'extraLong', ammo: 'AP' }),
    )
    expect(sPzB.lookup).toMatchObject({
      table: 'APCR/APDS',
      gunSizeKey: '28LL',
      basicTk: 12,
    })
    expect(sPzB.lookup?.notes.join(' ')).toMatch(/28LL.*APCR/)

    expect(
      lookupTankBasicTk(manualAttacker({ caliberMm: 40, barrel: 'extraLong', ammo: 'AP' }))
        .lookup?.basicTk,
    ).toBe(14)

    expect(lookupTankBasicTk(manualAttacker({ ammo: 'APCR' })).lookup).toMatchObject({
      table: 'APCR/APDS',
      gunSizeKey: '75L',
      basicTk: 20,
    })
    expect(
      lookupTankBasicTk(
        manualAttacker({ caliberMm: 57, barrel: 'long', ammo: 'APDS' }),
      ).lookup,
    ).toMatchObject({
      table: 'APCR/APDS',
      gunSizeKey: 'D57L',
      basicTk: 18,
    })
    expect(
      lookupTankBasicTk(
        manualAttacker({ caliberMm: 76, barrel: 'extraLong', ammo: 'APDS' }),
      ).lookup,
    ).toMatchObject({
      table: 'APCR/APDS',
      gunSizeKey: 'D76LL',
      basicTk: 25,
    })
    expect(lookupTankBasicTk(manualAttacker({ ammo: 'HEAT' })).lookup).toMatchObject({
      table: 'HEAT',
      gunSizeKey: '75',
      basicTk: 13,
    })

    const missingHeat = lookupTankBasicTk(
      manualAttacker({ caliberMm: 90, barrel: 'long', ammo: 'HEAT' }),
    )
    expect(missingHeat.available).toBe(false)
    expect(missingHeat.issue?.code).toBe('missing-tk-table')
  })

  it('returns structured unsupported reasons for unusable weapon, ammo, availability, and missing lookup', () => {
    const mg = vehicleUnit('mg', {
      name: 'MG tank',
      nation: 'us',
      weapon: makeWeapon({
        display: 'CMG',
        caliber_mm: null,
        barrel: null,
        kind: 'mg',
      }),
    })
    const mgLookup = lookupTankBasicTk(buildToKillAttackerFromUnit(mg))
    expect(mgLookup.available).toBe(false)
    expect(mgLookup.issue?.code).toBe('weapon-unusable')

    const atr = ordnanceUnit('atr', {
      name: 'ATR',
      nation: 'russian',
      weapon: makeWeapon({
        display: 'ATR',
        caliber_mm: null,
        barrel: null,
        kind: 'atr',
      }),
      features: makeFeatures(),
    })
    const atrLookup = lookupTankBasicTk(buildToKillAttackerFromUnit(atr))
    expect(atrLookup.available).toBe(false)
    expect(atrLookup.issue?.code).toBe('weapon-unusable')

    expect(lookupTankBasicTk(manualAttacker({ ammo: 'HE' })).issue?.code).toBe(
      'unsupported-ammo',
    )
    expect(lookupTankBasicTk(manualAttacker({ ammo: 'SMOKE' })).issue?.code).toBe(
      'unsupported-ammo',
    )

    const noApcr = vehicleUnit('no-apcr', {
      name: 'No APCR',
      nation: 'german',
      weapon: makeWeapon({  display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
    })
    const availability = lookupTankBasicTk(
      buildToKillAttackerFromUnit(noApcr, { ammo: 'APCR' }),
    )
    expect(availability.available).toBe(false)
    expect(availability.issue?.code).toBe('ammo-unavailable')

    const missingTable = lookupTankBasicTk(
      manualAttacker({ caliberMm: 95, barrel: 'long', ammo: 'AP' }),
    )
    expect(missingTable.available).toBe(false)
    expect(missingTable.issue?.code).toBe('missing-tk-table')

    const invalidCaliber = lookupTankBasicTk(manualAttacker({ caliberMm: 0 }))
    expect(invalidCaliber.available).toBe(false)
    expect(invalidCaliber.issue?.code).toBe('invalid-caliber')
  })
})

describe('kill probability and C.7 threshold breakdown', () => {
  it('computes P(2d6 < FinalTK# and 2d6 !== 12)', () => {
    expect(calculateKillProbability(2)).toBe(0)
    expect(calculateKillProbability(3)).toBe(1 / 36)
    expect(calculateKillProbability(4)).toBe(3 / 36)
    expect(calculateKillProbability(6)).toBe(10 / 36)
    expect(calculateKillProbability(11)).toBe(33 / 36)
    expect(calculateKillProbability(12)).toBe(35 / 36)
    expect(calculateKillProbability(13)).toBe(35 / 36)
    expect(calculateKillProbability(100)).toBe(35 / 36)
  })

  it('breaks down hull outcomes per C.7 and covers every DR exactly once in bands', () => {
    const hull = calculateTkOutcomeThresholds(6, 'hull')
    expect(hull.dud.drValues).toEqual([12])
    expect(hull.dud.probability).toBe(1 / 36)
    expect(hull.dud.includedInEliminated).toBe(false)
    expect(hull.eliminated.drValues).toEqual([2, 3, 4, 5])
    expect(hull.eliminated.probability).toBe(10 / 36)
    expect(hull.burningWreck.drValues).toEqual([2, 3])
    expect(hull.burningWreck.probability).toBe(3 / 36)
    expect(hull.burningWreck.includedInEliminated).toBe(true)
    expect(hull.eliminatedNotBurning.drValues).toEqual([4, 5])
    expect(hull.eliminatedNotBurning.probability).toBe(7 / 36)
    expect(hull.immobilize.applies).toBe(true)
    expect(hull.immobilize.drValues).toEqual([6])
    expect(hull.immobilize.probability).toBe(5 / 36)
    expect(hull.automaticShock.applies).toBe(false)
    expect(hull.automaticShock.probability).toBe(0)
    expect(hull.possibleShock.drValues).toEqual([7])
    expect(hull.possibleShock.probability).toBe(6 / 36)

    expect(hull.bands.reduce((sum, band) => sum + band.probability, 0)).toBe(1)
    expect(
      hull.bands
        .flatMap((band) => band.drValues)
        .sort((a, b) => a - b),
    ).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(hull.bands.some((band) => band.color === 'burning')).toBe(true)
    expect(hull.bands.some((band) => band.color === 'dud')).toBe(true)
  })

  it('breaks down turret outcomes with automatic Shock at Final TK#', () => {
    const turret = calculateTkOutcomeThresholds(6, 'turret')
    expect(turret.automaticShock.applies).toBe(true)
    expect(turret.automaticShock.drValues).toEqual([6])
    expect(turret.automaticShock.probability).toBe(5 / 36)
    expect(turret.immobilize.applies).toBe(false)
    expect(turret.immobilize.drValues).toEqual([])
    expect(turret.immobilize.probability).toBe(0)
    expect(turret.possibleShock.drValues).toEqual([7])
    expect(turret.bands.reduce((sum, band) => sum + band.probability, 0)).toBe(1)
  })

  it('gives a Dud precedence over possible Shock (Final TK 11) and Burning Wreck (Final TK 26)', () => {
    const f11 = calculateTkOutcomeThresholds(11, 'hull')
    expect(f11.possibleShock.applies).toBe(true)
    expect(f11.possibleShock.drValues).toEqual([])
    expect(f11.possibleShock.probability).toBe(0)
    expect(f11.immobilize.drValues).toEqual([11])
    expect(f11.immobilize.probability).toBe(2 / 36)
    expect(f11.eliminated.probability).toBe(33 / 36)
    expect(f11.dud.probability).toBe(1 / 36)

    const f26 = calculateTkOutcomeThresholds(26, 'hull')
    expect(f26.eliminated.probability).toBe(35 / 36)
    expect(f26.burningWreck.probability).toBe(35 / 36)
    expect(f26.burningWreck.drValues).not.toContain(12)
    expect(f26.eliminatedNotBurning.probability).toBe(0)
    expect(f26.dud.probability).toBe(1 / 36)
  })
})

describe('calculateTankToKill single-cell math', () => {
  it('applies Case A and Case D, subtracts AF, and reports Case D NA as unsupported', () => {
    const t34 = t34Armor()
    const front = calculateTankToKill({
      attacker: manualAttacker(),
      armor: t34,
      facing: 'front',
      aspect: 'hull',
      range: 13,
    })
    expect(front.available).toBe(true)
    expect(front).toMatchObject({
      armoredBasicTk: 17,
      basicTk: 17,
      caseA: 0,
      caseD: 0,
      modifiedTk: 17,
      afUsed: 11,
      finalTk: 6,
    })
    expect(front.conditionalKillProbability).toBe(10 / 36)
    expect(front.thresholds?.eliminated.probability).toBe(10 / 36)

    const rear = calculateTankToKill({
      attacker: manualAttacker(),
      armor: t34,
      facing: 'rear',
      aspect: 'hull',
      range: 13,
    })
    expect(rear).toMatchObject({ caseA: 1, modifiedTk: 18, finalTk: 12 })
    expect(rear.conditionalKillProbability).toBe(35 / 36)

    const longRange = calculateTankToKill({
      attacker: manualAttacker(),
      armor: t34,
      facing: 'front',
      aspect: 'hull',
      range: 79,
    })
    expect(longRange.available).toBe(false)
    expect(longRange.issue?.code).toBe('case-d-na')
    expect(longRange.conditionalKillProbability).toBeNull()

    const pointBlank = calculateTankToKill({
      attacker: manualAttacker(),
      armor: t34,
      facing: 'front',
      aspect: 'hull',
      range: 1,
    })
    expect(pointBlank).toMatchObject({ caseD: 1, modifiedTk: 18, finalTk: 7 })
  })

  it('uses APCR/APDS Case D rows and no Case D for HEAT', () => {
    const t34 = t34Armor()
    const apcr = calculateTankToKill({
      attacker: manualAttacker({ ammo: 'APCR' }),
      armor: t34,
      facing: 'front',
      aspect: 'hull',
      range: 13,
    })
    expect(apcr).toMatchObject({
      basicTk: 20,
      caseD: -1,
      modifiedTk: 19,
      finalTk: 8,
    })

    const apds = calculateTankToKill({
      attacker: manualAttacker({ caliberMm: 57, barrel: 'long', ammo: 'APDS' }),
      armor: t34,
      facing: 'front',
      aspect: 'hull',
      range: 25,
    })
    expect(apds).toMatchObject({
      basicTk: 18,
      caseD: -1,
      modifiedTk: 17,
      finalTk: 6,
    })

    const heat = calculateTankToKill({
      attacker: manualAttacker({ ammo: 'HEAT' }),
      armor: t34,
      facing: 'rear',
      aspect: 'hull',
      range: 30,
    })
    expect(heat).toMatchObject({
      basicTk: 13,
      caseA: 1,
      caseD: 0,
      modifiedTk: 14,
      finalTk: 8,
    })

    const heatUnarmored = calculateTankToKill({
      attacker: manualAttacker({ ammo: 'HEAT' }),
      armor: unarmoredArmor(),
      facing: 'front',
      aspect: 'hull',
      range: 80,
    })
    expect(heatUnarmored).toMatchObject({
      available: true,
      basicTk: 11,
      modifiedTk: 11,
      finalTk: 11,
      afUsed: null,
      unarmored: true,
      caseA: 0,
      caseD: 0,
    })
    expect(heatUnarmored.conditionalKillProbability).toBe(33 / 36)
  })

  it('treats unarmored and partial-unarmored cells as vehicles without AF, Case A, or Case D', () => {
    const unarmored = unarmoredArmor()
    const ap = calculateTankToKill({
      attacker: manualAttacker(),
      armor: unarmored,
      facing: 'rear',
      aspect: 'hull',
      range: 80,
    })
    expect(ap).toMatchObject({
      available: true,
      basicTk: 9,
      armoredBasicTk: 17,
      modifiedTk: 9,
      finalTk: 9,
      afUsed: null,
      unarmored: true,
      caseA: 0,
      caseD: 0,
    })
    expect(ap.conditionalKillProbability).toBe(26 / 36)

    const apcr = calculateTankToKill({
      attacker: manualAttacker({ ammo: 'APCR' }),
      armor: unarmored,
      facing: 'front',
      aspect: 'hull',
      range: 13,
    })
    expect(apcr).toMatchObject({ basicTk: 9, finalTk: 9, afUsed: null })

    const marder = marderArmor()
    const rearTurret = calculateTankToKill({
      attacker: manualAttacker(),
      armor: marder,
      facing: 'rear',
      aspect: 'turret',
      range: 13,
    })
    expect(rearTurret).toMatchObject({
      unarmored: true,
      basicTk: 9,
      finalTk: 9,
      afUsed: null,
      caseA: 0,
    })
    const rearHull = calculateTankToKill({
      attacker: manualAttacker(),
      armor: marder,
      facing: 'rear',
      aspect: 'hull',
      range: 13,
    })
    expect(rearHull).toMatchObject({
      unarmored: false,
      basicTk: 17,
      caseA: 1,
      modifiedTk: 18,
      afUsed: 1,
      finalTk: 17,
    })
    const sideHull = calculateTankToKill({
      attacker: manualAttacker(),
      armor: marder,
      facing: 'side',
      aspect: 'hull',
      range: 13,
    })
    expect(sideHull).toMatchObject({
      basicTk: 17,
      caseA: 0,
      modifiedTk: 17,
      afUsed: 1,
      finalTk: 16,
    })

    const smv = smvArmor()
    const smvRearHull = calculateTankToKill({
      attacker: manualAttacker(),
      armor: smv,
      facing: 'rear',
      aspect: 'hull',
      range: 13,
    })
    expect(smvRearHull).toMatchObject({
      unarmored: true,
      basicTk: 9,
      finalTk: 9,
      afUsed: null,
      caseA: 0,
    })
  })

  it('returns a structured unsupported result for unarmored IFE/MG-15mm', () => {
    const result = calculateTankToKill({
      attacker: manualAttacker({ caliberMm: 15, barrel: null }),
      armor: unarmoredArmor(),
      facing: 'front',
      aspect: 'hull',
      range: 13,
    })
    expect(result.available).toBe(false)
    expect(result.issue?.code).toBe('unarmored-ift')
  })
})

function defaultConditions(
  overrides: Partial<AslAttackConditions> = {},
): AslAttackConditions {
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
    sameHex: false,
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
    leadership: false,
    vsOverstackedPersonnel: false,
    vsMotorcyclist: false,
    vsCavalry: false,
    aerialUpperCliffCave: false,
    vsWadingVehicle: false,
    targetInOceanHeavySurf: false,
    ...overrides,
  }
}

function pz4hUnit(): AslUnit {
  return vehicleUnit('pz4h', {
    name: 'PzKpfw IVH',
    nation: 'german',
    type: 'MT',
    target_size: makeTargetSize(0),
    armor: makeArmor(
      { frontHull: 8, frontTurret: 6, sideHull: 3, sideTurret: 4, rearHull: 3, rearTurret: 4 },
      { rawAf: '8/3', rawTa: '-F/+SR' },
    ),
    weapon: makeWeapon({  display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
    ammo: [makeAmmoEntry('APCR', { })],
  })
}

function t34m43Unit(): AslUnit {
  return vehicleUnit('t34m43', {
    name: 'T-34 M43',
    nation: 'russian',
    type: 'MT',
    target_size: makeTargetSize(0),
    armor: makeArmor({
      frontHull: 11,
      frontTurret: 11,
      sideHull: 6,
      sideTurret: 6,
      rearHull: 6,
      rearTurret: 6,
    }),
    weapon: makeWeapon({
      display: '76L',
      caliber_mm: 76,
      barrel: 'long',
      gun_type: 'st',
      requires_bu: true
    }),
    ammo: [makeAmmoEntry('APCR', { })],
  })
}

function buildToHitInputFor(
  attacker: AslUnit,
  target: AslUnit,
  range: number,
  conditions: AslAttackConditions,
  ammo?: TankToHitInput['profile']['ammo'],
): TankToHitInput {
  const built = buildAttackerProfileFromUnit(attacker, { ammo })
  return {
    profile: { ...built.profile, thColor: built.profile.thColor ?? 'black' },
    targetType: 'vehicle',
    targetSize: target.kind === 'vehicle' ? parseVehicleTargetSize(target) : 0,
    range,
    conditions,
  }
}

function matrixCell(
  result: TankKillMatrixResult,
  facing: 'front' | 'side' | 'rear',
  aspect: 'hull' | 'turret',
) {
  const found = result.cells.find(
    (cell) => cell.facing === facing && cell.aspect === aspect,
  )
  if (!found) throw new Error(`missing matrix cell ${facing} ${aspect}`)
  return found
}

function matrixFacing(
  result: TankKillMatrixResult,
  facing: 'front' | 'side' | 'rear',
) {
  const found = result.facings.find((candidate) => candidate.facing === facing)
  if (!found) throw new Error(`missing matrix facing ${facing}`)
  return found
}

describe('calculateTankKillMatrix', () => {
  it('matches the PzKpfw IVH vs T-34 M43 worked example at 13-18 hexes', () => {
    const attacker = pz4hUnit()
    const target = t34m43Unit()
    const conditions = defaultConditions()
    const toHitInput = buildToHitInputFor(attacker, target, 13, conditions)
    const toHit = calculateTankToHit(toHitInput)
    expect(toHit.available).toBe(true)
    expect(toHit.finalTh).toBe(9)
    expect(toHit.probability).toBe(30 / 36)
    expect(toHit.hitPairCounts).toEqual({ total: 30, hull: 17, turret: 13 })

    const result = calculateTankKillMatrix({
      toHitInput,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range: 13,
    })
    expect(result.available).toBe(true)
    expect(result.status).toBe('available')
    expect(result.reasonCode).toBeNull()
    expect(result.cells).toHaveLength(6)
    expect(result.facings).toHaveLength(3)
    expect(result.hitProbability).toBe(30 / 36)
    expect(result.hitPairCounts).toEqual({ total: 30, hull: 17, turret: 13 })

    const frontHull = matrixCell(result, 'front', 'hull')
    const frontTurret = matrixCell(result, 'front', 'turret')
    const sideHull = matrixCell(result, 'side', 'hull')
    const sideTurret = matrixCell(result, 'side', 'turret')
    const rearHull = matrixCell(result, 'rear', 'hull')
    const rearTurret = matrixCell(result, 'rear', 'turret')

    expect(frontHull.conditionalKillProbability).toBeCloseTo(10 / 36, 10)
    expect(frontHull.conditionalKillProbability).toBeCloseTo(0.2778, 4)
    expect(sideHull.conditionalKillProbability).toBeCloseTo(33 / 36, 10)
    expect(sideHull.conditionalKillProbability).toBeCloseTo(0.9167, 4)
    expect(rearHull.conditionalKillProbability).toBeCloseTo(35 / 36, 10)
    expect(rearHull.conditionalKillProbability).toBeCloseTo(0.9722, 4)

    // T-34 M43 has no turret-only armor adjustments, so hull and turret match.
    expect(frontTurret.conditionalKillProbability).toBeCloseTo(10 / 36, 10)
    expect(sideTurret.conditionalKillProbability).toBeCloseTo(33 / 36, 10)
    expect(rearTurret.conditionalKillProbability).toBeCloseTo(35 / 36, 10)

    expect(frontHull.finalTk).toBe(6)
    expect(sideHull.finalTk).toBe(11)
    expect(rearHull.finalTk).toBe(12)
    expect(frontHull.perShotKillProbability).toBeCloseTo((30 / 36) * (10 / 36), 10)
    expect(sideHull.perShotKillProbability).toBeCloseTo((30 / 36) * (33 / 36), 10)
    expect(rearHull.perShotKillProbability).toBeCloseTo((30 / 36) * (35 / 36), 10)

    expect(matrixFacing(result, 'front').anyAspect.conditionalKillProbability).toBeCloseTo(
      10 / 36,
      10,
    )
    expect(matrixFacing(result, 'front').anyAspect.perShotKillProbability).toBeCloseTo(
      (30 / 36) * (10 / 36),
      10,
    )
    expect(matrixFacing(result, 'side').anyAspect.perShotKillProbability).toBeCloseTo(
      (30 / 36) * (33 / 36),
      10,
    )
    expect(matrixFacing(result, 'rear').anyAspect.perShotKillProbability).toBeCloseTo(
      (30 / 36) * (35 / 36),
      10,
    )

    expect(frontHull.toKill?.finalTk).toBe(6)
    expect(frontHull.toKill?.armoredBasicTk).toBe(17)
    expect(frontHull.toKill?.afUsed).toBe(11)
    expect(frontHull.breakdown.toHit?.finalTh).toBe(9)
    expect(frontHull.breakdown.toHit?.basicTh).toBe(8)
    expect(frontHull.breakdown.toHit?.modifiedTh).toBe(9)
    expect(frontHull.breakdown.tk?.finalTk).toBe(6)
    expect(frontHull.thresholds?.eliminated.probability).toBeCloseTo(10 / 36, 10)
  })

  it('propagates explicit ap_tk overrides through profile and explicit-attacker matrix branches', () => {
    const target = t34m43Unit()
    const conditions = defaultConditions()
    const baseContent = {
      name: 'Field Gun (Improved)',
      nation: 'japanese' as const,
      weapon: makeWeapon({
        display: '75*',
        caliber_mm: 75,
        barrel: 'short',
        kind: 'gun',
        gun_type: 'nt',
      }),
    }
    const plain = ordnanceUnit('year38-plain', {
      ...baseContent,
      features: makeFeatures(),
      exceptions: [{ subjects: ['to_kill'], text: 'Observes the "12" AP TK# rule.' }],
    })
    const overridden = ordnanceUnit('year38-override', {
      ...baseContent,
      features: makeFeatures({ ap_tk: 12 }),
    })

    expect(
      lookupTankBasicTk(buildToKillAttackerFromUnit(plain)).lookup?.basicTk,
    ).toBe(10)
    expect(
      lookupTankBasicTk(buildToKillAttackerFromUnit(overridden)).lookup?.exceptionId,
    ).toBe('ap-tk-override')

    const plainInput = buildToHitInputFor(plain, target, 13, conditions, 'AP')
    const fromPlainProfile = calculateTankKillMatrix({
      toHitInput: plainInput,
      targetUnit: target,
      ammo: 'AP',
      range: 13,
    })
    expect(fromPlainProfile.available).toBe(true)
    expect(matrixCell(fromPlainProfile, 'front', 'hull').toKill?.lookup?.exceptionId).toBeNull()
    expect(matrixCell(fromPlainProfile, 'front', 'hull').toKill?.lookup?.basicTk).toBe(10)

    const overrideInput = buildToHitInputFor(overridden, target, 13, conditions, 'AP')
    const fromProfileWithoutUnit = calculateTankKillMatrix({
      toHitInput: overrideInput,
      targetUnit: target,
      ammo: 'AP',
      range: 13,
    })
    expect(
      matrixCell(fromProfileWithoutUnit, 'front', 'hull').toKill?.lookup?.basicTk,
    ).toBe(10)

    const explicitUnitOverride = calculateTankKillMatrix({
      toHitInput: plainInput,
      attacker: manualAttacker({ caliberMm: 75, barrel: 'short', ammo: 'AP' }),
      attackerUnit: overridden,
      targetUnit: target,
      ammo: 'AP',
      range: 13,
    })
    expect(
      matrixCell(explicitUnitOverride, 'front', 'hull').toKill?.lookup,
    ).toMatchObject({ basicTk: 12, exceptionId: 'ap-tk-override' })

    const explicitAttackerOverride = calculateTankKillMatrix({
      toHitInput: plainInput,
      attacker: manualAttacker({
        caliberMm: 75,
        barrel: 'short',
        ammo: 'AP',
        apTk: 12,
      }),
      attackerUnit: plain,
      targetUnit: target,
      ammo: 'AP',
      range: 13,
    })
    expect(
      matrixCell(explicitAttackerOverride, 'front', 'hull').toKill?.lookup,
    ).toMatchObject({ basicTk: 12, exceptionId: 'ap-tk-override' })
  })

  it('weights any-aspect results by Original coloured/white dice pairs', () => {
    const target = pz4hUnit()
    const conditions = defaultConditions()
    const range = 13
    const manualProfile = {
      attackerId: null,
      caliberMm: 75,
      barrel: 'long' as const,
      gunType: 't' as const,
      stabilized: false,
      weaponKind: 'gun' as const,
      ammo: 'AP' as const,
      thColor: 'black' as const,
    }
    const toHitInput: TankToHitInput = {
      profile: manualProfile,
      targetType: 'vehicle',
      targetSize: 0,
      range,
      conditions,
    }
    const result = calculateTankKillMatrix({
      toHitInput,
      targetUnit: target,
      ammo: 'AP',
      range,
      conditions,
    })
    expect(result.available).toBe(true)
    expect(result.hitPairCounts).toEqual({ total: 30, hull: 17, turret: 13 })

    const frontHull = matrixCell(result, 'front', 'hull')
    const frontTurret = matrixCell(result, 'front', 'turret')
    expect(frontHull.finalTk).toBe(9)
    expect(frontTurret.finalTk).toBe(11)
    expect(frontHull.conditionalKillProbability).toBeCloseTo(26 / 36, 10)
    expect(frontTurret.conditionalKillProbability).toBeCloseTo(33 / 36, 10)
    expect(frontHull.perShotKillProbability).toBeCloseTo((30 / 36) * (26 / 36), 10)
    expect(frontTurret.perShotKillProbability).toBeCloseTo((30 / 36) * (33 / 36), 10)

    const frontAny = matrixFacing(result, 'front').anyAspect
    const expectedConditional = (17 * (26 / 36) + 13 * (33 / 36)) / 30
    expect(frontAny.conditionalKillProbability).toBeCloseTo(expectedConditional, 10)
    expect(frontAny.perShotKillProbability).toBeCloseTo(871 / 1296, 10)
    expect(frontAny.hitPairCounts).toEqual({ total: 30, hull: 17, turret: 13 })

    expect(matrixCell(result, 'side', 'hull').finalTk).toBe(14)
    expect(matrixCell(result, 'side', 'turret').finalTk).toBe(13)
    expect(matrixCell(result, 'rear', 'hull').finalTk).toBe(15)
    expect(matrixCell(result, 'rear', 'turret').finalTk).toBe(14)
    expect(matrixFacing(result, 'side').anyAspect.perShotKillProbability).toBeCloseTo(
      (30 / 36) * (35 / 36),
      10,
    )
  })

  it('handles Hull Down by making hull cells unavailable and using turret pairs only', () => {
    const attacker = pz4hUnit()
    const target = t34m43Unit()
    const conditions = defaultConditions({ hullDown: true })
    const toHitInput = buildToHitInputFor(attacker, target, 13, conditions)
    const toHit = calculateTankToHit(toHitInput)
    expect(toHit.available).toBe(true)
    expect(toHit.hitPairCounts).toEqual({ total: 30, hull: 17, turret: 13 })

    const result = calculateTankKillMatrix({
      toHitInput,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range: 13,
    })
    expect(result.available).toBe(true)
    expect(result.hullDown).toBe(true)
    expect(result.hitProbability).toBe(13 / 36)
    expect(result.hitPairCounts).toEqual({ total: 13, hull: 0, turret: 13 })

    for (const facing of ['front', 'side', 'rear'] as const) {
      const hull = matrixCell(result, facing, 'hull')
      expect(hull.available).toBe(false)
      expect(hull.unavailableReason).toMatch(/Hull Down/i)
      expect(hull.conditionalKillProbability).toBeNull()
      expect(hull.perShotKillProbability).toBeNull()
      expect(hull.thresholds).toBeNull()

      const turret = matrixCell(result, facing, 'turret')
      expect(turret.available).toBe(true)
      expect(turret.hitPairCount).toBe(13)
      const anyAspect = matrixFacing(result, facing).anyAspect
      expect(anyAspect.available).toBe(true)
      expect(anyAspect.hitPairCounts).toEqual({ total: 13, hull: 0, turret: 13 })
      expect(anyAspect.conditionalKillProbability).toBeCloseTo(
        turret.conditionalKillProbability ?? Number.NaN,
        10,
      )
      expect(anyAspect.perShotKillProbability).toBeCloseTo(
        (13 / 36) * (turret.conditionalKillProbability ?? Number.NaN),
        10,
      )
    }
    const frontTurret = matrixCell(result, 'front', 'turret')
    expect(frontTurret.perShotKillProbability).toBeCloseTo((13 / 36) * (10 / 36), 10)
    expect(matrixFacing(result, 'front').anyAspect.perShotKillProbability).toBeCloseTo(
      (13 / 36) * (10 / 36),
      10,
    )
  })

  it('accepts a precomputed To Hit result and explicit hullDown conditions', () => {
    const attacker = pz4hUnit()
    const target = t34m43Unit()
    const conditions = defaultConditions({ hullDown: true })
    const toHitInput = buildToHitInputFor(attacker, target, 13, conditions)
    const toHit = calculateTankToHit(toHitInput)

    const result = calculateTankKillMatrix({
      toHitResult: toHit,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range: 13,
      conditions,
    })
    expect(result.available).toBe(true)
    expect(result.toHit).toBe(toHit)
    expect(result.hitPairCounts).toEqual({ total: 13, hull: 0, turret: 13 })
    expect(matrixCell(result, 'front', 'hull').available).toBe(false)
    expect(matrixCell(result, 'front', 'turret').perShotKillProbability).toBeCloseTo(
      (13 / 36) * (10 / 36),
      10,
    )
  })

  it('returns structured unsupported states instead of fake matrix numbers', () => {
    const attacker = pz4hUnit()
    const target = t34m43Unit()
    const conditions = defaultConditions()
    const toHitInput = buildToHitInputFor(attacker, target, 13, conditions)

    const mg = vehicleUnit('mg-tank', {
      name: 'MG Tank',
      nation: 'us',
      type: 'LT',
      target_size: makeTargetSize(0),
      armor: makeArmor({
        frontHull: 2,
        frontTurret: 2,
        sideHull: 1,
        sideTurret: 1,
        rearHull: 1,
        rearTurret: 1,
      }),
      weapon: makeWeapon({
        display: 'CMG',
        caliber_mm: null,
        barrel: null,
        kind: 'mg',
      }),
    })
    const mgInput = buildToHitInputFor(mg, target, 5, conditions)
    const noGun = calculateTankKillMatrix({
      toHitInput: mgInput,
      attackerUnit: mg,
      targetUnit: target,
      ammo: 'AP',
      range: 5,
    })
    expect(noGun.available).toBe(false)
    expect(noGun.reasonCode).toBe('weapon-unusable')
    expect(noGun.reason).toMatch(/machine gun/i)
    expect(noGun.cells).toEqual([])
    expect(noGun.facings).toEqual([])

    const heAmmo = calculateTankKillMatrix({
      toHitInput,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'HE',
      range: 13,
    })
    expect(heAmmo.available).toBe(false)
    expect(heAmmo.reasonCode).toBe('unsupported-ammo')
    expect(heAmmo.cells).toEqual([])

    const unavailableAmmo = calculateTankKillMatrix({
      toHitInput,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'HEAT',
      range: 13,
    })
    expect(unavailableAmmo.available).toBe(false)
    expect(unavailableAmmo.reasonCode).toBe('ammo-unavailable')

    const ordnance = ordnanceUnit('at-gun', {
      name: '57mm AT Gun',
      nation: 'us',
      weapon: makeWeapon({
        display: '57L',
        caliber_mm: 57,
        barrel: 'long',
        mount: 'non_turreted',
        gun_type: 'nt'
      }),
      features: makeFeatures(),
    })
    const nonVehicleInput: TankToHitInput = {
      ...toHitInput,
      targetSize: 0,
    }
    const notVehicle = calculateTankKillMatrix({
      toHitInput: nonVehicleInput,
      attackerUnit: attacker,
      targetUnit: ordnance,
      ammo: 'AP',
      range: 13,
    })
    expect(notVehicle.available).toBe(false)
    expect(notVehicle.reasonCode).toBe('target-not-vehicle')
    expect(notVehicle.reason).toMatch(/vehicle/i)

    const missingTarget = calculateTankKillMatrix({
      toHitInput,
      attackerUnit: attacker,
      targetUnit: null,
      ammo: 'AP',
      range: 13,
    })
    expect(missingTarget.available).toBe(false)
    expect(missingTarget.reasonCode).toBe('target-missing')

    const missingToHitInput = calculateTankKillMatrix({
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range: 13,
      conditions,
    })
    expect(missingToHitInput.available).toBe(false)
    expect(missingToHitInput.reasonCode).toBe('to-hit-input-missing')

    const manualColorInput: TankToHitInput = {
      profile: {
        attackerId: null,
        caliberMm: 75,
        barrel: 'long',
        gunType: 't',
        stabilized: false,
        weaponKind: 'gun',
        ammo: 'AP',
        thColor: null,
      },
      targetType: 'vehicle',
      targetSize: 0,
      range: 13,
      conditions,
    }
    const requiresColor = calculateTankKillMatrix({
      toHitInput: manualColorInput,
      targetUnit: target,
      ammo: 'AP',
      range: 13,
    })
    expect(requiresColor.available).toBe(false)
    expect(requiresColor.reasonCode).toBe('to-hit-requires-color')
  })

  it('marks cells unavailable instead of faking numbers when Case D is NA', () => {
    const attacker = pz4hUnit()
    const target = t34m43Unit()
    const conditions = defaultConditions()
    const toHitInput = buildToHitInputFor(attacker, target, 79, conditions)
    const result = calculateTankKillMatrix({
      toHitInput,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range: 79,
    })
    expect(result.available).toBe(true)
    const frontHull = matrixCell(result, 'front', 'hull')
    expect(frontHull.available).toBe(false)
    expect(frontHull.unavailableReason).toMatch(/NA/i)
    expect(frontHull.conditionalKillProbability).toBeNull()
    expect(frontHull.perShotKillProbability).toBeNull()
    expect(matrixFacing(result, 'front').anyAspect.available).toBe(false)
  })
})

describe('calculateTankKillMatrix — To Hit exception consistency', () => {
  function exceptionAttacker(): AslUnit {
    return vehicleUnit('exception-attacker', {
      name: 'Long-Range Exponent Tank',
      nation: 'german',
      type: 'MT',
      target_size: makeTargetSize(0),
      armor: makeArmor(
        { frontHull: 8, frontTurret: 6, sideHull: 3, sideTurret: 4, rearHull: 3, rearTurret: 4 },
        { rawAf: '8/3', rawTa: '-F/+SR' },
      ),
      weapon: makeWeapon({ display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
      ammo: [makeAmmoEntry('APCR', {})],
      exceptions: [
        {
          subjects: ['range'],
          text: 'Special range rule applies to all attacks at this target.',
        },
      ],
    })
  }

  it('refuses matching exceptions through toHitInput and attacker/attackerUnit paths', () => {
    const attacker = exceptionAttacker()
    const target = t34m43Unit()
    const range = 13
    const conditions = defaultConditions()
    const unitProfile = buildAttackerProfileFromUnit(attacker, { ammo: 'AP' })
    const expectedWarning = calculateTankToHit({
      profile: unitProfile.profile,
      targetType: 'vehicle',
      targetSize: 0,
      range,
      conditions,
      thColorDerivation: unitProfile.thColorDerivation,
    }).warnings[0]
    expect(expectedWarning).toContain('Special range rule applies to all attacks at this target.')

    const unitInput = buildToHitInputFor(attacker, target, range, conditions, 'AP')
    const fromUnitInput = calculateTankKillMatrix({
      toHitInput: unitInput,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range,
    })
    expect(fromUnitInput.available).toBe(false)
    expect(fromUnitInput.reasonCode).toBe('to-hit-unavailable')
    expect(fromUnitInput.reason).toBe(expectedWarning)
    expect(fromUnitInput.toHit?.available).toBe(false)
    expect(fromUnitInput.warnings).toContain(expectedWarning)
    expect(fromUnitInput.toHit?.warnings).toContain(expectedWarning)
    expect(fromUnitInput.cells).toEqual([])
    expect(fromUnitInput.facings).toEqual([])

    const manualInput = buildToHitInputFor(attacker, target, range, conditions, 'AP')
    const plainInput: TankToHitInput = {
      ...manualInput,
      profile: {
        ...manualInput.profile,
        attackerId: null,
        exceptions: [],
        thColorOverride: null,
        unitFeatures: undefined,
        ammoTypes: undefined,
        lowAmmo: undefined,
      },
    }
    const fromAttackerUnit = calculateTankKillMatrix({
      toHitInput: plainInput,
      attacker: manualAttacker({ caliberMm: 75, barrel: 'long', ammo: 'AP' }),
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range,
    })
    expect(fromAttackerUnit.available).toBe(false)
    expect(fromAttackerUnit.reasonCode).toBe('to-hit-unavailable')
    expect(fromAttackerUnit.reason).toBe(expectedWarning)
    expect(fromAttackerUnit.toHit?.warnings).toContain(expectedWarning)

    const explicitAttacker = calculateTankKillMatrix({
      toHitInput: plainInput,
      attacker: {
        ...manualAttacker({ caliberMm: 75, barrel: 'long', ammo: 'AP' }),
        exceptions: attacker.exceptions,
      },
      targetUnit: target,
      ammo: 'AP',
      range,
    })
    expect(explicitAttacker.available).toBe(false)
    expect(explicitAttacker.reason).toBe(expectedWarning)

    const noToHitInput = calculateTankKillMatrix({
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range,
      conditions,
    })
    expect(noToHitInput.available).toBe(false)
    expect(noToHitInput.reasonCode).toBe('to-hit-unavailable')
    expect(noToHitInput.reason).toBe(expectedWarning)
    expect(noToHitInput.warnings).toContain(expectedWarning)
  })

  it('refuses matching exceptions when a precomputed available To Hit result is supplied', () => {
    const attacker = exceptionAttacker()
    const target = t34m43Unit()
    const range = 13
    const conditions = defaultConditions()
    const unitInput = buildToHitInputFor(attacker, target, range, conditions, 'AP')
    const plainInput: TankToHitInput = {
      ...unitInput,
      profile: {
        ...unitInput.profile,
        attackerId: null,
        exceptions: [],
        thColorOverride: null,
        unitFeatures: undefined,
        ammoTypes: undefined,
        lowAmmo: undefined,
      },
    }
    const precomputed = calculateTankToHit(plainInput)
    expect(precomputed.available).toBe(true)

    const expectedWarning = calculateTankToHit({
      ...unitInput,
      profile: buildAttackerProfileFromUnit(attacker, { ammo: 'AP' }).profile,
    }).warnings[0]

    const result = calculateTankKillMatrix({
      toHitResult: precomputed,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range,
      conditions,
    })
    expect(result.available).toBe(false)
    expect(result.reasonCode).toBe('to-hit-unavailable')
    expect(result.reason).toBe(expectedWarning)
    expect(result.toHit?.available).toBe(false)
    expect(result.warnings).toContain(expectedWarning)

    const fromRefusedResult = calculateTankKillMatrix({
      toHitResult: calculateTankToHit({
        profile: buildAttackerProfileFromUnit(attacker, { ammo: 'AP' }).profile,
        targetType: 'vehicle',
        targetSize: 0,
        range,
        conditions,
      }),
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range,
      conditions,
    })
    expect(fromRefusedResult.available).toBe(false)
    expect(fromRefusedResult.reasonCode).toBe('to-hit-unavailable')
    expect(fromRefusedResult.reason).toBe(expectedWarning)
    expect(fromRefusedResult.warnings).toContain(expectedWarning)
  })

  it('refuses matching target armor exceptions consistently with the To Hit engine', () => {
    const attacker = pz4hUnit()
    const target = vehicleUnit('armored-target-exception', {
      name: 'Special Armor Target',
      nation: 'russian',
      type: 'MT',
      target_size: makeTargetSize(0),
      armor: makeArmor({
        frontHull: 11,
        frontTurret: 11,
        sideHull: 6,
        sideTurret: 6,
        rearHull: 6,
        rearTurret: 6,
      }),
      weapon: makeWeapon({ display: '76L', caliber_mm: 76, barrel: 'long', gun_type: 'st' }),
      exceptions: [
        {
          subjects: ['armor'],
          text: 'A TK DR on a turret hit is resolved as if against an unarmored target.',
        },
      ],
    })
    const range = 13
    const conditions = defaultConditions()
    const input = buildToHitInputFor(attacker, target, range, conditions, 'AP')
    const toHitWithTarget = calculateTankToHit({
      ...input,
      targetExceptions: target.exceptions,
    })
    expect(toHitWithTarget.available).toBe(false)
    const expectedWarning = toHitWithTarget.warnings[0]
    expect(expectedWarning).toContain('resolved as if against an unarmored target')

    const fromInput = calculateTankKillMatrix({
      toHitInput: input,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range,
      conditions,
    })
    expect(fromInput.available).toBe(false)
    expect(fromInput.reasonCode).toBe('to-hit-unavailable')
    expect(fromInput.reason).toBe(expectedWarning)
    expect(fromInput.warnings).toContain(expectedWarning)

    const precomputed = calculateTankToHit(input)
    expect(precomputed.available).toBe(true)
    const fromPrecomputed = calculateTankKillMatrix({
      toHitResult: precomputed,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range,
      conditions,
    })
    expect(fromPrecomputed.available).toBe(false)
    expect(fromPrecomputed.reason).toBe(expectedWarning)
  })

  it('keeps unsupported standard matrices unchanged for unrelated exceptions', () => {
    const attacker = vehicleUnit('unrelated-matrix-attacker', {
      name: 'Normal Tank',
      nation: 'german',
      type: 'MT',
      target_size: makeTargetSize(0),
      armor: makeArmor(
        { frontHull: 8, frontTurret: 6, sideHull: 3, sideTurret: 4, rearHull: 3, rearTurret: 4 },
        { rawAf: '8/3', rawTa: '-F/+SR' },
      ),
      weapon: makeWeapon({ display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
      ammo: [makeAmmoEntry('APCR', {})],
      exceptions: [
        { subjects: ['rf'], text: 'RF is 1.4.' },
        { subjects: ['to_kill'], text: 'Make two TK DR.' },
      ],
    })
    const target = t34m43Unit()
    const conditions = defaultConditions()
    const input = buildToHitInputFor(attacker, target, 13, conditions, 'AP')
    const result = calculateTankKillMatrix({
      toHitInput: input,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range: 13,
    })
    expect(result.available).toBe(true)
    expect(result.cells).toHaveLength(6)
    expect(result.warnings).toEqual([])
  })

  it('propagates the C5/C6 other modifiers and bypass/Acquisition conflicts into matrix probabilities', async () => {
    const attacker = pz4hUnit()
    const target = t34m43Unit()
    const range = 13
    const conditions = defaultConditions({
      overstacked: true,
      spottedFire: true,
    })
    const input = buildToHitInputFor(attacker, target, range, conditions, 'AP')
    const result = calculateTankKillMatrix({
      toHitInput: input,
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range,
    })
    expect(result.available).toBe(true)
    expect(result.toHit?.drmTotal).toBe(3)
    expect(result.toHit?.finalTh).toBe(6)
    expect(result.toHit?.drmRows.map((row) => row.id)).toEqual([
      'overstacked',
      'spotted-fire',
    ])
    expect(result.hitProbability).toBe(15 / 36)
    const frontHull = matrixCell(result, 'front', 'hull')
    expect(frontHull.breakdown.toHit?.drmTotal).toBe(3)
    expect(frontHull.breakdown.toHit?.finalTh).toBe(6)
    expect(frontHull.perShotKillProbability).toBeCloseTo((15 / 36) * (10 / 36), 10)

    const bypass = calculateTankKillMatrix({
      toHitInput: buildToHitInputFor(
        attacker,
        target,
        range,
        defaultConditions({ bypassTcaEqual: true }),
        'AP',
      ),
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range,
    })
    expect(bypass.available).toBe(true)
    expect(bypass.toHit?.drmRows.map((row) => [row.id, row.amount])).toEqual([
      ['bypass-tca-equal', 1],
    ])
    expect(bypass.hitProbability).toBe(26 / 36)
    expect(matrixCell(bypass, 'front', 'hull').perShotKillProbability).toBeCloseTo(
      (26 / 36) * (10 / 36),
      10,
    )

    const conflict = calculateTankKillMatrix({
      toHitInput: buildToHitInputFor(
        attacker,
        target,
        range,
        defaultConditions({ acquired: '-1', bypassTcaEqual: true }),
        'AP',
      ),
      attackerUnit: attacker,
      targetUnit: target,
      ammo: 'AP',
      range,
    })
    expect(conflict.available).toBe(true)
    expect(conflict.toHit?.drmRows.map((row) => row.id)).toEqual(['case-n-acquired'])
    expect(conflict.toHit?.disabledCases).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: 'bypass-tca-equal' })]),
    )
    expect(conflict.hitProbability).toBe(33 / 36)
  })
})
