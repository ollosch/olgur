import type { GameDatum } from '@/types/domain'
import { formatSigned as formatSignedNumber } from '@/lib/asl/util'
import { AF_SEQUENCE } from '@/lib/asl/toKillTables'
import type {
  ArmorTurretOffset,
  AslAmmoAvailability,
  AslAmmoDetailEntry,
  AslAmmoEntry,
  AslArmor,
  AslArmorAdjustment,
  AslArmorAspect,
  AslArmorCells,
  AslArmorDetail,
  AslArmorFacing,
  AslBarrel,
  AslBreakdown,
  AslDatePoint,
  AslDetailField,
  AslDetailGroup,
  AslDetailGroupId,
  AslException,
  AslExceptionField,
  AslFeatureChip,
  AslFeatures,
  AslMgFactor,
  AslNoteRef,
  AslNoteRefChip,
  AslOrdnance,
  AslReferenceFilters,
  AslRf,
  AslSmokeDispensers,
  AslTargetSize,
  AslThColor,
  AslThColorDerivation,
  AslThColorOptions,
  AslTowingNumber,
  AslUnit,
  AslUnitBase,
  AslUnitDates,
  AslUsageDetail,
  AslUsageNumber,
  AslVehicle,
  AslWeaponProfile,
  NormalizedAmmoEntry,
  NormalizedArmor,
  NormalizedDatePoint,
  NormalizedException,
  NormalizedFeatures,
  NormalizedMgFactor,
  NormalizedNoteRef,
  NormalizedRf,
  NormalizedUnitContent,
  NormalizedVehicle,
  NormalizedWeapon,
} from '@/types/asl'

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  dagger: '†',
  Dagger: '‡',
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (match, hex: string): string => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    })
    .replace(/&#(\d+);/g, (match, decimal: string): string => {
      const code = Number.parseInt(decimal, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    })
    .replace(/&([a-zA-Z]+);/g, (match, name: string): string => NAMED_ENTITIES[name] ?? match)
}

function asString(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value)
  }
  return ''
}

/** Strip listing dagger glyphs/entities from displayed unit text. */
export function stripDaggerGlyphs(value: string): string {
  return value
    .replace(/&#x0338;|\u0338/g, '')
    .replace(/&dagger&|&dagger;?/gi, '')
    .replace(/[†‡]/g, '')
}

/** Strip HTML tags and decode entities for plain display text. */
export function stripHtml(value: unknown): string {
  const raw = asString(value)
  if (raw === '') return ''
  return stripDaggerGlyphs(
    decodeHtmlEntities(
      raw
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]*>/g, ''),
    ),
  ).trim()
}

/**
 * Convert trusted-shape legacy tags in unit prose into Markdown understood by
 * the safe RuleContent renderer. Unknown/raw HTML is deliberately left alone so
 * the renderer escapes it literally.
 */
export function prepareAslRuleContent(value: unknown): string {
  const raw = stripDaggerGlyphs(asString(value))
  if (raw === '') return ''
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<sup\b[^>]*>([\s\S]*?)<\/sup>/gi, (_match, inner: string): string => {
      const text = stripHtml(inner).replace(/ /g, '\\ ')
      return text === '' ? '' : `^${text}^`
    })
    .replace(/<b\b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<i\b[^>]*>([\s\S]*?)<\/i>/gi, '*$1*')
}

function mapDatePoint(point: NormalizedDatePoint | null): AslDatePoint | null {
  return point ? { year: point.year, month: point.month } : null
}

function emptyAmmoAvailability(): AslAmmoAvailability {
  return { AP: false, APCR: false, APDS: false, HEAT: false, HE: false, SMOKE: false }
}

function deriveWeaponUsability(
  raw: NormalizedWeapon,
  unitKind: 'vehicle' | 'ordnance',
): { usable: boolean; reason: string | null } {
  const usable = raw.kind === 'gun' && raw.caliber_mm !== null && raw.caliber_mm > 0
  if (usable) return { usable: true, reason: null }
  let reason: string
  if (raw.kind === 'mg') {
    reason = 'Main armament is a machine gun (MG), not a gun with a caliber.'
  } else if (raw.kind === 'atr') {
    reason = 'Main armament is an ATR/LATW with no gun caliber.'
  } else if (raw.kind === 'dc') {
    reason = 'Main armament is a Demo Charge (DC), not a direct-fire gun.'
  } else if (raw.display.trim() === '') {
    reason = unitKind === 'vehicle' ? 'No main armament value.' : 'No caliber size value.'
  } else {
    reason = `Unable to parse a gun caliber from "${raw.display}".`
  }
  return { usable: false, reason }
}

function deriveAmmoAvailability(
  usable: boolean,
  weapon: NormalizedWeapon,
  ammo: readonly NormalizedAmmoEntry[],
  features: NormalizedFeatures,
): AslAmmoAvailability {
  if (!usable) return emptyAmmoAvailability()
  const availability = emptyAmmoAvailability()
  availability.AP = !weapon.no_ap && !features.apcr_only
  availability.HE = !weapon.no_he
  availability.APCR =
    features.apcr_only || ammo.some((entry) => entry.type === 'APCR')
  availability.APDS = ammo.some((entry) => entry.type === 'APDS')
  availability.HEAT = ammo.some((entry) => entry.type === 'HEAT')
  availability.SMOKE = ammo.some((entry) => entry.type === 'SMOKE')
  return availability
}

function mapWeapon(
  raw: NormalizedWeapon,
  ammo: readonly NormalizedAmmoEntry[],
  features: NormalizedFeatures,
  unitKind: 'vehicle' | 'ordnance',
): AslWeaponProfile {
  const barrel: AslBarrel =
    raw.barrel === 'extra_long' ? 'extraLong' : raw.barrel
  const { usable, reason } = deriveWeaponUsability(raw, unitKind)
  return {
    kind: raw.kind,
    display: raw.display,
    caliberMm: raw.caliber_mm,
    barrel,
    noAp: raw.no_ap,
    noHe: raw.no_he,
    ft: raw.ft,
    ftTwoHex: raw.ft_two_hex,
    mount: raw.mount,
    gunType: raw.gun_type,
    requiresButtonedUp: raw.requires_bu,
    usable,
    unusableReason: reason,
    optional: raw.optional,
    ammoAvailability: deriveAmmoAvailability(usable, raw, ammo, features),
    isGun: raw.kind === 'gun',
    isMg: raw.kind === 'mg',
    isLatw: raw.kind === 'atr',
  }
}

