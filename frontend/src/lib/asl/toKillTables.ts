/**
 * ASL To Kill lookup data for the Tank Tool PoC.
 *
 * Transcribed from:
 * - `backend/data/asl/HTML/TK.html`
 *   - C7.31 AP To Kill Table (armored Basic TK#, unarmored values, Case D chart)
 *   - C7.32 APCR/APDS To Kill Table (armored Basic TK#, Case D chart)
 *   - C7.33 HEAT To Kill Table (armored Basic TK#, unarmored value)
 * - `backend/data/asl/asl_rules.json` C.7:
 *   - C.7.1.1 TK# derivation / unarmored AF bypass
 *   - C.7.2.1 Case A (armored rear Target Facing +1)
 *   - C.7.2.4 Case D (range effects vs armored Target Facing, AP/APCR/APDS only)
 *   - C.7.3.1 AP colored/nationality listings
 *   - C.7.3.1.1 Unarmored AP barrel/range/AF ignored
 *   - C.7.3.2 German 28LL and 40LL always use APCR table (unless firing HE)
 *   - C.7.3.2.1 APCR/APDS unarmored uses the AP unarmored values
 *   - C.7.3.3 HEAT barrel lengths ignored; no Case D
 *   - C.7.3.3.1 HEAT vs unarmored = Final TK# 11
 *   - C.7.3.5 Dud on Original TK DR 12
 *   - C.7.4-C.7.6 Shock, Immobilization, Burning Wreck thresholds
 *
 * Intentionally omitted (out of scope for this PoC):
 * - C7.34 HE and Flame To Kill Table (HE/Flame/DC/MOL/mortars)
 * - Fighter MG armament aircraft listings 39F/42F/44F (orange) in C7.31
 * - AFV Destruction / Gun Destruction / DC position / IFT destruction tables
 * - Special note/dagger exceptions and Critical Hit (Case C) doubling
 */

export const AF_SEQUENCE = [0, 1, 2, 3, 4, 6, 8, 11, 14, 18, 26] as const

export type TkColorLabel =
  | 'purple'
  | 'red'
  | 'brown'
  | 'green'
  | 'grey'
  | 'blue'
  | 'yellow'
  | 'pink'
  | 'orange'
  | 'teal'

export type TkResolutionTable = 'AP' | 'APCR/APDS' | 'HEAT'

/** Context used to identify color/nationality alternate listings. */
export interface TkListingContext {
  nation?: string
  name?: string
  special?: string
  notes?: string
}

export interface TkExceptionMatch {
  /** Lowercase unit nation keys; matched case-insensitively. */
  nations?: readonly string[]
  /** Case-insensitive unit name substrings (any match). */
  nameIncludes?: readonly string[]
  /** Case-insensitive special/notes substrings (any match). */
  specialIncludes?: readonly string[]
  /** U.S.-built heuristic: nation "us" or unit name containing "(a)". */
  usBuilt?: boolean
}

export interface TkBasicListing {
  id: string
  gunSize: string
  basicTk: number
  color: TkColorLabel | null
  colorLabel: string | null
  /** True for the general listing of this gun size; false for a colored exception. */
  defaultForGunSize: boolean
  match?: TkExceptionMatch
  sourceNote: string
}

const RAW = 'HTML/TK.html'

function defaultListing(
  gunSize: string,
  basicTk: number,
  sourceNote: string,
  color: TkColorLabel | null = null,
  colorLabel: string | null = null,
): TkBasicListing {
  return {
    id: `default-${gunSize}`,
    gunSize,
    basicTk,
    color,
    colorLabel,
    defaultForGunSize: true,
    sourceNote,
  }
}

function exceptionListing(
  id: string,
  gunSize: string,
  basicTk: number,
  color: TkColorLabel,
  colorLabel: string,
  match: TkExceptionMatch,
  sourceNote: string,
): TkBasicListing {
  return {
    id,
    gunSize,
    basicTk,
    color,
    colorLabel,
    defaultForGunSize: false,
    match,
    sourceNote,
  }
}

/**
 * C7.31 AP To Kill Table listings. Both the default listing of each gun size
 * and every colored/nationality alternate listing are kept, with the original
 * TK.html font color class and note label.
 */
