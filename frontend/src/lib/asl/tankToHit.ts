import { deriveUnitThColor, featuresHaveIfe, manualThColorChoice } from '@/lib/asl/units'
import { dedupeStrings, formatSigned } from '@/lib/asl/util'
import { TWO_D6_TOTAL, twoD6ProbabilityAtMost } from '@/lib/twoD6'
import type {
  AslAmmo,
  AslAmmoAvailability,
  AslAttackConditions,
  AslBarrel,
  AslTargetType,
  AslToHitGunType,
  AslThColor,
  AslThColorDerivation,
  AslUnit,
  AslWeaponKind,
  AslWeaponProfile,
} from '@/types/asl'
import type {
  TableDocument,
  TableGridBlock,
  TableGridCell,
  TableModifierEntry,
  TableModifierListBlock,
} from '@/types/table'

/** Effective TH colour outcome for the selected unit or manual profile. */
export interface TankThColorResolution {
  thColor: AslThColor | undefined
  requiresColorChoice: boolean
  derivation: AslThColorDerivation | null
}

/** Attacker weapon profile consumed by the To Hit engine. */
export interface TankToHitAttackerProfile {
  attackerId?: string | null
  caliberMm: number
  barrel: AslBarrel
  gunType: AslToHitGunType
  stabilized: boolean
  weaponKind: AslWeaponKind
  ammo: AslAmmo
  /** Required for manual profiles; null/undefined yields a colour-required result. */
  thColor?: AslThColor | null
  /** Optional legality metadata derived from vehicle/ordnance data. */
  isMortar?: boolean
  isIndirectFire?: boolean
  usesIfe?: boolean
  isIfe?: boolean
  hasIfe?: boolean
  hasNoAp?: boolean
  hasNoHe?: boolean
  requiresButtonedUp?: boolean
  ammoAvailability?: AslAmmoAvailability | null
}

/** Optional Case G validation seam supplied by the To Kill/armor helpers later. */
export interface TankToHitValidation {
  basicTk?: number
  targetLowestHullAf?: number
}

/** Complete pure input for one To Hit calculation. */
export interface TankToHitInput {
  profile: TankToHitAttackerProfile
  targetType: AslTargetType
  targetSize: number
  range: number
  conditions: AslAttackConditions
  validation?: TankToHitValidation
  /** Reasons/verify note from the unit TH-colour helper, when a unit is selected. */
  thColorDerivation?: AslThColorDerivation | null
}

export type TankToHitStatus = 'available' | 'requires-color' | 'unavailable'

export interface TankRangeBand {
  columnId: string
  label: string
  min: number
  max: number | null
}

export interface TankToHitAppliedRow {
  id: string
  caseId: string | null
  source: 'C3' | 'C4' | 'C5' | 'C6'
  label: string
  /** C3 basic value, C4 TH# modification, or C5/C6 signed DRM. */
  amount: number
  valueText: string | null
  ruleRefs: string[]
  ruleLinkTokens: string[]
  /** Table note references attached to the source row/entry (for example na-area). */
  tableRefs: string[]
  /** Resolved text of those table notes from the passed TableDocument. */
  tableNotes: string[]
  origin: 'auto' | 'manual'
  detail: string | null
}

/** One hitting original coloured/white dr pair; hull unless coloured < white (C.3.9). */
export interface TankHitDicePair {
  colored: number
  white: number
  sum: number
  /** Sum after the non-stabilized Motion Fire lower-dr doubling when active. */
  effectiveSum: number
  finalDr: number
  aspect: 'hull' | 'turret'
}

export interface TankHitPairCounts {
  total: number
  hull: number
  turret: number
}

export interface TankToHitDisabledCase {
  /** Stable key such as `case-a`, `case-j3`, or `firing-status:motion-fire`. */
  key: string
  caseId: string | null
  reason: string
}

export interface TankToHitResult {
  available: boolean
  status: TankToHitStatus
  requiresColorChoice: boolean
  thColor: AslThColor | null
  thColorSource: 'manual' | 'derived' | 'area' | 'captured' | 'non-qualified' | null
  thColorReasons: string[]
  thColorVerifyNote: string | null
  basicTh: number | null
  rangeBand: TankRangeBand | null
  c4Rows: TankToHitAppliedRow[]
  c4Total: number | null
  modifiedTh: number | null
  drmRows: TankToHitAppliedRow[]
  drmTotal: number | null
  finalTh: number | null
  probability: number | null
  /** All applied rows in order: C3 basic row, C4 rows, then C5/C6 DRM rows. */
  appliedRows: TankToHitAppliedRow[]
  /** Every hitting coloured/white dr pair, used for Kill Matrix aspect weighting. */
  hitDicePairs: TankHitDicePair[]
  hitPairCounts: TankHitPairCounts
  motionFireSpecialDice: boolean
  warnings: string[]
  disabledCases: TankToHitDisabledCase[]
  notes: string[]
}

export interface CaseGPreconditionInput {
  targetType: AslTargetType
  profile: Pick<
    TankToHitAttackerProfile,
    'weaponKind' | 'isIndirectFire' | 'usesIfe' | 'isIfe'
  >
  conditions: Pick<AslAttackConditions, 'acquired' | 'hullDown' | 'targetImmobilized'>
  range: number
}

/**
 * Shared Case G precondition check used by the engine, editor tabs, and
 * conditions controls so disabled reasons stay identical everywhere.
 */
export function caseGPreconditionReason(input: CaseGPreconditionInput): string | null {
  const { targetType, profile, conditions, range } = input
  if (targetType === 'area') return 'Not with Area Target Type.'
  if (targetType !== 'vehicle') return 'Only against a Vehicle target.'
  if (profile.weaponKind === 'mg') return 'Not with MG.'
  if (profile.weaponKind === 'latw') return 'Not with LATW.'
  if (profile.weaponKind !== 'gun') return 'Requires a Gun/ordnance attack.'
  if (profile.isIndirectFire) return 'Not with Indirect Fire.'
  if (profile.usesIfe || profile.isIfe) return 'Not with IFE.'
  if (conditions.acquired !== 'none') return 'Not with Acquisition (Case N).'
  if (conditions.hullDown) return 'Not against a Hull Down target.'
  if (conditions.targetImmobilized) return 'Not against an immobilized target.'
  if (range > 6) return 'Range must be 6 hexes or less.'
  return null
}

export interface BuildAttackerProfileOptions {
  targetType?: AslTargetType
  captured?: boolean
  nonQualified?: boolean
  ammo?: AslAmmo
  thColor?: AslThColor | null
}

export interface AttackerProfileFromUnit {
  profile: TankToHitAttackerProfile
  thColorResolution: TankThColorResolution
  thColorDerivation: AslThColorDerivation | null
}

interface ParsedRangeColumn extends TankRangeBand {
  index: number
}

interface EntryRef {
  source: 'C5' | 'C6'
  entry: TableModifierEntry
  valueText: string
  label: string
  refs: string[]
  tokens: string[]
  tableRefs: string[]
  tableNotes: string[]
}

