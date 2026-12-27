import type {
  AslArmor,
  NormalizedAmmoEntry,
  NormalizedArmor,
  NormalizedDatePoint,
  NormalizedDates,
  NormalizedFeatures,
  NormalizedOrdnance,
  NormalizedTargetSize,
  NormalizedVehicle,
  NormalizedWeapon,
} from '@/types/asl'

export function datePoint(year: number, month: number | null = null): NormalizedDatePoint {
  return { year, month }
}

export function unitDates(
  start: NormalizedDatePoint | null,
  end: NormalizedDatePoint | null,
  raw = '',
): NormalizedDates {
  return { raw, start, end, nonstandard: false, issue: null }
}

export function dateRange(
  startYear: number,
  endYear: number,
  startMonth: number | null = null,
  endMonth: number | null = null,
): NormalizedDates {
  const raw = `${startMonth ? `${startMonth}/` : ''}${String(startYear).slice(-2)}-${endMonth ? `${endMonth}/` : ''}${String(endYear).slice(-2)}`
  return unitDates(datePoint(startYear, startMonth), datePoint(endYear, endMonth), raw)
}

const SIZE_NAMES: Record<number, string> = {
  [-2]: 'Very Small',
  [-1]: 'Small',
  0: 'Average',
  1: 'Large',
  2: 'Very Large',
}

export function makeTargetSize(value: number | null, raw?: string): NormalizedTargetSize {
  if (value === null) {
    return { raw: raw ?? '', value: null, name: null, nonstandard: false }
  }
  const name = SIZE_NAMES[value] ?? null
  return {
    raw: raw ?? (value > 0 ? `+${value}` : String(value)),
    value,
    name,
    nonstandard: name === null,
  }
}

export function makeFeatures(overrides: Partial<NormalizedFeatures> = {}): NormalizedFeatures {
  return {
    qsu: false,
    rfnm: false,
    no_if: false,
    nm: false,
    h_d: false,
    no_gunshield: false,
    acq_na: false,
    low_ammo: false,
    crewed: false,
    apcr_only: false,
    uses_apcr_tk_table: false,
    towing_na: false,
    towing_risk: false,
    air_bursts_na: false,
    oba: false,
    no_oba: false,
    has_ife: false,
    ife_breakdown: null,
    multiple_tk_dr: null,
    portage_points: null,
    portage_points_dismounted: null,
    limbered_fire: null,
    towed: false,
    towed_from: null,
    rule_tokens: [],
    unknown_tokens: [],
    ...overrides,
  }
}

export function makeWeapon(overrides: Partial<NormalizedWeapon> = {}): NormalizedWeapon {
  const display = overrides.display ?? overrides.raw ?? '75L'
  return {
    raw: overrides.raw ?? display,
    display,
    caliber_mm: 75,
    barrel: 'long',
    kind: 'gun',
    no_ap: false,
    no_he: false,
    ft: false,
    ft_two_hex: false,
    mount: 'turret',
    gun_type: 't',
    stabilized: false,
    requires_buttoned_up: false,
    usable: true,
    unusable_reason: null,
    optional: false,
    superscripts: [],
    unknown_tokens: [],
    ...overrides,
  }
}

export function makeAmmoEntry(
  type: NormalizedAmmoEntry['type'],
  overrides: Partial<NormalizedAmmoEntry> = {},
): NormalizedAmmoEntry {
  return {
    type,
    raw: overrides.raw ?? type,
    display: overrides.display ?? overrides.raw ?? type,
    sources: ['am'],
    theater: null,
    availability: { start: null, end: null },
    depletion: [],
    footnote_markers: [],
    unknown_tokens: [],
    ...overrides,
  }
}

export interface ArmorCellValues {
  frontHull: number | null
  frontTurret: number | null
  sideHull: number | null
  sideTurret: number | null
  rearHull: number | null
  rearTurret: number | null
}

export function makeArmor(
  values: ArmorCellValues,
  options: {
    status?: NormalizedArmor['status']
    partialKind?: 'u' | 'uT' | null
    rawAf?: string
    rawTa?: string
    issues?: NormalizedArmor['issues']
    warnings?: string[]
    unarmoredAspects?: string[]
  } = {},
): NormalizedArmor {
  const status = options.status ?? 'armored'
  const partial = status === 'partial'
  const partialKind = options.partialKind ?? null
  const unarmored = status === 'unarmored'
  const supported = options.issues ? options.issues.length === 0 : status !== 'unsupported'
  const toCell = (af: number | null) => ({
    af,
    unarmored: unarmored || (af === null && status !== 'unsupported'),
    partial_unarmored: partial && af === null,
  })
  const cells = {
    front: { hull: toCell(values.frontHull), turret: toCell(values.frontTurret) },
    side: { hull: toCell(values.sideHull), turret: toCell(values.sideTurret) },
    rear: { hull: toCell(values.rearHull), turret: toCell(values.rearTurret) },
  }
  const defaultAspects = unarmored
    ? [
        'front.hull',
        'front.turret',
        'side.hull',
        'side.turret',
        'rear.hull',
        'rear.turret',
      ]
    : partial
      ? partialKind === 'uT'
        ? ['rear.turret']
        : ['rear.hull', 'rear.turret']
      : []
  return {
    raw: { af: options.rawAf ?? '', ta: options.rawTa ?? '' },
    status,
    supported,
    unarmored,
    partial_unarmored: partial,
    partial_turret_unarmored: partialKind === 'uT',
    partial_kind: partialKind,
    unarmored_aspects: options.unarmoredAspects ?? defaultAspects,
    front_hull: values.frontHull,
    front_turret: values.frontTurret,
    side_hull: values.sideHull,
    side_turret: values.sideTurret,
    rear_hull: values.rearHull,
    rear_turret: values.rearTurret,
    cells,
    adjustments: [],
    issues: options.issues ?? [],
    warnings: options.warnings ?? [],
  }
}