function mapAmmoEntry(entry: NormalizedAmmoEntry): AslAmmoEntry {
  return {
    type: entry.type,
    theater: entry.theater,
    depletion: entry.depletion.map((schedule) => ({
      number: schedule.number,
      start: mapDatePoint(schedule.start),
      end: mapDatePoint(schedule.end),
      onward: schedule.onward,
      theater: schedule.theater,
      unknownTokens: [...schedule.unknown_tokens],
    })),
    unknownTokens: [...entry.unknown_tokens],
  }
}

function mapNoteRef(ref: NormalizedNoteRef): AslNoteRef {
  return {
    rule: ref.rule,
    letter: ref.letter,
    link: ref.link,
    superscripts: [...ref.superscripts],
    dagger: ref.dagger,
    struck: ref.struck,
  }
}

function mapException(exception: NormalizedException): AslException {
  return {
    fields: [...exception.fields],
    text: stripDaggerGlyphs(exception.text),
  }
}

function mapFeatures(features: NormalizedFeatures): AslFeatures {
  return {
    qsu: features.qsu,
    rfnm: features.rfnm,
    noIf: features.no_if,
    nm: features.nm,
    hD: features.h_d,
    noGunshield: features.no_gunshield,
    acqNa: features.acq_na,
    lowAmmo: features.low_ammo,
    crewed: features.crewed,
    apcrOnly: features.apcr_only,
    usesApcrTkTable: features.uses_apcr_tk_table,
    towingNa: features.towing_na,
    towingRisk: features.towing_risk,
    airBurstsNa: features.air_bursts_na,
    oba: features.oba,
    noOba: features.no_oba,
    hasIfe: features.has_ife,
    ifeBreakdown: features.ife_breakdown,
    multipleTkDr: features.multiple_tk_dr,
    portagePoints: features.portage_points,
    portagePointsDismounted: features.portage_points_dismounted,
    limberedFire: features.limbered_fire,
    towed: features.towed,
    towedFrom: mapDatePoint(features.towed_from),
    ruleTokens: [...features.rule_tokens],
    unknownTokens: [...features.unknown_tokens],
  }
}

const SIZE_NAMES: Record<number, string> = {
  [-2]: 'Very Small',
  [-1]: 'Small',
  0: 'Average',
  1: 'Large',
  2: 'Very Large',
}

function deriveArmorAdjustments(
  offsets: Record<'front' | 'side' | 'rear', ArmorTurretOffset>,
): AslArmorAdjustment[] {
  const order: Array<'front' | 'side' | 'rear'> = ['front', 'side', 'rear']
  const letters = { front: 'F', side: 'S', rear: 'R' } as const
  const groups: Array<{ sign: '+' | '-'; facings: Array<'front' | 'side' | 'rear'> }> = []
  for (const facing of order) {
    const offset = offsets[facing]
    if (offset === 0) continue
    const sign: '+' | '-' = offset > 0 ? '+' : '-'
    let group = groups.find((candidate) => candidate.sign === sign)
    if (!group) {
      group = { sign, facings: [] }
      groups.push(group)
    }
    group.facings.push(facing)
  }
  return groups.map((group) => ({
    raw: `${group.sign}${group.facings.map((facing) => letters[facing]).join('')}`,
    sign: group.sign,
    facings: [...group.facings],
  }))
}

function normalizeRawArmor(value: NormalizedArmor): AslArmor {
  const allAspects = ['front.hull', 'front.turret', 'side.hull', 'side.turret', 'rear.hull', 'rear.turret']
  if ('unarmored' in value) {
    const cell = (): AslArmorCells['front']['hull'] => ({
      af: null,
      unarmored: true,
      partialUnarmored: false,
    })
    const cells: AslArmorCells = {
      front: { hull: cell(), turret: cell() },
      side: { hull: cell(), turret: cell() },
      rear: { hull: cell(), turret: cell() },
    }
    return {
      status: 'unarmored',
      supported: true,
      unarmored: true,
      partialUnarmored: false,
      partialTurretUnarmored: false,
      partialKind: null,
      unarmoredAspects: allAspects,
      frontHull: null,
      frontTurret: null,
      sideHull: null,
      sideTurret: null,
      rearHull: null,
      rearTurret: null,
      cells,
      adjustments: [],
    }
  }
  const partialKind = value.partial ?? null
  const partial = partialKind !== null
  const partialTurretUnarmored = partialKind === 'uT'
  const turretAf = (hull: number, offset: ArmorTurretOffset): number | null => {
    const index = AF_SEQUENCE.indexOf(hull as (typeof AF_SEQUENCE)[number])
    if (index < 0) return null
    return AF_SEQUENCE[index + offset] ?? null
  }
  const frontHull = value.front.hull
  const frontTurret = turretAf(value.front.hull, value.front.turret)
  const sideHull = value.side.hull
  const sideTurret = turretAf(value.side.hull, value.side.turret)
  const rearHull = partialKind === 'u' ? null : sideHull
  const rearTurret = partial ? null : turretAf(value.side.hull, value.rear.turret)
  const toCell = (af: number | null, unarmored: boolean) => ({
    af,
    unarmored,
    partialUnarmored: partial,
  })
  const cells: AslArmorCells = {
    front: {
      hull: toCell(frontHull, false),
      turret: toCell(frontTurret, false),
    },
    side: {
      hull: toCell(sideHull, false),
      turret: toCell(sideTurret, false),
    },
    rear: {
      hull: toCell(rearHull, rearHull === null),
      turret: toCell(rearTurret, rearTurret === null),
    },
  }
  const unarmoredAspects: string[] = []
  const facings = ['front', 'side', 'rear'] as const
  const aspects = ['hull', 'turret'] as const
  for (const facing of facings) {
    for (const aspect of aspects) {
      if (cells[facing][aspect].unarmored) unarmoredAspects.push(`${facing}.${aspect}`)
    }
  }
  return {
    status: partial ? 'partial' : 'armored',
    supported: true,
    unarmored: false,
    partialUnarmored: partial,
    partialTurretUnarmored,
    partialKind,
    unarmoredAspects,
    frontHull,
    frontTurret,
    sideHull,
    sideTurret,
    rearHull,
    rearTurret,
    cells,
    adjustments: deriveArmorAdjustments({
      front: value.front.turret,
      side: value.side.turret,
      rear: partial ? 0 : value.rear.turret,
    }),
  }
}

