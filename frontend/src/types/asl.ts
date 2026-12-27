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

export type AslWeaponSchemaKind = 'gun' | 'mg' | 'atr' | 'dc' | 'other'

export type AslWeaponMount = 'turret' | 'bow' | 'rear' | 'side' | 'non_turreted'

export type AslAmmoType =
  | 'AP'
  | 'APCR'
  | 'APDS'
  | 'HEAT'
  | 'HE'
  | 'SMOKE'
  | 'WP'
  | 'IR'
  | 'CANISTER'

export type AslTheater = 'ETO' | 'PTO'

export interface AslDatePoint {
  year: number
  month: number | null
}

export interface AslUnitDates {
  raw: string
  start: AslDatePoint | null
  end: AslDatePoint | null
  nonstandard: boolean
  issue: string | null
}

export interface AslTargetSize {
  raw: string
  value: number | null
  /** Derived from `value` in the frontend (the normalized schema drops `name`). */
  name: string | null
  nonstandard: boolean
}

export interface AslArmorCell {
  af: number | null
  unarmored: boolean
  partialUnarmored: boolean
}

export interface AslArmorCells {
  front: { hull: AslArmorCell; turret: AslArmorCell }
  side: { hull: AslArmorCell; turret: AslArmorCell }
  rear: { hull: AslArmorCell; turret: AslArmorCell }
}

export interface AslArmorAdjustment {
  raw: string
  sign: '+' | '-'
  facings: Array<'front' | 'side' | 'rear'>
}

export interface AslArmorIssue {
  code: 'armor-missing' | 'armor-unsupported'
  message: string
}

export interface AslArmor {
  /** Raw evidence is kept only for unsupported or flagged records. */
  raw: { af: string; ta: string } | null
  status: 'armored' | 'unarmored' | 'partial' | 'unsupported'
  /** Derived from `status`, `cells`, `issues`, and `warnings` in the frontend. */
  supported: boolean
  unarmored: boolean
  partialUnarmored: boolean
  partialTurretUnarmored: boolean
  partialKind: 'u' | 'uT' | null
  unarmoredAspects: string[]
  frontHull: number | null
  frontTurret: number | null
  sideHull: number | null
  sideTurret: number | null
  rearHull: number | null
  rearTurret: number | null
  cells: AslArmorCells
  adjustments: AslArmorAdjustment[]
  issues: AslArmorIssue[]
  warnings: string[]
}

export type AslArmorFacing = 'front' | 'side' | 'rear'
export type AslArmorAspect = 'hull' | 'turret'
export type AslArmorCellState = 'armored' | 'unarmored' | 'partial-unarmored' | 'unsupported'

export interface AslArmorGridCell {
  facing: AslArmorFacing
  aspect: AslArmorAspect
  af: number | null
  unarmored: boolean
  partialUnarmored: boolean
  state: AslArmorCellState
  display: string
  accessibleLabel: string
}

export interface AslArmorGridRow {
  aspect: AslArmorAspect
  label: string
  cells: AslArmorGridCell[]
}

export interface AslArmorDetail {
  status: AslArmor['status']
  statusLabel: string
  supported: boolean
  unarmored: boolean
  partialUnarmored: boolean
  partialKind: 'u' | 'uT' | null
  partialSummary: string | null
  columns: Array<{ facing: AslArmorFacing; label: string }>
  rows: AslArmorGridRow[]
  adjustments: AslArmorAdjustment[]
  issues: AslArmorIssue[]
  warnings: string[]
  raw: { af: string; ta: string } | null
  unarmoredAspects: string[]
}

export type AslExceptionField =
  | 'armor'
  | 'ammo'
  | 'to_kill'
  | 'rf'
  | 'size'
  | 'smoke_dispensers'
  | 'dates'
  | 'movement'
  | 'range'
  | 'features'
  | 'weapon'
  | 'general'

export interface AslNoteRef {
  rule: string | null
  letter: string | null
  link: string | null
  superscripts: string[]
  dagger: boolean
  struck: boolean
}

/** Readable linked chip data derived from one structured multi-applicable note ref. */
export interface AslNoteRefChip {
  label: string
  /** Safe RuleContent token rendering the readable label, or null when there is no rule link. */
  link: string | null
  rule: string | null
  letter: string | null
  superscripts: string[]
  dagger: boolean
  struck: boolean
  accessibleLabel: string
}

export interface AslException {
  fields: AslExceptionField[]
  text: string
}

