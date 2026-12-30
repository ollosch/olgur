import { describe, expect, it } from 'vitest'
import { vehicleTargetSizeWarning } from '@/tools/tank/lib/tankUi'
import {
  deriveUnitThColor,
  detailGroupsForUnit,
  exceptionsForDetailField,
  filterReferenceUnits,
  formatAmmo,
  formatArmor,
  formatExceptionSubject,
  formatFeatures,
  formatRf,
  formatTargetSize,
  formatUnitDates,
  manualThColorChoice,
  noteRefChipsForUnit,
  parseAslUnit,
  parseAslUnits,
  prepareAslRuleContent,
  referenceNations,
  stripHtml,
} from '@/tools/tank/lib/units'
import {
  datePoint,
  dateRange,
  makeAmmoEntry,
  makeArmor,
  makeFeatures,
  makeOrdnanceContent,
  makeTargetSize,
  makeVehicleContent,
  makeWeapon,
  unitDates,
} from './helpers/aslUnitFixtures'
import type { NormalizedOrdnance, NormalizedUnitContent, NormalizedVehicle } from '@/tools/tank/types'
import normalizedFixture from './fixtures/asl-normalized-units.json'
import type { GameDatum } from '@/types/domain'

function vehicle(
  content: Partial<NormalizedVehicle>,
  id = 'v1',
  name = content.name ?? 'Test Vehicle',
): GameDatum {
  return {
    id,
    module_id: 'core',
    type: 'vehicle',
    slug: id,
    name,
    content: makeVehicleContent({ ...content, name }) as unknown as Record<string, unknown>,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function ordnance(
  content: Partial<NormalizedOrdnance>,
  id = 'o1',
  name = content.name ?? 'Test Ordnance',
): GameDatum {
  return {
    id,
    module_id: 'core',
    type: 'ordnance',
    slug: id,
    name,
    content: makeOrdnanceContent({ ...content, name }) as unknown as Record<string, unknown>,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function expectNormalizedShape(content: Record<string, unknown>): void {
  expect(content).not.toHaveProperty('schema_version')
  expect(content).not.toHaveProperty('special_text')
  expect(content).not.toHaveProperty('notes')
  expect(content).not.toHaveProperty('dagger')
  expect(content).not.toHaveProperty('hlink')
  expect(content).not.toHaveProperty('directory')
  expect(content).not.toHaveProperty('size')
  expect(content).not.toHaveProperty('special_raw')
  expect(typeof content.slug).toBe('string')
  expect(content).toHaveProperty('counter_image')
  expect(['vehicle', 'ordnance']).toContain(content.kind)
  expect(['vehicle', 'ordnance'].indexOf(content.kind as string)).toBeGreaterThanOrEqual(0)
  expect(Object.keys(content).slice(0, 2)).toEqual(['id', 'kind'])
  const weapon = content.weapon as Record<string, unknown>
  expect(typeof weapon.display).toBe('string')
  expect(weapon.caliber_mm === null || typeof weapon.caliber_mm === 'number').toBe(true)
  expect(weapon.barrel === null || ['short', 'long', 'extra_long'].includes(weapon.barrel as string)).toBe(true)
  expect(typeof weapon.kind).toBe('string')
  expect(typeof weapon.no_ap).toBe('boolean')
  expect(typeof weapon.no_he).toBe('boolean')
  expect(typeof weapon.ft).toBe('boolean')
  expect(typeof weapon.ft_two_hex).toBe('boolean')
  expect(typeof weapon.optional).toBe('boolean')
  expect(typeof weapon.gun_type).toBe('string')
  expect(['t', 'st', 'rst', '1mt', 'nt']).toContain(weapon.gun_type)
  expect(weapon.mount === null || typeof weapon.mount === 'string').toBe(true)
  expect(typeof weapon.requires_bu).toBe('boolean')
  for (const forbidden of ['raw', 'usable', 'unusable_reason', 'stabilized', 'superscripts', 'unknown_tokens', 'requires_buttoned_up']) {
    expect(weapon).not.toHaveProperty(forbidden)
  }
  expect(Array.isArray(content.ammo)).toBe(true)
  for (const entry of content.ammo as Array<Record<string, unknown>>) {
    expect(entry).not.toHaveProperty('raw')
    expect(entry).not.toHaveProperty('display')
    expect(entry).not.toHaveProperty('sources')
    expect(entry).not.toHaveProperty('availability')
    expect(entry).not.toHaveProperty('footnote_markers')
    for (const schedule of entry.depletion as Array<Record<string, unknown>>) {
      expect(schedule).not.toHaveProperty('raw')
      expect(schedule).not.toHaveProperty('date_token')
    }
  }
  expect(Array.isArray(content.note_refs)).toBe(true)
  for (const ref of content.note_refs as Array<Record<string, unknown>>) {
    expect(ref).not.toHaveProperty('link')
  }
  expect(Array.isArray(content.exceptions)).toBe(true)
  for (const exception of content.exceptions as Array<Record<string, unknown>>) {
    expect(exception).not.toHaveProperty('fields')
    expect(Array.isArray(exception.subjects)).toBe(true)
  }
  const features = content.features as Record<string, unknown>
  for (const forbidden of [
    'low_ammo',
    'has_ife',
    'ife_breakdown',
    'portage_points',
    'portage_points_dismounted',
    'rule_tokens',
    'unknown_tokens',
  ]) {
    expect(features).not.toHaveProperty(forbidden)
  }
  expect(content).not.toHaveProperty('x')
  expect(content.ife === null || typeof content.ife === 'number').toBe(true)
  const hardwareViolations: string[] = []
  if (content.kind === 'vehicle') {
    const vehicle = content as Record<string, unknown>
    const machineGuns = vehicle.machine_guns as Record<string, unknown>
    for (const key of ['bmg', 'cmg', 'aamg']) {
      const mg = machineGuns[key] as Record<string, unknown> | null
      if (mg === null) continue
      if (Object.keys(mg).length === 0) hardwareViolations.push(`${key}: empty MG`)
      for (const forbidden of ['display', 'value', 'rear', 'superscripts', 'unknown_tokens']) {
        if (forbidden in mg) hardwareViolations.push(`${key}: forbidden ${forbidden}`)
      }
      if (!Object.keys(mg).every((field) => ['fp', 'optional', 'rear_fp', 'rear_optional', 'markers'].includes(field))) {
        hardwareViolations.push(`${key}: unexpected MG key`)
      }
      if ('fp' in mg && typeof mg.fp !== 'string') hardwareViolations.push(`${key}: fp type`)
      if ('rear_fp' in mg && typeof mg.rear_fp !== 'number') hardwareViolations.push(`${key}: rear_fp type`)
      if ('markers' in mg && !Array.isArray(mg.markers)) hardwareViolations.push(`${key}: markers type`)
    }
    const smoke = vehicle.smoke_dispensers as Record<string, Record<string, unknown> | null>
    for (const key of ['discharger', 'mortar', 'pots', 'close_defense']) {
      const usage = smoke[key]
      if (usage === null || usage === undefined) continue
      for (const required of ['usage', 'from', 'to']) {
        if (!(required in usage)) hardwareViolations.push(`${key}: missing ${required}`)
      }
      for (const forbidden of ['raw', 'availability_start', 'onward', 'unknown_tokens']) {
        if (forbidden in usage) hardwareViolations.push(`${key}: forbidden ${forbidden}`)
      }
    }
    const movement = vehicle.movement as Record<string, unknown>
    if (
      Object.keys(movement).sort().join(',') !==
      'amphibious_mp,as_truck,ground_pressure,mp,red_mp'
    ) {
      hardwareViolations.push('movement keys')
    }
    if (!['low', 'normal', 'high'].includes(movement.ground_pressure as string)) {
      hardwareViolations.push('ground_pressure value')
    }
    const crew = vehicle.crew as Record<string, unknown>
    if (Object.keys(crew).sort().join(',') !== 'brew_up,passenger_only_cs,survival') {
      hardwareViolations.push('crew keys')
    }
    const breakdown = vehicle.breakdown as Record<string, unknown>
    for (const required of ['b', 'x', 'r']) {
      if (!(required in breakdown)) hardwareViolations.push(`breakdown missing ${required}`)
    }
    const towing = vehicle.towing_number as Record<string, unknown> | null
    if (towing !== null && Object.keys(towing).sort().join(',') !== 'from,to,value') {
      hardwareViolations.push('towing_number keys')
    }
  } else {
    const breakdown = (content as Record<string, unknown>).breakdown as Record<string, unknown>
    for (const required of ['b', 'x', 'r']) {
      if (!(required in breakdown)) hardwareViolations.push(`breakdown missing ${required}`)
    }
  }
  const breakdownRecord = (content as Record<string, unknown>).breakdown as Record<string, unknown>
  for (const forbidden of ['number', 'flame']) {
    if (forbidden in breakdownRecord) hardwareViolations.push(`breakdown forbidden ${forbidden}`)
  }
  expect(hardwareViolations).toEqual([])
  const emptyFeatureKeys = Object.entries(features)
    .filter(
      ([, value]) =>
        value === false ||
        value === null ||
        (Array.isArray(value) && value.length === 0) ||
        (typeof value === 'string' && value.length === 0),
    )
    .map(([key]) => key)
  expect(emptyFeatureKeys).toEqual([])
  const dates = content.dates as Record<string, unknown>
  expect(dates).toHaveProperty('start')
  expect(dates).toHaveProperty('end')
  for (const forbidden of ['raw', 'nonstandard', 'issue']) {
    expect(dates).not.toHaveProperty(forbidden)
  }
  const rf = content.rf as Record<string, unknown> | null
  const rfValid =
    rf === null ||
    (typeof rf.from === 'number' && (rf.to === null || typeof rf.to === 'number'))
  expect(rfValid).toBe(true)
  expect(content).toHaveProperty('rf_notes')
  expect(typeof content.target_size === 'number' || content.target_size === null).toBe(true)
}

describe('ASL unit parsing and normalized schema', () => {
  it('parses a representative normalized vehicle record directly', () => {
    const datum = vehicle(
      {
        name: 'PzKpfw IB',
        type: 'Tt',
        counters: '6',
        dates: dateRange(1934, 1941),
        target_size: makeTargetSize(1),
        armor: makeArmor(
          { frontHull: 1, frontTurret: 1, sideHull: 1, sideTurret: 1, rearHull: 1, rearTurret: 1 },
          { rawAf: '1' },
        ),
        weapon: makeWeapon({
          display: 'CMG',
          caliber_mm: null,
          barrel: null,
          kind: 'mg',
          gun_type: 'st',
          requires_bu: true,
          mount: null
        }),
        features: makeFeatures(),
        note: 'First mass produced German tank.',
      },
      'v-ib',
      'PzKpfw IB',
    )

    const unit = parseAslUnit(datum)
    expect(unit).not.toBeNull()
    if (!unit || unit.kind !== 'vehicle') return
    expect(unit.name).toBe('PzKpfw IB')
    expect(unit.nation).toBe('german')
    expect(unit.type).toBe('Tt')
    expect(unit.dates.start).toEqual(datePoint(1934))
    expect(unit.dates.end).toEqual(datePoint(1941))
    expect(unit.targetSize).toMatchObject({ value: 1, name: 'Large', nonstandard: false })
    expect(unit.weaponProfile).toMatchObject({
      kind: 'mg',
      usable: false,
      isMg: true,
      isGun: false,
      barrel: null,
      gunType: 'st',
      requiresButtonedUp: true,
    })
    expect(unit.weaponProfile.unusableReason).toContain('machine gun')
    expect(unit.armor.status).toBe('armored')
    expect(unit.armor.cells.front.hull).toEqual({
      af: 1,
      unarmored: false,
      partialUnarmored: false,
    })
    expectNormalizedShape(datum.content as Record<string, unknown>)
  })

  it('maps normalized slug and counter_image, and handles absent/null fields safely', () => {
    const withImage = parseAslUnit(
      vehicle(
        {
          name: 'PzKpfw IB',
          slug: 'german_pzkpfw_ib',
          counter_image: 'german_pzkpfw_ib.png',
        },
        'v-ib',
      ),
    )!
    expect(withImage.slug).toBe('german_pzkpfw_ib')
    expect(withImage.counterImage).toBe('german_pzkpfw_ib.png')

    const ordnanceWithoutImage = parseAslUnit(
      ordnance(
        {
          name: 'M1 57mm AT Gun',
          slug: 'us_m1_57mm_at_gun',
          counter_image: null,
        },
        'o-at',
      ),
    )!
    expect(ordnanceWithoutImage.slug).toBe('us_m1_57mm_at_gun')
    expect(ordnanceWithoutImage.counterImage).toBeNull()

    const absent = vehicle({ name: 'Legacy Unit' }, 'v-legacy')
    const absentContent = { ...(absent.content as Record<string, unknown>) }
    delete absentContent.slug
    delete absentContent.counter_image
    absent.content = absentContent
    const fallback = parseAslUnit(absent)!
    expect(fallback.slug).toBe('v-legacy')
    expect(fallback.counterImage).toBeNull()

    const empty = parseAslUnit(
      vehicle(
        {
          name: 'Empty Filename',
          slug: 'empty_filename',
          counter_image: '',
        },
        'v-empty',
      ),
    )!
    expect(empty.counterImage).toBeNull()
  })

  it('parses a representative normalized ordnance record with weapon restrictions', () => {
    const datum = ordnance(
      {
        name: '5cm leGrW 36',
        type: 'MTR',
        weapon: makeWeapon({
          display: '50*',
          caliber_mm: 50,
          barrel: 'short',
          no_ap: true,
          no_he: false,
          mount: 'non_turreted',
          gun_type: 'nt'
        }),
        features: makeFeatures({ portage_cost: 5 }),
        dates: dateRange(1936, 1945),
        target_size: makeTargetSize(null, ''),
      },
      'o-mtr',
      '5cm leGrW 36',
    )

    const unit = parseAslUnit(datum)
    expect(unit).not.toBeNull()
    if (!unit || unit.kind !== 'ordnance') throw new Error('expected ordnance unit')
    expect(unit.weaponProfile).toMatchObject({
      display: '50*',
      caliberMm: 50,
      barrel: 'short',
      noAp: true,
      noHe: false,
      usable: true,
      gunType: 'nt',
      mount: 'non_turreted',
    })
    expect(unit.weaponProfile.ammoAvailability).toEqual({
      AP: false,
      APCR: false,
      APDS: false,
      HEAT: false,
      HE: true,
      SMOKE: false,
    })
    expect(unit.features.portageCost).toBe(5)
    expect(stripHtml("<span style='text-decoration:overline'>50*</span>")).toBe('50*')
    expectNormalizedShape(datum.content as Record<string, unknown>)
  })

  it('keeps structured per-ammo availability dates, depletion schedules, and unknown tokens', () => {
    const datum = ordnance(
      {
        name: 'M1 57mm AT Gun',
        ammo: [
          makeAmmoEntry('HE', {
            depletion: [
              {
                number: 7,
                start: datePoint(1943, 2),
                end: datePoint(1943, 12),
                onward: false,
                theater: null,
                unknown_tokens: []
              },
              {
                number: 8,
                start: datePoint(1944),
                end: null,
                onward: true,
                theater: null,
                unknown_tokens: []
              }
            ]
          }),
          makeAmmoEntry('CANISTER', {
            theater: 'PTO',
            depletion: [
              {
                number: 7,
                start: datePoint(1944),
                end: null,
                onward: true,
                theater: 'PTO',
                unknown_tokens: []
              }
            ]
          }),
          makeAmmoEntry('WP', {
            depletion: [
              {
                number: 6,
                start: null,
                end: null,
                onward: false,
                theater: null,
                unknown_tokens: ['B']
              }
            ],
            unknown_tokens: ['B']
          }),
        ],
      },
      'o-57',
      'M1 57mm AT Gun',
    )

    const unit = parseAslUnit(datum)
    if (!unit || unit.kind !== 'ordnance') throw new Error('expected ordnance')
    expect(unit.ammo.map((entry) => entry.type)).toEqual(['HE', 'CANISTER', 'WP'])
    expect(unit.ammo[0]?.depletion[0]).toMatchObject({
      number: 7,
      start: datePoint(1943, 2),
      end: datePoint(1943, 12),
      onward: false,
    })
    expect(unit.ammo[0]?.depletion[1]).toMatchObject({
      number: 8,
      start: datePoint(1944),
      end: null,
      onward: true,
    })
    expect(unit.ammo[1]?.theater).toBe('PTO')
    expect(unit.ammo[1]?.depletion[0]?.start).toEqual(datePoint(1944))
    expect(unit.ammo[2]?.depletion[0]?.unknownTokens).toEqual(['B'])
    expect(unit.ammo[2]?.unknownTokens).toEqual(['B'])
    expect(formatAmmo(unit.ammo)).toContain('HE: 7 Feb 1943 – Dec 1943')
    expect(formatAmmo(unit.ammo)).toContain('8 1944 – onward')
    expect(formatAmmo(unit.ammo)).toContain('(PTO)')
    expect(formatAmmo(unit.ammo)).toContain('unparsed: B')
    expect(formatAmmo(unit.ammo)).toBe(
      'HE: 7 Feb 1943 – Dec 1943; 8 1944 – onward; CANISTER (PTO): 7 1944 – onward (PTO); WP: 6 all dates [unparsed: B] [unparsed: B]',
    )
  })

  it('builds structured ammo details with separate depletion schedules, dates, theater, and unknown tokens', () => {
    const unit = parseAslUnit(
      ordnance(
        {
          name: 'M1 57mm AT Gun',
          ammo: [
            makeAmmoEntry('HE', {
              depletion: [
                {
                  number: 7,
                  start: datePoint(1943, 2),
                  end: datePoint(1943, 12),
                  onward: false,
                  theater: null,
                  unknown_tokens: [],
                },
                {
                  number: 8,
                  start: datePoint(1944),
                  end: null,
                  onward: true,
                  theater: null,
                  unknown_tokens: [],
                },
              ],
            }),
            makeAmmoEntry('CANISTER', {
              theater: 'PTO',
              depletion: [
                {
                  number: 7,
                  start: datePoint(1944),
                  end: null,
                  onward: true,
                  theater: 'PTO',
                  unknown_tokens: [],
                },
              ],
            }),
            makeAmmoEntry('WP', {
              depletion: [
                {
                  number: 6,
                  start: null,
                  end: null,
                  onward: false,
                  theater: null,
                  unknown_tokens: ['B'],
                },
              ],
              unknown_tokens: ['B'],
            }),
          ],
        },
        'o-ammo-structured',
      ),
    )!
    const ammo = detailGroupsForUnit(unit)
      .find((group) => group.id === 'weapon')
      ?.fields.find((field) => field.key === 'ammo')
    expect(ammo?.kind).toBe('ammo')
    expect(ammo?.ammo?.map((entry) => entry.type)).toEqual(['HE', 'CANISTER', 'WP'])
    expect(ammo?.ammo?.[0]?.schedules).toEqual([
      expect.objectContaining({
        number: 7,
        numberDisplay: '7',
        availability: 'Feb 1943 – Dec 1943',
        theater: null,
        unknownTokens: [],
      }),
      expect.objectContaining({
        number: 8,
        numberDisplay: '8',
        availability: '1944 – onward',
        theater: null,
        unknownTokens: [],
      }),
    ])
    expect(ammo?.ammo?.[0]?.accessibleLabel).toContain('HE')
    expect(ammo?.ammo?.[0]?.accessibleLabel).toContain('7')
    expect(ammo?.ammo?.[1]).toMatchObject({
      type: 'CANISTER',
      theater: 'PTO',
      schedules: [
        expect.objectContaining({
          numberDisplay: '7',
          availability: '1944 – onward',
          theater: 'PTO',
        }),
      ],
    })
    expect(ammo?.ammo?.[2]).toMatchObject({
      type: 'WP',
      unknownTokens: ['B'],
      schedules: [expect.objectContaining({ unknownTokens: ['B'] })],
    })
    expect(ammo?.display).not.toContain('|')
    expect(JSON.stringify(ammo?.ammo)).not.toContain('|')
  })

  it('normalizes sparse features without duplicate keys or token bags', () => {
    const unit = parseAslUnit(
      ordnance(
        {
          name: 'Machinecannon 20mm M-35',
          ife: 10,
          features: makeFeatures({
            qsu: true,
            limbered_fire: '20, 2 ROF',
            portage_cost: 5,
            portage_cost_dismounted: 3,
            gyrostabilizer: true,
            ap_tk: 12,
          }),
        },
        'o-features',
      ),
    )
    if (!unit || unit.kind !== 'ordnance') throw new Error('expected ordnance')
    expect(unit.features).toEqual({
      qsu: true,
      limberedFire: '20, 2 ROF',
      portageCost: 5,
      portageCostDismounted: 3,
      gyrostabilizer: true,
      apTk: 12,
    })
    expect(unit.ife).toBe(10)
    const display = formatFeatures(unit.features)
    expect(display).toContain('QSU')
    expect(display).not.toContain('IFE')
    expect(display).toContain('5PP (3PP dm)')
    expect(display).toContain('LF [20, 2 ROF]')
    expect(display).toContain('Gyrostabilizer')
    expect(display).toContain('AP TK# 12')
    expect(display).not.toContain('unparsed')

    const vehicleUnit = parseAslUnit(
      vehicle(
        {
          name: 'Gyro Tank',
          features: makeFeatures({ gyrostabilizer: true, portage_capacity: 9 }),
        },
        'v-gyro-features',
      ),
    )!
    expect(vehicleUnit.features).toEqual({ gyrostabilizer: true, portageCapacity: 9 })
    expect(formatFeatures(vehicleUnit.features)).toBe('Gyrostabilizer')
  })

  it('builds structured feature chips for sparse features, gyro, AP TK, and portage cost', () => {
    const unit = parseAslUnit(
      ordnance(
        {
          name: 'All Features',
          features: makeFeatures({
            qsu: true,
            rfnm: true,
            no_if: true,
            nm: true,
            h_d: true,
            no_gunshield: true,
            acq_na: true,
            crewed: true,
            apcr_only: true,
            uses_apcr_tk_table: true,
            towing_na: true,
            towing_risk: true,
            air_bursts_na: true,
            oba: true,
            no_oba: true,
            gyrostabilizer: true,
            ap_tk: 12,
            multiple_tk_dr: 2,
            portage_cost: 5,
            portage_cost_dismounted: 3,
            limbered_fire: 'x',
            towed: true,
            towed_from: datePoint(1944, 6),
          }),
        },
        'o-all-features',
      ),
    )!
    const features = detailGroupsForUnit(unit)
      .find((group) => group.id === 'weapon')
      ?.fields.find((field) => field.key === 'features')
    expect(features?.kind).toBe('features')
    expect(features?.featureChips?.map((chip) => chip.label)).toEqual([
      'QSU',
      'RFNM',
      'no IF',
      'NM',
      'h-d',
      'no Gunshield',
      'Acq. NA',
      'crewed',
      'APCR only',
      'uses APCR TK Table',
      'Towing NA',
      'Towing risk',
      'Air Bursts NA',
      'OBA',
      'no OBA',
      'Gyrostabilizer',
      'AP TK# 12',
      '2 TK DR',
      '5PP (3PP dm)',
      'LF [x]',
      'Towed from Jun 1944',
    ])
    expect(features?.featureChips?.every((chip) => chip.kind === 'flag')).toBe(true)
    expect(features?.display).toBe(features?.featureChips?.map((chip) => chip.label).join(', '))
  })

  it('maps usage windows: plain year closes at year end while + stays open-ended', () => {
    const unit = parseAslUnit(
      vehicle(
        {
          name: 'PzKpfw VIE (L)',
          smoke_dispensers: {
            discharger: {
              usage: 5,
              from: datePoint(1944),
              to: null,
            },
            mortar: null,
            pots: null,
            close_defense: {
              usage: 7,
              from: datePoint(1944),
              to: datePoint(1944, 12),
            },
          },
        },
        'v-tiger',
      ),
    )
    if (!unit || unit.kind !== 'vehicle') throw new Error('expected vehicle')
    expect(unit.smokeDispensers.discharger).toEqual({
      usage: 5,
      from: datePoint(1944),
      to: null,
    })
    expect(unit.smokeDispensers.closeDefense).toEqual({
      usage: 7,
      from: datePoint(1944),
      to: datePoint(1944, 12),
    })
    const groups = detailGroupsForUnit(unit)
    const sdField = groups
      .find((group) => group.id === 'armament')
      ?.fields.find((entry) => entry.key === 'sd')
    expect(sdField?.display).toBe('sD 5 from 1944')
    expect(sdField?.usage).toEqual({
      code: 'sD',
      usageDisplay: '5',
      availabilityLabel: 'from 1944',
    })
    const snField = groups
      .find((group) => group.id === 'armament')
      ?.fields.find((entry) => entry.key === 'sn')
    expect(snField?.display).toBe('sN 7 from 1944 to Dec 1944')
    expect(snField?.display).not.toContain('†')
    expect(snField?.kind).toBe('usage')
    expect(snField?.usage).toEqual({
      code: 'sN',
      usageDisplay: '7',
      availabilityLabel: 'from 1944 to Dec 1944',
    })
  })

  it('keeps MG multiplicity and alternate expressions as fp strings', () => {
    for (const [index, expression] of [
      '2x2',
      '4x2',
      '6x2',
      '4 or 6',
      '2 or AAMG',
      '2 or CMG',
      '2 or 4',
    ].entries()) {
      const unit = parseAslUnit(
        vehicle(
          {
            name: `MG Expression ${index}`,
            machine_guns: {
              bmg: { fp: expression },
              cmg: null,
              aamg: null,
            },
          },
          `v-mg-expr-${index}`,
        ),
      )
      if (!unit || unit.kind !== 'vehicle') throw new Error('expected vehicle')
      expect(unit.machineGuns.bmg).toMatchObject({ fp: expression })
      const field = detailGroupsForUnit(unit)
        .find((group) => group.id === 'armament')
        ?.fields.find((entry) => entry.key === 'bmg')
      expect(field?.display).toBe(expression)
    }
  })

  it('parses canonical sparse machine guns, movement, crew, breakdown, IFE, and towing usage', () => {
    const unit = parseAslUnit(
      vehicle(
        {
          name: 'Hardware Tank',
          ife: 12,
          machine_guns: {
            bmg: { fp: '2', optional: true, markers: ['dagger', '2'] },
            cmg: { fp: '4', optional: true, rear_fp: 2, rear_optional: true },
            aamg: { rear_fp: 2 },
          },
          smoke_dispensers: {
            discharger: { usage: 0, from: null, to: null },
            mortar: null,
            pots: null,
            close_defense: { usage: 7, from: datePoint(1944), to: datePoint(1944, 12) },
          },
          movement: {
            mp: 12,
            ground_pressure: 'high',
            red_mp: true,
            as_truck: true,
            amphibious_mp: 3,
          },
          crew: { survival: 0, brew_up: true, passenger_only_cs: true },
          breakdown: { b: 11, x: 12, r: 2, low_ammo: true, for_flamethrower: true },
          towing_number: { value: 10, from: datePoint(1944), to: null },
        },
        'v-hardware',
      ),
    )
    if (!unit || unit.kind !== 'vehicle') throw new Error('expected vehicle')
    expect(unit.ife).toBe(12)
    expect(unit.machineGuns.bmg).toEqual({
      fp: '2',
      optional: true,
      rearFp: null,
      rearOptional: false,
      markers: ['dagger', '2'],
    })
    expect(unit.machineGuns.cmg).toEqual({
      fp: '4',
      optional: true,
      rearFp: 2,
      rearOptional: true,
      markers: [],
    })
    expect(unit.machineGuns.aamg).toEqual({
      fp: null,
      optional: false,
      rearFp: 2,
      rearOptional: false,
      markers: [],
    })
    expect(unit.movement).toEqual({
      mp: 12,
      groundPressure: 'high',
      redMp: true,
      asTruck: true,
      amphibiousMp: 3,
    })
    expect(unit.crew).toEqual({
      survival: 0,
      brewUp: true,
      passengerOnlyCs: true,
    })
    expect(unit.breakdown).toEqual({
      b: 11,
      x: 12,
      r: 2,
      lowAmmo: true,
      forFlamethrower: true,
    })
    expect(unit.towingNumber).toEqual({
      value: 10,
      from: datePoint(1944),
      to: null,
    })
    const groups = detailGroupsForUnit(unit)
    const armament = Object.fromEntries(
      groups.find((group) => group.id === 'armament')!.fields.map((field) => [field.key, field]),
    )
    expect(armament.bmg?.display).toBe('2 (optional, markers: dagger, 2)')
    expect(armament.cmg?.display).toBe('4 OptR2 (optional)')
    expect(armament.aamg?.display).toBe('R2')
    expect(armament.b?.display).toBe('11 (Low Ammo, Flamethrower)')
    expect(armament.x?.display).toBe('12')
    expect(armament.r?.display).toBe('R2')
    expect(armament.ife?.display).toBe('12')
    expect(armament.sd?.display).toBe('sD 0')
    expect(armament.sn?.display).toBe('sN 7 from 1944 to Dec 1944')

    const movement = Object.fromEntries(
      groups.find((group) => group.id === 'movement')!.fields.map((field) => [field.key, field]),
    )
    expect(movement.mp?.display).toBe('12')
    expect(movement.gp?.display).toBe('High')
    expect(movement.red_mp?.display).toBe('Yes')
    expect(movement.as_truck?.display).toBe('Yes')
    expect(movement.amphibious_mp?.display).toBe('3')
    expect(movement.cs?.display).toBe('0')
    expect(movement.brew_up?.display).toBe('Yes')
    expect(movement.passenger_only_cs?.display).toBe('Yes')
    expect(movement.t?.display).toBe('10 from 1944')
  })

  it('handles empty and defensive input without throwing', () => {
    expect(stripHtml(null)).toBe('')
    expect(parseAslUnit({ ...vehicle({}), type: 'table' })).toBeNull()
  })

  it('marks non-numeric main armaments unusable with clear reasons', () => {
    const cases: Array<[string, string]> = [
      ['', 'other'],
      ['CMG', 'mg'],
      ['BMG', 'mg'],
      ['AAMG', 'mg'],
      ['MG', 'mg'],
      ['ATR', 'atr'],
      ['DC[16]', 'dc'],
    ]

    for (const [ma, kind] of cases) {
      const unit = parseAslUnit(
        vehicle(
          {
            name: 'Odd',
            weapon: makeWeapon({
              display: ma,
              caliber_mm: null,
              barrel: null,
              kind: kind as NormalizedVehicle['weapon']['kind'],
            }),
          },
          `v-${ma || 'blank'}`,
        ),
      )
      expect(unit?.weaponProfile.usable).toBe(false)
      expect(unit?.weaponProfile.caliberMm).toBeNull()
      expect(unit?.weaponProfile.isGun).toBe(false)
    }
  })

  it('derives ammo availability from normalized ammo entries and no-AP/no-HE flags', () => {
    const apcr = parseAslUnit(
      vehicle(
        {
          name: 'APCR',
          ammo: [makeAmmoEntry('APCR', { })],
          weapon: makeWeapon({ caliber_mm: 75, barrel: 'long' }),
        },
        'v1',
      ),
    )
    expect(apcr?.weaponProfile.ammoAvailability).toEqual({
      AP: true,
      APCR: true,
      APDS: false,
      HEAT: false,
      HE: true,
      SMOKE: false,
    })

    const all = parseAslUnit(
      ordnance(
        {
          name: 'All',
          ammo: [
            makeAmmoEntry('APDS'),
            makeAmmoEntry('HEAT'),
            makeAmmoEntry('SMOKE'),
          ],
          weapon: makeWeapon({ caliber_mm: 88, barrel: 'long' }),
        },
        'o1',
      ),
    )
    expect(all?.weaponProfile.ammoAvailability).toEqual({
      AP: true,
      APCR: false,
      APDS: true,
      HEAT: true,
      HE: true,
      SMOKE: true,
    })

    const noAp = parseAslUnit(
      vehicle(
        {
          name: 'NoAP',
          weapon: makeWeapon({ no_ap: true, no_he: true, caliber_mm: 75 }),
        },
        'v2',
      ),
    )
    expect(noAp?.weaponProfile.ammoAvailability.AP).toBe(false)
    expect(noAp?.weaponProfile.ammoAvailability.HE).toBe(false)

    const apcrOnly = parseAslUnit(
      ordnance(
        {
          name: 'APCR only',
          features: makeFeatures({ apcr_only: true }),
          ammo: [makeAmmoEntry('APCR')],
        },
        'o3',
      ),
    )
    expect(apcrOnly?.weaponProfile.ammoAvailability.AP).toBe(false)
    expect(apcrOnly?.weaponProfile.ammoAvailability.APCR).toBe(true)
  })

  it('represents armored, unarmored, partial /u and /uT armor cells explicitly', () => {
    const armored = parseAslUnit(
      vehicle(
        {
          name: 'PzKpfw IVH',
          armor: makeArmor(
            {
              frontHull: 8,
              frontTurret: 6,
              sideHull: 3,
              sideTurret: 4,
              rearHull: 3,
              rearTurret: 4,
            },
            { rawAf: '8/3', rawTa: '-F/+SR' },
          ),
        },
        'v-pz',
      ),
    )
    if (!armored || armored.kind !== 'vehicle') throw new Error('expected vehicle')
    expect(armored.armor.status).toBe('armored')
    expect(armored.armor.cells.front.turret.af).toBe(6)
    expect(armored.armor.cells.side.turret.af).toBe(4)
    expect(formatArmor(armored.armor)).toContain('Front H8/T6')

    const unarmored = parseAslUnit(
      vehicle(
        {
          name: 'Jeep',
          armor: makeArmor(
            {
              frontHull: null,
              frontTurret: null,
              sideHull: null,
              sideTurret: null,
              rearHull: null,
              rearTurret: null,
            },
            { status: 'unarmored', rawAf: 'u' },
          ),
        },
        'v-u',
      ),
    )
    if (!unarmored || unarmored.kind !== 'vehicle') throw new Error('expected vehicle')
    expect(unarmored.armor).toMatchObject({
      status: 'unarmored',
      unarmored: true,
      partialUnarmored: false,
    })
    expect(unarmored.armor.cells.front.hull.unarmored).toBe(true)
    expect(formatArmor(unarmored.armor)).toBe('Unarmored')

    const partialU = parseAslUnit(
      vehicle(
        {
          name: 'SMV M41M',
          armor: makeArmor(
            {
              frontHull: 3,
              frontTurret: 4,
              sideHull: 3,
              sideTurret: 3,
              rearHull: null,
              rearTurret: null,
            },
            { status: 'partial', partialKind: 'u', rawAf: '3/3/u' },
          ),
        },
        'v-partial-u',
      ),
    )
    if (!partialU || partialU.kind !== 'vehicle') throw new Error('expected vehicle')
    expect(partialU.armor).toMatchObject({
      status: 'partial',
      partialUnarmored: true,
      partialTurretUnarmored: false,
      partialKind: 'u',
      unarmoredAspects: ['rear.hull', 'rear.turret'],
    })
    expect(partialU.armor.cells.rear.hull).toEqual({
      af: null,
      unarmored: true,
      partialUnarmored: true,
    })
    expect(partialU.armor.cells.rear.turret.unarmored).toBe(true)

    const partialUT = parseAslUnit(
      vehicle(
        {
          name: 'Marder III(t)H',
          armor: makeArmor(
            {
              frontHull: 4,
              frontTurret: 3,
              sideHull: 1,
              sideTurret: 1,
              rearHull: 1,
              rearTurret: null,
            },
            { status: 'partial', partialKind: 'uT', rawAf: '4/1/uT' },
          ),
        },
        'v-partial-ut',
      ),
    )
    if (!partialUT || partialUT.kind !== 'vehicle') throw new Error('expected vehicle')
    expect(partialUT.armor).toMatchObject({
      status: 'partial',
      partialUnarmored: true,
      partialTurretUnarmored: true,
      partialKind: 'uT',
      unarmoredAspects: ['rear.turret'],
    })
    expect(partialUT.armor.cells.rear.hull).toEqual({
      af: 1,
      unarmored: false,
      partialUnarmored: true,
    })
    expect(partialUT.armor.cells.rear.turret).toEqual({
      af: null,
      unarmored: true,
      partialUnarmored: true,
    })
  })

  it('builds a structured armor grid with armored, zero, unarmored, partial, and unsupported states', () => {
    const armorField = (unit: ReturnType<typeof parseAslUnit>) =>
      detailGroupsForUnit(unit!)
        .find((group) => group.id === 'armor-target')
        ?.fields.find((field) => field.key === 'armor')

    const armored = armorField(
      parseAslUnit(
        vehicle(
          {
            name: 'PzKpfw IVH',
            armor: makeArmor(
              {
                frontHull: 8,
                frontTurret: 8,
                sideHull: 3,
                sideTurret: 4,
                rearHull: 3,
                rearTurret: 4,
              },
              { rawAf: '8/3', rawTa: '-F/+SR' },
            ),
          },
          'v-grid-armored',
        ),
      ),
    )!
    expect(armored.kind).toBe('armor')
    expect(armored.armor?.columns.map((column) => column.label)).toEqual(['Front', 'Side', 'Rear'])
    expect(armored.armor?.rows.map((row) => row.label)).toEqual(['Hull', 'Turret'])
    expect(armored.armor?.statusLabel).toBe('Armored')
    expect(
      armored.armor?.rows.map((row) =>
        row.cells.map((cell) => ({ facing: cell.facing, state: cell.state, display: cell.display })),
      ),
    ).toEqual([
      [
        { facing: 'front', state: 'armored', display: '8' },
        { facing: 'side', state: 'armored', display: '3' },
        { facing: 'rear', state: 'armored', display: '3' },
      ],
      [
        { facing: 'front', state: 'armored', display: '8' },
        { facing: 'side', state: 'armored', display: '4' },
        { facing: 'rear', state: 'armored', display: '4' },
      ],
    ])
    expect(armored.armor?.rows[0]?.cells[0]?.accessibleLabel).toContain('Front hull')
    expect(armored.armor?.rows[1]?.cells[0]?.accessibleLabel).toContain('8')
    expect(armored.armor?.adjustments.map((adjustment) => adjustment.raw)).toEqual(['+SR'])

    const unarmored = armorField(
      parseAslUnit(
        vehicle(
          {
            name: 'Jeep',
            armor: makeArmor(
              {
                frontHull: null,
                frontTurret: null,
                sideHull: null,
                sideTurret: null,
                rearHull: null,
                rearTurret: null,
              },
              { status: 'unarmored', rawAf: 'u' },
            ),
          },
          'v-grid-unarmored',
        ),
      ),
    )!
    expect(unarmored.armor?.statusLabel).toBe('Unarmored')
    expect(
      unarmored.armor?.rows.flatMap((row) => row.cells.every((cell) => cell.state === 'unarmored')),
    ).toEqual([true, true])
    expect(unarmored.armor?.rows[0]?.cells[0]?.display).toBe('u')
    expect(unarmored.armor?.rows[0]?.cells[0]?.accessibleLabel).toContain('unarmored')

    const partial = armorField(
      parseAslUnit(
        vehicle(
          {
            name: 'Marder III(t)H',
            armor: makeArmor(
              {
                frontHull: 4,
                frontTurret: 3,
                sideHull: 1,
                sideTurret: 1,
                rearHull: 1,
                rearTurret: null,
              },
              { status: 'partial', partialKind: 'uT', rawAf: '4/1/uT' },
            ),
          },
          'v-grid-partial',
        ),
      ),
    )!
    expect(partial.armor?.statusLabel).toBe('Partial (uT)')
    expect(partial.armor?.partialSummary).toContain('Rear turret')
    expect(partial.armor?.rows[0]?.cells[0]?.state).toBe('armored')
    expect(partial.armor?.rows[1]?.cells[2]).toMatchObject({
      facing: 'rear',
      aspect: 'turret',
      state: 'partial-unarmored',
      display: 'u',
    })
    expect(partial.armor?.rows[1]?.cells[2]?.accessibleLabel).toContain('partially unarmored')


  })

  it('keeps target size as a plain number and flags nonstandard values without guessing', () => {
    const odd = parseAslUnit(
      vehicle(
        {
          name: 'Goliath',
          target_size: makeTargetSize(3, '3'),
        },
        'v-odd',
      ),
    )
    if (!odd || odd.kind !== 'vehicle') throw new Error('expected vehicle')
    expect(odd.targetSize).toEqual({ value: 3, name: null, nonstandard: true })
    expect(formatTargetSize(odd.targetSize)).toBe('+3 (non-standard)')
    expect(vehicleTargetSizeWarning(odd)).toContain('non-standard')
    expect(formatTargetSize({ value: null, name: null, nonstandard: false })).toBe('Not listed')
  })

  it('derives target size names -2..+2 from canonical values and preserves zero values', () => {
    const derived = [-2, -1, 0, 1, 2]
    const parsed = derived.map((value) => {
      const unit = parseAslUnit(vehicle({ target_size: makeTargetSize(value) }))
      if (!unit || unit.kind !== 'vehicle') throw new Error('expected vehicle')
      return unit.targetSize
    })
    expect(parsed.map((size) => size.name)).toEqual([
      'Very Small',
      'Small',
      'Average',
      'Large',
      'Very Large',
    ])
    expect(parsed.map((size) => size.value)).toEqual(derived)
    expect(parsed.every((size) => size.nonstandard === false)).toBe(true)

    const nonstandardUnit = parseAslUnit(
      vehicle({ target_size: makeTargetSize(3, '3') }),
    )
    if (!nonstandardUnit || nonstandardUnit.kind !== 'vehicle') throw new Error('expected vehicle')
    const nonstandard = nonstandardUnit.targetSize
    expect(nonstandard).toMatchObject({ value: 3, name: null, nonstandard: true })
    expect(formatTargetSize(nonstandard)).toBe('+3 (non-standard)')
  })

  it('derives TH colours from normalized dates and nationality hints', () => {
    const german = parseAslUnit(
      vehicle({ nation: 'german', name: 'Panther', dates: dateRange(1943, 1945) }, 'v-panther'),
    )!
    expect(deriveUnitThColor(german)).toMatchObject({
      color: 'black',
      verifyNote: 'Verify A.25 TH-colour rules for this unit.',
    })
    expect(deriveUnitThColor(german, { targetType: 'area' })).toMatchObject({
      color: 'red',
      verifyNote: null,
    })
    expect(deriveUnitThColor(german, { captured: true })).toMatchObject({
      color: 'red',
      verifyNote: null,
    })

    const mg = parseAslUnit(
      vehicle(
        {
          nation: 'german',
          name: 'Tankette',
          weapon: makeWeapon({  display: 'CMG', kind: 'mg', caliber_mm: null }),
        },
        'v-mg',
      ),
    )!
    expect(deriveUnitThColor(mg).color).toBe('black')
    expect(deriveUnitThColor(mg, { captured: true }).color).toBe('red')

    const italian = parseAslUnit(
      vehicle({ nation: 'italian', name: 'M13/40' }, 'v-it'),
    )!
    expect(deriveUnitThColor(italian)).toMatchObject({ color: 'red', verifyNote: null })

    const frenchVehicle = parseAslUnit(
      vehicle({ nation: 'french', name: 'R35' }, 'v-fr'),
    )!
    expect(deriveUnitThColor(frenchVehicle)).toMatchObject({ color: 'red', verifyNote: null })
    const frenchOrdnance = parseAslUnit(
      ordnance({ nation: 'french', name: 'Canon de 75' }, 'o-fr'),
    )!
    expect(deriveUnitThColor(frenchOrdnance)).toMatchObject({ color: 'black', verifyNote: null })

    const partisanNation = parseAslUnit(
      ordnance({ nation: 'partizan', name: '75mm Gun' }, 'o-part'),
    )!
    expect(deriveUnitThColor(partisanNation)).toMatchObject({ color: 'red', verifyNote: null })
  })

  it('consumes per-unit th_color overrides and red_before_1944 scenario dates', () => {
    const amDodge = parseAslUnit(
      vehicle(
        {
          nation: 'french',
          name: 'AM Dodge(a)',
          th_color: 'black',
          dates: dateRange(1941, 1942, 6),
        },
        'v-am-dodge',
      ),
    )!
    expect(amDodge.thColor).toBe('black')
    expect(deriveUnitThColor(amDodge)).toMatchObject({
      color: 'black',
      verifyNote: null,
    })
    expect(deriveUnitThColor(amDodge).reasons.join(' ')).toContain('override')
    expect(deriveUnitThColor(amDodge, { captured: true }).color).toBe('red')
    expect(deriveUnitThColor(amDodge, { targetType: 'area' }).color).toBe('red')

    const marmon = parseAslUnit(
      vehicle({ nation: 'british', name: 'Marmon-Herr. IIv', th_color: 'red' }, 'v-marmon'),
    )!
    expect(deriveUnitThColor(marmon)).toMatchObject({ color: 'red', verifyNote: null })

    const early = parseAslUnit(
      vehicle(
        {
          nation: 'british',
          name: 'Humber IV',
          th_color: 'red_before_1944',
          dates: dateRange(1943, 1943, 7),
        },
        'v-note-a-early',
      ),
    )!
    expect(deriveUnitThColor(early)).toMatchObject({ color: 'red', verifyNote: null })

    const late = parseAslUnit(
      vehicle(
        {
          nation: 'british',
          name: 'Humber IV',
          th_color: 'red_before_1944',
          dates: dateRange(1944, 1945, 7),
        },
        'v-note-a-late',
      ),
    )!
    expect(deriveUnitThColor(late)).toMatchObject({ color: 'black', verifyNote: null })

    const spanning = parseAslUnit(
      vehicle(
        {
          nation: 'british',
          name: 'Humber IV',
          th_color: 'red_before_1944',
          dates: dateRange(1943, 1945, 7),
        },
        'v-note-a-span',
      ),
    )!
    const spanResult = deriveUnitThColor(spanning)
    expect(spanResult.color).toBe('black')
    expect(spanResult.verifyNote).toContain('1944')

    const unknown = parseAslUnit(
      vehicle(
        {
          nation: 'british',
          name: 'Humber IV',
          th_color: 'red_before_1944',
          dates: unitDates(null, null, ''),
        },
        'v-note-a-unknown',
      ),
    )!
    const unknownResult = deriveUnitThColor(unknown)
    expect(unknownResult.color).toBe('black')
    expect(unknownResult.verifyNote).toContain('unit dates were not resolved')
  })

  it('derives U.S. / (a) TH colours from start and end dates and asks for verification when they span 1944', () => {
    const earlyUs = parseAslUnit(
      vehicle({ nation: 'us', name: 'M3', dates: dateRange(1942, 1943, 8) }, 'v-us-early'),
    )!
    expect(deriveUnitThColor(earlyUs)).toMatchObject({ color: 'red', verifyNote: null })

    const lateUs = parseAslUnit(
      vehicle({ nation: 'us', name: 'M24', dates: dateRange(1944, 1945, 12) }, 'v-us-late'),
    )!
    expect(deriveUnitThColor(lateUs)).toMatchObject({ color: 'black', verifyNote: null })

    const spanning = parseAslUnit(
      vehicle({ nation: 'us', name: 'M4', dates: dateRange(1943, 1945, 7) }, 'v-us-span'),
    )!
    const spanResult = deriveUnitThColor(spanning)
    expect(spanResult.color).toBe('black')
    expect(spanResult.verifyNote).toContain('A.25.3.2')
    expect(spanResult.verifyNote).toContain('1944')

    const britishUsBuiltEarly = parseAslUnit(
      vehicle({ nation: 'british', name: 'Stuart III(a)', dates: dateRange(1941, 1943) }, 'v-a-early'),
    )!
    expect(deriveUnitThColor(britishUsBuiltEarly)).toMatchObject({ color: 'red', verifyNote: null })

    const britishUsBuiltLate = parseAslUnit(
      vehicle({ nation: 'british', name: 'Sherman IIA(a)', dates: dateRange(1944, 1945) }, 'v-a-late'),
    )!
    expect(deriveUnitThColor(britishUsBuiltLate)).toMatchObject({ color: 'black', verifyNote: null })

    const unknownDates = parseAslUnit(
      vehicle(
        { nation: 'us', name: 'Unknown Dates', dates: unitDates(null, null, '') },
        'v-us-unknown',
      ),
    )!
    expect(deriveUnitThColor(unknownDates).verifyNote).toContain('unit dates were not resolved')
  })

  it('consumes canonical barrel null, full gun types/requires_bu, unified target size, rf, and dates', () => {
    const fullGun = parseAslUnit(
      vehicle(
        {
          name: 'Full Gun Type',
          weapon: makeWeapon({
            display: '47',
            caliber_mm: 47,
            barrel: null,
            gun_type: '1mt',
            requires_bu: true,
          }),
          target_size: makeTargetSize(2),
          rf: { from: 1.4, to: 1.6 },
          dates: { start: datePoint(1941, 5), end: datePoint(1943, 11) },
        },
        'v-full-gun',
      ),
    )!
    expect(fullGun.weaponProfile).toMatchObject({
      barrel: null,
      gunType: '1mt',
      requiresButtonedUp: true,
      usable: true,
    })
    expect(fullGun.targetSize).toEqual({ value: 2, name: 'Very Large', nonstandard: false })
    expect(fullGun.rf).toEqual({ from: 1.4, to: 1.6 })
    expect(formatRf(fullGun.rf)).toBe('1.4-1.6')
    expect(formatRf({ from: 1.3, to: null })).toBe('1.3')
    expect(formatRf(null)).toBe('')
    expect(formatUnitDates(fullGun.dates)).toBe('May 1941 – Nov 1943')

    const ordnanceUnit = parseAslUnit(
      ordnance(
        {
          name: 'Target Size Gun',
          target_size: 1,
          weapon: makeWeapon({
            display: '57L',
            caliber_mm: 57,
            barrel: 'long',
            gun_type: 'nt',
          }),
        },
        'o-target-size',
      ),
    )!
    expect(ordnanceUnit.targetSize).toEqual({ value: 1, name: 'Large', nonstandard: false })
    expect(ordnanceUnit.weaponProfile.barrel).toBe('long')

    const rst = parseAslUnit(
      vehicle({
        name: 'RST',
        weapon: makeWeapon({ gun_type: 'rst', requires_bu: true }),
      }),
    )!
    expect(rst.weaponProfile.gunType).toBe('rst')
    expect(rst.weaponProfile.requiresButtonedUp).toBe(true)

    const noArmor = parseAslUnit(
      vehicle({ name: 'Unarmored', armor: { unarmored: true } }),
    )!
    if (noArmor.kind !== 'vehicle') throw new Error('expected vehicle')
    expect(noArmor.armor.status).toBe('unarmored')
    expect(formatArmor(noArmor.armor)).toBe('Unarmored')
  })

  it('requires an explicit colour for manual profiles', () => {
    expect(manualThColorChoice(null)).toEqual({ color: null, requiresChoice: true })
    expect(manualThColorChoice('black')).toEqual({ color: 'black', requiresChoice: false })
    expect(manualThColorChoice('red')).toEqual({ color: 'red', requiresChoice: false })
  })
})

describe('Reference helpers and detail groups', () => {
  const units = parseAslUnits(
    [
      vehicle({ nation: 'german', name: 'Tiger', type: 'MT' }, 'v-tiger'),
      vehicle({ nation: 'german', name: 'Big Tank', type: 'MT' }, 'v-big'),
      vehicle({ nation: 'russian', name: 'Tiger Killer', type: 'TD' }, 'v-killer'),
      vehicle({ nation: 'german', name: 'Super Tiger', type: 'HT' }, 'v-super'),
    ],
    [ordnance({ nation: 'us', name: 'Bazooka', type: 'ATR' }, 'o-baz')],
  )

  it('returns an empty default browse list, filters by type/nation, ranks name matches exact then prefix then contains, and ignores filters during search', () => {
    expect(units.map((unit) => unit.name)).toEqual([
      'Tiger',
      'Big Tank',
      'Tiger Killer',
      'Super Tiger',
      'Bazooka',
    ])
    expect(referenceNations(units)).toEqual(['german', 'russian', 'us'])

    expect(
      filterReferenceUnits(units, { query: '', typeFilter: null, nation: null }),
    ).toEqual([])

    expect(
      filterReferenceUnits(units, { query: '', typeFilter: 'vehicle', nation: null }).map(
        (unit) => unit.name,
      ),
    ).toEqual(['Big Tank', 'Super Tiger', 'Tiger', 'Tiger Killer'])

    expect(
      filterReferenceUnits(units, { query: '', typeFilter: 'ordnance', nation: null }).map(
        (unit) => unit.name,
      ),
    ).toEqual(['Bazooka'])

    expect(
      filterReferenceUnits(units, { query: '', typeFilter: null, nation: 'german' }).map(
        (unit) => unit.name,
      ),
    ).toEqual(['Big Tank', 'Super Tiger', 'Tiger'])

    expect(
      filterReferenceUnits(units, { query: 'TIGER', typeFilter: 'ordnance', nation: 'us' }).map(
        (unit) => unit.name,
      ),
    ).toEqual(['Tiger', 'Tiger Killer', 'Super Tiger'])

    expect(
      filterReferenceUnits(units, { query: 'tank', typeFilter: null, nation: 'german' }).map(
        (unit) => unit.name,
      ),
    ).toEqual(['Big Tank'])

    expect(
      filterReferenceUnits(units, { query: '', typeFilter: 'ordnance', nation: 'us' }).map(
        (unit) => unit.name,
      ),
    ).toEqual(['Bazooka'])
  })

  it('builds vehicle detail groups with named sizes, structured armor/ammo/features and hidden absent fields', () => {
    const tigerDatum = vehicle(
      {
        name: 'Tiger',
        type: 'MT',
        counters: '4',
        dates: dateRange(1942, 1945),
        target_size: makeTargetSize(2),
        armor: makeArmor(
          {
            frontHull: 11,
            frontTurret: 14,
            sideHull: 8,
            sideTurret: 11,
            rearHull: 8,
            rearTurret: 11,
          },
          { rawAf: '11/8', rawTa: '+FSR' },
        ),
        weapon: makeWeapon({  display: '88L', caliber_mm: 88, barrel: 'long' }),
        ammo: [
          makeAmmoEntry('APCR', {
            depletion: [
              {
                number: 5,
                start: datePoint(1942),
                end: datePoint(1942, 12),
                onward: false,
                theater: null,
                unknown_tokens: []
              }
            ]
          }),
        ],
        features: makeFeatures({ qsu: true }),
        movement: {
          mp: 14,
          ground_pressure: 'normal',
          red_mp: false,
          as_truck: false,
          amphibious_mp: null,
        },
        crew: { survival: 5, brew_up: false, passenger_only_cs: false },
        breakdown: { b: 11, x: null, r: null },
        rof: '1',
        note: 'A note.',
      },
      'v-tiger',
    )
    const tiger = parseAslUnit(tigerDatum)!
    const groups = detailGroupsForUnit(tiger)
    expect(groups.map((group) => group.title)).toEqual([
      'Armor/Target',
      'Armament',
      'Movement',
      'Metadata',
    ])
    expect(groups.map((group): string => group.id)).not.toContain('identity')
    const keysByGroup = Object.fromEntries(
      groups.map((group) => [group.id, group.fields.map((field) => field.key)]),
    )
    expect(keysByGroup['armor-target']).toEqual(['size', 'armor'])
    expect(keysByGroup.armament).toContain('weapon')
    expect(keysByGroup.armament).toContain('ammo')
    expect(keysByGroup.armament).toContain('features')
    expect(keysByGroup.armament).not.toContain('sa')
    expect(keysByGroup.armament).not.toContain('x')
    expect(keysByGroup.armament).not.toContain('ife')
    expect(keysByGroup.movement).toEqual(['mp', 'gp', 'cs'])
    expect(keysByGroup.metadata).toEqual(['counters', 'dates', 'bpv', 'rf'])
    expect(groups.find((group) => group.id === 'metadata')?.collapsedByDefault).toBe(true)
    expect(groups.find((group) => group.id === 'metadata')?.fields.map((field) => field.key)).not.toContain('rf_notes')

    const sizeField = groups
      .find((group) => group.id === 'armor-target')
      ?.fields.find((field) => field.key === 'size')
    expect(sizeField?.display).toBe('Very Large (+2)')
    const ammoField = groups
      .find((group) => group.id === 'armament')
      ?.fields.find((field) => field.key === 'ammo')
    expect(ammoField?.display).toContain('APCR: 5 1942 – Dec 1942')
    const featuresField = groups
      .find((group) => group.id === 'armament')
      ?.fields.find((field) => field.key === 'features')
    expect(featuresField?.display).toBe('QSU')
    expect(tiger.note).toBe('A note.')
  })

  it('shows meaningful zero armor/size values and hides absent optional ordnance fields', () => {
    const zeroArmor = parseAslUnit(
      vehicle(
        {
          name: 'Zero armor',
          target_size: makeTargetSize(0),
          armor: makeArmor({
            frontHull: 0,
            frontTurret: 0,
            sideHull: 0,
            sideTurret: 0,
            rearHull: 0,
            rearTurret: 0,
          }),
          breakdown: { b: null, x: null, r: null },
          rof: null,
          counters: null,
          bpv: null,
          rf: null,
          rf_notes: null,
          dates: unitDates(null, null, ''),
          secondary_weapon: null,
          ammo: [],
          features: makeFeatures(),
          note: null,
        },
        'v-zero',
      ),
    )!
    const zeroGroups = detailGroupsForUnit(zeroArmor)
    expect(
      zeroGroups
        .find((group) => group.id === 'armor-target')
        ?.fields.find((field) => field.key === 'size')?.display,
    ).toBe('Average (0)')
    expect(zeroGroups.find((group) => group.id === 'metadata')).toBeUndefined()
    expect(noteRefChipsForUnit(zeroArmor)).toEqual([])
    expect(zeroGroups.find((group) => group.id === 'armament')?.fields.map((field) => field.key)).toEqual([
      'weapon',
    ])

    const bazooka = parseAslUnit(
      ordnance(
        {
          name: 'Bazooka',
          type: 'ATR',
          counters: '2',
          weapon: makeWeapon({
            display: '60*',
            caliber_mm: 60,
            barrel: 'short',
            no_ap: true,
            mount: 'non_turreted',
            gun_type: 'nt'
          }),
          rof: '2',
          breakdown: { b: 10, x: null, r: null },
          range: '1-4',
          manhandling: 8,
          target_size: makeTargetSize(null, ''),
          features: makeFeatures({ qsu: true }),
          ammo: [makeAmmoEntry('SMOKE')],
          note: 'Intro.',
          exceptions: [{ subjects: ['general'], text: 'Dagger note.' }],
          note_refs: [
            { rule: 'H.1.0.1', letter: null, superscripts: [], dagger: false, struck: false },
          ],
        },
        'o-baz',
      ),
    )!
    const ordGroups = detailGroupsForUnit(bazooka)
    expect(ordGroups.map((group) => group.title)).toEqual(['Weapon', 'Metadata'])
    expect(ordGroups.map((group): string => group.id)).not.toContain('identity')
    expect(ordGroups.find((group) => group.id === 'weapon')?.fields.map((field) => field.key)).toEqual([
      'csize',
      'rof',
      'b',
      'range',
      'm',
      'ammo',
      'features',
    ])
    expect(ordGroups.find((group) => group.id === 'metadata')?.fields.map((field) => field.key)).toEqual([
      'counters',
      'dates',
      'bpv',
      'rf',
    ])
    const csize = ordGroups
      .find((group) => group.id === 'weapon')
      ?.fields.find((field) => field.key === 'csize')
    expect(csize?.display).toContain('60*')
    expect(csize?.display).toContain('no AP')
    const chips = noteRefChipsForUnit(bazooka)
    expect(chips).toHaveLength(1)
    expect(chips[0]).toMatchObject({
      label: 'Rule H.1.0.1',
      link: '{{L:H.1.0.1#Rule H.1.0.1}}',
      dagger: false,
      struck: false,
      accessibleLabel: 'Rule H.1.0.1',
    })
    expect(bazooka.exceptions[0]).toEqual({ subjects: ['general'], text: 'Dagger note.' })
    expect(bazooka.exceptions[0]?.text).not.toContain('†')
    expect(formatExceptionSubject('general')).toBe('General')
    expect(exceptionsForDetailField(bazooka, 'sd')).toEqual([])
  })

  it('builds readable note-ref chips and places structured exceptions beside matching fields', () => {
    const unit = parseAslUnit(
      vehicle(
        {
          name: 'Chipped',
          note: 'Unit note {{L:H.2.0.14}}.',
          note_refs: [
            {
              rule: 'H.2.0.2',
              letter: 'B',
              superscripts: ['1'],
              dagger: true,
              struck: false,
            },
            {
              rule: 'H.2.0.19',
              letter: 'S',
              superscripts: [],
              dagger: false,
              struck: true,
            },
            {
              rule: null,
              letter: 'P',
              superscripts: [],
              dagger: false,
              struck: true,
            },
          ],
          exceptions: [
            { subjects: ['armor'], text: 'Armor exception.' },
            { subjects: ['ammo', 'features'], text: 'Ammo/feature exception.' },
            { subjects: ['smoke_dispensers'], text: 'Smoke exception.' },
            { subjects: ['rf'], text: 'RF exception.' },
            { subjects: ['general'], text: 'General exception.' },
          ],
        },
        'v-chipped',
      ),
    )!
    const chips = noteRefChipsForUnit(unit)
    expect(chips.map((chip) => chip.label)).toEqual(['Note B', 'Note S\u0338', 'Note P\u0338'])
    expect(chips[0]).toMatchObject({
      link: '{{L:H.2.0.2#Note B}}',
      superscripts: ['1'],
      dagger: true,
      struck: false,
      accessibleLabel: 'Note B, superscript 1, dagger',
    })
    expect(chips[1]).toMatchObject({
      link: '{{L:H.2.0.19#Note S\u0338}}',
      struck: true,
      accessibleLabel: 'Note S, struck through (negated)',
    })
    expect(chips[2]).toMatchObject({
      link: null,
      struck: true,
      accessibleLabel: 'Note P, struck through (negated)',
    })

    expect(exceptionsForDetailField(unit, 'armor').map((entry) => entry.text)).toEqual([
      'Armor exception.',
    ])
    expect(exceptionsForDetailField(unit, 'ammo').map((entry) => entry.text)).toEqual([
      'Ammo/feature exception.',
    ])
    expect(exceptionsForDetailField(unit, 'features').map((entry) => entry.text)).toEqual([
      'Ammo/feature exception.',
    ])
    expect(exceptionsForDetailField(unit, 'sn').map((entry) => entry.text)).toEqual([
      'Smoke exception.',
    ])
    expect(exceptionsForDetailField(unit, 'weapon')).toEqual([])
    expect(exceptionsForDetailField(unit, 'rf').map((entry) => entry.text)).toEqual([
      'RF exception.',
    ])
    expect(exceptionsForDetailField(unit, 'rf_notes')).toEqual([])
    expect(exceptionsForDetailField(unit, 'missing')).toEqual([])
  })

  it('prepares safe rule-content markup for superscripts, line breaks, bold/italic, and raw HTML', () => {
    const prepared = prepareAslRuleContent(
      'Line one<br>Line two<sup>F</sup> <b>bold</b> <i>ital</i> {{L:H.2.0.14}} <script>alert(1)</script>',
    )
    expect(prepared).toContain('Line one\nLine two')
    expect(prepared).toContain('^F^')
    expect(prepared).toContain('**bold**')
    expect(prepared).toContain('*ital*')
    expect(prepared).toContain('{{L:H.2.0.14}}')
    expect(prepared).toContain('<script>alert(1)</script>')
  })
})

describe('converted normalized unit fixture (sample of locally converted authoring data)', () => {
  const fixture = normalizedFixture as {
    vehicles: NormalizedVehicle[]
    ordnance: NormalizedOrdnance[]
  }

  function datumFromContent(content: NormalizedUnitContent): GameDatum {
    return {
      id: content.id,
      module_id: 'core',
      type: content.kind,
      slug: `${content.kind}-${content.id}`,
      name: content.name,
      content: content as unknown as Record<string, unknown>,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  function parsedVehicle(id: string): NormalizedVehicle & { kind: 'vehicle' } {
    const found = fixture.vehicles.find((entry) => entry.id === id)
    if (!found) throw new Error(`missing vehicle fixture ${id}`)
    return found
  }

  function parsedOrdnanceContent(id: string): NormalizedOrdnance {
    const found = fixture.ordnance.find((entry) => entry.id === id)
    if (!found) throw new Error(`missing ordnance fixture ${id}`)
    return found
  }

  it('validates the converted schema shape for every sampled record', () => {
    for (const content of fixture.vehicles) {
      expectNormalizedShape(content as unknown as Record<string, unknown>)
      expect(content).toHaveProperty('id')
      expect(content).toHaveProperty('dates.start')
      expect(content).toHaveProperty('dates.end')
      expect(content).not.toHaveProperty('special_text')
      const armor = content.armor as unknown as Record<string, unknown>
      const unarmoredShape = 'unarmored' in armor
      const compactShape = unarmoredShape
        ? Object.keys(armor).length === 1 && armor.unarmored === true
        : ['front', 'side', 'rear'].every((facing) => typeof armor[facing] === 'object') &&
          ['raw', 'status', 'cells', 'adjustments', 'issues', 'warnings'].every(
            (forbidden) => !(forbidden in armor),
          ) &&
          [
            (armor.front as { turret?: number }).turret,
            (armor.side as { turret?: number }).turret,
            (armor.rear as { turret?: number }).turret,
          ].every((offset) => offset !== undefined && [-1, 0, 1].includes(offset))
      expect(compactShape).toBe(true)
      expect(content.target_size === null || typeof content.target_size === 'number').toBe(true)
    }
    for (const content of fixture.ordnance) {
      expectNormalizedShape(content as unknown as Record<string, unknown>)
      expect(content).toHaveProperty('id')
      expect(content).toHaveProperty('dates.start')
      expect(content).toHaveProperty('dates.end')
      expect(content).not.toHaveProperty('special_text')
      expect(content.target_size === null || typeof content.target_size === 'number').toBe(true)
    }
    expect(JSON.stringify(fixture)).not.toMatch(/[†‡]|&dagger/)
  })

  it('preserves fixed MG flags/markers/rear factors and hardware usage in the fixture', () => {
    const pz4 = parseAslUnit(datumFromContent(parsedVehicle('2024')))
    if (!pz4 || pz4.kind !== 'vehicle') throw new Error('expected PzKpfw IVH')
    expect(pz4.machineGuns.aamg).toMatchObject({ fp: '2', optional: true })
    const marmon = parseAslUnit(datumFromContent(parsedVehicle('5072')))
    if (!marmon || marmon.kind !== 'vehicle') throw new Error('expected Marmon-Herr')
    expect(marmon.machineGuns.aamg).toMatchObject({ fp: '4', optional: true })
    const t26 = parseAslUnit(datumFromContent(parsedVehicle('3007')))
    if (!t26 || t26.kind !== 'vehicle') throw new Error('expected T-26')
    expect(t26.machineGuns.cmg).toMatchObject({
      fp: '4',
      optional: true,
      rearFp: 2,
      rearOptional: true,
    })
    const crusader = parseAslUnit(datumFromContent(parsedVehicle('5016')))
    if (!crusader || crusader.kind !== 'vehicle') throw new Error('expected Crusader')
    expect(crusader.machineGuns.bmg).toMatchObject({ fp: '2', markers: ['dagger'] })
    const lvt = parseAslUnit(datumFromContent(parsedVehicle('4050')))
    if (!lvt || lvt.kind !== 'vehicle') throw new Error('expected LVT(A)4')
    expect(lvt.machineGuns.bmg).toMatchObject({
      fp: '2',
      optional: true,
      markers: ['dagger', '2'],
    })
    const jeep = parseAslUnit(datumFromContent(parsedVehicle('4057')))
    if (!jeep || jeep.kind !== 'vehicle') throw new Error('expected Jeep')
    expect(jeep.machineGuns.aamg).toMatchObject({ fp: '2 or 4', optional: true })
    expect(jeep.movement).toMatchObject({ groundPressure: 'low', asTruck: true })
    expect(jeep.crew.passengerOnlyCs).toBe(true)
    const carrier = parseAslUnit(datumFromContent(parsedVehicle('5095')))
    if (!carrier || carrier.kind !== 'vehicle') throw new Error('expected Carrier A')
    expect(carrier.towingNumber).toEqual({
      value: 10,
      from: datePoint(1944),
      to: null,
    })
    expect(carrier.smokeDispensers.discharger).toEqual({
      usage: 5,
      from: datePoint(1944),
      to: null,
    })
    const flamer = parseAslUnit(datumFromContent(parsedVehicle('2004')))
    if (!flamer || flamer.kind !== 'vehicle') throw new Error('expected Pz II(Fl)')
    expect(flamer.breakdown).toMatchObject({
      b: null,
      x: 11,
      forFlamethrower: true,
    })
    const m35 = parseAslUnit(datumFromContent(parsedOrdnanceContent('9019')))
    if (!m35 || m35.kind !== 'ordnance') throw new Error('expected M-35')
    expect(m35.ife).toBe(10)
    expect(m35.breakdown).toEqual({
      b: 11,
      x: 6,
      r: 2,
      lowAmmo: false,
      forFlamethrower: false,
    })
    const m51 = parseAslUnit(datumFromContent(parsedOrdnanceContent('3022')))
    if (!m51 || m51.kind !== 'ordnance') throw new Error('expected M51')
    expect(m51.ife).toBe(20)
  })

  it('keeps converted slugs and counter images on normalized records', () => {
    const records: NormalizedUnitContent[] = [...fixture.vehicles, ...fixture.ordnance]
    for (const content of records) {
      expect(content.slug.startsWith(`${content.nation}_`)).toBe(true)
      expect(content.slug).toBe(content.slug.toLowerCase())
      expect(content.counter_image).toBe(`${content.slug}.png`)
    }

    const pz = parseAslUnit(datumFromContent(parsedVehicle('2024')))
    if (!pz || pz.kind !== 'vehicle') throw new Error('expected PzKpfw IVH')
    expect(pz.slug).toBe('german_pzkpfw_ivh')
    expect(pz.counterImage).toBe('german_pzkpfw_ivh.png')

    const gun = parseAslUnit(datumFromContent(parsedOrdnanceContent('3007')))
    if (!gun || gun.kind !== 'ordnance') throw new Error('expected M1 57mm')
    expect(gun.slug).toBe('us_m1_57mm_at_gun')
    expect(gun.counterImage).toBe('us_m1_57mm_at_gun.png')
  })

  it('keeps converted ta/superior/inferior cells and /u //uT D.1.2.2 semantics', () => {
    const pz = parseAslUnit(datumFromContent(parsedVehicle('2024')))
    if (!pz || pz.kind !== 'vehicle') throw new Error('expected PzKpfw IVH')
    expect(pz.armor).toMatchObject({
      status: 'armored',
      supported: true,
      frontHull: 8,
      frontTurret: 6,
      sideHull: 3,
      sideTurret: 4,
      rearHull: 3,
      rearTurret: 4,
    })

    const marder = parseAslUnit(datumFromContent(parsedVehicle('2049')))
    if (!marder || marder.kind !== 'vehicle') throw new Error('expected Marder')
    expect(marder.armor).toMatchObject({
      status: 'partial',
      partialUnarmored: true,
      partialTurretUnarmored: true,
      partialKind: 'uT',
      unarmoredAspects: ['rear.turret'],
      frontHull: 4,
      frontTurret: 3,
      sideHull: 1,
      sideTurret: 1,
      rearHull: 1,
      rearTurret: null,
    })
    expect(marder.armor.cells.rear.turret).toEqual({
      af: null,
      unarmored: true,
      partialUnarmored: true,
    })

    const smv = parseAslUnit(datumFromContent(parsedVehicle('6019')))
    if (!smv || smv.kind !== 'vehicle') throw new Error('expected SMV')
    expect(smv.armor).toMatchObject({
      status: 'partial',
      partialUnarmored: true,
      partialTurretUnarmored: false,
      partialKind: 'u',
      unarmoredAspects: ['rear.hull', 'rear.turret'],
      frontHull: 3,
      frontTurret: 4,
      rearHull: null,
      rearTurret: null,
    })
    expect(smv.armor.cells.rear.hull.unarmored).toBe(true)
    expect(smv.armor.cells.rear.turret.unarmored).toBe(true)
  })

  it('applies curated armor/dates/target-size/GT fixes on converted records', () => {
    const moebel = parseAslUnit(datumFromContent(parsedVehicle('2092')))
    if (!moebel || moebel.kind !== 'vehicle') throw new Error('expected Moebelwagen')
    expect(moebel.armor).toMatchObject({
      status: 'armored',
      supported: true,
      frontHull: 6,
      frontTurret: 6,
      sideHull: 3,
      sideTurret: 3,
      rearHull: 3,
      rearTurret: 3,
    })
    expect(moebel.exceptions.map((entry) => entry.text).join(' ')).toContain('"Firing" side')
    expect(moebel.exceptions.map((entry) => entry.text).join(' ')).toContain('"Moving" side')

    const ft17 = parseAslUnit(datumFromContent(parsedVehicle('9002')))
    if (!ft17 || ft17.kind !== 'vehicle') throw new Error('expected FT-17C')
    expect(ft17.armor).toMatchObject({
      status: 'armored',
      frontHull: 1,
      frontTurret: 2,
      sideHull: 0,
      sideTurret: 1,
      rearHull: 0,
      rearTurret: 1,
    })
    expect(ft17.weaponProfile.gunType).toBe('1mt')
    expect(ft17.weaponProfile.requiresButtonedUp).toBe(true)

    const marmon = parseAslUnit(datumFromContent(parsedVehicle('5072')))
    if (!marmon || marmon.kind !== 'vehicle') throw new Error('expected Marmon')
    expect(marmon.armor).toMatchObject({
      status: 'armored',
      frontHull: 1,
      frontTurret: 1,
      sideHull: 0,
      sideTurret: 1,
      rearHull: 0,
      rearTurret: 1,
    })

    expect(marmon.thColor).toBe('red')
    const goliath = parseAslUnit(datumFromContent(parsedVehicle('2101')))
    if (!goliath || goliath.kind !== 'vehicle') throw new Error('expected Goliath')
    expect(goliath.targetSize).toEqual({ value: 3, name: null, nonstandard: true })
    expect(goliath.weaponProfile.barrel).toBeNull()
    expect(vehicleTargetSizeWarning(goliath)).toContain('non-standard')

    const jpgz = parseAslUnit(datumFromContent(parsedVehicle('2054')))
    if (!jpgz || jpgz.kind !== 'vehicle') throw new Error('expected JgPz IV')
    expect(jpgz.dates).toEqual({ start: datePoint(1944, 3), end: datePoint(1945) })
    expect(jpgz.rf).toEqual({ from: 1.3, to: null })

    const b1 = parseAslUnit(datumFromContent(parsedVehicle('9019')))
    if (!b1 || b1.kind !== 'vehicle') throw new Error('expected B1-bis')
    expect(b1.ammo.find((entry) => entry.type === 'AP')?.unknownTokens).toEqual(['75'])
    expect(b1.weaponProfile.gunType).toBe('1mt')
    expect(b1.weaponProfile.requiresButtonedUp).toBe(true)
    expect(b1.secondaryWeapon).toMatchObject({
      display: '75*',
      caliberMm: 75,
      barrel: 'short',
      mount: 'bow',
      gunType: 'nt',
      requiresButtonedUp: false,
    })
  })

  it('parses ordered structured note refs and field-targeted exceptions without dagger glyphs', () => {
    const smv = parseAslUnit(datumFromContent(parsedVehicle('6019')))
    if (!smv || smv.kind !== 'vehicle') throw new Error('expected SMV')
    expect(smv.noteRefs).toEqual([
      {
        rule: 'H.10.0.4',
        letter: 'D',
        superscripts: ['1'],
        dagger: true,
        struck: false,
      },
    ])
    expect(smv.exceptions.length).toBe(2)
    expect(smv.exceptions[0]).toMatchObject({ subjects: ['armor'] })
    expect(smv.exceptions[0]?.text).toContain('{{A:AFV}}')
    expect(smv.exceptions.map((entry) => entry.text).join(' ')).not.toMatch(/[†‡]|&dagger/)

    const pz = parseAslUnit(datumFromContent(parsedVehicle('2024')))
    if (!pz || pz.kind !== 'vehicle') throw new Error('expected PzKpfw IVH')
    expect(pz.noteRefs.map((ref) => `${ref.rule}#${ref.letter}`)).toEqual([
      'H.2.0.2#B',
      'H.2.0.19#S',
    ])
    expect(pz.noteRefs[0]).toMatchObject({ dagger: true, superscripts: [], struck: false })

    const groups = detailGroupsForUnit(smv)
    expect(groups.map((group): string => group.id)).not.toContain('identity')
    const chips = noteRefChipsForUnit(smv)
    expect(chips).toEqual([
      {
        label: 'Note D',
        link: '{{L:H.10.0.4#Note D}}',
        superscripts: ['1'],
        dagger: true,
        struck: false,
        accessibleLabel: 'Note D, superscript 1, dagger',
      },
    ])
    expect(exceptionsForDetailField(smv, 'armor')).toHaveLength(1)
    expect(exceptionsForDetailField(smv, 'ammo')).toHaveLength(1)
    expect(exceptionsForDetailField(smv, 'weapon')).toHaveLength(1)
    const detailText = [
      ...groups.flatMap((group) => group.fields).map((field) => `${field.display} ${field.raw}`),
      ...chips.map((chip) => `${chip.label} ${chip.link ?? ''} ${chip.accessibleLabel}`),
      ...smv.exceptions.map((exception) => `${exception.subjects.join(' ')} ${exception.text}`),
    ].join(' ')
    expect(detailText).not.toMatch(/[†‡]|&dagger/)
  })

  it('keeps converted ammo F/S/P dates, ETO/PTO restrictions, and unknown tokens', () => {
    const atGun = parseAslUnit(datumFromContent(parsedOrdnanceContent('3007')))
    if (!atGun || atGun.kind !== 'ordnance') throw new Error('expected M1 57mm')
    const he = atGun.ammo.find((entry) => entry.type === 'HE')
    expect(he?.depletion[0]).toMatchObject({
      number: 7,
      start: { year: 1944, month: 6 },
      end: { year: 1944, month: 12 },
      theater: 'ETO',
    })
    expect(he?.depletion[1]).toMatchObject({ number: 7, start: { year: 1945, month: null } })
    const apds = atGun.ammo.find((entry) => entry.type === 'APDS')
    expect(apds?.theater).toBe('ETO')
    expect(apds?.depletion[0]).toMatchObject({
      number: 4,
      start: { year: 1944, month: 6 },
      end: null,
      onward: true,
      theater: 'ETO',
    })

    const howitzer = parseAslUnit(datumFromContent(parsedOrdnanceContent('7029')))
    if (!howitzer || howitzer.kind !== 'ordnance') throw new Error('expected Obice')
    expect(howitzer.ammo.find((entry) => entry.type === 'WP')?.unknownTokens).toEqual(['B'])
    expect(howitzer.features.hD).toBe(true)

    const m35 = parseAslUnit(datumFromContent(parsedOrdnanceContent('9019')))
    if (!m35 || m35.kind !== 'ordnance') throw new Error('expected M-35')
    expect(m35.features).toEqual({ qsu: true })
    expect(m35.ife).toBe(10)
    expect(m35.breakdown).toEqual({ b: 11, x: 6, r: 2, lowAmmo: false, forFlamethrower: false })
    expect('special_raw' in (parsedOrdnanceContent('9019') as unknown as Record<string, unknown>)).toBe(
      false,
    )

    const m51 = parseAslUnit(datumFromContent(parsedOrdnanceContent('3022')))
    if (!m51 || m51.kind !== 'ordnance') throw new Error('expected M51')
    expect(m51.ife).toBe(20)
    expect(m51.features.limberedFire).toContain('20 IFE')

    const carrier = parseAslUnit(datumFromContent(parsedVehicle('5095')))
    if (!carrier || carrier.kind !== 'vehicle') throw new Error('expected Carrier A')
    expect(carrier.towingNumber).toEqual({
      value: 10,
      from: datePoint(1944),
      to: null,
    })
    expect(carrier.smokeDispensers.discharger).toEqual({
      usage: 5,
      from: datePoint(1944),
      to: null,
    })

    const lvt = parseAslUnit(datumFromContent(parsedVehicle('4050')))
    if (!lvt || lvt.kind !== 'vehicle') throw new Error('expected LVT(A)4')
    expect(lvt.machineGuns.bmg).toMatchObject({
      fp: '2',
      optional: true,
      markers: ['dagger', '2'],
    })
    expect(lvt.movement).toMatchObject({
      groundPressure: 'normal',
      redMp: true,
      amphibiousMp: 3,
    })

    const jeep = parseAslUnit(datumFromContent(parsedVehicle('4057')))
    if (!jeep || jeep.kind !== 'vehicle') throw new Error('expected Jeep')
    expect(jeep.machineGuns.aamg).toMatchObject({ fp: '2 or 4', optional: true })
    expect(jeep.movement.asTruck).toBe(true)
    expect(jeep.crew.passengerOnlyCs).toBe(true)
    expect(jeep.towingNumber).toEqual({ value: 10, from: null, to: null })

    const flamer = parseAslUnit(datumFromContent(parsedVehicle('2004')))
    if (!flamer || flamer.kind !== 'vehicle') throw new Error('expected Pz II(Fl)')
    expect(flamer.breakdown).toMatchObject({
      b: null,
      x: 11,
      forFlamethrower: true,
    })

    const rearOnly = parseAslUnit(datumFromContent(parsedVehicle('10009')))
    if (!rearOnly || rearOnly.kind !== 'vehicle') throw new Error('expected wz.29')
    expect(rearOnly.machineGuns.bmg).toMatchObject({ fp: null, rearFp: 2 })
    expect(rearOnly.machineGuns.cmg).toMatchObject({ fp: null, rearFp: 2 })

    const closedUsage = parseAslUnit(datumFromContent(parsedVehicle('2054')))
    if (!closedUsage || closedUsage.kind !== 'vehicle') throw new Error('expected JgPz IV')
    expect(closedUsage.smokeDispensers.closeDefense).toEqual({
      usage: 7,
      from: datePoint(1944),
      to: datePoint(1944, 12),
    })

    const cannone = parseAslUnit(datumFromContent(parsedOrdnanceContent('5018')))
    if (!cannone || cannone.kind !== 'ordnance') throw new Error('expected Cannone-aa')
    expect(cannone.features.apTk).toBe(16)
    const year38 = parseAslUnit(datumFromContent(parsedOrdnanceContent('6012')))
    if (!year38 || year38.kind !== 'ordnance') throw new Error('expected Year-38')
    expect(year38.features.apTk).toBe(12)
  })
})
