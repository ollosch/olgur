<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import TankAttackConditionsControls from '@/components/tank/TankAttackConditionsControls.vue'
import TankUnitPicker from '@/components/tank/TankUnitPicker.vue'
import {
  buildAttackerProfileFromUnit,
  calculateTankToHit,
  caseGPreconditionReason,
} from '@/lib/asl/tankToHit'
import type {
  TankToHitAppliedRow,
  TankToHitAttackerProfile,
  TankToHitInput,
  TankToHitResult,
  TankToHitValidation,
} from '@/lib/asl/tankToHit'
import {
  buildToKillAttackerFromUnit,
  calculateTankKillMatrix,
  lookupTankBasicTk,
  toParsedTankArmor,
} from '@/lib/asl/toKill'
import type {
  TankHitAspect,
  TankKillAnyAspectResult,
  TankKillMatrixCell,
  TankKillMatrixResult,
  TankTargetFacing,
  TankToKillAttacker,
  TkOutcomeThresholds,
  TkResultBand,
  TkThresholdBandColor,
  TkThresholdSummary,
} from '@/lib/asl/toKill'
import { deriveUnitThColor, parseAslUnits } from '@/lib/asl/units'
import {
  ammoUnavailableNote,
  formatToHitRowAmount,
  parseRangeInput,
  parseVehicleTargetSize,
  stepRangeValue,
  vehicleTargetSizeWarning,
} from '@/lib/asl/tankUi'
import { formatSigned } from '@/lib/asl/util'
import { formatProbability } from '@/lib/twoD6'
import { useContentStore } from '@/stores/content'
import { createTankAttackConditions, useTankToolStore } from '@/stores/tankTool'
import type {
  AslAmmo,
  AslBarrel,
  AslTargetType,
  AslThColor,
  AslThColorDerivation,
  AslToHitGunType,
  AslUnit,
  AslVehicle,
  AslWeaponKind,
} from '@/types/asl'

const contentStore = useContentStore()
const store = useTankToolStore()
const calc = computed(() => store.calculator)

const AMMO_OPTIONS: ReadonlyArray<{ id: AslAmmo; label: string }> = [
  { id: 'AP', label: 'AP' },
  { id: 'APCR', label: 'APCR' },
  { id: 'APDS', label: 'APDS' },
  { id: 'HEAT', label: 'HEAT' },
  { id: 'HE', label: 'HE' },
  { id: 'SMOKE', label: 'SMOKE' },
]

const BARREL_OPTIONS: ReadonlyArray<{ id: string; value: AslBarrel; label: string }> = [
  { id: 'none', value: null, label: 'None' },
  { id: 'short', value: 'short', label: 'Short (*)' },
  { id: 'long', value: 'long', label: 'Long (L)' },
  { id: 'extraLong', value: 'extraLong', label: 'Extra long (LL)' },
]

const GUN_TYPE_OPTIONS: ReadonlyArray<{ id: AslToHitGunType; label: string }> = [
  { id: 't', label: 'T' },
  { id: 'st', label: 'ST' },
  { id: 'nt', label: 'NT' },
]

const WEAPON_KIND_OPTIONS: ReadonlyArray<{ id: AslWeaponKind; label: string }> = [
  { id: 'gun', label: 'Gun' },
  { id: 'mg', label: 'MG' },
  { id: 'latw', label: 'LATW' },
]

const TARGET_TYPE_OPTIONS: ReadonlyArray<{ id: AslTargetType; label: string }> = [
  { id: 'vehicle', label: 'Vehicle' },
  { id: 'infantry', label: 'Infantry (Other)' },
  { id: 'area', label: 'Area' },
]

const FACINGS: readonly TankTargetFacing[] = ['front', 'side', 'rear']

type ProbabilityBand = 'unavailable' | 'none' | 'low' | 'medium' | 'high'

const TILE_BAND_CLASSES: Record<ProbabilityBand, string> = {
  high: 'border-emerald-600/50 bg-emerald-500/10',
  medium: 'border-amber-500/60 bg-amber-500/10',
  low: 'border-sky-600/50 bg-sky-500/10',
  none: 'border-border bg-muted/30',
  unavailable: 'border-dashed border-muted-foreground/50 bg-muted/20 text-muted-foreground',
}

const BAND_CLASSES: Record<TkThresholdBandColor, string> = {
  burning: 'border-orange-600/60 bg-orange-500/20 text-foreground',
  eliminated: 'border-red-600/60 bg-red-500/20 text-foreground',
  immobilize: 'border-amber-500/70 bg-amber-400/25 text-foreground',
  shock: 'border-violet-600/60 bg-violet-500/20 text-foreground',
  dud: 'border-slate-500/60 bg-slate-500/15 text-foreground',
  none: 'border-border bg-muted/40 text-muted-foreground',
}

const BAND_LEGEND: ReadonlyArray<{ color: TkThresholdBandColor; label: string }> = [
  { color: 'burning', label: 'Burning Wreck' },
  { color: 'eliminated', label: 'Eliminated' },
  { color: 'immobilize', label: 'Immobilize (hull)' },
  { color: 'shock', label: 'Shock' },
  { color: 'dud', label: 'Dud (12)' },
  { color: 'none', label: 'No effect' },
]

interface MatrixFacingView {
  facing: TankTargetFacing
  hull: TankKillMatrixCell
  turret: TankKillMatrixCell
  anyAspect: TankKillAnyAspectResult
}

interface AspectCellEntry {
  aspect: TankHitAspect
  cell: TankKillMatrixCell
}

interface MatrixSelection {
  facing: TankTargetFacing
  aspect: TankHitAspect | 'any'
}

const units = computed<AslUnit[]>(() =>
  parseAslUnits(contentStore.activeVehicles, contentStore.activeOrdnance),
)
const vehicles = computed<AslVehicle[]>(() =>
  units.value.filter((unit): unit is AslVehicle => unit.kind === 'vehicle'),
)

const attackerUnit = computed<AslUnit | null>(
  () => units.value.find((unit) => unit.id === calc.value.attackerId) ?? null,
)
const targetUnit = computed<AslUnit | null>(
  () => units.value.find((unit) => unit.id === calc.value.targetId) ?? null,
)
const targetVehicle = computed<AslVehicle | null>(() =>
  targetUnit.value && targetUnit.value.kind === 'vehicle' ? targetUnit.value : null,
)

const selectedUnitBase = computed(() =>
  attackerUnit.value ? buildAttackerProfileFromUnit(attackerUnit.value) : null,
)
const isMortarAttacker = computed(
  () => selectedUnitBase.value?.profile.isMortar === true,
)

const attackerOptions = computed<AslUnit[]>(() => {
  if (calc.value.includeToHit) return units.value
  return units.value.filter((unit) => {
    if (!unit.weaponProfile.usable) return false
    return buildAttackerProfileFromUnit(unit).profile.isMortar !== true
  })
})

const targetOptions = computed<AslUnit[]>(() => vehicles.value)

const effectiveTargetType = computed<AslTargetType>(() => {
  if (isMortarAttacker.value) return 'area'
  if (targetVehicle.value) return 'vehicle'
  return calc.value.targetType
})

const effectiveTargetSize = computed<number>(() =>
  targetVehicle.value ? parseVehicleTargetSize(targetVehicle.value) : calc.value.targetSize,
)

const ruleModuleId = computed<string | null>(() => contentStore.coreModule?.id ?? null)

const derivedBase = computed(() =>
  attackerUnit.value
    ? buildAttackerProfileFromUnit(attackerUnit.value, {
        targetType: effectiveTargetType.value,
        captured: calc.value.conditions.captured,
        nonQualified: calc.value.conditions.nonQualified,
      })
    : null,
)

const derivedUnitColor = computed<AslThColor | null>(() =>
  attackerUnit.value
    ? deriveUnitThColor(attackerUnit.value, {
        targetType: effectiveTargetType.value,
        captured: calc.value.conditions.captured,
        nonQualified: calc.value.conditions.nonQualified,
      }).color
    : null,
)

const lastDerivedColor = ref<AslThColor | null>(null)

watch(
  [
    () => attackerUnit.value?.id ?? null,
    () => effectiveTargetType.value,
    () => calc.value.conditions.captured,
    () => calc.value.conditions.nonQualified,
  ],
  ([unitId]) => {
    const derived = derivedUnitColor.value
    if (!unitId || derived === null) {
      lastDerivedColor.value = derived
      return
    }
    const previous = lastDerivedColor.value
    const current = calc.value.profile.thColor
    if (current === null) {
      calc.value.profile.thColor = derived
    } else if (previous !== null && current === previous && current !== derived) {
      calc.value.profile.thColor = derived
    }
    lastDerivedColor.value = derived
  },
  { immediate: true },
)

watch(
  () => [isMortarAttacker.value, calc.value.targetType, calc.value.includeToHit] as const,
  ([mortar, targetType, include]) => {
    if (include && mortar && targetType !== 'area') {
      calc.value.targetType = 'area'
      calc.value.targetId = null
      enforceAreaConditions()
    }
  },
  { immediate: true },
)

const profileOpen = ref(calc.value.attackerId === null)

watch(
  () => calc.value.attackerId,
  (id, previous) => {
    if (id === previous) return
    profileOpen.value = id === null
  },
)

function enforceAreaConditions(): void {
  const conditions = calc.value.conditions
  conditions.firingStatus = 'normal'
  conditions.boundingMpSpent = 'gt3'
  conditions.sameHex = false
  conditions.targetMoving = false
  conditions.defensiveFirstFire = false
  conditions.ffnam = false
  conditions.ffmo = false
  conditions.targetMpSpent = 'other'
  conditions.deliberateImmobilization = false
  conditions.caChanged = false
  conditions.caHexspines = 0
  conditions.tem = 0
}

const effectiveThColor = computed<AslThColor | null>(() => {
  if (effectiveTargetType.value === 'area') return 'red'
  if (attackerUnit.value) {
    return calc.value.profile.thColor ?? derivedBase.value?.profile.thColor ?? null
  }
  return calc.value.profile.thColor ?? null
})

const thColorDerivation = computed<AslThColorDerivation | null>(() => {
  const base = derivedBase.value
  if (!attackerUnit.value || !base) return null
  const baseColor = base.profile.thColor ?? null
  const current = calc.value.profile.thColor
  if (
    effectiveTargetType.value !== 'area' &&
    current !== null &&
    current !== baseColor
  ) {
    return {
      color: current,
      reasons: ['TH colour manually overridden.'],
      verifyNote: null,
    }
  }
  return base.thColorDerivation
})