function mapTargetSize(value: number | null): AslTargetSize {
  const name = value === null ? null : (SIZE_NAMES[value] ?? null)
  return {
    value,
    name,
    nonstandard: value !== null && !(value in SIZE_NAMES),
  }
}

function mapMgFactor(raw: NormalizedMgFactor | null): AslMgFactor | null {
  if (raw === null) return null
  return {
    display: raw.display,
    value: raw.value,
    optional: raw.optional,
    rear: raw.rear,
    superscripts: [...raw.superscripts],
    unknownTokens: [...raw.unknown_tokens],
  }
}

function mapUsageNumber(raw: {
  raw: string
  usage: number | null
  availability_start: NormalizedDatePoint | null
  onward: boolean
  unknown_tokens: string[]
} | null): AslUsageNumber | null {
  if (raw === null) return null
  return {
    raw: raw.raw,
    usage: raw.usage,
    availabilityStart: mapDatePoint(raw.availability_start),
    onward: raw.onward,
    unknownTokens: [...raw.unknown_tokens],
  }
}

function mapBreakdown(raw: { number: number | null; low_ammo: boolean; flame: boolean }): AslBreakdown {
  return {
    number: raw.number,
    lowAmmo: raw.low_ammo,
    flame: raw.flame,
  }
}

function mapTowingNumber(
  raw: {
    raw: string
    value: number
    availability_start: NormalizedDatePoint | null
    onward: boolean
    unknown_tokens: string[]
  } | null,
): AslTowingNumber | null {
  if (raw === null) return null
  return {
    raw: raw.raw,
    value: raw.value,
    availabilityStart: mapDatePoint(raw.availability_start),
    onward: raw.onward,
    unknownTokens: [...raw.unknown_tokens],
  }
}

function mapSmokeDispensers(raw: NormalizedVehicle['smoke_dispensers']): AslSmokeDispensers {
  return {
    discharger: mapUsageNumber(raw.discharger),
    mortar: mapUsageNumber(raw.mortar),
    pots: mapUsageNumber(raw.pots),
    closeDefense: mapUsageNumber(raw.close_defense),
  }
}

function mapDates(raw: {
  start: NormalizedDatePoint | null
  end: NormalizedDatePoint | null
}): AslUnitDates {
  return {
    start: mapDatePoint(raw.start),
    end: mapDatePoint(raw.end),
  }
}

function mapRf(raw: NormalizedRf | null): AslRf | null {
  return raw === null ? null : { from: raw.from, to: raw.to }
}

function stringOrEmpty(value: string | null | undefined): string {
  return value ?? ''
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  return value.trim() === '' ? null : value
}

function parseUnitBase(
  datum: GameDatum,
  unitKind: 'vehicle' | 'ordnance',
): Omit<AslUnitBase, 'kind'> {
  const content = datum.content as unknown as NormalizedUnitContent
  const ammo = content.ammo.map(mapAmmoEntry)
  return {
    id: datum.id,
    slug: nonEmptyString(content.slug) ?? datum.slug,
    counterImage: nonEmptyString(content.counter_image),
    moduleId: datum.module_id,
    source: datum,
    name: content.name || datum.name || datum.slug,
    nation: content.nation,
    type: stringOrEmpty(content.type),
    counters: stringOrEmpty(content.counters),
    bpv: stringOrEmpty(content.bpv),
    rf: mapRf(content.rf),
    rfNotes: stringOrEmpty(content.rf_notes),
    dates: mapDates(content.dates),
    targetSize: mapTargetSize(content.target_size),
    note: stripDaggerGlyphs(stringOrEmpty(content.note)),
    noteRefs: (content.note_refs ?? []).map(mapNoteRef),
    exceptions: (content.exceptions ?? []).map(mapException),
    weaponProfile: mapWeapon(content.weapon, content.ammo, content.features, unitKind),
    ammo,
    features: mapFeatures(content.features),
  }
}

function parseVehicle(datum: GameDatum): AslVehicle {
  const content = datum.content as unknown as Extract<NormalizedUnitContent, { kind: 'vehicle' }>
  const base = parseUnitBase(datum, 'vehicle')
  const armor = normalizeRawArmor(content.armor)
  return {
    ...base,
    kind: 'vehicle',
    weight: content.weight,
    radioless: content.radioless,
    openTopped: content.open_topped,
    armor,
    secondaryWeapon:
      content.secondary_weapon === null
        ? null
        : mapWeapon(content.secondary_weapon, content.ammo, content.features, 'vehicle'),
    machineGuns: {
      bmg: mapMgFactor(content.machine_guns.bmg),
      cmg: mapMgFactor(content.machine_guns.cmg),
      aamg: mapMgFactor(content.machine_guns.aamg),
    },
    smokeDispensers: mapSmokeDispensers(content.smoke_dispensers),
    movement: {
      mp: content.movement.mp,
      gp: content.movement.gp,
      red: content.movement.red,
      truck: content.movement.truck,
      amphibious: content.movement.amphibious,
    },
    crew: {
      survival: content.crew.survival,
      brewUp: content.crew.brew_up,
      passenger: content.crew.passenger,
    },
    breakdown: mapBreakdown(content.breakdown),
    x: content.x,
    ife: content.ife,
    rof: content.rof,
    towingNumber: mapTowingNumber(content.towing_number),
    portagePoints: content.portage_points,
  }
}

function parseOrdnance(datum: GameDatum): AslOrdnance {
  const content = datum.content as unknown as Extract<NormalizedUnitContent, { kind: 'ordnance' }>
  const base = parseUnitBase(datum, 'ordnance')
  return {
    ...base,
    kind: 'ordnance',
    specialRaw: stringOrEmpty(content.special_raw),
    rof: content.rof,
    breakdown: mapBreakdown(content.breakdown),
    range: content.range,
    manhandling: content.manhandling,
  }
}

/** Parse one normalized Game data record into a typed ASL unit, or null for other types. */
export function parseAslUnit(datum: GameDatum): AslUnit | null {
  if (datum.type === 'vehicle') return parseVehicle(datum)
  if (datum.type === 'ordnance') return parseOrdnance(datum)
  return null
}

/** Parse the active vehicle and ordnance Game data projections. */
export function parseAslUnits(
  vehicles: readonly GameDatum[],
  ordnance: readonly GameDatum[],
): AslUnit[] {
  const units: AslUnit[] = []
  for (const datum of vehicles) {
    if (datum.type === 'vehicle') units.push(parseVehicle(datum))
  }
  for (const datum of ordnance) {
    if (datum.type === 'ordnance') units.push(parseOrdnance(datum))
  }
  return units
}