export function makeVehicleContent(
  overrides: Partial<NormalizedVehicle> = {},
): NormalizedVehicle {
  return {
    schema_version: 1,
    id: 'v-default',
    slug: 'test_vehicle',
    counter_image: null,
    kind: 'vehicle',
    nation: 'german',
    counters: '4',
    name: 'Test Vehicle',
    type: 'MT',
    bpv: '40',
    rf: '1.3',
    dates: dateRange(1943, 1945),
    note: null,
    dagger: null,
    notes: null,
    weapon: makeWeapon(),
    ammo: [],
    features: makeFeatures(),
    special_text: '',
    rf_notes: null,
    hlink: null,
    weight: 30,
    radioless: false,
    open_topped: false,
    size: makeTargetSize(0),
    armor: makeArmor({
      frontHull: 6,
      frontTurret: 6,
      sideHull: 3,
      sideTurret: 3,
      rearHull: 3,
      rearTurret: 3,
    }),
    secondary_weapon: null,
    machine_guns: { bmg: null, cmg: null, aamg: null },
    smoke_dispensers: { discharger: null, mortar: null, pots: null, close_defense: null },
    movement: { mp: 15, gp: 'L', red: false, truck: false, amphibious: null },
    crew: { survival: 5, brew_up: false, passenger: false },
    breakdown: { number: 11, low_ammo: false, flame: false },
    x: null,
    ife: null,
    rof: '1',
    towing_number: null,
    portage_points: null,
    directory: null,
    ...overrides,
  }
}

export function makeOrdnanceContent(
  overrides: Partial<NormalizedOrdnance> = {},
): NormalizedOrdnance {
  return {
    schema_version: 1,
    id: 'o-default',
    slug: 'test_ordnance',
    counter_image: null,
    kind: 'ordnance',
    nation: 'us',
    counters: '2',
    name: 'Test Ordnance',
    type: 'AT',
    bpv: '20',
    rf: '1.2',
    dates: dateRange(1943, 1945),
    note: null,
    dagger: null,
    notes: null,
    weapon: makeWeapon({
      raw: "<span style='text-decoration:overline'>60*</span>",
      display: '60*',
      caliber_mm: 60,
      barrel: 'short',
      no_ap: true,
      mount: 'non_turreted',
      gun_type: 'nt',
    }),
    ammo: [],
    features: makeFeatures({ qsu: true }),
    special_text: 'NT, QSU',
    rf_notes: null,
    hlink: null,
    special_raw: 'NT, QSU',
    rof: '2',
    breakdown: { number: 10, low_ammo: false, flame: false },
    range: '1-5',
    manhandling: 8,
    target_size: makeTargetSize(null, ''),
    ...overrides,
  }
}

export function toAslArmor(armor: NormalizedArmor): AslArmor {
  const toCell = (cell: NormalizedArmor['cells']['front']['hull']) => ({
    af: cell.af,
    unarmored: cell.unarmored,
    partialUnarmored: cell.partial_unarmored,
  })
  return {
    raw: { ...armor.raw },
    status: armor.status,
    supported: armor.supported,
    unarmored: armor.unarmored,
    partialUnarmored: armor.partial_unarmored,
    partialTurretUnarmored: armor.partial_turret_unarmored,
    partialKind: armor.partial_kind,
    unarmoredAspects: [...armor.unarmored_aspects],
    frontHull: armor.front_hull,
    frontTurret: armor.front_turret,
    sideHull: armor.side_hull,
    sideTurret: armor.side_turret,
    rearHull: armor.rear_hull,
    rearTurret: armor.rear_turret,
    cells: {
      front: { hull: toCell(armor.cells.front.hull), turret: toCell(armor.cells.front.turret) },
      side: { hull: toCell(armor.cells.side.hull), turret: toCell(armor.cells.side.turret) },
      rear: { hull: toCell(armor.cells.rear.hull), turret: toCell(armor.cells.rear.turret) },
    },
    adjustments: armor.adjustments.map((a) => ({ ...a, facings: [...a.facings] })),
    issues: armor.issues.map((i) => ({ ...i })),
    warnings: [...armor.warnings],
  }
}