const FALLBACK_RULE_REFS: Readonly<Record<string, string>> = {
  'case-a-first-hexspine': 'C.5.1',
  'case-a-additional-hexspine': 'C.5.1',
  'case-b-afph': 'C.5.2',
  'case-c-bounding-firer': 'C.5.3',
  'case-c1-restricted-aim': 'C.5.3.1',
  'case-c2-limited-aim': 'C.5.3.2',
  'case-c3-latw-afph-backblast': 'C.5.3.4',
  'case-c4-motion-firer': 'C.5.3.5',
  'case-d-pinned': 'C.5.4',
  'case-e-within-hex': 'C.5.5',
  'case-f-intensive-fire': 'C.5.6',
  'case-g-deliberate-immobilization': 'C.5.7',
  'case-h-captured': 'C.5.8',
  'case-i-buttoned-up': 'C.5.9',
  'case-j-moving': 'C.6.1',
  'case-j1-restricted-aim': 'C.6.1.1',
  'case-j2-limited-aim': 'C.6.1.2',
  'case-j3-ffnam': 'C.6.1.3',
  'case-j4-ffmo': 'C.6.1.4',
  'case-k-concealed': 'C.6.2',
  'case-l-point-blank': 'C.6.3',
  'case-m-bore-sighted': 'C.6.4',
  'case-n-acquired': 'C.6.5',
  'case-o-hazardous-movement': 'C.6.6',
  'case-p-target-size': 'C.6.7',
  'case-q-tem': 'C.6.8',
  'case-r-hindrance': 'C.6.9',
  'barrel-short': 'C.4.1.1',
  'barrel-long': 'C.4.1.2',
  'barrel-extra-long': 'C.4.1.3',
  'ammo-apds-apcr': 'C.4.3',
  smoke: 'C.4.4',
  'caliber-57mm': 'C.4.2',
  'caliber-40mm': 'C.4.2',
}

function textValue(value: string | number): string {
  return typeof value === 'string' ? value : String(value)
}

function parseNumericScalar(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed === '') return null
    const parsed = Number(trimmed)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function parseSignedNumbers(text: string): number[] {
  const normalized = text.replace(/[−–—]/g, '-')
  const numbers: number[] = []
  const pattern = /([+-])\s*(\d+(?:\.\d+)?)/g
  let match: RegExpExecArray | null = pattern.exec(normalized)
  while (match !== null) {
    numbers.push(Number(`${match[1] ?? ''}${match[2] ?? ''}`))
    match = pattern.exec(normalized)
  }
  if (numbers.length === 0) {
    const unsigned = normalized.match(/\d+(?:\.\d+)?/)
    if (unsigned) numbers.push(Number(unsigned[0]))
  }
  return numbers
}

