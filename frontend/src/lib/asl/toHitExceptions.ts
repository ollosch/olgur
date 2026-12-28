import type {
  AslAmmo,
  AslAmmoAvailability,
  AslAttackConditions,
  AslException,
  AslExceptionSubject,
  AslFeatures,
  AslGunType,
  AslTargetType,
  AslThColor,
  AslThColorOverride,
  AslWeaponKind,
} from '@/types/asl'

/**
 * How one structured unit exception relates to a To Hit calculation.
 *
 * - `not-applicable`: the exception only targets fields/behaviours outside the
 *   active To Hit calculation (RF, dates, target size, To Kill, armor, ...).
 * - `modeled`: the exception is already represented by canonical unit fields
 *   and/or existing To Hit engine behaviour (TH colour, gyrostabilizer,
 *   structured features, ammo availability, MG/ATR weapon handling, ...).
 * - `unmodeled`: the exception can change the active To Hit result and the
 *   engine does not implement that unit-specific rule. The engine refuses the
 *   result instead of returning a silent number.
 */
export type ToHitExceptionDisposition = 'not-applicable' | 'modeled' | 'unmodeled'

/** One structured exception inspection result for an active calculation. */
export interface ToHitExceptionFinding {
  subjects: AslExceptionSubject[]
  text: string
  disposition: ToHitExceptionDisposition
  /** Subjects on the exception that are relevant to the active calculation. */
  relevantSubjects: AslExceptionSubject[]
  reason: string
}

/**
 * Minimal structured context used to decide whether a unit exception applies
 * to the active To Hit calculation and whether it is already modeled.
 */
export interface ToHitExceptionContext {
  targetType?: AslTargetType
  weaponKind?: AslWeaponKind
  ammo?: AslAmmo
  range?: number
  conditions?: Partial<AslAttackConditions>
  isMortar?: boolean
  /** Canonical sparse features from the unit record, when available. */
  features?: AslFeatures
  /** Explicit per-unit TH-colour override from the unit record. */
  thColorOverride?: AslThColorOverride | null
  /** Effective TH colour resolved for the current calculation. */
  effectiveThColor?: AslThColor | null
  /** Structured ammo types carried by the unit record. */
  ammoTypes?: readonly string[]
  ammoAvailability?: AslAmmoAvailability | null
  lowAmmo?: boolean
  gyrostabilizer?: boolean
  /** Full normalized unit gun type (T/ST/RST/1MT/NT) for modeled gun-type rules. */
  gunType?: AslGunType
  /** Report mode can treat movement-gated rules as potentially applicable. */
  potentialMovementExceptions?: boolean
  /**
   * Exception owner role. Attacker exceptions use the full To Hit subject map;
   * target exceptions are relevant to incoming fire only for armor/target-facing
   * rules.
   */
  role?: 'attacker' | 'target'
}

/**
 * Subjects that can affect an attacker's To Hit calculation. `movement` is
 * conditional on movement/firing-status context; other subjects (RF, dates,
 * target size, To Kill, armor, smoke dispensers, secondary weapons, towing and
 * miscellaneous `other` rules) do not affect the standard To Hit calculation.
 */
const TO_HIT_ALWAYS_RELEVANT_SUBJECTS: ReadonlySet<AslExceptionSubject> = new Set([
  'range',
  'weapon',
  'features',
  'ammo',
  'general',
])

const TO_HIT_NEVER_RELEVANT_SUBJECTS: ReadonlySet<AslExceptionSubject> = new Set([
  'armor',
  'to_kill',
  'rf',
  'size',
  'smoke_dispensers',
  'dates',
  'secondary_weapon',
  'towing',
  'other',
])