export const AP_BASIC_TK_LISTINGS: readonly TkBasicListing[] = [
  defaultListing('@MG', 4, `${RAW} C7.31 (purple @MG: within Normal Range and not halved FP)`, 'purple', '@:Must be within Normal Range and not halved FP'),
  defaultListing('12.7', 5, `${RAW} C7.31 (pink 12.7: .50 Cal MG)`, 'pink', '12.7: .50 Cal MG'),
  defaultListing('15', 5, `${RAW} C7.31`),
  defaultListing('ATR', 5, `${RAW} C7.31; C.7.3.1 general ATR listing`),
  exceptionListing(
    'ap-atr-red',
    'ATR',
    6,
    'red',
    'Russian, Finnish, Japanese; Allied & Axis Minor/Italian (20L only)',
    { nations: ['russian', 'finnish', 'japanese'] },
    `${RAW} C7.31 red ATR; C.7.3.1 (Russian ATR; Finnish/Japanese/Italian/Dutch 20L ATRs already use the 20L Basic TK# of 6)`,
  ),
  defaultListing('20L', 6, `${RAW} C7.31`),
  defaultListing('20LL', 7, `${RAW} C7.31`),
  defaultListing('25LL', 7, `${RAW} C7.31`),
  defaultListing('37*', 7, `${RAW} C7.31`),
  defaultListing('37', 8, `${RAW} C7.31`),
  defaultListing('47*', 8, `${RAW} C7.31`),
  defaultListing('57*', 8, `${RAW} C7.31`),
  defaultListing('70*', 8, `${RAW} C7.31`),
  defaultListing('37L', 9, `${RAW} C7.31`),
  defaultListing('57', 9, `${RAW} C7.31`),
  defaultListing('65*', 9, `${RAW} C7.31`),
  defaultListing('76*', 9, `${RAW} C7.31`),
  defaultListing('40L', 10, `${RAW} C7.31`),
  defaultListing('45L', 10, `${RAW} C7.31`),
  defaultListing('47', 10, `${RAW} C7.31`),
  defaultListing('75*', 10, `${RAW} C7.31`),
  exceptionListing(
    'ap-75s-japanese-year38',
    '75*',
    12,
    'teal',
    'Japanese 75* Year-38 Type',
    { nations: ['japanese'], nameIncludes: ['year-38'] },
    `${RAW} C7.31 teal 75*; Japanese Year-38 Type Field Gun (Improved) also notes "12" AP TK# in special text`,
  ),
  exceptionListing(
    'ap-75s-japanese-year38-special',
    '75*',
    12,
    'teal',
    'Japanese 75* Year-38 Type',
    { nations: ['japanese'], specialIncludes: ['12" ap tk#'] },
    `${RAW} C7.31 teal 75*; identified by special text "12" AP TK#`,
  ),
  defaultListing('37LL', 11, `${RAW} C7.31`),
  defaultListing('45LL', 11, `${RAW} C7.31`),
  defaultListing('47L', 11, `${RAW} C7.31`),
  defaultListing('50', 11, `${RAW} C7.31`),
  defaultListing('88*', 11, `${RAW} C7.31 (yellow 88*: Australian 88* Baby 25 pdr)`, 'yellow', 'Australian 88* (Baby 25 pdr)'),
  defaultListing('76', 12, `${RAW} C7.31`),
  defaultListing('84*', 12, `${RAW} C7.31`),
  defaultListing('50L', 13, `${RAW} C7.31`),
  defaultListing('75', 14, `${RAW} C7.31`),
  exceptionListing(
    'ap-75-grant',
    '75',
    13,
    'green',
    'Grant Gun',
    { nameIncludes: ['grant'] },
    `${RAW} C7.31 green 75: Grant Gun`,
  ),
  defaultListing('76L', 17, `${RAW} C7.31`),
  exceptionListing(
    'ap-76l-brown',
    '76L',
    13,
    'brown',
    'Russian/Japanese',
    { nations: ['russian', 'japanese'] },
    `${RAW} C7.31 brown 76L; C.7.3.1 example`,
  ),
  defaultListing('88', 13, `${RAW} C7.31 (blue 88: British 88 25-pdr)`, 'blue', 'British 88 (25 per)'),
  defaultListing('120*', 13, `${RAW} C7.31`),
  defaultListing('105', 14, `${RAW} C7.31`),
  defaultListing('57L', 15, `${RAW} C7.31`),
  defaultListing('57LL', 15, `${RAW} C7.31`),
  defaultListing('76LL', 23, `${RAW} C7.31`),
  exceptionListing(
    'ap-76ll-brown',
    '76LL',
    16,
    'brown',
    'Russian/Japanese',
    { nations: ['russian', 'japanese'] },
    `${RAW} C7.31 brown 76LL`,
  ),
  defaultListing('75L', 17, `${RAW} C7.31`),
  defaultListing('85L', 17, `${RAW} C7.31`),
  defaultListing('150*', 17, `${RAW} C7.31`),
  defaultListing('152*', 17, `${RAW} C7.31`),
  defaultListing('77L', 19, `${RAW} C7.31`),
  defaultListing('200L', 19, `${RAW} C7.31`),
  defaultListing('90L', 21, `${RAW} C7.31`),
  exceptionListing(
    'ap-90l-italian',
    '90L',
    20,
    'grey',
    'Italian',
    { nations: ['italian'] },
    `${RAW} C7.31 grey 90L: Italian`,
  ),
  defaultListing('88L', 20, `${RAW} C7.31`),
  defaultListing('105L', 21, `${RAW} C7.31`),
  defaultListing('150', 21, `${RAW} C7.31`),
  defaultListing('152', 21, `${RAW} C7.31`),
  defaultListing('155', 21, `${RAW} C7.31`),
  defaultListing('75LL', 23, `${RAW} C7.31`),
  defaultListing('122L', 25, `${RAW} C7.31`),
  defaultListing('88LL', 27, `${RAW} C7.31`),
  defaultListing('100L', 27, `${RAW} C7.31`),
  defaultListing('120L', 27, `${RAW} C7.31`),
  defaultListing('150L', 28, `${RAW} C7.31`),
  defaultListing('155L', 28, `${RAW} C7.31`),
  defaultListing('140L', 32, `${RAW} C7.31`),
  defaultListing('128L', 33, `${RAW} C7.31`),
  defaultListing('170L', 33, `${RAW} C7.31`),
]