function parseRuleCitations(label: string): { refs: string[]; tokens: string[] } {
  const refs: string[] = []
  const tokens: string[] = []
  const pattern = /\{\{L:([^}#]+)(?:#[^}]*)?\}\}/g
  let match: RegExpExecArray | null = pattern.exec(label)
  while (match !== null) {
    tokens.push(match[0])
    const ref = (match[1] ?? '').trim()
    if (ref !== '') refs.push(ref)
    match = pattern.exec(label)
  }
  return { refs, tokens }
}

function cleanLabel(label: string): string {
  return label
    .replace(/\{\{L:[^}]*\}\}/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim()
}

function parseRangeLabel(label: string): { min: number; max: number | null } | null {
  const trimmed = label.trim()
  const closed = trimmed.match(/^(\d+)\s*[-–—]\s*(\d+)$/)
  if (closed) {
    return { min: Number(closed[1]), max: Number(closed[2]) }
  }
  const open = trimmed.match(/^>\s*(\d+)$/)
  if (open) {
    return { min: Number(open[1]) + 1, max: null }
  }
  return null
}

function parseRangeColumnId(columnId: string): { min: number; max: number | null } | null {
  const closed = columnId.match(/^range-(\d+)-(\d+)$/i)
  if (closed) {
    return { min: Number(closed[1]), max: Number(closed[2]) }
  }
  const open = columnId.match(/^range-over-(\d+)$/i)
  if (open) {
    return { min: Number(open[1]) + 1, max: null }
  }
  return null
}

function parseRangeColumns(block: TableGridBlock): ParsedRangeColumn[] {
  const headerLabels = new Map<string, string>()
  for (const headerRow of block.header) {
    for (const cell of headerRow.cells) {
      if (!headerLabels.has(cell.col)) {
        headerLabels.set(cell.col, textValue(cell.value))
      }
    }
  }

  const columns: ParsedRangeColumn[] = []
  block.columns.forEach((columnId, index) => {
    const headerLabel = headerLabels.get(columnId)?.trim() ?? ''
    const parsed = parseRangeLabel(headerLabel) ?? parseRangeColumnId(columnId)
    if (!parsed) return
    const fallbackLabel =
      parsed.max === null ? `> ${parsed.min - 1}` : `${parsed.min}-${parsed.max}`
    columns.push({
      columnId,
      label: headerLabel !== '' ? headerLabel : fallbackLabel,
      min: parsed.min,
      max: parsed.max,
      index,
    })
  })
  return columns
}

function findRangeColumn(
  columns: readonly ParsedRangeColumn[],
  range: number,
): ParsedRangeColumn | null {
  for (const column of columns) {
    if (range >= column.min && (column.max === null || range <= column.max)) {
      return column
    }
  }
  return null
}

function cellPartValue(cell: TableGridCell | undefined, color: AslThColor): number | null {
  if (cell === undefined) return null
  if (typeof cell === 'number' || typeof cell === 'string') {
    return parseNumericScalar(cell)
  }
  if ('parts' in cell) {
    const part = cell.parts.find((candidate) => candidate.key.toLowerCase() === color)
    return part ? parseNumericScalar(part.value) : null
  }
  if ('value' in cell) {
    return parseNumericScalar(cell.value)
  }
  return null
}

function gridCellNumber(cell: TableGridCell | undefined): number | null {
  if (cell === undefined) return null
  if (typeof cell === 'number' || typeof cell === 'string') {
    return parseNumericScalar(cell)
  }
  if ('value' in cell) return parseNumericScalar(cell.value)
  if ('parts' in cell) {
    if (cell.parts.length === 1) return parseNumericScalar(cell.parts[0]?.value)
    return null
  }
  return null
}

function findGridBlock(document: TableDocument, id: string): TableGridBlock | undefined {
  return document.blocks.find(
    (block): block is TableGridBlock => block.kind === 'grid' && block.id === id,
  )
}

function findModifierBlock(
  document: TableDocument,
  id: string,
): TableModifierListBlock | undefined {
  return document.blocks.find(
    (block): block is TableModifierListBlock =>
      block.kind === 'modifier_list' && block.id === id,
  )
}

function parseTwoTierValues(text: string): { first: number; second: number } | null {
  const numbers = parseSignedNumbers(text)
  if (numbers.length === 0 || numbers[0] === undefined) return null
  return {
    first: numbers[0],
    second: numbers[1] ?? numbers[0],
  }
}

function parseCaseAWeaponValues(text: string): Record<AslToHitGunType, number> | null {
  const values: Partial<Record<AslToHitGunType, number>> = {}
  for (const segment of text.split('/')) {
    const match = segment.trim().match(/^(T|ST|NT)\b\s*([+-]?\s*\d+(?:\.\d+)?)/i)
    if (!match) continue
    const rawToken = (match[1] ?? '').toUpperCase()
    const token: AslToHitGunType = rawToken === 'T' ? 't' : rawToken === 'ST' ? 'st' : 'nt'
    const value = Number((match[2] ?? '').replace(/\s+/g, ''))
    if (Number.isFinite(value)) values[token] = value
  }
  return values.t !== undefined && values.st !== undefined && values.nt !== undefined
    ? { t: values.t, st: values.st, nt: values.nt }
    : null
}

function parseCaseCValues(
  text: string,
): { stabilized: number | null; turret: number | null; nt: number | null } {
  const result = {
    stabilized: null as number | null,
    turret: null as number | null,
    nt: null as number | null,
  }
  const bracket = text.match(/\[([^\]]*)\]/)
  const body = bracket?.[1] ?? text
  for (const segment of body.split(/\s+\/\s+/)) {
    const colon = segment.indexOf(':')
    if (colon < 0) continue
    const key = segment.slice(0, colon).trim().toUpperCase()
    const numbers = parseSignedNumbers(segment.slice(colon + 1))
    const value = numbers[0]
    if (value === undefined) continue
    if (key === 'STABILIZED') result.stabilized = value
    else if (key === 'T/ST' || key === 'TURRET') result.turret = value
    else if (key === 'NT' || key === 'NON-TURRETED') result.nt = value
  }
  return result
}

function parseCaseSubcaseTotal(text: string, baseTotal: number, basePattern: RegExp): number | null {
  const numbers = parseSignedNumbers(text)
  const increment = numbers[0]
  if (increment === undefined) return null
  return basePattern.test(text) ? baseTotal + increment : increment
}

function parseCaseLValues(text: string): { oneHex: number; twoHex: number } | null {
  const numbers = parseSignedNumbers(text)
  const oneHex = numbers[0]
  if (oneHex === undefined) return null
  const twoHexMatch = text.match(/(\d+)\s*-\s*hex\s*range\s*:\s*([+-]?\s*\d+(?:\.\d+)?)/i)
  const twoHex = twoHexMatch
    ? Number((twoHexMatch[2] ?? '').replace(/\s+/g, ''))
    : (numbers[1] ?? oneHex)
  return { oneHex, twoHex }
}

function parseSizeBounds(text: string): { min: number; max: number } | null {
  const match = text.match(/([+-]?\s*\d+)\s*(?:to|–|—|-)\s*([+-]?\s*\d+)/i)
  if (!match) return null
  const min = Number((match[1] ?? '').replace(/\s+/g, ''))
  const max = Number((match[2] ?? '').replace(/\s+/g, ''))
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null
  return { min, max }
}

function emptyResult(): TankToHitResult {
  return {
    available: false,
    status: 'unavailable',
    requiresColorChoice: false,
    thColor: null,
    thColorSource: null,
    thColorReasons: [],
    thColorVerifyNote: null,
    basicTh: null,
    rangeBand: null,
    c4Rows: [],
    c4Total: null,
    modifiedTh: null,
    drmRows: [],
    drmTotal: null,
    finalTh: null,
    probability: null,
    appliedRows: [],
    hitDicePairs: [],
    hitPairCounts: { total: 0, hull: 0, turret: 0 },
    motionFireSpecialDice: false,
    warnings: [],
    disabledCases: [],
    notes: [],
  }
}

/**
 * Resolve the explicit TH colour for a unit profile or manual weapon.
 * A manual weapon passes `manualColor: null` and gets an explicit choice request.
 */
export function resolveToHitThColor(
  unit: AslUnit | null,
  options: {
    targetType?: AslTargetType
    captured?: boolean
    nonQualified?: boolean
    manualColor?: AslThColor | null
  } = {},
): TankThColorResolution {
  if (unit !== null) {
    const derivation = deriveUnitThColor(unit, {
      targetType: options.targetType,
      captured: options.captured,
      nonQualified: options.nonQualified,
    })
    return {
      thColor: derivation.color,
      requiresColorChoice: false,
      derivation,
    }
  }
  const choice = manualThColorChoice(options.manualColor ?? null)
  return {
    thColor: choice.color ?? undefined,
    requiresColorChoice: choice.requiresChoice,
    derivation: null,
  }
}

/** Map full canonical gun types to the To Hit table vocabulary (RST/1MT behave as ST). */
export function toHitGunType(gunType: AslWeaponProfile['gunType']): AslToHitGunType {
  return gunType === 'rst' || gunType === '1mt' ? 'st' : gunType
}

/** Build the editable To Hit attacker profile from a parsed vehicle or ordnance. */
export function buildAttackerProfileFromUnit(
  unit: AslUnit,
  options: BuildAttackerProfileOptions = {},
): AttackerProfileFromUnit {
  const weapon = unit.weaponProfile
  const weaponKind: AslWeaponKind = weapon.isMg ? 'mg' : weapon.isLatw ? 'latw' : 'gun'
  const ammoAvailability = weapon.usable ? weapon.ammoAvailability : null
  const preferredAmmo = (): AslAmmo => {
    if (options.ammo) return options.ammo
    if (ammoAvailability) {
      const order: AslAmmo[] = ['AP', 'APCR', 'APDS', 'HEAT', 'HE', 'SMOKE']
      for (const candidate of order) {
        if (ammoAvailability[candidate]) return candidate
      }
    }
    return 'AP'
  }

  const isMortar =
    unit.kind === 'ordnance' &&
    (/\bMTR\b/i.test(unit.type) || /mortar/i.test(unit.name))
  const hasIfe =
    unit.kind === 'vehicle'
      ? unit.ife !== null && unit.ife > 0
      : featuresHaveIfe(unit.features)
  const requiresButtonedUp = weapon.requiresButtonedUp

  let thColorResolution: TankThColorResolution
  if (options.thColor !== undefined) {
    const manual = manualThColorChoice(options.thColor)
    if (manual.color === null) {
      thColorResolution = { thColor: undefined, requiresColorChoice: true, derivation: null }
    } else {
      const derived = deriveUnitThColor(unit, {
        targetType: options.targetType,
        captured: options.captured,
        nonQualified: options.nonQualified,
      })
      thColorResolution =
        manual.color === derived.color
          ? { thColor: manual.color, requiresColorChoice: false, derivation: derived }
          : {
              thColor: manual.color,
              requiresColorChoice: false,
              derivation: {
                color: manual.color,
                reasons: ['TH colour manually overridden.'],
                verifyNote: null,
              },
            }
    }
  } else {
    const derivation = deriveUnitThColor(unit, {
      targetType: options.targetType,
      captured: options.captured,
      nonQualified: options.nonQualified,
    })
    thColorResolution = {
      thColor: derivation.color,
      requiresColorChoice: false,
      derivation,
    }
  }

  const profile: TankToHitAttackerProfile = {
    attackerId: unit.id,
    caliberMm: weapon.caliberMm ?? 0,
    barrel: weapon.barrel,
    gunType: toHitGunType(weapon.gunType),
    stabilized: unit.features.gyrostabilizer === true,
    weaponKind,
    ammo: preferredAmmo(),
    thColor: thColorResolution.thColor ?? null,
    isMortar,
    isIndirectFire: isMortar,
    usesIfe: hasIfe,
    isIfe: hasIfe,
    hasIfe,
    hasNoAp: weapon.noAp,
    hasNoHe: weapon.noHe,
    requiresButtonedUp,
    ammoAvailability,
  }

  return {
    profile,
    thColorResolution,
    thColorDerivation: thColorResolution.derivation,
  }
}

/** Pure C.3–C.6 To Hit calculation over the active `to-hit` Table content. */
export function calculateTankToHit(
  table: TableDocument,
  input: TankToHitInput,
): TankToHitResult {
  const base = emptyResult()
  const warnings: string[] = []
  const notes: string[] = []
  const fatal: string[] = []
  const disabled = new Map<string, TankToHitDisabledCase>()
  const selectedKeys = new Set<string>()

  const warn = (message: string): void => {
    if (!warnings.includes(message)) warnings.push(message)
  }
  const fatalTable = (message: string): void => {
    if (!fatal.includes(message)) fatal.push(message)
  }
  const disable = (key: string, caseId: string | null, reason: string): void => {
    if (!disabled.has(key)) disabled.set(key, { key, caseId, reason })
  }
  const markSelected = (key: string): void => {
    selectedKeys.add(key)
  }

  const c3 = findGridBlock(table, 'c3-to-hit')
  const c4 = findGridBlock(table, 'c4-gun-ammo')
  const c5 = findModifierBlock(table, 'c5-firer-drm')
  const c6 = findModifierBlock(table, 'c6-target-drm')
  const missingBlocks: string[] = []
  if (!c3) missingBlocks.push('c3-to-hit')
  if (!c4) missingBlocks.push('c4-gun-ammo')
  if (!c5) missingBlocks.push('c5-firer-drm')
  if (!c6) missingBlocks.push('c6-target-drm')
  if (!c3 || !c4 || !c5 || !c6) {
    return {
      ...base,
      warnings: missingBlocks.map((id) => `To Hit table is missing block "${id}".`),
    }
  }

  const profile = input.profile
  const conditions = input.conditions
  const targetType = input.targetType
  const targetSize = input.targetSize
  const range = input.range

  if (!Number.isInteger(profile.caliberMm) || profile.caliberMm <= 0) {
    fatal.push('Caliber must be a positive whole number of millimetres.')
  }
  if (!Number.isInteger(range) || range < 0) {
    fatal.push('Range must be a whole number of 0 or more hexes.')
  }
  if (!Number.isInteger(targetSize)) {
    fatal.push('Target size must be a whole number.')
  }
  if (typeof conditions.tem !== 'number' || !Number.isFinite(conditions.tem)) {
    fatal.push('TEM must be a finite number.')
  }
  if (typeof conditions.hindrance !== 'number' || !Number.isFinite(conditions.hindrance)) {
    fatal.push('Hindrance must be a finite number.')
  }
  if (fatal.length > 0) {
    return { ...base, warnings: dedupeStrings(fatal) }
  }

  const c3Columns = parseRangeColumns(c3)
  const c4Columns = parseRangeColumns(c4)
  const c3Band = findRangeColumn(c3Columns, range)
  if (!c3Band) {
    return {
      ...base,
      warnings: [`No range band in the To Hit table covers range ${range}.`],
    }
  }
  const c4Band =
    c4Columns.find((column) => column.columnId === c3Band.columnId) ??
    findRangeColumn(c4Columns, range)
  if (!c4Band) {
    return {
      ...base,
      warnings: [`No C4 range column in the To Hit table covers range ${range}.`],
    }
  }
  const rangeBand: TankRangeBand = {
    columnId: c3Band.columnId,
    label: c3Band.label,
    min: c3Band.min,
    max: c3Band.max,
  }

  const inputColor = profile.thColor ?? null
  if (inputColor === null) {
    return {
      ...base,
      status: 'requires-color',
      requiresColorChoice: true,
      rangeBand,
      warnings: ['TH colour is required: choose Black or Red.'],
    }
  }

  const isArea = targetType === 'area'
  const isVehicleTarget = targetType === 'vehicle'
  const isInfantryTarget = targetType === 'infantry'
  const captured = conditions.captured === true
  const nonQualified = conditions.nonQualified === true
  const inputDerivation = input.thColorDerivation ?? null

  let effectiveColor: AslThColor = inputColor
  let colorSource: TankToHitResult['thColorSource'] =
    profile.attackerId != null ? 'derived' : 'manual'
  const colorReasons: string[] = inputDerivation ? [...inputDerivation.reasons] : []

  if (isArea) {
    effectiveColor = 'red'
    colorSource = 'area'
    colorReasons.push('Area Target Type always uses the red Basic TH# (C.3.3).')
    if (inputColor === 'black') {
      warn('Area Target Type always uses the red Basic TH# (C.3.3).')
    }
  } else if (captured || nonQualified) {
    effectiveColor = 'red'
    colorSource = captured ? 'captured' : 'non-qualified'
    if (captured) {
      colorReasons.push('Captured weapon uses the red TH# (C.5.8).')
    }
    if (nonQualified) {
      colorReasons.push('Non-qualified unit uses the red TH# (C.5.8).')
    }
    if (inputColor === 'black') {
      warn('Captured or non-qualified weapons must use the red TH# (C.5.8).')
    }
  } else if (inputDerivation === null) {
    colorReasons.push(
      colorSource === 'derived'
        ? 'TH colour taken from the selected unit.'
        : 'TH colour selected manually.',
    )
  }
  if (colorReasons.length === 0) {
    colorReasons.push('TH colour selected explicitly.')
  }
  const thColorVerifyNote = inputDerivation?.verifyNote ?? null

  const c3Row = c3.rows.find((row) => row.id === targetType)
  if (!c3Row) {
    return {
      ...base,
      thColor: effectiveColor,
      thColorSource: colorSource,
      thColorReasons: colorReasons,
      thColorVerifyNote,
      rangeBand,
      warnings: [`To Hit table is missing C3 row "${targetType}".`],
    }
  }
  const basicTh = cellPartValue(c3Row.cells[c3Band.index], effectiveColor)
  if (basicTh === null) {
    return {
      ...base,
      thColor: effectiveColor,
      thColorSource: colorSource,
      thColorReasons: colorReasons,
      thColorVerifyNote,
      rangeBand,
      warnings: [
        `To Hit table has no ${effectiveColor} Basic TH# for target type "${targetType}" at ${rangeBand.label}.`,
      ],
    }
  }

  if (profile.weaponKind === 'latw') {
    warn('LATW uses its own To Hit Table/backblast rules; standard To Hit Table values are shown.')
  }
  if (profile.ammoAvailability && !profile.ammoAvailability[profile.ammo]) {
    warn(`${profile.ammo} ammunition is not listed as available for this weapon.`)
  }
  if (profile.hasNoAp && profile.ammo === 'AP') {
    warn('AP ammunition is not listed as available for this weapon.')
  }
  if (profile.hasNoHe && profile.ammo === 'HE') {
    warn('HE ammunition is not listed as available for this weapon.')
  }
  if (profile.requiresButtonedUp && !conditions.buttonedUp) {
    warn('RST/1MT vehicles must be Buttoned Up to fire the MA (C.5.9).')
  }

  const noteTexts = new Map<string, string>()
  for (const note of table.notes ?? []) {
    if (note.text) noteTexts.set(note.id, cleanLabel(note.text))
  }
  const entries = new Map<string, { source: 'C5' | 'C6'; entry: TableModifierEntry }>()
  for (const entry of c5.entries) {
    entries.set(entry.id, { source: 'C5', entry })
  }
  for (const entry of c6.entries) {
    entries.set(entry.id, { source: 'C6', entry })
  }
  const entryHasNoteRef = (entryId: string, noteId: string): boolean => {
    const entry = entries.get(entryId)?.entry
    return entry?.refs?.includes(noteId) ?? false
  }
  const resolveTableNotes = (refs: readonly string[]): string[] =>
    refs
      .map((ref) => noteTexts.get(ref))
      .filter((text): text is string => text !== undefined && text !== '')

  const readEntry = (entryId: string): EntryRef | null => {
    const found = entries.get(entryId)
    if (!found) {
      fatalTable(`To Hit table is missing entry "${entryId}".`)
      return null
    }
    const valueText = textValue(found.entry.value)
    const label = cleanLabel(textValue(found.entry.label))
    const parsed = parseRuleCitations(textValue(found.entry.label))
    const refs = parsed.refs.length > 0 ? parsed.refs : []
    if (refs.length === 0) {
      const fallback = FALLBACK_RULE_REFS[entryId]
      if (fallback) refs.push(fallback)
    }
    const tableRefs = [...(found.entry.refs ?? [])]
    return {
      source: found.source,
      entry: found.entry,
      valueText,
      label,
      refs,
      tokens: parsed.tokens,
      tableRefs,
      tableNotes: resolveTableNotes(tableRefs),
    }
  }

  const makeRow = (
    entryId: string,
    ref: EntryRef,
    amount: number,
    caseId: string | null,
    origin: 'auto' | 'manual',
    detail: string | null = null,
  ): TankToHitAppliedRow => ({
    id: entryId,
    caseId,
    source: ref.source,
    label: ref.label,
    amount,
    valueText: ref.valueText,
    ruleRefs: ref.refs,
    ruleLinkTokens: ref.tokens,
    tableRefs: ref.tableRefs,
    tableNotes: ref.tableNotes,
    origin,
    detail,
  })

  const c3AppliedRow: TankToHitAppliedRow = {
    id: `c3-${targetType}`,
    caseId: null,
    source: 'C3',
    label: `Basic TH# — ${cleanLabel(textValue(c3Row.label))} (${rangeBand.label}, ${effectiveColor})`,
    amount: basicTh,
    valueText: String(basicTh),
    ruleRefs: ['C.3.3'],
    ruleLinkTokens: [],
    tableRefs: [...(c3Row.refs ?? [])],
    tableNotes: resolveTableNotes(c3Row.refs ?? []),
    origin: 'auto',
    detail: null,
  }

  const c4Rows: TankToHitAppliedRow[] = []
  const drmRows: TankToHitAppliedRow[] = []
  let motionFireSpecialDice = false

  const applyC4Row = (rowId: string, condition: boolean): void => {
    if (!condition) return
    const row = c4.rows.find((candidate) => candidate.id === rowId)
    if (!row) {
      fatalTable(`To Hit table is missing C4 row "${rowId}".`)
      return
    }
    const cell = row.cells[c4Band.index]
    if (cell === undefined) {
      fatalTable(`To Hit table C4 row "${rowId}" has no cell for ${c4Band.label}.`)
      return
    }
    const value = gridCellNumber(cell)
    if (value === null) {
      fatalTable(`To Hit table C4 row "${rowId}" has a non-numeric value at ${c4Band.label}.`)
      return
    }
    if (value === 0) return
    const refs: string[] = []
    const fallback = FALLBACK_RULE_REFS[rowId]
    if (fallback) refs.push(fallback)
    const tableRefs = [...(row.refs ?? [])]
    c4Rows.push({
      id: rowId,
      caseId: null,
      source: 'C4',
      label: cleanLabel(textValue(row.label)),
      amount: value,
      valueText: String(value),
      ruleRefs: refs,
      ruleLinkTokens: [],
      tableRefs,
      tableNotes: resolveTableNotes(tableRefs),
      origin: 'auto',
      detail: null,
    })
  }

  const barrelRowId =
    profile.barrel === 'short'
      ? 'barrel-short'
      : profile.barrel === 'long'
        ? 'barrel-long'
        : profile.barrel === 'extraLong'
          ? 'barrel-extra-long'
          : null
  applyC4Row(barrelRowId ?? '', profile.weaponKind === 'gun' && range > 12 && barrelRowId !== null)
  applyC4Row('ammo-apds-apcr', profile.ammo === 'APCR' || profile.ammo === 'APDS')
  applyC4Row('smoke', profile.ammo === 'SMOKE')
  applyC4Row('caliber-57mm', profile.caliberMm <= 57)
  applyC4Row('caliber-40mm', profile.caliberMm <= 40)

  const firingStatus = conditions.firingStatus
  const isBff = firingStatus === 'bounding-fire' || firingStatus === 'motion-fire'
  const isMotionFire = firingStatus === 'motion-fire'
  const isAfph = firingStatus === 'afph-stationary'
  const isDff = conditions.defensiveFirstFire === true
  const targetMoving = conditions.targetMoving === true
  const inSameHex = conditions.sameHex === true || range === 0
  const oActive = conditions.hazardousMovement === true
  const inFirerTerrain = conditions.inFirerTerrain === true

  if (conditions.sameHex && range !== 0) {
    warn(
      "In target's hex requires a 0 hex range; Case E is applied and Cases J3/J4/L/M are NA.",
    )
  }

  const areaIllegalReasons: string[] = []
  if (isArea && isBff) {
    areaIllegalReasons.push(
      'Area Target Type cannot be used with Bounding First Fire or Motion Fire.',
    )
  }
  if (isArea && inSameHex) {
    areaIllegalReasons.push("Area Target Type cannot be used within the firer's own hex")
  }

  // Case A
  const caChangeCount = conditions.caChanged
    ? Math.max(1, Math.trunc(Number.isFinite(conditions.caHexspines) ? conditions.caHexspines : 1))
    : conditions.caHexspines > 0
      ? Math.max(1, Math.trunc(conditions.caHexspines))
      : 0
  const caseASelected = caChangeCount > 0
  if (isArea) {
    disable('case-a', 'A', 'Not with Area Target Type')
  } else if (isBff) {
    disable('case-a', 'A', 'Not with Bounding First Fire')
  } else if (profile.weaponKind === 'latw') {
    disable('case-a', 'A', 'Not applicable to LATW')
  } else if (
    profile.weaponKind === 'mg' &&
    entryHasNoteRef('case-a-first-hexspine', 'na-sw')
  ) {
    disable('case-a', 'A', 'Not applicable to MG/SW')
  }
  if (caseASelected) {
    markSelected('case-a')
    if (!disabled.has('case-a')) {
      const terrainMultiplier = inFirerTerrain ? 2 : 1
      const firstRef = readEntry('case-a-first-hexspine')
      if (firstRef) {
        const values = parseCaseAWeaponValues(firstRef.valueText)
        const firstValue = values?.[profile.gunType]
        if (firstValue === undefined) {
          fatalTable(
            'Unable to parse Case A gun-type values from entry "case-a-first-hexspine".',
          )
        } else {
          drmRows.push(
            makeRow(
              'case-a-first-hexspine',
              firstRef,
              firstValue * terrainMultiplier,
              'A',
              'manual',
              inFirerTerrain ? 'Doubled for firer in woods/building/rubble.' : null,
            ),
          )
        }
      }
      if (caChangeCount > 1) {
        const additionalRef = readEntry('case-a-additional-hexspine')
        if (additionalRef) {
          const numbers = parseSignedNumbers(additionalRef.valueText)
          const perUnit = numbers[0]
          if (perUnit === undefined) {
            fatalTable(
              'Unable to parse Case A additional-hexspine value from entry "case-a-additional-hexspine".',
            )
          } else {
            drmRows.push(
              makeRow(
                'case-a-additional-hexspine',
                additionalRef,
                (caChangeCount - 1) * perUnit * terrainMultiplier,
                'A',
                'manual',
                inFirerTerrain ? 'Doubled for firer in woods/building/rubble.' : null,
              ),
            )
          }
        }
      }
    }
  }

  // Case B
  const caseBSelected = isAfph
  if (caseBSelected) {
    markSelected('case-b')
    const bRef = readEntry('case-b-afph')
    if (bRef) {
      const values = parseTwoTierValues(bRef.valueText)
      if (!values) {
        fatalTable('Unable to parse Case B values from entry "case-b-afph".')
      } else {
        const amount = inFirerTerrain ? values.second : values.first
        drmRows.push(
          makeRow(
            'case-b-afph',
            bRef,
            amount,
            'B',
            'auto',
            inFirerTerrain ? 'Woods/building/rubble value used.' : null,
          ),
        )
      }
    }
  }

  // Cases C/C1/C2 and C4 (Motion Fire)
  const boundingStatus = firingStatus === 'bounding-fire' || firingStatus === 'motion-fire'
  if (isArea) {
    disable('case-c', 'C', 'Not with Area Target Type')
    disable('case-c1', 'C1', 'Not with Area Target Type')
    disable('case-c2', 'C2', 'Not with Area Target Type')
    disable('case-c4', 'C4', 'Not with Area Target Type')
  }
  if (boundingStatus) {
    const variant =
      conditions.boundingMpSpent === '2.5-3'
        ? 'c1'
        : conditions.boundingMpSpent === 'lte2'
          ? 'c2'
          : 'c'
    const variantKey = variant === 'c1' ? 'case-c1' : variant === 'c2' ? 'case-c2' : 'case-c'
    markSelected(variantKey)
    if (isMotionFire) markSelected('case-c4')
    if (!disabled.has(variantKey)) {
      const bRef = readEntry('case-b-afph')
      const bNumbers = bRef ? parseSignedNumbers(bRef.valueText) : []
      const baseB = bNumbers[0]
      if (bRef && baseB === undefined) {
        fatalTable('Unable to parse Case B value for Case C derivation.')
      }
      const cRef = readEntry('case-c-bounding-firer')
      let cTotal: number | null = null
      if (cRef && baseB !== undefined) {
        const cValues = parseCaseCValues(cRef.valueText)
        const increment = profile.stabilized
          ? cValues.stabilized
          : profile.gunType === 'nt'
            ? cValues.nt
            : cValues.turret
        if (increment === null) {
          fatalTable('Unable to parse Case C gun-type values from entry "case-c-bounding-firer".')
        } else {
          cTotal = baseB + increment
        }
      }
      if (variant === 'c' && cRef && cTotal !== null) {
        drmRows.push(makeRow('case-c-bounding-firer', cRef, cTotal, 'C', 'auto'))
      } else if (variant === 'c1') {
        const c1Ref = readEntry('case-c1-restricted-aim')
        if (c1Ref && cTotal !== null) {
          const total = parseCaseSubcaseTotal(c1Ref.valueText, cTotal, /Case\s*C\b/i)
          if (total === null) {
            fatalTable(
              'Unable to parse Case C1 values from entry "case-c1-restricted-aim".',
            )
          } else {
            drmRows.push(makeRow('case-c1-restricted-aim', c1Ref, total, 'C1', 'auto'))
          }
        }
      } else if (variant === 'c2') {
        const c2Ref = readEntry('case-c2-limited-aim')
        if (c2Ref && cTotal !== null) {
          const total = parseCaseSubcaseTotal(c2Ref.valueText, cTotal, /Case\s*C\b/i)
          if (total === null) {
            fatalTable(
              'Unable to parse Case C2 values from entry "case-c2-limited-aim".',
            )
          } else {
            drmRows.push(makeRow('case-c2-limited-aim', c2Ref, total, 'C2', 'auto'))
          }
        }
      }
    }
    if (isMotionFire && !disabled.has('case-c4')) {
      const c4Ref = readEntry('case-c4-motion-firer')
      if (c4Ref) {
        const stabilizedMatch = c4Ref.valueText.match(
          /Stabilized[^;]*?([+-]\s*\d+(?:\.\d+)?)/i,
        )
        const stabilizedIncrement = stabilizedMatch
          ? Number((stabilizedMatch[1] ?? '').replace(/\s+/g, ''))
          : null
        const lowerDrDouble =
          /lower\s*dr\s*[×x*]?\s*2/i.test(c4Ref.valueText) ||
          /double[^.]*lower\s*dr/i.test(c4Ref.valueText)
        if (profile.stabilized) {
          if (stabilizedIncrement === null || !Number.isFinite(stabilizedIncrement)) {
            fatalTable(
              'Unable to parse the stabilized Case C4 value from entry "case-c4-motion-firer".',
            )
          } else {
            drmRows.push(
              makeRow(
                'case-c4-motion-firer',
                c4Ref,
                stabilizedIncrement,
                'C4',
                'auto',
                'Stabilized Motion Fire.',
              ),
            )
          }
        } else if (!lowerDrDouble) {
          fatalTable(
            'Case C4 non-stabilized Motion Fire special dice mode could not be read from entry "case-c4-motion-firer".',
          )
        } else {
          motionFireSpecialDice = true
          drmRows.push(
            makeRow(
              'case-c4-motion-firer',
              c4Ref,
              0,
              'C4',
              'auto',
              'Double the lower dr of the To Hit DR (special dice mode).',
            ),
          )
          warn(
            'Non-stabilized Motion Fire doubles the lower dr of the To Hit DR (C.5.3.5); hit probability uses the special roll.',
          )
        }
      }
    }
  }

  // Case D
  const pinned = conditions.pinned === true
  if (pinned) {
    markSelected('case-d')
    const dRef = readEntry('case-d-pinned')
    if (dRef) {
      const numbers = parseSignedNumbers(dRef.valueText)
      const value = numbers[0]
      if (value === undefined) {
        fatalTable('Unable to parse Case D value from entry "case-d-pinned".')
      } else {
        drmRows.push(makeRow('case-d-pinned', dRef, value, 'D', 'manual'))
      }
    }
  }

  // Case E
  const eSelected = inSameHex
  if (isArea) {
    disable('case-e', 'E', "Area Target Type cannot be used within the firer's own hex")
  } else if (
    profile.weaponKind !== 'gun' &&
    entryHasNoteRef('case-e-within-hex', 'na-sw')
  ) {
    disable('case-e', 'E', 'Not applicable to SW/MG')
  }
  if (eSelected) {
    markSelected('case-e')
    if (!disabled.has('case-e')) {
      const eRef = readEntry('case-e-within-hex')
      if (eRef) {
        const values = parseTwoTierValues(eRef.valueText)
        if (!values) {
          fatalTable('Unable to parse Case E values from entry "case-e-within-hex".')
        } else {
          drmRows.push(
            makeRow(
              'case-e-within-hex',
              eRef,
              inFirerTerrain ? values.second : values.first,
              'E',
              'manual',
              inFirerTerrain ? 'Woods/building/rubble value used.' : null,
            ),
          )
        }
      }
    }
  }
  const eApplied = eSelected && !disabled.has('case-e')

  // Case F
  const fSelected = conditions.intensiveFire === true
  if (profile.weaponKind !== 'gun') {
    disable('case-f', 'F', 'Only Guns may use Intensive Fire.')
  } else if (pinned) {
    disable('case-f', 'F', 'Not with Pinned firer')
  } else if (isAfph) {
    disable('case-f', 'F', 'Not in the Advance Fire Phase')
  }
  if (fSelected) {
    markSelected('case-f')
    if (pinned) {
      warn('Intensive Fire is not available with a Pinned firer (Case D).')
    }
    if (!disabled.has('case-f')) {
      const fRef = readEntry('case-f-intensive-fire')
      if (fRef) {
        const numbers = parseSignedNumbers(fRef.valueText)
        const value = numbers[0]
        if (value === undefined) {
          fatalTable('Unable to parse Case F value from entry "case-f-intensive-fire".')
        } else {
          drmRows.push(makeRow('case-f-intensive-fire', fRef, value, 'F', 'manual'))
        }
      }
    }
  }

  // Case G
  const deliberateSelected = conditions.deliberateImmobilization === true
  let gReason: string | null = caseGPreconditionReason({
    targetType,
    profile,
    conditions,
    range,
  })
  if (gReason === null) {
    const basicTk = input.validation?.basicTk
    const targetLowestHullAf = input.validation?.targetLowestHullAf
    if (
      typeof basicTk !== 'number' ||
      !Number.isFinite(basicTk) ||
      typeof targetLowestHullAf !== 'number' ||
      !Number.isFinite(targetLowestHullAf)
    ) {
      gReason =
        'Enter the Basic TK# and target lowest hull AF to validate Deliberate Immobilization.'
    } else if (basicTk <= targetLowestHullAf) {
      gReason = `Basic TK# (${basicTk}) must exceed the target's lowest hull AF (${targetLowestHullAf}).`
    }
  }
  if (gReason !== null) {
    disable('case-g', 'G', gReason)
  }
  if (deliberateSelected) {
    markSelected('case-g')
    if (gReason === null) {
      const gRef = readEntry('case-g-deliberate-immobilization')
      if (gRef) {
        const numbers = parseSignedNumbers(gRef.valueText)
        const value = numbers[0]
        if (value === undefined) {
          fatalTable(
            'Unable to parse Case G value from entry "case-g-deliberate-immobilization".',
          )
        } else {
          drmRows.push(
            makeRow(
              'case-g-deliberate-immobilization',
              gRef,
              value,
              'G',
              'manual',
              'Hull hit only; automatic Immobilization, no To Kill DR and no Critical Hit (C.5.7.2).',
            ),
          )
          notes.push(
            'Hull hit only: Deliberate Immobilization causes automatic Immobilization with no To Kill DR and no Critical Hit (C.5.7.2).',
            ...gRef.tableNotes,
          )
        }
      }
    }
  }
  const gInvalidSelected = deliberateSelected && gReason !== null

  // Case H
  if (captured || nonQualified) {
    markSelected('case-h')
    const hRef = readEntry('case-h-captured')
    if (hRef) {
      const values = parseTwoTierValues(hRef.valueText)
      if (!values) {
        fatalTable('Unable to parse Case H values from entry "case-h-captured".')
      } else {
        const amount = captured && nonQualified ? values.second : values.first
        drmRows.push(
          makeRow(
            'case-h-captured',
            hRef,
            amount,
            'H',
            'manual',
            captured && nonQualified ? 'Captured and non-qualified both apply.' : null,
          ),
        )
      }
    }
  }

  // Case I
  if (conditions.buttonedUp) {
    markSelected('case-i')
    const iRef = readEntry('case-i-buttoned-up')
    if (iRef) {
      const numbers = parseSignedNumbers(iRef.valueText)
      const value = numbers[0]
      if (value === undefined) {
        fatalTable('Unable to parse Case I value from entry "case-i-buttoned-up".')
      } else {
        drmRows.push(makeRow('case-i-buttoned-up', iRef, value, 'I', 'manual'))
      }
    }
  }

  // Case J/J1/J2
  if (isInfantryTarget) {
    disable('case-j', 'J', 'Case J is NA vs Infantry')
    disable('case-j1', 'J1', 'Case J is NA vs Infantry')
    disable('case-j2', 'J2', 'Case J is NA vs Infantry')
  } else if (isArea) {
    disable('case-j', 'J', 'Not applicable to Area Target Type')
  } else if (oActive) {
    disable('case-j', 'J', 'Not with Hazardous Movement (Case O)')
    disable('case-j1', 'J1', 'Not with Hazardous Movement (Case O)')
    disable('case-j2', 'J2', 'Not with Hazardous Movement (Case O)')
  } else if (!isVehicleTarget) {
    disable('case-j', 'J', 'Not applicable to this target')
  }

  if (isVehicleTarget && targetMoving && !oActive) {
    markSelected('case-j')
    const jRef = readEntry('case-j-moving')
    if (jRef) {
      const jNumbers = parseSignedNumbers(jRef.valueText)
      const jBase = jNumbers[0]
      if (jBase === undefined) {
        fatalTable('Unable to parse Case J value from entry "case-j-moving".')
      } else if (isDff && conditions.targetMpSpent === 'lte1') {
        const j2Ref = readEntry('case-j2-limited-aim')
        if (j2Ref) {
          const total = parseCaseSubcaseTotal(j2Ref.valueText, jBase, /Case\s*J\b/i)
          if (total === null) {
            fatalTable('Unable to parse Case J2 value from entry "case-j2-limited-aim".')
          } else {
            drmRows.push(makeRow('case-j2-limited-aim', j2Ref, total, 'J2', 'auto'))
          }
        }
      } else if (isDff && conditions.targetMpSpent === 'lte3') {
        markSelected('case-j1')
        const j1Ref = readEntry('case-j1-restricted-aim')
        if (j1Ref) {
          const total = parseCaseSubcaseTotal(j1Ref.valueText, jBase, /Case\s*J\b/i)
          if (total === null) {
            fatalTable('Unable to parse Case J1 value from entry "case-j1-restricted-aim".')
          } else {
            drmRows.push(makeRow('case-j1-restricted-aim', j1Ref, total, 'J1', 'auto'))
          }
        }
      } else {
        drmRows.push(makeRow('case-j-moving', jRef, jBase, 'J', 'auto'))
      }
    }
    if (!isDff) {
      disable('case-j1', 'J1', 'Requires Defensive First Fire.')
      disable('case-j2', 'J2', 'Requires Defensive First Fire.')
    }
  } else if (isVehicleTarget && !oActive) {
    disable('case-j1', 'J1', 'Requires Defensive First Fire vs a moving vehicle.')
    disable('case-j2', 'J2', 'Requires Defensive First Fire vs a moving vehicle.')
  }
  if (oActive && (targetMoving || conditions.defensiveFirstFire || conditions.ffnam || conditions.ffmo)) {
    warn('Hazardous Movement (Case O) excludes all Case J modifiers.')
  }

  // Cases J3/J4
  const processFfnamFfmo = (
    id: 'case-j3-ffnam' | 'case-j4-ffmo',
    key: 'case-j3' | 'case-j4',
    caseId: 'J3' | 'J4',
    selected: boolean,
  ): void => {
    let reason: string | null = null
    if (!isInfantryTarget) {
      reason = 'Applies only to moving Infantry'
    } else if (oActive) {
      reason = 'Not with Hazardous Movement (Case O)'
    } else if (eApplied) {
      reason = 'Not with fire within hex (Case E)'
    } else if (!targetMoving) {
      reason = 'Requires a moving Infantry target.'
    } else if (!isDff) {
      reason = 'Requires Defensive First Fire.'
    }
    if (reason !== null) {
      disable(key, caseId, reason)
      if (selected) markSelected(key)
      return
    }
    if (selected) {
      markSelected(key)
      const ref = readEntry(id)
      if (ref) {
        const numbers = parseSignedNumbers(ref.valueText)
        const value = numbers[0]
        if (value === undefined) {
          fatalTable(`Unable to parse ${caseId} value from entry "${id}".`)
        } else {
          drmRows.push(makeRow(id, ref, value, caseId, 'manual'))
        }
      }
    }
  }
  processFfnamFfmo(
    'case-j3-ffnam',
    'case-j3',
    'J3',
    conditions.ffnam === true,
  )
  processFfnamFfmo(
    'case-j4-ffmo',
    'case-j4',
    'J4',
    conditions.ffmo === true,
  )

  // Case K
  if (conditions.concealed) {
    markSelected('case-k')
    const kRef = readEntry('case-k-concealed')
    if (kRef) {
      const numbers = parseSignedNumbers(kRef.valueText)
      const value = numbers[0]
      if (value === undefined) {
        fatalTable('Unable to parse Case K value from entry "case-k-concealed".')
      } else {
        drmRows.push(makeRow('case-k-concealed', kRef, value, 'K', 'manual'))
      }
    }
  }

  // Case L
  const lRange = range === 1 || range === 2
  let lReason: string | null = null
  if (isArea) {
    lReason = 'Not applicable to Area Target Type'
  } else if (eApplied) {
    lReason = 'Not with fire within hex (Case E)'
  } else if (targetMoving) {
    lReason = 'Not vs a moving/Motion target'
  } else if (isMotionFire) {
    lReason = 'Not for a Motion/Non-Stopped firer'
  }
  if (lReason !== null) {
    disable('case-l', 'L', lReason)
    if (lRange) markSelected('case-l')
  } else if (lRange) {
    markSelected('case-l')
    const lRef = readEntry('case-l-point-blank')
    if (lRef) {
      const values = parseCaseLValues(lRef.valueText)
      if (!values) {
        fatalTable('Unable to parse Case L values from entry "case-l-point-blank".')
      } else {
        drmRows.push(
          makeRow(
            'case-l-point-blank',
            lRef,
            range === 1 ? values.oneHex : values.twoHex,
            'L',
            'auto',
            range === 1 ? 'One-hex range.' : 'Two-hex range.',
          ),
        )
      }
    }
  }

  // Case M
  const boreSelected = conditions.boreSighted === true
  if (eApplied) {
    disable('case-m', 'M', 'Not with fire within hex (Case E)')
  }
  if (boreSelected) {
    markSelected('case-m')
    if (!disabled.has('case-m')) {
      const mRef = readEntry('case-m-bore-sighted')
      if (mRef) {
        const numbers = parseSignedNumbers(mRef.valueText)
        const value = numbers[0]
        if (value === undefined) {
          fatalTable('Unable to parse Case M value from entry "case-m-bore-sighted".')
        } else {
          drmRows.push(makeRow('case-m-bore-sighted', mRef, value, 'M', 'manual'))
        }
      }
    }
  }

  // Case N
  const acquiredLevel =
    conditions.acquired === '-1' ? -1 : conditions.acquired === '-2' ? -2 : 0
  const nSelected = acquiredLevel !== 0
  const isNonMortarSw =
    !profile.isMortar &&
    (profile.weaponKind === 'mg' || profile.weaponKind === 'latw') &&
    entryHasNoteRef('case-n-acquired', 'na-non-mortar-sw')
  let nReason: string | null = null
  if (boreSelected) {
    nReason = 'Not with Bore-sighted location (choose one; Case M applied)'
  } else if (deliberateSelected) {
    nReason = 'NA for Deliberate Immobilization (Case G)'
  } else if (isNonMortarSw) {
    nReason = 'NA to non-mortar SW.'
  } else if (
    profile.weaponKind === 'gun' &&
    !profile.isMortar &&
    profile.caliberMm < 20
  ) {
    nReason = 'Requires a Gun of at least 20mm.'
  }
  if (nReason !== null) {
    disable('case-n', 'N', nReason)
    if (nSelected) {
      markSelected('case-n')
      if (deliberateSelected) {
        warn(
          'Acquisition (Case N) does not apply to Deliberate Immobilization (Case G).',
        )
      }
    }
  } else if (nSelected) {
    markSelected('case-n')
    const nRef = readEntry('case-n-acquired')
    if (nRef) {
      drmRows.push(
        makeRow(
          'case-n-acquired',
          nRef,
          acquiredLevel,
          'N',
          'manual',
          `Acquisition ${conditions.acquired}.`,
        ),
      )
    }
  }

  // Case O
  if (oActive) {
    markSelected('case-o')
    const oRef = readEntry('case-o-hazardous-movement')
    if (oRef) {
      const numbers = parseSignedNumbers(oRef.valueText)
      const value = numbers[0]
      if (value === undefined) {
        fatalTable('Unable to parse Case O value from entry "case-o-hazardous-movement".')
      } else {
        drmRows.push(makeRow('case-o-hazardous-movement', oRef, value, 'O', 'manual'))
      }
    }
  }

  // Case P
  if (targetSize !== 0) {
    markSelected('case-p')
    const pRef = readEntry('case-p-target-size')
    if (pRef) {
      const bounds = parseSizeBounds(pRef.valueText)
      if (bounds) {
        if (targetSize < bounds.min || targetSize > bounds.max) {
          warn(
            `Non-standard target size ${formatSigned(targetSize)}; the table target size modifier range is ${formatSigned(bounds.min)} to ${formatSigned(bounds.max)}.`,
          )
        }
      }
      drmRows.push(makeRow('case-p-target-size', pRef, targetSize, 'P', 'auto'))
    }
  }

  // Case Q
  const tem = conditions.tem
  const qSelected = tem !== 0
  let qReason: string | null = null
  if (isArea) {
    qReason = 'TEM (Case Q) does not apply to Area Target Type'
  } else if (conditions.hullDown) {
    qReason = 'A Hull Down target may not claim Case Q (TEM) in addition to HD'
  }
  if (qReason !== null) {
    disable('case-q', 'Q', qReason)
    if (qSelected) markSelected('case-q')
  } else if (qSelected) {
    markSelected('case-q')
    const qRef = readEntry('case-q-tem')
    if (qRef) {
      drmRows.push(
        makeRow('case-q-tem', qRef, tem, 'Q', 'manual', `TEM ${formatSigned(tem)}.`),
      )
    }
  }

  // Case R
  const hindrance = conditions.hindrance
  if (hindrance !== 0) {
    markSelected('case-r')
    const rRef = readEntry('case-r-hindrance')
    if (rRef) {
      drmRows.push(
        makeRow('case-r-hindrance', rRef, hindrance, 'R', 'manual', `Hindrance ${formatSigned(hindrance)}.`),
      )
    }
  }

  for (const key of selectedKeys) {
    const disabledCase = disabled.get(key)
    if (disabledCase) warn(disabledCase.reason)
  }

  const disabledCases = [...disabled.values()]

  if (fatal.length > 0 || gInvalidSelected || areaIllegalReasons.length > 0) {
    return {
      ...base,
      thColor: effectiveColor,
      thColorSource: colorSource,
      thColorReasons: colorReasons,
      thColorVerifyNote,
      rangeBand,
      warnings: dedupeStrings([...warnings, ...fatal, ...areaIllegalReasons]),
      disabledCases,
      notes: dedupeStrings(notes),
    }
  }

  const c4Total = c4Rows.reduce((sum, row) => sum + row.amount, 0)
  const drmTotal = drmRows.reduce((sum, row) => sum + row.amount, 0)
  const modifiedTh = basicTh + c4Total
  const finalTh = modifiedTh - drmTotal

  const hitDicePairs: TankHitDicePair[] = []
  for (let colored = 1; colored <= 6; colored++) {
    for (let white = 1; white <= 6; white++) {
      const sum = colored + white
      const effectiveSum = motionFireSpecialDice
        ? Math.max(colored, white) + 2 * Math.min(colored, white)
        : sum
      const finalDr = effectiveSum + drmTotal
      if (effectiveSum > finalTh) continue
      hitDicePairs.push({
        colored,
        white,
        sum,
        effectiveSum,
        finalDr,
        aspect: colored < white ? 'turret' : 'hull',
      })
    }
  }
  const hitPairCounts: TankHitPairCounts = {
    total: hitDicePairs.length,
    hull: hitDicePairs.filter((pair) => pair.aspect === 'hull').length,
    turret: hitDicePairs.filter((pair) => pair.aspect === 'turret').length,
  }
  const probability = motionFireSpecialDice
    ? hitDicePairs.length / TWO_D6_TOTAL
    : twoD6ProbabilityAtMost(finalTh)

  const appliedRows: TankToHitAppliedRow[] = [c3AppliedRow, ...c4Rows, ...drmRows]

  return {
    available: true,
    status: 'available',
    requiresColorChoice: false,
    thColor: effectiveColor,
    thColorSource: colorSource,
    thColorReasons: colorReasons,
    thColorVerifyNote,
    basicTh,
    rangeBand,
    c4Rows,
    c4Total,
    modifiedTh,
    drmRows,
    drmTotal,
    finalTh,
    probability,
    appliedRows,
    hitDicePairs,
    hitPairCounts,
    motionFireSpecialDice,
    warnings: dedupeStrings(warnings),
    disabledCases,
    notes: dedupeStrings(notes),
  }
}