/** Human-readable nation label while keeping raw nation values as data keys. */
export function formatNation(nation: string): string {
  const trimmed = nation.trim()
  if (trimmed === '') return ''
  if (trimmed.toLowerCase() === 'us') return 'US'
  return trimmed
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

/** Nations present in the unit list, sorted alphabetically (raw values). */
export function referenceNations(units: readonly AslUnit[]): string[] {
  const nations = new Set<string>()
  for (const unit of units) {
    if (unit.nation !== '') nations.add(unit.nation)
  }
  return [...nations].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

function compareUnits(a: AslUnit, b: AslUnit): number {
  const byName = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  if (byName !== 0) return byName
  const byNation = a.nation.localeCompare(b.nation, undefined, { sensitivity: 'base' })
  if (byNation !== 0) return byNation
  return a.id.localeCompare(b.id)
}

function nameMatchRank(name: string, query: string): number | null {
  const normalizedName = name.toLocaleLowerCase()
  const normalizedQuery = query.trim().toLocaleLowerCase()
  if (normalizedQuery === '') return 0
  if (normalizedName === normalizedQuery) return 0
  if (normalizedName.startsWith(normalizedQuery)) return 1
  if (normalizedName.includes(normalizedQuery)) return 2
  return null
}

/**
 * Filter and order the Reference list: case-insensitive name search ranked
 * exact → prefix → contains, then alphabetical by name and nation.
 */
export function filterReferenceUnits(
  units: readonly AslUnit[],
  filters: AslReferenceFilters,
): AslUnit[] {
  const query = filters.query.trim()
  const matches: Array<{ unit: AslUnit; rank: number }> = []
  for (const unit of units) {
    if (filters.typeFilter !== 'all' && unit.kind !== filters.typeFilter) continue
    if (filters.nation !== null && unit.nation !== filters.nation) continue
    const rank = nameMatchRank(unit.name, query)
    if (rank === null) continue
    matches.push({ unit, rank })
  }
  matches.sort((a, b) => {
    if (query !== '' && a.rank !== b.rank) return a.rank - b.rank
    return compareUnits(a.unit, b.unit)
  })
  return matches.map((match) => match.unit)
}

export function formatTargetSize(size: AslTargetSize): string {
  if (size.value === null) return 'Not listed'
  if (size.nonstandard || size.name === null) {
    return `${formatSignedNumber(size.value)} (non-standard)`
  }
  return `${size.name} (${formatSignedNumber(size.value)})`
}

export function formatRf(rf: AslRf | null): string {
  if (rf === null) return ''
  return rf.to === null ? String(rf.from) : `${rf.from}-${rf.to}`
}

export function formatUnitDates(dates: AslUnitDates): string {
  if (!dates.start && !dates.end) return ''
  if (dates.start && dates.end && dates.start.year === dates.end.year && dates.start.month === dates.end.month) {
    return formatDatePoint(dates.start)
  }
  if (!dates.start) return `– ${formatDatePoint(dates.end)}`
  if (!dates.end) return `${formatDatePoint(dates.start)} –`
  return `${formatDatePoint(dates.start)} – ${formatDatePoint(dates.end)}`
}

function formatDatePoint(point: AslDatePoint | null): string {
  if (!point) return ''
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ]
  return point.month === null
    ? String(point.year)
    : `${months[point.month - 1] ?? point.month} ${point.year}`
}

function formatDateRange(start: AslDatePoint | null, end: AslDatePoint | null): string {
  if (!start && !end) return 'all dates'
  return `${start ? formatDatePoint(start) : 'start'} – ${end ? formatDatePoint(end) : 'onward'}`
}

const ARMOR_FACINGS: ReadonlyArray<{ facing: AslArmorFacing; label: string }> = [
  { facing: 'front', label: 'Front' },
  { facing: 'side', label: 'Side' },
  { facing: 'rear', label: 'Rear' },
]

const ARMOR_ASPECTS: ReadonlyArray<{ aspect: AslArmorAspect; label: string }> = [
  { aspect: 'hull', label: 'Hull' },
  { aspect: 'turret', label: 'Turret' },
]

function armorAspectLabel(aspectKey: string): string {
  const [facing = '', aspect = ''] = aspectKey.split('.')
  const facingLabel =
    ARMOR_FACINGS.find((entry) => entry.facing === facing)?.label ?? facing
  const aspectLabel = ARMOR_ASPECTS.find((entry) => entry.aspect === aspect)?.label ?? aspect
  return `${facingLabel} ${aspectLabel.toLowerCase()}`.trim()
}

/** Build a game-like 3×2 armor grid from derived compact armor cells. */
export function buildArmorDetail(armor: AslArmor): AslArmorDetail {
  const rows = ARMOR_ASPECTS.map(({ aspect, label }) => ({
    aspect,
    label,
    cells: ARMOR_FACINGS.map(({ facing }) => {
      const cell = armor.cells[facing][aspect]
      const facingLabel = ARMOR_FACINGS.find((entry) => entry.facing === facing)!.label
      const aspectLabel = label.toLowerCase()
      if (cell.unarmored) {
        const partial = cell.partialUnarmored
        return {
          facing,
          aspect,
          af: cell.af,
          state: partial ? ('partial-unarmored' as const) : ('unarmored' as const),
          display: 'u',
          accessibleLabel: `${facingLabel} ${aspectLabel}: ${partial ? 'partially unarmored' : 'unarmored'}`,
        }
      }
      return {
        facing,
        aspect,
        af: cell.af,
        state: 'armored' as const,
        display: cell.af === null ? '—' : String(cell.af),
        accessibleLabel: `${facingLabel} ${aspectLabel}: ${cell.af === null ? 'armor factor not listed' : `armor factor ${cell.af}`}`,
      }
    }),
  }))

  const statusLabel =
    armor.status === 'partial'
      ? `Partial (${armor.partialKind ?? 'u'})`
      : armor.status === 'armored'
        ? 'Armored'
        : 'Unarmored'

  let partialSummary: string | null = null
  if (armor.status === 'unarmored') {
    partialSummary = 'All aspects unarmored.'
  } else if (armor.status === 'partial') {
    const unarmoredLabels = armor.unarmoredAspects.map(armorAspectLabel)
    partialSummary =
      unarmoredLabels.length > 0
        ? `Unarmored: ${unarmoredLabels.join(', ')}.`
        : 'Partial armor.'
  }

  return {
    status: armor.status,
    statusLabel,
    partialSummary,
    columns: ARMOR_FACINGS.map(({ facing, label }) => ({ facing, label })),
    rows,
    adjustments: armor.adjustments.map((adjustment) => ({
      raw: adjustment.raw,
      sign: adjustment.sign,
      facings: [...adjustment.facings],
    })),
  }
}

export function formatArmor(armor: AslArmor): string {
  if (armor.unarmored) return 'Unarmored'
  const cell = (facing: 'front' | 'side' | 'rear'): string => {
    const h = armor.cells[facing].hull.af
    const t = armor.cells[facing].turret.af
    return `${facing[0]!.toUpperCase() + facing.slice(1)} H${h ?? 'u'}/T${t ?? 'u'}`
  }
  const cells = `${cell('front')}, ${cell('side')}, ${cell('rear')}`
  if (armor.partialUnarmored) {
    return `Partial — ${cells} [unarmored: ${armor.unarmoredAspects.join(', ')}]`
  }
  return `Armored — ${cells}`
}

function formatAmmoEntry(entry: AslAmmoDetailEntry): string {
  const schedules = entry.schedules
    .map((schedule) => {
      const number = schedule.number === null ? '' : `${schedule.number} `
      const theater = schedule.theater ? ` (${schedule.theater})` : ''
      const unknown =
        schedule.unknownTokens.length > 0 ? ` [unparsed: ${schedule.unknownTokens.join(', ')}]` : ''
      return `${number}${schedule.availability}${theater}${unknown}`.trim()
    })
    .join('; ')
  const extraUnknown =
    entry.unknownTokens.length > 0
      ? ` [unparsed: ${entry.unknownTokens.join(', ')}]`
      : ''
  const theater = entry.theater ? ` (${entry.theater})` : ''
  const scheduleText = schedules ? `: ${schedules}` : ''
  return `${entry.type}${theater}${scheduleText}${extraUnknown}`
}

export function formatAmmo(ammo: readonly AslAmmoEntry[]): string {
  return buildAmmoDetail(ammo).map(formatAmmoEntry).join('; ')
}

/** Build one structured ammo presentation row per ammo type with separate schedules. */
export function buildAmmoDetail(ammo: readonly AslAmmoEntry[]): AslAmmoDetailEntry[] {
  return ammo.map((entry) => {
    const schedules: AslAmmoDetailEntry['schedules'] = entry.depletion.map((schedule) => ({
      number: schedule.number,
      numberDisplay: schedule.number === null ? '—' : String(schedule.number),
      availability: formatDateRange(schedule.start, schedule.end),
      theater: schedule.theater,
      unknownTokens: [...schedule.unknownTokens],
    }))
    const labelParts: string[] = [entry.type]
    if (entry.theater) labelParts.push(entry.theater)
    for (const schedule of schedules) {
      const theater = schedule.theater && schedule.theater !== entry.theater ? ` ${schedule.theater}` : ''
      labelParts.push(
        `${schedule.numberDisplay} ${schedule.availability}${theater}${schedule.unknownTokens.length > 0 ? ` unparsed ${schedule.unknownTokens.join(', ')}` : ''}`,
      )
    }
    if (entry.unknownTokens.length > 0) {
      labelParts.push(`unparsed ${entry.unknownTokens.join(', ')}`)
    }
    return {
      type: entry.type,
      theater: entry.theater,
      schedules,
      unknownTokens: [...entry.unknownTokens],
      accessibleLabel: labelParts.join(': '),
    }
  })
}

/** Build readable feature chips while keeping every structured flag/token. */
export function buildFeatureChips(features: AslFeatures): AslFeatureChip[] {
  const chips: AslFeatureChip[] = []
  const flag = (key: string, label: string): void => {
    chips.push({ key, label, kind: 'flag' })
  }
  if (features.qsu) flag('qsu', 'QSU')
  if (features.rfnm) flag('rfnm', 'RFNM')
  if (features.noIf) flag('no_if', 'no IF')
  if (features.nm) flag('nm', 'NM')
  if (features.hD) flag('h_d', 'h-d')
  if (features.noGunshield) flag('no_gunshield', 'no Gunshield')
  if (features.acqNa) flag('acq_na', 'Acq. NA')
  if (features.lowAmmo) flag('low_ammo', 'Low Ammo')
  if (features.crewed) flag('crewed', 'crewed')
  if (features.apcrOnly) flag('apcr_only', 'APCR only')
  if (features.usesApcrTkTable) flag('uses_apcr_tk_table', 'uses APCR TK Table')
  if (features.towingNa) flag('towing_na', 'Towing NA')
  if (features.towingRisk) flag('towing_risk', 'Towing risk')
  if (features.airBurstsNa) flag('air_bursts_na', 'Air Bursts NA')
  if (features.oba) flag('oba', 'OBA')
  if (features.noOba) flag('no_oba', 'no OBA')
  if (features.hasIfe) {
    flag(
      'has_ife',
      features.ifeBreakdown === null ? 'IFE' : `IFE=B${features.ifeBreakdown}`,
    )
  }
  if (features.multipleTkDr !== null) {
    flag('multiple_tk_dr', `${features.multipleTkDr} TK DR`)
  }
  if (features.portagePoints !== null) {
    const dm =
      features.portagePointsDismounted !== null
        ? ` (${features.portagePointsDismounted}PP dm)`
        : ''
    flag('portage_points', `${features.portagePoints}PP${dm}`)
  }
  if (features.limberedFire !== null) {
    flag(
      'limbered_fire',
      features.limberedFire === '' ? 'LF' : `LF [${features.limberedFire}]`,
    )
  }
  if (features.towed) {
    const from = features.towedFrom ? ` from ${formatDatePoint(features.towedFrom)}` : ''
    flag('towed', `Towed${from}`)
  }
  features.ruleTokens.forEach((token, index) => {
    chips.push({ key: `rule-token-${index}`, label: token, kind: 'rule-token' })
  })
  features.unknownTokens.forEach((token, index) => {
    chips.push({ key: `unknown-${index}`, label: `unparsed: ${token}`, kind: 'unknown' })
  })
  return chips
}

export function formatFeatures(features: AslFeatures): string {
  return buildFeatureChips(features)
    .map((chip) => chip.label)
    .join(', ')
}

function hasFeatures(features: AslFeatures): boolean {
  return formatFeatures(features) !== ''
}

function weaponDisplay(weapon: AslWeaponProfile): string {
  const extras: string[] = []
  if (weapon.mount) extras.push(weapon.mount)
  if (weapon.kind !== 'gun') extras.push(weapon.kind)
  if (weapon.noAp) extras.push('no AP')
  if (weapon.noHe) extras.push('no HE')
  if (weapon.optional) extras.push('optional')
  const suffix = extras.length > 0 ? ` (${extras.join(', ')})` : ''
  return `${weapon.display}${suffix}`
}

function mgDisplay(factor: AslMgFactor): string {
  const extras: string[] = []
  if (factor.optional) extras.push('optional')
  if (factor.rear) extras.push('rear')
  if (factor.superscripts.length > 0) {
    extras.push(`superscripts: ${factor.superscripts.join(', ')}`)
  }
  if (factor.unknownTokens.length > 0) {
    extras.push(`unparsed: ${factor.unknownTokens.join(', ')}`)
  }
  const suffix = extras.length > 0 ? ` (${extras.join(', ')})` : ''
  return `${factor.display}${suffix}`
}

function usageDisplay(label: string, usage: AslUsageNumber): string {
  const start = usage.availabilityStart ? ` from ${formatDatePoint(usage.availabilityStart)}` : ''
  const unknown =
    usage.unknownTokens.length > 0 ? ` [unparsed: ${usage.unknownTokens.join(', ')}]` : ''
  return `${label} ${usage.usage ?? usage.raw}${start}${unknown}`
}

/** Structured usage stat (smoke discharger/mortar/pots/close defense). */
export function buildUsageDetail(code: string, usage: AslUsageNumber): AslUsageDetail {
  return {
    code,
    usageDisplay: usage.usage === null ? usage.raw : String(usage.usage),
    availabilityLabel: usage.availabilityStart
      ? `from ${formatDatePoint(usage.availabilityStart)}`
      : null,
    unknownTokens: [...usage.unknownTokens],
  }
}

function detailField(
  key: string,
  label: string,
  value: string,
  options: Omit<Partial<AslDetailField>, 'key' | 'label' | 'display'> = {},
): AslDetailField | null {
  if (value.trim() === '') return null
  return {
    ...options,
    key,
    label,
    raw: options.raw ?? value,
    display: value,
    kind: options.kind ?? 'text',
  }
}

const VEHICLE_GROUPS: ReadonlyArray<{
  id: AslDetailGroupId
  title: string
  collapsedByDefault?: boolean
}> = [
  { id: 'armor-target', title: 'Armor/Target' },
  { id: 'armament', title: 'Armament' },
  { id: 'movement', title: 'Movement' },
  { id: 'metadata', title: 'Metadata', collapsedByDefault: true },
]

const ORDNANCE_GROUPS: ReadonlyArray<{
  id: AslDetailGroupId
  title: string
  collapsedByDefault?: boolean
}> = [
  { id: 'weapon', title: 'Weapon' },
  { id: 'metadata', title: 'Metadata', collapsedByDefault: true },
]

function metadataFields(unit: AslUnit): AslDetailField[] {
  const rfNotesMarkup = unit.rfNotes.includes('{{') || /<[a-z!/][^>]*>/i.test(unit.rfNotes)
  return [
    detailField('counters', 'Counters', unit.counters),
    detailField('dates', 'Dates', formatUnitDates(unit.dates)),
    detailField('bpv', 'BPV', unit.bpv),
    detailField('rf', 'RF', formatRf(unit.rf)),
    detailField('rf_notes', 'RF notes', unit.rfNotes, {
      raw: unit.rfNotes,
      kind: rfNotesMarkup ? 'markup' : 'text',
    }),
  ].filter((field): field is AslDetailField => field !== null)
}

const EXCEPTION_FIELD_LABELS: Record<AslExceptionField, string> = {
  armor: 'Armor',
  ammo: 'Ammunition',
  to_kill: 'To Kill',
  rf: 'RF',
  size: 'Size',
  smoke_dispensers: 'Smoke dispensers',
  dates: 'Dates',
  movement: 'Movement',
  range: 'Range',
  features: 'Features',
  weapon: 'Weapon',
  general: 'General',
}

/** Human-readable label for a structured exception's affected field/section. */
export function formatExceptionField(field: AslExceptionField): string {
  return EXCEPTION_FIELD_LABELS[field] ?? field
}

/** Human-readable label for all affected fields of one structured exception. */
export function formatExceptionFields(fields: readonly AslExceptionField[]): string {
  const specific = fields.filter((field) => field !== 'general')
  if (specific.length === 0) return formatExceptionField('general')
  return specific.map(formatExceptionField).join(', ')
}

const DETAIL_FIELD_EXCEPTION_TARGETS: Record<string, readonly AslExceptionField[]> = {
  armor: ['armor'],
  ammo: ['ammo'],
  weapon: ['weapon'],
  sa: ['weapon'],
  csize: ['weapon'],
  rof: ['weapon'],
  bmg: ['weapon'],
  cmg: ['weapon'],
  aamg: ['weapon'],
  features: ['features'],
  size: ['size'],
  tsize: ['size'],
  rf: ['rf'],
  dates: ['dates'],
  mp: ['movement'],
  gp: ['movement'],
  ppt: ['movement'],
  t: ['movement'],
  range: ['range'],
  sd: ['smoke_dispensers'],
  sm: ['smoke_dispensers'],
  sp: ['smoke_dispensers'],
  sn: ['smoke_dispensers'],
}

function exceptionHasText(exception: AslException): boolean {
  return stripDaggerGlyphs(exception.text).trim() !== ''
}

/**
 * Structured exceptions whose allowlisted field targets match one Reference
 * detail field, so they can render beside that field as well as in the
 * Exceptions section.
 */
export function exceptionsForDetailField(unit: AslUnit, fieldKey: string): AslException[] {
  const targets = DETAIL_FIELD_EXCEPTION_TARGETS[fieldKey]
  if (!targets) return []
  return unit.exceptions.filter(
    (exception) =>
      exceptionHasText(exception) &&
      exception.fields.some((field) => targets.includes(field)),
  )
}

function noteRefLabel(ref: AslNoteRef): string {
  if (ref.letter !== null && ref.letter.trim() !== '') return `Note ${ref.letter.trim()}`
  if (ref.rule !== null && ref.rule.trim() !== '') return `Rule ${ref.rule.trim()}`
  return 'Note'
}

function noteRefLinkToken(ref: AslNoteRef, label: string): string | null {
  let target: string | null = null
  if (ref.link) {
    const match = /^\{\{L:([^}]+)\}\}$/.exec(ref.link.trim())
    if (match) target = match[1]!.split('#')[0]?.trim() ?? null
  }
  if (!target && ref.rule) target = ref.rule.trim()
  if (!target) return null
  return `{{L:${target}#${label}}}`
}