/** Ammunition availability derived from the normalized ammo list. */
export interface AslAmmoAvailability {
  AP: boolean
  APCR: boolean
  APDS: boolean
  HEAT: boolean
  HE: boolean
  SMOKE: boolean
}

/**
 * Normalized main/secondary weapon profile. The game-data record supplies the
 * schema fields directly; `ammoAvailability` is a simple presence projection.
 */
export interface AslWeaponProfile {
  kind: AslWeaponSchemaKind
  display: string
  caliberMm: number | null
  barrel: AslBarrel
  noAp: boolean
  noHe: boolean
  ft: boolean
  ftTwoHex: boolean
  mount: AslWeaponMount | null
  gunType: AslGunType
  stabilized: boolean
  requiresButtonedUp: boolean
  usable: boolean
  unusableReason: string | null
  optional: boolean
  superscripts: string[]
  unknownTokens: string[]
  ammoAvailability: AslAmmoAvailability
  /** Convenience booleans derived from `kind` for existing engine checks. */
  isGun: boolean
  isMg: boolean
  isLatw: boolean
}

export interface AslAmmoDepletionSchedule {
  number: number | null
  start: AslDatePoint | null
  end: AslDatePoint | null
  onward: boolean
  theater: AslTheater | null
  unknownTokens: string[]
}

export interface AslAmmoEntry {
  type: AslAmmoType
  theater: AslTheater | null
  depletion: AslAmmoDepletionSchedule[]
  unknownTokens: string[]
}

export interface AslAmmoDepletionDetail extends AslAmmoDepletionSchedule {
  numberDisplay: string
  /** Frontend-derived availability text from the schedule dates. */
  availability: string
}

export interface AslAmmoDetailEntry {
  type: AslAmmoType
  theater: AslTheater | null
  schedules: AslAmmoDepletionDetail[]
  unknownTokens: string[]
  accessibleLabel: string
}

export interface AslFeatures {
  qsu: boolean
  rfnm: boolean
  noIf: boolean
  nm: boolean
  hD: boolean
  noGunshield: boolean
  acqNa: boolean
  lowAmmo: boolean
  crewed: boolean
  apcrOnly: boolean
  usesApcrTkTable: boolean
  towingNa: boolean
  towingRisk: boolean
  airBurstsNa: boolean
  oba: boolean
  noOba: boolean
  hasIfe: boolean
  ifeBreakdown: number | null
  multipleTkDr: number | null
  portagePoints: number | null
  portagePointsDismounted: number | null
  limberedFire: string | null
  towed: boolean
  towedFrom: AslDatePoint | null
  ruleTokens: string[]
  unknownTokens: string[]
}

export interface AslMgFactor {
  display: string
  value: string
  optional: boolean
  rear: boolean
  superscripts: string[]
  unknownTokens: string[]
}

export interface AslUsageNumber {
  raw: string
  usage: number | null
  availabilityStart: AslDatePoint | null
  onward: boolean
  unknownTokens: string[]
}

export interface AslUsageDetail {
  code: string
  label: string
  usage: number | null
  usageDisplay: string
  availabilityStart: AslDatePoint | null
  onward: boolean
  availabilityLabel: string | null
  unknownTokens: string[]
  display: string
}

export interface AslFeatureChip {
  key: string
  label: string
  kind: 'flag' | 'rule-token' | 'unknown'
}

export interface AslSmokeDispensers {
  discharger: AslUsageNumber | null
  mortar: AslUsageNumber | null
  pots: AslUsageNumber | null
  closeDefense: AslUsageNumber | null
}

export interface AslMovement {
  mp: number | null
  gp: 'L' | 'H' | null
  red: boolean
  truck: boolean
  amphibious: number | null
}

export interface AslCrew {
  survival: number | null
  brewUp: boolean
  passenger: boolean
}

export interface AslBreakdown {
  number: number | null
  lowAmmo: boolean
  flame: boolean
}

export interface AslTowingNumber {
  raw: string
  value: number
  availabilityStart: AslDatePoint | null
  onward: boolean
  unknownTokens: string[]
}

