import {
  TO_HIT_TABLE,
  type ToHitC4Trigger,
  type ToHitRangeBand,
  type ToHitTableData,
  type ToHitTableEntry,
} from '@/data/asl/toHitTable'
import {
  classifyExceptionsForToHit,
  unmodeledExceptionWarning,
} from '@/lib/asl/toHitExceptions'
import type { ToHitExceptionFinding } from '@/lib/asl/toHitExceptions'
import { deriveUnitThColor, manualThColorChoice } from '@/lib/asl/units'
import { dedupeStrings, formatSigned } from '@/lib/asl/util'
import { TWO_D6_TOTAL, twoD6ProbabilityAtMost } from '@/lib/twoD6'
import type {
  AslAmmo,
  AslAmmoAvailability,
  AslAttackConditions,
  AslBarrel,
  AslException,
  AslFeatures,
  AslGunType,
  AslTargetType,
  AslToHitGunType,
  AslThColor,
  AslThColorDerivation,
  AslThColorOverride,
  AslUnit,
  AslWeaponKind,
  AslWeaponProfile,
} from '@/types/asl'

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
  /** Structured unit exceptions inspected for the active calculation. */
  exceptions?: AslException[]
  /** Explicit per-unit TH-colour override (for modeled-exception detection). */
  thColorOverride?: AslThColorOverride | null
  /** Canonical sparse features retained for modeled-exception detection. */
  unitFeatures?: AslFeatures
  /** Full normalized unit gun type retained for modeled-exception detection. */
  unitGunType?: AslGunType
  /** Structured ammo types on the unit record. */
  ammoTypes?: string[]
  lowAmmo?: boolean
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
  /** Optional top-level attacker exceptions (merged with profile.exceptions). */
  exceptions?: AslException[]
  /** Optional target exceptions (inspected by the Kill Matrix). */
  targetExceptions?: AslException[]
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
  /** Resolved text of those table notes from the structured table data. */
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
  /** Structured disposition of each unit exception for this calculation. */
  exceptionFindings: ToHitExceptionFinding[]
  /** Applicable unmodeled unit exceptions that caused refusal/warning. */
  unmodeledExceptions: ToHitExceptionFinding[]
}

export interface CaseGPreconditionInput {
  targetType: AslTargetType
  profile: Pick<
    TankToHitAttackerProfile,
    'weaponKind' | 'isIndirectFire' | 'usesIfe' | 'isIfe'
  >
  conditions: Pick<AslAttackConditions, 'acquired' | 'hullDown' | 'targetImmobilized'>
  range: number
  /** Optional Case G maximum range override from structured table data. */
  maxRange?: number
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
  const maxRange = input.maxRange ?? TO_HIT_TABLE.meta.caseGMaxRange
  if (range > maxRange) return `Range must be ${maxRange} hexes or less.`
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

interface EntryRef<Entry extends ToHitTableEntry = ToHitTableEntry> {
  source: 'C5' | 'C6'
  entry: Entry
  valueText: string
  label: string
  refs: string[]
  tokens: string[]
  tableRefs: string[]
  tableNotes: string[]
}

interface IndexedRangeBand {
  band: ToHitRangeBand
  index: number
}

function findIndexedRangeBand(
  bands: readonly ToHitRangeBand[],
  predicate: (band: ToHitRangeBand) => boolean,
): IndexedRangeBand | null {
  const index = bands.findIndex(predicate)
  if (index < 0) return null
  const band = bands[index]
  return band ? { band, index } : null
}

function rangeCoveredBy(band: ToHitRangeBand, range: number): boolean {
  return range >= band.min && (band.max === null || range <= band.max)
}

function c4TriggerMatches(
  trigger: ToHitC4Trigger,
  profile: TankToHitAttackerProfile,
  range: number,
): boolean {
  switch (trigger.kind) {
    case 'barrel':
      return (
        profile.weaponKind === trigger.weaponKind &&
        profile.barrel === trigger.barrel &&
        range > trigger.minRangeExclusive
      )
    case 'ammo':
      return trigger.ammo.includes(profile.ammo)
    case 'maxCaliber':
      return profile.caliberMm <= trigger.maxCaliberMm
  }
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
    exceptionFindings: [],
    unmodeledExceptions: [],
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
  const hasIfe = unit.ife !== null && unit.ife > 0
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
    exceptions: [...unit.exceptions],
    thColorOverride: unit.thColor,
    unitFeatures: unit.features,
    unitGunType: unit.weaponProfile.gunType,
    ammoTypes: unit.ammo.map((entry) => entry.type),
    lowAmmo: unit.breakdown.lowAmmo,
  }