const effectiveProfile = computed<TankToHitAttackerProfile>(() => {
  const profile = calc.value.profile
  const baseMetadata = derivedBase.value?.profile ?? null
  const metadata: Partial<TankToHitAttackerProfile> = baseMetadata
    ? {
        isMortar: baseMetadata.isMortar,
        isIndirectFire: baseMetadata.isIndirectFire,
        usesIfe: baseMetadata.usesIfe,
        isIfe: baseMetadata.isIfe,
        hasIfe: baseMetadata.hasIfe,
        hasNoAp: baseMetadata.hasNoAp,
        hasNoHe: baseMetadata.hasNoHe,
        requiresButtonedUp: baseMetadata.requiresButtonedUp,
        ammoAvailability: baseMetadata.ammoAvailability,
        exceptions: baseMetadata.exceptions,
        thColorOverride: baseMetadata.thColorOverride,
        unitFeatures: baseMetadata.unitFeatures,
        unitGunType: baseMetadata.unitGunType,
        ammoTypes: baseMetadata.ammoTypes,
        lowAmmo: baseMetadata.lowAmmo,
      }
    : {}
  return {
    attackerId: attackerUnit.value?.id ?? null,
    caliberMm: profile.caliberMm,
    barrel: profile.barrel,
    gunType: profile.gunType,
    stabilized: profile.stabilized,
    weaponKind: profile.weaponKind,
    ammo: calc.value.ammo,
    thColor: effectiveThColor.value,
    ...metadata,
  }
})

const profileSummary = computed<string>(() => {
  const profile = calc.value.profile
  const suffix =
    profile.barrel === 'short'
      ? '*'
      : profile.barrel === 'long'
        ? 'L'
        : profile.barrel === 'extraLong'
          ? 'LL'
          : ''
  const caliber =
    Number.isFinite(profile.caliberMm) && profile.caliberMm > 0
      ? `${profile.caliberMm}${suffix}`
      : 'No caliber'
  const kind =
    profile.weaponKind === 'gun'
      ? 'Gun'
      : profile.weaponKind === 'mg'
        ? 'MG'
        : 'LATW'
  const parts = [caliber, `${profile.gunType.toUpperCase()}/${kind}`]
  if (profile.stabilized) parts.push('Stabilized')
  const color = effectiveThColor.value
  parts.push(color ? `${color.charAt(0).toUpperCase()}${color.slice(1)} TH` : 'No TH colour')
  return parts.join(' · ')
})

const profileOverrideFields = computed<string[]>(() => {
  const base = derivedBase.value?.profile
  if (!attackerUnit.value || !base) return []
  const profile = calc.value.profile
  const fields: string[] = []
  if (profile.caliberMm !== base.caliberMm) fields.push('Caliber')
  if (profile.barrel !== base.barrel) fields.push('Barrel')
  if (profile.gunType !== base.gunType) fields.push('Gun type')
  if (profile.stabilized !== base.stabilized) fields.push('Stabilized')
  if (profile.weaponKind !== base.weaponKind) fields.push('Weapon kind')
  if (calc.value.ammo !== base.ammo) fields.push('Ammo')
  const baseColor = base.thColor ?? null
  if ((effectiveThColor.value ?? null) !== baseColor) fields.push('TH colour')
  return fields
})

const unitUnusableReason = computed<string | null>(() => {
  const unit = attackerUnit.value
  if (!unit || unit.weaponProfile.usable) return null
  return unit.weaponProfile.unusableReason
})

const ammoAvailability = computed(
  () => derivedBase.value?.profile.ammoAvailability ?? null,
)
const hasUnavailableAmmo = computed(() => {
  const availability = ammoAvailability.value
  if (!availability) return false
  return AMMO_OPTIONS.some((option) => !availability[option.id])
})

function isAmmoDisabled(ammo: AslAmmo): boolean {
  const availability = ammoAvailability.value
  if (!availability || calc.value.ammoOverride) return false
  if (availability[ammo]) return false
  return calc.value.ammo !== ammo
}

function ammoAriaLabel(option: { id: AslAmmo; label: string }): string {
  if (!isAmmoDisabled(option.id)) return option.label
  return `${option.label} — ${ammoUnavailableNote(option.id)}`
}

const colourReasons = computed<string[]>(() => {
  if (effectiveTargetType.value === 'area') {
    return ['Area Target Type always uses the red Basic TH# (C.3.3).']
  }
  if (!attackerUnit.value) {
    return calc.value.profile.thColor === null
      ? []
      : ['TH colour selected manually.']
  }
  return thColorDerivation.value?.reasons ?? []
})

const colourVerifyNote = computed<string | null>(() => {
  if (effectiveTargetType.value === 'area') return null
  if (!attackerUnit.value) return null
  return thColorDerivation.value?.verifyNote ?? null
})

const requiresManualColour = computed(
  () =>
    !attackerUnit.value &&
    effectiveTargetType.value !== 'area' &&
    calc.value.profile.thColor === null,
)

const displayedThColor = computed<AslThColor | null>(() => {
  if (effectiveTargetType.value === 'area') return 'red'
  return effectiveThColor.value
})

const targetSizeNonstandard = computed(
  () => effectiveTargetSize.value < -2 || effectiveTargetSize.value > 2,
)

const targetSizeParseWarning = computed<string | null>(() =>
  vehicleTargetSizeWarning(targetVehicle.value),
)

const areaRangeZeroWarning = computed<string | null>(() =>
  effectiveTargetType.value === 'area' && calc.value.range === 0
    ? "Area Target Type cannot be used within the firer's own hex; choose a range of at least 1 hex."
    : null,
)

const hullDownReason = computed<string | null>(() => {
  if (!calc.value.includeToHit) return null
  if (calc.value.conditions.tem !== 0) return 'Not with TEM (choose one)'
  if (calc.value.conditions.deliberateImmobilization) {
    return 'Not with Deliberate Immobilization'
  }
  return null
})

const caseGState = computed<{
  validation: TankToHitValidation | undefined
  unavailableReason: string | null
}>(() => {
  const targetType = effectiveTargetType.value
  const profile = effectiveProfile.value
  const preconditionReason = caseGPreconditionReason({
    targetType,
    profile,
    conditions: calc.value.conditions,
    range: calc.value.range,
  })
  if (preconditionReason !== null) {
    return { validation: undefined, unavailableReason: preconditionReason }
  }
  if (!targetVehicle.value) {
    return {
      validation: undefined,
      unavailableReason: 'Select a target vehicle to validate Deliberate Immobilization.',
    }
  }

  const armor = toParsedTankArmor(targetVehicle.value.armor)
  if (!armor.supported) {
    return {
      validation: undefined,
      unavailableReason:
        armor.issues[0]?.message ?? 'Target armor data cannot be interpreted.',
    }
  }
  const hullValues = [armor.frontHull, armor.sideHull, armor.rearHull].filter(
    (value): value is number => typeof value === 'number' && Number.isFinite(value),
  )
  if (hullValues.length === 0) {
    return {
      validation: undefined,
      unavailableReason: 'Target has no armored hull value.',
    }
  }
  const targetLowestHullAf = Math.min(...hullValues)

  if (!Number.isInteger(profile.caliberMm) || profile.caliberMm <= 0) {
    return {
      validation: undefined,
      unavailableReason: 'Caliber must be a positive whole number of millimetres.',
    }
  }
  const attacker = buildGValidationAttacker(profile)
  const lookup = lookupTankBasicTk(attacker)
  if (!lookup.available || !lookup.lookup) {
    return {
      validation: undefined,
      unavailableReason:
        lookup.issue?.message ?? 'No Basic TK# available for this weapon and ammo.',
    }
  }
  const basicTk = lookup.lookup.basicTk
  const validation: TankToHitValidation = { basicTk, targetLowestHullAf }
  if (basicTk <= targetLowestHullAf) {
    return {
      validation,
      unavailableReason: `Basic TK# (${basicTk}) must exceed the target's lowest hull AF (${targetLowestHullAf}).`,
    }
  }
  return { validation, unavailableReason: null }
})

function buildGValidationAttacker(
  profile: TankToHitAttackerProfile,
): TankToKillAttacker {
  const unit = attackerUnit.value
  const base = unit ? buildToKillAttackerFromUnit(unit, { ammo: profile.ammo }) : null
  return {
    unitId: unit?.id ?? null,
    caliberMm: profile.caliberMm,
    barrel: profile.barrel,
    weaponKind: profile.weaponKind,
    ammo: profile.ammo,
    rawWeapon: base?.rawWeapon,
    nation: base?.nation ?? '',
    name: base?.name ?? '',
    apTk: base?.apTk ?? null,
    ammoAvailability: base?.ammoAvailability ?? null,
    usable: true,
    unusableReason: null,
  }
}

const toHitInput = computed<TankToHitInput>(() => ({
  profile: effectiveProfile.value,
  targetType: effectiveTargetType.value,
  targetSize: effectiveTargetSize.value,
  range: calc.value.range,
  conditions: calc.value.conditions,
  validation: caseGState.value.validation,
  thColorDerivation: thColorDerivation.value,
  targetExceptions: targetVehicle.value?.exceptions ?? [],
}))

const toHitResult = computed<TankToHitResult>(() => calculateTankToHit(toHitInput.value))

const nodeConditions = computed(() => {
  const conditions = createTankAttackConditions()
  conditions.hullDown = calc.value.conditions.hullDown
  return conditions
})

const pureToHitInput = computed<TankToHitInput | null>(() => {
  const unit = attackerUnit.value
  const target = targetVehicle.value
  if (!unit || !target) return null
  const derived = buildAttackerProfileFromUnit(unit, {
    targetType: 'vehicle',
    captured: false,
    nonQualified: false,
    ammo: calc.value.ammo,
  })
  return {
    profile: derived.profile,
    targetType: 'vehicle',
    targetSize: parseVehicleTargetSize(target),
    range: calc.value.range,
    conditions: nodeConditions.value,
    thColorDerivation: derived.thColorDerivation,
    targetExceptions: target.exceptions,
  }
})

const pureMatrixResult = computed<TankKillMatrixResult | null>(() => {
  if (calc.value.includeToHit) return null
  const attacker = attackerUnit.value
  const target = targetUnit.value
  if (!attacker || !target) return null
  return calculateTankKillMatrix({
    toHitInput: pureToHitInput.value,
    attacker: buildToKillAttackerFromUnit(attacker, { ammo: calc.value.ammo }),
    attackerUnit: attacker,
    targetUnit: target,
    ammo: calc.value.ammo,
    range: calc.value.range,
    conditions: nodeConditions.value,
    hullDown: calc.value.conditions.hullDown,
  })
})