function noteRefChip(ref: AslNoteRef): AslNoteRefChip {
  const label = noteRefLabel(ref)
  const superscripts = [...ref.superscripts]
  const modifiers: string[] = [label]
  if (superscripts.length > 0) modifiers.push(`superscript ${superscripts.join(', ')}`)
  if (ref.dagger) modifiers.push('dagger')
  if (ref.struck) modifiers.push('struck through')
  return {
    label,
    link: noteRefLinkToken(ref, label),
    superscripts,
    dagger: ref.dagger,
    struck: ref.struck,
    accessibleLabel: modifiers.join(', '),
  }
}

/** Readable linked note-ref chips for the unit's multi-applicable notes. */
export function noteRefChipsForUnit(unit: AslUnit): AslNoteRefChip[] {
  return unit.noteRefs.map(noteRefChip)
}

function vehicleGroups(unit: AslVehicle): AslDetailGroup[] {
  const armorFields = [
    detailField('size', 'Size', formatTargetSize(unit.targetSize)),
    detailField('armor', 'Armor', formatArmor(unit.armor), {
      kind: 'armor',
      armor: buildArmorDetail(unit.armor),
    }),
    unit.openTopped ? detailField('ot', 'Open topped', 'Yes') : null,
  ].filter((field): field is AslDetailField => field !== null)
  const armamentFields = [
    detailField('weapon', 'Main armament', weaponDisplay(unit.weaponProfile)),
    unit.secondaryWeapon
      ? detailField('sa', 'Secondary armament', weaponDisplay(unit.secondaryWeapon))
      : null,
    unit.ammo.length > 0
      ? detailField('ammo', 'Ammunition', formatAmmo(unit.ammo), {
          kind: 'ammo',
          ammo: buildAmmoDetail(unit.ammo),
        })
      : null,
    hasFeatures(unit.features)
      ? detailField('features', 'Features', formatFeatures(unit.features), {
          kind: 'features',
          featureChips: buildFeatureChips(unit.features),
        })
      : null,
    unit.breakdown.number !== null
      ? detailField(
          'b',
          'Breakdown',
          `${unit.breakdown.number}${unit.breakdown.lowAmmo ? ' (Low Ammo)' : ''}`,
        )
      : null,
    unit.x !== null ? detailField('x', 'X#', String(unit.x)) : null,
    unit.ife !== null ? detailField('ife', 'IFE', String(unit.ife)) : null,
    unit.rof !== null ? detailField('rof', 'ROF', unit.rof) : null,
    unit.machineGuns.bmg
      ? detailField('bmg', 'BMG', mgDisplay(unit.machineGuns.bmg))
      : null,
    unit.machineGuns.cmg
      ? detailField('cmg', 'CMG', mgDisplay(unit.machineGuns.cmg))
      : null,
    unit.machineGuns.aamg
      ? detailField('aamg', 'AAMG', mgDisplay(unit.machineGuns.aamg))
      : null,
    unit.smokeDispensers.discharger
      ? detailField(
          'sd',
          'Smoke discharger',
          usageDisplay('sD', unit.smokeDispensers.discharger),
          {
            kind: 'usage',
            usage: buildUsageDetail('sD', unit.smokeDispensers.discharger),
          },
        )
      : null,
    unit.smokeDispensers.mortar
      ? detailField(
          'sm',
          'Smoke mortar',
          usageDisplay('sM', unit.smokeDispensers.mortar),
          {
            kind: 'usage',
            usage: buildUsageDetail('sM', unit.smokeDispensers.mortar),
          },
        )
      : null,
    unit.smokeDispensers.pots
      ? detailField(
          'sp',
          'Smoke pots',
          usageDisplay('sP', unit.smokeDispensers.pots),
          {
            kind: 'usage',
            usage: buildUsageDetail('sP', unit.smokeDispensers.pots),
          },
        )
      : null,
    unit.smokeDispensers.closeDefense
      ? detailField(
          'sn',
          'Close defense',
          usageDisplay('sN', unit.smokeDispensers.closeDefense),
          {
            kind: 'usage',
            usage: buildUsageDetail('sN', unit.smokeDispensers.closeDefense),
          },
        )
      : null,
  ].filter((field): field is AslDetailField => field !== null)
  const movementFields = [
    unit.movement.mp !== null ? detailField('mp', 'MP', String(unit.movement.mp)) : null,
    unit.movement.gp ? detailField('gp', 'Ground pressure', unit.movement.gp) : null,
    unit.portagePoints !== null
      ? detailField('ppt', 'Portage', `${unit.portagePoints}PP`)
      : null,
    unit.towingNumber
      ? detailField(
          't',
          'Towing',
          `${unit.towingNumber.value}${unit.towingNumber.availabilityStart ? ` from ${formatDatePoint(unit.towingNumber.availabilityStart)}` : ''}${unit.towingNumber.unknownTokens.length > 0 ? ` [unparsed: ${unit.towingNumber.unknownTokens.join(', ')}]` : ''}`,
        )
      : null,
  ].filter((field): field is AslDetailField => field !== null)
  const fieldsByGroup: Record<AslDetailGroupId, AslDetailField[]> = {
    'armor-target': armorFields,
    armament: armamentFields,
    movement: movementFields,
    weapon: [],
    metadata: metadataFields(unit),
  }
  return VEHICLE_GROUPS.map((definition) => ({
    id: definition.id,
    title: definition.title,
    fields: fieldsByGroup[definition.id],
    ...(definition.collapsedByDefault ? { collapsedByDefault: true } : {}),
  })).filter((group) => group.fields.length > 0)
}

