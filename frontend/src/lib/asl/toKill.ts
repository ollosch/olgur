import {
  buildAttackerProfileFromUnit,
  calculateTankToHit,
} from '@/lib/asl/tankToHit'
import type {
  TankHitPairCounts,
  TankToHitInput,
  TankToHitResult,
} from '@/lib/asl/tankToHit'
import {
  classifyExceptionsForToHit,
  unmodeledExceptionWarning,
} from '@/lib/asl/toHitExceptions'
import type { ToHitExceptionFinding } from '@/lib/asl/toHitExceptions'
import { dedupeStrings } from '@/lib/asl/util'
import {
  APCR_APDS_BASIC_TK_LISTINGS,
  AP_BASIC_TK_LISTINGS,
  AP_CASE_D_CHARTS,
  AP_CASE_D_RANGE_BANDS,
  APCR_CASE_D_CHARTS,
  APCR_CASE_D_RANGE_BANDS,
  HEAT_BASIC_TK_LISTINGS,
  UNARMORED_AP_BRACKETS,
  UNARMORED_HEAT_FINAL_TK,
} from '@/lib/asl/toKillTables'
import type {
  ApCaseDGroupId,
  ApcrCaseDGroupId,
  TkBasicListing,
  TkExceptionMatch,
  TkListingContext,
  TkRangeBand,
  TkResolutionTable,
  UnarmoredApBracket,
} from '@/lib/asl/toKillTables'
import { TWO_D6_TOTAL, twoD6Distribution } from '@/lib/twoD6'
import type {
  AslAmmo,
  AslAmmoAvailability,
  AslArmor,
  AslAttackConditions,
  AslBarrel,
  AslException,
  AslUnit,
  AslWeaponKind,
} from '@/types/asl'

export type TankTargetFacing = 'front' | 'side' | 'rear'
export type TankHitAspect = 'hull' | 'turret'

export type TankKillIssueCode =
  | 'attacker-missing'
  | 'weapon-unusable'
  | 'unsupported-ammo'
  | 'ammo-unavailable'
  | 'invalid-caliber'
  | 'invalid-range'
  | 'missing-tk-table'
  | 'case-d-na'
  | 'unarmored-ift'
  | 'armor-missing'
  | 'armor-unsupported'
  | 'target-missing'
  | 'target-not-vehicle'
  | 'to-hit-input-missing'
  | 'to-hit-requires-color'
  | 'to-hit-unavailable'
  | 'hull-down-hull-hit'

export interface TankKillIssue {
  code: TankKillIssueCode
  message: string
  severity: 'error' | 'warning'
}

export interface TankArmorCell {
  /** Effective AF, or null when the cell is unarmored / unavailable. */
  af: number | null
  unarmored: boolean
  /** Unarmored because of the partial-armor `/u` / `/uT` marker. */
  partialUnarmored: boolean
}

export interface TankArmorByFacing {
  front: { hull: TankArmorCell; turret: TankArmorCell }
  side: { hull: TankArmorCell; turret: TankArmorCell }
  rear: { hull: TankArmorCell; turret: TankArmorCell }
}

export interface ParsedTankArmor {
  rawAf: string
  rawTa: string
  supported: boolean
  unarmored: boolean
  partialUnarmored: boolean
  /** True for `/uT`: only the rear turret/upper-superstructure is unarmored. */
  partialTurretUnarmored: boolean
  frontHull: number | null
  frontTurret: number | null
  sideHull: number | null
  sideTurret: number | null
  rearHull: number | null
  rearTurret: number | null
  cells: TankArmorByFacing
  issues: TankKillIssue[]
  warnings: string[]
}

export interface TkBasicTkMatch {
  basicTk: number
  listing: TkBasicListing
}

/**
 * Adapt the normalized armor stored on a vehicle record into the engine's
 * cell-oriented shape. No armor/`ta` parsing happens here: the source data
 * already carries explicit cells, unarmored aspects, and issues.
 */
export function toParsedTankArmor(armor: AslArmor): ParsedTankArmor {
  return {
    rawAf: '',
    rawTa: '',
    supported: armor.supported,
    unarmored: armor.unarmored,
    partialUnarmored: armor.partialUnarmored,
    partialTurretUnarmored: armor.partialTurretUnarmored,
    frontHull: armor.frontHull,
    frontTurret: armor.frontTurret,
    sideHull: armor.sideHull,
    sideTurret: armor.sideTurret,
    rearHull: armor.rearHull,
    rearTurret: armor.rearTurret,
    cells: armor.cells,
    issues: [],
    warnings: [],
  }
}

export function armorCellFor(
  armor: ParsedTankArmor,
  facing: TankTargetFacing,
  aspect: TankHitAspect,
): TankArmorCell {
  return armor.cells[facing][aspect]
}

function matchesException(match: TkExceptionMatch, context: TkListingContext): boolean {
  const nation = (context.nation ?? '').trim().toLowerCase()
  const name = (context.name ?? '').toLowerCase()
  if (match.nations && !match.nations.includes(nation)) return false
  if (
    match.nameIncludes &&
    !match.nameIncludes.some((substring) => name.includes(substring.toLowerCase()))
  ) {
    return false
  }
  if (match.usBuilt === true) {
    const usBuilt = nation === 'us' || name.includes('(a)')
    if (!usBuilt) return false
  }
  return true
}

function resolveListing(
  listings: readonly TkBasicListing[],
  gunSize: string,
  context: TkListingContext,
): TkBasicTkMatch | null {
  for (const listing of listings) {
    if (listing.gunSize !== gunSize || listing.defaultForGunSize) continue
    if (listing.match && matchesException(listing.match, context)) {
      return { basicTk: listing.basicTk, listing }
    }
  }
  const fallback = listings.find(
    (listing) => listing.gunSize === gunSize && listing.defaultForGunSize,
  )
  return fallback ? { basicTk: fallback.basicTk, listing: fallback } : null
}

/** Resolve an AP Basic TK# listing using colored/nationality exceptions and explicit overrides. */
export function resolveApBasicTk(
  gunSize: string,
  context: TkListingContext = {},
): TkBasicTkMatch | null {
  const match = resolveListing(AP_BASIC_TK_LISTINGS, gunSize, context)
  const override = context.apTk
  if (typeof override === 'number' && Number.isInteger(override) && override > 0) {
    const baseListing = match?.listing
    return {
      basicTk: override,
      listing: {
        id: 'ap-tk-override',
        gunSize,
        basicTk: override,
        color: baseListing?.color ?? null,
        colorLabel: baseListing?.colorLabel ?? null,
        defaultForGunSize: false,
        sourceNote: `Explicit unit AP TK# override ${override} (features.ap_tk).`,
      },
    }
  }
  return match
}

/** Resolve an APCR/APDS Basic TK# listing using colored/nationality exceptions. */
export function resolveApcrApdsBasicTk(
  gunSize: string,
  context: TkListingContext = {},
): TkBasicTkMatch | null {
  return resolveListing(APCR_APDS_BASIC_TK_LISTINGS, gunSize, context)
}

/** Resolve a HEAT Basic TK# listing by caliber/gun size (no exceptions). */
export function resolveHeatBasicTk(gunSize: string): TkBasicTkMatch | null {
  return resolveListing(HEAT_BASIC_TK_LISTINGS, gunSize, {})
}

export interface TankToKillAttacker {
  unitId?: string | null
  caliberMm: number | null
  barrel: AslBarrel
  weaponKind: AslWeaponKind
  ammo: AslAmmo
  /** Raw main-armament/csize string, kept for traceability. */
  rawWeapon?: string
  nation?: string
  name?: string
  /** Explicit AP Basic TK# override from unit features.ap_tk. */
  apTk?: number | null
  ammoAvailability?: AslAmmoAvailability | null
  usable?: boolean
  unusableReason?: string | null
  /** Structured unit exceptions for the attacker (when built from a unit). */
  exceptions?: AslException[]
}

export interface TankBasicTkLookup {
  table: TkResolutionTable
  gunSizeKey: string
  basicTk: number
  color: TkBasicListing['color']
  colorLabel: string | null
  exceptionId: string | null
  sourceRuleRefs: string[]
  notes: string[]
}

export interface TankBasicTkLookupResult {
  available: boolean
  lookup: TankBasicTkLookup | null
  issue: TankKillIssue | null
  issues: TankKillIssue[]
}

