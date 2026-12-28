import { defineStore } from 'pinia'
import { ref } from 'vue'

import { buildAttackerProfileFromUnit } from '@/lib/asl/tankToHit'
import { parseVehicleTargetSize } from '@/lib/asl/tankUi'
import type {
  AslAcquiredLevel,
  AslAmmo,
  AslAttackConditions,
  AslBarrel,
  AslBoundingMpSpent,
  AslFiringStatus,
  AslToHitGunType,
  AslReferenceTypeFilter,
  AslTargetMpSpent,
  AslTargetType,
  AslThColor,
  AslUnit,
  AslVehicle,
  AslWeaponKind,
} from '@/types/asl'

/** Tank Tool top-level views. */
export type TankToolView = 'reference' | 'calculator'

/** Reference browser list filter. */
export type TankReferenceTypeFilter = AslReferenceTypeFilter

/** Ammunition choices shared by the unified calculator. */
export type TankAmmo = AslAmmo

/** Barrel length class used by the calculator profile. */
export type TankBarrel = AslBarrel

/** To Hit table gun/turret type; RST/1MT normal data map to ST with buttons-up. */
export type TankGunType = AslToHitGunType

/** Weapon kind used to derive To Hit rules. */
export type TankWeaponKind = AslWeaponKind

/** Target classification used by the calculator. */
export type TankTargetType = AslTargetType

/** Explicit TH colour; null means the user has not chosen one (manual profile). */
export type TankThColor = AslThColor

/** Firing status group (mutually exclusive). */
export type TankFiringStatus = AslFiringStatus

/** Continuous-LOS MP spent under Bounding First Fire. */
export type TankBoundingMpSpent = AslBoundingMpSpent

/** Continuous-LOS MP spent by a moving vehicle under Defensive First Fire. */
export type TankTargetMpSpent = AslTargetMpSpent

/** Acquisition level. */
export type TankAcquiredLevel = AslAcquiredLevel

/**
 * Plain-language attack conditions shared by the unified calculator's To Hit
 * options and To Kill Hull Down toggle. Defaults are CE/stationary with no
 * TEM, hindrance, or other modifiers.
 */
export type TankAttackConditions = AslAttackConditions

/** Reference tab filters and selected unit. */
export interface TankReferenceState {
  searchQuery: string
  typeFilter: TankReferenceTypeFilter
  nation: string | null
  selectedUnitId: string | null
}

/** Editable weapon profile fields; selecting a unit pre-fills these. */
export interface TankCalculatorProfile {
  caliberMm: number
  barrel: TankBarrel
  gunType: TankGunType
  stabilized: boolean
  weaponKind: TankWeaponKind
  /** Null until the user chooses; a manual profile never gets a silent colour. */
  thColor: TankThColor | null
}

/** One unified session-only calculator state shared by pure To Kill and To Hit. */
export interface TankCalculatorState {
  attackerId: string | null
  targetId: string | null
  targetType: TankTargetType
  targetSize: number
  range: number
  ammo: TankAmmo
  profile: TankCalculatorProfile
  conditions: TankAttackConditions
  /** Reveals To Hit controls/output and enables combined per-shot results. */
  includeToHit: boolean
  /** Allows selecting ammo not listed for the selected unit. */
  ammoOverride: boolean
}

export function createTankAttackConditions(): TankAttackConditions {
  return {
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
    hullDown: false,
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
}

/** Enforce Area Target Type conditions shared by mortar selection and Target Type changes. */
export function enforceAreaConditions(conditions: TankAttackConditions): void {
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

export interface ApplyUnitProfileOptions {
  targetType?: TankTargetType
  captured?: boolean
  nonQualified?: boolean
  /** Selecting a mortar attacker forces Area Target Type and clears the target. */
  forceMortarArea?: boolean
}

/**
 * Build and apply a unit's derived weapon profile and ammo to calculator state.
 * Shared by attacker selection and profile reset so both keep identical field
 * mapping, ammo fallback, and mortar Area forcing semantics.
 */
export function applyUnitProfileToCalculator(
  calc: TankCalculatorState,
  unit: AslUnit,
  options: ApplyUnitProfileOptions = {},
): void {
  const buildOptions = {
    targetType: options.targetType ?? calc.targetType,
    captured: options.captured ?? calc.conditions.captured,
    nonQualified: options.nonQualified ?? calc.conditions.nonQualified,
  }
  let built = buildAttackerProfileFromUnit(unit, buildOptions)
  if (options.forceMortarArea && built.profile.isMortar) {
    built = buildAttackerProfileFromUnit(unit, { ...buildOptions, targetType: 'area' })
    calc.targetType = 'area'
    calc.targetId = null
    enforceAreaConditions(calc.conditions)
  }

  calc.attackerId = unit.id
  calc.ammo = built.profile.ammo
  calc.profile = {
    caliberMm: built.profile.caliberMm,
    barrel: built.profile.barrel,
    gunType: built.profile.gunType,
    stabilized: built.profile.stabilized,
    weaponKind: built.profile.weaponKind,
    thColor: built.profile.thColor ?? null,
  }
  calc.ammoOverride = false
}

function createReferenceState(): TankReferenceState {
  return {
    searchQuery: '',
    typeFilter: null,
    nation: null,
    selectedUnitId: null,
  }
}

function createCalculatorState(): TankCalculatorState {
  return {
    attackerId: null,
    targetId: null,
    targetType: 'vehicle',
    targetSize: 0,
    range: 0,
    ammo: 'AP',
    profile: {
      caliberMm: 0,
      barrel: null,
      gunType: 'nt',
      stabilized: false,
      weaponKind: 'gun',
      thColor: null,
    },
    conditions: createTankAttackConditions(),
    includeToHit: false,
    ammoOverride: false,
  }
}

/**
 * Session-only UI state for the Tank Tool. Closing the tool keeps this state
 * so reopening resumes the same view and selections; System changes and exits
 * call `reset()`. Nothing is persisted to localStorage, IndexedDB, or the API.
 */
export const useTankToolStore = defineStore('tankTool', () => {
  const activeView = ref<TankToolView>('reference')
  const reference = ref<TankReferenceState>(createReferenceState())
  const calculator = ref<TankCalculatorState>(createCalculatorState())

  function setActiveView(view: TankToolView): void {
    activeView.value = view
  }

  function toggleCalculator(): void {
    activeView.value = activeView.value === 'calculator' ? 'reference' : 'calculator'
  }

  /** Select an attacker (or clear it) and derive its editable profile and ammo. */
  function setCalculatorAttacker(unit: AslUnit | null): void {
    const calc = calculator.value
    if (!unit) {
      calc.attackerId = null
      calc.profile.thColor = null
      calc.ammoOverride = false
      return
    }

    applyUnitProfileToCalculator(calc, unit, { forceMortarArea: true })
  }

  /** Select a target vehicle (or clear it) and derive its target type and size. */
  function setCalculatorTarget(unit: AslVehicle | null): void {
    const calc = calculator.value
    if (!unit) {
      calc.targetId = null
      return
    }
    calc.targetId = unit.id
    calc.targetType = 'vehicle'
    calc.targetSize = parseVehicleTargetSize(unit)
  }

  function reset(): void {
    activeView.value = 'reference'
    reference.value = createReferenceState()
    calculator.value = createCalculatorState()
  }

  return {
    activeView,
    reference,
    calculator,
    setActiveView,
    toggleCalculator,
    setCalculatorAttacker,
    setCalculatorTarget,
    reset,
  }
})