function ordnanceGroups(unit: AslOrdnance): AslDetailGroup[] {
  const weaponFields = [
    detailField('csize', 'Caliber size', weaponDisplay(unit.weaponProfile)),
    unit.rof !== null ? detailField('rof', 'ROF', unit.rof) : null,
    unit.breakdown.number !== null
      ? detailField(
          'b',
          'Breakdown',
          `${unit.breakdown.number}${unit.breakdown.lowAmmo ? ' (Low Ammo)' : ''}`,
        )
      : null,
    unit.range !== null ? detailField('range', 'Range', unit.range) : null,
    unit.manhandling !== null
      ? detailField('m', 'Manhandling', String(unit.manhandling))
      : null,
    unit.targetSize.value !== null
      ? detailField('tsize', 'Target size', formatTargetSize(unit.targetSize))
      : null,
    unit.ammo.length > 0
      ? detailField('ammo', 'Ammunition', formatAmmo(unit.ammo), {
          kind: 'ammo',
          ammo: buildAmmoDetail(unit.ammo),
        })
      : null,
    hasFeatures(unit.features)
      ? detailField('features', 'Features', formatFeatures(unit.features), {
          kind: 'features',
          featureChips: buildFeatureChips(unit.features),
        })
      : null,
  ].filter((field): field is AslDetailField => field !== null)
  const fieldsByGroup: Record<AslDetailGroupId, AslDetailField[]> = {
    'armor-target': [],
    armament: [],
    movement: [],
    weapon: weaponFields,
    metadata: metadataFields(unit),
  }
  return ORDNANCE_GROUPS.map((definition) => ({
    id: definition.id,
    title: definition.title,
    fields: fieldsByGroup[definition.id],
    ...(definition.collapsedByDefault ? { collapsedByDefault: true } : {}),
  })).filter((group) => group.fields.length > 0)
}