export type TkThresholdBandColor =
  | 'burning'
  | 'eliminated'
  | 'immobilize'
  | 'shock'
  | 'dud'
  | 'none'

export interface TkThresholdSummary {
  label: string
  color: TkThresholdBandColor
  applies: boolean
  minDr: number | null
  maxDr: number | null
  drValues: number[]
  count: number
  probability: number
  includedInEliminated: boolean
  ruleRefs: string[]
}

export interface TkResultBand {
  id:
    | 'burning-wreck'
    | 'eliminated'
    | 'immobilize'
    | 'automatic-shock'
    | 'possible-shock'
    | 'dud'
    | 'no-effect'
  label: string
  color: TkThresholdBandColor
  drValues: number[]
  count: number
  probability: number
  includedInEliminated: boolean
  ruleRefs: string[]
}

export interface TkOutcomeThresholds {
  finalTk: number
  aspect: TankHitAspect
  dud: TkThresholdSummary
  eliminated: TkThresholdSummary
  burningWreck: TkThresholdSummary
  eliminatedNotBurning: TkThresholdSummary
  immobilize: TkThresholdSummary
  automaticShock: TkThresholdSummary
  possibleShock: TkThresholdSummary
  noEffect: TkThresholdSummary
  bands: TkResultBand[]
}

export interface TankToKillResult {
  available: boolean
  status: 'available' | 'unavailable'
  facing: TankTargetFacing
  aspect: TankHitAspect
  range: number | null
  ammo: AslAmmo
  caliberMm: number | null
  barrel: AslBarrel
  attackerNation: string
  attackerName: string
  issue: TankKillIssue | null
  issues: TankKillIssue[]
  warnings: string[]
  armor: TankArmorCell
  unarmored: boolean
  armorBypassed: boolean
  table: TkResolutionTable | null
  gunSizeKey: string | null
  armoredBasicTk: number | null
  basicTk: number | null
  caseA: number
  caseD: number
  caseDGroupId: ApCaseDGroupId | ApcrCaseDGroupId | null
  caseDRangeBand: TkRangeBand | null
  modifiedTk: number | null
  afUsed: number | null
  finalTk: number | null
  conditionalKillProbability: number | null
  thresholds: TkOutcomeThresholds | null
  lookup: TankBasicTkLookup | null
}

export interface TankToKillInput {
  attacker: TankToKillAttacker
  armor: ParsedTankArmor
  facing: TankTargetFacing
  aspect: TankHitAspect
  range: number
}

function dedupeIssues(issues: readonly TankKillIssue[]): TankKillIssue[] {
  const seen = new Set<string>()
  const result: TankKillIssue[] = []
  for (const issue of issues) {
    const key = `${issue.code}:${issue.message}`
    if (!seen.has(key)) {
      seen.add(key)
      result.push(issue)
    }
  }
  return result
}

export function deriveGunSizeKey(
  caliberMm: number | null,
  barrel: AslBarrel,
): string | null {
  if (caliberMm === null || !Number.isFinite(caliberMm) || caliberMm <= 0) return null
  const suffix =
    barrel === 'short' ? '*' : barrel === 'long' ? 'L' : barrel === 'extraLong' ? 'LL' : ''
  return `${caliberMm}${suffix}`
}

function attackerListingContext(attacker: TankToKillAttacker): TkListingContext {
  return {
    nation: attacker.nation,
    name: attacker.name,
    apTk: attacker.apTk,
  }
}

function chooseUnitAmmo(availability: AslAmmoAvailability): AslAmmo {
  const order: AslAmmo[] = ['AP', 'APCR', 'APDS', 'HEAT', 'HE', 'SMOKE']
  for (const ammo of order) {
    if (availability[ammo]) return ammo
  }
  return 'AP'
}

export interface BuildToKillAttackerOptions {
  ammo?: AslAmmo
}

export function buildToKillAttackerFromUnit(
  unit: AslUnit,
  options: BuildToKillAttackerOptions = {},
): TankToKillAttacker {
  const weapon = unit.weaponProfile
  const weaponKind: AslWeaponKind = weapon.isMg
    ? 'mg'
    : weapon.isLatw
      ? 'latw'
      : 'gun'
  return {
    unitId: unit.id,
    caliberMm: weapon.caliberMm,
    barrel: weapon.barrel,
    weaponKind,
    ammo: options.ammo ?? chooseUnitAmmo(weapon.ammoAvailability),
    rawWeapon: weapon.display,
    nation: unit.nation,
    name: unit.name,
    apTk: unit.features.apTk ?? null,
    ammoAvailability: weapon.ammoAvailability,
    usable: weapon.usable,
    unusableReason: weapon.unusableReason,
    exceptions: [...unit.exceptions],
  }
}

function weaponUnusableIssue(message: string): TankKillIssue {
  return { code: 'weapon-unusable', message, severity: 'error' }
}

function validateAttacker(
  attacker: TankToKillAttacker,
): { issues: TankKillIssue[]; key: string | null } {
  if (attacker.usable === false || (attacker.unusableReason ?? '').trim() !== '') {
    return {
      issues: [
        weaponUnusableIssue(
          attacker.unusableReason?.trim() || 'Main armament is not a usable gun.',
        ),
      ],
      key: null,
    }
  }
  if (attacker.weaponKind !== 'gun') {
    const kindLabel =
      attacker.weaponKind === 'mg'
        ? 'machine gun'
        : attacker.weaponKind === 'latw'
          ? 'ATR/LATW'
          : attacker.weaponKind
    return {
      issues: [
        weaponUnusableIssue(
          `To Kill resolution requires a Gun; ${kindLabel} is not supported.`,
        ),
      ],
      key: null,
    }
  }
  const key = deriveGunSizeKey(attacker.caliberMm, attacker.barrel)
  if (key === null) {
    return {
      issues: [
        {
          code: 'invalid-caliber',
          message: 'Caliber must be a positive number of millimetres.',
          severity: 'error',
        },
      ],
      key: null,
    }
  }
  const issues: TankKillIssue[] = []
  if (attacker.ammo === 'HE') {
    issues.push({
      code: 'unsupported-ammo',
      message: 'HE To Kill resolution is out of scope for this tool.',
      severity: 'error',
    })
  } else if (attacker.ammo === 'SMOKE') {
    issues.push({
      code: 'unsupported-ammo',
      message: 'SMOKE ammunition is not resolved on a To Kill Table.',
      severity: 'error',
    })
  } else if (
    attacker.ammo !== 'AP' &&
    attacker.ammo !== 'APCR' &&
    attacker.ammo !== 'APDS' &&
    attacker.ammo !== 'HEAT'
  ) {
    issues.push({
      code: 'unsupported-ammo',
      message: `Ammo "${String(attacker.ammo)}" is not supported by the To Kill engine.`,
      severity: 'error',
    })
  }
  if (issues.length > 0) return { issues, key }
  if (attacker.ammoAvailability) {
    const available = attacker.ammoAvailability[attacker.ammo] === true
    const squeezeBore = key === '28LL' || key === '40LL'
    if (!available && !(squeezeBore && attacker.ammo === 'APCR')) {
      issues.push({
        code: 'ammo-unavailable',
        message: `${attacker.ammo} ammunition is not listed as available for this weapon.`,
        severity: 'error',
      })
    }
  }
  return { issues, key }
}

function missingLookupIssue(message: string): TankKillIssue {
  return { code: 'missing-tk-table', message, severity: 'error' }
}

function buildLookup(
  table: TkResolutionTable,
  gunSizeKey: string,
  match: TkBasicTkMatch,
  sourceRuleRefs: string[],
  notes: string[] = [],
): TankBasicTkLookup {
  return {
    table,
    gunSizeKey,
    basicTk: match.basicTk,
    color: match.listing.color,
    colorLabel: match.listing.colorLabel,
    exceptionId: match.listing.defaultForGunSize ? null : match.listing.id,
    sourceRuleRefs,
    notes,
  }
}

