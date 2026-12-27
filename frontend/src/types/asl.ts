import type { GameDatum } from '@/types/domain'

/** Ammunition choices shared by the To Hit and Kill Matrix calculators. */
export type AslAmmo = 'AP' | 'APCR' | 'APDS' | 'HEAT' | 'HE' | 'SMOKE'

/** Barrel length class used by the To Hit calculator. */
export type AslBarrel = 'none' | 'short' | 'long' | 'extraLong'

/** Normalized gun/turret type; never exposes data-only codes such as T-NT. */
export type AslGunType = 't' | 'st' | 'nt'

/** Weapon kind used to derive To Hit rules. */
export type AslWeaponKind = 'gun' | 'mg' | 'latw'

/** Target classification used by the To Hit calculator. */
export type AslTargetType = 'vehicle' | 'infantry' | 'area'

/** Explicit TH colour; null means the user has not chosen one (manual profile). */
export type AslThColor = 'black' | 'red'

/** Firing status group (mutually exclusive). */
export type AslFiringStatus = 'normal' | 'afph-stationary' | 'bounding-fire' | 'motion-fire'

/** Continuous-LOS MP spent under Bounding First Fire. */
export type AslBoundingMpSpent = 'lte2' | '2.5-3' | 'gt3'

/** Continuous-LOS MP spent by a moving vehicle under Defensive First Fire. */
export type AslTargetMpSpent = 'lte1' | 'lte3' | 'other'

/** Acquisition level. */
export type AslAcquiredLevel = 'none' | '-1' | '-2'

/**
 * Plain-language attack conditions shared by the To Hit controls and the Kill
 * Matrix's collapsible Attack conditions section.
 */
export interface AslAttackConditions {
  firingStatus: AslFiringStatus
  boundingMpSpent: AslBoundingMpSpent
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
  targetMpSpent: AslTargetMpSpent
  /** Defensive First Fire shot; required for Cases J1/J2/J3/J4. */
  defensiveFirstFire: boolean
  /** Moving Infantry using Non-Assault Movement (Case J3 FFNAM). */
  ffnam: boolean
  /** Moving Infantry in Open Ground (Case J4 FFMO). */
  ffmo: boolean
  /** Target vehicle is already immobilized (Deliberate Immobilization is NA). */
  targetImmobilized: boolean
  concealed: boolean
  hazardousMovement: boolean
  hullDown: boolean
  acquired: AslAcquiredLevel
  boreSighted: boolean
  tem: number
  hindrance: number
}

/** Reference browser list filter. */
export type AslReferenceTypeFilter = 'all' | 'vehicle' | 'ordnance'

/** Reference browser search/type/nation filters. */
export interface AslReferenceFilters {
  query: string
  typeFilter: AslReferenceTypeFilter
  nation: string | null
}

/** Options controlling unit TH-colour derivation. */
export interface AslThColorOptions {
  targetType?: AslTargetType
  captured?: boolean
  nonQualified?: boolean
}

/** Unit kind stored in the active vehicle/ordnance Game data records. */
export type AslUnitKind = 'vehicle' | 'ordnance'

/** One visible piece of normalized markup from a raw game-data string. */
export interface AslTextSegment {
  text: string
  overline: boolean
  underline: boolean
  superscript: boolean
}

/**
 * A raw `csize` / `am` / `special` string normalized without losing its base
 * text. Overline means "cannot fire AP"; underline means "cannot fire HE"
 * (C.2.2.1). Superscripts are footnote markers kept separately from the base.
 */
export interface AslNormalizedText {
  raw: string
  base: string
  overline: boolean
  underline: boolean
  superscripts: string[]
  segments: AslTextSegment[]
}

/** Ammunition availability derived from a weapon profile. */
export interface AslAmmoAvailability {
  AP: boolean
  APCR: boolean
  APDS: boolean
  HEAT: boolean
  HE: boolean
  SMOKE: boolean
}

/**
 * Gun/ammunition profile derived from a vehicle `ma` or ordnance `csize`.
 * Non-numeric main armaments remain explicit and unusable rather than guessed.
 */
export interface AslWeaponProfile {
  kind: AslUnitKind
  rawWeapon: string
  caliberMm: number | null
  barrel: AslBarrel
  isGun: boolean
  isMg: boolean
  isLatw: boolean
  usable: boolean
  unusableReason: string | null
  gunType: AslGunType
  ammoAvailability: AslAmmoAvailability
}

/** Defensive armor/target-shape parse for a vehicle `af`/`ta` pair. */
export interface AslArmorProfile {
  rawAf: string
  rawTa: string
  unarmored: boolean
  partialUnarmored: boolean
  empty: boolean
  nonStandard: boolean
  issues: string[]
}

/** Shared parsed fields for a vehicle or ordnance Game data record. */
export interface AslUnitBase {
  id: string
  slug: string
  moduleId: string
  kind: AslUnitKind
  /** Original Game data content record, kept for raw access. */
  source: GameDatum
  /** Every content field coerced to a string. */
  fields: Readonly<Record<string, string>>
  /** HTML-stripped display values. */
  name: string
  nation: string
  type: string
  counters: string
  dates: string
  /** Rule-content fields kept raw for the safe renderer. */
  note: string
  dagger: string
  notes: string
  weaponProfile: AslWeaponProfile
}

export interface AslVehicle extends AslUnitBase {
  kind: 'vehicle'
  armorProfile: AslArmorProfile
  am: AslNormalizedText
}

export interface AslOrdnance extends AslUnitBase {
  kind: 'ordnance'
  csize: AslNormalizedText
  special: AslNormalizedText
}

export type AslUnit = AslVehicle | AslOrdnance

/** Normalized detail groups used by the Reference tab. */
export type AslDetailGroupId =
  | 'identity'
  | 'armor-target'
  | 'armament'
  | 'movement'
  | 'weapon'
  | 'notes'

export type AslDetailFieldKind = 'text' | 'marked' | 'markup'

export interface AslDetailField {
  key: string
  label: string
  raw: string
  display: string
  kind: AslDetailFieldKind
  normalized?: AslNormalizedText
}

export interface AslDetailGroup {
  id: AslDetailGroupId
  title: string
  fields: AslDetailField[]
}

/** TH-colour derivation returned to the UI so any uncertainty stays visible. */
export interface AslThColorDerivation {
  color: AslThColor
  reasons: string[]
  verifyNote: string | null
}

export interface AslUnitDateSpan {
  startYear: number | null
  endYear: number | null
}