  return {
    profile,
    thColorResolution,
    thColorDerivation: thColorResolution.derivation,
  }
}

/** Pure C.3–C.6 To Hit calculation over the tracked structured TS table data. */
export function calculateTankToHit(
  input: TankToHitInput,
  data: ToHitTableData = TO_HIT_TABLE,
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
  if (typeof conditions.leadership !== 'number' || !Number.isFinite(conditions.leadership)) {
    fatal.push('Leadership DRM must be a finite number.')
  }
  if (fatal.length > 0) {
    return { ...base, warnings: dedupeStrings(fatal) }
  }

  const c3BandResult = findIndexedRangeBand(data.c3.rangeBands, (band) =>
    rangeCoveredBy(band, range),
  )
  if (!c3BandResult) {
    return {
      ...base,
      warnings: [`No range band in the To Hit table covers range ${range}.`],
    }
  }
  const c3Band = c3BandResult.band
  const c4BandResult =
    findIndexedRangeBand(data.c4.rangeBands, (band) => band.columnId === c3Band.columnId) ??
    findIndexedRangeBand(data.c4.rangeBands, (band) => rangeCoveredBy(band, range))
  if (!c4BandResult) {
    return {
      ...base,
      warnings: [`No C4 range column in the To Hit table covers range ${range}.`],
    }
  }
  const c4Band = c4BandResult.band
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
    const areaRule = data.meta.areaTargetTypeRuleRef
    colorReasons.push(`Area Target Type always uses the red Basic TH# (${areaRule}).`)
    if (inputColor === 'black') {
      warn(`Area Target Type always uses the red Basic TH# (${areaRule}).`)
    }
  } else if (captured || nonQualified) {
    effectiveColor = 'red'
    colorSource = captured ? 'captured' : 'non-qualified'
    const capturedRule = data.meta.capturedRuleRef
    if (captured) {
      colorReasons.push(`Captured weapon uses the red TH# (${capturedRule}).`)
    }
    if (nonQualified) {
      colorReasons.push(`Non-qualified unit uses the red TH# (${capturedRule}).`)
    }
    if (inputColor === 'black') {
      warn(`Captured or non-qualified weapons must use the red TH# (${capturedRule}).`)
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

  const c3Row = data.c3.rows.find((row) => row.id === targetType)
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
  const c3Cell = c3Row.cells[c3BandResult.index]
  const basicTh = c3Cell ? (effectiveColor === 'black' ? c3Cell.black : c3Cell.red) : null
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

  const exceptionSource = [...(profile.exceptions ?? []), ...(input.exceptions ?? [])]
  const seenExceptions = new Set<string>()
  const uniqueExceptions = exceptionSource.filter((exception) => {
    const key = `${exception.subjects.join('|')}:${exception.text}`
    if (seenExceptions.has(key)) return false
    seenExceptions.add(key)
    return true
  })
  const attackerExceptionFindings = classifyExceptionsForToHit(uniqueExceptions, {
    targetType,
    weaponKind: profile.weaponKind,
    ammo: profile.ammo,
    range,
    conditions,
    features: profile.unitFeatures,
    thColorOverride: profile.thColorOverride ?? null,
    effectiveThColor: effectiveColor,
    ammoTypes: profile.ammoTypes,
    ammoAvailability: profile.ammoAvailability,
    lowAmmo: profile.lowAmmo,
    gyrostabilizer: profile.stabilized || profile.unitFeatures?.gyrostabilizer === true,
    gunType: profile.unitGunType,
  })
  const targetExceptionFindings = classifyExceptionsForToHit(
    input.targetExceptions ?? [],
    {
      targetType,
      range,
      conditions,
      role: 'target',
    },
  )
  const exceptionFindings = [
    ...attackerExceptionFindings,
    ...targetExceptionFindings,
  ]
  const unmodeledExceptions = exceptionFindings.filter(
    (finding) => finding.disposition === 'unmodeled',
  )
  if (unmodeledExceptions.length > 0) {
    const exceptionWarnings = unmodeledExceptions.map(unmodeledExceptionWarning)
    return {
      ...base,
      thColor: effectiveColor,
      thColorSource: colorSource,
      thColorReasons: colorReasons,
      thColorVerifyNote,
      rangeBand,
      warnings: dedupeStrings([...warnings, ...exceptionWarnings]),
      exceptionFindings,
      unmodeledExceptions,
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
    warn(
      `RST/1MT vehicles must be Buttoned Up to fire the MA (${data.meta.buttonedUpRuleRef}).`,
    )
  }

  const entryHasNoteRef = (entryId: string, noteId: string): boolean => {
    const entry = data.entries.find((candidate) => candidate.id === entryId)
    return entry?.noteRefs.includes(noteId) ?? false
  }
  const resolveNotes = (refs: readonly string[]): string[] =>
    refs
      .map((ref) => data.notes[ref])
      .filter((text): text is string => text !== undefined && text !== '')

  const readEntry = <Kind extends ToHitTableEntry['kind']>(
    entryId: string,
    expectedKind: Kind,
  ): EntryRef<Extract<ToHitTableEntry, { kind: Kind }>> | null => {
    const found = data.entries.find((candidate) => candidate.id === entryId)
    if (!found) {
      fatalTable(`To Hit table is missing entry "${entryId}".`)
      return null
    }
    if (found.kind !== expectedKind) {
      fatalTable(`To Hit table entry "${entryId}" is missing structured ${expectedKind} data.`)
      return null
    }
    const entry = found as Extract<ToHitTableEntry, { kind: Kind }>
    return {
      source: entry.source,
      entry,
      valueText: entry.valueText,
      label: entry.label,
      refs: [...entry.ruleRefs],
      tokens: [],
      tableRefs: [...entry.noteRefs],
      tableNotes: resolveNotes(entry.noteRefs),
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
    label: `Basic TH# — ${c3Row.label} (${rangeBand.label}, ${effectiveColor})`,
    amount: basicTh,
    valueText: String(basicTh),
    ruleRefs: [...c3Row.ruleRefs],
    ruleLinkTokens: [],
    tableRefs: [...c3Row.noteRefs],
    tableNotes: resolveNotes(c3Row.noteRefs),
    origin: 'auto',
    detail: null,
  }

  const c4Rows: TankToHitAppliedRow[] = []
  const drmRows: TankToHitAppliedRow[] = []
  let motionFireSpecialDice = false

  const applyC4Row = (rowId: string): void => {
    const row = data.c4.rows.find((candidate) => candidate.id === rowId)
    if (!row) {
      fatalTable(`To Hit table is missing C4 row "${rowId}".`)
      return
    }
    const value = row.values[c4BandResult.index]
    if (value === undefined) {
      fatalTable(`To Hit table C4 row "${rowId}" has no cell for ${c4Band.label}.`)
      return
    }
    if (!Number.isFinite(value)) {
      fatalTable(`To Hit table C4 row "${rowId}" has a non-numeric value at ${c4Band.label}.`)
      return
    }
    if (value === 0) return
    const tableRefs = [...row.noteRefs]
    c4Rows.push({
      id: rowId,
      caseId: null,
      source: 'C4',
      label: row.label,
      amount: value,
      valueText: String(value),
      ruleRefs: [...row.ruleRefs],
      ruleLinkTokens: [],
      tableRefs,
      tableNotes: resolveNotes(tableRefs),
      origin: 'auto',
      detail: null,
    })
  }

  for (const rule of data.c4.triggers) {
    if (c4TriggerMatches(rule.trigger, profile, range)) {
      applyC4Row(rule.rowId)
    }
  }

  const firingStatus = conditions.firingStatus
  const isBff = firingStatus === 'bounding-fire' || firingStatus === 'motion-fire'
  const isMotionFire = firingStatus === 'motion-fire'
  const isAfph = firingStatus === 'afph-stationary'
  const isDff = conditions.defensiveFirstFire === true
  const targetMoving = conditions.targetMoving === true
  const inSameHex = range === 0
  const oActive = conditions.hazardousMovement === true
  const inFirerTerrain = conditions.inFirerTerrain === true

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
      const firstRef = readEntry('case-a-first-hexspine', 'caseAFirstHexspine')
      if (firstRef) {
        const firstValue = firstRef.entry.gunTypeValues[profile.gunType]
        const multiplier = inFirerTerrain ? firstRef.entry.terrainMultiplier : 1
        drmRows.push(
          makeRow(
            'case-a-first-hexspine',
            firstRef,
            firstValue * multiplier,
            'A',
            'manual',
            inFirerTerrain ? firstRef.entry.terrainDetail : null,
          ),
        )
      }
      if (caChangeCount > 1) {
        const additionalRef = readEntry('case-a-additional-hexspine', 'caseAAdditionalHexspine')
        if (additionalRef) {
          const multiplier = inFirerTerrain ? additionalRef.entry.terrainMultiplier : 1
          drmRows.push(
            makeRow(
              'case-a-additional-hexspine',
              additionalRef,
              (caChangeCount - 1) * additionalRef.entry.perHexspine * multiplier,
              'A',
              'manual',
              inFirerTerrain ? additionalRef.entry.terrainDetail : null,
            ),
          )
        }
      }
    }
  }

  // Case B
  const caseBSelected = isAfph
  if (caseBSelected) {
    markSelected('case-b')
    const bRef = readEntry('case-b-afph', 'twoTier')
    if (bRef) {
      const amount = inFirerTerrain ? bRef.entry.values.second : bRef.entry.values.first
      drmRows.push(
        makeRow(
          'case-b-afph',
          bRef,
          amount,
          'B',
          'auto',
          inFirerTerrain ? bRef.entry.alternateDetail : null,
        ),
      )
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
      const bRef = readEntry('case-b-afph', 'twoTier')
      const baseB = bRef?.entry.values.first
      const cRef = readEntry('case-c-bounding-firer', 'caseCBoundingFirer')
      let cTotal: number | null = null
      if (cRef && baseB !== undefined) {
        const increment = profile.stabilized
          ? cRef.entry.stabilizedIncrement
          : cRef.entry.gunTypeIncrements[profile.gunType]
        cTotal = baseB + increment
      }
      if (variant === 'c' && cRef && cTotal !== null) {
        drmRows.push(makeRow('case-c-bounding-firer', cRef, cTotal, 'C', 'auto'))
      } else if (variant === 'c1') {
        const c1Ref = readEntry('case-c1-restricted-aim', 'subcase')
        if (c1Ref && cTotal !== null) {
          drmRows.push(
            makeRow(
              'case-c1-restricted-aim',
              c1Ref,
              cTotal + c1Ref.entry.increment,
              'C1',
              'auto',
            ),
          )
        }
      } else if (variant === 'c2') {
        const c2Ref = readEntry('case-c2-limited-aim', 'subcase')
        if (c2Ref && cTotal !== null) {
          drmRows.push(
            makeRow(
              'case-c2-limited-aim',
              c2Ref,
              cTotal + c2Ref.entry.increment,
              'C2',
              'auto',
            ),
          )
        }
      }
    }
    if (isMotionFire && !disabled.has('case-c4')) {
      const c4Ref = readEntry('case-c4-motion-firer', 'caseC4MotionFire')
      if (c4Ref) {
        if (profile.stabilized) {
          drmRows.push(
            makeRow(
              'case-c4-motion-firer',
              c4Ref,
              c4Ref.entry.stabilizedIncrement,
              'C4',
              'auto',
              c4Ref.entry.stabilizedDetail,
            ),
          )
        } else {
          const special: typeof c4Ref.entry.unstabilized | undefined =
            c4Ref.entry.unstabilized
          if (!special || (special.mode as string) !== 'doubleLowerDr') {
            fatalTable(
              'Case C4 non-stabilized Motion Fire special dice mode could not be read from entry "case-c4-motion-firer".',
            )
          } else {
            motionFireSpecialDice = true
            drmRows.push(
              makeRow(
                'case-c4-motion-firer',
                c4Ref,
                special.drm,
                'C4',
                'auto',
                special.detail,
              ),
            )
            warn(special.warning)
          }
        }
      }
    }
  }

  // Case D
  const pinned = conditions.pinned === true
  if (pinned) {
    markSelected('case-d')
    const dRef = readEntry('case-d-pinned', 'fixed')
    if (dRef) {
      drmRows.push(makeRow('case-d-pinned', dRef, dRef.entry.amount, 'D', 'manual'))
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
      const eRef = readEntry('case-e-within-hex', 'twoTier')
      if (eRef) {
        drmRows.push(
          makeRow(
            'case-e-within-hex',
            eRef,
            inFirerTerrain ? eRef.entry.values.second : eRef.entry.values.first,
            'E',
            'manual',
            inFirerTerrain ? eRef.entry.alternateDetail : null,
          ),
        )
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
      const fRef = readEntry('case-f-intensive-fire', 'fixed')
      if (fRef) {
        drmRows.push(makeRow('case-f-intensive-fire', fRef, fRef.entry.amount, 'F', 'manual'))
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
    maxRange: data.meta.caseGMaxRange,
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
      const gRef = readEntry('case-g-deliberate-immobilization', 'fixed')
      if (gRef) {
        const ruleRef =
          gRef.entry.detailRuleRef ?? data.meta.deliberateImmobilizationNoteRuleRef
        drmRows.push(
          makeRow(
            'case-g-deliberate-immobilization',
            gRef,
            gRef.entry.amount,
            'G',
            'manual',
            `Hull hit only; automatic Immobilization, no To Kill DR and no Critical Hit (${ruleRef}).`,
          ),
        )
        notes.push(
          `Hull hit only: Deliberate Immobilization causes automatic Immobilization with no To Kill DR and no Critical Hit (${ruleRef}).`,
          ...gRef.tableNotes,
        )
      }
    }
  }
  const gInvalidSelected = deliberateSelected && gReason !== null

  // Case H
  if (captured || nonQualified) {
    markSelected('case-h')
    const hRef = readEntry('case-h-captured', 'twoTier')
    if (hRef) {
      const both = captured && nonQualified
      drmRows.push(
        makeRow(
          'case-h-captured',
          hRef,
          both ? hRef.entry.values.second : hRef.entry.values.first,
          'H',
          'manual',
          both ? hRef.entry.alternateDetail : null,
        ),
      )
    }
  }

  // Case I
  if (conditions.buttonedUp) {
    markSelected('case-i')
    const iRef = readEntry('case-i-buttoned-up', 'fixed')
    if (iRef) {
      drmRows.push(makeRow('case-i-buttoned-up', iRef, iRef.entry.amount, 'I', 'manual'))
    }
  }

  // C5 printed "other" modifiers (after Case I, before Case J in table order).
  const acquired = conditions.acquired
  const nSelected = acquired !== 'none'
  const boreSelected = conditions.boreSighted === true
  const isNonMortarSw =
    !profile.isMortar &&
    (profile.weaponKind === 'mg' || profile.weaponKind === 'latw') &&
    entryHasNoteRef('case-n-acquired', 'na-non-mortar-sw')
  const caseNExclusionReason = (): string | null => {
    if (boreSelected) {
      return 'Not with Bore-sighted location (choose one; Case M applied)'
    }
    if (deliberateSelected) {
      return 'NA for Deliberate Immobilization (Case G)'
    }
    if (isNonMortarSw) {
      return 'NA to non-mortar SW.'
    }
    if (
      profile.weaponKind === 'gun' &&
      !profile.isMortar &&
      profile.caliberMm < data.meta.caseNMinCaliberMm
    ) {
      return `Requires a Gun of at least ${data.meta.caseNMinCaliberMm}mm.`
    }
    return null
  }
  const caseNApplies = nSelected && caseNExclusionReason() === null
  if (caseNApplies) {
    disable('bypass-tca-equal', null, 'Not when Acquisition (Case N) applies.')
  }
  const applyOtherFixedEntry = (entryId: string, selected: boolean): void => {
    if (!selected) return
    markSelected(entryId)
    if (disabled.has(entryId)) return
    const ref = readEntry(entryId, 'fixed')
    if (ref) {
      drmRows.push(
        makeRow(entryId, ref, ref.entry.amount, null, 'manual', ref.entry.detail ?? null),
      )
    }
  }
  applyOtherFixedEntry('overstacked', conditions.overstacked === true)
  applyOtherFixedEntry('encircled', conditions.encircled === true)
  applyOtherFixedEntry('cx', conditions.cx === true)
  applyOtherFixedEntry('spotted-fire', conditions.spottedFire === true)
  applyOtherFixedEntry('bypass-tca-change', conditions.bypassTcaChange === true)
  if (conditions.bypassTcaEqual === true) {
    markSelected('bypass-tca-equal')
    if (!disabled.has('bypass-tca-equal')) {
      const ref = readEntry('bypass-tca-equal', 'caseAFirstHexspine')
      if (ref) {
        const multiplier = inFirerTerrain ? ref.entry.terrainMultiplier : 1
        drmRows.push(
          makeRow(
            'bypass-tca-equal',
            ref,
            ref.entry.gunTypeValues[profile.gunType] * multiplier,
            null,
            'manual',
            inFirerTerrain ? ref.entry.terrainDetail : null,
          ),
        )
      }
    }
  }
  applyOtherFixedEntry('stun', conditions.stun === true)
  applyOtherFixedEntry(
    'firer-in-ocean-heavy-surf',
    conditions.firerInOceanHeavySurf === true,
  )
  const leadershipDrm = Math.trunc(conditions.leadership)
  if (leadershipDrm !== 0) {
    markSelected('leadership')
    const leadershipRef = readEntry('leadership', 'fixed')
    if (leadershipRef) {
      drmRows.push(
        makeRow(
          'leadership',
          leadershipRef,
          leadershipDrm,
          null,
          'manual',
          `Leadership DRM ${formatSigned(leadershipDrm)} entered (A.7.5.3.1).`,
        ),
      )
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
    const jRef = readEntry('case-j-moving', 'fixed')
    if (jRef) {
      const jBase = jRef.entry.amount
      if (isDff && conditions.targetMpSpent === 'lte1') {
        const j2Ref = readEntry('case-j2-limited-aim', 'subcase')
        if (j2Ref) {
          drmRows.push(
            makeRow(
              'case-j2-limited-aim',
              j2Ref,
              jBase + j2Ref.entry.increment,
              'J2',
              'auto',
            ),
          )
        }
      } else if (isDff && conditions.targetMpSpent === 'lte3') {
        markSelected('case-j1')
        const j1Ref = readEntry('case-j1-restricted-aim', 'subcase')
        if (j1Ref) {
          drmRows.push(
            makeRow(
              'case-j1-restricted-aim',
              j1Ref,
              jBase + j1Ref.entry.increment,
              'J1',
              'auto',
            ),
          )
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
      const ref = readEntry(id, 'fixed')
      if (ref) {
        drmRows.push(makeRow(id, ref, ref.entry.amount, caseId, 'manual'))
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
    const kRef = readEntry('case-k-concealed', 'fixed')
    if (kRef) {
      drmRows.push(makeRow('case-k-concealed', kRef, kRef.entry.amount, 'K', 'manual'))
    }
  }

  // Case L
  const lRange =
    range === data.meta.pointBlankOneHexRange || range === data.meta.pointBlankTwoHexRange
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
    const lRef = readEntry('case-l-point-blank', 'caseLPointBlank')
    if (lRef) {
      const option =
        range === data.meta.pointBlankOneHexRange ? lRef.entry.oneHex : lRef.entry.twoHex
      drmRows.push(
        makeRow('case-l-point-blank', lRef, option.amount, 'L', 'auto', option.detail),
      )
    }
  }

  // Case M
  if (eApplied) {
    disable('case-m', 'M', 'Not with fire within hex (Case E)')
  }
  if (boreSelected) {
    markSelected('case-m')
    if (!disabled.has('case-m')) {
      const mRef = readEntry('case-m-bore-sighted', 'fixed')
      if (mRef) {
        drmRows.push(makeRow('case-m-bore-sighted', mRef, mRef.entry.amount, 'M', 'manual'))
      }
    }
  }

  // Case N
  const nReason = caseNExclusionReason()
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
    const nRef = readEntry('case-n-acquired', 'caseNAcquired')
    if (nRef) {
      const amount = acquired === '-1' ? nRef.entry.levels['-1'] : nRef.entry.levels['-2']
      drmRows.push(
        makeRow(
          'case-n-acquired',
          nRef,
          amount,
          'N',
          'manual',
          `Acquisition ${acquired}.`,
        ),
      )
    }
  }

  // Case O
  if (oActive) {
    markSelected('case-o')
    const oRef = readEntry('case-o-hazardous-movement', 'fixed')
    if (oRef) {
      drmRows.push(
        makeRow('case-o-hazardous-movement', oRef, oRef.entry.amount, 'O', 'manual'),
      )
    }
  }

  // Case P
  if (targetSize !== 0) {
    markSelected('case-p')
    const pRef = readEntry('case-p-target-size', 'casePTargetSize')
    if (pRef) {
      const bounds = pRef.entry.bounds
      if (targetSize < bounds.min || targetSize > bounds.max) {
        warn(
          `Non-standard target size ${formatSigned(targetSize)}; the table target size modifier range is ${formatSigned(bounds.min)} to ${formatSigned(bounds.max)}.`,
        )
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
    const qRef = readEntry('case-q-tem', 'inputDriven')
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
    const rRef = readEntry('case-r-hindrance', 'inputDriven')
    if (rRef) {
      drmRows.push(
        makeRow('case-r-hindrance', rRef, hindrance, 'R', 'manual', `Hindrance ${formatSigned(hindrance)}.`),
      )
    }
  }

  // C6 printed "other" modifiers (after Case R).
  applyOtherFixedEntry(
    'vs-overstacked-personnel',
    conditions.vsOverstackedPersonnel === true,
  )
  applyOtherFixedEntry('vs-motorcyclist', conditions.vsMotorcyclist === true)
  applyOtherFixedEntry('vs-cavalry', conditions.vsCavalry === true)
  applyOtherFixedEntry(
    'aerial-upper-cliff-cave',
    conditions.aerialUpperCliffCave === true,
  )
  applyOtherFixedEntry('vs-wading-vehicle', conditions.vsWadingVehicle === true)
  applyOtherFixedEntry(
    'target-in-ocean-heavy-surf',
    conditions.targetInOceanHeavySurf === true,
  )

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
      exceptionFindings,
      unmodeledExceptions,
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
    exceptionFindings,
    unmodeledExceptions,
  }
}
