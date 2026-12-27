import type { GameDatum } from '@/types/domain'
import type {
  AslAmmoAvailability,
  AslArmorProfile,
  AslBarrel,
  AslDetailField,
  AslDetailGroup,
  AslDetailGroupId,
  AslGunType,
  AslNormalizedText,
  AslOrdnance,
  AslReferenceTypeFilter,
  AslTargetType,
  AslTextSegment,
  AslThColor,
  AslThColorDerivation,
  AslUnit,
  AslUnitDateSpan,
  AslUnitKind,
  AslVehicle,
  AslWeaponProfile,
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

/** Strip HTML tags and decode entities for plain display text. */
export function stripHtml(value: unknown): string {
  const raw = asString(value)
  if (raw === '') return ''
  return decodeHtmlEntities(
    raw
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, ''),
  ).trim()
}

/** Build the string-only field map for a raw content record. */
export function stringFields(content: unknown): Record<string, string> {
  if (content === null || typeof content !== 'object' || Array.isArray(content)) return {}
  const fields: Record<string, string> = {}
  for (const [key, value] of Object.entries(content as Record<string, unknown>)) {
    fields[key] = asString(value)
  }
  return fields
}

interface ActiveMarks {
  overline: number
  underline: number
  superscript: number
}

interface MarkTag {
  tag: string
  overline: boolean
  underline: boolean
  superscript: boolean
}

function isOverlineStyle(tag: string): boolean {
  return /text-decoration\s*:\s*[^;]*overline/i.test(tag)
}

function isUnderlineStyle(tag: string): boolean {
  return /text-decoration\s*:\s*[^;]*underline/i.test(tag)
}

function isLineThroughStyle(tag: string): boolean {
  return /text-decoration\s*:\s*[^;]*line-through/i.test(tag)
}

/**
 * Normalize a raw marked string (for example `csize`, `am`, or `special`)
 * into ordered segments and metadata without losing the base string.
 *
 * Recognized marks:
 * - `<span style="text-decoration:overline">…</span>` → overline
 * - `<span style="text-decoration:underline">…</span>` / `<u>` → underline
 * - `<sup>…</sup>` → superscript footnote text
 *
 * Other tags (for example `<b>`/`<i>`) are stripped while keeping their text.
 */
export function normalizeMarkedText(value: unknown): AslNormalizedText {
  const raw = asString(value)
  const input = raw.trim()
  const segments: AslTextSegment[] = []
  const marks: ActiveMarks = { overline: 0, underline: 0, superscript: 0 }
  const stack: MarkTag[] = []
  const tagPattern = /<[^>]*>/g
  let cursor = 0
  let overline = false
  let underline = false

  const appendText = (text: string): void => {
    if (text === '') return
    const decoded = decodeHtmlEntities(text)
    if (decoded === '') return
    segments.push({
      text: decoded,
      overline: marks.overline > 0,
      underline: marks.underline > 0,
      superscript: marks.superscript > 0,
    })
  }

  let match: RegExpExecArray | null = tagPattern.exec(input)
  while (match !== null) {
    appendText(input.slice(cursor, match.index))
    const tag = match[0]
    const trimmed = tag.trim()
    const closing = /^<\s*\//.test(trimmed)
    const nameMatch = trimmed.match(/^<\s*\/?\s*([a-zA-Z0-9]+)/)
    const name = nameMatch?.[1]?.toLowerCase() ?? ''

    if (trimmed.toLowerCase().startsWith('<br')) {
      appendText('\n')
    } else if (closing) {
      if (name === 'span' || name === 'u' || name === 'ins' || name === 'sup') {
        let index = stack.length - 1
        while (index >= 0 && stack[index]?.tag !== name) index -= 1
        if (index >= 0) {
          const [entry] = stack.splice(index, 1)
          if (entry) {
            if (entry.overline) marks.overline = Math.max(0, marks.overline - 1)
            if (entry.underline) marks.underline = Math.max(0, marks.underline - 1)
            if (entry.superscript) marks.superscript = Math.max(0, marks.superscript - 1)
          }
        }
      }
    } else if (name === 'span') {
      const over = isOverlineStyle(trimmed) && !isLineThroughStyle(trimmed)
      const under = isUnderlineStyle(trimmed)
      if (over) {
        marks.overline += 1
        overline = true
      }
      if (under) {
        marks.underline += 1
        underline = true
      }
      stack.push({ tag: 'span', overline: over, underline: under, superscript: false })
    } else if (name === 'u' || name === 'ins') {
      marks.underline += 1
      underline = true
      stack.push({ tag: name, overline: false, underline: true, superscript: false })
    } else if (name === 'sup') {
      marks.superscript += 1
      stack.push({ tag: 'sup', overline: false, underline: false, superscript: true })
    }

    cursor = match.index + tag.length
    match = tagPattern.exec(input)
  }
  appendText(input.slice(cursor))

  const base = segments
    .filter((segment) => !segment.superscript)
    .map((segment) => segment.text)
    .join('')
    .trim()

  const superscripts: string[] = []
  let insideSuperscript = false
  for (const segment of segments) {
    if (!segment.superscript) {
      insideSuperscript = false
      continue
    }
    if (insideSuperscript) {
      const lastIndex = superscripts.length - 1
      superscripts[lastIndex] = `${superscripts[lastIndex]}${segment.text}`
    } else {
      superscripts.push(segment.text)
      insideSuperscript = true
    }
  }

  return {
    raw,
    base,
    overline,
    underline,
    superscripts,
    segments,
  }
}