export function lookupTankBasicTk(
  attacker: TankToKillAttacker,
): TankBasicTkLookupResult {
  const validation = validateAttacker(attacker)
  if (validation.issues.length > 0 || validation.key === null) {
    const issues = validation.issues
    return {
      available: false,
      lookup: null,
      issue: issues[0] ?? missingLookupIssue('No usable gun or ammunition.'),
      issues,
    }
  }
  const key = validation.key
  const context = attackerListingContext(attacker)
  const unavailable = (issue: TankKillIssue): TankBasicTkLookupResult => ({
    available: false,
    lookup: null,
    issue,
    issues: [issue],
  })

  if (attacker.ammo === 'HEAT') {
    const heatKey = deriveGunSizeKey(attacker.caliberMm, null) ?? key
    const match = resolveHeatBasicTk(heatKey)
    if (!match) {
      return unavailable(
        missingLookupIssue(`No HEAT Basic TK# listing for gun size "${heatKey}".`),
      )
    }
    return {
      available: true,
      lookup: buildLookup('HEAT', heatKey, match, ['C.7.3.3']),
      issue: null,
      issues: [],
    }
  }

  if (attacker.ammo === 'AP') {
    if (key === '28LL' || key === '40LL') {
      const match = resolveApcrApdsBasicTk(key, context)
      if (!match) {
        return unavailable(
          missingLookupIssue(
            `No APCR/APDS Basic TK# listing for gun size "${key}".`,
          ),
        )
      }
      return {
        available: true,
        lookup: buildLookup(
          'APCR/APDS',
          key,
          match,
          ['C.7.3.2'],
          [`${key} always uses the APCR/APDS To Kill Table (C.7.3.2).`],
        ),
        issue: null,
        issues: [],
      }
    }
    const match = resolveApBasicTk(key, context)
    if (!match) {
      return unavailable(missingLookupIssue(`No AP Basic TK# listing for gun size "${key}".`))
    }
    return {
      available: true,
      lookup: buildLookup('AP', key, match, ['C.7.3.1']),
      issue: null,
      issues: [],
    }
  }

  if (attacker.ammo === 'APDS') {
    const dpKey = `D${key}`
    let usedKey = dpKey
    let match = resolveApcrApdsBasicTk(dpKey, context)
    if (!match) {
      usedKey = key
      match = resolveApcrApdsBasicTk(key, context)
    }
    if (!match) {
      return unavailable(
        missingLookupIssue(
          `No APCR/APDS Basic TK# listing for gun size "${key}" or "${dpKey}".`,
        ),
      )
    }
    return {
      available: true,
      lookup: buildLookup('APCR/APDS', usedKey, match, ['C.7.3.2']),
      issue: null,
      issues: [],
    }
  }

  const match = resolveApcrApdsBasicTk(key, context)
  if (!match) {
    return unavailable(
      missingLookupIssue(`No APCR/APDS Basic TK# listing for gun size "${key}".`),
    )
  }
  return {
    available: true,
    lookup: buildLookup('APCR/APDS', key, match, ['C.7.3.2']),
    issue: null,
    issues: [],
  }
}

const TWO_D6_COUNTS = new Map(twoD6Distribution().map((outcome) => [outcome.sum, outcome.count]))

export function calculateKillProbability(finalTk: number): number {
  if (!Number.isFinite(finalTk)) return 0
  let favorable = 0
  for (const outcome of twoD6Distribution()) {
    if (outcome.sum < finalTk && outcome.sum !== 12) favorable += outcome.count
  }
  return favorable / TWO_D6_TOTAL
}

function waysForDrs(drs: readonly number[]): number {
  let ways = 0
  for (const dr of drs) ways += TWO_D6_COUNTS.get(dr) ?? 0
  return ways
}

function makeThresholdSummary(
  label: string,
  color: TkThresholdBandColor,
  drValues: readonly number[],
  options: {
    applies: boolean
    includedInEliminated: boolean
    ruleRefs: readonly string[]
  },
): TkThresholdSummary {
  const sorted = [...new Set(drValues)].sort((a, b) => a - b)
  const count = waysForDrs(sorted)
  return {
    label,
    color,
    applies: options.applies,
    minDr: sorted[0] ?? null,
    maxDr: sorted[sorted.length - 1] ?? null,
    drValues: sorted,
    count,
    probability: count / TWO_D6_TOTAL,
    includedInEliminated: options.includedInEliminated,
    ruleRefs: [...options.ruleRefs],
  }
}

/**
 * Build the C.7 outcome breakdown for a hit with the given Final TK#.
 * Band probabilities are disjoint and always sum to 1; a Dud on original
 * DR 12 takes precedence over every other band. The headline Eliminated
 * probability is Burning Wreck + Eliminated (not burning) only.
 */
export function calculateTkOutcomeThresholds(
  finalTk: number,
  aspect: TankHitAspect,
): TkOutcomeThresholds {
  const f = Number.isFinite(finalTk) ? finalTk : 0
  const burningMax = Math.floor(f / 2)
  const burningDrs: number[] = []
  const eliminatedDrs: number[] = []
  const eliminatedNotBurningDrs: number[] = []
  const immobilizeDrs: number[] = []
  const automaticShockDrs: number[] = []
  const possibleShockDrs: number[] = []
  const noEffectDrs: number[] = []

  for (const outcome of twoD6Distribution()) {
    const dr = outcome.sum
    if (dr === 12) continue
    if (dr < f) {
      eliminatedDrs.push(dr)
      if (dr <= burningMax) burningDrs.push(dr)
      else eliminatedNotBurningDrs.push(dr)
    } else if (dr === f) {
      if (aspect === 'hull') immobilizeDrs.push(dr)
      else automaticShockDrs.push(dr)
    } else if (dr === f + 1) {
      possibleShockDrs.push(dr)
    } else {
      noEffectDrs.push(dr)
    }
  }

  const dud = makeThresholdSummary('Dud (no effect)', 'dud', [12], {
    applies: true,
    includedInEliminated: false,
    ruleRefs: ['C.7.3.5'],
  })
  const eliminated = makeThresholdSummary('Eliminated', 'eliminated', eliminatedDrs, {
    applies: true,
    includedInEliminated: true,
    ruleRefs: ['C.7.1.1', 'C.7.3.5'],
  })
  const burningWreck = makeThresholdSummary(
    'Burning Wreck',
    'burning',
    burningDrs,
    {
      applies: true,
      includedInEliminated: true,
      ruleRefs: ['C.7.6'],
    },
  )
  const eliminatedNotBurning = makeThresholdSummary(
    'Eliminated (not burning)',
    'eliminated',
    eliminatedNotBurningDrs,
    {
      applies: true,
      includedInEliminated: true,
      ruleRefs: ['C.7.1.1'],
    },
  )
  const immobilize = makeThresholdSummary('Immobilize (hull)', 'immobilize', immobilizeDrs, {
    applies: aspect === 'hull',
    includedInEliminated: false,
    ruleRefs: ['C.7.5'],
  })
  const automaticShock = makeThresholdSummary(
    'Automatic Shock (turret)',
    'shock',
    automaticShockDrs,
    {
      applies: aspect === 'turret',
      includedInEliminated: false,
      ruleRefs: ['C.7.4.1', 'C.7.7'],
    },
  )
  const possibleShock = makeThresholdSummary(
    'Possible Shock (NTC)',
    'shock',
    possibleShockDrs,
    {
      applies: true,
      includedInEliminated: false,
      ruleRefs: ['C.7.4.1', 'C.7.7'],
    },
  )
  const noEffect = makeThresholdSummary('No effect', 'none', noEffectDrs, {
    applies: true,
    includedInEliminated: false,
    ruleRefs: [],
  })

  const bandEntries: Array<{ id: TkResultBand['id']; summary: TkThresholdSummary }> = [
    { id: 'burning-wreck', summary: burningWreck },
    { id: 'eliminated', summary: eliminatedNotBurning },
    { id: 'immobilize', summary: immobilize },
    { id: 'automatic-shock', summary: automaticShock },
    { id: 'possible-shock', summary: possibleShock },
    { id: 'dud', summary: dud },
    { id: 'no-effect', summary: noEffect },
  ]
  const bands: TkResultBand[] = bandEntries
    .filter(
      ({ id, summary }) =>
        summary.drValues.length > 0 &&
        (id !== 'immobilize' || aspect === 'hull') &&
        (id !== 'automatic-shock' || aspect === 'turret'),
    )
    .map(({ id, summary }) => ({
      id,
      label: summary.label,
      color: summary.color,
      drValues: summary.drValues,
      count: summary.count,
      probability: summary.probability,
      includedInEliminated: summary.includedInEliminated,
      ruleRefs: summary.ruleRefs,
    }))
    .sort((a, b) => (a.drValues[0] ?? 0) - (b.drValues[0] ?? 0))

  return {
    finalTk: f,
    aspect,
    dud,
    eliminated,
    burningWreck,
    eliminatedNotBurning,
    immobilize,
    automaticShock,
    possibleShock,
    noEffect,
    bands,
  }
}

