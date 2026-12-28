import {
  classifyExceptionsForToHit,
  type ToHitExceptionFinding,
} from '@/lib/asl/toHitExceptions'
import { deriveUnitThColor } from '@/lib/asl/units'
import type { AslAmmo, AslUnit, AslWeaponKind } from '@/types/asl'

/** Coverage target from the ASL unit schema spec. */
export const TO_HIT_VALIDATION_TARGET_COVERAGE = 0.95

export interface ToHitValidationUnitEntry {
  id: string
  kind: AslUnit['kind']
  name: string
  nation: string
  type: string
  weaponKind: AslWeaponKind
  caliberMm: number | null
  usableGun: true
  findings: ToHitExceptionFinding[]
  unmodeledExceptions: ToHitExceptionFinding[]
  reviewNeeded: boolean
  conditionalFindings: ToHitExceptionFinding[]
  conditionalUnmodeledExceptions: ToHitExceptionFinding[]
  conditionalReviewNeeded: boolean
}

export interface ToHitValidationSummary {
  usableGunUnits: number
  unitsWithNoUnmodeledApplicableException: number
  unitsWithUnmodeledApplicableException: number
  coverage: number
  coveragePercent: number
  targetCoverage: number
  targetCoveragePercent: number
  meetsTarget: boolean
  flaggedUnits: number
  conditionalReviewUnits: number
  exceptionCounts: {
    notApplicable: number
    modeled: number
    unmodeled: number
  }
}

export interface ToHitValidationReport {
  _meta: {
    generated_at: string
    description: string
    target_coverage: number
    methodology: {
      usable_gun_definition: string
      applicability_context: string
      modeled_definition: string
      relevance_subjects: Record<string, string>
      regeneration: string
    }
  }
  summary: ToHitValidationSummary
  flaggedUnits: ToHitValidationUnitEntry[]
  conditionalUnits: ToHitValidationUnitEntry[]
  units: ToHitValidationUnitEntry[]
}

const USABLE_AMMO_ORDER: readonly AslAmmo[] = ['AP', 'APCR', 'APDS', 'HEAT', 'HE', 'SMOKE']

function preferredAmmo(unit: AslUnit): AslAmmo {
  const availability = unit.weaponProfile.ammoAvailability
  for (const ammo of USABLE_AMMO_ORDER) {
    if (availability[ammo]) return ammo
  }
  return 'AP'
}

function weaponKindOf(unit: AslUnit): AslWeaponKind {
  return unit.weaponProfile.isMg
    ? 'mg'
    : unit.weaponProfile.isLatw
      ? 'latw'
      : 'gun'
}

function isMortarUnit(unit: AslUnit): boolean {
  return (
    unit.kind === 'ordnance' &&
    (/\bMTR\b/i.test(unit.type) || /mortar/i.test(unit.name))
  )
}

/**
 * Build the local validation report over usable-Gun units using the same
 * exception applicability/modeled classifier as the runtime To Hit engine.
 *
 * The report evaluates each unit under standard direct-fire assumptions
 * (Vehicle target, normal firing status) while treating movement-gated rules as
 * potentially applicable so units needing review are visible.
 */