/**
 * Convert trusted-shape legacy tags in unit prose into Markdown understood by
 * the safe RuleContent renderer. Unknown/raw HTML is deliberately left alone so
 * the renderer escapes it literally.
 */
export function prepareAslRuleContent(value: unknown): string {
  const raw = asString(value)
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

function hasTruthyFlag(value: unknown): boolean {
  const text = asString(value).trim().toLowerCase()
  return text === '1' || text === 'true' || text === 'yes'
}

function deriveBarrel(suffix: string | undefined): AslBarrel {
  const normalized = (suffix ?? '').toUpperCase()
  if (normalized === 'LL') return 'extraLong'
  if (normalized === 'L') return 'long'
  if (normalized === '*') return 'short'
  return 'none'
}

/** Normalize a vehicle `gt` code into the three To Hit gun types. */
export function normalizeVehicleGunType(gt: unknown, maMount?: unknown): AslGunType {
  const code = stripHtml(gt).trim().toUpperCase()
  switch (code) {
    case 'T':
      return 't'
    case 'ST':
    case 'RST':
    case '1MT':
      return 'st'
    case 'NT':
      return 'nt'
    case 'T-NT':
      return 't'
    case '1MT-NT':
      return 'st'
    case '':
      return stripHtml(maMount).trim().toUpperCase() === 'T' ? 't' : 'nt'
    default:
      return 'nt'
  }
}

/** Normalize an ordnance `special` leading turret code (`T`/`ST`/`NT`), defaulting to NT per C.2.3. */
export function normalizeOrdnanceGunType(special: unknown): AslGunType {
  const base = normalizeMarkedText(special).base
  const first = base.split(/[;,]/, 1)[0]?.trim() ?? ''
  const token = first.split(/[\s[(]/, 1)[0]?.trim().toUpperCase() ?? ''
  if (token === 'T') return 't'
  if (token === 'ST') return 'st'
  return 'nt'
}

function emptyAmmoAvailability(): AslAmmoAvailability {
  return { AP: false, APCR: false, APDS: false, HEAT: false, HE: false, SMOKE: false }
}

function detectAmmoAvailability(
  kind: AslUnitKind,
  fields: Readonly<Record<string, string>>,
  markedWeapon: AslNormalizedText,
): AslAmmoAvailability {
  const availability = emptyAmmoAvailability()
  const noAp =
    kind === 'vehicle' ? hasTruthyFlag(fields['ma_no-AP']) : markedWeapon.overline
  const noHe =
    kind === 'vehicle' ? hasTruthyFlag(fields['ma_no-HE']) : markedWeapon.underline
  const ammoText = [fields.am, fields.special].filter(Boolean).join(' ; ')
  const apcrOnly = /APCR\s+only/i.test(ammoText)

  availability.AP = !noAp && !apcrOnly
  availability.HE = !noHe
  availability.APCR =
    apcrOnly ||
    /(?:^|[\s,;/[(])A(?:\d|<sup)/i.test(ammoText)
  availability.APDS = /(?:^|[\s,;/[(])D\d/i.test(ammoText)
  availability.HEAT = /(?:^|[\s,;/[(])H\d/i.test(ammoText)
  availability.SMOKE =
    /(?:^|[\s,;/[(])s\d/i.test(ammoText) ||
    /(?:^|[\s,;/[(])sm(?=$|[\s,;/\])])/i.test(ammoText)
  return availability
}

function deriveWeaponProfileFromFields(
  kind: AslUnitKind,
  fields: Readonly<Record<string, string>>,
): AslWeaponProfile {
  const rawWeapon = kind === 'vehicle' ? (fields.ma ?? '') : (fields.csize ?? '')
  const marked = normalizeMarkedText(rawWeapon)
  const cleanBase = marked.base.replace(/[†‡]/g, '').trim()
  const upper = cleanBase.toUpperCase()

  const isMg = /\b(?:CMG|BMG|AAMG|MG)\b/.test(upper) || upper === 'MG'
  const isLatw = upper === 'ATR' || /\bATR\b/.test(upper)
  const isDc = /\bDC\b|^DC\b/i.test(cleanBase)
  const caliberMatch = cleanBase.match(/^(\d+(?:\.\d+)?)\s*(LL|L|\*)?/i)
  const parsedCaliber = caliberMatch ? Number(caliberMatch[1]) : Number.NaN
  const caliberMm =
    Number.isFinite(parsedCaliber) && parsedCaliber > 0 ? parsedCaliber : null
  const barrel = caliberMm === null ? 'none' : deriveBarrel(caliberMatch?.[2])

  const isGun = caliberMm !== null && !isMg && !isLatw && !isDc
  const usable = isGun

  let unusableReason: string | null = null
  if (!usable) {
    if (isMg) {
      unusableReason = 'Main armament is a machine gun (MG), not a gun with a caliber.'
    } else if (isLatw) {
      unusableReason = 'Main armament is an ATR/LATW with no gun caliber.'
    } else if (isDc) {
      unusableReason = 'Main armament is a Demo Charge (DC), not a direct-fire gun.'
    } else if (cleanBase === '') {
      unusableReason =
        kind === 'vehicle' ? 'No main armament value.' : 'No caliber size value.'
    } else {
      unusableReason = `Unable to parse a gun caliber from "${cleanBase}".`
    }
  }

  const gunType =
    kind === 'vehicle'
      ? normalizeVehicleGunType(fields.gt, fields.ma_mount)
      : normalizeOrdnanceGunType(fields.special)

  return {
    kind,
    rawWeapon,
    caliberMm,
    barrel,
    isGun,
    isMg,
    isLatw,
    usable,
    unusableReason,
    gunType,
    ammoAvailability: usable
      ? detectAmmoAvailability(kind, fields, marked)
      : emptyAmmoAvailability(),
  }
}

/** Derive a weapon profile from a parsed vehicle or ordnance unit. */
export function deriveWeaponProfile(unit: AslUnit): AslWeaponProfile {
  return deriveWeaponProfileFromFields(unit.kind, unit.fields)
}

/** Parse a vehicle `af`/`ta` pair defensively, flagging edge/unarmored data. */
export function parseArmorProfile(af: unknown, ta: unknown): AslArmorProfile {
  const rawAf = stripHtml(af)
  const rawTa = stripHtml(ta)
  const lowerAf = rawAf.toLowerCase()
  const unarmored = lowerAf === 'u'
  const partialUnarmored = /ut\b/i.test(lowerAf) && lowerAf !== 'u'
  const empty = rawAf === ''
  const issues: string[] = []

  if (empty) issues.push('Armor factor is empty.')
  if (/(^|[^uU])T/.test(rawAf)) issues.push('Armor factor contains an unsupported T code.')
  if (!empty && !unarmored && !/^\d+(?:\/\d+)?(?:\/uT)?$/i.test(rawAf)) {
    issues.push(`Armor factor "${rawAf}" is non-standard.`)
  }
  if (rawTa !== '' && /[a-z✱*]/.test(rawTa)) {
    issues.push(`Target armor adjustment "${rawTa}" is non-standard.`)
  }

  return {
    rawAf,
    rawTa,
    unarmored,
    partialUnarmored,
    empty,
    nonStandard: issues.length > 0,
    issues,
  }
}

function parseVehicle(datum: GameDatum): AslVehicle {
  const fields = stringFields(datum.content)
  const weaponProfile = deriveWeaponProfileFromFields('vehicle', fields)
  return {
    id: datum.id,
    slug: datum.slug,
    moduleId: datum.module_id,
    kind: 'vehicle',
    source: datum,
    fields,
    name: stripHtml(fields.name) || stripHtml(datum.name) || datum.slug,
    nation: stripHtml(fields.nation),
    type: stripHtml(fields.type),
    counters: stripHtml(fields.counters),
    dates: stripHtml(fields.dates),
    note: fields.note ?? '',
    dagger: fields.dagger ?? '',
    notes: fields.notes ?? '',
    weaponProfile,
    armorProfile: parseArmorProfile(fields.af, fields.ta),
    am: normalizeMarkedText(fields.am),
  }
}

function parseOrdnance(datum: GameDatum): AslOrdnance {
  const fields = stringFields(datum.content)
  const weaponProfile = deriveWeaponProfileFromFields('ordnance', fields)
  return {
    id: datum.id,
    slug: datum.slug,
    moduleId: datum.module_id,
    kind: 'ordnance',
    source: datum,
    fields,
    name: stripHtml(fields.name) || stripHtml(datum.name) || datum.slug,
    nation: stripHtml(fields.nation),
    type: stripHtml(fields.type),
    counters: stripHtml(fields.counters),
    dates: stripHtml(fields.dates),
    note: fields.note ?? '',
    dagger: fields.dagger ?? '',
    notes: fields.notes ?? '',
    weaponProfile,
    csize: normalizeMarkedText(fields.csize),
    special: normalizeMarkedText(fields.special),
  }
}

/** Parse one Game data record into a typed ASL unit, or null for other types. */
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

export interface AslReferenceFilters {
  query: string
  typeFilter: AslReferenceTypeFilter
  nation: string | null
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

const VEHICLE_GROUPS: ReadonlyArray<{
  id: AslDetailGroupId
  title: string
  fields: readonly string[]
}> = [
  {
    id: 'identity',
    title: 'Identity',
    fields: ['name', 'nation', 'type', 'counters', 'dates', 'bpv', 'rf'],
  },
  {
    id: 'armor-target',
    title: 'Armor/Target',
    fields: ['size', 'af', 'ta', 'ot'],
  },
  {
    id: 'armament',
    title: 'Armament',
    fields: [
      'ma',
      'ma_mount',
      'ma_no-AP',
      'ma_no-HE',
      'sa',
      'sa_mount',
      'gt',
      'am',
      'b',
      'x',
      'ife',
      'rof',
    ],
  },
  {
    id: 'movement',
    title: 'Movement',
    fields: ['mp', 'gp'],
  },
  {
    id: 'notes',
    title: 'Notes',
    fields: ['note', 'dagger', 'notes'],
  },
]

const ORDNANCE_GROUPS: ReadonlyArray<{
  id: AslDetailGroupId
  title: string
  fields: readonly string[]
}> = [
  {
    id: 'identity',
    title: 'Identity',
    fields: ['name', 'nation', 'type', 'counters', 'dates', 'bpv', 'rf'],
  },
  {
    id: 'weapon',
    title: 'Weapon',
    fields: ['csize', 'rof', 'b', 'range', 'm', 'tsize', 'special'],
  },
  {
    id: 'notes',
    title: 'Notes',
    fields: ['note', 'dagger', 'notes'],
  },
]

const MARKED_FIELDS = new Set(['am', 'csize', 'special'])
const MARKUP_FIELDS = new Set(['note', 'dagger', 'notes'])

function detailFieldForUnit(unit: AslUnit, key: string): AslDetailField | null {
  const raw = unit.fields[key] ?? ''
  if (raw.trim() === '') return null
  if (MARKUP_FIELDS.has(key)) {
    return { key, label: key, raw, display: stripHtml(raw), kind: 'markup' }
  }
  if (MARKED_FIELDS.has(key)) {
    const normalized = normalizeMarkedText(raw)
    return {
      key,
      label: key,
      raw,
      display: normalized.base,
      kind: 'marked',
      normalized,
    }
  }
  return { key, label: key, raw, display: stripHtml(raw), kind: 'text' }
}

/** Build non-empty detail groups for a vehicle or ordnance record. */
export function detailGroupsForUnit(unit: AslUnit): AslDetailGroup[] {
  const definitions = unit.kind === 'vehicle' ? VEHICLE_GROUPS : ORDNANCE_GROUPS
  const groups: AslDetailGroup[] = []
  for (const definition of definitions) {
    const fields = definition.fields
      .map((key) => detailFieldForUnit(unit, key))
      .filter((field): field is AslDetailField => field !== null)
    if (fields.length > 0) {
      groups.push({ id: definition.id, title: definition.title, fields })
    }
  }
  return groups
}

function normalizeYear(value: number): number {
  if (value >= 100) return value
  return 1900 + value
}

/**
 * Extract the start/end year hints from a unit's `dates` string. Month-only
 * tokens are ignored; slash years and two-digit years above 12 are kept.
 */
export function parseUnitDateSpan(dates: unknown): AslUnitDateSpan {
  const base = normalizeMarkedText(dates).base.replace(/[†‡]/g, '').trim()
  if (base === '') return { startYear: null, endYear: null }

  const years: number[] = []
  for (const segment of base.split(/\s*-\s*/)) {
    const slashYear = segment.match(/\/(\d{2})/)
    if (slashYear) {
      years.push(normalizeYear(Number.parseInt(slashYear[1]!, 10)))
      continue
    }
    for (const token of segment.match(/\d{2}/g) ?? []) {
      const value = Number.parseInt(token, 10)
      if (value > 12) years.push(normalizeYear(value))
    }
  }

  if (years.length === 0) return { startYear: null, endYear: null }
  return { startYear: years[0] ?? null, endYear: years[years.length - 1] ?? null }
}

export interface AslThColorOptions {
  targetType?: AslTargetType
  captured?: boolean
  nonQualified?: boolean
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

  const searchableText = [
    unit.name,
    unit.fields.note ?? '',
    unit.fields.dagger ?? '',
    unit.fields.notes ?? '',
    unit.fields.special ?? '',
  ]
    .join(' ')
    .toLowerCase()
  const isPartizan =
    unit.nation.trim().toLowerCase() === 'partizan' ||
    /\bpartisans?\b/.test(searchableText)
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
    const span = parseUnitDateSpan(unit.fields.dates)
    if (span.endYear !== null && span.endYear < 1944) {
      reasons.push('U.S.-built AFV/ordnance uses the red TH# prior to 1944 (A.25.3.2).')
      return { color: 'red', reasons, verifyNote: null }
    }
    if (span.startYear !== null && span.startYear >= 1944) {
      reasons.push('U.S.-built AFV/ordnance uses the black TH# from 1944 (A.25.3.2).')
      return { color: 'black', reasons, verifyNote: null }
    }
    reasons.push('U.S.-built AFV/ordnance colour depends on the scenario year (A.25.3.2).')
    const verifyNote =
      span.startYear !== null && span.endYear !== null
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