const includeMatrixResult = computed<TankKillMatrixResult | null>(() => {
  if (!calc.value.includeToHit) return null
  if (!targetUnit.value) return null
  return calculateTankKillMatrix({
    toHitInput: toHitInput.value,
    toHitResult: toHitResult.value,
    attacker: attackerUnit.value
      ? buildToKillAttackerFromUnit(attackerUnit.value, { ammo: calc.value.ammo })
      : null,
    attackerUnit: attackerUnit.value,
    targetUnit: targetUnit.value,
    ammo: calc.value.ammo,
    range: calc.value.range,
    conditions: calc.value.conditions,
    hullDown: calc.value.conditions.hullDown,
  })
})

const matrixResult = computed<TankKillMatrixResult | null>(() =>
  calc.value.includeToHit ? includeMatrixResult.value : pureMatrixResult.value,
)

const displayWarnings = computed<string[]>(() => {
  const seen = new Set<string>()
  const result: string[] = []
  const add = (list: readonly string[]): void => {
    for (const warning of list) {
      if (seen.has(warning)) continue
      seen.add(warning)
      result.push(warning)
    }
  }
  if (calc.value.includeToHit) add(toHitResult.value.warnings)
  if (matrixResult.value) add(matrixResult.value.warnings)
  return result
})

const toHitHitProbabilityLabel = computed<string>(() => {
  if (!calc.value.includeToHit) return ''
  const matrixProbability = matrixResult.value?.hitProbability
  if (matrixProbability !== null && matrixProbability !== undefined) {
    return formatProbability(matrixProbability)
  }
  if (toHitResult.value.available && toHitResult.value.probability !== null) {
    return formatProbability(toHitResult.value.probability)
  }
  return '—'
})

const caseGReasonForControls = computed<string | null>(() => {
  if (caseGState.value.unavailableReason) return caseGState.value.unavailableReason
  return (
    toHitResult.value?.disabledCases.find((disabled) => disabled.key === 'case-g')
      ?.reason ?? null
  )
})

const engineDisabledCases = computed(() => toHitResult.value?.disabledCases ?? [])

const breakdownOpen = ref(false)

const facingViews = computed<MatrixFacingView[]>(() => {
  const result = matrixResult.value
  if (!result || !result.available) return []
  const views: MatrixFacingView[] = []
  for (const facing of FACINGS) {
    const facingResult = result.facings.find((candidate) => candidate.facing === facing)
    const hull = result.cells.find(
      (candidate) => candidate.facing === facing && candidate.aspect === 'hull',
    )
    const turret = result.cells.find(
      (candidate) => candidate.facing === facing && candidate.aspect === 'turret',
    )
    if (!facingResult || !hull || !turret) continue
    views.push({ facing, hull, turret, anyAspect: facingResult.anyAspect })
  }
  return views
})

const selection = ref<MatrixSelection | null>(null)

function selectCell(facing: TankTargetFacing, aspect: TankHitAspect | 'any'): void {
  selection.value = { facing, aspect }
}

function isSelected(facing: TankTargetFacing, aspect: TankHitAspect | 'any'): boolean {
  return selection.value?.facing === facing && selection.value?.aspect === aspect
}

const selectedCell = computed<TankKillMatrixCell | null>(() => {
  const current = selection.value
  const result = matrixResult.value
  if (!current || !result || !result.available || current.aspect === 'any') return null
  return (
    result.cells.find(
      (cell) => cell.facing === current.facing && cell.aspect === current.aspect,
    ) ?? null
  )
})

const selectedFacing = computed(() => {
  const current = selection.value
  const result = matrixResult.value
  if (!current || !result || !result.available) return null
  return result.facings.find((facing) => facing.facing === current.facing) ?? null
})

const selectedAny = computed<TankKillAnyAspectResult | null>(() =>
  selection.value?.aspect === 'any' ? (selectedFacing.value?.anyAspect ?? null) : null,
)

const selectedToHit = computed(() => selectedCell.value?.breakdown.toHit ?? null)
const selectedAnyToHit = computed(
  () =>
    selectedFacing.value?.hull.breakdown.toHit ??
    selectedFacing.value?.turret.breakdown.toHit ??
    null,
)

const selectedWarnings = computed<string[]>(() => {
  if (selectedCell.value) return selectedCell.value.warnings
  if (selectedAny.value) return selectedAny.value.warnings
  return []
})

interface ThresholdRowView {
  key: string
  label: string
  color: TkThresholdBandColor
  summary: TkThresholdSummary
}

const thresholdRows = computed<ThresholdRowView[]>(() => {
  const thresholds: TkOutcomeThresholds | null = selectedCell.value?.thresholds ?? null
  if (!thresholds) return []
  const entries: Array<[string, TkThresholdSummary]> = [
    ['dud', thresholds.dud],
    ['eliminated', thresholds.eliminated],
    ['burning-wreck', thresholds.burningWreck],
    ['eliminated-not-burning', thresholds.eliminatedNotBurning],
    ['immobilize', thresholds.immobilize],
    ['automatic-shock', thresholds.automaticShock],
    ['possible-shock', thresholds.possibleShock],
    ['no-effect', thresholds.noEffect],
  ]
  return entries.map(([key, summary]) => ({
    key,
    label: summary.label,
    color: summary.color,
    summary,
  }))
})

function aspectCells(view: MatrixFacingView): AspectCellEntry[] {
  return [
    { aspect: 'hull', cell: view.hull },
    { aspect: 'turret', cell: view.turret },
  ]
}

function probabilityBand(probability: number | null): ProbabilityBand {
  if (probability === null) return 'unavailable'
  if (probability <= 0) return 'none'
  if (probability < 0.3) return 'low'
  if (probability < 0.6) return 'medium'
  return 'high'
}

function facingLabel(facing: TankTargetFacing): string {
  return facing.charAt(0).toUpperCase() + facing.slice(1)
}

function attackerName(): string {
  if (attackerUnit.value) return attackerUnit.value.name
  if (calc.value.includeToHit) return 'Manual profile'
  return calc.value.attackerId ?? 'Attacker'
}

function targetName(): string {
  if (targetUnit.value) return targetUnit.value.name
  if (calc.value.includeToHit) return 'Manual target'
  return calc.value.targetId ?? 'Target'
}

function cellHeadlineProbability(cell: TankKillMatrixCell): number | null {
  return calc.value.includeToHit
    ? cell.perShotKillProbability
    : cell.conditionalKillProbability
}

function anyHeadlineProbability(any: TankKillAnyAspectResult): number | null {
  return calc.value.includeToHit
    ? any.perShotKillProbability
    : any.conditionalKillProbability
}

function tileAriaLabel(
  facing: TankTargetFacing,
  aspect: TankHitAspect,
  cell: TankKillMatrixCell,
): string {
  const base = `${facingLabel(facing)} ${aspect}: ${attackerName()} vs ${targetName()}`
  if (!cell.available) {
    return `${base}, unavailable: ${cell.unavailableReason ?? 'no result'}`
  }
  const headline = cellHeadlineProbability(cell)
  const headlineText =
    headline !== null
      ? `${formatProbability(headline)} ${calc.value.includeToHit ? 'per shot' : 'given hit'}`
      : 'headline unavailable'
  const conditional =
    cell.conditionalKillProbability !== null
      ? formatProbability(cell.conditionalKillProbability)
      : 'unavailable'
  const finalTk =
    cell.finalTk !== null ? `Final TK# ${cell.finalTk}` : 'no Final TK#'
  return `${base}, ${headlineText}, ${conditional} given hit, ${finalTk}`
}

function anyAriaLabel(facing: TankTargetFacing, any: TankKillAnyAspectResult): string {
  const base = `${facingLabel(facing)} any aspect: ${attackerName()} vs ${targetName()}`
  if (!any.available) {
    return `${base}, unavailable: ${any.unavailableReason ?? 'no result'}`
  }
  const conditional =
    any.conditionalKillProbability !== null
      ? formatProbability(any.conditionalKillProbability)
      : 'unavailable'
  if (calc.value.includeToHit) {
    const perShot =
      any.perShotKillProbability !== null
        ? formatProbability(any.perShotKillProbability)
        : 'unavailable'
    return `${base}, ${perShot} per shot, ${conditional} given hit`
  }
  return `${base}, ${conditional} given hit, standard conditions`
}

function formatDrValues(values: readonly number[]): string {
  const sorted = [...new Set(values)].sort((a, b) => a - b)
  if (sorted.length === 0) return '—'
  const parts: string[] = []
  let start = sorted[0] ?? 0
  let previous = start
  for (let index = 1; index < sorted.length; index += 1) {
    const current = sorted[index] ?? previous
    if (current === previous + 1) {
      previous = current
      continue
    }
    parts.push(start === previous ? String(start) : `${start}–${previous}`)
    start = current
    previous = current
  }
  parts.push(start === previous ? String(start) : `${start}–${previous}`)
  return parts.join(', ')
}

function bandShortLabel(band: TkResultBand): string {
  const shortLabels: Record<TkResultBand['id'], string> = {
    'burning-wreck': 'Burning',
    eliminated: 'Elim',
    immobilize: 'Immob',
    'automatic-shock': 'Shock',
    'possible-shock': 'Poss shock',
    dud: 'Dud',
    'no-effect': 'No effect',
  }
  return `${shortLabels[band.id]} ${formatDrValues(band.drValues)}`
}

function thresholdRangeText(summary: TkThresholdSummary): string {
  if (summary.drValues.length === 0) return 'No DR values'
  return `DR ${formatDrValues(summary.drValues)}`
}

function formatProbabilityOrDash(probability: number | null): string {
  return probability === null ? '—' : formatProbability(probability)
}

function toHitRowValue(row: TankToHitAppliedRow): string {
  return formatToHitRowAmount(row)
}

function rowValue(row: TankToHitAppliedRow): string {
  return formatToHitRowAmount(row)
}

function ruleLinkContent(row: TankToHitAppliedRow): string {
  if (row.ruleLinkTokens.length > 0) return row.ruleLinkTokens.join(' ')
  return row.ruleRefs.map((ref) => `{{L:${ref}}}`).join(' ')
}

function hasRuleLinks(row: TankToHitAppliedRow): boolean {
  return row.ruleLinkTokens.length > 0 || row.ruleRefs.length > 0
}

function onAttackerChange(id: string | null): void {
  if (id === null) {
    clearAttackerSelection()
    return
  }
  const unit = units.value.find((candidate) => candidate.id === id)
  if (unit) selectAttackerUnit(unit)
}