/**
 * C7.32 APCR/APDS To Kill Table listings. `D`-prefixed gun sizes are the
 * APDS listings (D57L for 57L, D76LL for 76LL); the brown/green 76L/76LL
 * listings are the Russian and U.S. exceptions from TK.html.
 */
export const APCR_APDS_BASIC_TK_LISTINGS: readonly TkBasicListing[] = [
  defaultListing('37L', 10, `${RAW} C7.32`),
  defaultListing('28LL', 12, `${RAW} C7.32; C.7.3.2`),
  defaultListing('45L', 12, `${RAW} C7.32`),
  defaultListing('45LL', 13, `${RAW} C7.32`),
  defaultListing('47L', 13, `${RAW} C7.32`),
  defaultListing('40LL', 14, `${RAW} C7.32; C.7.3.2`),
  defaultListing('50', 14, `${RAW} C7.32`),
  defaultListing('50L', 17, `${RAW} C7.32`),
  defaultListing('57LL', 18, `${RAW} C7.32`),
  defaultListing('D57L', 18, `${RAW} C7.32 APDS (D) listing`),
  defaultListing('76L', 20, `${RAW} C7.32`),
  exceptionListing(
    'apcr-76l-brown',
    '76L',
    14,
    'brown',
    'Russian',
    { nations: ['russian'] },
    `${RAW} C7.32 brown 76L: Russian`,
  ),
  exceptionListing(
    'apcr-76ll-brown',
    '76LL',
    18,
    'brown',
    'Russian',
    { nations: ['russian'] },
    `${RAW} C7.32 brown 76LL: Russian`,
  ),
  defaultListing('85L', 19, `${RAW} C7.32`),
  defaultListing('75L', 20, `${RAW} C7.32`),
  exceptionListing(
    'apcr-76l-green',
    '76L',
    22,
    'green',
    'U.S.',
    { usBuilt: true },
    `${RAW} C7.32 green 76L: U.S.`,
  ),
  defaultListing('88L', 23, `${RAW} C7.32`),
  defaultListing('D76LL', 25, `${RAW} C7.32 APDS (D) listing`),
  defaultListing('90L', 27, `${RAW} C7.32`),
]

