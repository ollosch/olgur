import type { GameDatum } from '@/types/domain'

/** Ammunition choices shared by the To Hit and Kill Matrix calculators. */
export type AslAmmo = 'AP' | 'APCR' | 'APDS' | 'HEAT' | 'HE' | 'SMOKE'

/** Barrel length class used by the To Hit calculator; null means no barrel suffix. */
export type AslBarrel = null | 'short' | 'long' | 'extraLong'

/** Full normalized gun/turret type vocabulary stored on weapons. */
export type AslGunType = 't' | 'st' | 'rst' | '1mt' | 'nt'

/** Gun-type values used by the To Hit table engine (RST/1MT behave as ST). */
export type AslToHitGunType = 't' | 'st' | 'nt'

/** Normalized rarity-factor range; `to: null` is a single printed RF value. */
export interface AslRf {
  from: number
  to: number | null
}

/** Weapon kind used to derive To Hit rules. */
export type AslWeaponKind = 'gun' | 'mg' | 'latw'

/** Target classification used by the To Hit calculator. */
export type AslTargetType = 'vehicle' | 'infantry' | 'area'

/** Explicit TH colour; null means the user has not chosen one (manual profile). */
export type AslThColor = 'black' | 'red'

/** Normalized per-unit TH-colour override; red_before_1944 depends on scenario year. */
export type AslThColorOverride = AslThColor | 'red_before_1944'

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
  /** C5 other firer modifiers. */
  overstacked: boolean
  encircled: boolean
  cx: boolean
  spottedFire: boolean
  bypassTcaChange: boolean
  bypassTcaEqual: boolean
  stun: boolean
  firerInOceanHeavySurf: boolean
  /** Leadership DRM entered directly; 0 means no leadership modifier. */
  leadership: number
  /** C6 other target modifiers. */
  vsOverstackedPersonnel: boolean
  vsMotorcyclist: boolean
  vsCavalry: boolean
  aerialUpperCliffCave: boolean
  vsWadingVehicle: boolean
  targetInOceanHeavySurf: boolean
}

/** Reference browser list type filter; null means no type filter is active. */
export type AslReferenceTypeFilter = 'vehicle' | 'ordnance' | null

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
  start: AslDatePoint | null
  end: AslDatePoint | null
}