/** Shared normalized fields for a vehicle or ordnance Game data record. */
export interface AslUnitBase {
  id: string
  /** Name-derived normalized slug from the owning unit record. */
  slug: string
  /** Counter image filename from the owning unit record, when extracted. */
  counterImage: string | null
  moduleId: string
  kind: AslUnitKind
  /** Original Game data content record, kept for raw access. */
  source: GameDatum
  /** Plain display values. */
  name: string
  nation: string
  type: string
  counters: string
  bpv: string
  rf: string
  rfNotes: string
  dates: AslUnitDates
  /** Unit-specific note prose kept raw for the safe renderer. */
  note: string
  noteRefs: AslNoteRef[]
  exceptions: AslException[]
  weaponProfile: AslWeaponProfile
  ammo: AslAmmoEntry[]
  features: AslFeatures
}

export interface AslVehicle extends AslUnitBase {
  kind: 'vehicle'
  weight: number | null
  radioless: boolean
  openTopped: boolean
  size: AslTargetSize
  armor: AslArmor
  secondaryWeapon: AslWeaponProfile | null
  machineGuns: {
    bmg: AslMgFactor | null
    cmg: AslMgFactor | null
    aamg: AslMgFactor | null
  }
  smokeDispensers: AslSmokeDispensers
  movement: AslMovement
  crew: AslCrew
  breakdown: AslBreakdown
  x: number | null
  ife: number | null
  rof: string | null
  towingNumber: AslTowingNumber | null
  portagePoints: number | null
}

export interface AslOrdnance extends AslUnitBase {
  kind: 'ordnance'
  specialRaw: string
  rof: string | null
  breakdown: AslBreakdown
  range: string | null
  manhandling: number | null
  targetSize: AslTargetSize
}

export type AslUnit = AslVehicle | AslOrdnance

/** Normalized detail groups used by the Reference tab. */
export type AslDetailGroupId =
  | 'armor-target'
  | 'armament'
  | 'movement'
  | 'weapon'
  | 'metadata'

export type AslDetailFieldKind =
  | 'text'
  | 'markup'
  | 'armor'
  | 'ammo'
  | 'usage'
  | 'features'

export interface AslDetailField {
  key: string
  label: string
  raw: string
  display: string
  kind: AslDetailFieldKind
  /** Structured presentation data for `kind === 'armor'`. */
  armor?: AslArmorDetail
  /** Structured presentation data for `kind === 'ammo'`. */
  ammo?: AslAmmoDetailEntry[]
  /** Structured presentation data for `kind === 'usage'`. */
  usage?: AslUsageDetail
  /** Structured presentation data for `kind === 'features'`. */
  featureChips?: AslFeatureChip[]
}

export interface AslDetailGroup {
  id: AslDetailGroupId
  title: string
  fields: AslDetailField[]
  /** Render inside a collapsed-by-default disclosure (metadata group). */
  collapsedByDefault?: boolean
}

/** TH-colour derivation returned to the UI so any uncertainty stays visible. */
export interface AslThColorDerivation {
  color: AslThColor
  reasons: string[]
  verifyNote: string | null
}

/**
 * Raw normalized content shapes stored in GameDatum.content. The schema is
 * documented in docs/reference/frontend/asl-unit-schema.md.
 */
export interface NormalizedDatePoint {
  year: number
  month: number | null
}

export interface NormalizedDates {
  raw: string
  start: NormalizedDatePoint | null
  end: NormalizedDatePoint | null
  nonstandard: boolean
  issue: string | null
}

export interface NormalizedTargetSize {
  raw: string
  value: number | null
  nonstandard: boolean
}

export interface NormalizedArmorCell {
  af: number | null
  unarmored: boolean
  partial_unarmored: boolean
}

export interface NormalizedArmor {
  /** Present only for unsupported or flagged records. */
  raw?: { af: string; ta: string } | null
  status: 'armored' | 'unarmored' | 'partial' | 'unsupported'
  cells: {
    front: { hull: NormalizedArmorCell; turret: NormalizedArmorCell }
    side: { hull: NormalizedArmorCell; turret: NormalizedArmorCell }
    rear: { hull: NormalizedArmorCell; turret: NormalizedArmorCell }
  }
  adjustments: Array<{
    raw: string
    sign: '+' | '-'
    facings: Array<'front' | 'side' | 'rear'>
  }>
  issues: AslArmorIssue[]
  warnings: string[]
}

export interface NormalizedWeapon {
  display: string
  caliber_mm: number | null
  barrel: 'none' | 'short' | 'long' | 'extra_long'
  kind: AslWeaponSchemaKind
  no_ap: boolean
  no_he: boolean
  ft: boolean
  ft_two_hex: boolean
  mount: AslWeaponMount | null
  gun_type: AslGunType
  stabilized: boolean
  requires_buttoned_up: boolean
  usable: boolean
  unusable_reason: string | null
  optional: boolean
  superscripts: string[]
  unknown_tokens: string[]
}