/**
 * C7.33 HEAT To Kill Table. Barrel length is intentionally ignored on lookup
 * (C.7.3.3); gun sizes are keyed by caliber. PIAT/BAZ/PF/PSK entries are kept
 * for completeness even though ordnance data in this PoC only supplies guns.
 */
export const HEAT_BASIC_TK_LISTINGS: readonly TkBasicListing[] = [
  defaultListing('57', 11, `${RAW} C7.33`),
  defaultListing('65', 11, `${RAW} C7.33`),
  defaultListing('94', 11, `${RAW} C7.33`),
  defaultListing('70', 12, `${RAW} C7.33`),
  defaultListing('BAZ43', 13, `${RAW} C7.33`),
  defaultListing('75', 13, `${RAW} C7.33`),
  defaultListing('76', 13, `${RAW} C7.33`),
  defaultListing('100', 14, `${RAW} C7.33`),
  defaultListing('PIAT', 15, `${RAW} C7.33`),
  defaultListing('105', 15, `${RAW} C7.33`),
  defaultListing('BAZ44+', 16, `${RAW} C7.33`),
  defaultListing('95', 16, `${RAW} C7.33`),
  defaultListing('122', 17, `${RAW} C7.33`),
  defaultListing('150', 21, `${RAW} C7.33`),
  defaultListing('PFk', 22, `${RAW} C7.33`),
  defaultListing('PSK', 26, `${RAW} C7.33`),
  defaultListing('37', 26, `${RAW} C7.33`),
  defaultListing('47', 26, `${RAW} C7.33`),
  defaultListing('PF', 31, `${RAW} C7.33`),
]

function defaultMap(listings: readonly TkBasicListing[]): Readonly<Record<string, number>> {
  const map: Record<string, number> = {}
  for (const listing of listings) {
    if (listing.defaultForGunSize) map[listing.gunSize] = listing.basicTk
  }
  return Object.freeze(map)
}

/** General (non-exception) AP Basic TK# by gun size. */
export const AP_BASIC_TK: Readonly<Record<string, number>> = defaultMap(AP_BASIC_TK_LISTINGS)

/** General (non-exception) APCR/APDS Basic TK# by gun size. */
export const APCR_APDS_BASIC_TK: Readonly<Record<string, number>> = defaultMap(
  APCR_APDS_BASIC_TK_LISTINGS,
)

/** HEAT Basic TK# by caliber/gun size (barrel length omitted). */
export const HEAT_BASIC_TK: Readonly<Record<string, number>> = defaultMap(
  HEAT_BASIC_TK_LISTINGS,
)

export interface TkRangeBand {
  id: string
  label: string
  min: number
  max: number | null
}

/** C7.31 AP Case D range bands. */
export const AP_CASE_D_RANGE_BANDS: readonly TkRangeBand[] = [
  { id: '0-1', label: '0-1', min: 0, max: 1 },
  { id: '2', label: '2', min: 2, max: 2 },
  { id: '3-6', label: '3-6', min: 3, max: 6 },
  { id: '7-12', label: '7-12', min: 7, max: 12 },
  { id: '13-18', label: '13-18', min: 13, max: 18 },
  { id: '19-24', label: '19-24', min: 19, max: 24 },
  { id: '25-30', label: '25-30', min: 25, max: 30 },
  { id: '31-36', label: '31-36', min: 31, max: 36 },
  { id: '37-42', label: '37-42', min: 37, max: 42 },
  { id: '43-48', label: '43-48', min: 43, max: 48 },
  { id: '49-54', label: '49-54', min: 49, max: 54 },
  { id: '55-60', label: '55-60', min: 55, max: 60 },
  { id: '61-66', label: '61-66', min: 61, max: 66 },
  { id: '67-72', label: '67-72', min: 67, max: 72 },
  { id: '73-78', label: '73-78', min: 73, max: 78 },
  { id: '79+', label: '79+', min: 79, max: null },
]

export type ApCaseDGroupId = 'le25' | '37-57' | 'ge65'