export interface AslTargetSize {
  value: number | null
  /** Derived from `value` in the frontend (the normalized schema drops `name`). */
  name: string | null
  /** Derived from `value`: outside -2..+2 is explicit but non-standard. */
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

export type ArmorTurretOffset = -1 | 0 | 1

export interface AslArmorAdjustment {
  raw: string
  sign: '+' | '-'
  facings: Array<'front' | 'side' | 'rear'>
}

export interface AslArmor {
  status: 'armored' | 'unarmored' | 'partial'
  /** Always true for the canonical compact armor shape; kept for engine adapters. */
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
  /** Derived from compact turret offsets for Reference presentation. */
  adjustments: AslArmorAdjustment[]
}

export type AslArmorFacing = 'front' | 'side' | 'rear'
export type AslArmorAspect = 'hull' | 'turret'
export type AslArmorCellState = 'armored' | 'unarmored' | 'partial-unarmored'

export interface AslArmorGridCell {
  facing: AslArmorFacing
  aspect: AslArmorAspect
  af: number | null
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
  partialSummary: string | null
  columns: Array<{ facing: AslArmorFacing; label: string }>
  rows: AslArmorGridRow[]
  adjustments: AslArmorAdjustment[]
}

export type AslExceptionSubject =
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
  | 'secondary_weapon'
  | 'towing'
  | 'other'
  | 'general'

export interface AslNoteRef {
  rule: string | null
  letter: string | null
  superscripts: string[]
  dagger: boolean
  struck: boolean
}

/** Readable linked chip data derived from one structured multi-applicable note ref. */
export interface AslNoteRefChip {
  label: string
  /** Safe RuleContent token rendering the readable label, or null when there is no rule link. */
  link: string | null
  superscripts: string[]
  dagger: boolean
  struck: boolean
  accessibleLabel: string
}

export interface AslException {
  subjects: AslExceptionSubject[]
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
  requiresButtonedUp: boolean
  /** Derived in the frontend from `kind`/`caliberMm`. */
  usable: boolean
  /** Derived in the frontend from `kind`/`display`/`caliberMm`. */
  unusableReason: string | null
  optional: boolean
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

export interface AslAmmoDepletionDetail {
  number: number | null
  numberDisplay: string
  /** Frontend-derived availability text from the schedule dates. */
  availability: string
  theater: AslTheater | null
  unknownTokens: string[]
}

export interface AslAmmoDetailEntry {
  type: AslAmmoType
  theater: AslTheater | null
  schedules: AslAmmoDepletionDetail[]
  unknownTokens: string[]
  accessibleLabel: string
}

export interface AslFeatures {
  qsu?: boolean
  rfnm?: boolean
  noIf?: boolean
  nm?: boolean
  hD?: boolean
  noGunshield?: boolean
  acqNa?: boolean
  crewed?: boolean
  apcrOnly?: boolean
  usesApcrTkTable?: boolean
  towingNa?: boolean
  towingRisk?: boolean
  airBurstsNa?: boolean
  oba?: boolean
  noOba?: boolean
  gyrostabilizer?: boolean
  multipleTkDr?: number
  /** Vehicle passenger PP capacity (raw listing ppt). */
  portageCapacity?: number
  /** Ordnance portage cost (raw special #PP). */
  portageCost?: number
  portageCostDismounted?: number
  limberedFire?: string
  towed?: boolean
  towedFrom?: AslDatePoint
  /** Explicit AP Basic TK# override from a unit special note. */
  apTk?: number
}

export interface AslMgFactor {
  fp: string | null
  optional: boolean
  rearFp: number | null
  rearOptional: boolean
  /** Numeric footnote markers or the token "dagger". */
  markers: string[]
}

export interface AslUsageNumber {
  usage: number
  from: AslDatePoint | null
  to: AslDatePoint | null
}

export interface AslUsageDetail {
  code: string
  usageDisplay: string
  availabilityLabel: string | null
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
  groundPressure: 'low' | 'normal' | 'high'
  redMp: boolean
  asTruck: boolean
  amphibiousMp: number | null
}

export interface AslCrew {
  survival: number | null
  brewUp: boolean
  passengerOnlyCs: boolean
}

export interface AslBreakdown {
  b: number | null
  x: number | null
  r: number | null
  lowAmmo: boolean
  forFlamethrower: boolean
}

export interface AslTowingNumber {
  value: number
  from: AslDatePoint | null
  to: AslDatePoint | null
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
  rf: AslRf | null
  rfNotes: string
  dates: AslUnitDates
  targetSize: AslTargetSize
  /** Unit-specific note prose kept raw for the safe renderer. */
  note: string
  noteRefs: AslNoteRef[]
  exceptions: AslException[]
  /** Normalized per-unit TH-colour override, when present. */
  thColor: AslThColorOverride | null
  weaponProfile: AslWeaponProfile
  ammo: AslAmmoEntry[]
  features: AslFeatures
  ife: number | null
}

export interface AslVehicle extends AslUnitBase {
  kind: 'vehicle'
  weight: number | null
  radioless: boolean
  openTopped: boolean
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
  rof: string | null
  towingNumber: AslTowingNumber | null
}

export interface AslOrdnance extends AslUnitBase {
  kind: 'ordnance'
  rof: string | null
  breakdown: AslBreakdown
  range: string | null
  manhandling: number | null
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
  start: NormalizedDatePoint | null
  end: NormalizedDatePoint | null
}

export interface NormalizedRf {
  from: number
  to: number | null
}

export interface NormalizedArmorSloped {
  front: { hull: number; turret: ArmorTurretOffset }
  side: { hull: number; turret: ArmorTurretOffset }
  rear: { turret: ArmorTurretOffset }
  partial?: 'u' | 'uT'
}

export interface NormalizedArmorUnarmored {
  unarmored: true
}

export type NormalizedArmor = NormalizedArmorSloped | NormalizedArmorUnarmored

export interface NormalizedWeapon {
  display: string
  caliber_mm: number | null
  barrel: null | 'short' | 'long' | 'extra_long'
  kind: AslWeaponSchemaKind
  no_ap: boolean
  no_he: boolean
  ft: boolean
  ft_two_hex: boolean
  optional: boolean
  gun_type: AslGunType
  mount: AslWeaponMount | null
  requires_bu: boolean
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
  qsu?: boolean
  rfnm?: boolean
  no_if?: boolean
  nm?: boolean
  h_d?: boolean
  no_gunshield?: boolean
  acq_na?: boolean
  crewed?: boolean
  apcr_only?: boolean
  uses_apcr_tk_table?: boolean
  towing_na?: boolean
  towing_risk?: boolean
  air_bursts_na?: boolean
  oba?: boolean
  no_oba?: boolean
  gyrostabilizer?: boolean
  multiple_tk_dr?: number
  portage_capacity?: number
  portage_cost?: number
  portage_cost_dismounted?: number
  limbered_fire?: string
  towed?: boolean
  towed_from?: NormalizedDatePoint
  ap_tk?: number
}

export interface NormalizedNoteRef {
  rule: string | null
  letter: string | null
  superscripts: string[]
  dagger: boolean
  struck: boolean
}

export interface NormalizedException {
  subjects: AslExceptionSubject[]
  text: string
}

export interface NormalizedUnitBase {
  id: string
  kind: AslUnitKind
  slug: string
  counter_image: string | null
  name: string
  nation: string
  counters: string | null
  type: string | null
  bpv: string | null
  rf: NormalizedRf | null
  rf_notes: string | null
  dates: NormalizedDates
  note: string | null
  note_refs: NormalizedNoteRef[]
  exceptions: NormalizedException[]
  th_color?: AslThColorOverride
  weapon: NormalizedWeapon
  ammo: NormalizedAmmoEntry[]
  features: NormalizedFeatures
  ife: number | null
  target_size: number | null
}

export interface NormalizedMgFactor {
  fp?: string
  optional?: boolean
  rear_fp?: number
  rear_optional?: boolean
  /** Numeric footnote markers or the token "dagger". */
  markers?: string[]
}

export interface NormalizedUsageNumber {
  usage: number
  from: NormalizedDatePoint | null
  to: NormalizedDatePoint | null
}

export interface NormalizedTowingNumber {
  value: number
  from: NormalizedDatePoint | null
  to: NormalizedDatePoint | null
}

export interface NormalizedBreakdown {
  b: number | null
  x: number | null
  r: number | null
  low_ammo?: boolean
  for_flamethrower?: boolean
}

export interface NormalizedMovement {
  mp: number | null
  ground_pressure: 'low' | 'normal' | 'high'
  red_mp: boolean
  as_truck: boolean
  amphibious_mp: number | null
}

export interface NormalizedCrew {
  survival: number | null
  brew_up: boolean
  passenger_only_cs: boolean
}

export interface NormalizedVehicle extends NormalizedUnitBase {
  kind: 'vehicle'
  weight: number | null
  radioless: boolean
  open_topped: boolean
  armor: NormalizedArmor
  secondary_weapon: NormalizedWeapon | null
  machine_guns: {
    bmg: NormalizedMgFactor | null
    cmg: NormalizedMgFactor | null
    aamg: NormalizedMgFactor | null
  }
  smoke_dispensers: {
    discharger: NormalizedUsageNumber | null
    mortar: NormalizedUsageNumber | null
    pots: NormalizedUsageNumber | null
    close_defense: NormalizedUsageNumber | null
  }
  movement: NormalizedMovement
  crew: NormalizedCrew
  breakdown: NormalizedBreakdown
  rof: string | null
  towing_number: NormalizedTowingNumber | null
}

export interface NormalizedOrdnance extends NormalizedUnitBase {
  kind: 'ordnance'
  rof: string | null
  breakdown: NormalizedBreakdown
  range: string | null
  manhandling: number | null
}

export type NormalizedUnitContent = NormalizedVehicle | NormalizedOrdnance