/** Build non-empty detail groups for a normalized vehicle or ordnance record. */
export function detailGroupsForUnit(unit: AslUnit): AslDetailGroup[] {
  return unit.kind === 'vehicle' ? vehicleGroups(unit) : ordnanceGroups(unit)
}

/** Structured source text used by the To Kill listing matchers (no raw dagger markup). */
export function unitToKillSourceText(unit: AslUnit): string {
  const parts: string[] = [unit.weaponProfile.display]
  parts.push(...unit.features.ruleTokens, ...unit.features.unknownTokens)
  for (const entry of unit.ammo) {
    parts.push(entry.type, ...entry.unknownTokens)
    for (const schedule of entry.depletion) parts.push(...schedule.unknownTokens)
  }
  if (unit.kind === 'ordnance') parts.push(stripHtml(unit.specialRaw))
  return parts.filter((part) => part.trim() !== '').join(' ')
}

/**
 * Raw note/dagger/notes-listing text used by the To Kill listing matchers.
 * Mirrors the pre-schema-cleanup `[note, dagger, notes]` input without adding
 * fields beyond those three source equivalents.
 */
export function unitToKillNotesText(unit: AslUnit): string {
  const parts: string[] = [unit.note]
  for (const exception of unit.exceptions) parts.push(exception.text)
  for (const ref of unit.noteRefs) {
    const target = ref.link ?? [ref.rule, ref.letter].filter((part): part is string => part !== null && part.trim() !== '').join(' ')
    parts.push(target, ...ref.superscripts)
  }
  return parts.filter((part) => part.trim() !== '').join(' ')
}