/** Null values are NA entries on the printed chart. */
export const AP_CASE_D_CHARTS: Readonly<
  Record<ApCaseDGroupId, readonly (number | null)[]>
> = {
  le25: [2, 1, 1, 0, 0, -1, -2, -3, -4, -5, null, null, null, null, null, null],
  '37-57': [1, 1, 0, 0, 0, -1, -2, -2, -3, -4, -4, -5, null, null, null, null],
  ge65: [1, 0, 0, 0, 0, -1, -1, -2, -2, -3, -3, -4, -4, -5, -5, null],
}

/** C7.32 APCR/APDS Case D range bands. */
export const APCR_CASE_D_RANGE_BANDS: readonly TkRangeBand[] = [
  { id: '0-1', label: '0-1', min: 0, max: 1 },
  { id: '2', label: '2', min: 2, max: 2 },
  { id: '3-6', label: '3-6', min: 3, max: 6 },
  { id: '7-12', label: '7-12', min: 7, max: 12 },
  { id: '13-18', label: '13-18', min: 13, max: 18 },
  { id: '19-24', label: '19-24', min: 19, max: 24 },
  { id: '25-30', label: '25-30', min: 25, max: 30 },
  { id: '31-36', label: '31-36', min: 31, max: 36 },
  { id: '37-42', label: '37-42', min: 37, max: 42 },
  { id: '43-48', label: '43-48', min: 43, max: 48 },
  { id: '49+', label: '49+', min: 49, max: null },
]

export type ApcrCaseDGroupId = 'apcr-le57' | 'apcr-ge75' | 'apds'

/** Null values are NA entries on the printed chart. */
export const APCR_CASE_D_CHARTS: Readonly<
  Record<ApcrCaseDGroupId, readonly (number | null)[]>
> = {
  'apcr-le57': [3, 2, 1, 0, -2, -4, -6, null, null, null, null],
  'apcr-ge75': [3, 2, 1, 0, -1, -3, -4, -5, -6, -7, null],
  apds: [1, 0, 0, 0, 0, 0, -1, -2, -3, -4, null],
}

export interface UnarmoredApBracket {
  id: 'mg-ife-15' | 'atr-28' | '37-57' | '65-77' | '85-95' | '100+'
  /** Printed label from the C7.31 unarmored target line. */
  label: string
  /** Inclusive upper bound used for matching (null = no upper bound). */
  maxMm: number | null
  /** Final TK#; null means the printed entry is the IFT Vehicle line, not a TK#. */
  finalTk: number | null
  sourceNote: string
}

/**
 * C7.31 unarmored target Final TK# values. Brackets are matched by upper
 * bound, so the 84* (84mm) gun size falls into the printed 85–95mm bracket
 * as the next higher bracket. IFE/MG–15mm has no TK# and resolves on the IFT.
 */
export const UNARMORED_AP_BRACKETS: readonly UnarmoredApBracket[] = [
  {
    id: 'mg-ife-15',
    label: 'IFE/MG–15mm',
    maxMm: 15,
    finalTk: null,
    sourceNote: `${RAW} C7.31: ★ Vehicle line on IFT`,
  },
  {
    id: 'atr-28',
    label: 'ATR–28mm',
    maxMm: 28,
    finalTk: 7,
    sourceNote: `${RAW} C7.31`,
  },
  {
    id: '37-57',
    label: '37–57mm',
    maxMm: 57,
    finalTk: 8,
    sourceNote: `${RAW} C7.31`,
  },
  {
    id: '65-77',
    label: '65–77mm',
    maxMm: 77,
    finalTk: 9,
    sourceNote: `${RAW} C7.31`,
  },
  {
    id: '85-95',
    label: '85–95mm',
    maxMm: 95,
    finalTk: 10,
    sourceNote: `${RAW} C7.31`,
  },
  {
    id: '100+',
    label: '100+mm',
    maxMm: null,
    finalTk: 11,
    sourceNote: `${RAW} C7.31`,
  },
]

/** C7.33 / C.7.3.3.1 HEAT Final TK# vs an unarmored target. */
export const UNARMORED_HEAT_FINAL_TK = 11

/** C7.33 HEAT has no Case D range modification (C.7.3.3.2). */
export const HEAT_CASE_D_NA = true
