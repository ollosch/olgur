import type { GameDatum } from '@/types/domain'
import { formatSigned as formatSignedNumber } from '@/tools/tank/lib/util'
import { AF_SEQUENCE } from '@/tools/tank/lib/toKillTables'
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
  AslExceptionSubject,
  AslFeatureChip,
  AslFeatures,
  AslMgFactor,
  AslMovement,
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
} from '@/tools/tank/types'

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
    superscripts: [...ref.superscripts],
    dagger: ref.dagger,
    struck: ref.struck,
  }
}

function mapException(exception: NormalizedException): AslException {
  return {
    subjects: [...exception.subjects],
    text: stripDaggerGlyphs(exception.text),
  }
}

function mapFeatures(features: NormalizedFeatures): AslFeatures {
  const mapped: AslFeatures = {}
  const flag = (key: keyof NormalizedFeatures, target: keyof AslFeatures): void => {
    if (features[key] === true) {
      ;(mapped[target] as boolean | undefined) = true
    }
  }
  flag('qsu', 'qsu')
  flag('rfnm', 'rfnm')
  flag('no_if', 'noIf')
  flag('nm', 'nm')
  flag('h_d', 'hD')
  flag('no_gunshield', 'noGunshield')
  flag('acq_na', 'acqNa')
  flag('crewed', 'crewed')
  flag('apcr_only', 'apcrOnly')
  flag('uses_apcr_tk_table', 'usesApcrTkTable')
  flag('towing_na', 'towingNa')
  flag('towing_risk', 'towingRisk')
  flag('air_bursts_na', 'airBurstsNa')
  flag('oba', 'oba')
  flag('no_oba', 'noOba')
  flag('gyrostabilizer', 'gyrostabilizer')
  flag('towed', 'towed')
  if (features.multiple_tk_dr !== undefined && features.multiple_tk_dr !== null) {
    mapped.multipleTkDr = features.multiple_tk_dr
  }
  if (features.portage_capacity !== undefined && features.portage_capacity !== null) {
    mapped.portageCapacity = features.portage_capacity
  }
  if (features.portage_cost !== undefined && features.portage_cost !== null) {
    mapped.portageCost = features.portage_cost
  }
  if (
    features.portage_cost_dismounted !== undefined &&
    features.portage_cost_dismounted !== null
  ) {
    mapped.portageCostDismounted = features.portage_cost_dismounted
  }
  if (features.limbered_fire !== undefined && features.limbered_fire !== null) {
    mapped.limberedFire = features.limbered_fire
  }
  const towedFrom = mapDatePoint(features.towed_from ?? null)
  if (towedFrom) mapped.towedFrom = towedFrom
  if (features.ap_tk !== undefined && features.ap_tk !== null) {
    mapped.apTk = features.ap_tk
  }
  return mapped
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
    fp: raw.fp ?? null,
    optional: raw.optional === true,
    rearFp: raw.rear_fp ?? null,
    rearOptional: raw.rear_optional === true,
    markers: [...(raw.markers ?? [])],
  }
}

function mapUsageNumber(raw: NormalizedVehicle['smoke_dispensers']['discharger']): AslUsageNumber | null {
  if (raw === null) return null
  return {
    usage: raw.usage,
    from: mapDatePoint(raw.from),
    to: mapDatePoint(raw.to),
  }
}

function mapBreakdown(raw: NormalizedVehicle['breakdown']): AslBreakdown {
  return {
    b: raw.b,
    x: raw.x,
    r: raw.r,
    lowAmmo: raw.low_ammo === true,
    forFlamethrower: raw.for_flamethrower === true,
  }
}

function mapTowingNumber(
  raw: NormalizedVehicle['towing_number'],
): AslTowingNumber | null {
  if (raw === null) return null
  return {
    value: raw.value,
    from: mapDatePoint(raw.from),
    to: mapDatePoint(raw.to),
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
    thColor: content.th_color ?? null,
    weaponProfile: mapWeapon(content.weapon, content.ammo, content.features, unitKind),
    ammo,
    features: mapFeatures(content.features),
    ife: content.ife ?? null,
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
      groundPressure: content.movement.ground_pressure,
      redMp: content.movement.red_mp,
      asTruck: content.movement.as_truck,
      amphibiousMp: content.movement.amphibious_mp,
    },
    crew: {
      survival: content.crew.survival,
      brewUp: content.crew.brew_up,
      passengerOnlyCs: content.crew.passenger_only_cs,
    },
    breakdown: mapBreakdown(content.breakdown),
    rof: content.rof,
    towingNumber: mapTowingNumber(content.towing_number),
  }
}