function findCaseDRangeBand(
  bands: readonly TkRangeBand[],
  range: number,
): { band: TkRangeBand; index: number } | null {
  for (let index = 0; index < bands.length; index += 1) {
    const band = bands[index]
    if (!band) continue
    if (range >= band.min && (band.max === null || range <= band.max)) {
      return { band, index }
    }
  }
  return null
}

function apCaseDGroup(
  caliberMm: number | null,
  key: string,
): ApCaseDGroupId | null {
  if (
    key === 'ATR' ||
    key === '@MG' ||
    key === '12.7' ||
    key === '15' ||
    (caliberMm !== null && caliberMm <= 25)
  ) {
    return 'le25'
  }
  if (caliberMm !== null && caliberMm >= 37 && caliberMm <= 57) return '37-57'
  if (caliberMm !== null && caliberMm >= 65) return 'ge65'
  return null
}

function apcrCaseDGroup(
  caliberMm: number | null,
  ammo: AslAmmo,
): ApcrCaseDGroupId | null {
  if (ammo === 'APDS') return 'apds'
  if (caliberMm === null) return null
  if (caliberMm <= 57) return 'apcr-le57'
  if (caliberMm >= 75) return 'apcr-ge75'
  return null
}

interface CaseDResolution {
  available: boolean
  value: number
  groupId: ApCaseDGroupId | ApcrCaseDGroupId | null
  band: TkRangeBand | null
  issue: TankKillIssue | null
}

function resolveCaseD(
  table: TkResolutionTable,
  attacker: TankToKillAttacker,
  key: string,
  range: number,
): CaseDResolution {
  if (table === 'HEAT') {
    return { available: true, value: 0, groupId: null, band: null, issue: null }
  }
  if (table === 'AP') {
    const groupId = apCaseDGroup(attacker.caliberMm, key)
    if (groupId === null) {
      return {
        available: false,
        value: 0,
        groupId: null,
        band: null,
        issue: {
          code: 'case-d-na',
          message: `No AP Case D range group for gun size "${key}".`,
          severity: 'error',
        },
      }
    }
    const found = findCaseDRangeBand(AP_CASE_D_RANGE_BANDS, range)
    if (!found) {
      return {
        available: false,
        value: 0,
        groupId,
        band: null,
        issue: {
          code: 'case-d-na',
          message: `No AP Case D range band covers range ${range}.`,
          severity: 'error',
        },
      }
    }
    const value = AP_CASE_D_CHARTS[groupId][found.index]
    if (value === null || value === undefined) {
      return {
        available: false,
        value: 0,
        groupId,
        band: found.band,
        issue: {
          code: 'case-d-na',
          message: `Case D range chart is NA for AP gun size "${key}" at ${found.band.label} hexes.`,
          severity: 'error',
        },
      }
    }
    return { available: true, value, groupId, band: found.band, issue: null }
  }

  const groupId = apcrCaseDGroup(attacker.caliberMm, attacker.ammo)
  if (groupId === null) {
    return {
      available: false,
      value: 0,
      groupId: null,
      band: null,
      issue: {
        code: 'case-d-na',
        message: `No APCR/APDS Case D range group for caliber ${attacker.caliberMm ?? 'unknown'}mm.`,
        severity: 'error',
      },
    }
  }
  const found = findCaseDRangeBand(APCR_CASE_D_RANGE_BANDS, range)
  if (!found) {
    return {
      available: false,
      value: 0,
      groupId,
      band: null,
      issue: {
        code: 'case-d-na',
        message: `No APCR/APDS Case D range band covers range ${range}.`,
        severity: 'error',
      },
    }
  }
  const value = APCR_CASE_D_CHARTS[groupId][found.index]
  if (value === null || value === undefined) {
    return {
      available: false,
      value: 0,
      groupId,
      band: found.band,
      issue: {
        code: 'case-d-na',
        message: `Case D range chart is NA for ${attacker.ammo} gun size "${key}" at ${found.band.label} hexes.`,
        severity: 'error',
      },
    }
  }
  return { available: true, value, groupId, band: found.band, issue: null }
}

function findUnarmoredApBracket(
  caliberMm: number | null,
  key: string,
): UnarmoredApBracket | null {
  if (key === '@MG' || key === '12.7' || key === '15') {
    return UNARMORED_AP_BRACKETS.find((bracket) => bracket.id === 'mg-ife-15') ?? null
  }
  if (key === 'ATR') {
    return UNARMORED_AP_BRACKETS.find((bracket) => bracket.id === 'atr-28') ?? null
  }
  if (caliberMm === null || !Number.isFinite(caliberMm) || caliberMm <= 0) return null
  for (const bracket of UNARMORED_AP_BRACKETS) {
    if (bracket.id === 'atr-28') {
      if (caliberMm <= 28) return bracket
      continue
    }
    if (bracket.maxMm === null) return bracket
    if (caliberMm <= bracket.maxMm) return bracket
  }
  return null
}

/**
 * Resolve one Target Facing × hit aspect cell: Basic TK#, Case A, Case D,
 * AF subtraction (unless unarmored), Final TK#, conditional Eliminated
 * probability, and the C.7 threshold breakdown. Critical Hit (Case C) is not
 * applied.
 */