const TH_COLOUR_RE =
  /\b(?:red|black)\s+(?:to\s+hit|th#?|th\s+numbers?|basic\s+th)|\b(?:uses?|use)\s+(?:the\s+)?(?:red|black)\s+(?:th#?|to\s+hit)\b|\b(?:to\s+hit|th#?)\b[^.]{0,40}\b(?:red|black)\b/i

const GYRO_RE = /gyrostabiliz/i
const GYRO_NEGATIVE_RE =
  /(?:no|not|without)\s+(?:a\s+)?(?:functioning\s+)?gyrostabiliz|does\s+not\s+have\s+(?:a\s+)?gyrostabiliz|(?:neither|no|none)\s+(?:has\s+|have\s+)?(?:a\s+)?gyrostabiliz/i

const MG_ATR_RE = /\b(?:atr|latw|machine\s*gun|machinegun|bmg|cmg|aamg|mg)\b/i

const AMMO_SCHEDULE_RE = /\b(?:depletion|available|availability|becomes?\s+available|not\s+available)\b/i
const ONLY_AMMO_RE = /\bonly\s+(?:APCR|APDS|HEAT|AP|HE|SMOKE|WP|IR)\b/i

/** Strip safe ASL markup/HTML for readable exception warning strings and matching. */
export function plainExceptionText(text: string): string {
  return text
    .replace(/\{\{A:([^}]*)\}\}/g, '$1')
    .replace(/\{\{L:[^}]*\}\}?/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Whether movement/firing-status-related rules can affect the active calculation. */
function movementContextActive(context: ToHitExceptionContext): boolean {
  if (context.potentialMovementExceptions === true) return true
  const conditions = context.conditions ?? {}
  return (
    conditions.firingStatus === 'bounding-fire' ||
    conditions.firingStatus === 'motion-fire' ||
    conditions.targetMoving === true ||
    conditions.defensiveFirstFire === true ||
    conditions.ffnam === true ||
    conditions.ffmo === true ||
    conditions.hazardousMovement === true
  )
}

function relevantSubjectsFor(
  subjects: readonly AslExceptionSubject[],
  context: ToHitExceptionContext,
): AslExceptionSubject[] {
  if (context.role === 'target') {
    return subjects.filter((subject) => subject === 'armor')
  }
  const movementApplies = movementContextActive(context)
  return subjects.filter((subject) => {
    if (TO_HIT_ALWAYS_RELEVANT_SUBJECTS.has(subject)) return true
    if (subject === 'movement') return movementApplies
    if (TO_HIT_NEVER_RELEVANT_SUBJECTS.has(subject)) return false
    // Unknown/future subjects are treated as potentially relevant until mapped.
    return true
  })
}

function hasGyrostabilizer(context: ToHitExceptionContext): boolean {
  return context.gyrostabilizer === true || context.features?.gyrostabilizer === true
}

function matchesThColorModeled(text: string, context: ToHitExceptionContext): boolean {
  if (!TH_COLOUR_RE.test(text)) return false
  const mentionsRed = /\bred\b/i.test(text)
  const mentionsBlack = /\bblack\b/i.test(text)
  const override = context.thColorOverride ?? null
  if (override === 'red' && mentionsRed) return true
  if (override === 'black' && mentionsBlack) return true
  if (override === 'red_before_1944') return true
  const effective = context.effectiveThColor ?? null
  if (effective === 'red' && mentionsRed) return true
  if (effective === 'black' && mentionsBlack) return true
  return false
}

function matchesCanonicalFeatureModeled(
  text: string,
  context: ToHitExceptionContext,
): string | null {
  const features = context.features ?? {}
  if (/\bair\s*bursts?\b/i.test(text) && features.airBurstsNa === true) {
    return 'features.air_bursts_na represents this Air Bursts restriction.'
  }
  if (
    /\btow(?:ed|ing)?\b/i.test(text) &&
    (features.towingNa === true ||
      features.towingRisk === true ||
      features.towed === true ||
      features.towedFrom !== undefined)
  ) {
    return 'Canonical towing features represent this towing rule.'
  }
  if (
    /\b(?:target\s+acquisition|acq\.?)\b/i.test(text) &&
    features.acqNa === true
  ) {
    return 'features.acq_na represents this Target Acquisition restriction.'
  }
  if (/\blow\s+ammo\b/i.test(text) && context.lowAmmo === true) {
    return 'breakdown.low_ammo represents this Low Ammo status.'
  }
  if (/\bcrewed\b/i.test(text) && features.crewed === true) {
    return 'features.crewed represents this crewed-weapon rule.'
  }
  if (
    /\b(?:no\s+gunshield|gunshield)\b/i.test(text) &&
    features.noGunshield === true
  ) {
    return 'features.no_gunshield represents this gunshield rule.'
  }
  if (/\boba\b/i.test(text) && (features.oba === true || features.noOba === true)) {
    return 'Canonical OBA features represent this OBA rule.'
  }
  if (
    /\b(?:no\s+if|intensive\s+fire)\b/i.test(text) &&
    features.noIf === true
  ) {
    return 'features.no_if represents this Intensive Fire restriction.'
  }
  return null
}

function matchesStructuredAmmoModeled(
  text: string,
  context: ToHitExceptionContext,
): string | null {
  const hasStructuredAmmo =
    (context.ammoTypes?.length ?? 0) > 0 || context.ammoAvailability !== undefined
  if (!hasStructuredAmmo) return null
  if (AMMO_SCHEDULE_RE.test(text)) {
    return 'Structured ammunition data (type/depletion/theater/availability) covers this ammo schedule.'
  }
  if (ONLY_AMMO_RE.test(text) && context.features?.apcrOnly === true) {
    return 'features.apcr_only represents this ammo-only rule.'
  }
  return null
}

function toHitGunTypeValue(gunType: AslGunType): 't' | 'st' | 'nt' {
  return gunType === 'rst' || gunType === '1mt' ? 'st' : gunType
}

function mentionedGunType(text: string): AslGunType | null {
  const patterns = [
    /\btreated\s+as\s+an?\s+(T|ST|NT)\b/i,
    /\bis\s+(?:treated\s+as\s+)?an?\s+(T|ST|NT|1MT|RST)\s+(?:gun|AFV)\b/i,
    /\ball\s+(T|ST|NT)\s+penalties\s+apply\s+to\b/i,
    /\b(?:MA|SA|gun)\s+is\s+an?\s+(T|ST|NT|1MT|RST)\s+gun\b/i,
  ]
  for (const pattern of patterns) {
    const match = pattern.exec(text)
    if (match?.[1]) return match[1].toLowerCase() as AslGunType
  }
  return null
}

function matchesGunTypeModeled(
  text: string,
  context: ToHitExceptionContext,
): boolean {
  const gunType = context.gunType
  if (!gunType) return false
  const mentioned = mentionedGunType(text)
  if (!mentioned) return false
  return (
    mentioned === gunType ||
    toHitGunTypeValue(mentioned) === toHitGunTypeValue(gunType)
  )
}

function maxToHitRangeFromText(text: string): number | null {
  const match =
    /\bmaximum\s+(?:to\s+hit\s+)?range(?:\s+for\s+(?:to\s+hit|th|{{A:TH}})\s*purposes?)?[^.]{0,80}?\bis\s+(\d+)\s*hexes?/i.exec(
      text,
    )
  return match?.[1] ? Number.parseInt(match[1], 10) : null
}

function movingTargetRuleInactive(
  text: string,
  context: ToHitExceptionContext,
): boolean {
  if (!/\bmoving[/\s-]*motion\s+target\b/i.test(text)) return false
  const conditions = context.conditions ?? {}
  return (
    conditions.targetMoving !== true &&
    conditions.firingStatus !== 'motion-fire'
  )
}

function modeledExceptionReason(
  text: string,
  context: ToHitExceptionContext,
): string | null {
  if (GYRO_RE.test(text)) {
    const negative = GYRO_NEGATIVE_RE.test(text)
    if (negative && !hasGyrostabilizer(context)) {
      return 'Unit features record no gyrostabilizer, matching this exception.'
    }
    if (!negative && hasGyrostabilizer(context)) {
      return 'features.gyrostabilizer represents this gyrostabilizer capability.'
    }
  }
  if (matchesThColorModeled(text, context)) {
    return 'Canonical TH-colour override/derivation represents this TH-colour rule.'
  }
  if (matchesGunTypeModeled(text, context)) {
    return 'Canonical weapon.gun_type represents this gun-type rule.'
  }
  const featureReason = matchesCanonicalFeatureModeled(text, context)
  if (featureReason !== null) return featureReason
  const ammoReason = matchesStructuredAmmoModeled(text, context)
  if (ammoReason !== null) return ammoReason
  if (
    (context.weaponKind === 'mg' || context.weaponKind === 'latw') &&
    MG_ATR_RE.test(text)
  ) {
    return 'The To Hit engine handles MG/ATR/LATW main armament behaviour.'
  }
  return null
}

/**
 * Inspect structured unit exceptions for an active To Hit calculation.
 * Shared by the runtime To Hit engine and the local validation report builder.
 */
export function classifyExceptionsForToHit(
  exceptions: readonly AslException[] | null | undefined,
  context: ToHitExceptionContext = {},
): ToHitExceptionFinding[] {
  if (!exceptions || exceptions.length === 0) return []
  const findings: ToHitExceptionFinding[] = []
  for (const exception of exceptions) {
    const text = plainExceptionText(exception.text)
    if (text === '') continue
    const subjects =
      exception.subjects && exception.subjects.length > 0
        ? [...exception.subjects]
        : (['general'] as AslExceptionSubject[])
    const relevantSubjects = relevantSubjectsFor(subjects, context)
    if (relevantSubjects.length === 0) {
      findings.push({
        subjects,
        text,
        disposition: 'not-applicable',
        relevantSubjects: [],
        reason: `Subjects (${subjects.join(', ')}) do not affect the To Hit calculation.`,
      })
      continue
    }
    if (
      context.role !== 'target' &&
      relevantSubjects.length > 0 &&
      relevantSubjects.every((subject) => subject === 'range') &&
      context.range !== undefined
    ) {
      const maxRange = maxToHitRangeFromText(text)
      if (maxRange !== null && context.range <= maxRange) {
        findings.push({
          subjects,
          text,
          disposition: 'not-applicable',
          relevantSubjects,
          reason: `Range ${context.range} is within this exception's maximum To Hit range ${maxRange}.`,
        })
        continue
      }
    }
    if (
      context.role !== 'target' &&
      relevantSubjects.length > 0 &&
      movingTargetRuleInactive(text, context)
    ) {
      findings.push({
        subjects,
        text,
        disposition: 'not-applicable',
        relevantSubjects,
        reason: 'This exception applies only to a moving/Motion target.',
      })
      continue
    }
    const modeled =
      context.role === 'target' ? null : modeledExceptionReason(text, context)
    if (modeled !== null) {
      findings.push({
        subjects,
        text,
        disposition: 'modeled',
        relevantSubjects,
        reason: modeled,
      })
    } else {
      findings.push({
        subjects,
        text,
        disposition: 'unmodeled',
        relevantSubjects,
        reason: `Unmodeled ${relevantSubjects.join(', ')} exception applies to this To Hit calculation.`,
      })
    }
  }
  return findings
}

/** Readable warning line for one unmodeled applicable unit exception. */
export function unmodeledExceptionWarning(finding: ToHitExceptionFinding): string {
  const subjectLabel =
    finding.relevantSubjects.length > 0
      ? finding.relevantSubjects.join(', ')
      : finding.subjects.join(', ')
  return `Unmodeled unit exception (${subjectLabel}) may affect this To Hit result: ${finding.text}`
}
