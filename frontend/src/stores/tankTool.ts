import { defineStore } from 'pinia'
import { ref } from 'vue'

/** The three Tank Tool tabs. */
export type TankToolTab = 'reference' | 'kill-matrix' | 'to-hit'

/** Reference browser list filter. */
export type TankReferenceTypeFilter = 'all' | 'vehicle' | 'ordnance'

/** Ammunition choices shared by the To Hit and Kill Matrix calculators. */
export type TankAmmo = 'AP' | 'APCR' | 'APDS' | 'HEAT' | 'HE' | 'SMOKE'

/** Barrel length class used by the To Hit calculator. */
export type TankBarrel = 'none' | 'short' | 'long' | 'extraLong'

/** Normalized gun/turret type; never exposes data-only codes such as T-NT. */
export type TankGunType = 't' | 'st' | 'nt'

/** Weapon kind used to derive To Hit rules. */
export type TankWeaponKind = 'gun' | 'mg' | 'latw'

/** Target classification used by the To Hit calculator. */
export type TankTargetType = 'vehicle' | 'infantry' | 'area'

/** Explicit TH colour; null means the user has not chosen one (manual profile). */
export type TankThColor = 'black' | 'red'

/** Firing status group (mutually exclusive). */
export type TankFiringStatus = 'normal' | 'afph-stationary' | 'bounding-fire' | 'motion-fire'

/** Continuous-LOS MP spent under Bounding First Fire. */
export type TankBoundingMpSpent = 'lte2' | '2.5-3' | 'gt2'

/** Continuous-LOS MP spent by a moving vehicle under Defensive First Fire. */
export type TankTargetMpSpent = 'lte1' | 'lte3' | 'other'

/** Acquisition level. */
export type TankAcquiredLevel = 'none' | '-1' | '-2'

/**
 * Plain-language attack conditions shared by the To Hit controls and the Kill
 * Matrix's collapsible Attack conditions section. Defaults are CE/stationary
 * with no TEM, hindrance, or other modifiers.
 */
export interface TankAttackConditions {
  firingStatus: TankFiringStatus
  boundingMpSpent: TankBoundingMpSpent
  pinned: boolean
  buttonedUp: boolean
  intensiveFire: boolean
  inFirerTerrain: boolean
  caChanged: boolean
  caHexspines: number
  captured: boolean
  nonQualified: boolean
  sameHex: boolean
  deliberateImmobilization: boolean
  targetMoving: boolean
  targetMpSpent: TankTargetMpSpent
  concealed: boolean
  hazardousMovement: boolean
  hullDown: boolean
  acquired: TankAcquiredLevel
  boreSighted: boolean
  tem: number
  hindrance: number
}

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
    boundingMpSpent: 'gt2',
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
    concealed: false,
    hazardousMovement: false,
    hullDown: false,
    acquired: 'none',
    boreSighted: false,
    tem: 0,
    hindrance: 0,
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
  }
}

function createToHitState(): TankToHitState {
  return {
    profile: {
      attackerId: null,
      caliberMm: 0,
      barrel: 'none',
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