export function calculateTankToKill(input: TankToKillInput): TankToKillResult {
  const { attacker, armor, facing, aspect, range } = input
  const cell = armorCellFor(armor, facing, aspect)
  const warnings: string[] = [...armor.warnings]
  const result: TankToKillResult = {
    available: false,
    status: 'unavailable',
    facing,
    aspect,
    range: Number.isFinite(range) ? range : null,
    ammo: attacker.ammo,
    caliberMm: attacker.caliberMm,
    barrel: attacker.barrel,
    attackerNation: attacker.nation ?? '',
    attackerName: attacker.name ?? '',
    issue: null,
    issues: [],
    warnings,
    armor: cell,
    unarmored: cell.unarmored,
    armorBypassed: cell.unarmored,
    table: null,
    gunSizeKey: null,
    armoredBasicTk: null,
    basicTk: null,
    caseA: 0,
    caseD: 0,
    caseDGroupId: null,
    caseDRangeBand: null,
    modifiedTk: null,
    afUsed: null,
    finalTk: null,
    conditionalKillProbability: null,
    thresholds: null,
    lookup: null,
  }

  const fail = (
    issue: TankKillIssue,
    extra: Partial<TankToKillResult> = {},
  ): TankToKillResult => {
    const providedIssues = extra.issues ?? []
    Object.assign(result, extra)
    result.available = false
    result.status = 'unavailable'
    result.issue = issue
    result.issues =
      providedIssues.length > 0 && providedIssues.includes(issue)
        ? dedupeIssues(providedIssues)
        : dedupeIssues([issue, ...providedIssues])
    result.conditionalKillProbability = null
    result.thresholds = null
    result.warnings = dedupeStrings(result.warnings)
    return result
  }

  if (!Number.isInteger(range) || range < 0) {
    return fail({
      code: 'invalid-range',
      message: 'Range must be a whole number of 0 or more hexes.',
      severity: 'error',
    })
  }
  if (!armor.supported) {
    return fail(
      armor.issues[0] ?? {
        code: 'armor-unsupported',
        message: `Target armor "${armor.rawAf}" cannot be interpreted.`,
        severity: 'error',
      },
      { armor: cell, unarmored: cell.unarmored, armorBypassed: cell.unarmored },
    )
  }

  const validation = validateAttacker(attacker)
  if (validation.issues.length > 0 || validation.key === null) {
    return fail(
      validation.issues[0] ?? {
        code: 'weapon-unusable',
        message: 'No usable gun or ammunition.',
        severity: 'error',
      },
      { issues: validation.issues },
    )
  }
  const baseKey = validation.key
  const lookupResult = lookupTankBasicTk(attacker)
  result.lookup = lookupResult.lookup

  if (!cell.unarmored) {
    if (!lookupResult.available || !lookupResult.lookup) {
      return fail(
        lookupResult.issue ?? missingLookupIssue('No Basic TK# lookup available.'),
        { issues: lookupResult.issues },
      )
    }
    const lookup = lookupResult.lookup
    result.table = lookup.table
    result.gunSizeKey = lookup.gunSizeKey
    result.armoredBasicTk = lookup.basicTk
    result.basicTk = lookup.basicTk
    result.warnings = dedupeStrings([...result.warnings, ...lookup.notes])
    const caseD = resolveCaseD(lookup.table, attacker, baseKey, range)
    result.caseA = facing === 'rear' ? 1 : 0
    result.caseD = caseD.value
    result.caseDGroupId = caseD.groupId
    result.caseDRangeBand = caseD.band
    if (!caseD.available) {
      return fail(
        caseD.issue ?? {
          code: 'case-d-na',
          message: `Case D range chart is NA for gun size "${baseKey}" at ${range} hexes.`,
          severity: 'error',
        },
      )
    }
    const modifiedTk = lookup.basicTk + result.caseA + caseD.value
    const af = cell.af
    if (af === null) {
      return fail({
        code: 'armor-unsupported',
        message: `No armor value was parsed for ${facing} ${aspect}.`,
        severity: 'error',
      })
    }
    const finalTk = modifiedTk - af
    result.modifiedTk = modifiedTk
    result.afUsed = af
    result.finalTk = finalTk
    result.thresholds = calculateTkOutcomeThresholds(finalTk, aspect)
    result.conditionalKillProbability = calculateKillProbability(finalTk)
    result.available = true
    result.status = 'available'
    result.warnings = dedupeStrings(result.warnings)
    return result
  }

  result.armorBypassed = true
  result.afUsed = null
  result.caseA = 0
  result.caseD = 0
  const lookup = lookupResult.lookup
  const fallbackTable: TkResolutionTable =
    attacker.ammo === 'HEAT'
      ? 'HEAT'
      : attacker.ammo === 'AP'
        ? 'AP'
        : 'APCR/APDS'
  result.table = lookup?.table ?? fallbackTable
  result.gunSizeKey = lookup?.gunSizeKey ?? baseKey
  result.armoredBasicTk = lookup?.basicTk ?? null
  if (lookup) result.warnings.push(...lookup.notes)

  let basicTk: number
  if (attacker.ammo === 'HEAT') {
    basicTk = UNARMORED_HEAT_FINAL_TK
    result.table = 'HEAT'
    result.gunSizeKey = deriveGunSizeKey(attacker.caliberMm, null) ?? baseKey
    result.warnings.push(
      `Unarmored target: HEAT has Final TK# ${UNARMORED_HEAT_FINAL_TK}; Case D and AF do not apply (C.7.3.3.1).`,
    )
  } else {
    const bracket = findUnarmoredApBracket(attacker.caliberMm, baseKey)
    if (!bracket || bracket.finalTk === null) {
      return fail({
        code: 'unarmored-ift',
        message:
          'Unarmored target hit by IFE/MG–15mm resolves on the IFT Vehicle line, not on a To Kill Table.',
        severity: 'error',
      })
    }
    basicTk = bracket.finalTk
    result.warnings.push(
      attacker.ammo === 'APCR' || attacker.ammo === 'APDS'
        ? `Unarmored target: ${attacker.ammo} uses the AP To Kill Table unarmored value ${basicTk} (${bracket.label}); Case D and AF do not apply (C.7.3.2.1).`
        : `Unarmored target: barrel length, range, and AF are ignored; AP unarmored Final TK# ${basicTk} from bracket ${bracket.label} (C.7.3.1.1).`,
    )
  }
  result.basicTk = basicTk
  result.modifiedTk = basicTk
  result.finalTk = basicTk
  result.thresholds = calculateTkOutcomeThresholds(basicTk, aspect)
  result.conditionalKillProbability = calculateKillProbability(basicTk)
  result.available = true
  result.status = 'available'
  result.warnings = dedupeStrings(result.warnings)
  return result
}

export interface TankKillAttackerSummary {
  unitId: string | null
  caliberMm: number | null
  barrel: AslBarrel
  weaponKind: AslWeaponKind
  ammo: AslAmmo
  gunSizeKey: string | null
  nation: string
  name: string
}

export interface TankKillTargetSummary {
  unitId: string | null
  name: string
  nation: string
  kind: AslUnit['kind']
}

export interface TankKillToHitBreakdown {
  available: boolean
  status: TankToHitResult['status']
  thColor: TankToHitResult['thColor']
  thColorSource: TankToHitResult['thColorSource']
  thColorReasons: string[]
  thColorVerifyNote: string | null
  basicTh: number | null
  rangeBand: TankToHitResult['rangeBand']
  c4Rows: TankToHitResult['c4Rows']
  c4Total: number | null
  modifiedTh: number | null
  drmRows: TankToHitResult['drmRows']
  drmTotal: number | null
  finalTh: number | null
  probability: number | null
  appliedRows: TankToHitResult['appliedRows']
  hitPairCounts: TankToHitResult['hitPairCounts']
  motionFireSpecialDice: boolean
  warnings: string[]
  disabledCases: TankToHitResult['disabledCases']
  notes: string[]
  exceptionFindings: ToHitExceptionFinding[]
  unmodeledExceptions: ToHitExceptionFinding[]
}

export interface TankKillCellBreakdown {
  facing: TankTargetFacing
  aspect: TankHitAspect
  hullDown: boolean
  range: number | null
  ammo: AslAmmo
  attacker: TankKillAttackerSummary | null
  target: TankKillTargetSummary | null
  armor: TankArmorCell
  toHit: TankKillToHitBreakdown | null
  tk: TankToKillResult | null
  warnings: string[]
}

export interface TankKillMatrixCell {
  facing: TankTargetFacing
  aspect: TankHitAspect
  available: boolean
  unavailableReason: string | null
  armor: TankArmorCell
  unarmored: boolean
  basicTk: number | null
  modifiedTk: number | null
  afUsed: number | null
  finalTk: number | null
  caseA: number
  caseD: number
  conditionalKillProbability: number | null
  perShotKillProbability: number | null
  /** Effective To Hit probability used for per-shot values (turret-only under HD). */
  hitProbability: number
  /** P(hit and this aspect) = aspect hit pairs / 36. */
  hitAspectProbability: number
  hitPairCount: number
  thresholds: TkOutcomeThresholds | null
  warnings: string[]
  toKill: TankToKillResult | null
  breakdown: TankKillCellBreakdown
}

export interface TankKillAnyAspectResult {
  facing: TankTargetFacing
  available: boolean
  unavailableReason: string | null
  /** Weighted average of the cell conditional kill probabilities over hitting pairs. */
  conditionalKillProbability: number | null
  /** Sum over hitting pairs of cell kill probability / 36 (equals P(hit) × conditional). */
  perShotKillProbability: number | null
  hitProbability: number
  hitPairCounts: TankHitPairCounts
  warnings: string[]
}

export interface TankKillFacingResult {
  facing: TankTargetFacing
  hull: TankKillMatrixCell
  turret: TankKillMatrixCell
  anyAspect: TankKillAnyAspectResult
}

export interface TankKillMatrixResult {
  available: boolean
  status: 'available' | 'unavailable'
  reason: string | null
  reasonCode: TankKillIssueCode | null
  issues: TankKillIssue[]
  warnings: string[]
  toHit: TankToHitResult | null
  attacker: TankKillAttackerSummary | null
  target: TankKillTargetSummary | null
  armor: ParsedTankArmor | null
  range: number | null
  hullDown: boolean
  /** Effective To Hit probability used by per-shot values. */
  hitProbability: number | null
  /** Effective hitting pairs after HD turret-only filtering. */
  hitPairCounts: TankHitPairCounts
  facings: TankKillFacingResult[]
  cells: TankKillMatrixCell[]
}