/**
 * Derive the TH colour for a selected unit profile per the simple A.25 rules.
 * Uncertainty is never hidden: ambiguous cases return black plus `verifyNote`.
 */
export function deriveUnitThColor(
  unit: AslUnit,
  options: AslThColorOptions = {},
): AslThColorDerivation {
  const profile = unit.weaponProfile
  const reasons: string[] = []

  if (options.captured === true || options.nonQualified === true) {
    reasons.push(
      options.captured === true
        ? 'Captured weapon uses the red TH# (C.5.8).'
        : 'Weapon manned by a non-qualified unit uses the red TH# (C.5.8).',
    )
    return { color: 'red', reasons, verifyNote: null }
  }

  if (options.targetType === 'area') {
    reasons.push('Area Target Type always uses the red Basic TH# (C.3.3).')
    return { color: 'red', reasons, verifyNote: null }
  }

  if (profile.isMg || profile.isLatw) {
    reasons.push('ATR/MG main armament uses the black TH# unless captured.')
    return { color: 'black', reasons, verifyNote: null }
  }

  const nameText = unit.name.toLowerCase()
  const isPartizan =
    unit.nation.trim().toLowerCase() === 'partizan' ||
    /\bpartisans?\b/.test(nameText)
  if (isPartizan) {
    reasons.push('Partisan ordnance uses the red TH# except ATR/MG (A.25.2.4.2).')
    return { color: 'red', reasons, verifyNote: null }
  }

  const nation = unit.nation.trim().toLowerCase()
  if (nation === 'italian') {
    reasons.push('Italian ordnance uses the red TH# except ATR/MG (A.25.6).')
    return { color: 'red', reasons, verifyNote: null }
  }

  if (nation === 'french') {
    if (unit.kind === 'vehicle') {
      reasons.push('French vehicles use the red TH# except MG main armament (A.25.5.2).')
      return { color: 'red', reasons, verifyNote: null }
    }
    reasons.push('French ordnance other than vehicles uses the black TH# (A.25.5.2).')
    return { color: 'black', reasons, verifyNote: null }
  }

  const isUsBuilt = nation === 'us' || /\(a\)/.test(unit.name)
  if (isUsBuilt) {
    const startYear = unit.dates.start?.year ?? null
    const endYear = unit.dates.end?.year ?? null
    if (endYear !== null && endYear < 1944) {
      reasons.push('U.S.-built AFV/ordnance uses the red TH# prior to 1944 (A.25.3.2).')
      return { color: 'red', reasons, verifyNote: null }
    }
    if (startYear !== null && startYear >= 1944) {
      reasons.push('U.S.-built AFV/ordnance uses the black TH# from 1944 (A.25.3.2).')
      return { color: 'black', reasons, verifyNote: null }
    }
    reasons.push('U.S.-built AFV/ordnance colour depends on the scenario year (A.25.3.2).')
    const verifyNote =
      startYear !== null && endYear !== null
        ? 'Verify A.25.3.2 for the scenario date: U.S.-built equipment uses red TH# before 1944 and black thereafter.'
        : 'Verify A.25.3.2: U.S.-built equipment uses red TH# before 1944 and black thereafter; unit dates were not resolved.'
    return { color: 'black', reasons, verifyNote }
  }

  reasons.push('No specific nationality/name TH-colour rule was identified.')
  return {
    color: 'black',
    reasons,
    verifyNote: 'Verify A.25 TH-colour rules for this unit.',
  }
}

/**
 * Manual weapon profiles never get a silent colour: null stays an explicit
 * choice requirement until the user picks black or red.
 */
export function manualThColorChoice(color: AslThColor | null): {
  color: AslThColor | null
  requiresChoice: boolean
} {
  return color === null ? { color: null, requiresChoice: true } : { color, requiresChoice: false }
}