function parseOrdnance(datum: GameDatum): AslOrdnance {
  const content = datum.content as unknown as Extract<NormalizedUnitContent, { kind: 'ordnance' }>
  const base = parseUnitBase(datum, 'ordnance')
  return {
    ...base,
    kind: 'ordnance',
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
 * Search units by display name only, ignoring metadata. Matching is
 * case-insensitive and trimmed, ranked exact → prefix → contains, then
 * alphabetical by name/nation/id. An empty query returns every unit sorted
 * alphabetically.
 */
export function searchUnitsByName(units: readonly AslUnit[], query: string): AslUnit[] {
  const trimmed = query.trim()
  if (trimmed === '') return [...units].sort(compareUnits)

  const matches: Array<{ unit: AslUnit; rank: number }> = []
  for (const unit of units) {
    const rank = nameMatchRank(unit.name, trimmed)
    if (rank === null) continue
    matches.push({ unit, rank })
  }
  matches.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    return compareUnits(a.unit, b.unit)
  })
  return matches.map((match) => match.unit)
}

/**
 * Filter and order the Reference list. A non-empty name search ignores type and
 * nation filters and ranks exact → prefix → contains, then alphabetical. With
 * an empty query, type/nation filters browse alphabetically; no filters at all
 * yields the empty default browse list.
 */
