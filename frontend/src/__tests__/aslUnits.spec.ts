import { describe, expect, it } from 'vitest'
import {
  deriveUnitThColor,
  detailGroupsForUnit,
  filterReferenceUnits,
  manualThColorChoice,
  normalizeMarkedText,
  normalizeOrdnanceGunType,
  normalizeVehicleGunType,
  parseAslUnit,
  parseAslUnits,
  parseUnitDateSpan,
  prepareAslRuleContent,
  referenceNations,
  stripHtml,
} from '@/lib/asl/units'
import type { GameDatum } from '@/types/domain'

function vehicle(content: Record<string, unknown>, id = 'v1', name = 'Test Vehicle'): GameDatum {
  return {
    id,
    module_id: 'core',
    type: 'vehicle',
    slug: id,
    name,
    content,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function ordnance(content: Record<string, unknown>, id = 'o1', name = 'Test Ordnance'): GameDatum {
  return {
    id,
    module_id: 'core',
    type: 'ordnance',
    slug: id,
    name,
    content,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

describe('ASL unit parsing and normalization', () => {
  it('parses a representative vehicle record and keeps every raw string field accessible', () => {
    const unit = parseAslUnit(
      vehicle(
        {
          nation: 'german',
          name: 'PzKpfw IB',
          type: 'Tt',
          counters: '6',
          dates: '34-41',
          size: '1',
          af: '1',
          ta: '',
          ot: '0',
          ma: 'CMG',
          ma_mount: '',
          'ma_no-AP': '0',
          'ma_no-HE': '0',
          sa: '',
          sa_mount: '',
          gt: '1MT',
          am: '',
          b: '11',
          x: '0',
          ife: '0',
          rof: '1',
          mp: '15',
          gp: 'L',
          bpv: '30',
          rf: '0.9-1.4',
          note: 'First mass produced German tank.',
          dagger: '',
          notes: '',
          extra_field: 42,
        },
        'v-ib',
        'PzKpfw IB',
      ),
    )

    expect(unit).not.toBeNull()
    if (!unit) return
    expect(unit.kind).toBe('vehicle')
    expect(unit.name).toBe('PzKpfw IB')
    expect(unit.nation).toBe('german')
    expect(unit.type).toBe('Tt')
    expect(unit.fields.ma).toBe('CMG')
    expect(unit.fields.extra_field).toBe('42')
    expect(unit.fields['ma_no-AP']).toBe('0')
    expect(unit.weaponProfile.usable).toBe(false)
    expect(unit.weaponProfile.isMg).toBe(true)
    expect(unit.weaponProfile.unusableReason).toContain('machine gun')
    expect(unit.weaponProfile.gunType).toBe('st')
  })

  it('parses a representative ordnance record, stripping HTML for display values', () => {
    const unit = parseAslUnit(
      ordnance(
        {
          nation: 'german',
          name: '5cm leGrW 36',
          type: 'MTR',
          counters: '5',
          csize: "<span style='text-decoration:overline'>50*</span>",
          rof: '3',
          b: '',
          range: '2-13',
          m: '',
          tsize: '',
          dates: '36-45',
          special: '5PP',
          bpv: '-',
          rf: '-',
          note: 'Light mortar.',
          dagger: '',
          notes: ', {{L:H.3.0.14.#N}}',
        },
        'o-mtr',
      ),
    )

    expect(unit).not.toBeNull()
    if (!unit || unit.kind !== 'ordnance') throw new Error('expected ordnance unit')
    expect(unit.name).toBe('5cm leGrW 36')
    expect(unit.csize.base).toBe('50*')
    expect(unit.csize.overline).toBe(true)
    expect(unit.csize.underline).toBe(false)
    expect(unit.weaponProfile.caliberMm).toBe(50)
    expect(unit.weaponProfile.barrel).toBe('short')
    expect(unit.weaponProfile.isGun).toBe(true)
    expect(unit.weaponProfile.usable).toBe(true)
    expect(unit.weaponProfile.ammoAvailability.AP).toBe(false)
    expect(unit.weaponProfile.ammoAvailability.HE).toBe(true)
    expect(stripHtml("<span style='text-decoration:overline'>50*</span>")).toBe('50*')
  })

  it('normalizes csize overline, underline, and superscripts without losing base text', () => {
    const overline = normalizeMarkedText("<span style='text-decoration:overline'>105</span>*")
    expect(overline.base).toBe('105*')
    expect(overline.overline).toBe(true)
    expect(overline.underline).toBe(false)
    expect(overline.segments.map((segment) => segment.text).join('')).toBe('105*')
    expect(overline.segments[0]?.overline).toBe(true)

    const underline = normalizeMarkedText("<span style='text-decoration:underline'>57L</span>†")
    expect(underline.base).toBe('57L†')
    expect(underline.underline).toBe(true)
    expect(underline.overline).toBe(false)

    const superscripts = normalizeMarkedText(
      'NT, QSU, H6<sup>S2+</sup>†<sup>1</sup>',
    )
    expect(superscripts.base).toBe('NT, QSU, H6†')
    expect(superscripts.superscripts).toEqual(['S2+', '1'])
    expect(superscripts.segments.some((segment) => segment.superscript)).toBe(true)

    const am = normalizeMarkedText('A4<sup>1</sup>; HE7')
    expect(am.base).toBe('A4; HE7')
    expect(am.superscripts).toEqual(['1'])
  })

  it('normalizes empty and defensive input without throwing', () => {
    expect(normalizeMarkedText(undefined)).toEqual({
      raw: '',
      base: '',
      overline: false,
      underline: false,
      superscripts: [],
      segments: [],
    })
    expect(normalizeMarkedText(null).base).toBe('')
    expect(stripHtml(null)).toBe('')
    expect(parseAslUnit({ ...vehicle({}), type: 'table' })).toBeNull()
  })

  it('derives the weapon profile for barrel suffixes, decimals, and footnotes', () => {
    const cases: Array<[string, number, string]> = [
      ['105', 105, 'none'],
      ['105*', 105, 'short'],
      ['50L', 50, 'long'],
      ['25LL', 25, 'extraLong'],
      ['12.7', 12.7, 'none'],
      ["<span style='text-decoration:overline'>107</span>†", 107, 'none'],
      ["<span style='text-decoration:underline'>76</span>LL†", 76, 'extraLong'],
    ]

    for (const [raw, caliber, barrel] of cases) {
      const unit = parseAslUnit(ordnance({ name: 'Gun', csize: raw, special: 'T' }, `o-${raw}`))
      expect(unit?.weaponProfile.caliberMm).toBe(caliber)
      expect(unit?.weaponProfile.barrel).toBe(barrel)
      expect(unit?.weaponProfile.isGun).toBe(true)
    }
  })

  it('marks non-numeric main armaments unusable with clear reasons', () => {
    const expectations: Array<[string, { isMg: boolean; isLatw: boolean }]> = [
      ['', { isMg: false, isLatw: false }],
      ['CMG', { isMg: true, isLatw: false }],
      ['BMG', { isMg: true, isLatw: false }],
      ['AAMG', { isMg: true, isLatw: false }],
      ['MG', { isMg: true, isLatw: false }],
      ['ATR', { isMg: false, isLatw: true }],
      ['DC[16]', { isMg: false, isLatw: false }],
    ]

    for (const [ma, flags] of expectations) {
      const unit = parseAslUnit(vehicle({ name: 'Odd', ma, gt: 'T' }, `v-${ma || 'blank'}`))
      expect(unit?.weaponProfile.usable).toBe(false)
      expect(unit?.weaponProfile.caliberMm).toBeNull()
      expect(unit?.weaponProfile.isGun).toBe(false)
      expect(unit?.weaponProfile.isMg).toBe(flags.isMg)
      expect(unit?.weaponProfile.isLatw).toBe(flags.isLatw)
      expect(unit?.weaponProfile.unusableReason).toBeTruthy()
    }

    const dc = parseAslUnit(vehicle({ name: 'Goliath', ma: 'DC[16]', gt: '' }, 'v-dc'))
    expect(dc?.weaponProfile.unusableReason).toContain('Demo Charge')
    const empty = parseAslUnit(vehicle({ name: 'Blank', ma: '', gt: '' }, 'v-blank'))
    expect(empty?.weaponProfile.unusableReason).toContain('No main armament')
  })

  it('normalizes vehicle gt codes and ordnance leading turret codes', () => {
    expect(normalizeVehicleGunType('T', '')).toBe('t')
    expect(normalizeVehicleGunType('ST', '')).toBe('st')
    expect(normalizeVehicleGunType('RST', '')).toBe('st')
    expect(normalizeVehicleGunType('1MT', '')).toBe('st')
    expect(normalizeVehicleGunType('NT', '')).toBe('nt')
    expect(normalizeVehicleGunType('T-NT', '')).toBe('t')
    expect(normalizeVehicleGunType('1MT-NT', '')).toBe('st')
    expect(normalizeVehicleGunType('', 'T')).toBe('t')
    expect(normalizeVehicleGunType('', '')).toBe('nt')
    expect(normalizeVehicleGunType('unknown', 'T')).toBe('nt')

    expect(normalizeOrdnanceGunType('T, LF [NT, 20†, 2 ROF]')).toBe('t')
    expect(normalizeOrdnanceGunType('ST, LF [NT]')).toBe('st')
    expect(normalizeOrdnanceGunType('NT, QSU, s8')).toBe('nt')
    expect(normalizeOrdnanceGunType('5PP')).toBe('nt')
    expect(normalizeOrdnanceGunType('')).toBe('nt')
  })

  it('detects simple ammo availability and overline/underline restrictions', () => {
    const apcr = parseAslUnit(vehicle({ name: 'APCR', ma: '75L', am: 'A4<sup>1</sup>', gt: 'T' }, 'v1'))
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
          csize: '88L',
          special: 'NT, D5, H6, s8, sm',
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
          ma: '75',
          'ma_no-AP': '1',
          'ma_no-HE': '1',
          gt: 'T',
        },
        'v2',
      ),
    )
    expect(noAp?.weaponProfile.ammoAvailability.AP).toBe(false)
    expect(noAp?.weaponProfile.ammoAvailability.HE).toBe(false)

    const noHe = parseAslUnit(
      ordnance({ name: 'NoHE', csize: "<span style='text-decoration:underline'>57L</span>", special: 'NT' }, 'o2'),
    )
    expect(noHe?.weaponProfile.ammoAvailability.AP).toBe(true)
    expect(noHe?.weaponProfile.ammoAvailability.HE).toBe(false)

    const apcrOnly = parseAslUnit(
      ordnance({ name: 'APCR only', csize: '47L', special: 'NT, QSU, APCR only†' }, 'o3'),
    )
    expect(apcrOnly?.weaponProfile.ammoAvailability.AP).toBe(false)
    expect(apcrOnly?.weaponProfile.ammoAvailability.APCR).toBe(true)
  })

  it('parses unarmored and partial armor plus non-standard ta values defensively', () => {
    const unarmored = parseAslUnit(vehicle({ name: 'Jeep', af: 'u', ta: '' }, 'v-u'))
    expect(unarmored?.kind).toBe('vehicle')
    if (unarmored?.kind !== 'vehicle') return
    expect(unarmored.armorProfile.unarmored).toBe(true)
    expect(unarmored.armorProfile.partialUnarmored).toBe(false)
    expect(unarmored.armorProfile.nonStandard).toBe(false)

    const partial = parseAslUnit(vehicle({ name: 'SPA', af: '3/2/uT', ta: '+FSR' }, 'v-p'))
    if (partial?.kind !== 'vehicle') throw new Error('expected vehicle')
    expect(partial.armorProfile.rawAf).toBe('3/2/uT')
    expect(partial.armorProfile.rawTa).toBe('+FSR')
    expect(partial.armorProfile.partialUnarmored).toBe(true)
    expect(partial.armorProfile.nonStandard).toBe(false)

    for (const af of ['4/1/u', '3/3/u']) {
      const partialU = parseAslUnit(vehicle({ name: 'Partial U', af, ta: '' }, `v-${af}`))
      if (partialU?.kind !== 'vehicle') throw new Error('expected vehicle')
      expect(partialU.armorProfile.rawAf).toBe(af)
      expect(partialU.armorProfile.partialUnarmored).toBe(true)
      expect(partialU.armorProfile.unarmored).toBe(false)
      expect(partialU.armorProfile.nonStandard).toBe(false)
      expect(partialU.armorProfile.issues).toEqual([])
    }

    const odd = parseAslUnit(vehicle({ name: 'Odd', af: '6T/3T', ta: '✱' }, 'v-o'))
    if (odd?.kind !== 'vehicle') throw new Error('expected vehicle')
    expect(odd.armorProfile.nonStandard).toBe(true)
    expect(odd.armorProfile.issues.length).toBeGreaterThan(0)

    const empty = parseAslUnit(vehicle({ name: 'Empty', af: '', ta: '' }, 'v-e'))
    if (empty?.kind !== 'vehicle') throw new Error('expected vehicle')
    expect(empty.armorProfile.empty).toBe(true)
    expect(empty.armorProfile.nonStandard).toBe(true)
  })

  it('derives TH colours from area, ATR/MG, captured/non-qualified, and nationality hints', () => {
    const german = parseAslUnit(
      vehicle({ nation: 'german', name: 'Panther', ma: '75L', gt: 'T' }, 'v-panther'),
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
    expect(deriveUnitThColor(german, { nonQualified: true })).toMatchObject({
      color: 'red',
      verifyNote: null,
    })

    const mg = parseAslUnit(vehicle({ nation: 'german', name: 'Tankette', ma: 'CMG' }, 'v-mg'))!
    expect(deriveUnitThColor(mg).color).toBe('black')
    expect(deriveUnitThColor(mg, { captured: true }).color).toBe('red')

    const atr = parseAslUnit(
      ordnance({ nation: 'german', name: 'ATR', csize: 'ATR', special: 'NT' }, 'o-atr'),
    )!
    expect(deriveUnitThColor(atr).color).toBe('black')

    const italian = parseAslUnit(
      vehicle({ nation: 'italian', name: 'M13/40', ma: '47', gt: 'RST' }, 'v-it'),
    )!
    expect(deriveUnitThColor(italian)).toMatchObject({ color: 'red', verifyNote: null })
    const italianMg = parseAslUnit(
      vehicle({ nation: 'italian', name: 'L3/35', ma: 'BMG' }, 'v-it-mg'),
    )!
    expect(deriveUnitThColor(italianMg).color).toBe('black')

    const frenchVehicle = parseAslUnit(
      vehicle({ nation: 'french', name: 'R35', ma: '37', gt: 'T' }, 'v-fr'),
    )!
    expect(deriveUnitThColor(frenchVehicle)).toMatchObject({ color: 'red', verifyNote: null })
    const frenchOrdnance = parseAslUnit(
      ordnance({ nation: 'french', name: 'Canon de 75', csize: '75', special: 'NT' }, 'o-fr'),
    )!
    expect(deriveUnitThColor(frenchOrdnance)).toMatchObject({ color: 'black', verifyNote: null })
    const frenchMgVehicle = parseAslUnit(
      vehicle({ nation: 'french', name: 'AMR 33', ma: 'CMG' }, 'v-fr-mg'),
    )!
    expect(deriveUnitThColor(frenchMgVehicle).color).toBe('black')

    const partizan = parseAslUnit(
      ordnance({ nation: 'russian', name: 'Partisan 75', csize: '75', special: 'NT' }, 'o-part'),
    )!
    expect(deriveUnitThColor(partizan)).toMatchObject({ color: 'red', verifyNote: null })
  })

  it('does not treat partisan prose in notes as a Partizan TH-colour match', () => {
    const germanCaptured = parseAslUnit(
      vehicle(
        {
          nation: 'german',
          name: '38H 735(f)',
          ma: '37',
          gt: 'NT',
          note: 'Ten independent platoons were sent to the Balkans to fight partisans.',
          dagger: '',
          notes: '',
        },
        'v-38h',
      ),
    )!
    const germanResult = deriveUnitThColor(germanCaptured)
    expect(germanResult).toMatchObject({
      color: 'black',
      verifyNote: 'Verify A.25 TH-colour rules for this unit.',
    })

    const britishStuart = parseAslUnit(
      vehicle(
        {
          nation: 'british',
          name: 'Stuart V(a)',
          ma: '37',
          gt: 'ST',
          dates: '',
          note: 'The Yugoslav Partisans received as many as 56 in late 1944.',
          dagger: '',
          notes: '',
        },
        'v-stuart',
      ),
    )!
    const britishResult = deriveUnitThColor(britishStuart)
    expect(britishResult.color).toBe('black')
    expect(britishResult.verifyNote).toContain('A.25')

    const partisanNation = parseAslUnit(
      ordnance(
        { nation: 'partizan', name: '75mm Gun', csize: '75', special: 'NT', notes: '' },
        'o-part-nation',
      ),
    )!
    expect(deriveUnitThColor(partisanNation)).toMatchObject({
      color: 'red',
      verifyNote: null,
    })

    const partisanName = parseAslUnit(
      ordnance(
        { nation: 'russian', name: 'Partisan 75', csize: '75', special: 'NT', notes: '' },
        'o-part-name',
      ),
    )!
    expect(deriveUnitThColor(partisanName)).toMatchObject({
      color: 'red',
      verifyNote: null,
    })
  })

  it('derives U.S. / (a) TH colours from dates and asks for verification when they span 1944', () => {
    const earlyUs = parseAslUnit(
      vehicle({ nation: 'us', name: 'M3', ma: '37LL', dates: '8-12/42', gt: 'ST' }, 'v-us-early'),
    )!
    expect(deriveUnitThColor(earlyUs)).toMatchObject({ color: 'red', verifyNote: null })

    const lateUs = parseAslUnit(
      vehicle({ nation: 'us', name: 'M24', ma: '75L', dates: '12/44-5/45', gt: 'T' }, 'v-us-late'),
    )!
    expect(deriveUnitThColor(lateUs)).toMatchObject({ color: 'black', verifyNote: null })

    const spanning = parseAslUnit(
      vehicle({ nation: 'us', name: 'M4', ma: '75', dates: '7/43-45', gt: 'T' }, 'v-us-span'),
    )!
    const spanResult = deriveUnitThColor(spanning)
    expect(spanResult.color).toBe('black')
    expect(spanResult.verifyNote).toContain('A.25.3.2')
    expect(spanResult.verifyNote).toContain('1944')

    const britishUsBuiltEarly = parseAslUnit(
      vehicle(
        { nation: 'british', name: 'Stuart III(a)', ma: '37LL', dates: '41-43', gt: 'ST' },
        'v-a-early',
      ),
    )!
    expect(deriveUnitThColor(britishUsBuiltEarly)).toMatchObject({ color: 'red', verifyNote: null })

    const britishUsBuiltLate = parseAslUnit(
      vehicle(
        { nation: 'british', name: 'Sherman IIA(a)', ma: '75', dates: '44-45', gt: 'T' },
        'v-a-late',
      ),
    )!
    expect(deriveUnitThColor(britishUsBuiltLate)).toMatchObject({ color: 'black', verifyNote: null })

    expect(parseUnitDateSpan('8-12/42')).toEqual({ startYear: 1942, endYear: 1942 })
    expect(parseUnitDateSpan('41-5/43')).toEqual({ startYear: 1941, endYear: 1943 })
    expect(parseUnitDateSpan('44-45†')).toEqual({ startYear: 1944, endYear: 1945 })
    expect(parseUnitDateSpan('')).toEqual({ startYear: null, endYear: null })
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
      vehicle({ nation: 'german', name: 'Tiger', type: 'MT', ma: '88L', af: '11/8', ta: '+FSR', gt: 'T' }, 'v-tiger'),
      vehicle({ nation: 'german', name: 'Big Tank', type: 'MT', ma: '75', af: '6/3', gt: 'T' }, 'v-big'),
      vehicle({ nation: 'russian', name: 'Tiger Killer', type: 'TD', ma: '85L', af: '8/4', gt: 'T' }, 'v-killer'),
      vehicle({ nation: 'german', name: 'Super Tiger', type: 'HT', ma: '88L', af: '11/8', gt: 'T' }, 'v-super'),
    ],
    [
      ordnance(
        {
          nation: 'us',
          name: 'Bazooka',
          type: 'ATR',
          csize: 'ATR',
          special: 'NT, QSU',
          note: 'A note with a {{L:H.1.0.1}} link and <sup>1</sup> superscript.',
          notes: 'More notes.',
        },
        'o-baz',
      ),
    ],
  )

  it('filters by type and nation, ranks name matches prefix then contains, and sorts alphabetically', () => {
    expect(units.map((unit) => unit.name)).toEqual([
      'Tiger',
      'Big Tank',
      'Tiger Killer',
      'Super Tiger',
      'Bazooka',
    ])
    expect(referenceNations(units)).toEqual(['german', 'russian', 'us'])

    expect(
      filterReferenceUnits(units, { query: '', typeFilter: 'all', nation: null }).map(
        (unit) => unit.name,
      ),
    ).toEqual(['Bazooka', 'Big Tank', 'Super Tiger', 'Tiger', 'Tiger Killer'])

    expect(
      filterReferenceUnits(units, { query: 'TIGER', typeFilter: 'all', nation: null }).map(
        (unit) => unit.name,
      ),
    ).toEqual(['Tiger', 'Tiger Killer', 'Super Tiger'])

    expect(
      filterReferenceUnits(units, { query: 'tank', typeFilter: 'all', nation: null }).map(
        (unit) => unit.name,
      ),
    ).toEqual(['Big Tank'])

    expect(
      filterReferenceUnits(units, { query: '', typeFilter: 'ordnance', nation: 'us' }).map(
        (unit) => unit.name,
      ),
    ).toEqual(['Bazooka'])
    expect(
      filterReferenceUnits(units, { query: '', typeFilter: 'vehicle', nation: 'russian' }).map(
        (unit) => unit.name,
      ),
    ).toEqual(['Tiger Killer'])
  })

  it('groups non-empty vehicle fields under Identity, Armor/Target, Armament, Movement, and Notes', () => {
    const tiger = parseAslUnit(
      vehicle(
        {
          nation: 'german',
          name: 'Tiger',
          type: 'MT',
          counters: '4',
          dates: '42-45',
          size: '2',
          af: '11/8',
          ta: '+FSR',
          ot: '0',
          ma: '88L',
          ma_mount: 'T',
          'ma_no-AP': '0',
          'ma_no-HE': '0',
          sa: '',
          sa_mount: '',
          gt: 'T',
          am: 'A5<sup>1</sup>',
          b: '11',
          x: '0',
          ife: '0',
          rof: '1',
          mp: '14',
          gp: '',
          bpv: '70',
          rf: '1.6',
          note: 'A note.',
          dagger: '',
          notes: '',
        },
        'v-tiger',
      ),
    )!

    const groups = detailGroupsForUnit(tiger)
    expect(groups.map((group) => group.title)).toEqual([
      'Identity',
      'Armor/Target',
      'Armament',
      'Movement',
      'Notes',
    ])
    expect(groups.find((group) => group.id === 'armament')?.fields.map((field) => field.key)).toEqual([
      'ma',
      'ma_mount',
      'ma_no-AP',
      'ma_no-HE',
      'gt',
      'am',
      'b',
      'x',
      'ife',
      'rof',
    ])
    expect(groups.find((group) => group.id === 'armament')?.fields.every((field) => field.raw !== '')).toBe(true)
    expect(groups.find((group) => group.id === 'movement')?.fields.map((field) => field.key)).toEqual(['mp'])
    expect(groups.find((group) => group.id === 'notes')?.fields.map((field) => field.key)).toEqual(['note'])
    const am = groups.find((group) => group.id === 'armament')?.fields.find((field) => field.key === 'am')
    expect(am?.kind).toBe('marked')
    expect(am?.normalized?.overline).toBe(false)
    expect(am?.normalized?.superscripts).toEqual(['1'])
  })

  it('groups ordnance fields under Identity, Weapon, and Notes and keeps markup/normalized metadata', () => {
    const bazooka = parseAslUnit(
      ordnance(
        {
          nation: 'us',
          name: 'Bazooka',
          type: 'ATR',
          counters: '2',
          csize: '<span style="text-decoration:overline">60*</span>',
          rof: '2',
          b: '10',
          range: '1-4',
          m: '8',
          tsize: '',
          dates: '43-45',
          special: 'NT, QSU, s8',
          bpv: '15',
          rf: '1.3',
          note: 'Intro.',
          dagger: '† dagger.',
          notes: '†, {{L:H.1.0.1}}',
        },
        'o-baz',
      ),
    )!

    const groups = detailGroupsForUnit(bazooka)
    expect(groups.map((group) => group.title)).toEqual(['Identity', 'Weapon', 'Notes'])
    expect(groups.find((group) => group.id === 'weapon')?.fields.map((field) => field.key)).toEqual([
      'csize',
      'rof',
      'b',
      'range',
      'm',
      'special',
    ])
    expect(groups.find((group) => group.id === 'notes')?.fields.map((field) => field.key)).toEqual([
      'note',
      'dagger',
      'notes',
    ])
    const csize = groups.find((group) => group.id === 'weapon')?.fields.find((field) => field.key === 'csize')
    expect(csize?.normalized?.overline).toBe(true)
    expect(csize?.display).toBe('60*')
    const notes = groups.find((group) => group.id === 'notes')?.fields.find((field) => field.key === 'notes')
    expect(notes?.kind).toBe('markup')
    expect(notes?.raw).toContain('{{L:H.1.0.1}}')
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