export interface NormalizedAmmoDepletion {
  number: number | null
  start: NormalizedDatePoint | null
  end: NormalizedDatePoint | null
  onward: boolean
  theater: AslTheater | null
  unknown_tokens: string[]
}

export interface NormalizedAmmoEntry {
  type: AslAmmoType
  theater: AslTheater | null
  depletion: NormalizedAmmoDepletion[]
  unknown_tokens: string[]
}

export interface NormalizedFeatures {
  qsu: boolean
  rfnm: boolean
  no_if: boolean
  nm: boolean
  h_d: boolean
  no_gunshield: boolean
  acq_na: boolean
  low_ammo: boolean
  crewed: boolean
  apcr_only: boolean
  uses_apcr_tk_table: boolean
  towing_na: boolean
  towing_risk: boolean
  air_bursts_na: boolean
  oba: boolean
  no_oba: boolean
  has_ife: boolean
  ife_breakdown: number | null
  multiple_tk_dr: number | null
  portage_points: number | null
  portage_points_dismounted: number | null
  limbered_fire: string | null
  towed: boolean
  towed_from: NormalizedDatePoint | null
  rule_tokens: string[]
  unknown_tokens: string[]
}

export interface NormalizedNoteRef {
  rule: string | null
  letter: string | null
  link: string | null
  superscripts: string[]
  dagger: boolean
  struck: boolean
}

export interface NormalizedException {
  fields: AslExceptionField[]
  text: string
}

export interface NormalizedUnitBase {
  id: string
  slug: string
  counter_image: string | null
  nation: string
  counters: string | null
  name: string
  type: string | null
  bpv: string | null
  rf: string | null
  dates: NormalizedDates
  note: string | null
  note_refs: NormalizedNoteRef[]
  exceptions: NormalizedException[]
  kind: AslUnitKind
  weapon: NormalizedWeapon
  ammo: NormalizedAmmoEntry[]
  features: NormalizedFeatures
  rf_notes?: string | null
  hlink?: string | null
}

export interface NormalizedMgFactor {
  display: string
  value: string
  optional: boolean
  rear: boolean
  superscripts: string[]
  unknown_tokens: string[]
}

export interface NormalizedVehicle extends NormalizedUnitBase {
  kind: 'vehicle'
  weight: number | null
  radioless: boolean
  open_topped: boolean
  size: NormalizedTargetSize
  armor: NormalizedArmor
  secondary_weapon: NormalizedWeapon | null
  machine_guns: {
    bmg: NormalizedMgFactor | null
    cmg: NormalizedMgFactor | null
    aamg: NormalizedMgFactor | null
  }
  smoke_dispensers: {
    discharger: {
      raw: string
      usage: number | null
      availability_start: NormalizedDatePoint | null
      onward: boolean
      unknown_tokens: string[]
    } | null
    mortar: {
      raw: string
      usage: number | null
      availability_start: NormalizedDatePoint | null
      onward: boolean
      unknown_tokens: string[]
    } | null
    pots: {
      raw: string
      usage: number | null
      availability_start: NormalizedDatePoint | null
      onward: boolean
      unknown_tokens: string[]
    } | null
    close_defense: {
      raw: string
      usage: number | null
      availability_start: NormalizedDatePoint | null
      onward: boolean
      unknown_tokens: string[]
    } | null
  }
  movement: {
    mp: number | null
    gp: 'L' | 'H' | null
    red: boolean
    truck: boolean
    amphibious: number | null
  }
  crew: {
    survival: number | null
    brew_up: boolean
    passenger: boolean
  }
  breakdown: {
    number: number | null
    low_ammo: boolean
    flame: boolean
  }
  x: number | null
  ife: number | null
  rof: string | null
  towing_number: {
    raw: string
    value: number
    availability_start: NormalizedDatePoint | null
    onward: boolean
    unknown_tokens: string[]
  } | null
  portage_points: number | null
  directory?: string | null
}

export interface NormalizedOrdnance extends NormalizedUnitBase {
  kind: 'ordnance'
  special_raw: string | null
  rof: string | null
  breakdown: {
    number: number | null
    low_ammo: boolean
    flame: boolean
  }
  range: string | null
  manhandling: number | null
  target_size: NormalizedTargetSize
}

export type NormalizedUnitContent = NormalizedVehicle | NormalizedOrdnance