export interface TankKillMatrixInput {
  /** To Hit input, used with the static structured To Hit data when no precomputed result is supplied. */
  toHitInput?: TankToHitInput | null
  /** Precomputed To Hit result; when supplied, skips To Hit calculation. */
  toHitResult?: TankToHitResult | null
  /** Explicit attacker context (normally built from a unit or manual profile). */
  attacker?: TankToKillAttacker | null
  /** Parsed attacker unit; supplies weapon profile and nationality metadata. */
  attackerUnit?: AslUnit | null
  /** Ammo override; also synced onto the To Hit profile when recalculating. */
  ammo?: AslAmmo
  /** Target vehicle unit (ordnance/non-vehicle targets are unsupported). */
  targetUnit?: AslUnit | null
  /** Optional pre-parsed target armor override. */
  targetArmor?: ParsedTankArmor | null
  /** Exact range; defaults to `toHitInput.range`. */
  range?: number
  /** Attack conditions; only `hullDown` is required by the matrix. */
  conditions?: AslAttackConditions | null
  /** Explicit Hull Down override; otherwise `conditions.hullDown`. */
  hullDown?: boolean
}

const TANK_FACINGS: readonly TankTargetFacing[] = ['front', 'side', 'rear']
const TANK_ASPECTS: readonly TankHitAspect[] = ['hull', 'turret']

function emptyHitPairCounts(): TankHitPairCounts {
  return { total: 0, hull: 0, turret: 0 }
}

function makeAttackerSummary(attacker: TankToKillAttacker): TankKillAttackerSummary {
  return {
    unitId: attacker.unitId ?? null,
    caliberMm: attacker.caliberMm,
    barrel: attacker.barrel,
    weaponKind: attacker.weaponKind,
    ammo: attacker.ammo,
    gunSizeKey: deriveGunSizeKey(attacker.caliberMm, attacker.barrel),
    nation: attacker.nation ?? '',
    name: attacker.name ?? '',
  }
}

function makeTargetSummary(target: AslUnit): TankKillTargetSummary {
  return {
    unitId: target.id,
    name: target.name,
    nation: target.nation,
    kind: target.kind,
  }
}

function makeToHitBreakdown(result: TankToHitResult): TankKillToHitBreakdown {
  return {
    available: result.available,
    status: result.status,
    thColor: result.thColor,
    thColorSource: result.thColorSource,
    thColorReasons: [...result.thColorReasons],
    thColorVerifyNote: result.thColorVerifyNote,
    basicTh: result.basicTh,
    rangeBand: result.rangeBand,
    c4Rows: result.c4Rows,
    c4Total: result.c4Total,
    modifiedTh: result.modifiedTh,
    drmRows: result.drmRows,
    drmTotal: result.drmTotal,
    finalTh: result.finalTh,
    probability: result.probability,
    appliedRows: result.appliedRows,
    hitPairCounts: result.hitPairCounts,
    motionFireSpecialDice: result.motionFireSpecialDice,
    warnings: [...result.warnings],
    disabledCases: result.disabledCases,
    notes: [...result.notes],
    exceptionFindings: [...result.exceptionFindings],
    unmodeledExceptions: [...result.unmodeledExceptions],
  }
}

function resolveMatrixAttacker(input: TankKillMatrixInput): TankToKillAttacker | null {
  const ammoOverride = input.ammo ?? null
  const profile = input.toHitInput?.profile ?? null
  let attacker: TankToKillAttacker | null = input.attacker ?? null

  if (!attacker && input.attackerUnit) {
    const unit = input.attackerUnit
    attacker = buildToKillAttackerFromUnit(unit, {
      ammo: ammoOverride ?? profile?.ammo,
    })
  } else if (!attacker && profile) {
    const unit = input.attackerUnit
    attacker = {
      unitId: profile.attackerId ?? unit?.id ?? null,
      caliberMm: profile.caliberMm,
      barrel: profile.barrel,
      weaponKind: profile.weaponKind,
      ammo: ammoOverride ?? profile.ammo,
      nation: unit?.nation ?? '',
      name: unit?.name ?? '',
      apTk: unit?.features.apTk ?? null,
      ammoAvailability: profile.ammoAvailability ?? null,
      usable: true,
      unusableReason: null,
    }
  }

  if (!attacker) return null
  if (ammoOverride) attacker = { ...attacker, ammo: ammoOverride }
  if (input.attackerUnit) {
    const unit = input.attackerUnit
    attacker = {
      ...attacker,
      unitId: attacker.unitId ?? unit.id,
      nation: attacker.nation || unit.nation,
      name: attacker.name || unit.name,
      apTk: attacker.apTk ?? unit.features.apTk ?? null,
    }
  }
  return attacker
}

function matrixUnavailable(params: {
  reason: string
  reasonCode: TankKillIssueCode
  issues?: TankKillIssue[]
  warnings?: string[]
  toHit?: TankToHitResult | null
  attacker?: TankKillAttackerSummary | null
  target?: TankKillTargetSummary | null
  armor?: ParsedTankArmor | null
  range?: number | null
  hullDown?: boolean
}): TankKillMatrixResult {
  const issue: TankKillIssue = {
    code: params.reasonCode,
    message: params.reason,
    severity: 'error',
  }
  const issues =
    params.issues && params.issues.length > 0 ? params.issues : [issue]
  return {
    available: false,
    status: 'unavailable',
    reason: params.reason,
    reasonCode: params.reasonCode,
    issues,
    warnings: dedupeStrings(params.warnings ?? []),
    toHit: params.toHit ?? null,
    attacker: params.attacker ?? null,
    target: params.target ?? null,
    armor: params.armor ?? null,
    range: params.range ?? null,
    hullDown: params.hullDown ?? false,
    hitProbability: null,
    hitPairCounts: emptyHitPairCounts(),
    facings: [],
    cells: [],
  }
}

function mergeExceptions(
  ...lists: ReadonlyArray<readonly AslException[] | null | undefined>
): AslException[] {
  const seen = new Set<string>()
  const merged: AslException[] = []
  for (const list of lists) {
    for (const exception of list ?? []) {
      const key = `${exception.subjects.join('|')}:${exception.text}`
      if (seen.has(key)) continue
      seen.add(key)
      merged.push(exception)
    }
  }
  return merged
}

/**
 * Integrate the To Hit result with the To Kill engine to produce the 3 × 2
 * Front/Side/Rear × Hull/Turret matrix.
 *
 * Probability definitions:
 * - `conditionalKillProbability` per cell = P(eliminated | hit on that cell),
 *   excluding original TK DR 12 (Dud).
 * - `perShotKillProbability` per cell = effective P(hit) × cell conditional,
 *   where effective P(hit) uses hitting coloured/white pairs / 36 and, for
 *   Hull Down targets, only turret pairs count as hits.
 * - Any-aspect conditional = average of cell conditional probabilities over
 *   effective hitting pairs (weighted by coloured/white dice pair counts).
 * - Any-aspect per-shot = sum over effective hitting pairs of cell kill
 *   probability / 36 (denominator 36).
 *
 * Critical Hit (Case C) is intentionally not modelled.
 */
