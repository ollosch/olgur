import { parseAslUnit } from '@/lib/asl/units'
import type { GameDatum } from '@/types/domain'
import { AF_SEQUENCE } from '@/lib/asl/toKillTables'
import type {
  ArmorTurretOffset,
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
  NormalizedVehicle,
  NormalizedWeapon,
} from '@/types/asl'

export function datePoint(year: number, month: number | null = null): NormalizedDatePoint {
  return { year, month }
}

export function unitDates(
  start: NormalizedDatePoint | null,
  end: NormalizedDatePoint | null,
  _raw = '',
): NormalizedDates {
  return { start, end }
}

export function dateRange(
  startYear: number,
  endYear: number,
  startMonth: number | null = null,
  endMonth: number | null = null,
): NormalizedDates {
  return unitDates(datePoint(startYear, startMonth), datePoint(endYear, endMonth))
}

export function makeTargetSize(value: number | null, _raw?: string): number | null {
  return value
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
    optional: false,
    gun_type: 't',
    mount: 'turret',
    requires_bu: false,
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
  rearHull?: number | null
  rearTurret: number | null
}

function offsetFor(hull: number, turret: number): ArmorTurretOffset {
  const hullIndex = AF_SEQUENCE.indexOf(hull as (typeof AF_SEQUENCE)[number])
  const turretIndex = AF_SEQUENCE.indexOf(turret as (typeof AF_SEQUENCE)[number])
  if (hullIndex < 0 || turretIndex < 0) {
    throw new Error(`Armor values ${hull}/${turret} are not in AF_SEQUENCE`)
  }
  const offset = turretIndex - hullIndex
  if (offset < -1 || offset > 1) {
    throw new Error(`Armor turret offset ${offset} for ${hull}/${turret} is out of range`)
  }
  return offset as ArmorTurretOffset
}

export function makeArmor(
  values: ArmorCellValues,
  options: {
    status?: 'armored' | 'partial' | 'unarmored'
    partialKind?: 'u' | 'uT' | null
    rawAf?: string
    rawTa?: string
    adjustments?: unknown
    issues?: unknown
    warnings?: unknown
  } = {},
): NormalizedArmor {
  if (options.status === 'unarmored') return { unarmored: true }
  const partial = options.status === 'partial' ? (options.partialKind ?? 'u') : options.partialKind ?? undefined
  const frontHull = values.frontHull ?? 0
  const frontTurret = values.frontTurret ?? frontHull
  const sideHull = values.sideHull ?? 0
  const sideTurret = values.sideTurret ?? sideHull
  const rearTurret = values.rearTurret ?? sideHull
  const armor: NormalizedArmor = {
    front: { hull: frontHull, turret: offsetFor(frontHull, frontTurret) },
    side: { hull: sideHull, turret: offsetFor(sideHull, sideTurret) },
    rear: { turret: partial ? 0 : offsetFor(sideHull, rearTurret) },
  }
  if (partial) armor.partial = partial
  return armor
}

export function makeVehicleContent(
  overrides: Partial<NormalizedVehicle> = {},
): NormalizedVehicle {
  return {
    id: 'v-default',
    kind: 'vehicle',
    slug: 'test_vehicle',
    counter_image: null,
    nation: 'german',
    counters: '4',
    name: 'Test Vehicle',
    type: 'MT',
    bpv: '40',
    rf: { from: 1.3, to: null },
    dates: dateRange(1943, 1945),
    target_size: 0,
    note: null,
    note_refs: [],
    exceptions: [],
    weapon: makeWeapon(),
    ammo: [],
    features: makeFeatures(),
    rf_notes: null,
    weight: 30,
    radioless: false,
    open_topped: false,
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
    ...overrides,
  }
}

export function makeOrdnanceContent(
  overrides: Partial<NormalizedOrdnance> = {},
): NormalizedOrdnance {
  return {
    id: 'o-default',
    kind: 'ordnance',
    slug: 'test_ordnance',
    counter_image: null,
    nation: 'us',
    counters: '2',
    name: 'Test Ordnance',
    type: 'AT',
    bpv: '20',
    rf: { from: 1.2, to: null },
    dates: dateRange(1943, 1945),
    target_size: null,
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
    special_raw: 'NT, QSU',
    rof: '2',
    breakdown: { number: 10, low_ammo: false, flame: false },
    range: '1-5',
    manhandling: 8,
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
