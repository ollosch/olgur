import { defineStore } from 'pinia'
import { ref } from 'vue'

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
  AslWeaponKind,
} from '@/types/asl'

/** The three Tank Tool tabs. */
export type TankToolTab = 'reference' | 'kill-matrix' | 'to-hit'

/** Reference browser list filter. */
export type TankReferenceTypeFilter = AslReferenceTypeFilter

/** Ammunition choices shared by the To Hit and Kill Matrix calculators. */
export type TankAmmo = AslAmmo

/** Barrel length class used by the To Hit calculator. */
export type TankBarrel = AslBarrel

/** To Hit table gun/turret type; RST/1MT normal data map to ST with buttons-up. */
export type TankGunType = AslToHitGunType

/** Weapon kind used to derive To Hit rules. */
export type TankWeaponKind = AslWeaponKind

/** Target classification used by the To Hit calculator. */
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
 * Plain-language attack conditions shared by the To Hit controls and the Kill
 * Matrix's collapsible Attack conditions section. Defaults are CE/stationary
 * with no TEM, hindrance, or other modifiers.
 */
export type TankAttackConditions = AslAttackConditions

/** Reference tab filters and selected unit. */
export interface TankReferenceState {
  searchQuery: string
  typeFilter: TankReferenceTypeFilter
  nation: string | null
  selectedUnitId: string | null
}

/** Kill Matrix tab attacker/target/range/ammo/conditions selections. */
export interface TankKillMatrixState {
  attackerId: string | null
  targetId: string | null
  range: number
  ammo: TankAmmo
  conditions: TankAttackConditions
  /** Stabilized firing toggle for the Attack conditions section. */
  stabilized: boolean
}

/** To Hit tab weapon profile; unit selection pre-fills these editable fields. */
export interface TankToHitProfile {
  attackerId: string | null
  caliberMm: number
  barrel: TankBarrel
  gunType: TankGunType
  stabilized: boolean
  weaponKind: TankWeaponKind
  ammo: TankAmmo
  /** Null until the user chooses; a manual profile never gets a silent colour. */
  thColor: TankThColor | null
}

/** To Hit tab target, range, and attack conditions. */
export interface TankToHitState {
  profile: TankToHitProfile
  targetId: string | null
  targetType: TankTargetType
  targetSize: number
  range: number
  conditions: TankAttackConditions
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

function createReferenceState(): TankReferenceState {
  return {
    searchQuery: '',
    typeFilter: 'all',
    nation: null,
    selectedUnitId: null,
  }
}

function createKillMatrixState(): TankKillMatrixState {
  return {
    attackerId: null,
    targetId: null,
    range: 0,
    ammo: 'AP',
    conditions: createTankAttackConditions(),
    stabilized: false,
  }
}

function createToHitState(): TankToHitState {
  return {
    profile: {
      attackerId: null,
      caliberMm: 0,
      barrel: null,
      gunType: 'nt',
      stabilized: false,
      weaponKind: 'gun',
      ammo: 'AP',
      thColor: null,
    },
    targetId: null,
    targetType: 'vehicle',
    targetSize: 0,
    range: 0,
    conditions: createTankAttackConditions(),
  }
}

/**
 * Session-only UI state for the Tank Tool. Closing the tool keeps this state
 * so reopening resumes the same tab and selections; System changes and exits
 * call `reset()`. Nothing is persisted to localStorage, IndexedDB, or the API.
 */
export const useTankToolStore = defineStore('tankTool', () => {
  const activeTab = ref<TankToolTab>('reference')
  const reference = ref<TankReferenceState>(createReferenceState())
  const killMatrix = ref<TankKillMatrixState>(createKillMatrixState())
  const toHit = ref<TankToHitState>(createToHitState())

  function setActiveTab(tab: TankToolTab): void {
    activeTab.value = tab
  }

  function reset(): void {
    activeTab.value = 'reference'
    reference.value = createReferenceState()
    killMatrix.value = createKillMatrixState()
    toHit.value = createToHitState()
  }

  return {
    activeTab,
    reference,
    killMatrix,
    toHit,
    setActiveTab,
    reset,
  }
})