export function calculateTankKillMatrix(
  input: TankKillMatrixInput,
): TankKillMatrixResult {
  const attacker = resolveMatrixAttacker(input)
  if (!attacker) {
    return matrixUnavailable({
      reason: 'Choose an attacker with a usable gun.',
      reasonCode: 'attacker-missing',
    })
  }
  const attackerSummary = makeAttackerSummary(attacker)
  const hullDown =
    input.hullDown ??
    input.conditions?.hullDown ??
    input.toHitInput?.conditions?.hullDown ??
    false

  const targetUnit = input.targetUnit ?? null
  const targetSummary = targetUnit ? makeTargetSummary(targetUnit) : null
  if (!targetUnit) {
    return matrixUnavailable({
      reason: 'Select a target vehicle.',
      reasonCode: 'target-missing',
      attacker: attackerSummary,
      hullDown,
    })
  }
  if (targetUnit.kind !== 'vehicle') {
    return matrixUnavailable({
      reason:
        'Ordnance counters and non-vehicle targets are not supported as To Kill targets.',
      reasonCode: 'target-not-vehicle',
      attacker: attackerSummary,
      target: targetSummary,
      hullDown,
    })
  }

  const armor = input.targetArmor ?? toParsedTankArmor(targetUnit.armor)
  if (!armor.supported) {
    const issue = armor.issues[0] ?? {
      code: 'armor-unsupported' as const,
      message: `Target armor "${armor.rawAf}" cannot be interpreted.`,
      severity: 'error' as const,
    }
    return matrixUnavailable({
      reason: issue.message,
      reasonCode: issue.code,
      issues: armor.issues,
      warnings: armor.warnings,
      attacker: attackerSummary,
      target: targetSummary,
      armor,
      hullDown,
    })
  }

  const range = input.range ?? input.toHitInput?.range ?? null
  if (range === null || !Number.isInteger(range) || range < 0) {
    const issue: TankKillIssue = {
      code: 'invalid-range',
      message: 'Range must be a whole number of 0 or more hexes.',
      severity: 'error',
    }
    return matrixUnavailable({
      reason: issue.message,
      reasonCode: issue.code,
      issues: [issue],
      warnings: armor.warnings,
      attacker: attackerSummary,
      target: targetSummary,
      armor,
      range: Number.isFinite(range) ? range : null,
      hullDown,
    })
  }

  const validation = validateAttacker(attacker)
  if (validation.issues.length > 0) {
    const issue = validation.issues[0] ?? {
      code: 'weapon-unusable',
      message: 'No usable gun or ammunition.',
      severity: 'error',
    }
    return matrixUnavailable({
      reason: issue.message,
      reasonCode: issue.code,
      issues: validation.issues,
      warnings: armor.warnings,
      attacker: attackerSummary,
      target: targetSummary,
      armor,
      range,
      hullDown,
    })
  }

  const hasArmoredCell = TANK_FACINGS.some((facing) =>
    TANK_ASPECTS.some((aspect) => !armor.cells[facing][aspect].unarmored),
  )
  if (hasArmoredCell) {
    const lookup = lookupTankBasicTk(attacker)
    if (!lookup.available) {
      const issue = lookup.issue ?? missingLookupIssue('No Basic TK# lookup available.')
      return matrixUnavailable({
        reason: issue.message,
        reasonCode: issue.code,
        issues: lookup.issues,
        warnings: armor.warnings,
        attacker: attackerSummary,
        target: targetSummary,
        armor,
        range,
        hullDown,
      })
    }
  }

  const conditions = input.conditions ?? input.toHitInput?.conditions ?? null
  const targetType = input.toHitInput?.targetType ?? 'vehicle'
  const attackerExceptions = mergeExceptions(
    input.toHitInput?.profile.exceptions,
    input.toHitInput?.exceptions,
    input.attackerUnit?.exceptions,
    attacker.exceptions,
  )
  const targetExceptions = mergeExceptions(
    targetUnit.exceptions,
    input.toHitInput?.targetExceptions,
  )
  const attackerUnitProfile = input.attackerUnit
    ? buildAttackerProfileFromUnit(input.attackerUnit, {
        targetType,
        captured: conditions?.captured,
        nonQualified: conditions?.nonQualified,
        ammo: attacker.ammo,
      }).profile
    : null
  const profileContext = input.toHitInput?.profile ?? attackerUnitProfile
  const exceptionContext = {
    targetType,
    weaponKind: profileContext?.weaponKind ?? attacker.weaponKind,
    ammo: attacker.ammo,
    range,
    conditions: conditions ?? undefined,
    isMortar: profileContext?.isMortar,
    features: profileContext?.unitFeatures,
    thColorOverride: profileContext?.thColorOverride ?? null,
    effectiveThColor:
      input.toHitResult?.thColor ?? profileContext?.thColor ?? null,
    ammoTypes: profileContext?.ammoTypes,
    ammoAvailability:
      profileContext?.ammoAvailability ?? attacker.ammoAvailability,
    lowAmmo: profileContext?.lowAmmo,
    gyrostabilizer:
      profileContext?.stabilized === true ||
      profileContext?.unitFeatures?.gyrostabilizer === true ||
      input.attackerUnit?.features.gyrostabilizer === true,
    gunType: profileContext?.unitGunType ?? input.attackerUnit?.weaponProfile.gunType,
  }
  const attackerFindings = classifyExceptionsForToHit(
    attackerExceptions,
    exceptionContext,
  )
  const targetFindings = classifyExceptionsForToHit(targetExceptions, {
    ...exceptionContext,
    role: 'target',
  })
  const exceptionFindings = [...attackerFindings, ...targetFindings]
  const unmodeledExceptions = exceptionFindings.filter(
    (finding) => finding.disposition === 'unmodeled',
  )
  const exceptionWarnings = unmodeledExceptions.map(unmodeledExceptionWarning)
  const defaultMatrixConditions: AslAttackConditions = {
    firingStatus: 'normal',
    boundingMpSpent: 'gt3',
    pinned: false,
    buttonedUp: false,
    intensiveFire: false,
    inFirerTerrain: false,
    caChanged: false,
    caHexspines: 0,
    captured: false,
    nonQualified: false,
    sameHex: false,
    deliberateImmobilization: false,
    targetMoving: false,
    targetMpSpent: 'other',
    defensiveFirstFire: false,
    ffnam: false,
    ffmo: false,
    targetImmobilized: false,
    concealed: false,
    hazardousMovement: false,
    hullDown,
    acquired: 'none',
    boreSighted: false,
    tem: 0,
    hindrance: 0,
    overstacked: false,
    encircled: false,
    cx: false,
    spottedFire: false,
    bypassTcaChange: false,
    bypassTcaEqual: false,
    stun: false,
    firerInOceanHeavySurf: false,
    leadership: false,
    vsOverstackedPersonnel: false,
    vsMotorcyclist: false,
    vsCavalry: false,
    aerialUpperCliffCave: false,
    vsWadingVehicle: false,
    targetInOceanHeavySurf: false,
  }
  const calculateFromAttackerUnit = (
    preferredColor: TankToHitResult['thColor'] | null,
  ): TankToHitResult | null => {
    if (!input.attackerUnit) return null
    const derived = buildAttackerProfileFromUnit(input.attackerUnit, {
      targetType,
      captured: conditions?.captured,
      nonQualified: conditions?.nonQualified,
      ammo: attacker.ammo,
    })
    return calculateTankToHit({
      profile: {
        ...derived.profile,
        thColor: preferredColor ?? derived.profile.thColor ?? null,
      },
      targetType,
      targetSize:
        targetUnit.kind === 'vehicle' ? (targetUnit.targetSize.value ?? 0) : 0,
      range,
      conditions: conditions ?? defaultMatrixConditions,
      thColorDerivation: derived.thColorDerivation,
      targetExceptions,
    })
  }
  const mergedToHitInput = (base: TankToHitInput): TankToHitInput => {
    const profile = base.profile
    return {
      ...base,
      profile: {
        ...profile,
        ...(input.ammo && profile.ammo !== input.ammo ? { ammo: input.ammo } : {}),
        exceptions: attackerExceptions,
        ...(profile.thColorOverride === undefined && attackerUnitProfile?.thColorOverride !== undefined
          ? { thColorOverride: attackerUnitProfile.thColorOverride }
          : {}),
        ...(profile.unitFeatures === undefined && attackerUnitProfile?.unitFeatures !== undefined
          ? { unitFeatures: attackerUnitProfile.unitFeatures }
          : {}),
        ...(profile.unitGunType === undefined && attackerUnitProfile?.unitGunType !== undefined
          ? { unitGunType: attackerUnitProfile.unitGunType }
          : {}),
        ...(profile.ammoTypes === undefined && attackerUnitProfile?.ammoTypes !== undefined
          ? { ammoTypes: attackerUnitProfile.ammoTypes }
          : {}),
        ...(profile.lowAmmo === undefined && attackerUnitProfile?.lowAmmo !== undefined
          ? { lowAmmo: attackerUnitProfile.lowAmmo }
          : {}),
      },
      exceptions: attackerExceptions,
      targetExceptions,
    }
  }

  let toHit: TankToHitResult | null
  if (input.toHitResult) {
    toHit = input.toHitResult
    if (toHit.available && exceptionWarnings.length > 0) {
      if (input.toHitInput) {
        toHit = calculateTankToHit(mergedToHitInput(input.toHitInput))
      } else {
        const fromUnit = calculateFromAttackerUnit(toHit.thColor)
        if (fromUnit) {
          toHit = fromUnit
        } else {
          return matrixUnavailable({
            reason: exceptionWarnings[0] ?? 'Unmodeled unit exception applies.',
            reasonCode: 'to-hit-unavailable',
            warnings: [...armor.warnings, ...exceptionWarnings],
            toHit,
            attacker: attackerSummary,
            target: targetSummary,
            armor,
            range,
            hullDown,
          })
        }
      }
    }
  } else if (input.toHitInput) {
    toHit = calculateTankToHit(mergedToHitInput(input.toHitInput))
  } else if (exceptionWarnings.length > 0) {
    const fromUnit = calculateFromAttackerUnit(null)
    if (fromUnit) {
      toHit = fromUnit
    } else {
      return matrixUnavailable({
        reason: exceptionWarnings[0] ?? 'Unmodeled unit exception applies.',
        reasonCode: 'to-hit-unavailable',
        warnings: [...armor.warnings, ...exceptionWarnings],
        attacker: attackerSummary,
        target: targetSummary,
        armor,
        range,
        hullDown,
      })
    }
  } else {
    return matrixUnavailable({
      reason: 'To Hit input is required when no precomputed To Hit result is supplied.',
      reasonCode: 'to-hit-input-missing',
      warnings: armor.warnings,
      attacker: attackerSummary,
      target: targetSummary,
      armor,
      range,
      hullDown,
    })
  }

  if (!toHit.available) {
    const reasonCode: TankKillIssueCode =
      toHit.status === 'requires-color'
        ? 'to-hit-requires-color'
        : 'to-hit-unavailable'
    const reason =
      toHit.warnings[0] ??
      (toHit.status === 'requires-color'
        ? 'TH colour is required: choose Black or Red.'
        : 'To Hit result is unavailable.')
    const issues: TankKillIssue[] =
      toHit.warnings.length > 0
        ? toHit.warnings.map((warning) => ({
            code: reasonCode,
            message: warning,
            severity: 'error' as const,
          }))
        : [{ code: reasonCode, message: reason, severity: 'error' }]
    return matrixUnavailable({
      reason,
      reasonCode,
      issues,
      warnings: [...armor.warnings, ...toHit.warnings],
      toHit,
      attacker: attackerSummary,
      target: targetSummary,
      armor,
      range,
      hullDown,
    })
  }

  const effectivePairs = hullDown
    ? toHit.hitDicePairs.filter((pair) => pair.aspect === 'turret')
    : toHit.hitDicePairs
  const hitPairCounts: TankHitPairCounts = {
    total: effectivePairs.length,
    hull: effectivePairs.filter((pair) => pair.aspect === 'hull').length,
    turret: effectivePairs.filter((pair) => pair.aspect === 'turret').length,
  }
  const hitProbability = hitPairCounts.total / TWO_D6_TOTAL
  const toHitBreakdown = makeToHitBreakdown(toHit)
  const cells: TankKillMatrixCell[] = []
  const facings: TankKillFacingResult[] = []

  for (const facing of TANK_FACINGS) {
    const facingCells = new Map<TankHitAspect, TankKillMatrixCell>()
    for (const aspect of TANK_ASPECTS) {
      const armorCell = armorCellFor(armor, facing, aspect)
      const aspectPairCount =
        aspect === 'hull' ? hitPairCounts.hull : hitPairCounts.turret
      const hitAspectProbability = aspectPairCount / TWO_D6_TOTAL

      if (hullDown && aspect === 'hull') {
        const unavailableReason =
          'Hull Down target can only be hit in the turret/upper superstructure (D.4.2).'
        const warnings = [unavailableReason]
        const cell: TankKillMatrixCell = {
          facing,
          aspect,
          available: false,
          unavailableReason,
          armor: armorCell,
          unarmored: armorCell.unarmored,
          basicTk: null,
          modifiedTk: null,
          afUsed: null,
          finalTk: null,
          caseA: 0,
          caseD: 0,
          conditionalKillProbability: null,
          perShotKillProbability: null,
          hitProbability,
          hitAspectProbability: 0,
          hitPairCount: 0,
          thresholds: null,
          warnings,
          toKill: null,
          breakdown: {
            facing,
            aspect,
            hullDown,
            range,
            ammo: attacker.ammo,
            attacker: attackerSummary,
            target: targetSummary,
            armor: armorCell,
            toHit: toHitBreakdown,
            tk: null,
            warnings,
          },
        }
        cells.push(cell)
        facingCells.set(aspect, cell)
        continue
      }

      const tk = calculateTankToKill({
        attacker,
        armor,
        facing,
        aspect,
        range,
      })
      const unavailableReason = tk.available
        ? null
        : (tk.issue?.message ?? 'To Kill calculation is unavailable.')
      const conditionalKillProbability = tk.available
        ? tk.conditionalKillProbability
        : null
      const perShotKillProbability =
        tk.available && conditionalKillProbability !== null
          ? hitProbability * conditionalKillProbability
          : null
      const warnings = dedupeStrings([
        ...tk.warnings,
        ...(unavailableReason ? [unavailableReason] : []),
      ])
      const cell: TankKillMatrixCell = {
        facing,
        aspect,
        available: tk.available,
        unavailableReason,
        armor: tk.armor,
        unarmored: tk.unarmored,
        basicTk: tk.basicTk,
        modifiedTk: tk.modifiedTk,
        afUsed: tk.afUsed,
        finalTk: tk.finalTk,
        caseA: tk.caseA,
        caseD: tk.caseD,
        conditionalKillProbability,
        perShotKillProbability,
        hitProbability,
        hitAspectProbability,
        hitPairCount: aspectPairCount,
        thresholds: tk.thresholds,
        warnings,
        toKill: tk,
        breakdown: {
          facing,
          aspect,
          hullDown,
          range,
          ammo: attacker.ammo,
          attacker: attackerSummary,
          target: targetSummary,
          armor: tk.armor,
          toHit: toHitBreakdown,
          tk,
          warnings,
        },
      }
      cells.push(cell)
      facingCells.set(aspect, cell)
    }

    const hullCell = facingCells.get('hull')
    const turretCell = facingCells.get('turret')
    if (!hullCell || !turretCell) {
      throw new Error(`internal error: missing ${facing} matrix cells`)
    }

    const unavailableReasons: string[] = []
    for (const aspect of TANK_ASPECTS) {
      const cell = aspect === 'hull' ? hullCell : turretCell
      const count = aspect === 'hull' ? hitPairCounts.hull : hitPairCounts.turret
      if (count > 0 && (!cell.available || cell.conditionalKillProbability === null)) {
        unavailableReasons.push(
          cell.unavailableReason ?? `The ${aspect} cell is unavailable.`,
        )
      }
    }

    let anyAspect: TankKillAnyAspectResult
    if (unavailableReasons.length > 0) {
      const reason = dedupeStrings(unavailableReasons).join(' ')
      anyAspect = {
        facing,
        available: false,
        unavailableReason: reason,
        conditionalKillProbability: null,
        perShotKillProbability: null,
        hitProbability,
        hitPairCounts,
        warnings: [reason],
      }
    } else {
      let killSum = 0
      for (const pair of effectivePairs) {
        const cell = pair.aspect === 'hull' ? hullCell : turretCell
        killSum += cell.conditionalKillProbability ?? 0
      }
      if (hitPairCounts.total === 0) {
        anyAspect = {
          facing,
          available: true,
          unavailableReason: null,
          conditionalKillProbability: null,
          perShotKillProbability: 0,
          hitProbability,
          hitPairCounts,
          warnings: [],
        }
      } else {
        const conditional = killSum / hitPairCounts.total
        anyAspect = {
          facing,
          available: true,
          unavailableReason: null,
          conditionalKillProbability: conditional,
          perShotKillProbability: killSum / TWO_D6_TOTAL,
          hitProbability,
          hitPairCounts,
          warnings: [],
        }
      }
    }

    facings.push({
      facing,
      hull: hullCell,
      turret: turretCell,
      anyAspect,
    })
  }

  const warnings = dedupeStrings([
    ...armor.warnings,
    ...toHit.warnings,
    ...cells.flatMap((cell) => cell.warnings),
  ])

  return {
    available: true,
    status: 'available',
    reason: null,
    reasonCode: null,
    issues: [],
    warnings,
    toHit,
    attacker: attackerSummary,
    target: targetSummary,
    armor,
    range,
    hullDown,
    hitProbability,
    hitPairCounts,
    facings,
    cells,
  }
}