export function buildToHitValidationReport(
  units: readonly AslUnit[],
  options: { generatedAt?: string } = {},
): ToHitValidationReport {
  const entries: ToHitValidationUnitEntry[] = []
  const exceptionCounts = { notApplicable: 0, modeled: 0, unmodeled: 0 }

  for (const unit of units) {
    if (!unit.weaponProfile.usable) continue
    const weaponKind = weaponKindOf(unit)
    const effectiveColor = deriveUnitThColor(unit, { targetType: 'vehicle' }).color
    const baseContext = {
      targetType: 'vehicle' as const,
      weaponKind,
      ammo: preferredAmmo(unit),
      range: 7,
      isMortar: isMortarUnit(unit),
      features: unit.features,
      thColorOverride: unit.thColor,
      effectiveThColor: effectiveColor,
      ammoTypes: unit.ammo.map((entry) => entry.type),
      ammoAvailability: unit.weaponProfile.ammoAvailability,
      lowAmmo: unit.breakdown.lowAmmo,
      gyrostabilizer: unit.features.gyrostabilizer === true,
      gunType: unit.weaponProfile.gunType,
    }
    const findings = classifyExceptionsForToHit(unit.exceptions, {
      ...baseContext,
      potentialMovementExceptions: false,
    })
    for (const finding of findings) {
      if (finding.disposition === 'not-applicable') exceptionCounts.notApplicable += 1
      else if (finding.disposition === 'modeled') exceptionCounts.modeled += 1
      else exceptionCounts.unmodeled += 1
    }
    const unmodeledExceptions = findings.filter(
      (finding) => finding.disposition === 'unmodeled',
    )
    const conditionalFindings = classifyExceptionsForToHit(unit.exceptions, {
      ...baseContext,
      potentialMovementExceptions: true,
    })
    const conditionalUnmodeledExceptions = conditionalFindings.filter(
      (finding) => finding.disposition === 'unmodeled',
    )
    entries.push({
      id: unit.id,
      kind: unit.kind,
      name: unit.name,
      nation: unit.nation,
      type: unit.type,
      weaponKind,
      caliberMm: unit.weaponProfile.caliberMm,
      usableGun: true,
      findings,
      unmodeledExceptions,
      reviewNeeded: unmodeledExceptions.length > 0,
      conditionalFindings,
      conditionalUnmodeledExceptions,
      conditionalReviewNeeded:
        unmodeledExceptions.length === 0 &&
        conditionalUnmodeledExceptions.length > 0,
    })
  }

  const flaggedUnits = entries.filter((entry) => entry.reviewNeeded)
  const conditionalUnits = entries.filter((entry) => entry.conditionalReviewNeeded)
  const usableGunUnits = entries.length
  const flaggedCount = flaggedUnits.length
  const cleanUnits = usableGunUnits - flaggedCount
  const coverage = usableGunUnits === 0 ? 1 : cleanUnits / usableGunUnits

  return {
    _meta: {
      generated_at: options.generatedAt ?? new Date().toISOString(),
      description:
        'Local To Hit exception-guard validation report. Lists every usable-Gun unit and flags units with unmodeled applicable structured exceptions. Regenerate with: bun backend/data/asl/scripts/build_to_hit_validation_report.ts',
      target_coverage: TO_HIT_VALIDATION_TARGET_COVERAGE,
      methodology: {
        usable_gun_definition:
          'Normalized vehicle/ordnance records whose weapon.kind is "gun" and caliber_mm is a positive number (same rule as weaponProfile.usable).',
        applicability_context:
          'Standard direct-fire baseline context (Vehicle target, normal firing status, preferred ammo, range 7). Units with exceptions that only trigger under movement/firing-status conditions are reported separately in conditionalUnits.',
        modeled_definition:
          'Exception is already represented by canonical unit fields/engine behavior (TH-colour override/derivation, features.gyrostabilizer, structured features flags, structured ammo data, MG/ATR main-armament handling).',
        relevance_subjects: {
          relevant_to_to_hit:
            'range, movement (conditional), weapon, features, ammo, general',
          not_relevant_to_to_hit:
            'armor, to_kill, rf, size, smoke_dispensers, dates, secondary_weapon, towing, other',
        },
        regeneration:
          'bun backend/data/asl/scripts/build_to_hit_validation_report.ts',
      },
    },
    summary: {
      usableGunUnits,
      unitsWithNoUnmodeledApplicableException: cleanUnits,
      unitsWithUnmodeledApplicableException: flaggedCount,
      coverage,
      coveragePercent: coverage * 100,
      targetCoverage: TO_HIT_VALIDATION_TARGET_COVERAGE,
      targetCoveragePercent: TO_HIT_VALIDATION_TARGET_COVERAGE * 100,
      meetsTarget: coverage > TO_HIT_VALIDATION_TARGET_COVERAGE,
      flaggedUnits: flaggedCount,
      conditionalReviewUnits: conditionalUnits.length,
      exceptionCounts,
    },
    flaggedUnits,
    conditionalUnits,
    units: entries,
  }
}