function selectAttackerUnit(unit: AslUnit): void {
  const first = buildAttackerProfileFromUnit(unit, {
    targetType: effectiveTargetType.value,
    captured: calc.value.conditions.captured,
    nonQualified: calc.value.conditions.nonQualified,
  })
  let built = first
  if (first.profile.isMortar) {
    built = buildAttackerProfileFromUnit(unit, {
      targetType: 'area',
      captured: calc.value.conditions.captured,
      nonQualified: calc.value.conditions.nonQualified,
    })
    calc.value.targetType = 'area'
    calc.value.targetId = null
    enforceAreaConditions()
  }
  calc.value.attackerId = unit.id
  calc.value.ammo = built.profile.ammo
  calc.value.profile = {
    caliberMm: built.profile.caliberMm,
    barrel: built.profile.barrel,
    gunType: built.profile.gunType,
    stabilized: built.profile.stabilized,
    weaponKind: built.profile.weaponKind,
    thColor: built.profile.thColor ?? null,
  }
  calc.value.ammoOverride = false
  lastDerivedColor.value = built.profile.thColor ?? null
}

function clearAttackerSelection(): void {
  calc.value.attackerId = null
  calc.value.profile.thColor = null
  calc.value.ammoOverride = false
  lastDerivedColor.value = null
}

function resetProfileToUnit(): void {
  const unit = attackerUnit.value
  if (!unit) return
  const built = buildAttackerProfileFromUnit(unit, {
    targetType: effectiveTargetType.value,
    captured: calc.value.conditions.captured,
    nonQualified: calc.value.conditions.nonQualified,
  })
  calc.value.profile = {
    caliberMm: built.profile.caliberMm,
    barrel: built.profile.barrel,
    gunType: built.profile.gunType,
    stabilized: built.profile.stabilized,
    weaponKind: built.profile.weaponKind,
    thColor: built.profile.thColor ?? null,
  }
  calc.value.ammo = built.profile.ammo
  calc.value.ammoOverride = false
  lastDerivedColor.value = derivedUnitColor.value
}

function onCaliberInput(event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  const parsed = Number(raw)
  calc.value.profile.caliberMm =
    raw.trim() === '' || !Number.isFinite(parsed) ? 0 : parsed
}

function stepCaliber(delta: number): void {
  const current = Number.isFinite(calc.value.profile.caliberMm)
    ? calc.value.profile.caliberMm
    : 0
  calc.value.profile.caliberMm = Math.max(0, current + delta)
}

function setBarrel(barrel: AslBarrel): void {
  calc.value.profile.barrel = barrel
}

function setGunType(gunType: AslToHitGunType): void {
  calc.value.profile.gunType = gunType
}

function toggleStabilized(): void {
  calc.value.profile.stabilized = !calc.value.profile.stabilized
}

function setWeaponKind(weaponKind: AslWeaponKind): void {
  calc.value.profile.weaponKind = weaponKind
}

function setAmmo(ammo: AslAmmo): void {
  if (isAmmoDisabled(ammo)) return
  calc.value.ammo = ammo
}

function toggleAmmoOverride(): void {
  calc.value.ammoOverride = !calc.value.ammoOverride
}

function onTargetChange(id: string | null): void {
  if (id === null) {
    calc.value.targetId = null
    return
  }
  const unit = units.value.find((candidate) => candidate.id === id)
  if (!unit) return
  calc.value.targetId = unit.id
  if (unit.kind === 'vehicle') {
    calc.value.targetType = 'vehicle'
    calc.value.targetSize = parseVehicleTargetSize(unit)
  }
}

function setTargetType(type: AslTargetType): void {
  if (isMortarAttacker.value) return
  calc.value.targetType = type
  if (type !== 'vehicle') calc.value.targetId = null
  if (type === 'area') enforceAreaConditions()
}

function onTargetSizeInput(event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  const parsed = Number(raw)
  calc.value.targetSize =
    raw.trim() === '' || !Number.isFinite(parsed) ? 0 : parsed
}

function stepTargetSize(delta: number): void {
  const current = Number.isFinite(calc.value.targetSize)
    ? Math.trunc(calc.value.targetSize)
    : 0
  calc.value.targetSize = current + delta
}

function onRangeInput(event: Event): void {
  calc.value.range = parseRangeInput((event.target as HTMLInputElement).value)
}

function stepRange(delta: number): void {
  calc.value.range = stepRangeValue(calc.value.range, delta)
}

function setThColor(color: AslThColor): void {
  if (effectiveTargetType.value === 'area' && color === 'black') return
  calc.value.profile.thColor = color
}

function toggleHullDown(): void {
  if (hullDownReason.value !== null && !calc.value.conditions.hullDown) return
  calc.value.conditions.hullDown = !calc.value.conditions.hullDown
}

function toggleIncludeToHit(): void {
  calc.value.includeToHit = !calc.value.includeToHit
}
</script>