export function filterReferenceUnits(
  units: readonly AslUnit[],
  filters: AslReferenceFilters,
): AslUnit[] {
  const query = filters.query.trim()
  if (query !== '') return searchUnitsByName(units, query)

  if (filters.typeFilter === null && filters.nation === null) return []

  const matches: AslUnit[] = []
  for (const unit of units) {
    if (filters.typeFilter !== null && unit.kind !== filters.typeFilter) continue
    if (filters.nation !== null && unit.nation !== filters.nation) continue
    matches.push(unit)
  }
  return matches.sort(compareUnits)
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

/** Build readable feature chips for the sparse structured feature flags/values. */
export function buildFeatureChips(features: AslFeatures): AslFeatureChip[] {
  const chips: AslFeatureChip[] = []
  const flag = (key: string, label: string): void => {
    chips.push({ key, label, kind: 'flag' })
  }
  if (features.qsu === true) flag('qsu', 'QSU')
  if (features.rfnm === true) flag('rfnm', 'RFNM')
  if (features.noIf === true) flag('no_if', 'no IF')
  if (features.nm === true) flag('nm', 'NM')
  if (features.hD === true) flag('h_d', 'h-d')
  if (features.noGunshield === true) flag('no_gunshield', 'no Gunshield')
  if (features.acqNa === true) flag('acq_na', 'Acq. NA')
  if (features.crewed === true) flag('crewed', 'crewed')
  if (features.apcrOnly === true) flag('apcr_only', 'APCR only')
  if (features.usesApcrTkTable === true) flag('uses_apcr_tk_table', 'uses APCR TK Table')
  if (features.towingNa === true) flag('towing_na', 'Towing NA')
  if (features.towingRisk === true) flag('towing_risk', 'Towing risk')
  if (features.airBurstsNa === true) flag('air_bursts_na', 'Air Bursts NA')
  if (features.oba === true) flag('oba', 'OBA')
  if (features.noOba === true) flag('no_oba', 'no OBA')
  if (features.gyrostabilizer === true) flag('gyrostabilizer', 'Gyrostabilizer')
  if (features.apTk !== undefined) flag('ap_tk', `AP TK# ${features.apTk}`)
  if (features.multipleTkDr !== undefined) {
    flag('multiple_tk_dr', `${features.multipleTkDr} TK DR`)
  }
  if (features.portageCost !== undefined) {
    const dm =
      features.portageCostDismounted !== undefined
        ? ` (${features.portageCostDismounted}PP dm)`
        : ''
    flag('portage_cost', `${features.portageCost}PP${dm}`)
  }
  if (features.limberedFire !== undefined) {
    flag(
      'limbered_fire',
      features.limberedFire === '' ? 'LF' : `LF [${features.limberedFire}]`,
    )
  }
  if (features.towed === true) {
    const from = features.towedFrom ? ` from ${formatDatePoint(features.towedFrom)}` : ''
    flag('towed', `Towed${from}`)
  }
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
  const primaryParts: string[] = []
  if (factor.fp !== null) primaryParts.push(factor.fp)
  if (factor.rearFp !== null) {
    primaryParts.push(`${factor.rearOptional ? 'Opt' : ''}R${factor.rearFp}`)
  }
  const extras: string[] = []
  if (factor.optional) extras.push('optional')
  if (factor.markers.length > 0) extras.push(`markers: ${factor.markers.join(', ')}`)
  const suffix = extras.length > 0 ? ` (${extras.join(', ')})` : ''
  return `${primaryParts.join(' ')}${suffix}`
}

function formatDateWindow(from: AslDatePoint | null, to: AslDatePoint | null): string | null {
  if (!from && !to) return null
  if (from && !to) return `from ${formatDatePoint(from)}`
  if (from && to) {
    return `from ${formatDatePoint(from)} to ${formatDatePoint(to)}`
  }
  return `to ${formatDatePoint(to)}`
}

function usageDisplay(label: string, usage: AslUsageNumber): string {
  const window = formatDateWindow(usage.from, usage.to)
  return `${label} ${usage.usage}${window ? ` ${window}` : ''}`
}

/** Structured usage stat (smoke discharger/mortar/pots/close defense). */
export function buildUsageDetail(code: string, usage: AslUsageNumber): AslUsageDetail {
  return {
    code,
    usageDisplay: String(usage.usage),
    availabilityLabel: formatDateWindow(usage.from, usage.to),
  }
}

function formatTowingNumber(towing: AslTowingNumber): string {
  const window = formatDateWindow(towing.from, towing.to)
  return `${towing.value}${window ? ` ${window}` : ''}`
}

function breakdownDisplay(breakdown: AslBreakdown): string | null {
  const flags: string[] = []
  if (breakdown.lowAmmo) flags.push('Low Ammo')
  if (breakdown.forFlamethrower) flags.push('Flamethrower')
  if (breakdown.b !== null) {
    return flags.length > 0 ? `${breakdown.b} (${flags.join(', ')})` : String(breakdown.b)
  }
  return flags.length > 0 ? flags.join(', ') : null
}

const GROUND_PRESSURE_LABELS: Record<AslMovement['groundPressure'], string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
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

const EXCEPTION_SUBJECT_LABELS: Record<AslExceptionSubject, string> = {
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
  secondary_weapon: 'Secondary weapon',
  towing: 'Towing',
  other: 'Other',
  general: 'General',
}

/** Human-readable label for one structured exception subject. */
export function formatExceptionSubject(subject: AslExceptionSubject): string {
  return EXCEPTION_SUBJECT_LABELS[subject] ?? subject
}

/** Human-readable label for all subjects of one structured exception. */
export function formatExceptionSubjects(subjects: readonly AslExceptionSubject[]): string {
  const specific = subjects.filter((subject) => subject !== 'general')
  if (specific.length === 0) return formatExceptionSubject('general')
  return specific.map(formatExceptionSubject).join(', ')
}

const DETAIL_FIELD_EXCEPTION_TARGETS: Record<string, readonly AslExceptionSubject[]> = {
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
  red_mp: ['movement'],
  as_truck: ['movement'],
  amphibious_mp: ['movement'],
  cs: ['movement'],
  brew_up: ['movement'],
  passenger_only_cs: ['movement'],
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
      exception.subjects.some((subject) => targets.includes(subject)),
  )
}

function noteRefLabel(ref: AslNoteRef): string {
  if (ref.letter !== null && ref.letter.trim() !== '') return `Note ${ref.letter.trim()}`
  if (ref.rule !== null && ref.rule.trim() !== '') return `Rule ${ref.rule.trim()}`
  return 'Note'
}

function noteRefLinkToken(ref: AslNoteRef, label: string): string | null {
  const rule = ref.rule?.trim()
  if (!rule) return null
  return `{{L:${rule}#${label}}}`
}

