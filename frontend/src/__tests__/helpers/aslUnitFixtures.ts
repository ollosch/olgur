import { parseAslUnit } from '@/lib/asl/units'
import type { GameDatum } from '@/types/domain'
import type {
  AslArmor,
  AslTheater,
  NormalizedAmmoEntry,
  NormalizedArmor,
  NormalizedDatePoint,
  NormalizedDates,
  NormalizedException,
  NormalizedFeatures,
  NormalizedNoteRef,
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

const SIZE_VALUES = new Set([-2, -1, 0, 1, 2])

export function makeTargetSize(value: number | null, raw?: string): NormalizedTargetSize {
  if (value === null) {
    return { raw: raw ?? '', value: null, nonstandard: false }
  }
  return {
    raw: raw ?? (value > 0 ? `+${value}` : String(value)),
    value,
    nonstandard: !SIZE_VALUES.has(value),
  }
}

export function makeNoteRef(overrides: Partial<NormalizedNoteRef> = {}): NormalizedNoteRef {
  return {
    rule: 'H.2.0.14',
    letter: 'N',
    link: '{{L:H.2.0.14#N}}',
    superscripts: [],
    dagger: false,
    struck: false,
    ...overrides,
  }
}

export function makeException(overrides: Partial<NormalizedException> = {}): NormalizedException {
  return {
    fields: ['general'],
    text: 'Exception text.',
    ...overrides,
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
  return {
    display: '75L',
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

export interface AmmoDepletionFixtureOverrides {
  number: number | null
  start?: NormalizedDatePoint | null
  end?: NormalizedDatePoint | null
  onward?: boolean
  theater?: AslTheater | null
  unknown_tokens?: string[]
}

export interface AmmoEntryFixtureOverrides
  extends Omit<Partial<NormalizedAmmoEntry>, 'depletion'> {
  depletion?: AmmoDepletionFixtureOverrides[]
}

export function makeAmmoEntry(
  type: NormalizedAmmoEntry['type'],
  overrides: AmmoEntryFixtureOverrides = {},
): NormalizedAmmoEntry {
  return {
    type,
    theater: overrides.theater ?? null,
    depletion: (overrides.depletion ?? []).map((schedule) => ({
      number: schedule.number,
      start: schedule.start ?? null,
      end: schedule.end ?? null,
      onward: schedule.onward ?? false,
      theater: schedule.theater ?? null,
      unknown_tokens: schedule.unknown_tokens ?? [],
    })),
    unknown_tokens: overrides.unknown_tokens ?? [],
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
    adjustments?: NormalizedArmor['adjustments']
    issues?: NormalizedArmor['issues']
    warnings?: string[]
  } = {},
): NormalizedArmor {
  const status = options.status ?? 'armored'
  const partial = status === 'partial'
  const partialKind = options.partialKind ?? null
  const unarmored = status === 'unarmored'
  const toCell = (af: number | null) => {
    if (unarmored) return { af: null, unarmored: true, partial_unarmored: false }
    if (status === 'unsupported') return { af: null, unarmored: false, partial_unarmored: false }
    if (partial) {
      return { af, unarmored: af === null, partial_unarmored: true }
    }
    return { af, unarmored: false, partial_unarmored: false }
  }
  const hullValues =
    partial && partialKind === 'uT'
      ? { ...values, rearTurret: null }
      : partial
        ? { ...values, rearHull: null, rearTurret: null }
        : values
  const cells = {
    front: { hull: toCell(hullValues.frontHull), turret: toCell(hullValues.frontTurret) },
    side: { hull: toCell(hullValues.sideHull), turret: toCell(hullValues.sideTurret) },
    rear: { hull: toCell(hullValues.rearHull), turret: toCell(hullValues.rearTurret) },
  }
  const issues = options.issues ?? []
  const warnings = options.warnings ?? []
  const keepRaw = status === 'unsupported' || issues.length > 0 || warnings.length > 0
  const armor: NormalizedArmor = {
    status,
    cells,
    adjustments: options.adjustments ?? [],
    issues,
    warnings,
  }
  if (keepRaw) {
    armor.raw = { af: options.rawAf ?? '', ta: options.rawTa ?? '' }
  }
  return armor
}

export function makeVehicleContent(
  overrides: Partial<NormalizedVehicle> = {},
): NormalizedVehicle {
  return {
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
    note_refs: [],
    exceptions: [],
    weapon: makeWeapon(),
    ammo: [],
    features: makeFeatures(),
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
    note_refs: [],
    exceptions: [],
    weapon: makeWeapon({
      display: '60*',
      caliber_mm: 60,
      barrel: 'short',
      no_ap: true,
      mount: 'non_turreted',
      gun_type: 'nt',
    }),
    ammo: [],
    features: makeFeatures({ qsu: true }),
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
  const datum: GameDatum = {
    id: 'fixture-armor',
    module_id: 'core',
    type: 'vehicle',
    slug: 'fixture_armor',
    name: 'Fixture Armor',
    content: makeVehicleContent({ armor }) as unknown as Record<string, unknown>,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
  const unit = parseAslUnit(datum)
  if (!unit || unit.kind !== 'vehicle') throw new Error('expected vehicle fixture')
  return unit.armor
}