<template>
  <div
    data-test="tank-calculator"
    class="@container/tank-calculator flex min-h-0 flex-1 flex-col overflow-hidden"
  >
    <h2 class="sr-only">Calculator</h2>

    <div
      data-test="tank-calculator-layout"
      class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 @min-[720px]/tank-calculator:flex-row @min-[720px]/tank-calculator:items-start"
    >
      <div
        data-test="tank-calculator-output"
        class="order-1 flex min-w-0 flex-col gap-3 @min-[720px]/tank-calculator:order-2 @min-[720px]/tank-calculator:w-80 @min-[720px]/tank-calculator:shrink-0"
      >
        <div
          v-if="calc.includeToHit || matrixResult?.available"
          data-test="tank-calculator-summary"
          class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-background px-2 py-1.5 text-xs"
        >
          <p class="font-semibold text-foreground">
            {{ attackerName() }} vs {{ targetName() }}
          </p>
          <p class="text-muted-foreground">
            {{ calc.range }} hexes · {{ calc.ammo }} ·
            <template v-if="calc.includeToHit">Hit {{ toHitHitProbabilityLabel }}</template>
            <template v-else>Given hit</template>
          </p>
        </div>

        <ul
          v-if="displayWarnings.length > 0"
          data-test="tank-calculator-warnings"
          class="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] leading-snug text-foreground"
        >
          <li
            v-for="warning in displayWarnings"
            :key="warning"
            data-test="tank-calculator-warning"
          >
            {{ warning }}
          </li>
        </ul>

        <template v-if="calc.includeToHit">
          <div
            v-if="requiresManualColour || toHitResult.status === 'requires-color'"
            data-test="tank-to-hit-requires-color"
            class="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground"
          >
            <h3 class="mb-1 text-sm font-semibold">Choose a TH colour</h3>
            <p>Select Black or Red in the Weapon profile to complete the result.</p>
          </div>

          <div
            v-else-if="!toHitResult.available"
            data-test="tank-to-hit-result-unavailable"
            :data-exception-refusal="
              toHitResult.unmodeledExceptions.length > 0 ? 'true' : undefined
            "
            class="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-foreground"
          >
            <h3 class="mb-1 text-sm font-semibold">Result unavailable</h3>
            <p v-if="toHitResult.unmodeledExceptions.length > 0">
              This unit has an unmodeled exception that may change this shot. The result is
              withheld rather than guessed; review the exception warning below.
            </p>
            <p v-else>
              The current inputs do not produce a complete To Hit result. Review the
              warnings below; your inputs are unchanged.
            </p>
            <p
              v-if="toHitResult.unmodeledExceptions.length > 0 && toHitResult.warnings.length > 0"
              data-test="tank-to-hit-unavailable-reason"
              class="mt-1 font-medium"
            >
              {{ toHitResult.warnings[0] }}
            </p>
          </div>

          <div
            v-else
            data-test="tank-to-hit-result"
            class="rounded-md border border-border bg-background p-3"
          >
            <div class="mb-2 flex items-center justify-between gap-2">
              <h3 class="text-sm font-semibold text-foreground">Final To Hit</h3>
              <span
                v-if="toHitResult.rangeBand"
                class="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
              >
                Range {{ toHitResult.rangeBand.label }}
              </span>
            </div>

            <div class="mb-3 rounded border border-primary/30 bg-primary/10 px-3 py-2 text-center">
              <p
                data-test="result-final-th"
                class="text-lg font-bold tabular-nums text-foreground"
              >
                Roll 2d6 ≤ {{ toHitResult.finalTh }}
              </p>
              <p class="text-[11px] text-muted-foreground">
                Hit probability
                <span
                  data-test="result-probability"
                  class="font-semibold text-foreground"
                >{{ formatProbability(toHitResult.probability ?? 0) }}</span>
              </p>
            </div>

            <dl class="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">Basic TH#</dt>
                <dd data-test="result-basic-th" class="font-semibold tabular-nums text-foreground">
                  {{ toHitResult.basicTh }}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">TH colour</dt>
                <dd
                  data-test="result-th-color"
                  class="font-semibold capitalize text-foreground"
                >
                  {{ toHitResult.thColor }}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">Gun/ammo mod.</dt>
                <dd data-test="result-c4-total" class="font-semibold tabular-nums text-foreground">
                  {{ formatSigned(toHitResult.c4Total ?? 0) }}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">Modified TH#</dt>
                <dd
                  data-test="result-modified-th"
                  class="font-semibold tabular-nums text-foreground"
                >
                  {{ toHitResult.modifiedTh }}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">Total DRM</dt>
                <dd data-test="result-drm-total" class="font-semibold tabular-nums text-foreground">
                  {{ formatSigned(toHitResult.drmTotal ?? 0) }}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">Final TH#</dt>
                <dd class="font-semibold tabular-nums text-foreground">
                  {{ toHitResult.finalTh }}
                </dd>
              </div>
            </dl>

            <p
              v-if="toHitResult.motionFireSpecialDice"
              data-test="result-special-dice-note"
              class="mt-2 text-[10px] leading-snug text-muted-foreground"
            >
              Motion Fire uses the double-lower-dr roll; hit probability uses that special
              distribution.
            </p>

            <ul
              v-if="toHitResult.notes.length > 0"
              data-test="tank-to-hit-result-notes"
              class="mt-2 space-y-1 border-t border-border/70 pt-2 text-[11px] leading-snug text-muted-foreground"
            >
              <li v-for="note in toHitResult.notes" :key="note">{{ note }}</li>
            </ul>

            <section class="mt-2 border-t border-border/70 pt-2">
              <button
                type="button"
                data-test="tank-to-hit-breakdown-toggle"
                :aria-expanded="breakdownOpen ? 'true' : 'false'"
                aria-controls="tank-to-hit-breakdown-panel"
                class="flex min-h-8 w-full items-center justify-between gap-2 rounded-md text-left text-xs font-semibold text-foreground hover:bg-muted/50"
                @click="breakdownOpen = !breakdownOpen"
              >
                <span>Calculation breakdown</span>
                <span class="text-muted-foreground">{{ breakdownOpen ? 'Hide' : 'Show' }}</span>
              </button>

              <div
                v-if="breakdownOpen"
                id="tank-to-hit-breakdown-panel"
                data-test="tank-to-hit-breakdown"
                class="mt-1"
              >
                <ul class="space-y-2">
                  <li
                    v-for="row in toHitResult.appliedRows"
                    :key="row.id"
                    data-test="breakdown-row"
                    :data-row-id="row.id"
                    :data-source="row.source"
                    :data-case-id="row.caseId ?? undefined"
                    :data-origin="row.origin"
                    class="rounded border border-border/60 bg-background p-2 text-[11px]"
                  >
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                        {{ row.source }}
                      </span>
                      <span
                        v-if="row.caseId"
                        class="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground"
                      >
                        Case {{ row.caseId }}
                      </span>
                      <span class="min-w-0 flex-1 break-words text-foreground">
                        {{ row.label }}
                      </span>
                      <span class="font-semibold tabular-nums text-foreground">
                        {{ rowValue(row) }}
                      </span>
                    </div>
                    <div class="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                      <span>{{ row.origin === 'auto' ? 'Auto' : 'Manual' }}</span>
                      <RuleContent
                        v-if="hasRuleLinks(row)"
                        :content="ruleLinkContent(row)"
                        :module-id="ruleModuleId"
                        as="span"
                        data-test="breakdown-rule-link"
                      />
                    </div>
                    <p v-if="row.detail" class="mt-1 text-[10px] leading-snug text-muted-foreground">
                      {{ row.detail }}
                    </p>
                  </li>
                </ul>

                <p
                  data-test="tank-to-hit-unmodeled-note"
                  class="mt-3 border-t border-border/70 pt-2 text-[10px] leading-snug text-muted-foreground"
                >
                  Not modelled: Critical Hits, Improbable Hits, Multiple Hits, same-hex Target
                  Facing via coloured TH dr, full hit-location/CH probability, special C4
                  28LL/40LL always-APCR To Hit, captured/non-qualified effects beyond Case
                  H/red TH#, Case K pillbox/cave exceptions, LATW own To Hit
                  Tables/backblast, RoF/malfunction/ammo depletion, and unit-specific
                  exceptions (withheld via the exception guard).
                </p>
              </div>
            </section>
          </div>
        </template>

        <section
          v-if="calc.includeToHit && !targetUnit"
          data-test="tank-calculator-target-required"
          class="rounded-md border border-dashed border-border bg-muted/20 p-3 text-xs text-muted-foreground"
        >
          Choose a target vehicle for To Kill
        </section>

        <section
          v-else-if="!calc.includeToHit && (!attackerUnit || !targetUnit)"
          data-test="tank-calculator-empty"
          class="rounded-md border border-border/70 bg-muted/20 p-3 text-xs text-muted-foreground"
        >
          <h3 class="mb-1 text-sm font-semibold text-foreground">
            Choose an attacker and target
          </h3>
          <p v-if="!attackerUnit">
            Select an attacker vehicle or direct-fire ordnance with a usable gun.
          </p>
          <p v-if="!targetUnit">Select a target vehicle.</p>
          <p v-if="attackerOptions.length === 0" class="mt-1">
            No useable gun attack is available in the active content.
          </p>
        </section>

        <section
          v-else-if="!matrixResult || !matrixResult.available"
          data-test="tank-calculator-unavailable"
          :data-exception-refusal="
            (matrixResult?.toHit?.unmodeledExceptions.length ?? 0) > 0 ? 'true' : undefined
          "
          class="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-foreground"
        >
          <h3 class="mb-1 text-sm font-semibold">To Kill unavailable</h3>
          <p
            v-if="(matrixResult?.toHit?.unmodeledExceptions.length ?? 0) > 0"
            data-test="kill-matrix-exception-note"
            class="mb-1"
          >
            A unit exception may change this attack. The result is withheld rather than guessed.
          </p>
          <p data-test="kill-matrix-reason">
            {{ matrixResult?.reason ?? 'The current selections cannot produce a kill result.' }}
          </p>
          <ul
            v-if="matrixResult && matrixResult.issues.length > 0"
            data-test="kill-matrix-issues"
            class="mt-2 list-disc space-y-1 pl-4 text-[11px]"
          >
            <li v-for="issue in matrixResult.issues" :key="`${issue.code}:${issue.message}`">
              {{ issue.message }}
            </li>
          </ul>
          <ul
            v-if="matrixResult && matrixResult.warnings.length > 0"
            data-test="kill-matrix-unavailable-warnings"
            class="mt-2 list-disc space-y-1 pl-4 text-[11px] text-muted-foreground"
          >
            <li v-for="warning in matrixResult.warnings" :key="warning">{{ warning }}</li>
          </ul>
        </section>

        <div
          v-else
          data-test="kill-matrix-result"
          class="flex min-w-0 flex-col gap-3"
        >
          <section
            data-test="tank-kill-diagram"
            aria-label="Tank kill zones"
            class="flex flex-col gap-2"
          >
            <section
              v-for="view in facingViews"
              :key="view.facing"
              :data-test="`kill-matrix-zone-${view.facing}`"
              :data-facing="view.facing"
              :aria-label="`${facingLabel(view.facing)} facing`"
              role="group"
              class="flex min-w-0 flex-col gap-1.5 rounded-md border border-border/70 bg-background p-2"
            >
              <h3 class="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {{ facingLabel(view.facing) }}
              </h3>

              <div class="grid grid-cols-2 gap-1.5">
                <template
                  v-for="entry in aspectCells(view)"
                  :key="`${view.facing}-${entry.aspect}`"
                >
                  <button
                    type="button"
                    :data-test="`kill-matrix-tile-${view.facing}-${entry.aspect}`"
                    :data-facing="view.facing"
                    :data-aspect="entry.aspect"
                    :data-available="entry.cell.available ? 'true' : 'false'"
                    :data-probability-band="
                      probabilityBand(cellHeadlineProbability(entry.cell))
                    "
                    :aria-pressed="
                      isSelected(view.facing, entry.aspect) ? 'true' : 'false'
                    "
                    :aria-label="tileAriaLabel(view.facing, entry.aspect, entry.cell)"
                    :class="[
                      'flex min-h-8 min-w-0 flex-col items-start gap-0.5 rounded border p-1.5 text-left text-foreground transition-colors',
                      TILE_BAND_CLASSES[
                        probabilityBand(cellHeadlineProbability(entry.cell))
                      ],
                      isSelected(view.facing, entry.aspect)
                        ? 'ring-2 ring-primary'
                        : 'hover:border-primary/60',
                    ]"
                    @click="selectCell(view.facing, entry.aspect)"
                  >
                    <span
                      class="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                    >
                      {{ entry.aspect }}
                    </span>

                    <template
                      v-if="
                        entry.cell.available &&
                        cellHeadlineProbability(entry.cell) !== null
                      "
                    >
                      <span
                        data-test="kill-matrix-tile-headline"
                        class="text-lg leading-tight font-bold tabular-nums text-foreground"
                      >
                        {{ formatProbability(cellHeadlineProbability(entry.cell) ?? 0) }}
                      </span>
                      <span
                        data-test="kill-matrix-tile-tk-line"
                        class="text-[10px] leading-tight text-muted-foreground"
                      >
                        TK# {{ entry.cell.finalTk ?? '—' }} ({{
                          formatProbabilityOrDash(entry.cell.conditionalKillProbability)
                        }})
                      </span>
                      <span
                        v-if="entry.cell.thresholds"
                        class="mt-0.5 flex flex-wrap gap-0.5"
                      >
                        <span
                          v-for="band in entry.cell.thresholds.bands"
                          :key="band.id"
                          data-test="kill-matrix-tile-band"
                          :data-band-color="band.color"
                          :title="`${band.label}: ${formatDrValues(band.drValues)} (${formatProbability(band.probability)})`"
                          :class="[
                            'rounded border px-1 py-0.5 text-[9px] leading-none',
                            BAND_CLASSES[band.color],
                            `kill-band-pattern-${band.color}`,
                          ]"
                        >
                          {{ bandShortLabel(band) }}
                        </span>
                      </span>
                    </template>
                    <template v-else>
                      <span class="text-xs font-semibold text-foreground">Unavailable</span>
                      <span class="text-[10px] leading-snug text-muted-foreground">
                        {{ entry.cell.unavailableReason ?? 'No result' }}
                      </span>
                    </template>
                  </button>
                </template>
              </div>

              <button
                type="button"
                :data-test="`kill-matrix-any-${view.facing}`"
                :data-facing="view.facing"
                data-aspect="any"
                :data-available="view.anyAspect.available ? 'true' : 'false'"
                :data-probability-band="
                  probabilityBand(
                    view.anyAspect.available
                      ? anyHeadlineProbability(view.anyAspect)
                      : null,
                  )
                "
                :aria-pressed="isSelected(view.facing, 'any') ? 'true' : 'false'"
                :aria-label="anyAriaLabel(view.facing, view.anyAspect)"
                :class="[
                  'flex min-h-8 min-w-0 flex-col items-start rounded border px-2 py-1 text-left text-foreground transition-colors',
                  TILE_BAND_CLASSES[
                    probabilityBand(
                      view.anyAspect.available
                        ? anyHeadlineProbability(view.anyAspect)
                        : null,
                    )
                  ],
                  isSelected(view.facing, 'any')
                    ? 'ring-2 ring-primary'
                    : 'hover:border-primary/60',
                ]"
                @click="selectCell(view.facing, 'any')"
              >
                <span
                  class="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Any aspect
                </span>
                <template v-if="view.anyAspect.available">
                  <span
                    data-test="kill-matrix-any-headline"
                    class="text-base font-bold tabular-nums text-foreground"
                  >
                    {{ formatProbabilityOrDash(anyHeadlineProbability(view.anyAspect)) }}
                  </span>
                  <span
                    v-if="calc.includeToHit && view.anyAspect.conditionalKillProbability !== null"
                    data-test="kill-matrix-any-given-hit"
                    class="text-[10px] leading-tight text-muted-foreground"
                  >
                    Given hit {{ formatProbability(view.anyAspect.conditionalKillProbability) }}
                  </span>
                  <span
                    v-else-if="!calc.includeToHit"
                    data-test="kill-matrix-any-standard-caption"
                    class="text-[9px] leading-snug text-muted-foreground"
                  >
                    Given hit · standard conditions
                  </span>
                </template>
                <template v-else>
                  <span class="text-[10px] font-semibold text-foreground">Unavailable</span>
                  <span
                    v-if="view.anyAspect.unavailableReason"
                    class="text-[9px] leading-snug text-muted-foreground"
                  >
                    {{ view.anyAspect.unavailableReason }}
                  </span>
                </template>
              </button>
            </section>
          </section>

          <details
            data-test="kill-matrix-legend"
            class="rounded-md border border-border/70 bg-background px-2 py-1 text-[10px] leading-snug text-muted-foreground"
          >
            <summary
              data-test="kill-matrix-legend-toggle"
              class="flex min-h-8 cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-foreground"
            >
              <span>Legend &amp; assumptions</span>
              <span class="text-muted-foreground">Show</span>
            </summary>
            <div class="mt-1 flex flex-col gap-1.5">
              <ul class="list-disc space-y-0.5 pl-4">
                <li>
                  With Include To Hit on, per-shot is the headline and includes To Hit
                  probability; given hit is conditional on a hit. With Include To Hit off,
                  results are conditioned on a hit and Any aspect uses a neutral default To
                  Hit calculation (normal CE/stationary, no TEM/hindrance), captioned
                  Given hit · standard conditions.
                </li>
                <li>
                  Eliminated headline excludes Dud (original DR 12) and includes Burning
                  Wreck; Critical Hit (Case C) is not applied by default.
                </li>
                <li>
                  Direct fire only; special notes/dagger exceptions are not applied (applicable
                  unmodeled exceptions refuse the result).
                </li>
                <li>
                  TH conditions: Attack conditions apply when Include To Hit is on (default
                  CE/stationary with no TEM or hindrance).
                </li>
                <li>
                  Hull Down (HD): only turret hits count; hull cells are unavailable and
                  Any aspect uses turret hits only.
                </li>
              </ul>
              <div
                data-test="kill-matrix-probability-legend"
                class="flex flex-wrap gap-1.5"
              >
                <span
                  :class="[
                    'rounded border px-1 py-0.5 text-foreground',
                    TILE_BAND_CLASSES.high,
                  ]"
                >
                  High ≥60%
                </span>
                <span
                  :class="[
                    'rounded border px-1 py-0.5 text-foreground',
                    TILE_BAND_CLASSES.medium,
                  ]"
                >
                  Medium 30–59%
                </span>
                <span
                  :class="[
                    'rounded border px-1 py-0.5 text-foreground',
                    TILE_BAND_CLASSES.low,
                  ]"
                >
                  Low &lt;30%
                </span>
                <span
                  :class="[
                    'rounded border px-1 py-0.5 text-foreground',
                    TILE_BAND_CLASSES.none,
                  ]"
                >
                  0%
                </span>
                <span
                  :class="[
                    'rounded border px-1 py-0.5',
                    TILE_BAND_CLASSES.unavailable,
                  ]"
                >
                  Unavailable (dashed)
                </span>
              </div>
              <div
                data-test="kill-matrix-band-legend"
                class="flex flex-wrap gap-1.5"
              >
                <span
                  v-for="item in BAND_LEGEND"
                  :key="item.color"
                  :data-band-color="item.color"
                  :class="[
                    'rounded border px-1 py-0.5 text-foreground',
                    BAND_CLASSES[item.color],
                    `kill-band-pattern-${item.color}`,
                  ]"
                >
                  {{ item.label }}
                </span>
              </div>
            </div>
          </details>

          <aside
            data-test="kill-matrix-details"
            aria-label="Kill matrix details"
            class="flex min-w-0 flex-col gap-3 rounded-md border border-border/70 bg-background p-3 text-[11px]"
          >
            <template v-if="selectedCell">
              <div>
                <h3 class="text-xs font-semibold text-foreground">
                  {{ facingLabel(selectedCell.facing) }} {{ selectedCell.aspect }}
                </h3>
                <p class="text-[10px] text-muted-foreground">
                  {{ attackerName() }} vs {{ targetName() }}
                </p>
              </div>

              <div
                v-if="!selectedCell.available"
                data-test="details-unavailable"
                class="rounded border border-destructive/40 bg-destructive/10 p-2 text-[11px] text-foreground"
              >
                <p class="font-semibold">Unavailable</p>
                <p>{{ selectedCell.unavailableReason ?? 'This cell cannot be calculated.' }}</p>
              </div>

              <dl class="grid grid-cols-2 gap-x-2 gap-y-1">
                <div class="flex items-baseline justify-between gap-1">
                  <dt class="text-muted-foreground">Per shot</dt>
                  <dd
                    data-test="details-per-shot"
                    class="font-semibold tabular-nums text-foreground"
                  >
                    {{ formatProbabilityOrDash(selectedCell.perShotKillProbability) }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-1">
                  <dt class="text-muted-foreground">Given hit</dt>
                  <dd
                    data-test="details-conditional"
                    class="font-semibold tabular-nums text-foreground"
                  >
                    {{ formatProbabilityOrDash(selectedCell.conditionalKillProbability) }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-1">
                  <dt class="text-muted-foreground">Hit probability</dt>
                  <dd
                    data-test="details-hit-probability"
                    class="font-semibold tabular-nums text-foreground"
                  >
                    {{ formatProbability(selectedCell.hitProbability) }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-1">
                  <dt class="text-muted-foreground">Final TK#</dt>
                  <dd
                    data-test="details-final-tk"
                    class="font-semibold tabular-nums text-foreground"
                  >
                    {{ selectedCell.finalTk ?? '—' }}
                  </dd>
                </div>
              </dl>

              <section data-test="details-to-hit" class="border-t border-border/60 pt-2">
                <h4
                  class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  To Hit
                </h4>
                <dl class="grid grid-cols-2 gap-x-2 gap-y-1">
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Basic TH#</dt>
                    <dd
                      data-test="details-basic-th"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ selectedToHit?.basicTh ?? '—' }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">C4 modification</dt>
                    <dd class="font-semibold tabular-nums text-foreground">
                      {{ formatSigned(selectedToHit?.c4Total ?? 0) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Modified TH#</dt>
                    <dd
                      data-test="details-modified-th"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ selectedToHit?.modifiedTh ?? '—' }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">DRM total</dt>
                    <dd class="font-semibold tabular-nums text-foreground">
                      {{ formatSigned(selectedToHit?.drmTotal ?? 0) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Final TH#</dt>
                    <dd
                      data-test="details-final-th"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ selectedToHit?.finalTh ?? '—' }}
                    </dd>
                  </div>
                </dl>
                <ul v-if="selectedToHit" class="mt-1.5 space-y-1">
                  <li
                    v-for="row in selectedToHit.appliedRows"
                    :key="row.id"
                    data-test="details-th-row"
                    :data-source="row.source"
                    :data-row-id="row.id"
                    class="rounded border border-border/60 p-1 text-[10px]"
                  >
                    <span class="mr-1 rounded bg-muted px-1 font-semibold text-muted-foreground">
                      {{ row.source }}
                    </span>
                    <span class="text-foreground">{{ row.label }}</span>
                    <span class="float-right font-semibold tabular-nums text-foreground">
                      {{ toHitRowValue(row) }}
                    </span>
                  </li>
                </ul>
              </section>

              <section data-test="details-tk" class="border-t border-border/60 pt-2">
                <h4
                  class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  To Kill
                </h4>
                <dl class="grid grid-cols-2 gap-x-2 gap-y-1">
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Basic TK#</dt>
                    <dd
                      data-test="details-basic-tk"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ selectedCell.basicTk ?? '—' }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Modified TK#</dt>
                    <dd
                      data-test="details-modified-tk"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ selectedCell.modifiedTk ?? '—' }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Final TK#</dt>
                    <dd class="font-semibold tabular-nums text-foreground">
                      {{ selectedCell.finalTk ?? '—' }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Case A</dt>
                    <dd
                      data-test="details-case-a"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ formatSigned(selectedCell.caseA) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Case D</dt>
                    <dd
                      data-test="details-case-d"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ formatSigned(selectedCell.caseD) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">AF used</dt>
                    <dd
                      data-test="details-af"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{
                        selectedCell.afUsed !== null
                          ? selectedCell.afUsed
                          : selectedCell.unarmored
                            ? 'None (unarmored)'
                            : '—'
                      }}
                    </dd>
                  </div>
                </dl>
              </section>

              <section
                data-test="details-thresholds"
                class="border-t border-border/60 pt-2"
              >
                <h4
                  class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Result thresholds
                </h4>
                <ul v-if="thresholdRows.length > 0" class="space-y-1">
                  <li
                    v-for="row in thresholdRows"
                    :key="row.key"
                    data-test="details-threshold"
                    :data-threshold="row.key"
                    :data-band-color="row.color"
                    :class="[
                      'rounded border p-1',
                      BAND_CLASSES[row.color],
                      `kill-band-pattern-${row.color}`,
                    ]"
                  >
                    <div class="flex items-baseline justify-between gap-2">
                      <span class="font-semibold text-foreground">{{ row.label }}</span>
                      <span class="tabular-nums text-foreground">
                        {{
                          row.summary.applies
                            ? formatProbability(row.summary.probability)
                            : '—'
                        }}
                      </span>
                    </div>
                    <div class="flex flex-wrap justify-between gap-2 text-[10px]">
                      <span>
                        {{
                          row.summary.applies
                            ? thresholdRangeText(row.summary)
                            : 'Not applicable for this aspect'
                        }}
                      </span>
                      <span v-if="row.summary.includedInEliminated">
                        Included in Eliminated
                      </span>
                    </div>
                  </li>
                </ul>
              </section>

              <section
                v-if="selectedWarnings.length > 0"
                data-test="details-warnings"
                class="rounded border border-amber-500/40 bg-amber-500/10 p-2 text-[10px] leading-snug text-foreground"
              >
                <ul class="space-y-1">
                  <li
                    v-for="warning in selectedWarnings"
                    :key="warning"
                    data-test="details-warning"
                  >
                    {{ warning }}
                  </li>
                </ul>
              </section>
            </template>

            <div v-else-if="selectedAny" data-test="details-any">
              <template v-if="selection">
                <h3 class="text-xs font-semibold text-foreground">
                  {{ facingLabel(selection.facing) }} — Any aspect
                </h3>
                <p class="text-[10px] text-muted-foreground">
                  {{ attackerName() }} vs {{ targetName() }}
                </p>
                <p class="mt-1 text-[10px] leading-snug text-muted-foreground">
                  Weighted by Original TH coloured/white dice hit location
                  <template v-if="matrixResult?.hullDown">
                    ; Hull Down uses turret hits only
                  </template>
                  .
                </p>
                <p
                  v-if="!calc.includeToHit"
                  data-test="details-any-standard-caption"
                  class="mt-1 text-[10px] leading-snug text-muted-foreground"
                >
                  Given hit · standard conditions (neutral CE/stationary To Hit weighting).
                </p>

                <dl class="mt-2 grid grid-cols-2 gap-x-2 gap-y-1">
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Per shot</dt>
                    <dd
                      data-test="details-any-per-shot"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ formatProbabilityOrDash(selectedAny.perShotKillProbability) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Given hit</dt>
                    <dd
                      data-test="details-any-conditional"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ formatProbabilityOrDash(selectedAny.conditionalKillProbability) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Hit probability</dt>
                    <dd
                      data-test="details-any-hit-probability"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ formatProbability(selectedAny.hitProbability) }}
                    </dd>
                  </div>
                </dl>

                <p
                  data-test="details-any-pairs"
                  class="mt-1 text-[10px] text-muted-foreground"
                >
                  Hit pairs: total {{ selectedAny.hitPairCounts.total }} (hull
                  {{ selectedAny.hitPairCounts.hull }}, turret
                  {{ selectedAny.hitPairCounts.turret }}).
                </p>

                <p
                  v-if="!selectedAny.available && selectedAny.unavailableReason"
                  data-test="details-any-unavailable"
                  class="mt-2 rounded border border-destructive/40 bg-destructive/10 p-2 text-[10px] text-foreground"
                >
                  Unavailable: {{ selectedAny.unavailableReason }}
                </p>

                <section
                  v-if="selectedAnyToHit"
                  class="mt-2 border-t border-border/60 pt-2"
                >
                  <h4
                    class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    To Hit
                  </h4>
                  <dl class="grid grid-cols-2 gap-x-2 gap-y-1">
                    <div class="flex items-baseline justify-between gap-1">
                      <dt class="text-muted-foreground">Basic TH#</dt>
                      <dd class="font-semibold tabular-nums text-foreground">
                        {{ selectedAnyToHit.basicTh ?? '—' }}
                      </dd>
                    </div>
                    <div class="flex items-baseline justify-between gap-1">
                      <dt class="text-muted-foreground">Modified TH#</dt>
                      <dd class="font-semibold tabular-nums text-foreground">
                        {{ selectedAnyToHit.modifiedTh ?? '—' }}
                      </dd>
                    </div>
                    <div class="flex items-baseline justify-between gap-1">
                      <dt class="text-muted-foreground">Final TH#</dt>
                      <dd class="font-semibold tabular-nums text-foreground">
                        {{ selectedAnyToHit.finalTh ?? '—' }}
                      </dd>
                    </div>
                    <div class="flex items-baseline justify-between gap-1">
                      <dt class="text-muted-foreground">DRM total</dt>
                      <dd class="font-semibold tabular-nums text-foreground">
                        {{ formatSigned(selectedAnyToHit.drmTotal ?? 0) }}
                      </dd>
                    </div>
                  </dl>
                  <ul class="mt-1.5 space-y-1">
                    <li
                      v-for="row in selectedAnyToHit.appliedRows"
                      :key="row.id"
                      data-test="details-th-row"
                      :data-source="row.source"
                      :data-row-id="row.id"
                      class="rounded border border-border/60 p-1 text-[10px]"
                    >
                      <span
                        class="mr-1 rounded bg-muted px-1 font-semibold text-muted-foreground"
                      >
                        {{ row.source }}
                      </span>
                      <span class="text-foreground">{{ row.label }}</span>
                      <span class="float-right font-semibold tabular-nums text-foreground">
                        {{ toHitRowValue(row) }}
                      </span>
                    </li>
                  </ul>
                </section>

                <section
                  v-if="selectedWarnings.length > 0"
                  data-test="details-warnings"
                  class="mt-2 rounded border border-amber-500/40 bg-amber-500/10 p-2 text-[10px] leading-snug text-foreground"
                >
                  <ul class="space-y-1">
                    <li
                      v-for="warning in selectedWarnings"
                      :key="warning"
                      data-test="details-warning"
                    >
                      {{ warning }}
                    </li>
                  </ul>
                </section>
              </template>
            </div>

            <div
              v-else
              data-test="kill-matrix-details-empty"
              class="text-xs text-muted-foreground"
            >
              Select a tile to see To Hit, To Kill, and threshold details.
            </div>
          </aside>
        </div>
      </div>

      <div
        data-test="tank-calculator-controls"
        class="order-2 flex min-w-0 flex-1 flex-col gap-3 @min-[720px]/tank-calculator:order-1"
      >
        <section
          data-test="tank-calculator-core"
          class="flex min-w-0 flex-col gap-3 rounded-md border border-border/70 bg-background p-3"
        >
          <h3 class="text-xs font-semibold text-foreground">Attack</h3>

          <div class="grid grid-cols-1 gap-2 @min-[480px]/tank-calculator:grid-cols-2">
            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">Attacker</span>
              <TankUnitPicker
                :model-value="calc.attackerId"
                :options="attackerOptions"
                :selected-unit="attackerUnit"
                label="Attacker"
                :placeholder="calc.includeToHit ? 'Search attacker or manual…' : 'Search attacker…'"
                :allow-null="calc.includeToHit"
                null-option-label="Manual profile"
                :empty-message="
                  calc.includeToHit
                    ? 'No vehicle or ordnance data is available.'
                    : 'No vehicle or direct-fire ordnance with a usable gun is available.'
                "
                test-id="tank-calculator-attacker-picker"
                @update:model-value="onAttackerChange"
              />
            </div>

            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">
                {{ calc.includeToHit ? 'Target vehicle (optional)' : 'Target vehicle' }}
              </span>
              <TankUnitPicker
                :model-value="calc.targetId"
                :options="targetOptions"
                :selected-unit="targetUnit"
                label="Target vehicle"
                placeholder="Search target vehicle…"
                :allow-null="calc.includeToHit"
                null-option-label="Manual target"
                :disabled="calc.includeToHit && isMortarAttacker"
                :disabled-reason="
                  calc.includeToHit && isMortarAttacker
                    ? 'Mortar attacks use Area Target Type (C.3.3.3), so the vehicle target picker is disabled.'
                    : null
                "
                empty-message="No vehicle data is available."
                test-id="tank-calculator-target-picker"
                @update:model-value="onTargetChange"
              />
            </div>
          </div>

          <p
            v-if="calc.includeToHit && unitUnusableReason"
            data-test="tank-to-hit-unusable-reason"
            class="rounded border border-destructive/40 bg-destructive/10 px-2 py-1 text-[11px] text-destructive"
          >
            {{ unitUnusableReason }} Manual profile fields below can be edited.
          </p>

          <p
            v-if="calc.includeToHit && isMortarAttacker"
            data-test="target-type-mortar-note"
            class="text-[10px] leading-snug text-muted-foreground"
          >
            Mortar attacks use Area Target Type (C.3.3.3), so the vehicle target picker is
            disabled.
          </p>

          <div
            v-if="calc.includeToHit && !targetVehicle"
            data-test="tank-calculator-manual-target"
            class="flex flex-col gap-2 rounded border border-border/60 p-2"
          >
            <div class="flex flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">Target type</span>
              <div class="flex flex-wrap gap-1">
                <button
                  v-for="option in TARGET_TYPE_OPTIONS"
                  :key="option.id"
                  type="button"
                  :data-test="`tank-to-hit-target-type-${option.id}`"
                  :aria-pressed="effectiveTargetType === option.id ? 'true' : 'false'"
                  :disabled="isMortarAttacker && option.id !== 'area'"
                  class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                  :class="
                    effectiveTargetType === option.id
                      ? 'border-primary bg-primary/15 text-foreground'
                      : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                  "
                  @click="setTargetType(option.id)"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>

            <div class="flex flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">Target size</span>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  data-test="tank-to-hit-target-size-decrement"
                  aria-label="Decrease target size"
                  class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
                  @click="stepTargetSize(-1)"
                >
                  −
                </button>
                <input
                  type="number"
                  step="1"
                  data-test="tank-to-hit-target-size"
                  aria-label="Target size"
                  :value="calc.targetSize"
                  class="h-8 min-w-0 flex-1 rounded border border-input bg-background px-2 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  @input="onTargetSizeInput"
                />
                <button
                  type="button"
                  data-test="tank-to-hit-target-size-increment"
                  aria-label="Increase target size"
                  class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
                  @click="stepTargetSize(1)"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <p
            v-if="areaRangeZeroWarning"
            data-test="target-type-area-range-warning"
            class="text-[10px] leading-snug text-muted-foreground"
          >
            {{ areaRangeZeroWarning }}
          </p>
          <p
            v-if="targetSizeParseWarning"
            data-test="tank-to-hit-target-size-source-warning"
            class="text-[10px] leading-snug text-muted-foreground"
          >
            {{ targetSizeParseWarning }}
          </p>
          <p
            v-if="targetSizeNonstandard"
            data-test="tank-to-hit-target-size-warning"
            class="text-[10px] leading-snug text-muted-foreground"
          >
            Target size {{ formatSigned(effectiveTargetSize) }} is outside the standard -2 to +2
            range.
          </p>

          <div class="flex flex-wrap items-end gap-3">
            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">Range (hexes)</span>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  data-test="tank-calculator-range-decrement"
                  aria-label="Decrease range"
                  :disabled="calc.range <= 0"
                  class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
                  @click="stepRange(-1)"
                >
                  −
                </button>
                <input
                  type="number"
                  min="0"
                  step="1"
                  data-test="tank-calculator-range"
                  aria-label="Range in hexes"
                  :value="calc.range"
                  class="h-8 w-16 min-w-0 rounded border border-input bg-background px-2 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  @input="onRangeInput"
                />
                <button
                  type="button"
                  data-test="tank-calculator-range-increment"
                  aria-label="Increase range"
                  class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
                  @click="stepRange(1)"
                >
                  +
                </button>
              </div>
            </div>

            <div class="flex min-w-0 flex-col gap-1">
              <div class="flex flex-wrap items-center gap-1">
                <span class="text-[10px] font-medium text-muted-foreground">Ammo</span>
                <button
                  v-if="hasUnavailableAmmo"
                  type="button"
                  data-test="tank-calculator-ammo-override"
                  :aria-pressed="calc.ammoOverride ? 'true' : 'false'"
                  class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[10px] font-medium transition-colors"
                  :class="
                    calc.ammoOverride
                      ? 'border-primary bg-primary/15 text-foreground'
                      : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                  "
                  @click="toggleAmmoOverride"
                >
                  Allow unavailable ammo
                </button>
              </div>
              <div class="flex flex-wrap gap-1" role="group" aria-label="Ammo">
                <button
                  v-for="option in AMMO_OPTIONS"
                  :key="option.id"
                  type="button"
                  :data-test="`tank-calculator-ammo-${option.id}`"
                  :aria-label="ammoAriaLabel(option)"
                  :aria-pressed="calc.ammo === option.id ? 'true' : 'false'"
                  :disabled="isAmmoDisabled(option.id)"
                  :title="isAmmoDisabled(option.id) ? ammoUnavailableNote(option.id) : undefined"
                  class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                  :class="
                    calc.ammo === option.id
                      ? 'border-primary bg-primary/15 text-foreground'
                      : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                  "
                  @click="setAmmo(option.id)"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1">
              <button
                type="button"
                data-test="condition-hull-down"
                :aria-pressed="calc.conditions.hullDown ? 'true' : 'false'"
                :disabled="hullDownReason !== null && !calc.conditions.hullDown"
                :title="hullDownReason ?? undefined"
                class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                :class="
                  calc.conditions.hullDown
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                "
                @click="toggleHullDown"
              >
                Hull Down
              </button>
              <button
                type="button"
                data-test="tank-calculator-include-to-hit"
                :aria-pressed="calc.includeToHit ? 'true' : 'false'"
                class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
                :class="
                  calc.includeToHit
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                "
                @click="toggleIncludeToHit"
              >
                Include To Hit
              </button>
            </div>
          </div>

          <p
            v-if="hullDownReason && !calc.conditions.hullDown"
            data-test="condition-hull-down-reason"
            class="text-[10px] leading-snug text-muted-foreground"
          >
            {{ hullDownReason }}
          </p>
        </section>

        <section
          v-if="calc.includeToHit"
          data-test="tank-calculator-profile-section"
          class="flex min-w-0 flex-col rounded-md border border-border/70 bg-background"
        >
          <button
            type="button"
            data-test="tank-calculator-profile-toggle"
            :aria-expanded="profileOpen ? 'true' : 'false'"
            aria-controls="tank-calculator-profile-panel"
            class="flex min-h-8 w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left hover:bg-muted/50"
            @click="profileOpen = !profileOpen"
          >
            <span class="flex min-w-0 flex-col">
              <span class="text-xs font-semibold text-foreground">Weapon profile</span>
              <span
                data-test="tank-calculator-profile-summary"
                class="truncate text-[10px] text-muted-foreground"
              >
                {{ profileSummary }}
              </span>
            </span>
            <span class="shrink-0 text-[10px] text-muted-foreground">
              {{ profileOpen ? 'Hide' : 'Show' }}
            </span>
          </button>

          <div
            v-if="profileOpen"
            id="tank-calculator-profile-panel"
            data-test="tank-to-hit-profile"
            class="flex flex-col gap-2 border-t border-border/70 px-3 py-2"
          >
            <div class="flex flex-wrap items-center justify-between gap-1">
              <span
                class="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Weapon profile
              </span>
              <span
                v-if="attackerUnit"
                class="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
              >
                {{ attackerUnit.name }}
              </span>
              <span
                v-else
                class="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
              >
                Manual
              </span>
            </div>

            <div
              v-if="profileOverrideFields.length > 0"
              data-test="tank-to-hit-override-state"
              class="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] text-foreground"
            >
              <span>Manual overrides: {{ profileOverrideFields.join(', ') }}</span>
              <button
                type="button"
                data-test="tank-to-hit-reset-profile"
                class="inline-flex min-h-8 items-center justify-center rounded border border-border bg-background px-2 text-[11px] font-medium text-foreground hover:bg-muted"
                @click="resetProfileToUnit"
              >
                Reset to unit values
              </button>
            </div>

            <div class="grid grid-cols-1 gap-2 @min-[480px]/tank-calculator:grid-cols-2">
              <div class="flex flex-col gap-1">
                <span class="text-[10px] font-medium text-muted-foreground">
                  Caliber (mm)
                </span>
                <div class="flex items-center gap-1">
                  <button
                    type="button"
                    data-test="tank-to-hit-caliber-decrement"
                    aria-label="Decrease caliber"
                    class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
                    @click="stepCaliber(-1)"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    data-test="tank-to-hit-caliber"
                    aria-label="Caliber in millimetres"
                    :value="calc.profile.caliberMm"
                    class="h-8 min-w-0 flex-1 rounded border border-input bg-background px-2 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    @input="onCaliberInput"
                  />
                  <button
                    type="button"
                    data-test="tank-to-hit-caliber-increment"
                    aria-label="Increase caliber"
                    class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
                    @click="stepCaliber(1)"
                  >
                    +
                  </button>
                </div>
              </div>

              <div class="flex flex-col gap-1">
                <span class="text-[10px] font-medium text-muted-foreground">Barrel</span>
                <div class="flex flex-wrap gap-1">
                  <button
                    v-for="option in BARREL_OPTIONS"
                    :key="option.id"
                    type="button"
                    :data-test="`tank-to-hit-barrel-${option.id}`"
                    :aria-pressed="calc.profile.barrel === option.value ? 'true' : 'false'"
                    class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
                    :class="
                      calc.profile.barrel === option.value
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                    "
                    @click="setBarrel(option.value)"
                  >
                    {{ option.label }}
                  </button>
                </div>
              </div>

              <div class="flex flex-col gap-1">
                <span class="text-[10px] font-medium text-muted-foreground">
                  Gun/turret type
                </span>
                <div class="flex flex-wrap gap-1">
                  <button
                    v-for="option in GUN_TYPE_OPTIONS"
                    :key="option.id"
                    type="button"
                    :data-test="`tank-to-hit-gun-type-${option.id}`"
                    :aria-pressed="calc.profile.gunType === option.id ? 'true' : 'false'"
                    class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
                    :class="
                      calc.profile.gunType === option.id
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                    "
                    @click="setGunType(option.id)"
                  >
                    {{ option.label }}
                  </button>
                  <button
                    type="button"
                    data-test="tank-to-hit-stabilized"
                    :aria-pressed="calc.profile.stabilized ? 'true' : 'false'"
                    class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
                    :class="
                      calc.profile.stabilized
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                    "
                    @click="toggleStabilized"
                  >
                    Stabilized
                  </button>
                </div>
              </div>

              <div class="flex flex-col gap-1">
                <span class="text-[10px] font-medium text-muted-foreground">
                  Weapon kind
                </span>
                <div class="flex flex-wrap gap-1">
                  <button
                    v-for="option in WEAPON_KIND_OPTIONS"
                    :key="option.id"
                    type="button"
                    :data-test="`tank-to-hit-weapon-kind-${option.id}`"
                    :aria-pressed="calc.profile.weaponKind === option.id ? 'true' : 'false'"
                    class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
                    :class="
                      calc.profile.weaponKind === option.id
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                    "
                    @click="setWeaponKind(option.id)"
                  >
                    {{ option.label }}
                  </button>
                </div>
              </div>

              <div class="flex flex-col gap-1 @min-[480px]/tank-calculator:col-span-2">
                <span class="text-[10px] font-medium text-muted-foreground">TH colour</span>
                <div class="flex flex-wrap gap-1">
                  <button
                    type="button"
                    data-test="tank-to-hit-th-color-black"
                    :aria-pressed="displayedThColor === 'black' ? 'true' : 'false'"
                    :disabled="effectiveTargetType === 'area'"
                    :title="
                      effectiveTargetType === 'area'
                        ? 'Area Target Type uses the red Basic TH#'
                        : undefined
                    "
                    class="inline-flex min-h-8 items-center justify-center rounded border px-3 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                    :class="
                      displayedThColor === 'black'
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                    "
                    @click="setThColor('black')"
                  >
                    Black
                  </button>
                  <button
                    type="button"
                    data-test="tank-to-hit-th-color-red"
                    :aria-pressed="displayedThColor === 'red' ? 'true' : 'false'"
                    class="inline-flex min-h-8 items-center justify-center rounded border px-3 text-[11px] font-medium transition-colors"
                    :class="
                      displayedThColor === 'red'
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                    "
                    @click="setThColor('red')"
                  >
                    Red
                  </button>
                </div>
                <p
                  v-if="effectiveTargetType === 'area'"
                  data-test="th-color-area-note"
                  class="text-[10px] leading-snug text-muted-foreground"
                >
                  Area Target Type always uses the red Basic TH#.
                </p>
                <p
                  v-if="requiresManualColour"
                  data-test="th-color-required-note"
                  class="text-[10px] leading-snug text-muted-foreground"
                >
                  Choose Black or Red to complete the result.
                </p>
                <p
                  v-if="colourReasons.length > 0"
                  data-test="th-color-derivation"
                  class="text-[10px] leading-snug text-muted-foreground"
                >
                  {{ colourReasons.join(' ') }}
                </p>
                <p
                  v-if="colourVerifyNote"
                  data-test="th-color-verify"
                  class="text-[10px] leading-snug text-muted-foreground"
                >
                  {{ colourVerifyNote }}
                </p>
              </div>
            </div>
          </div>
        </section>

        <TankAttackConditionsControls
          v-if="calc.includeToHit"
          :conditions="calc.conditions"
          :target-type="effectiveTargetType"
          :weapon-kind="calc.profile.weaponKind"
          :caliber-mm="calc.profile.caliberMm"
          :is-mortar="isMortarAttacker"
          :is-indirect-fire="derivedBase?.profile.isIndirectFire ?? false"
          :uses-ife="derivedBase?.profile.usesIfe ?? false"
          :range="calc.range"
          :requires-buttoned-up="derivedBase?.profile.requiresButtonedUp ?? false"
          :disabled-cases="engineDisabledCases"
          :case-g-disabled-reason="caseGReasonForControls"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.kill-band-pattern-burning {
  background-image: repeating-linear-gradient(
    45deg,
    transparent 0 3px,
    rgba(234, 88, 12, 0.35) 3px 5px
  );
}

.kill-band-pattern-eliminated {
  background-image: repeating-linear-gradient(
    135deg,
    transparent 0 3px,
    rgba(220, 38, 38, 0.35) 3px 5px
  );
}

.kill-band-pattern-immobilize {
  background-image: radial-gradient(rgba(217, 119, 6, 0.45) 1px, transparent 1.5px);
  background-size: 5px 5px;
}

.kill-band-pattern-shock {
  background-image: repeating-linear-gradient(
    0deg,
    transparent 0 3px,
    rgba(124, 58, 237, 0.35) 3px 5px
  );
}

.kill-band-pattern-dud {
  background-image: repeating-linear-gradient(
    90deg,
    transparent 0 4px,
    rgba(100, 116, 139, 0.4) 4px 5px
  );
}

.kill-band-pattern-none {
  background-image: none;
}
</style>