function noteRefChip(ref: AslNoteRef): AslNoteRefChip {
  const baseLabel = noteRefLabel(ref)
  const label = ref.struck ? `${baseLabel}\u0338` : baseLabel
  const superscripts = [...ref.superscripts]
  const modifiers: string[] = [baseLabel]
  if (superscripts.length > 0) modifiers.push(`superscript ${superscripts.join(', ')}`)
  if (ref.dagger) modifiers.push('dagger')
  if (ref.struck) modifiers.push('struck through (negated)')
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
    breakdownDisplay(unit.breakdown) !== null
      ? detailField('b', 'Breakdown', breakdownDisplay(unit.breakdown)!)
      : null,
    unit.breakdown.x !== null
      ? detailField('x', 'X#', String(unit.breakdown.x))
      : null,
    unit.breakdown.r !== null
      ? detailField('r', 'Repair', `R${unit.breakdown.r}`)
      : null,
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
    detailField('gp', 'Ground pressure', GROUND_PRESSURE_LABELS[unit.movement.groundPressure]),
    unit.movement.redMp ? detailField('red_mp', 'Red MP', 'Yes') : null,
    unit.movement.asTruck ? detailField('as_truck', 'As truck', 'Yes') : null,
    unit.movement.amphibiousMp !== null
      ? detailField('amphibious_mp', 'Amphibious MP', String(unit.movement.amphibiousMp))
      : null,
    unit.crew.survival !== null
      ? detailField('cs', 'Crew survival', String(unit.crew.survival))
      : null,
    unit.crew.brewUp ? detailField('brew_up', 'Brew-up', 'Yes') : null,
    unit.crew.passengerOnlyCs
      ? detailField('passenger_only_cs', 'Passenger-only CS', 'Yes')
      : null,
    unit.features.portageCapacity !== undefined
      ? detailField('ppt', 'Portage', `${unit.features.portageCapacity}PP`)
      : null,
    unit.towingNumber
      ? detailField('t', 'Towing', formatTowingNumber(unit.towingNumber))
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
    breakdownDisplay(unit.breakdown) !== null
      ? detailField('b', 'Breakdown', breakdownDisplay(unit.breakdown)!)
      : null,
    unit.breakdown.x !== null
      ? detailField('x', 'X#', String(unit.breakdown.x))
      : null,
    unit.breakdown.r !== null
      ? detailField('r', 'Repair', `R${unit.breakdown.r}`)
      : null,
    unit.ife !== null ? detailField('ife', 'IFE', String(unit.ife)) : null,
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

function deriveRedBefore1944(
  unit: AslUnit,
  reasons: string[],
  messages: {
    early: string
    late: string
    spanning: string
    verify: string
    unknown: string
  },
): AslThColorDerivation {
  const startYear = unit.dates.start?.year ?? null
  const endYear = unit.dates.end?.year ?? null
  if (endYear !== null && endYear < 1944) {
    reasons.push(messages.early)
    return { color: 'red', reasons, verifyNote: null }
  }
  if (startYear !== null && startYear >= 1944) {
    reasons.push(messages.late)
    return { color: 'black', reasons, verifyNote: null }
  }
  reasons.push(messages.spanning)
  const verifyNote =
    startYear !== null && endYear !== null ? messages.verify : messages.unknown
  return { color: 'black', reasons, verifyNote }
}

/**
 * Derive the TH colour for a selected unit profile per the simple A.25 rules
 * plus normalized per-unit overrides. Uncertainty is never hidden: ambiguous
 * cases return black plus `verifyNote`.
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

  if (unit.thColor !== null) {
    if (unit.thColor === 'red' || unit.thColor === 'black') {
      reasons.push(`Per-unit TH-colour override: ${unit.thColor} TH#.`)
      return { color: unit.thColor, reasons, verifyNote: null }
    }
    return deriveRedBefore1944(unit, reasons, {
      early: 'Per-unit TH-colour override: red TH# prior to 1944.',
      late: 'Per-unit TH-colour override: black TH# from 1944.',
      spanning: 'Per-unit TH-colour override: red TH# prior to 1944 and black from 1944.',
      verify:
        'Verify the scenario date: this unit uses red TH# prior to 1944 and black TH# from 1944.',
      unknown:
        'Verify the scenario date: this unit uses red TH# prior to 1944 and black TH# from 1944; unit dates were not resolved.',
    })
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
    return deriveRedBefore1944(unit, reasons, {
      early: 'U.S.-built AFV/ordnance uses the red TH# prior to 1944 (A.25.3.2).',
      late: 'U.S.-built AFV/ordnance uses the black TH# from 1944 (A.25.3.2).',
      spanning: 'U.S.-built AFV/ordnance colour depends on the scenario year (A.25.3.2).',
      verify:
        'Verify A.25.3.2 for the scenario date: U.S.-built equipment uses red TH# before 1944 and black thereafter.',
      unknown:
        'Verify A.25.3.2: U.S.-built equipment uses red TH# before 1944 and black thereafter; unit dates were not resolved.',
    })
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
